"use client";
import { Printer, Share2 } from "lucide-react";

export function SlipActions() {
  return (
    <div className="flex gap-2">
      <button
        type="button"
        onClick={() => (navigator.share ? navigator.share({ title: "Prescription", url: location.href }).catch(() => {}) : navigator.clipboard?.writeText(location.href))}
        className="btn btn-secondary btn-sm"
      >
        <Share2 className="size-4" aria-hidden /> Share
      </button>
      <button type="button" onClick={() => window.print()} className="btn btn-primary btn-sm">
        <Printer className="size-4" aria-hidden /> Print
      </button>
    </div>
  );
}
