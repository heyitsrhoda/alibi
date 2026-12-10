"use client";

import { useEffect, useState } from "react";
import { Typewriter } from "@/components/Typewriter";

type Phase = "count" | "is" | "name" | "ending" | "done";

const COUNT_FROM = 3;
const TICK_MS = 1000;
const IS_MS = 1600;
const NAME_MS = 2200;

/**
 * 3… 2… 1… → "THE KILLER IS" → name (huge, red) → typed ending → children (verdict/stats).
 * Stage and phones get the Realtime event at the same moment and run the same timings,
 * so no phone spoils the projector. With animate=false (page opened after the reveal)
 * everything shows at once.
 */
export function RevealSequence({
  killerName,
  ending,
  animate,
  size,
  children,
}: {
  killerName: string | null; // null while results are loading
  ending: string;
  animate: boolean;
  size: "stage" | "phone";
  children?: React.ReactNode;
}) {
  const [phase, setPhase] = useState<Phase>(animate ? "count" : "done");
  const [n, setN] = useState(COUNT_FROM);

  useEffect(() => {
    if (!animate) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    for (let i = 1; i < COUNT_FROM; i++) timers.push(setTimeout(() => setN(COUNT_FROM - i), i * TICK_MS));
    const tCount = COUNT_FROM * TICK_MS;
    timers.push(setTimeout(() => setPhase("is"), tCount));
    timers.push(setTimeout(() => setPhase("name"), tCount + IS_MS));
    timers.push(setTimeout(() => setPhase(ending ? "ending" : "done"), tCount + IS_MS + NAME_MS));
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once per reveal
  }, [animate]);

  const stage = size === "stage";
  const showIs = phase !== "count";
  const showName = phase === "name" || phase === "ending" || phase === "done";
  const showEnding = phase === "ending" || phase === "done";

  if (phase === "count") {
    return (
      <div className="flex flex-1 flex-col items-center justify-center py-10 text-center" aria-live="assertive">
        <p className={`font-type uppercase tracking-[0.3em] text-muted ${stage ? "text-3xl" : "text-base"}`}>
          The detectives have spoken
        </p>
        <p
          key={n}
          className={`pop-in mt-6 font-type text-blood drop-shadow-[0_0_40px_rgba(226,75,74,0.6)] ${
            stage ? "text-[14rem] leading-none" : "text-9xl"
          }`}
        >
          {n}…
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col items-center py-8 text-center" aria-live="polite">
      {showIs && (
        <p
          className={`pop-in font-type uppercase tracking-[0.35em] text-paper ${
            stage ? "text-4xl md:text-5xl" : "text-xl"
          }`}
        >
          The killer is
        </p>
      )}

      {showName && (
        <h1
          className={`pop-in mt-4 break-words font-type uppercase text-blood drop-shadow-[0_0_45px_rgba(226,75,74,0.65)] ${
            stage ? "text-8xl md:text-9xl xl:text-[11rem] leading-none" : "text-6xl"
          }`}
        >
          {killerName ?? "…"}
        </h1>
      )}

      {showEnding && ending && (
        <div className={`mx-auto mt-10 text-left ${stage ? "max-w-5xl" : "max-w-md"}`}>
          {phase === "ending" ? (
            <Typewriter
              text={ending}
              speed={stage ? 32 : 18}
              onDone={() => setPhase("done")}
              className={`font-type leading-relaxed text-paper ${stage ? "text-2xl md:text-3xl" : "text-base"}`}
            />
          ) : (
            <p className={`font-type leading-relaxed text-paper ${stage ? "text-2xl md:text-3xl" : "text-base"}`}>
              {ending}
            </p>
          )}
        </div>
      )}

      {phase === "done" && <div className="pop-in mt-10 w-full">{children}</div>}
    </div>
  );
}
