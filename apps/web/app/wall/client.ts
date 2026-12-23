import { socket, toast } from "../../lib/store";
import { useEffect, useRef, useState } from "react";
export type Guest = {
  name: string;
  avatar: string;
  incoming: boolean;
  token: string;
  postLimit: number;
  commentLimit: number;
  categories: { name: string; icon: string }[];
};
export type Entry = {
  id: string;
  name: string;
  avatar: string;
  mine: boolean;
  incoming: boolean;
  created: string;
  body: string;
  post: string | null;
  reply: string | null;
  quote: string | null;
  category: string;
  reactions: number;
  comments: number;
  kind?: string;
};
type Cursor = { score: number; id: string };
type Page = { items: Entry[]; cursor: Cursor | null };
export function call<T = boolean>(payload: object): Promise<T> {
  if (!socket.connected)
    return Promise.reject(Error("Offline. Reconnect and try again."));
  return new Promise((resolve, reject) =>
    socket.timeout(9000).emit("wall", payload, (err, result) => {
      if (err || result.error)
        reject(Error(result?.error || "Connection timed out."));
      else resolve(result.data as T);
    }),
  );
}
export function say(message: string) {
  toast([message, message]);
}
export function problem(e: unknown) {
  say(e instanceof Error ? e.message : "Please try again.");
}
let opening: Promise<Guest> | undefined;
export async function open() {
  return (opening ??= call<Guest>({ op: "open", token: localStorage.wallGuest })
    .then((g) => {
      localStorage.wallGuest = g.token;
      return g;
    })
    .finally(() => {
      opening = undefined;
    }));
}
export function useFeed(query: object, revision: number) {
  const key = JSON.stringify(query);
  const [page, set] = useState<Page>(),
    [error, warn] = useState(""),
    [loading, busy] = useState(false);
  const sequence = useRef(0),
    latest = useRef<Page | undefined>(undefined);
  async function load(more = false) {
    const n = ++sequence.current;
    busy(true);
    warn("");
    try {
      const old = latest.current;
      const read = (cursor?: Cursor | null) =>
        call<Page>({ op: "feed", ...JSON.parse(key), cursor });
      const data = await read(more ? old?.cursor : undefined);
      // Refresh the visible depth so a live update doesn't collapse a paged thread.
      while (
        !more &&
        data.cursor &&
        data.items.length < (old?.items.length ?? 0) &&
        n === sequence.current
      ) {
        const next = await read(data.cursor);
        data.items.push(...next.items);
        data.cursor = next.cursor;
      }
      if (n !== sequence.current) return;
      const items = more ? [...(old?.items ?? []), ...data.items] : data.items;
      latest.current = {
        ...data,
        items: Array.from(new Map(items.map((i) => [i.id, i])).values()),
      };
      set(latest.current);
    } catch (e) {
      if (n === sequence.current) warn((e as Error).message);
    } finally {
      if (n === sequence.current) busy(false);
    }
  }
  useEffect(() => {
    latest.current = undefined;
    set(undefined);
    void load();
    return () => {
      sequence.current++;
    };
  }, [key]);
  useEffect(() => {
    if (latest.current) void load();
  }, [revision]);
  return { page, error, loading, load };
}
