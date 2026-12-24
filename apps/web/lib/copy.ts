const configuredName = process.env.NEXT_PUBLIC_APP_NAME?.trim();
export const brand = {
  // Existing deployments may still have the original name in their build settings.
  name:
    !configuredName ||
    /^(ochena|strangers meet|uu connecting)$/i.test(configuredName)
      ? "Let's-ConnectBD"
      : configuredName,
  tagline: [
    "কিছু গল্প শুরু হয় অচেনা কারো সাথে।",
    "Every conversation starts with a stranger.",
  ],
  title: [
    ["দুজন অচেনা।", "একটা হ্যালো।"],
    ["Two strangers.", "One hello."],
  ],
  subtitle: [
    "পরিচয় গোপন রেখে বাংলাদেশের কারও সাথে কথা বলুন। নিবন্ধন লাগবে না।",
    "Chat anonymously with someone in Bangladesh. No sign-up needed.",
  ],
  cta: ["কথা শুরু করুন", "Start Chatting"],
};
export function interestLabel(item: string, en: boolean, index: number) {
  if (!en) return bnInterests[index] ?? item;
  return topicLabel(item);
}
// Keep the stored category and matchmaking values unchanged.
export function topicLabel(item: string) {
  return item === "University Life" ? "Study Life" : item;
}
const bnInterests = [
  "গান",
  "সিনেমা",
  "গেমিং",
  "প্রযুক্তি",
  "প্রোগ্রামিং",
  "ফুটবল",
  "ক্রিকেট",
  "অ্যানিমে",
  "বই",
  "ভ্রমণ",
  "পড়াশোনা",
  "ক্যারিয়ার",
  "খাবার",
  "ইংরেজি চর্চা",
  "আড্ডা",
];
export const bnReasons = [
  "হয়রানি",
  "স্প্যাম",
  "যৌন বিষয়বস্তু",
  "বিদ্বেষমূলক বক্তব্য",
  "প্রতারণা",
  "১৮ বছরের কম বয়সী",
  "ব্যক্তিগত তথ্য প্রকাশ",
  "হুমকি",
  "অন্যান্য",
];
export const errors = {
  invalid: ["তথ্য ঠিক নেই। আবার চেষ্টা করুন।", "Check your input."],
  limit: ["একটু বিরতি দিয়ে চেষ্টা করুন।", "Slow down and try again later."],
  blocked: [
    "এই সেশনে সাময়িক নিষেধাজ্ঞা আছে।",
    "This session is temporarily banned.",
  ],
  private: [
    "লিংক, নম্বর বা ব্যক্তিগত তথ্য পাঠাবেন না।",
    "Remove links, numbers or personal details.",
  ],
  abuse: ["সম্মান দিয়ে কথা বলুন।", "Please use respectful language."],
  unavailable: [
    "এখন সংযোগ পাওয়া যাচ্ছে না।",
    "Service or stranger unavailable.",
  ],
  stale: ["কথোপকথনটি আর চালু নেই।", "Conversation or request no longer active."],
  repeat: ["একই বার্তা বারবার পাঠাবেন না।", "Please avoid repeated messages."],
  busy: ["অন্য ট্যাবে সেশনটি চালু আছে।", "Session active in another tab."],
};
export const pages = {
  about: [
    ["পরিচিতি", "About"],
    brand.tagline,
    [
      "বাংলাদেশের প্রাপ্তবয়স্কদের জন্য পরিচয় ছাড়া লেখায় আড্ডা। নিবন্ধন লাগে না। মিল থাকলে আগে একই আগ্রহের কাউকে খুঁজি।",
      "A text chat for adults in Bangladesh. No registration. We look for shared interests first.",
    ],
  ],
  privacy: [
    ["গোপনীয়তা নীতি", "Privacy Policy"],
    [
      "পাবলিক রুমের নাম সবাই দেখতে পারেন। লিংক থাকলে যে কেউ প্রাইভেট রুমে যোগ দিতে পারেন। গ্রুপে থাকা অবস্থায় সর্বশেষ ৫০টি বার্তা ও নোটিশ সাময়িকভাবে রাখা হয়। রিপোর্টে সর্বোচ্চ ১০টি বার্তা থাকতে পারে।",
      "Public room names are visible to everyone. Anyone with a private invite link can join. Each group member has a temporary history of up to 50 messages and notices while in the room. Reports can retain up to ten messages between the reporter and the reported member.",
    ],
    [
      "ওয়ালের পরিচয় এই ব্রাউজারে থাকে। ডেটা মুছলে পোস্টের নিয়ন্ত্রণ হারাতে পারেন। পোস্ট ও মন্তব্য প্রকাশ্য। ব্যক্তিগত চ্যাট ২৪ ঘণ্টা থাকে। রিপোর্ট করলে শেষ ১০টি বার্তা পর্যন্ত সংরক্ষিত হতে পারে।",
      "The Wall stores a private access token in this browser. Clearing it can permanently lose access. Your nickname links public posts and comments. Identities, interactions and moderation records persist. Wall chats expire after 24 hours and messages are cleared after closure. Reports can retain content or up to ten messages, normally for seven days. Notifications last 30 days.",
    ],
    [
      "সংযোগ হারালে ১৫ সেকেন্ড পর্যন্ত ফিরে আসতে পারবেন। চ্যাট শেষে দুই মিনিটের জন্য সাময়িকভাবে পরিসংখ্যান ও আবার দেখা করার তথ্য রাখা হয়। স্মৃতির ছবি আপনার ব্রাউজারেই তৈরি হয়। এতে বার্তা বা পরিচয় থাকে না।",
      "A dropped chat can resume for up to 15 seconds. The server keeps a temporary summary and Meet Again details for up to two minutes after the chat ends. Your browser creates the memory card without chat text or personal identifiers.",
    ],
    [
      "সম্পূর্ণ গোপনীয়তার নিশ্চয়তা নেই। ব্রাউজারে ভাষা ও থিম থাকে। অস্থায়ী টোকেন ট্যাবের সেশন স্টোরেজে থাকে। সেবাদাতারা আইপি ও সংযোগ তথ্য দেখতে বা রাখতে পারে।",
      "Anonymity is limited. Language and theme stay in local storage and a temporary token in tab session storage. Hosts may process or log IP and connection data.",
    ],
    [
      "সেশন আইডির হ্যাশ, সময় ও সম্মতি সাধারণত ২৪ ঘণ্টা থাকে। গত ৫০টি বার্তা চ্যাট চলাকালে মেমরিতে থাকে। রিপোর্ট করলে দুই পক্ষের শেষ ১০টি পর্যন্ত বার্তা, কারণ ও বিবরণ সাধারণত ৭ দিন থাকে।",
      "Session hashes, times and consent normally expire after 24 hours. Up to 50 messages stay in server memory during chat. Reports include a reason, description and up to ten recent messages from both sides, normally for seven days.",
    ],
    [
      "নিষেধাজ্ঞার রেকর্ড মেয়াদ শেষে মুছে যায়। দৈনিক মোট সংখ্যা থেকে যায়। ব্যাকআপ আরও কিছুদিন থাকতে পারে।",
      "Ban records expire with the ban. Daily totals remain. Cleanup runs every minute while online. Backups may persist longer.",
    ],
  ],
  terms: [
    ["ব্যবহারের শর্ত", "Terms of Service"],
    [
      "শুধু ১৮ বছর বা তার বেশি বয়সীদের জন্য। বয়স নিজে ঘোষণা করতে হয়। নিয়ম মানুন। অপব্যবহারে সেশন বন্ধ হতে পারে। সংযোগ বা বার্তা হারাতে পারে।",
      "Adults 18+ only. Age is self-declared. Follow the guidelines. Abuse can lead to suspension. Sessions and messages may be lost.",
    ],
  ],
  guidelines: [
    ["কমিউনিটির নিয়ম", "Community Guidelines"],
    [
      "১৮+ • সম্মান দিয়ে কথা বলুন। হয়রানি, হুমকি, বিদ্বেষ, যৌন বিষয়বস্তু, স্প্যাম ও প্রতারণা নিষিদ্ধ।",
      "18+ only. Be kind. No harassment, threats, hate, sexual content, spam or scams.",
    ],
    [
      "কারও ব্যক্তিগত তথ্য চাইবেন না বা দেবেন না। অস্বস্তি হলে রিপোর্ট করুন বা বেরিয়ে আসুন।",
      "Never request or share identifying details. Report unsafe behaviour or leave.",
    ],
  ],
  safety: [
    ["নিরাপত্তা", "Safety"],
    [
      "নাম, ফোন নম্বর, ঠিকানা, পাসওয়ার্ড বা ওটিপি দেবেন না। টাকা পাঠাবেন না। স্বয়ংক্রিয় ফিল্টার সবকিছু ধরতে পারে না।",
      "Keep names, phone numbers, addresses, passwords and codes private. Never send money. Automated filters can miss abuse.",
    ],
    [
      "চ্যাট চলাকালে রিপোর্ট করলে প্রমাণসহ অভিযোগ জমা হবে এবং চ্যাট শেষ হবে। ব্লক শুধু এই সেশনের জন্য। যেকোনো সময় বের হতে পারেন।",
      "Report during the chat to submit evidence and end it. Blocks last only for these sessions. You can leave anytime.",
    ],
  ],
  problem: [
    ["সমস্যা জানান", "Report a Problem"],
    [
      "চ্যাটে অসদাচরণ জানাতে রিপোর্ট চাপুন। কারিগরি সমস্যায় ডিভাইস ও সমস্যার বিবরণ দিন। ব্যক্তিগত তথ্য বা চ্যাট পাঠাবেন না।",
      "Use Report in chat for abuse. For technical issues include your device and steps to reproduce. Omit personal details and chats.",
    ],
  ],
};
