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
export interface ServerEvents {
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
