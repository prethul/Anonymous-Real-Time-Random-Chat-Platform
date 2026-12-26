import { useEffect, useRef, useState } from "react";
import { ArrowDown, Copy, Link2, LogOut, UsersRound } from "lucide-react";
import {
  reasons,
  type GroupAction,
  type GroupMember,
  type GroupState,
} from "@ochena/shared";
import { Composer } from "../../components/composer";
import { Modal } from "../../components/home";
import { SoundControls } from "../../components/sound-controls";
import { Snowfall, WinterToggle } from "../../components/snowfall";
import {
  ChatWallpaperLayer,
  ChatWallpaperPicker,
} from "../../components/chat-wallpaper";
import { socket, useChat } from "../../lib/store";
import { bnReasons } from "../../lib/copy";

type Dialog = "members" | "invite" | "leave" | "report" | "block";
export function GroupRoom({
  room,
  run,
  pending,
  error,
  reset,
}: {
  room: GroupState;
  run: (q: GroupAction, done?: () => void) => void;
  pending: boolean;
  error: string;
  reset: () => void;
}) {
  const { ready, en, retention } = useChat();
  const t = (english: string, bn: string) => (en ? english : bn);
  const [dialog, show] = useState<Dialog>();
  const [target, select] = useState<GroupMember>();
  const [text, edit] = useState("");
  const [copy, status] = useState("");
  const [typing, mark] = useState<string[]>([]);
  const [below, more] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null),
    list = useRef<HTMLDivElement>(null);
  const last = useRef(0);
  const retry = useRef<{ text: string; nonce: string } | null>(null);
  const id = room.id;
  const link = location.origin + "/groups#" + room.code;
  const writing = room.members
    .filter((m) => typing.includes(m.id))
    .map((m) => m.name);
  useEffect(() => {
    const timers = new Map<string, ReturnType<typeof setTimeout>>();
    function signal(group: string, member: string, active: boolean) {
      if (group !== id) return;
      clearTimeout(timers.get(member));
      mark((old) =>
        active
          ? [...new Set([...old, member])]
          : old.filter((v) => v !== member),
      );
      if (active)
        timers.set(
          member,
          setTimeout(() => signal(id, member, false), 3400),
        );
      else timers.delete(member);
    }
    function stop(group: string, line: GroupState["lines"][number]) {
      signal(group, line.sender.id, false);
    }
    socket.on("group:typing", signal);
    socket.on("group:line", stop);
    return () => {
      socket.off("group:typing", signal);
      socket.off("group:line", stop);
      timers.forEach(clearTimeout);
    };
  }, [id]);
  useEffect(() => {
    const el = list.current;
    if (!el || below) return;
    const bottom = () => {
      el.scrollTop = el.scrollHeight;
    };
    bottom();
    const observer = new ResizeObserver(bottom);
    observer.observe(el);
    return () => observer.disconnect();
  }, [room.lines, below]);
  function change(value: string) {
    edit(value);
    if (!ready || !socket.connected) return;
    if (!value || Date.now() - last.current > 1000) {
      last.current = Date.now();
      socket.volatile
        .timeout(4000)
        .emit("group", { op: "typing", room: id, active: !!value }, () => {});
    }
  }
  function submit() {
    const nonce =
      retry.current?.text === text ? retry.current.nonce : crypto.randomUUID();
    retry.current = { nonce, text };
    run({ op: "send", room: id, text, nonce }, () => {
      retry.current = null;
      edit((old) => (old === text ? "" : old));
      more(false);
    });
  }
  function open(next?: Dialog, person?: GroupMember) {
    reset();
    status("");
    select(person);
    show(next);
  }
  const count = room.members.length + "/6";
  return (
    <main className="conversation group-room">
      <div className="chathead">
        <button className="group-title" onClick={() => open("members")}>
          <b dir="auto">{room.name}</b>
          <small>
            <UsersRound size={15} />
            {count} {t("members", "সদস্য")} ·{" "}
            {room.code === id ? t("Public", "পাবলিক") : t("Private", "প্রাইভেট")}
          </small>
        </button>
        <WinterToggle />
        <SoundControls en={en} />
        <ChatWallpaperPicker en={en} />
        <div className="group-actions">
          <button onClick={() => open("invite")}>
            <Link2 size={18} />
            {t("Invite", "আমন্ত্রণ")}
          </button>
          <button onClick={() => open("leave")}>
            <LogOut size={17} />
            {t("Leave Group", "গ্রুপ ছাড়ুন")}
          </button>
        </div>
      </div>
      <div className="message-stage">
        <Snowfall />
        <ChatWallpaperLayer />
        <div
          className="messages"
          role="log"
          aria-label={t("Group messages", "গ্রুপ বার্তা")}
          ref={list}
          tabIndex={0}
          onScroll={(e) => {
            const el = e.currentTarget;
            more(el.scrollHeight - el.scrollTop - el.clientHeight > 90);
          }}
        >
          {room.lines.map((l) => {
            const mine = l.sender.id === room.me;
            return l.kind === "message" ? (
              <article key={l.id} className={mine ? "mine" : ""}>
                {!mine && (
                  <strong className="group-sender" data-color={l.sender.color}>
                    {l.sender.name}
                  </strong>
                )}
                <span dir="auto">{l.text}</span>
                <small>
                  {new Date(l.time).toLocaleTimeString(en ? "en" : "bn", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </small>
              </article>
            ) : (
              <div key={l.id} className="thread-start">
                {mine ? t("You", "আপনি") : l.sender.name}{" "}
                {l.kind === "joined"
                  ? t("joined", mine ? "যোগ দিয়েছেন" : "যোগ দিলেন")
                  : t("left", "চলে গেলেন")}
              </div>
            );
          })}
        </div>
      </div>
      <div className="compose-area">
        <div className="typing" role="status">
          {!ready
            ? t("Reconnecting…", "আবার সংযোগ হচ্ছে…")
            : !dialog && error
              ? error
              : writing.length > 0 && (
                  <>
                    <span>
                      <i />
                      <i />
                      <i />
                    </span>
                    {writing.join(", ")}{" "}
                    {t(
                      writing.length === 1 ? "is typing…" : "are typing…",
                      "লিখছেন…",
                    )}
                  </>
                )}
        </div>
        {below && (
          <button
            className="down"
            title="Scroll down"
            onClick={() => {
              more(false);
            }}
          >
            <ArrowDown />
          </button>
        )}
        <Composer
          input={input}
          live={ready}
          text={text}
          change={change}
          onSend={submit}
          pending={pending}
          en={en}
        />
        <small className="privacy-line">
          {t("You are", "আপনার নাম")}{" "}
          {room.members.find((m) => m.id === room.me)?.name} ·{" "}
          {t("Keep personal details private.", "ব্যক্তিগত তথ্য গোপন রাখুন।")}
        </small>
      </div>
      {dialog && (
        <Modal close={() => open()}>
          {dialog === "members" && (
            <div className="member-sheet">
              <h2>
                {t("Members", "সদস্য")} · {count}
              </h2>
              <p dir="auto">{room.name}</p>
              {room.members.map((m) => (
                <div key={m.id} className="member-row">
                  <span data-color={m.color}>{m.name[0]}</span>
                  <strong>{m.name}</strong>
                  {m.id === room.me ? (
                    <small>{t("You", "আপনি")}</small>
                  ) : (
                    <>
                      <button onClick={() => open("report", m)}>
                        {t("Report", "রিপোর্ট")}
                      </button>
                      <button onClick={() => open("block", m)}>
                        {t("Block", "ব্লক")}
                      </button>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
          {dialog === "invite" && (
            <>
              <h2>{t("Invite link", "আমন্ত্রণ লিংক")}</h2>
              <p>
                {t(
                  "Anyone with this link can join while there’s space.",
                  "রুমে জায়গা থাকলে লিংক দিয়ে যে কেউ যোগ দিতে পারেন।",
                )}
              </p>
              <input
                aria-label={t("Invite link", "আমন্ত্রণ লিংক")}
                readOnly
                value={link}
                onFocus={(e) => e.target.select()}
              />
              <button
                className="primary mt-4"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(link);
                    status(t("Copied!", "কপি হয়েছে"));
                  } catch {
                    status(
                      t(
                        "Select and copy the link above.",
                        "উপরের লিংকটি নির্বাচন করে কপি করুন।",
                      ),
                    );
                  }
                }}
              >
                <Copy size={18} />
                {t("Copy Link", "লিংক কপি")}
              </button>
              <p role="status">{copy}</p>
            </>
          )}
          {dialog === "leave" && (
            <>
              <h2>{t("Leave Group?", "গ্রুপ ছাড়বেন?")}</h2>
              <p>
                {t(
                  "Your message history will be cleared from this tab.",
                  "এই ট্যাব থেকে আপনার বার্তা মুছে যাবে।",
                )}
              </p>
              <div className="group-tools">
                <button className="outline" onClick={() => open()}>
                  {t("Cancel", "বাতিল")}
                </button>
                <button
                  className="danger"
                  disabled={pending || !ready}
                  onClick={() => run({ op: "leave", room: id })}
                >
                  {t("Leave Group", "গ্রুপ ছাড়ুন")}
                </button>
              </div>
            </>
          )}
          {target && (dialog === "report" || dialog === "block") && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                if (dialog === "block")
                  run({ op: "block", room: id, target: target.id });
                else
                  run({
                    op: "report",
                    room: id,
                    target: target.id,
                    reason: reasons[Number(data.get("reason"))],
                    description: String(data.get("details")),
                  });
              }}
            >
              <h2>
                {dialog === "report"
                  ? t("Report", "রিপোর্ট")
                  : t("Block", "ব্লক")}{" "}
                {target.name}?
              </h2>
              <p>
                {t(
                  "You’ll leave the group and block this person for this session.",
                  "গ্রুপ ছেড়ে এই সেশনে তাকে ব্লক করবেন।",
                )}
              </p>
              {dialog === "report" && (
                <>
                  <p>
                    {t(
                      "Moderators may see up to 10 messages between you for " +
                        retention +
                        " days.",
                      "মডারেটররা " +
                        retention +
                        " দিন পর্যন্ত আপনাদের ১০টি বার্তা দেখতে পারেন।",
                    )}
                  </p>
                  <select name="reason" aria-label={t("Reason", "কারণ")}>
                    {reasons.map((r, i) => (
                      <option key={r} value={i}>
                        {en ? r : bnReasons[i]}
                      </option>
                    ))}
                  </select>
                  <textarea
                    className="mt-3"
                    name="details"
                    maxLength={500}
                    placeholder={t("Details (optional)", "বিস্তারিত (ঐচ্ছিক)")}
                  />
                </>
              )}
              <div className="group-tools">
                <button type="button" onClick={() => open("members")}>
                  {t("Cancel", "বাতিল")}
                </button>
                <button className="danger" disabled={!ready || pending}>
                  {dialog === "report"
                    ? t("Submit report", "রিপোর্ট পাঠান")
                    : t("Confirm block", "ব্লক করুন")}
                </button>
              </div>
            </form>
          )}
          {error && <p role="alert">{error}</p>}
        </Modal>
      )}
    </main>
  );
}
