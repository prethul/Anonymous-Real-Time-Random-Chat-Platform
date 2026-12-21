"use client";
import {
  ArrowRight,
  UserRoundCheck,
  VenetianMask,
  Zap,
  MapPin,
  X,
} from "lucide-react";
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
    <main className="hero">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <Art />
      </motion.div>
      <motion.h1
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.08 }}
      >
        {brand.title[i].split(" ")[0]}{" "}
        <em>{brand.title[i].split(" ").slice(1).join(" ")}</em>
      </motion.h1>
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.15 }}
      >
        {brand.subtitle[i]}
      </motion.p>
      <motion.button
        whileTap={{ scale: 0.96 }}
        className="primary cta"
        onClick={() => (active ? router.push("/chat") : show(true))}
      >
        {active ? (en ? "Return to chat" : "চ্যাটে ফিরুন") : brand.cta[i]}{" "}
        <ArrowRight />
      </motion.button>
      <div className="features">
        {[VenetianMask, UserRoundCheck, Zap, MapPin].map((Icon, n) => (
          <span key={n}>
            <Icon size={18} />
            {
              (en
                ? [
                    "Anonymous Chat",
                    "No Registration",
                    "Real-time Connection",
                    "Bangladesh Community",
                  ]
                : [
                    "পরিচয় গোপন",
                    "নিবন্ধন লাগে না",
                    "তাৎক্ষণিক সংযোগ",
                    "বাংলাদেশি কমিউনিটি",
                  ])[n]
            }
          </span>
        ))}
      </div>
      {open && (
        <Modal close={() => show(false)}>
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
