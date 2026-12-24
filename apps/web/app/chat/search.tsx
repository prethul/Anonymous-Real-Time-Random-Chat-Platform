import { motion } from "motion/react";
import { interests } from "@ochena/shared";
import { Tea } from "../../components/hello";
import { interestIcons } from "../../components/home";
import { Timer } from "../../components/timer";
import { interestLabel } from "../../lib/copy";
import { useChat } from "../../lib/store";

export function Search({ cancel }: { cancel: () => void }) {
  const { en, ready, random, selection, since } = useChat();
  return (
    <motion.main
      className="waiting"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <Tea />
      <h2 role="status">
        {en
          ? ready
            ? "Looking for someone to chat with…"
            : "Reconnecting…"
          : ready
            ? "কথা বলার জন্য কাউকে খুঁজছি…"
            : "আবার সংযোগ হচ্ছে…"}
      </h2>
      <Timer since={since} />
      <div className="chips justify-center">
        {selection?.interests.map((v) => {
          const Icon = interestIcons[v];
          return (
            <span key={v}>
              <Icon size={16} aria-hidden />{" "}
              {interestLabel(v, en, interests.indexOf(v))}
            </span>
          );
        })}
      </div>
      <p aria-live="polite">
        {!ready
          ? en
            ? "You’re offline for the moment."
            : "আপাতত সংযোগ নেই।"
          : random
            ? en
              ? "Still looking. We’re trying other interests too."
              : "আরেকটু অপেক্ষা করুন। এখন সব আগ্রহের মানুষদের মধ্যে খুঁজছি।"
            : en
              ? "Take a moment. You can cancel anytime."
              : "একটু অপেক্ষা করুন। চাইলে যেকোনো সময় থামতে পারেন।"}
      </p>

      <button className="outline" onClick={cancel}>
        {en ? "Cancel Search" : "খোঁজা বন্ধ করুন"}
      </button>
    </motion.main>
  );
}
