import { diffDays } from "./schedule";

export type Member = {
  id: string;
  name: string;
  sex: "F" | "M" | "O";
  persona: "elder" | "pregnant" | "child" | "other" | null;
  dob: string | null;
  birth_year: number;
  lmp_date: string | null;
  edd: string | null;
  obstetric: string | null;
  abha_last4: string | null;
  rch_last4: string | null;
  cmchis_last4: string | null;
  qr_token: string;
  consent_at: string | null;
};

/** Whole months between two ISO dates. */
export function monthsBetween(from: string, to: string) {
  const [y1, m1, d1] = from.split("-").map(Number);
  const [y2, m2, d2] = to.split("-").map(Number);
  return (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
}

/** "67 years" for adults, "16 months" under 2 years. */
export function ageText(m: Pick<Member, "dob" | "birth_year">, today: string) {
  if (!m.dob) return `${Number(today.slice(0, 4)) - m.birth_year} years`;
  const months = monthsBetween(m.dob, today);
  return months < 24 ? `${months} month${months === 1 ? "" : "s"}` : `${Math.floor(months / 12)} years`;
}

export function pregnancyWeeks(lmp: string | null, today: string) {
  return lmp ? Math.floor(diffDays(lmp, today) / 7) : null;
}

/** IDs are only ever shown masked to the last 4 digits (guardrail 14). */
export const masked = (last4: string | null) => (last4 ? `•••• ${last4}` : "Not added");
