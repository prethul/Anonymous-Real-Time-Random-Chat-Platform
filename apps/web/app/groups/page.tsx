"use client";
import { useEffect, useState, useRef } from "react";
import { DoorOpen, Plus, Shuffle, UsersRound } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import type {
  GroupAction,
  GroupLine,
  GroupError,
  GroupState,
  GroupSummary,
} from "@ochena/shared";
import { Modal } from "../../components/home";
import { set, socket, useChat } from "../../lib/store";
import { errors } from "../../lib/copy";
import { playSound } from "../../lib/sound";
import { GroupRoom } from "./room";
import "../chat/chat.css";
import "../chat/wallpaper.css";
import "./groups.css";

type Entry =
  | { op: "create" }
  | { op: "random" }
  | { op: "join"; code: string; name: string };
const failures = {
  ...errors,
  full: ["রুমটি পূর্ণ।", "This room is full."],
  empty: ["কোনো রুম খালি নেই।", "No public rooms have space right now."],
  closed: [
    "রুমটি আর নেই অথবা লিংকটি সঠিক নয়।",
    "Room unavailable or invite invalid.",
  ],
};
function clearInvite() {
  if (location.hash) history.replaceState(history.state, "", location.pathname);
}
export default function Groups() {
  const { ready, en } = useChat();
  const [rooms, list] = useState<GroupSummary[]>();
  const [room, update] = useState<GroupState | null>(null);
  const active = useRef<{ id: string; me: string } | null>(null);
  const [entry, open] = useState<Entry>();
  const [busy, wait] = useState(false);
  const [failure, fail] = useState<GroupError | null>(null);
  const t = (english: string, bn: string) => (en ? english : bn);
  useEffect(() => {
    function invite() {
      const code = location.hash.slice(1);
      if (code) open({ op: "join", code, name: "" });
    }
    invite();
    window.addEventListener("hashchange", invite);
    function receive(next: GroupState | null) {
      active.current = next ? { id: next.id, me: next.me } : null;
      update(next);
      set({ groupOpen: !!next });
      if (next) {
        open(undefined);
        clearInvite();
      }
    }
    function line(id: string, l: GroupLine) {
      if (active.current?.id !== id) return;
      if (l.sender.id !== active.current.me) playSound("incoming", l.id);
      update((old) =>
        !old || old.id !== id || old.lines.some((x) => x.id === l.id)
          ? old
          : { ...old, lines: [...old.lines.slice(-49), l] },
      );
    }
    socket.on("group:line", line);
    socket.on("group:list", list);
    socket.on("group:state", receive);
    return () => {
      window.removeEventListener("hashchange", invite);
      socket.off("group:line", line);
      socket.off("group:list", list);
      socket.off("group:state", receive);
      set({ groupOpen: false });
      if (socket.connected && location.pathname !== "/groups")
        socket.emit("group", { op: "close" }, () => {});
    };
  }, []);
  useEffect(() => {
    if (!ready) return;
    socket
      .timeout(8000)
      .emit("group", { op: "sync" }, (err, error) =>
        fail(err ? "unavailable" : error),
      );
  }, [ready]);
  function run(action: GroupAction, done?: () => void) {
    if (busy || !ready || !socket.connected) return;
    wait(true);
    fail(null);
    socket.timeout(8000).emit("group", action, (err, error) => {
      wait(false);
      if (err || error) {
        fail(err ? "unavailable" : error);
        return;
      }
      done?.();
    });
  }
  const error = failure ? failures[failure][+en] : "";
  function dismiss() {
    open(undefined);
    clearInvite();
    fail(null);
  }
  if (room)
    return (
      <GroupRoom
        key={room.me}
        room={room}
        run={run}
        pending={busy}
        error={error}
        reset={() => fail(null)}
      />
    );
  return (
    <motion.main
      className="group-lobby"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <h1>{t("Group Chat", "গ্রুপ চ্যাট")}</h1>
      <p>
        {t(
          "Join a room or start your own. Up to 6 people per room.",
          "রুমে যোগ দিন অথবা নিজেই খুলুন। প্রতি রুমে সর্বোচ্চ ৬ জন।",
        )}
      </p>
      <div className="group-tools">
        <button
          className="primary"
          disabled={!ready}
          onClick={() => open({ op: "create" })}
        >
          <Plus size={18} />
          {t("Create Room", "রুম তৈরি করুন")}
        </button>
        <button
          className="outline"
          disabled={!ready || !rooms?.some((r) => r.count < 6)}
          onClick={() => open({ op: "random" })}
        >
          <Shuffle size={18} />
          {t("Join Random Room", "যেকোনো রুমে যোগ দিন")}
        </button>
      </div>
      <h2>{t("Public rooms", "পাবলিক রুম")}</h2>
      {!entry && error && (
        <p role="alert">
          {error}{" "}
          <button onClick={() => run({ op: "sync" })}>
            {t("Retry", "আবার চেষ্টা করুন")}
          </button>
        </p>
      )}
      {!ready || !rooms ? (
        <p role="status">{t("Connecting…", "সংযোগ হচ্ছে…")}</p>
      ) : rooms.length === 0 ? (
        <div className="empty-rooms">
          <DoorOpen aria-hidden />
          <strong>{t("No public rooms yet", "এখনও কোনো পাবলিক রুম নেই")}</strong>
          <small>
            {t(
              "Create the first room and invite someone.",
              "প্রথম রুম খুলে কাউকে আমন্ত্রণ জানান।",
            )}
          </small>
        </div>
      ) : (
        <ul>
          {rooms.map((r) => (
            <li key={r.id}>
              <strong dir="auto">{r.name}</strong>
              <span>
                <UsersRound size={17} />
                {r.count}/6
              </span>
              <button
                className="outline"
                disabled={r.count >= 6 || busy}
                onClick={() => open({ op: "join", code: r.id, name: r.name })}
              >
                {r.count >= 6 ? t("Full", "পূর্ণ") : t("Join", "যোগ দিন")}
              </button>
            </li>
          ))}
        </ul>
      )}
      {entry && (
        <Modal close={dismiss}>
          <h2>
            {entry.op === "create"
              ? t("Create Room", "রুম তৈরি করুন")
              : entry.op === "random"
                ? t("Join Random Room", "যেকোনো রুমে যোগ দিন")
                : entry.name || t("Room invitation", "রুমের আমন্ত্রণ")}
          </h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              const consent = { adult: true, rules: true } as const;
              if (entry.op === "create")
                run({
                  op: "create",
                  ...consent,
                  name: String(data.get("name")),
                  private: data.get("access") === "private",
                });
              else if (entry.op === "join")
                run({ op: "join", code: entry.code, ...consent });
              else run({ op: "random", ...consent });
            }}
          >
            {entry.op === "create" && (
              <>
                <label htmlFor="group-name">{t("Room name", "রুমের নাম")}</label>
                <input
                  id="group-name"
                  name="name"
                  maxLength={42}
                  required
                  autoComplete="off"
                  placeholder={t("e.g. Late night stories", "যেমন রাতের আড্ডা")}
                />
                <label htmlFor="group-access">
                  {t("Visibility", "রুমের ধরন")}
                </label>
                <select id="group-access" name="access">
                  <option value="public">{t("Public", "পাবলিক")}</option>
                  <option value="private">{t("Private", "প্রাইভেট")}</option>
                </select>
                <p>
                  {t(
                    "Public rooms appear here. Private rooms are open only to people with the invite link.",
                    "পাবলিক রুম তালিকায় দেখা যায়। প্রাইভেট রুমে শুধু লিংক দিয়ে যোগ দেওয়া যায়।",
                  )}
                </p>
              </>
            )}
            <label>
              <input type="checkbox" required />
              {t("I am 18 or older", "আমার বয়স ১৮ বা বেশি")}
            </label>
            <label>
              <input type="checkbox" required />
              <span>
                {t("I accept the ", "আমি ")}
                <Link href="/guidelines" target="_blank" className="underline">
                  {t("community guidelines", "কমিউনিটির নিয়ম")}
                </Link>
                {!en && " মেনে চলব"}
              </span>
            </label>
            {error && <p role="alert">{error}</p>}
            <div className="group-tools">
              <button type="button" className="outline" onClick={dismiss}>
                {t("Cancel", "বাতিল")}
              </button>
              <button className="primary" disabled={!ready || busy}>
                {entry.op === "create"
                  ? t("Create", "তৈরি করুন")
                  : t("Join Room", "যোগ দিন")}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </motion.main>
  );
}
