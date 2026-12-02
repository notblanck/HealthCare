const TZ = "Asia/Kolkata";
const L = "en-IN";

const asDate = (d: string | Date) => (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(d + "T12:00:00+05:30") : new Date(d));

export const dateShort = (d: string | Date) => asDate(d).toLocaleDateString(L, { timeZone: TZ, day: "numeric", month: "short" });
export const dateLong = (d: string | Date) => asDate(d).toLocaleDateString(L, { timeZone: TZ, day: "numeric", month: "short", year: "numeric" });
export const dateDay = (d: string | Date) => asDate(d).toLocaleDateString(L, { timeZone: TZ, weekday: "short", day: "numeric", month: "short" });
/** "Sat, 28 Nov" this year, "Wed, 28 Jul 2027" in any other year. */
export const dateSmart = (d: string | Date) =>
  asDate(d).toLocaleDateString(L, { timeZone: TZ }).slice(-4) === new Date().toLocaleDateString(L, { timeZone: TZ }).slice(-4)
    ? dateDay(d)
    : asDate(d).toLocaleDateString(L, { timeZone: TZ, weekday: "short", day: "numeric", month: "short", year: "numeric" });
export const weekday = (d: string | Date = new Date()) => asDate(d).toLocaleDateString(L, { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });
export const time = (d: string | Date) => new Date(d).toLocaleTimeString(L, { timeZone: TZ, hour: "numeric", minute: "2-digit" }).toUpperCase();
export const dateTime = (d: string | Date) => `${dateShort(d)}, ${time(d)}`;

/** "20:30" → "8:30 PM" */
export function clock(hm: string) {
  const [h, m] = hm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

export function greeting(d = new Date()) {
  const h = Number(d.toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", hour12: false }));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export const firstName = (name: string) => name.replace(/^Dr\.\s*/, "").split(/[\s(]/)[0];

/** "4T3-96F-42L7"-style grouping, as India Post prints DIGIPINs. */
export const formatDigipin = (d: string | null | undefined) => (d ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : "");

export function km(n: number) {
  return n < 1 ? `${Math.round(n * 1000)} m` : `${n.toLocaleString(L, { maximumFractionDigits: 1 })} km`;
}

export function plural(n: number, one: string, many = one + "s") {
  return `${n} ${n === 1 ? one : many}`;
}
