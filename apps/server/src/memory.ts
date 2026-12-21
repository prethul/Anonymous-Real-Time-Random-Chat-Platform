import { randomInt } from "node:crypto";
import type { Memory } from "@ochena/shared";
import type { Room } from "./matching";

const quotes = [
  "Some strangers become beautiful memories.",
  "For a moment, we were more than strangers.",
  "Different lives, one shared moment.",
  "Some conversations stay longer than the people.",
  "We never knew each other's names, yet we shared a moment.",
  "Not every connection needs a name.",
  "Perhaps we will meet again.",
  "Two unknown souls, one unforgettable conversation.",
  "Somewhere, someone will remember this moment.",
  "We met by chance and left with a memory.",
  "Even temporary people can leave permanent memories.",
  "Maybe in another conversation, we will meet again.",
];
export function summarize(room: Room, now: number): Memory {
  return {
    start: room.since,
    seconds: Math.max(0, Math.floor((now - room.since) / 1000)),
    delivered: room.delivered,
    reactions: room.reactions,
    quote: quotes[randomInt(quotes.length)],
  };
}
