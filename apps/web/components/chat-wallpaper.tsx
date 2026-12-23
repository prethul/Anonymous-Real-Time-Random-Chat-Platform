"use client";
import { Check, Palette, RotateCcw, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  apply,
  dismiss,
  original,
  preview,
  useChatWallpaper,
  wallpaperConfig,
  type WallpaperId,
} from "../lib/chat-wallpaper";

export function ChatWallpaperLayer() {
  const { id, brightness, blur } = useChatWallpaper((s) => s.draft ?? s.saved);
  const [loaded, setLoaded] = useState<WallpaperId>("default");
  const reduced = useReducedMotion();
  useEffect(() => {
    if (id === "default") return;
    let active = true;
    const image = new Image();
    image.src = `/wallpapers/${id}.webp`;
    image.decode().then(
      () => {
        if (active) setLoaded(id);
      },
      () => {
        if (active) setLoaded("default");
      },
    );
    return () => {
      active = false;
    };
  }, [id]);
  return (
    <div className="chat-wallpaper" aria-hidden="true">
      <AnimatePresence>
        {id !== "default" && loaded !== "default" && (
          <motion.div
            key={loaded}
            data-theme-id={loaded}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.3 }}
            style={{
              backgroundImage: `url(/wallpapers/${loaded}.webp)`,
              filter: `brightness(${brightness}%) blur(${blur}px)`,
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

export function ChatWallpaperPicker({ en }: { en: boolean }) {
  useEffect(() => dismiss, []);
  const open = useChatWallpaper((s) => !!s.draft);
  const label = en ? "Change chat background" : "চ্যাটের পটভূমি বদলান";
  return (
    <>
      <button
        className="wallpaper-trigger"
        title={label}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => preview({})}
      >
        <Palette size={19} />
      </button>
      {open && <WallpaperDialog en={en} />}
    </>
  );
}

function WallpaperDialog({ en }: { en: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const draft = useChatWallpaper((s) => s.draft ?? s.saved);
  const t = (english: string, bangla: string) => (en ? english : bangla);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => {
      dialog.close();
    };
  }, []);
  return (
    <dialog
      className="wallpaper-picker"
      ref={ref}
      aria-labelledby="wallpaper-title"
      onCancel={dismiss}
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <div>
        <button
          className="close"
          aria-label={t("Close", "বন্ধ করুন")}
          onClick={dismiss}
        >
          <X size={19} />
        </button>
        <h2 id="wallpaper-title">{t("Chat Background", "চ্যাটের পটভূমি")}</h2>
        <p>
          {t(
            "Make this conversation feel like yours.",
            "কথোপকথন সাজান নিজের মতো করে।",
          )}
        </p>
        <div className="wallpaper-grid">
          {wallpaperConfig.map(({ id, name }) => (
            <button
              key={id}
              aria-pressed={draft.id === id}
              onClick={() => preview(id === "default" ? original : { id })}
            >
              <span
                style={
                  id === "default"
                    ? undefined
                    : { backgroundImage: `url(/wallpapers/${id}-thumb.webp)` }
                }
              >
                {draft.id === id && <Check size={21} aria-hidden="true" />}
              </span>
              {id === "default" ? t("Default", "ডিফল্ট") : name}
            </button>
          ))}
          <button className="wallpaper-reset" onClick={() => preview(original)}>
            <RotateCcw size={15} />
            {t("Reset to Default", "ডিফল্টে ফিরুন")}
          </button>
        </div>
        <fieldset disabled={draft.id === "default"}>
          {(["brightness", "blur"] as const).map((key) => {
            const light = key === "brightness";
            return (
              <label key={key}>
                {light ? t("Brightness", "উজ্জ্বলতা") : t("Blur", "ঝাপসা")}
                <input
                  type="range"
                  min={light ? 40 : 0}
                  max={light ? 140 : 10}
                  value={draft[key]}
                  onChange={(e) => preview({ [key]: e.target.valueAsNumber })}
                />
                <span aria-hidden="true">
                  {draft[key]}
                  {light ? "%" : "px"}
                </span>
              </label>
            );
          })}
          <button onClick={() => preview({ brightness: 100, blur: 0 })}>
            {t("Reset customization", "সমন্বয় মুছুন")}
          </button>
        </fieldset>
        <div className="wallpaper-actions">
          <button onClick={dismiss}>{t("Cancel", "বাতিল")}</button>
          <button onClick={apply}>
            {t("Apply Background", "পটভূমি প্রয়োগ করুন")}
          </button>
        </div>
      </div>
    </dialog>
  );
}
