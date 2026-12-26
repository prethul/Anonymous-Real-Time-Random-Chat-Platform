"use client";

import { Snowflake } from "lucide-react";
import { memo, type CSSProperties } from "react";
import { create } from "zustand";

const key = "strangersmeet_winter_v1";
const useWinter = create<{ enabled: boolean }>(() => {
  try {
    return {
      enabled: typeof window === "undefined" || localStorage.getItem(key) !== "0",
    };
  } catch {
    return { enabled: true };
  }
});

export const WinterToggle = memo(function WinterToggle() {
  const { enabled } = useWinter();
  return (
    <button
      type="button"
      className="winter-toggle"
      title="Winter Mode"
      aria-label="Winter Mode"
      aria-pressed={enabled}
      onClick={() => {
        useWinter.setState({ enabled: !enabled });
        try {
          localStorage.setItem(key, enabled ? "0" : "1");
        } catch {
          // Keep the preference in this tab when storage is unavailable.
        }
      }}
    >
      <Snowflake size={19} aria-hidden />
    </button>
  );
});

// Stable, staggered positions keep the field populated from the first frame.
const particles = Array.from({ length: 38 }, (_, i) => {
  const crystal = i % 5 === 1;
  const depth = ((i * 13) % 19) / 18;
  const duration = 25 - depth * 12 + (i % 4);
  const phase = ((i * 23 + 7) % 41) / 41;
  const style = {
    left: `${2 + ((i * 61.8) % 96)}%`,
    opacity: 0.35 + depth * 0.48,
    animationDuration: `${duration}s`,
    animationDelay: `-${phase * duration}s`,
    "--size": `${crystal ? 10 + depth * 7 : 2 + depth * 3}px`,
    "--drift": `${(i % 2 ? 1 : -1) * (8 + ((i * 7) % 19))}px`,
    "--rest": `${phase * 96}%`,
  } as CSSProperties;
  return (
    <i key={i} style={style}>
      {crystal && <Snowflake size="100%" strokeWidth={1.6} />}
    </i>
  );
});

export const Snowfall = memo(function Snowfall() {
  const { enabled } = useWinter();
  return enabled ? (
    <div className="snowfall" aria-hidden="true">
      {particles}
    </div>
  ) : null;
});
