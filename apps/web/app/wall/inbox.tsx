"use client";
import { useEffect, useRef, useState } from "react";
import { Modal } from "../../components/home";
import { socket } from "../../lib/store";
import { playSound } from "../../lib/sound";
import { call, problem } from "./client";
type Room = {
  name: string;
  id: string;
  incoming: boolean;
  state: string;
  post: string;
  expires: string;
};
type Message = { id: string; mine: boolean; body: string };
type InboxData = {
  unread: number;
  incoming: boolean;
  rooms: Room[];
  notices: {
    id: string;
    text: string;
    read: boolean;
    post?: string;
    created: string;
  }[];
};
export function useInbox(enabled: boolean) {
  const [data, set] = useState<InboxData>(),
    [error, warn] = useState(""),
    [attempt, retry] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let current = true,
      n = 0,
      timer: ReturnType<typeof setTimeout>;
    let previous: Set<string> | undefined;
    function load(live = false) {
      const request = ++n;
      call<InboxData>({ op: "inbox" }).then(
        (d) => {
          if (!current || request !== n) return;
          set(d);
          // The server sends an inbox invalidation, then newest-first notices.
          if (live && previous) {
            for (const notice of d.notices) {
              if (previous.has(notice.id)) break;
              if (notice.read || !notice.post) continue;
              if (notice.text.includes(" reacted to your post · "))
                playSound("reaction", notice.id);
              else if (notice.text.endsWith(" commented on your post."))
                playSound("comment", notice.id);
            }
          }
          previous = new Set(d.notices.map((notice) => notice.id));
          warn("");
          clearTimeout(timer);
          if (d.rooms.length)
            timer = setTimeout(
              load,
              Math.max(
                1000,
                Math.min(...d.rooms.map((r) => Date.parse(r.expires))) -
                  Date.now() +
                  1000,
              ),
            );
        },
        (e) => {
          if (current) warn(e.message);
        },
      );
    }
    function event(area: string) {
      if (area === "inbox") load(true);
    }
    socket.on("wall:update", event);
    load();
    return () => {
      current = false;
      clearTimeout(timer);
      socket.off("wall:update", event);
    };
  }, [enabled, attempt]);
  return { data, error, reload: () => retry((v) => v + 1) };
}
async function act(op: string, id?: string, incoming?: boolean) {
  try {
    await call({ op, id, incoming });
  } catch (e) {
    problem(e);
  }
}
function Chat({ room, close }: { room: Room; close: () => void }) {
  const [messages, set] = useState<Message[]>([]),
    [body, type] = useState(""),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let active = true,
      n = 0;
    function load(area: string) {
      if (area !== "room") return;
      const request = ++n;
      call<Message[]>({ op: "room", id: room.id }).then(
        (d) => {
          if (active && request === n) set(d);
        },
        (e) => {
          if (active) warn(e.message);
        },
      );
    }
    socket.on("wall:update", load);
    load("room");
    return () => {
      active = false;
      socket.off("wall:update", load);
    };
  }, [room.id]);
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "nearest" });
  }, [messages]);
  return (
    <Modal close={close}>
      <h2>{room.name}</h2>
      <small>Private · expires {new Date(room.expires).toLocaleString()}</small>
      <div className="wall-messages" role="log">
        {messages.map((m) => (
          <p key={m.id} className={m.mine ? "mine" : ""} dir="auto">
            {m.body}
          </p>
        ))}
        <div ref={bottom} />
      </div>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          wait(true);
          warn("");
          try {
            await call({ op: "message", id: room.id, body });
            type("");
          } catch (e) {
            warn((e as Error).message);
          } finally {
            wait(false);
          }
        }}
      >
        <textarea
          rows={2}
          maxLength={500}
          value={body}
          onChange={(e) => type(e.target.value)}
          aria-label="Private message"
        />
        <p role="alert">{error}</p>
        <button className="primary" disabled={!body.trim() || busy}>
          Send message
        </button>
      </form>
      <div className="wall-row">
        {["End", "Block", "Report"].map((label, i) => (
          <button
            key={label}
            onClick={() => {
              if (
                confirm(
                  i === 2
                    ? "Send up to ten recent messages to moderators and end chat?"
                    : label + " this conversation?",
                )
              )
                void act(["end", "blockRoom", "reportRoom"][i], room.id);
            }}
          >
            {label}
          </button>
        ))}
      </div>
    </Modal>
  );
}
export default function Inbox({
  data,
  view,
}: {
  data: InboxData;
  view: (id: string) => void;
}) {
  const [selected, show] = useState<string>();
  const active = data.rooms.find((r) => r.id === selected);
  return (
    <>
      <div className="wall-card">
        <h2>Private chats</h2>
        <label className="my-3">
          <input
            type="checkbox"
            checked={data.incoming}
            onChange={(e) => act("settings", undefined, e.target.checked)}
          />
          Allow chat requests
        </label>
        <small>
          Requests expire in 24 hours. Turning them off declines pending
          invitations. Accepted chats last 24 hours.
        </small>
        {!data.rooms.length && <p className="mt-4">No open conversations.</p>}
        {data.rooms.map((r) => (
          <div className="wall-comment" key={r.id}>
            <strong>{r.name}</strong>
            <button onClick={() => view(r.post)}>View original post ↗</button>
            <div className="wall-row">
              {r.state === "active" ? (
                <button className="primary" onClick={() => show(r.id)}>
                  Open chat
                </button>
              ) : r.incoming ? (
                <>
                  <button
                    className="primary"
                    onClick={() => act("accept", r.id)}
                  >
                    Accept
                  </button>
                  <button onClick={() => act("decline", r.id)}>Decline</button>
                </>
              ) : (
                <button onClick={() => act("end", r.id)}>Cancel request</button>
              )}
              <button
                onClick={() => {
                  if (confirm("Block this identity?"))
                    void act("blockRoom", r.id);
                }}
              >
                Block
              </button>
            </div>
          </div>
        ))}
        {active && <Chat room={active} close={() => show(undefined)} />}
      </div>
      <div className="wall-card">
        <div className="wall-row">
          <h2>Notifications</h2>
          <button disabled={!data.unread} onClick={() => act("read")}>
            Mark all read
          </button>
        </div>
        {!data.notices.length && <p>You're all caught up.</p>}
        {data.notices.map((n) => (
          <div className="wall-comment" key={n.id}>
            <small>
              {!n.read ? "● New · " : ""}
              {new Date(n.created).toLocaleString()}
            </small>
            {n.post ? (
              <button className="text-left" onClick={() => view(n.post!)}>
                {n.text} ↗
              </button>
            ) : (
              <p>{n.text}</p>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
