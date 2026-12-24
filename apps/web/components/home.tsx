"use client";
import {
  ArrowRight,
  UsersRound,
  MessageCircle,
  ShieldCheck,
  X,
  Check,
  Music,
  Clapperboard,
  Gamepad2,
  Cpu,
  CodeXml,
  Volleyball,
  Trophy,
  Sparkles,
  BookOpen,
  Plane,
  GraduationCap,
  BriefcaseBusiness,
  Utensils,
  Languages,
  MessagesSquare,
} from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { useState, useRef, useEffect } from "react";
import { motion, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import { interests, join, Selection } from "@ochena/shared";
import { brand, interestLabel, pages } from "../lib/copy";
import { socket, useChat, set } from "../lib/store";
import { Art } from "./art";
export function Modal({
  children,
  close,
  preChat = false,
}: {
  children: React.ReactNode;
  close: () => void;
  preChat?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const reduced = useReducedMotion();
  const [closing, setClosing] = useState(false);
  function dismiss() {
    if (!preChat) return close();
    if (!reduced) return setClosing(true);
    finishClose();
  }
  function finishClose() {
    ref.current?.close();
    close();
  }
  const notice = useChat((s) => s.notice);
  const english = useChat((s) => s.en);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className={preChat ? "pre-chat" : undefined}
      data-closing={closing || undefined}
      aria-labelledby={preChat ? "pre-chat-title" : undefined}
      onCancel={(e) => {
        if (preChat) e.preventDefault();
        dismiss();
      }}
    >
      <motion.div
        initial={preChat && reduced ? false : { opacity: 0, y: 14 }}
        animate={closing ? { opacity: 0, y: 8 } : { opacity: 1, y: 0 }}
        transition={preChat ? { duration: closing ? 0.14 : 0.2 } : undefined}
        onAnimationComplete={closing ? finishClose : undefined}
      >
        <button
          className="close"
          aria-label={english ? "Close" : "বন্ধ করুন"}
          onClick={dismiss}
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
export const interestIcons = {
  Music,
  Movies: Clapperboard,
  Gaming: Gamepad2,
  Technology: Cpu,
  Programming: CodeXml,
  Football: Volleyball,
  Cricket: Trophy,
  Anime: Sparkles,
  Books: BookOpen,
  Travel: Plane,
  "University Life": GraduationCap,
  Career: BriefcaseBusiness,
  Food: Utensils,
  "English Practice": Languages,
  "Random Talk": MessagesSquare,
};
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
        <div className="chat-options">
          <section>
            <MessageCircle size={22} aria-hidden />
            <h2>{en ? "1 on 1 Chat" : "একান্ত চ্যাট"}</h2>
            <small>
              {en
                ? "Talk privately with a random stranger."
                : "অচেনা কারও সাথে একান্তে কথা বলুন।"}
            </small>
            <motion.button
              whileTap={{ scale: 0.97 }}
              className="start-chat"
              onClick={() => (active ? router.push("/chat") : show(true))}
            >
              {active ? (en ? "Return to chat" : "চ্যাটে ফিরুন") : brand.cta[i]}
              <ArrowRight size={22} />
            </motion.button>
          </section>
          <section>
            <div>
              <UsersRound size={22} aria-hidden />
              <span>{en ? "Up to 6 people" : "সর্বোচ্চ ৬ জন"}</span>
            </div>
            <h2>{en ? "Group Chat" : "গ্রুপ চ্যাট"}</h2>
            <small>
              {en
                ? "Join a room or start your own."
                : "রুমে যোগ দিন অথবা নিজেই খুলুন।"}
            </small>
            <Link className="explore" href="/groups">
              {en ? "Explore Rooms" : "রুম দেখুন"}
              <ArrowRight size={18} />
            </Link>
          </section>
        </div>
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
        <Modal preChat close={() => show(false)}>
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
          <h2 id="pre-chat-title">{en ? "Before you chat" : "কথা শুরুর আগে"}</h2>
          <p id="interest-help">
            {en
              ? "Optional · Choose up to 3 interests"
              : "চাইলে ৩টি পর্যন্ত আগ্রহ বেছে নিন"}
          </p>
          <div className="chips" role="group" aria-labelledby="interest-help">
            {interests.map((item, n) => {
              const on = chosen.includes(item);
              const Icon = on ? Check : interestIcons[item];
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
                  <Icon size={16} aria-hidden /> {interestLabel(item, en, n)}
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
                  ? "Find Someone to Chat"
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
