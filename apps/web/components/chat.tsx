"use client";
import {
  Ban,
  Flag,
  LogOut,
  SkipForward,
  Smile,
  Send,
  ArrowDown,
  LockKeyhole,
  Check,
  CheckCheck,
  Heart,
} from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Match, reasons, report } from "@ochena/shared";
import { useChat, socket, send, set } from "../lib/store";
import { Hello } from "./hello";
import { bnReasons } from "../lib/copy";
import { Modal } from "./home";
import { Timer } from "./timer";
import { SoundControls } from "./sound-controls";
import { ChatWallpaperLayer, ChatWallpaperPicker } from "./chat-wallpaper";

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
  const empty = !messages.length && !pending;
  const composer = useRef<HTMLDivElement>(null);
  const emojiToggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!emoji) return;
    if (!live) {
      pick(false);
      return;
    }
    function outside(e: PointerEvent) {
      if (e.target instanceof Node && !composer.current?.contains(e.target))
        pick(false);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        pick(false);
        emojiToggle.current?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [emoji, live]);

  const t = (bn: string, english: string) => (en ? english : bn);
  const bottom = () => {
    const el = list.current;
    if (el) el.scrollTop = el.scrollHeight;
  };
  useEffect(() => {
    if (!empty && (!below || pending)) bottom();
  }, [messages, pending, below, empty]);
  // Keep the latest message in view on keyboard or composer resize, without
  // moving someone who has scrolled up to read earlier messages.
  useEffect(() => {
    const el = list.current;
    if (!el || empty || below) return;
    const observer = new ResizeObserver(bottom);
    observer.observe(el);
    return () => observer.disconnect();
  }, [empty, below]);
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
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      <div className="chathead">
        <div className="flex items-center gap-3">
          <span className="avatar" aria-hidden="true" data-live={live}>
            <svg viewBox="0 0 44 44" width="44" height="44" fill="none">
              <path
                d="M22 1C35-1 45 10 43 24S33 43 21 43 0 34 1 21 10 2 22 1"
                fill="#e2d6f7"
              />
              <path
                d="M15 18v3m14-4v3m-13 6q6 7 13-1"
                stroke="#533971"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <path
                d="M10 24h3m18-1h3"
                stroke="#de999f"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </svg>
          </span>
          <div>
            <b>{t("অচেনা মানুষ", "Stranger")}</b>
            <small>
              <span role="status" className={live ? "online-text" : undefined}>
                {!ready
                  ? t("আবার সংযোগ হচ্ছে…", "Reconnecting…")
                  : away
                    ? t("সংযোগ বিচ্ছিন্ন", "Disconnected")
                    : t("অনলাইন", "Online")}
              </span>
              <span aria-hidden>·</span>
              <Timer since={since} />
            </small>
          </div>
        </div>
        <SoundControls en={en} />
        <ChatWallpaperPicker en={en} />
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
            className="next-chat"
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
      <div className="message-stage">
        <ChatWallpaperLayer />
        <div
          className={empty ? "messages just-met" : "messages"}
          role="log"
          aria-label={t("কথোপকথন", "Conversation")}
          tabIndex={0}
          ref={list}
          onScroll={(e) => {
            const el = e.currentTarget;
            more(el.scrollHeight - el.scrollTop - el.clientHeight > 90);
          }}
        >
          <Hello
            common={common}
            en={en}
            reunited={match.reunited}
            empty={empty}
            canSuggest={!text && live}
            choose={(line) => {
              edit(line);
              pick(false);
              input.current?.focus();
            }}
          />
          {messages.map((m, index) => (
            <motion.article
              key={m.id}
              initial={{ opacity: 0, y: 3 }}
              transition={{ duration: 0.16 }}
              animate={{ opacity: 1, y: 0 }}
              className={m.mine ? "mine" : "theirs"}
              data-grouped={
                index > 0 &&
                messages[index - 1].mine === m.mine &&
                m.time - messages[index - 1].time < 120000
              }
            >
              <span className="sr-only">
                {m.mine ? t("আপনি", "You") : t("অচেনা মানুষ", "Stranger")} ·{" "}
              </span>
              <span dir="auto">{m.text}</span>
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
                    <Heart
                      size={16}
                      fill={m.reacted ? "currentColor" : "none"}
                    />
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
                    <CheckCheck
                      size={15}
                      aria-label={t("পৌঁছেছে", "Delivered")}
                    />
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
                <small>{t("পাঠানো হচ্ছে…", "Sending…")}</small>
              )}
            </article>
          )}
        </div>
      </div>
      <div className="compose-area">
        <div role="status" className="typing">
          {typing && live && (
            <>
              <span aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              {t("অপরজন লিখছেন…", "Stranger is typing…")}
            </>
          )}
        </div>
        {below && !empty && (
          <button
            className="down"
            onClick={bottom}
            title={t("নিচে যান", "Scroll down")}
          >
            <ArrowDown />
          </button>
        )}
        <div
          className="composer"
          ref={composer}
          onBlur={(event) => {
            if (
              event.relatedTarget &&
              !event.currentTarget.contains(event.relatedTarget)
            )
              pick(false);
          }}
        >
          <button
            ref={emojiToggle}
            aria-expanded={emoji}
            title={t("ইমোজি", "Emoji")}
            disabled={!live}
            onClick={() => pick(!emoji)}
          >
            <Smile />
          </button>
          {emoji && live && (
            <div
              className="emoji"
              role="group"
              aria-label={t("ইমোজি বেছে নিন", "Choose an emoji")}
            >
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
          <textarea
            ref={input}
            aria-label={t("বার্তা", "Message")}
            onFocus={() => pick(false)}
            autoComplete="off"
            enterKeyHint="send"
            dir="auto"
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
            className="send-chat"
            title={t("পাঠান", "Send")}
            disabled={!text.trim() || !live || !!pending}
            onClick={submit}
          >
            <Send />
          </button>
        </div>
        <small className="privacy-line">
          <LockKeyhole size={13} />
          {t(
            "নাম, ঠিকানা আর ফোন নম্বর নিজের কাছেই রাখুন।",
            "Keep your name, address and phone number private.",
          )}
        </small>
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
                aria-label={t("বিবরণ (ঐচ্ছিক)", "Details (optional)")}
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
