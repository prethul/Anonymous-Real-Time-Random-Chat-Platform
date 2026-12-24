"use client";
import Image from "next/image";
import { motion, useReducedMotion, useSpring } from "motion/react";

const stars = [
  [27, 11],
  [42, 7],
  [58, 18],
  [69, 10],
  [75, 24],
  [34, 31],
  [21, 24],
  [64, 36],
  [50, 28],
  [78, 14],
  [35, 18],
  [55, 6],
];
const sizes = "(max-width: 760px) 100vw, (max-width: 1440px) 56vw, 810px";

export function Art({ en }: { en: boolean }) {
  const reduced = useReducedMotion();
  const x = useSpring(0, { stiffness: 60, damping: 18 });
  const y = useSpring(0, { stiffness: 60, damping: 18 });
  return (
    <div
      className="rooftop"
      role="img"
      aria-label={
        en
          ? "Two people chatting on their phones across a Bangladesh skyline"
          : "বাংলাদেশের শহরে দুই ছাদে বসে ফোনে কথা বলছেন দুজন"
      }
      onPointerMove={(e) => {
        if (reduced || e.pointerType !== "mouse") return;
        const rect = e.currentTarget.getBoundingClientRect();
        x.set(((e.clientX - rect.left) / rect.width - 0.5) * 10);
        y.set(((e.clientY - rect.top) / rect.height - 0.5) * 7);
      }}
      onPointerLeave={() => {
        x.set(0);
        y.set(0);
      }}
    >
      <motion.div className="roof-layers" style={{ x, y }}>
        <Image
          className="sky-day"
          src="/rooftop/day.png"
          alt=""
          fill
          sizes={sizes}
          preload
        />
        <Image
          className="sky-night"
          src="/rooftop/night.png"
          alt=""
          fill
          sizes={sizes}
          loading="eager"
        />
        <div className="sky-stars" aria-hidden>
          {stars.map(([left, top], index) => (
            <i
              key={left}
              style={{
                left: left + "%",
                top: top + "%",
                animationDelay: -index * 0.73 + "s",
              }}
            />
          ))}
        </div>
        <svg className="sky-weather" viewBox="0 0 600 400" aria-hidden>
          <g className="cloud-line">
            <path
              d="M0 9 Q12 5 31 6 Q45 -1 57 4 Q67 1 77 7 L113 9 Q59 13 0 9Z"
              transform="translate(148 119)"
            />
            <path
              d="M0 5 Q17 2 27 3 Q37 -1 48 3 Q68 1 82 6 Q51 9 0 5Z"
              transform="translate(362 157)"
            />
          </g>
          <g className="flock">
            {[
              [269, 69, 1],
              [293, 54, 0.72],
              [302, 81, 0.57],
              [254, 88, 0.52],
            ].map(([a, b, s]) => (
              <g key={a} transform={`translate(${a} ${b}) scale(${s})`}>
                <path d="M-11 -5Q-3 -5 0 0Q4 -6 11 -5Q4 -3 0 3Q-4 -3 -11 -5Z" />
              </g>
            ))}
          </g>
        </svg>
      </motion.div>
      <div className="hello-bubble" aria-hidden>
        {en ? "Hello!" : "হ্যালো!"}
      </div>
      <div className="reply-bubble" aria-hidden>
        <i />
        <i />
        <i />
      </div>
    </div>
  );
}
