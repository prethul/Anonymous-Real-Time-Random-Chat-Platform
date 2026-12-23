"use client";
import { create } from "zustand";

const defaults = {
  enabled: true,
  volume: 35,
  messages: true,
  connections: true,
  wall: true,
};
const key = "strangers.sound";
export const useSound = create(() => defaults);
let context: AudioContext | undefined;
let output: GainNode | undefined;
const last = new Map<string, number>();
const seen = new Set<string>();

function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "{}");
    const prefs = { ...defaults };
    for (const name of ["enabled", "messages", "connections", "wall"] as const)
      if (typeof saved?.[name] === "boolean") prefs[name] = saved[name];
    if (
      Number.isInteger(saved?.volume) &&
      saved.volume >= 0 &&
      saved.volume <= 100
    )
      prefs.volume = saved.volume;
    useSound.setState(prefs);
  } catch {
    /* Storage may be unavailable. */
  }
}

export function configureSound(change: Partial<typeof defaults>) {
  useSound.setState(change);
  try {
    localStorage.setItem(key, JSON.stringify(useSound.getState()));
  } catch {
    /* Keep in-memory preferences. */
  }
}

function volume() {
  const prefs = useSound.getState();
  if (output) output.gain.value = prefs.enabled ? prefs.volume / 100 : 0;
}

function unlock() {
  try {
    if (!context) {
      const Audio =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Audio) return;
      context = new Audio();
      output = context.createGain();
      volume();
      output.connect(context.destination);
    }
    if (context.state !== "running") void context.resume().catch(() => {});
  } catch {
    /* Audio is optional. */
  }
}

export function startSound() {
  restore();
  const unsubscribe = useSound.subscribe(volume);
  const sync = (event: StorageEvent) => {
    if (event.key === key || event.key === null) restore();
  };
  const gestures = ["pointerdown", "touchend", "keydown", "click"];
  for (const event of gestures) window.addEventListener(event, unlock, true);
  window.addEventListener("storage", sync);
  return () => {
    unsubscribe();
    for (const event of gestures)
      window.removeEventListener(event, unlock, true);
    window.removeEventListener("storage", sync);
    void context?.close().catch(() => {});
    context = output = undefined;
    last.clear();
    seen.clear();
  };
}

const groups = {
  incoming: "messages",
  connected: "connections",
  disconnected: "connections",
  reaction: "wall",
  comment: "wall",
} as const;
type Cue = keyof typeof groups;

function synth(ctx: AudioContext, bus: GainNode, cue: Cue) {
  const now = ctx.currentTime;
  function voice(
    source: AudioScheduledSourceNode,
    start: number,
    length: number,
    peak: number,
  ) {
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(peak, start + length * 0.12);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + length);
    source.connect(envelope).connect(bus);
    source.onended = () => {
      source.disconnect();
      envelope.disconnect();
    };
    source.start(start);
    source.stop(start + length);
  }
  function tone(
    from: number,
    to: number,
    length: number,
    peak: number,
    delay = 0,
  ) {
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(from, now + delay);
    osc.frequency.exponentialRampToValueAtTime(to, now + delay + length * 0.55);
    voice(osc, now + delay, length, peak);
  }
  switch (cue) {
    case "incoming":
      return tone(390, 880, 0.17, 0.32);
    case "reaction":
      return tone(630, 1080, 0.12, 0.21);
    case "disconnected":
      return tone(493, 293, 0.34, 0.21);
    case "connected":
      tone(392, 392, 0.48, 0.19);
      tone(587, 587, 0.42, 0.15, 0.09);
      return tone(740, 740, 0.38, 0.1, 0.17);
    case "comment":
      tone(660, 660, 0.31, 0.18);
      return tone(990, 990, 0.22, 0.07);
  }
}

export function playSound(cue: Cue, id?: string) {
  const group = groups[cue];
  const prefs = useSound.getState();
  const ctx = context;
  if (!ctx || !prefs.enabled || !prefs.volume || (id && !prefs[group])) return;
  const event = cue + "/" + id;
  if (id && seen.has(event)) return;
  if (id) {
    seen.add(event);
    if (seen.size > 256) seen.delete(seen.values().next().value!);
  }
  const play = () => {
    const current = useSound.getState();
    if (
      ctx !== context ||
      !output ||
      ctx.state !== "running" ||
      !current.enabled ||
      !current.volume ||
      (id && !current[group])
    )
      return;
    const now = performance.now();
    if (now - (last.get(cue) ?? -Infinity) < 320) return;
    if (id) {
      // Share only opaque event IDs, never message text or session tokens.
      const slot = key + "." + cue;
      try {
        if (localStorage.getItem(slot) === id) return;
        localStorage.setItem(slot, id);
      } catch {
        /* Per-tab deduplication still applies. */
      }
    }
    last.set(cue, now);
    synth(ctx, output, cue);
  };
  void Promise.resolve()
    .then(() => {
      if (id && navigator.locks) return navigator.locks.request(key, play);
      play();
    })
    .catch(() => {});
}
