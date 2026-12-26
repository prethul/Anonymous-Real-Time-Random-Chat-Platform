"use client";
import { ChevronDown, Play, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  configureSound,
  playSound,
  useSound,
  useAudioBlocked,
  unlock,
} from "../lib/sound";
import { toast } from "../lib/store";

export function SoundControls({ en }: { en: boolean }) {
  const prefs = useSound();
  const blocked = useAudioBlocked();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const Speaker = prefs.enabled ? Volume2 : VolumeX;
  const title = en ? "Sound settings" : "শব্দের সেটিংস";
  const action = prefs.enabled
    ? en
      ? "Mute notifications"
      : "বিজ্ঞপ্তির শব্দ বন্ধ করুন"
    : en
      ? "Enable notifications"
      : "বিজ্ঞপ্তির শব্দ চালু করুন";
  function toggleNotifications() {
    const enabled = !prefs.enabled;
    configureSound({ enabled });
    toast(
      enabled
        ? ["বিজ্ঞপ্তির শব্দ চালু হয়েছে", "Sound notifications enabled"]
        : ["বিজ্ঞপ্তির শব্দ বন্ধ হয়েছে", "Sound notifications muted"],
      1800,
    );
  }
  useEffect(() => {
    if (!open) return;
    function outside(e: Event) {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);
  const options = {
    messages: en ? "Message sounds" : "বার্তার শব্দ",
    connections: en ? "Connection sounds" : "সংযোগের শব্দ",
    wall: en ? "Wall notifications" : "ওয়াল বিজ্ঞপ্তি",
  };
  return (
    <div
      className="sound-controls"
      ref={root}
      onKeyDown={(e) => {
        if (open && e.key === "Escape") {
          setOpen(false);
          toggle.current?.focus();
        }
      }}
    >
      <button title={action} aria-label={action} onClick={toggleNotifications}>
        <Speaker size={19} />
      </button>
      <button
        ref={toggle}
        aria-label={title}
        title={title}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <ChevronDown size={15} />
      </button>
      {blocked && prefs.enabled && prefs.volume > 0 && (
        <button className="audio-retry" onClick={unlock}>
          {en ? "Tap to resume sound" : "শব্দ চালু করতে চাপুন"}
        </button>
      )}
      {open && (
        <div className="sound-panel" role="group" aria-label={title}>
          <label>
            <strong>{en ? "Sound" : "শব্দ"}</strong>
            <input
              type="checkbox"
              role="switch"
              checked={prefs.enabled}
              onChange={toggleNotifications}
            />
          </label>
          <label htmlFor="sound-volume">
            {en ? "Volume" : "ভলিউম"} <span>{prefs.volume}%</span>
          </label>
          <input
            id="sound-volume"
            type="range"
            min={0}
            max={100}
            value={prefs.volume}
            onChange={(e) => configureSound({ volume: e.target.valueAsNumber })}
          />
          {(Object.keys(options) as (keyof typeof options)[]).map((name) => (
            <label key={name}>
              {options[name]}
              <input
                type="checkbox"
                checked={prefs[name]}
                onChange={(e) => configureSound({ [name]: e.target.checked })}
              />
            </label>
          ))}
          <button
            disabled={!prefs.enabled || !prefs.volume}
            onClick={() => playSound("incoming")}
          >
            <Play size={15} /> {en ? "Preview sound" : "শুনে দেখুন"}
          </button>
        </div>
      )}
    </div>
  );
}
