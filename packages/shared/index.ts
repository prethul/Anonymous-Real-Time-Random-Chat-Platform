import { z } from "zod";
export { z };
export const interests = [
  "Music",
  "Movies",
  "Gaming",
  "Technology",
  "Programming",
  "Football",
  "Cricket",
  "Anime",
  "Books",
  "Travel",
  "University Life",
  "Career",
  "Food",
  "English Practice",
  "Random Talk",
] as const;
export const reasons = [
  "Harassment",
  "Spam",
  "Sexual Content",
  "Hate Speech",
  "Scam",
  "Underage User",
  "Sharing Personal Information",
  "Threats",
  "Other",
] as const;
export const join = z.strictObject({
  adult: z.literal(true),
  rules: z.literal(true),
  interests: z
    .array(z.enum(interests))
    .max(3)
    .refine((a) => new Set(a).size === a.length),
});
const room = z.strictObject({ room: z.uuid() });
export const report = room.extend({
  reason: z.enum(reasons),
  description: z.string().trim().max(500).optional(),
});
const meet = room.extend({ token: z.string().regex(/^[a-f0-9]{64}$/) });
const messageId = z.string().regex(/^[a-f0-9]{32}$/);
export const schemas = {
  "meet:accept": meet,
  "meet:cancel": meet,
  "meet:dismiss": room,
  "chat:received": room.extend({ ids: z.array(messageId).min(1).max(50) }),
  "chat:react": room.extend({ id: messageId, active: z.boolean() }),
  "session:create": z.strictObject({}),
  "session:resume": z.strictObject({
    token: z.string().regex(/^[a-f0-9]{64}$/),
  }),
  "queue:join": join,
  "queue:leave": z.strictObject({ since: z.number().int().positive() }),
  "chat:send": room.extend({
    text: z.string().max(1000).trim().min(1),
    nonce: z.uuid(),
  }),
  "chat:typing": room,
  "chat:stop-typing": room,
  "chat:next": room,
  "chat:leave": room,
  "chat:block": room,
  "chat:report": report,
};
export type Selection = z.infer<typeof join>;
export type WallResult = { data?: unknown; error?: string };
export type ClientEvents = {
  [K in keyof typeof schemas]: (data: z.infer<(typeof schemas)[K]>) => void;
};
export type WallEvents = {
  wall: (payload: unknown, ack: (result: WallResult) => void) => void;
};
export type Message = {
  id: string;
  room: string;
  text: string;
  time: number;
  mine: boolean;
  nonce?: string;
  reacted?: boolean;
  delivered?: boolean;
};
export type Memory = {
  start: number;
  seconds: number;
  delivered: number;
  reactions: number;
  quote: string;
};
export type Ending = {
  room: string;
  memory: Memory;
  strangerLeft: boolean;
  remainingMs: number;
  token?: string;
  waiting: boolean;
};
export type Match = {
  reunited?: boolean;
  room: string;
  common: string[];
  since: number;
  away: boolean;
  history: Message[];
};
export type Failure =
  | "invalid"
  | "limit"
  | "blocked"
  | "private"
  | "abuse"
  | "unavailable"
  | "stale"
  | "repeat"
  | "busy";
type Signal = (room: string) => void;
const consent = { adult: z.literal(true), rules: z.literal(true) };
const clean = z
  .string()
  .trim()
  .min(1)
  .refine(
    (text) =>
      !/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(
        text,
      ) && /[^\s\p{Cf}]/u.test(text),
  );
export const groupAction = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("sync") }),
  z.strictObject({ op: z.literal("close") }),
  z.strictObject({
    op: z.literal("create"),
    ...consent,
    name: clean.max(42).refine((v) => !/[<>\n]/.test(v)),
    private: z.boolean(),
  }),
  z.strictObject({
    op: z.literal("join"),
    ...consent,
    code: z.union([z.uuid(), z.string().regex(/^[a-f0-9]{64}$/)]),
  }),
  z.strictObject({ op: z.literal("random"), ...consent }),
  room.extend({ op: z.literal("leave") }),
  room.extend({
    op: z.literal("send"),
    text: clean.max(1000),
    nonce: z.uuid(),
  }),
  room.extend({ op: z.literal("typing"), active: z.boolean() }),
  room.extend({ op: z.literal("block"), target: z.uuid() }),
  report.extend({ op: z.literal("report"), target: z.uuid() }),
]);
export type GroupAction = z.infer<typeof groupAction>;
export type GroupSummary = { id: string; name: string; count: number };
export type GroupMember = { id: string; name: string; color: number };
export type GroupLine = {
  id: string;
  time: number;
  sender: GroupMember;
  kind: "joined" | "left" | "message";
  text: string;
};
export type GroupState = {
  id: string;
  name: string;
  code: string;
  me: string;
  members: GroupMember[];
  lines: GroupLine[];
};
export type GroupError = Failure | "full" | "empty" | "closed";
export type GroupEvents = {
  group: (action: GroupAction, ack: (error: GroupError | null) => void) => void;
};
export interface ServerEvents {
  "group:list": (rooms: GroupSummary[]) => void;
  "group:state": (state: GroupState | null) => void;
  "group:line": (room: string, line: GroupLine) => void;
  "group:typing": (room: string, member: string, active: boolean) => void;
  "wall:update": (area: "feed" | "inbox" | "room" | "categories") => void;
  "meet:state": (state: Ending) => void;
  "chat:reaction": (data: {
    room: string;
    id: string;
    active: boolean;
  }) => void;
  "chat:delivered": (data: { room: string; ids: string[] }) => void;
  "session:ready": (data: {
    token: string;
    selection?: Selection;
    retention: number;
    active: boolean;
    ended?: boolean;
  }) => void;
  "session:expired": () => void;
  "users:online": (count: number) => void;
  "queue:joined": (since: number) => void;
  "queue:searching": () => void;
  "queue:cancelled": () => void;
  "match:found": (data: Match) => void;
  "chat:message": (data: Message) => void;
  "chat:ack": (data: Message) => void;
  "stranger:typing": Signal;
  "stranger:stop-typing": Signal;
  "stranger:disconnected": Signal;
  "stranger:reconnected": Signal;
  "chat:ended": (room: string, reason?: "stranger-left" | "ended") => void;
  "report:success": Signal;
  "error:message": (error: Failure) => void;
}
