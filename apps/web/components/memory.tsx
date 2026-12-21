"use client";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import {
  ArrowRight,
  Download,
  Expand,
  LoaderCircle,
  Moon,
  Orbit,
  Share2,
  Sparkle,
} from "lucide-react";
import type { Ending } from "@ochena/shared";
import {
  dateInDhaka,
  Format,
  renderMemory,
  together,
} from "../lib/memory-card";
import { set, socket, toast, useChat } from "../lib/store";
import { Modal } from "./home";

type Post = Ending & { deadline: number };
function Keepsake({ memory, en }: { memory: Ending["memory"]; en: boolean }) {
  const [format, choose] = useState<Format>("square");
  const [preview, show] = useState(false);
  const [attempt, retry] = useState(0);
  const [failed, fail] = useState(false);
  const [asset, save] = useState<{ url: string; file: File; format: Format }>();
  useEffect(() => {
    let disposed = false,
      url = "";
    fail(false);
    save(undefined);
    renderMemory(memory, format)
      .then((blob) => {
        if (disposed) return;
        url = URL.createObjectURL(blob);
        save({
          url,
          file: new File([blob], "conversation-" + format + ".png", {
            type: "image/png",
          }),
          format,
        });
      })
      .catch(() => {
        if (!disposed) fail(true);
      });
    return () => {
      disposed = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [memory, format, attempt]);
  const ready = asset?.format === format;
  function download() {
    if (!asset) return;
    const a = document.createElement("a");
    a.href = asset.url;
    a.download = asset.file.name;
    document.body.append(a);
    a.click();
    a.remove();
    toast(["স্মৃতির ছবিটি ডাউনলোড হচ্ছে।", "Memory download started."]);
  }
  async function share() {
    if (!asset) return;
    try {
      const data = { files: [asset.file] };
      if (navigator.share && navigator.canShare?.(data)) {
        await navigator.share(data);
        return;
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
    }
    download();
  }
  const label = en ? "Preview Memory" : "স্মৃতি দেখুন";
  const alt = [
    together(memory.seconds),
    memory.delivered + (memory.delivered === 1 ? " message" : " messages"),
    memory.reactions + (memory.reactions === 1 ? " reaction" : " reactions"),
    dateInDhaka(memory.start),
    memory.quote,
  ].join(", ");
  return (
    <section className="keepsake">
      <div className="formats">
        {(["square", "story"] as const).map((f) => (
          <button key={f} aria-pressed={format === f} onClick={() => choose(f)}>
            {f === "square"
              ? en
                ? "Square · 1:1"
                : "স্কয়ার · ১:১"
              : en
                ? "Story · 9:16"
                : "স্টোরি · ৯:১৬"}
          </button>
        ))}
      </div>
      {failed ? (
        <button className="retry-card" onClick={() => retry((n) => n + 1)}>
          {en ? "Retry preview" : "আবার চেষ্টা করুন"}
        </button>
      ) : (
        <button
          className={"memory-preview " + format}
          aria-label={label}
          aria-describedby="card-description"
          disabled={!ready}
          onClick={() => show(true)}
        >
          {ready ? (
            <motion.img
              key={format}
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              src={asset.url}
              alt={alt}
            />
          ) : (
            <LoaderCircle className="spin" />
          )}
          <span>
            <Expand size={16} />
          </span>
        </button>
      )}
      <span className="sr-only" id="card-description">
        {alt}
      </span>
      <button
        className="preview-link"
        aria-label={en ? "Enlarge card" : "ছবি বড় করুন"}
        disabled={!ready}
        onClick={() => show(true)}
      >
        {label}
      </button>
      <div className="memory-actions">
        <button className="outline" disabled={!ready} onClick={download}>
          <Download size={17} />
          {en ? "Download Memory" : "ডাউনলোড করুন"}
        </button>
        <button className="outline" disabled={!ready} onClick={share}>
          <Share2 size={17} />
          {en ? "Share Memory" : "শেয়ার করুন"}
        </button>
      </div>
      {preview && ready && (
        <Modal close={() => show(false)}>
          <h2>{label}</h2>
          <img className="memory-full" src={asset.url} alt={alt} />
          <button className="primary w-full" onClick={download}>
            <Download size={18} />
            {en ? "Download Memory" : "ডাউনলোড করুন"}
          </button>
        </Modal>
      )}
    </section>
  );
}
export function AfterChat({ ending }: { ending: Post }) {
  const { ready, en, selection } = useChat();
  const [now, tick] = useState(Date.now);
  const { room, token, deadline, waiting, strangerLeft } = ending;
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
  const open = !!token && seconds > 0;
  useEffect(() => {
    if (!open) return;
    const timer = setInterval(() => tick(Date.now()), 250);
    return () => clearInterval(timer);
  }, [open]);
  function cancel() {
    if (token && ready) socket.emit("meet:cancel", { room, token });
  }
  return (
    <motion.main
      className="after-chat"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <div className="orbit-moon" aria-hidden>
        <Moon size={34} />
        <Sparkle size={12} />
        <Sparkle size={9} />
      </div>
      <h1>
        {en
          ? "Every conversation has its own story."
          : "প্রতিটি কথোপকথনেরই একটা গল্প থাকে।"}
      </h1>
      <p className="end-note">
        {strangerLeft
          ? en
            ? "The stranger left the chat."
            : "অপরজন চ্যাট ছেড়ে চলে গেছেন।"
          : en
            ? "Conversation ended"
            : "কথোপকথন শেষ হয়েছে।"}
      </p>
      <div className="memory-layout">
        <Keepsake memory={ending.memory} en={en} />
        <section className="reunion">
          <div role="status">
            {open ? (
              <h2>
                {waiting ? (
                  <>
                    <LoaderCircle size={24} className="spin" />
                    {en
                      ? "Waiting for the other stranger..."
                      : "অপরজনের জন্য অপেক্ষা করছি…"}
                  </>
                ) : en ? (
                  "Would you like to meet this stranger again?"
                ) : (
                  "আবার কি এই মানুষটির সাথে কথা বলতে চান?"
                )}
              </h2>
            ) : (
              <h2>
                {en
                  ? "Some moments are meant to be memories."
                  : "কিছু মুহূর্ত স্মৃতি হয়েই থাক।"}
              </h2>
            )}
          </div>
          {open && (
            <>
              <div className="meet-clock" role="timer">
                <motion.time
                  key={seconds}
                  initial={{ opacity: 0.45, y: 2 }}
                  animate={{ opacity: 1, y: 0 }}
                >
                  {Math.floor(seconds / 60)}:
                  {String(seconds % 60).padStart(2, "0")}
                </motion.time>
                <div>
                  <motion.i
                    animate={{ scaleX: Math.min(seconds / 120, 1) }}
                    transition={{ duration: 0.9, ease: "linear" }}
                  />
                </div>
              </div>
              <button
                className="primary"
                disabled={!ready}
                onClick={() =>
                  waiting
                    ? cancel()
                    : socket.emit("meet:accept", { room, token })
                }
              >
                <Orbit size={20} />
                {waiting
                  ? en
                    ? "Cancel Request"
                    : "অনুরোধ বাতিল করুন"
                  : en
                    ? "Meet Again"
                    : "আবার দেখা হোক"}
              </button>
            </>
          )}
          <button
            className={open ? "outline" : "primary"}
            disabled={!ready || !selection}
            onClick={() => selection && socket.emit("queue:join", selection)}
          >
            {en ? "Find Someone New" : "নতুন কাউকে খুঁজুন"}
            <ArrowRight size={18} />
          </button>
          <button
            disabled={!ready}
            onClick={() => {
              socket.emit("meet:dismiss", { room });
              set({ stage: "home", ending: undefined });
            }}
          >
            {en ? "Back home" : "শুরুতে ফিরুন"}
          </button>
        </section>
      </div>
    </motion.main>
  );
}
