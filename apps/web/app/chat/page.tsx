"use client";
import { Tea } from "../../components/hello";
import "./chat.css";
import "./wallpaper.css";
import { Timer } from "../../components/timer";
import { motion } from "motion/react";
import { interests } from "@ochena/shared";
import { MessageCircleOff, ArrowRight } from "lucide-react";
import { useChat, socket, set } from "../../lib/store";
import { bnInterests } from "../../lib/copy";
import { Home } from "../../components/home";
import { Chat } from "../../components/chat";
import { AfterChat } from "../../components/memory";
export default function Conversation() {
  const {
    stage,
    selection,
    match,
    random,
    since,
    en,
    ready,
    strangerLeft,
    ending,
  } = useChat();
  if (stage === "home") return <Home />;
  if (match) return <Chat key={match.room} match={match} />;
  if (ending) return <AfterChat key={ending.room} ending={ending} />;
  return (
    <motion.main
      key={stage}
      className="waiting"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
    >
      {stage === "search" ? (
        <>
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
            {selection?.interests.map((v) => (
              <span key={v}>{en ? v : bnInterests[interests.indexOf(v)]}</span>
            ))}
          </div>
          <p>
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
          <button
            className="outline"
            onClick={() => {
              delete sessionStorage.searching;
              if (socket.connected) socket.emit("queue:leave", { since });
              set({ stage: "home" });
            }}
          >
            {en ? "Cancel Search" : "খোঁজা বন্ধ করুন"}
          </button>
        </>
      ) : (
        <>
          <MessageCircleOff size={52} />
          <h2 role="status">
            {strangerLeft
              ? en
                ? "The stranger left the chat."
                : "অপরজন চ্যাট ছেড়ে চলে গেছেন।"
              : en
                ? "Conversation ended"
                : "কথোপকথন শেষ হয়েছে।"}
          </h2>
          <button
            className="primary"
            disabled={!ready}
            onClick={() => selection && socket.emit("queue:join", selection)}
          >
            {en ? "Find another stranger" : "নতুন কাউকে খুঁজুন"}
            <ArrowRight />
          </button>
          <button onClick={() => set({ stage: "home" })}>
            {en ? "Back home" : "শুরুতে ফিরুন"}
          </button>
        </>
      )}
    </motion.main>
  );
}
