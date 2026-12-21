import type { Failure } from "@ochena/shared";
export function moderate(text: string): Failure | undefined {
  const plain = text.normalize("NFKC").replace(/[\u200b-\u200f\ufeff]/g, "");
  if (
    /(?:https?:|www\.|[\w-]+\.[a-z]{2,}\b|@|(?:[0-9০-৯][ ().+-]*){8}|my (?:address|number) is|আমার (ঠিকানা|নাম্বার|নম্বর))/iu.test(
      plain,
    )
  )
    return "private";
  if (
    /\b(?:fuck|bitch|asshole|kys|balch[o0]d)\b|চোদ|হারামজাদা|মাদারচোদ/iu.test(
      plain,
    )
  )
    return "abuse";
}
export class Limits {
  private windows = new Map<string, { end: number; n: number }>();
  take(key: string, max: number, ms = 60000) {
    let item = this.windows.get(key);
    if (!item || item.end <= Date.now()) {
      item = { end: Date.now() + ms, n: 0 };
      this.windows.set(key, item);
    }
    return ++item.n <= max;
  }
  sweep() {
    for (const [key, v] of this.windows)
      if (v.end <= Date.now()) this.windows.delete(key);
  }
}
