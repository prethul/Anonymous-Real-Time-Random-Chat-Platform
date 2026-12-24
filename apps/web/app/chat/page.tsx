"use client";
import { CampusSearch } from "./search";
import "./chat.css";
import "./wallpaper.css";
import "./search.css";
import { motion } from "motion/react";
import { MessageCircleOff, ArrowRight } from "lucide-react";
import { useChat, socket, set } from "../../lib/store";
import { Home } from "../../components/home";
import { Chat } from "../../components/chat";
import { AfterChat } from "../../components/memory";
export default function Conversation() {
  const { stage, selection, match, since, en, ready, strangerLeft, ending } =
    useChat();
  if (stage === "home") return <Home />;
  if (match) return <Chat key={match.room} match={match} />;
  if (ending) return <AfterChat key={ending.room} ending={ending} />;
  if (stage === "search")
    return (
      <CampusSearch
        cancel={() => {
          delete sessionStorage.searching;
          if (socket.connected) socket.emit("queue:leave", { since });
          set({ stage: "home" });
        }}
      />
    );
  return (
    <motion.main
      key={stage}
      className="waiting"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
    >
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
    </motion.main>
  );
}
