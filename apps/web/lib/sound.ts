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
export const useAudioBlocked = create<boolean>(() => false);
// Keep only fresh cues while the browser resumes audio. Never replay a backlog.
const pending = new Map<Cue, { play: () => void; expires: number }>();

function onStateChange() {
  if (context?.state !== "running") return;
  useAudioBlocked.setState(false);
  for (const [cue, entry] of pending) {
    pending.delete(cue);
    if (entry.expires > Date.now()) entry.play();
  }
}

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

export function unlock() {
  try {
    if (!context || context.state === "closed") {
      const Audio =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Audio) return;
      context = new Audio();
      output = context.createGain();
      volume();
      output.connect(context.destination);
      context.onstatechange = onStateChange;
    }
    if (context.state === "running") onStateChange();
    else
      void context
        .resume()
        .then(onStateChange)
        .catch(() => {});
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
  const gestures = ["pointerdown", "pointerup", "touchend", "keydown", "click"];
  const recover = () => {
    if (context && !document.hidden) unlock();
  };
  document.addEventListener("visibilitychange", recover);
  window.addEventListener("pageshow", recover);
  window.addEventListener("focus", recover);
  for (const event of gestures) window.addEventListener(event, unlock, true);
  window.addEventListener("storage", sync);
  return () => {
    unsubscribe();
    for (const event of gestures)
      window.removeEventListener(event, unlock, true);
    window.removeEventListener("storage", sync);
    document.removeEventListener("visibilitychange", recover);
    window.removeEventListener("pageshow", recover);
    window.removeEventListener("focus", recover);
    if (context) context.onstatechange = null;
    void context?.close().catch(() => {});
    pending.clear();
    useAudioBlocked.setState(false);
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
  if (!prefs.enabled || !prefs.volume || (id && !prefs[group])) return;
  if (!context || context.state === "closed") unlock();
  const ctx = context;
  if (!ctx) return;
  const event = cue + "/" + id;
  if (id && seen.has(event)) return;
  const expires = Date.now() + 1500;
  const play = () => {
    const current = useSound.getState();
    if (
      Date.now() >= expires ||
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
      if (seen.has(event)) return;
      seen.add(event);
      if (seen.size > 256) seen.delete(seen.values().next().value!);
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
  function schedule() {
    // Only acquire a cross-tab lock once audio is ready. A browser may
    // suspend resume() until the next tap.
    if (id && navigator.locks) {
      void navigator.locks.request(key, play).catch(play);
    } else play();
  }
  if (ctx.state === "running") return schedule();
  const entry = { play: schedule, expires };
  pending.set(cue, entry);
  unlock();
  window.setTimeout(() => {
    if (pending.get(cue) !== entry) return;
    pending.delete(cue);
    if (ctx === context && ctx.state !== "running")
      useAudioBlocked.setState(true);
  }, 1500);
}
