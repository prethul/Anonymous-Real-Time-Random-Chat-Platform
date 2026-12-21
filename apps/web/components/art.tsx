export function Art() {
  return (
    <svg className="art" aria-hidden viewBox="0 0 400 216">
      <defs>
        {["#9758ff", "#31dcef"].map((color, i) => (
          <radialGradient
            key={color}
            id={"paint" + i}
            cx=".35"
            cy=".18"
            r=".85"
          >
            <stop stopColor={i ? "#a0faff" : "#cbb2ff"} />
            <stop offset=".55" stopColor={color} />
            <stop offset=".88" stopColor={i ? "#09b4d7" : "#7035df"} />
            <stop offset="1" stopColor={i ? "#66ecff" : "#b28bff"} />
          </radialGradient>
        ))}
        <filter id="blur">
          <feGaussianBlur stdDeviation="6" />
        </filter>
      </defs>
      <g
        fill="none"
        stroke="currentColor"
        opacity=".45"
        strokeDasharray="4 6"
        strokeLinecap="round"
      >
        <ellipse
          cx="200"
          cy="115"
          rx="181"
          ry="45"
          transform="rotate(-13 200 115)"
        />
      </g>
      <g filter="url(#blur)" opacity=".24">
        <ellipse cx="143" cy="193" rx="58" ry="6" fill="#8243fd" />
        <ellipse cx="255" cy="196" rx="42" ry="5" fill="#12bad2" />
      </g>
      {[0, 1].map((i) => (
        <g key={i} className={i ? "float rightArt" : "float"}>
          <g
            transform={
              i
                ? "translate(319 67) scale(-.81 .81) rotate(-9 75 62)"
                : "translate(74 26) rotate(-10 75 62)"
            }
          >
            <path
              d="M20 104C-22 61 6 0 75 0S175 70 130 109Q99 137 48 123Q39 135 14 137Q8 137 12 131Q21 117 20 104"
              fill={"url(#paint" + i + ")"}
            />
            <path
              d="M23 32Q35 16 58 13"
              stroke="white"
              opacity=".48"
              strokeWidth="6"
              strokeLinecap="round"
              fill="none"
            />
            <g fill={i ? "#125272" : "#361779"}>
              <ellipse cx="66" cy="60" rx="5" ry="9" />
              <ellipse cx="108" cy="60" rx="5" ry="9" />
              <path
                d="M78 73q9 12 18 0"
                stroke={i ? "#125272" : "#361779"}
                strokeWidth="4.5"
                strokeLinecap="round"
                fill="none"
              />
            </g>
            <g fill="#ffacdb" opacity=".65">
              <ellipse cx="55" cy="74" rx="8" ry="4" />
              <ellipse cx="119" cy="74" rx="8" ry="4" />
            </g>
          </g>
        </g>
      ))}
      {[
        [55, 61, 1],
        [313, 39, 0.8],
        [343, 146, 1],
        [87, 164, 0.55],
        [243, 24, 0.55],
      ].map(([x, y, s], i) => (
        <path
          key={x}
          fill={i % 2 ? "#22ccdf" : "#a379ff"}
          transform={`translate(${x} ${y}) scale(${s})`}
          d="M0-13Q2-2 12 0Q2 2 0 13Q-2 2-12 0Q-2-2 0-13"
        />
      ))}
    </svg>
  );
}
