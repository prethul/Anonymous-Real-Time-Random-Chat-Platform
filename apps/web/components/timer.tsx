import { useEffect, useState } from "react";
export function Timer({ since }: { since: number }) {
  const [now, update] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => update(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const t = Math.max(0, Math.floor((now - since) / 1000));
  return (
    <time>
      {Math.floor(t / 60)}:{String(t % 60).padStart(2, "0")}
    </time>
  );
}
