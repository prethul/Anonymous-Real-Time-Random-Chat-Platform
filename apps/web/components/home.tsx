"use client";
import {
  ArrowRight,
  ShieldCheck,
  X,
  MessageCircleMore,
  SquarePen,
  UsersRound,
  Users,
  Megaphone,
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
import { brand, bnInterests, pages } from "../lib/copy";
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
const features = [
  {
    icon: MessageCircleMore,
    title: ["পরিচয় গোপন রেখে চ্যাট", "Anonymous Chat"],
    text: ["নিরাপদে মন খুলে কথা বলুন।", "Talk freely & safely"],
  },
  {
    icon: UsersRound,
    title: ["নতুন বন্ধু খুঁজুন", "Find New Friends"],
    text: ["সহপাঠীদের সাথে পরিচিত হোন।", "Connect with UUians"],
  },
  {
    icon: Megaphone,
    title: ["ক্যাম্পাস ওয়াল", "Campus Wall"],
    text: ["লিখুন, প্রশ্ন করুন, সাহায্য নিন।", "Share, ask & get help"],
  },
  {
    icon: Users,
    title: ["যোগাযোগ বাড়ান", "Build Your Network"],
    text: ["ক্যাম্পাস জীবন সহজ করুন।", "Make campus life easier"],
  },
];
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
      <section className="campus-hero">
        <Art en={en} />
        <div className="intro">
          <div className="university">
            <svg
              viewBox="0 0 60 76"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              aria-hidden
            >
              <path d="M2 3H58V42Q58 63 30 73Q2 63 2 42Z" />
              <path d="M30 3V70M2 30H58" />
              <path fill="currentColor" d="M6 34H26V66Q6 56 6 42Z" />
              <path
                stroke="white"
                strokeWidth="2"
                d="M10 42Q14 41 16 44Q19 41 22 42V50L16 52L10 50ZM16 44V52"
              />
              <path d="M9 22H23M11 19V14M16 19V14M21 19V14M8 12L16 8L24 12M37 44L44 40L51 44L44 48ZM40 46V51Q44 54 48 51V46M36 12Q40 11 44 14Q48 11 52 12V22L44 24L36 22ZM44 14V24" />
            </svg>
            <span>
              Uttara
              <br />
              University
            </span>
          </div>
          <h1 aria-label={brand.name}>
            <strong>UU</strong> Connecting
            <svg className="campus-bubble" viewBox="0 0 96 77" aria-hidden>
              <defs>
                <linearGradient id="chat-blue" x2="0" y2="1">
                  <stop stopColor="#067aff" />
                  <stop offset="1" stopColor="#002bce" />
                </linearGradient>
              </defs>
              <path
                fill="url(#chat-blue)"
                stroke="white"
                strokeWidth="2"
                d="M32 2H64A30 30 0 0 1 64 62H39L21 75Q16 77 17 70L19 59A30 30 0 0 1 32 2"
              />
              {[29, 48, 67].map((cx) => (
                <circle key={cx} cx={cx} cy="32" r="5.5" fill="white" />
              ))}
            </svg>
            <svg className="campus-spark" viewBox="0 0 44 52" aria-hidden>
              <path
                d="M4 23L14 4M15 33L36 20M21 47L40 44"
                stroke="currentColor"
                strokeWidth="5"
                strokeLinecap="round"
              />
            </svg>
            <svg className="campus-underline" viewBox="0 0 280 36" aria-hidden>
              <path fill="#8040ff" d="M0 27C81 0 242 -14 278 35Q185 -4 0 27" />
            </svg>
          </h1>
          <p>{brand.tagline[i]}</p>
          <div className="campus-actions">
            <motion.button
              whileTap={{ scale: 0.97 }}
              className="start-chat"
              onClick={() => (active ? router.push("/chat") : show(true))}
            >
              <MessageCircleMore aria-hidden />
              {active ? (en ? "Return to chat" : "চ্যাটে ফিরুন") : brand.cta[i]}
              <ArrowRight size={22} />
            </motion.button>
            <Link className="wall-entry" href="/wall">
              <SquarePen aria-hidden />
              {en ? "Post on Campus Wall" : "ক্যাম্পাস ওয়ালে লিখুন"}
            </Link>
          </div>
        </div>
      </section>
      <ul className="campus-features">
        {features.map(({ icon: Icon, title, text }) => (
          <li key={title[1]}>
            <Icon aria-hidden />
            <h2>{title[i]}</h2>
            <p>{text[i]}</p>
          </li>
        ))}
      </ul>
      <div className="trust-line">
        <ShieldCheck size={17} aria-hidden />
        {en
          ? "Independent student community · 18+ only"
          : "স্বাধীন শিক্ষার্থী কমিউনিটি · শুধু ১৮+"}
      </div>

      {open && (
        <Modal preChat close={() => show(false)}>
          <div className="consent-brand">
            <Image
              src="/campus/uu-logo.png"
              width={351}
              height={135}
              alt="Uttara University"
              unoptimized
            />
            <div>
              {brand.name}
              <small>
                {en
                  ? "Independent student community"
                  : "স্বাধীন শিক্ষার্থী কমিউনিটি"}
              </small>
            </div>
          </div>
          <div className="consent-intro">
            <div className="consent-bubble" aria-hidden>
              <MessageCircleMore />
            </div>
            <h2 id="pre-chat-title">
              {en ? "Start a Conversation" : "কথা শুরু করুন"}
            </h2>
            <p>
              {en
                ? "Choose a few topics to find a better match."
                : "পছন্দের কিছু বিষয় বেছে নিলে মিল খুঁজে পাওয়া সহজ হবে।"}
            </p>
          </div>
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
                  <Icon size={16} aria-hidden /> {en ? item : bnInterests[n]}
                </motion.button>
              );
            })}
          </div>
          <section className="consent-rules">
            <ShieldCheck size={22} aria-hidden />
            <div>
              <h3>{pages.guidelines[0][i]}</h3>
              <p>
                {pages.guidelines[1][i]} {pages.guidelines[2][i]}
              </p>
            </div>
          </section>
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
            <button className="consent-submit" disabled={!ready}>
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
