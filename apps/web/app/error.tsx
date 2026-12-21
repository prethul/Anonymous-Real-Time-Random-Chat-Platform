"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main>
      <button onClick={reset}>আবার চেষ্টা করুন • Retry</button>
    </main>
  );
}
