"use client";

import { useEffect, useState } from "react";

export function Typewriter({ text, speed = 38, className = "" }: { text: string; speed?: number; className?: string }) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const t = setTimeout(() => setCount(text.length), 0);
      return () => clearTimeout(t);
    }
    let i = 0;
    const id = setInterval(() => {
      i += 1;
      setCount(i);
      if (i >= text.length) clearInterval(id);
    }, speed);
    return () => clearInterval(id);
  }, [text, speed]);

  const done = count >= text.length;
  return (
    <p className={className} aria-label={text}>
      <span aria-hidden className={done ? "" : "caret"}>
        {text.slice(0, count)}
      </span>
      {done && <span aria-hidden className="caret" />}
    </p>
  );
}
