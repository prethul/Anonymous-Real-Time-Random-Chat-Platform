import { Smile, Send } from "lucide-react";
import { useRef, useEffect, useState, type RefObject } from "react";
export function Composer({
  input,
  live,
  text,
  change,
  onSend,
  pending,
  en,
}: {
  input: RefObject<HTMLTextAreaElement | null>;
  live: boolean;
  text: string;
  change: (value: string) => void;
  onSend: () => void;
  pending: boolean;
  en: boolean;
}) {
  const [emoji, pick] = useState(false);
  const t = (bn: string, english: string) => (en ? english : bn);
  const composer = useRef<HTMLDivElement>(null);
  const emojiToggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!emoji) return;
    if (!live) {
      pick(false);
      return;
    }
    function outside(e: PointerEvent) {
      if (e.target instanceof Node && !composer.current?.contains(e.target))
        pick(false);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        pick(false);
        emojiToggle.current?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [emoji, live]);

  useEffect(() => {
    const el = input.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = Math.min(120, el.scrollHeight) + "px";
    }
  }, [text, input]);

  function submit() {
    if (!live || pending || !text.trim()) return;
    onSend();
    pick(false);
    input.current?.focus();
  }
  return (
    <div
      className="composer"
      ref={composer}
      onBlur={(event) => {
        if (
          event.relatedTarget &&
          !event.currentTarget.contains(event.relatedTarget)
        )
          pick(false);
      }}
    >
      <button
        ref={emojiToggle}
        aria-expanded={emoji}
        title={t("ইমোজি", "Emoji")}
        disabled={!live}
        onClick={() => pick(!emoji)}
      >
        <Smile />
      </button>
      {emoji && live && (
        <div
          className="emoji"
          role="group"
          aria-label={t("ইমোজি বেছে নিন", "Choose an emoji")}
        >
          {Array.from("😊😅😂😍🥲😎🤔😄😭👍👋💜").map((e) => (
            <button
              key={e}
              onClick={() => {
                if (text.length + e.length <= 1000) change(text + e);
                pick(false);
                input.current?.focus();
              }}
            >
              {e}
            </button>
          ))}
        </div>
      )}
      <textarea
        ref={input}
        aria-label={t("বার্তা", "Message")}
        onFocus={() => pick(false)}
        autoComplete="off"
        enterKeyHint="send"
        dir="auto"
        value={text}
        disabled={!live}
        rows={1}
        maxLength={1000}
        placeholder={t("বার্তা লিখুন…", "Write a message…")}
        onChange={(e) => change(e.target.value)}
        onKeyDown={(e) => {
          if (
            e.key === "Enter" &&
            !e.shiftKey &&
            !e.nativeEvent.isComposing &&
            e.keyCode !== 229
          ) {
            e.preventDefault();
            submit();
          }
        }}
      />
      {text.length > 900 && <small>{1000 - text.length}</small>}
      <button
        className="send-chat"
        title={t("পাঠান", "Send")}
        disabled={!text.trim() || !live || !!pending}
        onClick={submit}
      >
        <Send />
      </button>
    </div>
  );
}
