import { Prisma } from "@prisma/client";
import { Limits, moderate } from "./safety";
export class WallError extends Error {}
export function fail(message = "This item is unavailable."): never {
  throw new WallError(message);
}
export function clean(input: string, max: number) {
  const body = input.trim().normalize("NFC");
  if (
    !body ||
    [...body].length > max ||
    /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(body.replace(/[\n\r\t]/g, ""))
  )
    fail("Check your text and character count.");
  if (
    moderate(body) ||
    /kill (yourself|you)|send nudes|child porn|মেরে ফেল|আত্মহত্যা কর/iu.test(body)
  )
    fail("Please remove harmful words, links or personal information.");
  return body;
}

export const live = { deleted: false, removed: false };
export function visible(me: string): Prisma.WallEntryWhereInput {
  return {
    ...live,
    user: {
      blocks: { none: { other: me } },
      blocked: { none: { author: me } },
    },
  };
}

export function quota(
  limits: Limits,
  me: string,
  ip: string,
  key: string,
  max: number,
  ms = 60000,
) {
  if (
    !limits.take("wall:" + key + me, max, ms) ||
    !limits.take("wallip:" + key + ip, max * 5, ms)
  )
    fail("Too many attempts. Please wait.");
}
