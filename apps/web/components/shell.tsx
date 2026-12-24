"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  MessagesSquare,
  Languages,
  Moon,
  Sun,
  ShieldCheck,
  CheckCircle2,
} from "lucide-react";
import { MotionConfig, motion } from "motion/react";
import { useChat, set, connect } from "../lib/store";
import { brand, pages } from "../lib/copy";
// A match can arrive before navigation from the consent dialog finishes.
function MatchFlash({ en, active }: { en: boolean; active: boolean }) {
  const [visible, show] = useState(false);
  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout>;
    const unsubscribe = useChat.subscribe((current, previous) => {
      if (previous.stage === "search" && current.match) {
        clearTimeout(timeout);
        show(true);
        timeout = setTimeout(() => show(false), 1150);
      } else if (previous.match && !current.match) {
        show(false);
      }
    });
    return () => {
      unsubscribe();
      clearTimeout(timeout);
    };
  }, []);
  return active && visible ? (
    <div className="match-flash">
      <CheckCircle2 aria-hidden />
      <span role="status">{en ? "Connection Found!" : "সঙ্গী পাওয়া গেছে!"}</span>
    </div>
  ) : null;
}
export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname(),
    admin = path.startsWith("/admin");
  const { en, dark, online, notice, ready, stage } = useChat();
  const i = +en;
  const [offline, change] = useState(false);
  useEffect(() => {
    const check = () => change(!navigator.onLine);
    check();
    window.addEventListener("online", check);
    window.addEventListener("offline", check);
    return () => {
      window.removeEventListener("online", check);
      window.removeEventListener("offline", check);
    };
  }, []);
  useEffect(() => {
    if (!admin) return connect();
  }, [admin]);
  useEffect(() => {
    document.documentElement.lang = en ? "en" : "bn";
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark, en]);
  const groupOpen = useChat((s) => s.groupOpen);
  const compact =
    (path === "/chat" && stage === "chat") ||
    (path === "/groups" && !!groupOpen);
  const shell = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // iOS can move and shrink the visual viewport without resizing the page.
    const viewport = window.visualViewport;
    const element = shell.current;
    if (!compact || !viewport || !element) return;
    const resize = () => {
      if (viewport.scale !== 1) return;
      element.style.setProperty("--chat-height", viewport.height + "px");
      element.style.setProperty("--chat-offset", viewport.offsetTop + "px");
    };
    resize();
    viewport.addEventListener("resize", resize);
    viewport.addEventListener("scroll", resize);
    return () => {
      viewport.removeEventListener("resize", resize);
      viewport.removeEventListener("scroll", resize);
      element.style.removeProperty("--chat-height");
      element.style.removeProperty("--chat-offset");
    };
  }, [compact]);
  return (
    <MotionConfig reducedMotion="user">
      <div ref={shell} className={"shell " + (compact ? "compact" : "")}>
        {!admin && !compact && (
          <header>
            <Link href="/" className="brand">
              <motion.img
                whileHover={{ rotate: -12 }}
                width="41"
                height="41"
                src="/icon.svg"
                alt=""
              />
              <span>{brand.name}</span>
            </Link>
            <nav>
              <span className="online" aria-live="polite">
                <i className={ready ? "dot" : ""} />
                {online === undefined
                  ? en
                    ? "Connecting…"
                    : "সংযোগ হচ্ছে…"
                  : online + " " + (en ? "online" : "অনলাইন")}
              </span>
              <button
                onClick={() => {
                  localStorage.lang = en ? "bn" : "en";
                  set({ en: !en });
                }}
              >
                <Languages size={18} />
                {en ? "বাংলা" : "EN"}
              </button>
              <button
                title={en ? "Theme" : "থিম"}
                onClick={() => {
                  localStorage.theme = dark ? "light" : "dark";
                  set({ dark: !dark });
                }}
              >
                {dark ? <Sun /> : <Moon />}
              </button>
              <Link
                href="/wall"
                aria-label="Anonymous Wall"
                className="wall-link"
              >
                <MessagesSquare />
                <span>{en ? "Anonymous Wall" : "ওয়াল"}</span>
              </Link>
              <Link href="/safety" target="_blank" title={pages.safety[0][i]}>
                <ShieldCheck />
                <span>{pages.safety[0][i]}</span>
              </Link>
            </nav>
          </header>
        )}
        {offline && (
          <div role="status" className="text-center bg-red-700 text-white">
            {en ? "Offline" : "ইন্টারনেট সংযোগ নেই"}
          </div>
        )}
        {children}
        <MatchFlash active={compact && path === "/chat"} en={en} />
        {!admin && !compact && (stage !== "ended" || path === "/groups") && (
          <footer>
            <div>
              {Object.entries(pages).map(([slug, [label]]) => (
                <Link key={slug} target="_blank" href={"/" + slug}>
                  {label[i]}
                </Link>
              ))}
            </div>
            <span>
              © {new Date().getFullYear()} {brand.name}
            </span>
            <span className="developer-credit">Developed by prethul</span>
          </footer>
        )}
        {notice && (
          <motion.div
            role="alert"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="toast"
          >
            {notice[i]}
          </motion.div>
        )}
      </div>
    </MotionConfig>
  );
}
