"use client";

import { useEffect, useRef, useState } from "react";

const READER_ID = "alibi-qr-reader";

/**
 * Camera QR scanner (html5-qrcode) with a typed 4-digit code fallback.
 * Calls onScan with the raw QR text, or onCode with a typed code.
 */
export function Scanner({
  onScan,
  onCode,
  busy,
  error,
}: {
  onScan: (text: string) => void;
  onCode: (code: string) => void;
  busy: boolean;
  error: string | null;
}) {
  const [camError, setCamError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const onScanRef = useRef(onScan);
  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    let cancelled = false;
    let handled = false;
    let scanner: import("html5-qrcode").Html5Qrcode | null = null;
    let started: Promise<unknown> = Promise.resolve();

    import("html5-qrcode").then(({ Html5Qrcode }) => {
      if (cancelled) return;
      scanner = new Html5Qrcode(READER_ID, { verbose: false });
      started = scanner
        .start(
          { facingMode: "environment" },
          { fps: 10, qrbox: (w, h) => {
              const s = Math.floor(Math.min(w, h) * 0.75);
              return { width: s, height: s };
            } },
          (text) => {
            if (handled) return;
            handled = true;
            scanner?.pause(true);
            onScanRef.current(text);
            // allow another scan if the parent shows an error and keeps the scanner open
            setTimeout(() => {
              handled = false;
              try {
                scanner?.resume();
              } catch {}
            }, 1500);
          },
          () => {},
        )
        .catch((e: unknown) => {
          const msg = String(e);
          setCamError(
            /Permission|NotAllowed/i.test(msg)
              ? "Camera access was blocked. Allow it in your browser settings, or type the suspect's code below."
              : "Couldn't open the camera. Type the suspect's 4-digit code below instead.",
          );
        });
    });

    return () => {
      cancelled = true;
      started
        .then(() => scanner?.stop())
        .then(() => scanner?.clear())
        .catch(() => {});
    };
  }, []);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (/^\d{4}$/.test(code)) onCode(code);
  }

  return (
    <div className="space-y-5">
      <div className="overflow-hidden rounded-lg border border-blood/60 bg-black">
        <div id={READER_ID} className="aspect-square w-full [&_video]:!h-full [&_video]:!w-full [&_video]:object-cover" />
      </div>
      {camError ? (
        <p className="text-center text-sm text-blood">{camError}</p>
      ) : (
        <p className="text-center text-sm text-muted">Point your camera at the suspect&apos;s QR code.</p>
      )}

      <form onSubmit={submit} className="rounded-lg border border-paper/10 bg-paper/[0.04] p-4">
        <label className="block font-type text-sm uppercase tracking-[0.15em] text-paper/90" htmlFor="suspect-code">
          Enter suspect code
        </label>
        <div className="mt-2 flex gap-2">
          <input
            id="suspect-code"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 4))}
            inputMode="numeric"
            autoComplete="off"
            pattern="\d{4}"
            placeholder="0000"
            className="w-full min-w-0 rounded-md border border-paper/15 bg-black/40 px-4 py-3 text-center font-type text-3xl tracking-[0.4em] text-paper outline-none focus:border-blood focus:ring-1 focus:ring-blood"
          />
          <button
            type="submit"
            disabled={busy || code.length !== 4}
            className="rounded-md bg-blood px-5 font-type uppercase tracking-wider text-paper disabled:opacity-50"
          >
            {busy ? "…" : "Go"}
          </button>
        </div>
      </form>

      {error && (
        <p role="alert" className="rounded-md border border-blood/60 bg-blood-dark/30 p-3 text-center text-sm text-paper">
          {error}
        </p>
      )}
    </div>
  );
}
