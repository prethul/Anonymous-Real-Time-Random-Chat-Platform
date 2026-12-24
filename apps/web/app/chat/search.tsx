import {
  BookOpen,
  GraduationCap,
  Laptop,
  UsersRound,
  Search,
  WifiOff,
  X,
} from "lucide-react";
import { interests } from "@ochena/shared";
import { interestIcons } from "../../components/home";
import { Timer } from "../../components/timer";
import { bnInterests } from "../../lib/copy";
import { useChat } from "../../lib/store";

function CampusRadar() {
  return (
    <div className="campus-radar" aria-hidden>
      <div className="radar-orbit">
        <i />
        <i />
        <i />
      </div>
      <svg viewBox="0 0 160 136" className="radar-chats">
        <defs>
          <linearGradient id="radar-blue" x2=".5" y2="1">
            <stop stopColor="#418cff" />
            <stop offset="1" stopColor="#123dcc" />
          </linearGradient>
          <linearGradient id="radar-lilac" x2="1" y2="1">
            <stop stopColor="#c3cdff" />
            <stop offset="1" stopColor="#8172ef" />
          </linearGradient>
        </defs>
        <path
          fill="url(#radar-lilac)"
          d="M66 82a46 41 0 1 1 84 23l5 21q1 7-6 4l-19-10A46 41 0 0 1 66 82"
        />
        <path
          d="M97 80h38m-29 13h19"
          fill="none"
          stroke="white"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <path
          fill="url(#radar-blue)"
          stroke="white"
          strokeWidth="4"
          d="M4 53a56 49 0 1 1 40 47l-25 13q-7 3-6-5l5-22Q4 72 4 53Z"
        />
        {[36, 60, 84].map((cx) => (
          <circle key={cx} cx={cx} cy="54" r="6" fill="white" />
        ))}
      </svg>
      {[GraduationCap, BookOpen, Laptop, UsersRound].map((Icon, index) => (
        <span key={index}>
          <Icon />
        </span>
      ))}
    </div>
  );
}

export function CampusSearch({ cancel }: { cancel: () => void }) {
  const { en, ready, random, selection, since } = useChat();
  const chosen = selection?.interests;
  const StatusIcon = ready ? Search : WifiOff;
  return (
    <main className="campus-search" data-ready={ready}>
      <CampusRadar />
      <h1>
        {en ? (
          <>
            Finding your <em>campus connection...</em>
          </>
        ) : (
          <>
            আপনার জন্য <em>সঙ্গী খুঁজছি...</em>
          </>
        )}
      </h1>
      <p>
        {en
          ? "Someone new could be just a hello away."
          : "একটি হ্যালো থেকেই শুরু হতে পারে নতুন পরিচয়।"}
      </p>
      <div className="search-status">
        <StatusIcon aria-hidden />
        <span role="status">
          {ready
            ? en
              ? "Looking for someone to chat with"
              : "কথা বলার জন্য কাউকে খুঁজছি"
            : en
              ? "Reconnecting"
              : "আবার সংযোগ হচ্ছে"}
          <span className="search-dots" aria-hidden>
            <i>.</i>
            <i>.</i>
            <i>.</i>
          </span>
        </span>
        <span
          className="search-elapsed"
          title={en ? "Elapsed search time" : "অনুসন্ধানের সময়"}
        >
          <Timer since={since} />
        </span>
      </div>
      {(!ready || random) && (
        <p className="search-note" role="status">
          {!ready
            ? en
              ? "You’re offline for the moment."
              : "আপাতত সংযোগ নেই।"
            : en
              ? "Still looking. We’re trying other interests too."
              : "আরেকটু অপেক্ষা করুন। এখন সব আগ্রহের মানুষদের মধ্যে খুঁজছি।"}
        </p>
      )}
      {!!chosen?.length && (
        <section className="search-interests">
          <h2>{en ? "Your Interests" : "আপনার পছন্দের বিষয়"}</h2>
          <ul>
            {chosen.map((item) => {
              const Icon = interestIcons[item];
              return (
                <li key={item}>
                  <Icon size={16} aria-hidden />
                  {en ? item : bnInterests[interests.indexOf(item)]}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <button className="cancel-search" onClick={cancel}>
        <X size={20} strokeWidth={2.6} aria-hidden />
        {en ? "Cancel Search" : "খোঁজা বন্ধ করুন"}
      </button>
    </main>
  );
}
