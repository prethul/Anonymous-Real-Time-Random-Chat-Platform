"use client";
import { useEffect, useState, createContext, useContext } from "react";
import { motion } from "motion/react";
import {
  Clock3,
  Flame,
  Feather,
  MessagesSquare,
  Share2,
  Flag,
  Ellipsis,
  Send,
  Bell,
  MessageCircle,
  ShieldCheck,
  ChevronDown,
} from "lucide-react";
import { topicLabel } from "../../lib/copy";
import Link from "next/link";
import { Modal } from "../../components/home";
import Inbox, { useInbox } from "./inbox";
import { socket, useChat } from "../../lib/store";
import { call, Entry, Guest, open, problem, say, useFeed } from "./client";
import "./wall.css";

const Context = createContext<{
  guest: Guest;
  refresh: () => void;
  revision: number;
}>(null!);
function relative(date: string) {
  const minutes = Math.floor((Date.now() - Date.parse(date)) / 60000);
  return minutes < 1
    ? "Just now"
    : minutes < 60
      ? minutes + "m ago"
      : minutes < 1440
        ? Math.floor(minutes / 60) + "h ago"
        : Math.floor(minutes / 1440) + "d ago";
}
function Avatar({ person }: { person: Entry | Guest }) {
  return (
    <span aria-hidden className="wall-avatar">
      {person.avatar}
    </span>
  );
}
function Editor({
  item,
  post,
  reply,
  done,
}: {
  item?: Entry;
  post?: string;
  reply?: Entry;
  done?: () => void;
}) {
  const { guest, refresh } = useContext(Context);
  const [body, set] = useState(item?.body ?? ""),
    [category, choose] = useState(
      item?.category ??
        guest.categories.find((c) => c.name === "General Discussion")?.name ??
        guest.categories[0]?.name,
    ),
    [saving, busy] = useState(false);
  useEffect(() => {
    if (!guest.categories.some((c) => c.name === category))
      choose(guest.categories[0]?.name);
  }, [guest.categories, category]);
  const comment = post || item?.post,
    limit = comment ? guest.commentLimit : guest.postLimit,
    length = [...body].length;
  return (
    <form
      className="wall-editor"
      onSubmit={async (e) => {
        e.preventDefault();
        if (saving) return;
        busy(true);
        try {
          await call({
            op: "write",
            body,
            category: comment ? undefined : category,
            id: item?.id,
            post,
            reply: reply?.id,
          });
          set("");
          done?.();
          refresh();
          say(
            item
              ? "Changes saved"
              : comment
                ? "Comment posted"
                : "Published on the Wall",
          );
        } catch (e) {
          problem(e);
        } finally {
          busy(false);
        }
      }}
    >
      {!comment && (
        <div className="wall-row">
          <Avatar person={guest} />
          <strong>{guest.name}</strong>
        </div>
      )}
      <textarea
        aria-label={comment ? "Comment" : "Post text"}
        placeholder={
          comment
            ? "Write a kind response…"
            : "What’s on your mind?  মনের কথা লিখুন…"
        }
        rows={comment ? 2 : 3}
        value={body}
        required
        onChange={(e) => set(e.target.value)}
      />
      <div className="wall-row">
        {!comment && (
          <select
            aria-label="Post category"
            value={category}
            onChange={(e) => choose(e.target.value)}
          >
            {guest.categories.map((c) => (
              <option key={c.name} value={c.name}>
                {c.icon} {topicLabel(c.name)}
              </option>
            ))}
          </select>
        )}
        <small className="ml-auto">
          {length}/{limit}
        </small>
        <button
          className="primary"
          disabled={
            saving || !body.trim() || length > limit || (!comment && !category)
          }
        >
          <Send size={16} />
          {item ? "Save" : reply ? "Reply" : comment ? "Send" : "Post"}
        </button>
      </div>
    </form>
  );
}
const feelings = ["Like", "Love", "Funny", "Sad", "Support"];
function Reactions({ item }: { item: Entry }) {
  const { refresh } = useContext(Context);
  const [pending, set] = useState<string | null>();
  const [saving, busy] = useState(false);
  useEffect(() => set(undefined), [item]);
  const kind = pending === undefined ? item.kind : pending;
  const count = item.reactions + Number(!!kind) - Number(!!item.kind);
  return (
    <div className="wall-row feelings">
      {["👍", "💜", "😂", "😢", "🤝"].map((emoji, i) => (
        <motion.button
          type="button"
          key={emoji}
          title={feelings[i]}
          aria-label={feelings[i]}
          aria-pressed={kind === feelings[i]}
          disabled={saving}
          whileTap={{ scale: 1.2 }}
          onClick={async () => {
            const next = kind === feelings[i] ? null : feelings[i];
            set(next);
            busy(true);
            try {
              await call({ op: "react", id: item.id, kind: next });
              refresh();
            } catch (e) {
              set(undefined);
              problem(e);
            } finally {
              busy(false);
            }
          }}
        >
          {emoji}
        </motion.button>
      ))}
      <small>
        {count} {count === 1 ? "reaction" : "reactions"}
      </small>
    </div>
  );
}
function Card({
  item,
  respond,
}: {
  item: Entry;
  respond?: (item: Entry) => void;
}) {
  const { refresh } = useContext(Context);
  const [panel, show] = useState(""),
    [menu, toggle] = useState(false);
  const close = () => show("");
  async function act(op: string, reason?: string) {
    try {
      await call({ op, id: item.id, reason });
      close();
      refresh();
      say(
        op === "report"
          ? "Sent to moderators"
          : op === "delete"
            ? "Deleted"
            : op === "block"
              ? "Identity blocked"
              : "Request sent",
      );
    } catch (e) {
      problem(e);
    }
  }
  return (
    <motion.article
      initial={{ y: 6, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className={item.post ? "wall-comment" : "wall-card"}
    >
      <div className="wall-row wall-byline">
        <Avatar person={item} />
        <div>
          <strong>
            {item.name}
            {item.mine ? " · You" : ""}
          </strong>
          <small className="block">{relative(item.created)}</small>
        </div>
        {item.category && (
          <span className="wall-badge">{topicLabel(item.category)}</span>
        )}
        <button
          className="ml-auto"
          aria-label="More options"
          aria-expanded={menu}
          onClick={() => toggle(!menu)}
        >
          <Ellipsis />
        </button>
      </div>
      {menu && (
        <div className="wall-row justify-end">
          {(item.mine ? ["Edit", "Delete"] : ["Report", "Block"]).map(
            (label) => (
              <button
                key={label}
                onClick={() => {
                  toggle(false);
                  show(label);
                }}
              >
                {label === "Report" && <Flag size={15} />}
                {label}
              </button>
            ),
          )}
        </div>
      )}
      {item.quote && <blockquote>{item.quote}</blockquote>}
      <p dir="auto" className="wall-body">
        {item.body}
      </p>
      <Reactions item={item} />
      {!item.post ? (
        <div className="wall-row wall-actions">
          <button onClick={() => show("Comments")}>
            <MessageCircle />
            {item.comments} {item.comments === 1 ? "comment" : "comments"}
          </button>
          {!item.mine && item.incoming && (
            <button onClick={() => show("Request chat")}>
              <MessagesSquare />
              Request chat
            </button>
          )}
          <button
            className="ml-auto"
            aria-label="Copy post link"
            onClick={async () => {
              const link = location.origin + "/wall?post=" + item.id;
              try {
                await navigator.clipboard.writeText(link);
                say("Link copied");
              } catch {
                prompt("Copy this post link", link);
              }
            }}
          >
            <Share2 />
          </button>
        </div>
      ) : (
        !item.reply && <button onClick={() => respond?.(item)}>Reply</button>
      )}
      {panel && (
        <Modal close={close}>
          <h2>{panel}</h2>
          {panel === "Edit" ? (
            <Editor item={item} done={close} />
          ) : panel === "Comments" ? (
            <Thread post={item.id} />
          ) : panel === "Report" ? (
            <div className="grid gap-1">
              {[
                "Threat",
                "Harassment",
                "Exploitation",
                "Personal information",
                "Spam",
                "Other harm",
              ].map((reason) => (
                <button key={reason} onClick={() => act("report", reason)}>
                  {reason}
                </button>
              ))}
            </div>
          ) : (
            <>
              <p>
                {panel === "Delete"
                  ? "Permanently delete your text?"
                  : panel === "Block"
                    ? "Hide each other’s content and end any private conversation?"
                    : "Send an invitation? Messages are only available after acceptance."}
              </p>
              <button
                className="primary"
                onClick={() =>
                  act(
                    panel === "Request chat" ? "request" : panel.toLowerCase(),
                  )
                }
              >
                {panel}
              </button>
            </>
          )}
        </Modal>
      )}
    </motion.article>
  );
}
function Thread({ post }: { post: string }) {
  const [reply, respond] = useState<Entry>();
  return (
    <>
      {reply && (
        <button onClick={() => respond(undefined)}>
          Reply to {reply.name} ×
        </button>
      )}
      <Editor post={post} reply={reply} done={() => respond(undefined)} />
      <Feed query={{ mode: "Latest", thread: post }} respond={respond} />
    </>
  );
}
function Feed({
  query,
  respond,
}: {
  query: object;
  respond?: (entry: Entry) => void;
}) {
  const { revision } = useContext(Context);
  const { page, error, loading, load } = useFeed(query, revision);
  return (
    <>
      {error && (
        <button role="alert" onClick={() => load()}>
          {error} Retry
        </button>
      )}
      {!page && loading && (
        <div className="wall-card wall-skeleton" role="status">
          Loading…
        </div>
      )}
      {page && !page.items.length && (
        <div className="wall-card text-center">
          <Feather className="mx-auto mb-3" />
          {respond
            ? "No comments yet. Start the conversation."
            : "No posts to show here yet."}
        </div>
      )}
      {page?.items.map((item) => (
        <Card item={item} key={item.id} respond={respond} />
      ))}
      {page?.cursor && (
        <button
          className="mx-auto"
          disabled={loading}
          onClick={() => load(true)}
        >
          Load more <ChevronDown />
        </button>
      )}
    </>
  );
}
const tabs = ["Latest", "Trending", "My Posts", "Inbox"];
export default function Wall() {
  const ready = useChat((s) => s.ready);
  const [guest, set] = useState<Guest>(),
    [error, warn] = useState(""),
    [attempt, retry] = useState(0);
  const [mode, select] = useState(tabs[0]),
    [category, filter] = useState<string>(),
    [post, focus] = useState<string>(),
    [revision, bump] = useState(0);
  const refresh = () => bump((v) => v + 1);
  const inbox = useInbox(ready && !!guest && !error);
  useEffect(() => {
    if (!ready) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    function update(area: string) {
      if (area === "categories") {
        filter(undefined);
        retry((v) => v + 1);
      }
      if (area === "feed" && !timer)
        timer = setTimeout(() => {
          timer = undefined;
          refresh();
        }, 450);
    }
    socket.on("wall:update", update);
    return () => {
      clearTimeout(timer);
      socket.off("wall:update", update);
      if (socket.connected) socket.emit("wall", { op: "leave" }, () => {});
    };
  }, [ready]);
  useEffect(() => {
    focus(new URLSearchParams(location.search).get("post") || undefined);
  }, []);
  useEffect(() => {
    if (!ready) {
      set(undefined);
      return;
    }
    let active = true;
    warn("");
    open().then(
      (g) => {
        if (active) {
          set(g);
          refresh();
        }
      },
      (e) => {
        if (active) warn(e.message);
      },
    );
    return () => {
      active = false;
    };
  }, [ready, attempt]);
  function navigate(next: string) {
    select(next);
    focus(undefined);
    filter(undefined);
    history.replaceState(null, "", "/wall");
    window.scrollTo(0, 0);
  }
  return (
    <main className="wall">
      <aside>
        <h1>
          Anonymous
          <br />
          <em>Wall</em>
        </h1>
        <div className="wall-tabs">
          {[Clock3, Flame, Feather, Bell].map((Icon, n) => (
            <button
              key={n}
              aria-pressed={mode === tabs[n] && !post}
              onClick={() => navigate(tabs[n])}
            >
              <Icon size={19} />
              {tabs[n]}
              {n === 3 && !!inbox.data?.unread && <b>{inbox.data.unread}</b>}
            </button>
          ))}
        </div>
        <Link href="/" className="wall-back">
          ← Random Chat
        </Link>
      </aside>
      <section className="wall-stream">
        {!ready || !guest || error ? (
          <div className="wall-card" role="status">
            {error || "Connecting to the Wall…"}
            {error && (
              <button onClick={() => retry((v) => v + 1)}>Retry</button>
            )}
          </div>
        ) : (
          <Context.Provider value={{ guest, revision, refresh }}>
            {mode === "Inbox" ? (
              inbox.error ? (
                <button onClick={inbox.reload}>{inbox.error} Retry</button>
              ) : inbox.data ? (
                <Inbox
                  data={inbox.data}
                  view={(id) => {
                    select("Latest");
                    focus(id);
                    history.replaceState(null, "", "/wall?post=" + id);
                  }}
                />
              ) : (
                <div className="wall-card wall-skeleton">Loading inbox…</div>
              )
            ) : (
              <>
                {post ? (
                  <button onClick={() => navigate("Latest")}>
                    ← All posts
                  </button>
                ) : (
                  <>
                    <div className="wall-card">
                      <Editor
                        done={() => {
                          navigate("Latest");
                        }}
                      />
                      <small className="wall-tip">
                        Public · 18+ · Keep names and contact details private.
                      </small>
                    </div>
                    <div className="wall-scroll">
                      {[{ name: "All", icon: "" }, ...guest.categories].map(
                        (c) => (
                          <button
                            key={c.name}
                            aria-pressed={(category ?? "All") === c.name}
                            onClick={() =>
                              filter(c.name === "All" ? undefined : c.name)
                            }
                          >
                            {c.icon} {topicLabel(c.name)}
                          </button>
                        ),
                      )}
                    </div>
                  </>
                )}
                <Feed query={{ mode, category, post }} />
              </>
            )}
          </Context.Provider>
        )}
      </section>
      <aside className="wall-guide wall-card">
        <ShieldCheck />
        <h3>Keep it anonymous</h3>
        <p>
          18+ only. Leave out names, contacts and links. Be kind. Report
          threats, exploitation or harassment using ···.
        </p>
        <p>
          Clearing browser data may permanently remove access to your posts.
        </p>
        <Link href="/guidelines">Community guidelines ↗</Link>
      </aside>
    </main>
  );
}
