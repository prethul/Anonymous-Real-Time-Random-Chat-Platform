"use client";
import { ArrowRight, ShieldCheck, X } from "lucide-react";
import Link from "next/link";
import { MessagesSquare } from "lucide-react";
import Image from "next/image";
import { useState, useRef, useEffect } from "react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { interests, join, Selection } from "@ochena/shared";
import { brand, bnInterests, pages } from "../lib/copy";
import { socket, useChat, set } from "../lib/store";
import { Art } from "./art";
export function Modal({
  children,
  close,
}: {
  children: React.ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const notice = useChat((s) => s.notice);
  const english = useChat((s) => s.en);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} onCancel={close}>
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <button
          className="close"
          aria-label={useChat((s) => s.en) ? "Close" : "বন্ধ করুন"}
          onClick={close}
        >
          <X />
        </button>
        {children}
        {notice && (
          <div className="modal-feedback" role="status">
            {notice[+english]}
          </div>
        )}
      </motion.div>
    </dialog>
  );
}
export function Home() {
  const { en, ready, selection, stage } = useChat(),
    i = +en;
  const router = useRouter();
  const [open, show] = useState(false),
    [chosen, choose] = useState<Selection["interests"]>(
      selection?.interests || [],
    );
  const active = stage === "chat" || stage === "search";
  return (
    <main className="landing">
      <div className="intro">
        <h1>
          {brand.title[i][0]}{" "}
          <em>
            {brand.title[i][1]}
            <svg
              className="scribble"
              viewBox="0 0 310 25"
              preserveAspectRatio="none"
              aria-hidden
            >
              <path pathLength="1" d="M5 19 Q127 -4 303 10 Q198 7 137 20" />
            </svg>
          </em>
        </h1>
        <p>{brand.subtitle[i]}</p>
        <motion.button
          whileTap={{ scale: 0.97 }}
          className="start-chat"
          onClick={() => (active ? router.push("/chat") : show(true))}
        >
          {active ? (en ? "Return to chat" : "চ্যাটে ফিরুন") : brand.cta[i]}
          <ArrowRight size={22} />
        </motion.button>
        <Link className="wall-entry" href="/wall">
          <MessagesSquare />
          <span>
            <strong>{en ? "Anonymous Wall" : "অ্যানোনিমাস ওয়াল"}</strong>
            <small>
              {en
                ? "Read stories, share a thought, join in"
                : "গল্প পড়ুন, মনের কথা লিখুন"}
            </small>
          </span>
          <ArrowRight size={19} />
        </Link>
        <div className="trust-line">
          <ShieldCheck size={17} />
          {en ? "Anonymous chat" : "পরিচয় গোপন"}
          <i />
          {en ? "18+ only" : "শুধু ১৮+"}
        </div>
      </div>
      <Art en={en} />
      {open && (
        <Modal close={() => show(false)}>
          <div className="consent-portraits" aria-hidden>
            {["boy", "girl"].map((person) => (
              <Image
                key={person}
                src={"/rooftop/" + person + ".png"}
                width={52}
                height={52}
                alt=""
              />
            ))}
          </div>
          <h2>{en ? "Before you chat" : "কথা শুরুর আগে"}</h2>
          <p>
            {en
              ? "Optional • Choose up to 3 interests"
              : "চাইলে ৩টি পর্যন্ত আগ্রহ বেছে নিন"}
          </p>
          <div className="chips">
            {interests.map((item, n) => {
              const on = chosen.includes(item);
              return (
                <motion.button
                  whileTap={{ scale: 0.94 }}
                  key={item}
                  aria-pressed={on}
                  disabled={!on && chosen.length === 3}
                  onClick={() =>
                    choose(
                      on ? chosen.filter((v) => v !== item) : [...chosen, item],
                    )
                  }
                >
                  {en ? item : bnInterests[n]}
                </motion.button>
              );
            })}
          </div>
          <p>
            {pages.guidelines[1][i]} {pages.guidelines[2][i]}
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              const parsed = join.safeParse({
                interests: chosen,
                adult: data.has("adult"),
                rules: data.has("rules"),
              });
              if (parsed.success && ready) {
                set({ selection: parsed.data });
                socket.emit("queue:join", parsed.data);
                show(false);
                if (location.pathname !== "/chat") router.push("/chat");
              }
            }}
          >
            <label>
              <input name="adult" type="checkbox" required />
              {en
                ? "I am 18 or older (self-declared)"
                : "আমার বয়স ১৮ বা বেশি (নিজের ঘোষণা)"}
            </label>
            <label>
              <input name="rules" type="checkbox" required />
              {en
                ? "I accept the community guidelines"
                : "আমি কমিউনিটির নিয়ম মেনে চলব"}
            </label>
            <button className="primary w-full mt-5" disabled={!ready}>
              {ready
                ? en
                  ? "Find someone"
                  : "কাউকে খুঁজুন"
                : en
                  ? "Connecting…"
                  : "সংযোগ হচ্ছে…"}
              <ArrowRight />
            </button>
          </form>
        </Modal>
      )}
    </main>
  );
}
