"use client";
import { use } from "react";
import { notFound } from "next/navigation";
import { pages } from "../../lib/copy";
import { useChat } from "../../lib/store";
export default function Info({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params),
    i = +useChat((s) => s.en);
  if (!Object.hasOwn(pages, slug)) notFound();
  const [title, ...paragraphs] = pages[slug as keyof typeof pages];
  const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  return (
    <main className="panel prose">
      <h1>{title[i]}</h1>
      {paragraphs.map((p) => (
        <p key={p[0]}>{p[i]}</p>
      ))}
      <small>
        {i
          ? "Draft • Operator identity, effective date and policy review required before launch."
          : "খসড়া • প্রকাশের আগে পরিচালকের পরিচয়, কার্যকর তারিখ ও নীতি চূড়ান্ত করতে হবে।"}
      </small>
      <p>
        {contact ? (
          <a href={"mailto:" + contact}>{contact}</a>
        ) : i ? (
          "Operator contact pending before launch."
        ) : (
          "প্রকাশের আগে যোগাযোগের ঠিকানা যুক্ত হবে।"
        )}
      </p>
    </main>
  );
}
