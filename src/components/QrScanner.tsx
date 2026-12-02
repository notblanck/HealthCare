"use client";
import { useEffect, useId, useRef } from "react";

/** Camera QR scanner (html5-qrcode). Calls onResult once with the decoded text. */
export function QrScanner({ onResult, onError }: { onResult: (text: string) => void; onError: (e: unknown) => void }) {
  const id = "qr-" + useId().replace(/:/g, "");
  const done = useRef(false);
  const cb = useRef({ onResult, onError });
  useEffect(() => {
    cb.current = { onResult, onError };
  }, [onResult, onError]);

  useEffect(() => {
    let cancelled = false;
    let scanner: { stop: () => Promise<void>; clear: () => void; isScanning: boolean } | null = null;
    (async () => {
      const { Html5Qrcode } = await import("html5-qrcode");
      if (cancelled) return;
      const s = new Html5Qrcode(id, { verbose: false });
      scanner = s;
      await s.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 230, height: 230 } },
        (text) => {
          if (done.current) return;
          done.current = true;
          navigator.vibrate?.(80);
          cb.current.onResult(text);
        },
        () => {},
      );
      if (cancelled) await s.stop().catch(() => {});
    })().catch((e) => !cancelled && cb.current.onError(e));
    return () => {
      cancelled = true;
      if (scanner?.isScanning) scanner.stop().then(() => scanner?.clear()).catch(() => {});
    };
  }, [id]);

  return <div id={id} className="aspect-square w-full overflow-hidden rounded-2xl bg-ink [&_video]:object-cover" />;
}
