"use client";
import { create } from "zustand";
import { io, Socket } from "socket.io-client";
import type {
  ClientEvents,
  ServerEvents,
  Selection,
  Message,
  Match,
  Ending,
  Failure,
} from "@ochena/shared";
import { errors } from "./copy";
import { playSound, startSound } from "./sound";
type State = {
  ending?: Ending & { deadline: number };
  en: boolean;
  dark: boolean;
  groupOpen?: boolean;
  ready: boolean;
  online?: number;
  retention: number;
  notice?: string[];
  stage: "home" | "search" | "chat" | "ended";
  selection?: Selection;
  match?: Match;
  since: number;
  random: boolean;
  typing: boolean;
  strangerLeft?: boolean;
  messages: Message[];
  pending?: Message;
  failed?: boolean;
};
export const useChat = create<State>(() => ({
  en: true,
  dark: false,
  ready: false,
  retention: 7,
  stage: "home",
  since: 0,
  random: false,
  typing: false,
  messages: [],
}));
export const set = useChat.setState;
const get = useChat.getState;
export const socket: Socket<
  ServerEvents,
  ClientEvents &
    import("@ochena/shared").GroupEvents &
    import("@ochena/shared").WallEvents
> = io(process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:4000", {
  autoConnect: false,
  timeout: 10000,
  transports: ["websocket", "polling"],
  tryAllTransports: true,
});
let noticeTimer: ReturnType<typeof setTimeout>,
  typingTimer: ReturnType<typeof setTimeout>;
export function toast(notice: string[], duration = 4200) {
  set({ notice });
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => set({ notice: undefined }), duration);
}
export function send(m: Message) {
  if (
    !socket.connected ||
    !get().ready ||
    get().match?.room !== m.room ||
    !m.nonce
  )
    return;
  // Each retry needs its own timeout, even when it reuses the same nonce.
  const attempt = { ...m };
  set({ pending: attempt, failed: false });
  socket.emit("chat:send", { room: m.room, text: m.text, nonce: m.nonce });
  setTimeout(() => {
    if (get().pending === attempt) set({ failed: true });
  }, 7000);
}
const reset = {
  ending: undefined,
  strangerLeft: false,
  match: undefined,
  messages: [],
  pending: undefined,
  typing: false,
  failed: false,
};
export function connect() {
  const stopSound = startSound();
  let resuming = false;
  let departures = 0;
  set({ en: localStorage.lang !== "bn", dark: localStorage.theme === "dark" });
  function fresh() {
    sessionStorage.removeItem("token");
    socket.emit("session:create", {});
  }
  socket.on("connect", () =>
    sessionStorage.token
      ? socket.emit("session:resume", { token: sessionStorage.token })
      : fresh(),
  );
  socket.on("disconnect", (why) => {
    set({ ready: false, online: undefined, typing: false, failed: true });
    if (why === "io server disconnect")
      setTimeout(() => socket.connect(), 2000);
  });
  socket.on("session:expired", () => {
    set({ ...reset, ready: false, stage: "home", selection: undefined });
    fresh();
  });
  socket.on(
    "session:ready",
    ({ token, selection, retention, active, ended }) => {
      resuming = !!active;
      const searching =
        sessionStorage.token === token && sessionStorage.searching === "yes";
      sessionStorage.token = token;
      delete sessionStorage.searching;
      // Keep the composer mounted until match:found restores this room.
      if (active && get().match) {
        set({ selection, retention });
        return;
      }
      if (searching && selection && !active)
        socket.emit("queue:join", selection);
      set({
        ...reset,
        selection,
        retention,
        ready: true,
        stage: ended ? "ended" : "home",
      });
    },
  );
  socket.on("users:online", (online) => set({ online }));
  socket.on("queue:joined", (since) => {
    sessionStorage.searching = "yes";
    set({ ...reset, stage: "search", since, random: false });
  });
  socket.on("queue:searching", () => set({ random: true }));
  socket.on("queue:cancelled", () => {
    delete sessionStorage.searching;
    set({ ...reset, stage: "home" });
  });
  socket.on("match:found", (match) => {
    if (!resuming) playSound("connected", match.room);
    resuming = false;
    departures = 0;
    delete sessionStorage.searching;
    const pending = get().pending;
    const retry =
      pending?.room === match.room &&
      !match.history.some((m) => m.mine && m.nonce === pending.nonce)
        ? pending
        : undefined;
    set({
      ...reset,
      ready: true,
      pending: retry,
      failed: !!retry,
      stage: "chat",
      match,
      since: match.since,
      messages: match.history,
    });
    const ids = match.history
      .filter((m) => !m.mine && !m.delivered)
      .map((m) => m.id);
    if (ids.length) socket.emit("chat:received", { room: match.room, ids });
  });
  socket.on("meet:state", (data) => {
    const s = get();
    if (s.stage !== "ended" || (s.ending && s.ending.room !== data.room))
      return;
    set({
      ...reset,
      stage: "ended",
      strangerLeft: data.strangerLeft,
      ending: {
        ...data,
        memory: s.ending?.memory ?? data.memory,
        deadline: Date.now() + data.remainingMs,
      },
    });
  });
  socket.on("chat:reaction", ({ room, id, active }) => {
    const s = get();
    if (s.match?.room === room)
      set({
        messages: s.messages.map((m) =>
          m.id === id ? { ...m, reacted: active } : m,
        ),
      });
  });
  socket.on("chat:delivered", ({ room, ids }) => {
    const s = get();
    if (s.match?.room === room)
      set({
        messages: s.messages.map((m) =>
          ids.includes(m.id) ? { ...m, delivered: true } : m,
        ),
      });
  });
  socket.on("chat:ended", (room, reason) => {
    const match = get().match;
    if (match?.room === room) {
      if (reason === "stranger-left" && !match.away)
        playSound("disconnected", room + "/" + departures);
      set({
        ...reset,
        stage: "ended",
        strangerLeft: reason === "stranger-left",
      });
    }
  });
  socket.on("report:success", () =>
    toast(["রিপোর্ট জমা হয়েছে।", "Report submitted."]),
  );
  for (const event of ["chat:message", "chat:ack"] as const)
    socket.on(event, (m) => {
      const s = get();
      if (s.match?.room !== m.room) return;
      if (event === "chat:message")
        socket.emit("chat:received", { room: m.room, ids: [m.id] });
      if (m.nonce && m.nonce === s.pending?.nonce)
        set({ pending: undefined, failed: false });
      if (!s.messages.some((old) => old.id === m.id)) {
        set({ messages: [...s.messages.slice(-149), m] });
        if (event === "chat:message" && !m.mine) playSound("incoming", m.id);
      }
    });
  socket.on("stranger:typing", (room) => {
    if (get().match?.room !== room) return;
    set({ typing: true });
    clearTimeout(typingTimer);
    typingTimer = setTimeout(() => set({ typing: false }), 3500);
  });
  socket.on("stranger:stop-typing", (room) => {
    if (get().match?.room === room) set({ typing: false });
  });
  for (const event of [
    "stranger:disconnected",
    "stranger:reconnected",
  ] as const)
    socket.on(event, (room) => {
      const match = get().match;
      if (match?.room === room) {
        if (event === "stranger:disconnected" && !match.away)
          playSound("disconnected", room + "/" + departures++);
        set({
          match: { ...match, away: event === "stranger:disconnected" },
          typing: false,
        });
      }
    });
  socket.on("error:message", (code: Failure) => {
    if (code === "busy" && !get().ready) {
      fresh();
      return;
    }
    if (get().pending) set({ failed: true });
    toast(errors[code]);
  });
  socket.connect();
  return () => {
    stopSound();
    socket.removeAllListeners();
    socket.disconnect();
    clearTimeout(typingTimer);
    clearTimeout(noticeTimer);
  };
}
