"use client";
import {
  Ban,
  Flag,
  LogOut,
  SkipForward,
  Smile,
  Send,
  ArrowDown,
  UserRound,
  Check,
  CheckCheck,
  Heart,
} from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Match, interests, reasons, report } from "@ochena/shared";
import { useChat, socket, send, set } from "../lib/store";
import { bnReasons, bnInterests } from "../lib/copy";
import { Modal } from "./home";
import { Timer } from "./timer";

export function Chat({ match }: { match: Match }) {
  const { ready, en, typing, messages, pending, failed, retention } = useChat();
  const [modal, show] = useState<"report" | "block" | null>(null);
  const [text, edit] = useState(""),
    [emoji, pick] = useState(false),
    [below, more] = useState(false);
  const list = useRef<HTMLDivElement>(null),
    input = useRef<HTMLTextAreaElement>(null),
    last = useRef(0);
  const { room, away, common, since } = match;
  const live = ready && !away;
  const t = (bn: string, english: string) => (en ? english : bn);
  const bottom = () => {
    const el = list.current;
    if (el) el.scrollTop = el.scrollHeight;
  };
  useEffect(() => {
    if (!below || pending) bottom();
  }, [messages, typing, pending, below]);
  useEffect(() => {
    const el = input.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = Math.min(120, el.scrollHeight) + "px";
    }
  }, [text]);
  function change(value: string) {
    edit(value);
    if (!live) return;
    if (!value) socket.emit("chat:stop-typing", { room });
    else if (Date.now() - last.current > 1100) {
      socket.volatile.emit("chat:typing", { room });
      last.current = Date.now();
    }
  }
  function submit() {
    if (!text.trim() || !live || pending) return;
    const nonce = crypto.randomUUID();
    send({ room, text, nonce, id: nonce, mine: true, time: Date.now() });
    change("");
    pick(false);
    input.current?.focus();
  }
  return (
    <motion.main
      className="conversation"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <div className="chathead">
        <div className="flex items-center gap-3">
          <span className="avatar">
            <UserRound />
          </span>
          <div>
            <b>{t("অচেনা মানুষ", "Stranger")}</b>
            <small>
              {!ready
                ? t("পুনরায় সংযোগ হচ্ছে…", "Reconnecting…")
                : away
                  ? t("সংযোগ বিচ্ছিন্ন", "Disconnected")
                  : t("অনলাইন", "Online")}{" "}
              · <Timer since={since} />
            </small>
          </div>
        </div>
        <div className="actions">
          <button disabled={!ready} onClick={() => show("report")}>
            <Flag />
            {t("রিপোর্ট", "Report")}
          </button>
          <button disabled={!ready} onClick={() => show("block")}>
            <Ban />
            {t("ব্লক", "Block")}
          </button>
          <button
            className="primary"
            disabled={!ready}
            onClick={() => socket.emit("chat:next", { room })}
          >
            <SkipForward />
            {t("পরবর্তী", "Next")}
          </button>
          <button
            disabled={!ready}
            onClick={() => socket.emit("chat:leave", { room })}
          >
            <LogOut />
            {t("বের হোন", "Leave")}
          </button>
        </div>
      </div>
      {ready && away && (
        <motion.div
          className="connection-notice"
          role="status"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          {t(
            "অপরজনের সংযোগ বিচ্ছিন্ন হয়েছে। আবার সংযোগের জন্য অপেক্ষা করছি…",
            "The stranger lost connection. Waiting for them to reconnect…",
          )}
        </motion.div>
      )}
      <div
        className="messages"
        role="log"
        ref={list}
        onScroll={(e) => {
          const el = e.currentTarget;
          more(el.scrollHeight - el.scrollTop - el.clientHeight > 90);
        }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="system"
        >
          {match.reunited
            ? t(
                "কিছু সম্পর্ককে আরেকবার সুযোগ দেওয়া যায়।",
                "Some connections deserve a second chance.",
              )
            : t(
                "আপনি একজন নতুন মানুষের সাথে যুক্ত হয়েছেন।",
                "You’re connected with someone new.",
              )}
          <br />
          {t("ব্যক্তিগত তথ্য শেয়ার করবেন না।", "Keep personal details private.")}
          <div className="chips justify-center">
            {common.map((v) => (
              <span key={v}>
                {en ? v : bnInterests[interests.findIndex((x) => x === v)]}
              </span>
            ))}
          </div>
        </motion.div>
        {messages.map((m, index) => (
          <motion.article
            key={m.id}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            className={m.mine ? "mine" : ""}
          >
            {m.text}
            <small>
              {!m.mine && index >= messages.length - 50 ? (
                <button
                  className="react-heart"
                  aria-label={t("হার্ট দিন", "React with heart")}
                  aria-pressed={!!m.reacted}
                  disabled={!live}
                  onClick={() =>
                    socket.emit("chat:react", {
                      room,
                      id: m.id,
                      active: !m.reacted,
                    })
                  }
                >
                  <Heart size={16} fill={m.reacted ? "currentColor" : "none"} />
                </button>
              ) : (
                m.reacted && (
                  <Heart
                    size={15}
                    fill="currentColor"
                    aria-label={t("হার্ট", "Heart reaction")}
                  />
                )
              )}
              {new Date(m.time).toLocaleTimeString(en ? "en-GB" : "bn-BD", {
                hour: "2-digit",
                minute: "2-digit",
              })}
              {m.mine &&
                (m.delivered ? (
                  <CheckCheck size={15} aria-label={t("পৌঁছেছে", "Delivered")} />
                ) : (
                  <Check
                    size={14}
                    aria-label={t("সার্ভারে পৌঁছেছে", "Server received")}
                  />
                ))}
            </small>
          </motion.article>
        ))}
        {pending && (
          <article className="mine">
            {pending.text}
            {failed ? (
              <div className="flex">
                <button disabled={!live} onClick={() => send(pending)}>
                  {t("আবার পাঠান", "Retry")}
                </button>
                <button
                  onClick={() => {
                    if (!text) edit(pending.text);
                    set({ pending: undefined });
                  }}
                >
                  {text ? t("বাদ দিন", "Discard") : t("সম্পাদনা", "Edit")}
                </button>
              </div>
            ) : (
              <small>…</small>
            )}
          </article>
        )}
        {typing && (
          <small className="typing">
            {t("অপর প্রান্তের মানুষটি লিখছেন", "Stranger is typing")}
            <i>.</i>
            <i>.</i>
            <i>.</i>
          </small>
        )}
      </div>
      {below && (
        <button
          className="down"
          onClick={bottom}
          title={t("নিচে যান", "Scroll down")}
        >
          <ArrowDown />
        </button>
      )}
      <div className="composer">
        {emoji && (
          <div className="emoji">
            {Array.from("😊😅😂😍🥲😎🤔😄😭👍👋💜").map((e) => (
              <button
                key={e}
                onClick={() => {
                  if (text.length + e.length <= 1000) change(text + e);
                  pick(false);
                  input.current?.focus();
                }}
              >
                {e}
              </button>
            ))}
          </div>
        )}
        <button
          title={t("ইমোজি", "Emoji")}
          disabled={!live}
          onClick={() => pick(!emoji)}
        >
          <Smile />
        </button>
        <textarea
          ref={input}
          value={text}
          disabled={!live}
          rows={1}
          maxLength={1000}
          placeholder={t("বার্তা লিখুন…", "Write a message…")}
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing &&
              e.keyCode !== 229
            ) {
              e.preventDefault();
              submit();
            }
          }}
        />
        {text.length > 900 && <small>{1000 - text.length}</small>}
        <button
          className="primary"
          title={t("পাঠান", "Send")}
          disabled={!text.trim() || !live || !!pending}
          onClick={submit}
        >
          <Send />
        </button>
      </div>
      {modal && (
        <Modal close={() => show(null)}>
          <h2>
            {modal === "block"
              ? t("ব্লক করবেন?", "Block stranger?")
              : t("রিপোর্ট করুন", "Report stranger")}
          </h2>
          <p>
            {t(
              "চ্যাট শেষ হবে। এই সেশনে আর দেখা হবে না।",
              "This ends the chat and blocks this session.",
            )}
          </p>
          {modal === "block" ? (
            <button
              className="danger"
              disabled={!ready}
              onClick={() => socket.emit("chat:block", { room })}
            >
              {t("ব্লক করুন", "Confirm block")}
            </button>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const data = report.parse({
                  room,
                  ...Object.fromEntries(new FormData(e.currentTarget)),
                });
                socket.emit("chat:report", data);
                show(null);
              }}
            >
              <p>
                {en
                  ? `Moderators can review your report and up to 10 recent messages from both sides for ${retention} days.`
                  : `অভিযোগ ও দুই পক্ষের শেষ ১০টি পর্যন্ত বার্তা ${retention} দিন সংরক্ষিত থাকবে। মডারেটররা এগুলো দেখতে পারবেন।`}
              </p>
              <select name="reason" required aria-label={t("কারণ", "Reason")}>
                <option value="">{t("কারণ বাছুন", "Select reason")}</option>
                {reasons.map((r, i) => (
                  <option value={r} key={r}>
                    {en ? r : bnReasons[i]}
                  </option>
                ))}
              </select>
              <textarea
                name="description"
                maxLength={500}
                placeholder={t("বিবরণ (ঐচ্ছিক)", "Details (optional)")}
              />
              <button className="danger" disabled={!ready}>
                {t("রিপোর্ট জমা দিন", "Submit report")}
              </button>
            </form>
          )}
        </Modal>
      )}
    </motion.main>
  );
}
