import { interests } from "@ochena/shared";
import { bnInterests } from "../lib/copy";

// Two cups of tea, drawn once for the wait and the first hello.
export function Tea() {
  return (
    <svg
      className="tea"
      viewBox="0 0 244 145"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <ellipse
        cx="121"
        cy="128"
        rx="91"
        ry="6"
        fill="currentColor"
        opacity=".09"
      />
      <g stroke="currentColor" strokeWidth="2.3">
        <path d="M27 128q58-4 111-1t77-1M79 134l25 1m51-2 29-1" opacity=".54" />
        <path
          d="M78 49c12-16-14-15-1-33m14 29c8-10-4-12 2-20M160 56c-9-10 10-13 1-26m12 23q6-7 1-12"
          opacity=".58"
        />
        <g transform="rotate(-7 80 99)">
          <path
            d="M53 78C13 60 19 114 57 109l-2-10C32 102 28 77 52 88Z"
            fill="#c6adeb"
            stroke="#493958"
          />
          <path
            d="M45 70Q42 118 64 124Q83 130 101 122Q117 112 115 66Z"
            fill="#dfcff8"
            stroke="#493958"
          />
          <path
            d="M45 69C43 54 115 54 115 67C115 80 47 82 45 69Z"
            fill="#fff9ef"
            stroke="#493958"
          />
          <path
            d="M50 71Q77 61 110 69Q86 79 50 71"
            fill="#b87547"
            stroke="#925739"
            strokeWidth="1.5"
          />
          <path d="M52 84q0 10 3 16" stroke="white" strokeWidth="3" />
          <path
            d="M74 94v3m25-4v3m-17 4q5 7 10-1"
            stroke="#493958"
            strokeWidth="3"
          />
          <path d="M68 101h5m28-1h4" stroke="#e59895" strokeWidth="4" />
        </g>
        <g transform="rotate(6 165 98)">
          <path
            d="M193 84C225 73 224 113 188 114v-9c23 0 27-22 5-12Z"
            fill="#94cfc0"
            stroke="#254b49"
          />
          <path
            d="M129 77Q132 125 154 126Q174 129 184 121Q195 112 196 76Z"
            fill="#bce5d9"
            stroke="#254b49"
          />
          <path
            d="M129 77C129 64 196 62 196 76C196 90 130 89 129 77Z"
            fill="#fffbef"
            stroke="#254b49"
          />
          <path
            d="M134 79q26-10 57-1Q160 89 134 79"
            fill="#bd8050"
            stroke="#925739"
            strokeWidth="1.5"
          />
          <path d="M187 90l-2 11" stroke="#fff" strokeWidth="3" />
          <path
            d="M141 102q3-6 7-1m17-1q4-5 7 1m-21 5q5 6 10-1"
            stroke="#254b49"
            strokeWidth="2.7"
          />
          <path d="M140 107h4m27-1h4" stroke="#e59895" strokeWidth="4" />
        </g>
        <path
          d="M121 50q-1-9-6-13m14 11 4-14m4 19 8-7"
          stroke="#d5974d"
          strokeWidth="3"
        />
        <path d="M28 45v12m-6-6 12-1m176 5v10m-5-5 10-1" stroke="#9680c0" />
      </g>
    </svg>
  );
}

const prompts: Partial<Record<(typeof interests)[number], [string, string]>> = {
  Music: ["ইদানীং কোন গানটা বারবার শুনছেন?", "What song is on repeat lately?"],
  Movies: ["শেষ কোন সিনেমাটা ভালো লেগেছে?", "Seen a good movie lately?"],
  Gaming: ["এখন কোন গেমটা খেলছেন?", "What are you playing these days?"],
  Books: ["এখন কী পড়ছেন?", "What are you reading these days?"],
  Travel: [
    "কোন জায়গায় আবার যেতে ইচ্ছে করে?",
    "Where would you love to go back to?",
  ],
  Food: [
    "চায়ের সঙ্গে কী খেতে ভালো লাগে?",
    "What’s your favorite tea-time snack?",
  ],
  Football: [
    "কোন দলের খেলা দেখতে ভালো লাগে?",
    "Who do you like watching play?",
  ],
  Cricket: ["আপনার প্রিয় ক্রিকেটার কে?", "Who’s your favorite cricketer?"],
  Anime: [
    "কোন অ্যানিমেটা দিয়ে শুরু করতে বলবেন?",
    "What anime would you recommend?",
  ],
  "University Life": [
    "ক্লাসের ফাঁকে কী করেন?",
    "What do you do between classes?",
  ],
  Programming: ["ইদানীং কী বানাচ্ছেন?", "What are you building lately?"],
};
export function Hello({
  en,
  common,
  reunited,
  empty,
  canSuggest,
  choose,
}: {
  en: boolean;
  common: string[];
  reunited?: boolean;
  empty: boolean;
  canSuggest: boolean;
  choose: (text: string) => void;
}) {
  const labels = common.map((v) =>
    en ? v : (bnInterests[interests.findIndex((x) => x === v)] ?? v),
  );
  const shared = labels.length
    ? (en ? "You both picked " : "দুজনেরই পছন্দ ") + labels.join(" · ")
    : null;
  if (!empty)
    return (
      <div className="thread-start">
        {shared ?? (en ? "Start of your conversation" : "কথার শুরু")}
      </div>
    );
  const prompt =
    prompts[common[0] as (typeof interests)[number]]?.[+en] ??
    (en ? "Tea or coffee?" : "চা নাকি কফি?");
  return (
    <section className="hello">
      <Tea />
      <h1>
        {reunited
          ? en
            ? "Good to see you both again."
            : "আবার দেখা হলো!"
          : en
            ? "A simple hello is enough."
            : "একটা হ্যালো দিয়েই শুরু হোক।"}
      </h1>
      <p>
        {shared ??
          (en
            ? "Take your time. There’s no rush."
            : "সময় নিয়ে কথা বলুন। তাড়া নেই।")}
      </p>
      <div
        className="openers"
        role="group"
        aria-label={en ? "Conversation starters" : "কথা শুরুর কিছু ভাবনা"}
      >
        {[en ? "Hey, how’s your day?" : "হ্যালো, দিনটা কেমন যাচ্ছে?", prompt].map(
          (line) => (
            <button
              key={line}
              disabled={!canSuggest}
              onClick={() => choose(line)}
            >
              {line}
            </button>
          ),
        )}
      </div>
      <small>
        {en
          ? "Pick a line to edit, or write your own."
          : "কোনো লাইন বেছে বদলে নিন, বা নিজের মতো লিখুন।"}
      </small>
    </section>
  );
}
