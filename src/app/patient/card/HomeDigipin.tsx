"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Crosshair, Loader2, MapPin, Pencil } from "lucide-react";
import { setHome } from "@/app/actions/patient";
import { decodeDigipin, encodeDigipin, normaliseDigipin } from "@/lib/digipin";
import { Digipin } from "@/components/Digipin";

/**
 * Set the home DIGIPIN: from the phone's location (the DIGIPIN is computed on
 * the phone with India Post's algorithm) or by typing a DIGIPIN you already know.
 */
export function HomeDigipin({ current, address }: { current: string | null; address: string | null }) {
  const router = useRouter();
  const [editing, setEditing] = useState(!current);
  const [point, setPoint] = useState<{ lat: number; lng: number; acc?: number } | null>(null);
  const [typed, setTyped] = useState("");
  const [addr, setAddr] = useState(address ?? "");
  const [error, setError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [pending, start] = useTransition();
  const preview = point ? safeEncode(point.lat, point.lng) : null;

  function locate() {
    setError(null);
    if (!navigator.geolocation) return setError("This browser can’t share location. Type your DIGIPIN instead.");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLocating(false);
        setPoint({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy });
      },
      () => {
        setLocating(false);
        setError("Location permission was denied. Type your DIGIPIN instead.");
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  if (!editing && current) {
    return (
      <div className="flex items-center justify-between gap-3">
        <Digipin code={current} size="lg" />
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditing(true)}>
          <Pencil className="size-4" aria-hidden /> Change
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <button type="button" className="btn btn-primary w-full" onClick={locate} disabled={locating}>
        {locating ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Crosshair className="size-4" aria-hidden />}
        Use my current location
      </button>
      <div className="flex items-center gap-3 text-[0.75rem] text-muted">
        <span className="h-px flex-1 bg-line" /> or type it <span className="h-px flex-1 bg-line" />
      </div>
      <input
        value={typed}
        onChange={(e) => {
          setTyped(e.target.value.toUpperCase());
          const d = normaliseDigipin(e.target.value);
          setPoint(d ? decodeDigipin(d) : null);
        }}
        placeholder="e.g. 4P3-JK8-52C9"
        aria-label="DIGIPIN"
        maxLength={12}
        autoCapitalize="characters"
        className="field font-mono tracking-[0.12em]"
      />
      {preview && (
        <div className="rounded-xl bg-rx-soft p-3">
          <p className="flex items-center gap-1.5 text-[0.75rem] font-semibold text-rx">
            <MapPin className="size-3.5" aria-hidden /> Your home DIGIPIN
          </p>
          <Digipin code={preview} size="lg" />
          {point?.acc && point.acc > 30 && <p className="mt-1 text-[0.75rem] text-warn">Location accuracy is about {Math.round(point.acc)} m. Stand at your gate and try again for a precise DIGIPIN.</p>}
        </div>
      )}
      <label className="block">
        <span className="label">Address line (for the delivery person)</span>
        <input className="field" value={addr} onChange={(e) => setAddr(e.target.value)} maxLength={200} placeholder="Door no., street, landmark" />
      </label>
      {error && (
        <p role="alert" className="text-[0.8125rem] font-medium text-neg">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        {current && (
          <button type="button" className="btn btn-secondary flex-1" onClick={() => setEditing(false)}>
            Cancel
          </button>
        )}
        <button
          type="button"
          className="btn btn-primary flex-1"
          disabled={!point || !preview || pending}
          onClick={() =>
            start(async () => {
              const r = await setHome({ lat: point!.lat, lng: point!.lng, address: addr });
              if (r.ok) {
                setEditing(false);
                router.refresh();
              } else setError(r.error);
            })
          }
        >
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden />} Save home DIGIPIN
        </button>
      </div>
    </div>
  );
}

function safeEncode(lat: number, lng: number) {
  try {
    return encodeDigipin(lat, lng);
  } catch {
    return null;
  }
}
