import { SLOTS, addDays, qtyLabel, slotLabel, slotTime, type Item } from "./schedule";

/**
 * Calendar file with a daily reminder for every medicine and time of day, plus
 * the follow-up visit. Works with Google Calendar, Apple Calendar and Outlook,
 * so reminders ring even when the app is closed.
 */
export type IcsRx = {
  code: string;
  doctor_name: string;
  clinic_name: string | null;
  follow_up_on: string | null;
  follow_up_note: string | null;
  clinic_address?: string | null;
  clinic_digipin?: string | null;
};

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const ymd = (iso: string) => iso.replace(/-/g, "");
const hm = (t: string) => t.replace(":", "") + "00";

/** Folds lines longer than 75 octets, as RFC 5545 requires. */
function fold(line: string) {
  const out: string[] = [];
  let rest = line;
  while (rest.length > 74) {
    out.push(rest.slice(0, 74));
    rest = " " + rest.slice(74);
  }
  out.push(rest);
  return out.join("\r\n");
}

const VTIMEZONE = [
  "BEGIN:VTIMEZONE",
  "TZID:Asia/Kolkata",
  "BEGIN:STANDARD",
  "DTSTART:19700101T000000",
  "TZOFFSETFROM:+0530",
  "TZOFFSETTO:+0530",
  "TZNAME:IST",
  "END:STANDARD",
  "END:VTIMEZONE",
];

export function buildIcs(rx: IcsRx, items: Item[], opts: { today: string; stamp?: Date; longTermDays?: number }) {
  const stamp = (opts.stamp ?? new Date()).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines: string[] = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Scripd//Prescription reminders//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", ...VTIMEZONE];

  for (const it of items) {
    // start from today if the course began earlier, so past days do not fill the calendar
    const start = it.start_on > opts.today ? it.start_on : opts.today;
    const end = it.end_on ?? addDays(start, (opts.longTermDays ?? 90) - 1);
    if (end < start) continue;
    for (const slot of SLOTS) {
      const qty = Number(it[slot]);
      if (qty <= 0) continue;
      const name = [it.name, it.strength].filter(Boolean).join(" ");
      const desc = [
        `${qtyLabel(it, qty)} · ${slotLabel(slot, it.food)}`,
        it.purpose,
        it.instructions,
        it.end_on ? `Last dose on ${it.end_on}.` : "Continue until your doctor says to stop.",
        `Prescription ${rx.code} from ${rx.doctor_name}.`,
      ]
        .filter(Boolean)
        .join("\n");
      lines.push(
        "BEGIN:VEVENT",
        `UID:${rx.code}-${it.id}-${slot}@scripd`,
        `DTSTAMP:${stamp}`,
        `DTSTART;TZID=Asia/Kolkata:${ymd(start)}T${hm(slotTime(slot, it.food))}`,
        "DURATION:PT10M",
        `RRULE:FREQ=DAILY;UNTIL=${ymd(end)}T235959`,
        `SUMMARY:${esc(`💊 ${name} — ${qtyLabel(it, qty)}`)}`,
        `DESCRIPTION:${esc(desc)}`,
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        `DESCRIPTION:${esc(`Time for ${name}`)}`,
        "TRIGGER:PT0M",
        "END:VALARM",
        "END:VEVENT",
      );
    }
  }

  if (rx.follow_up_on) {
    const where = [rx.clinic_name, rx.clinic_address, rx.clinic_digipin ? `DIGIPIN ${rx.clinic_digipin}` : null].filter(Boolean).join(", ");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${rx.code}-followup@scripd`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${ymd(rx.follow_up_on)}`,
      `DTEND;VALUE=DATE:${ymd(addDays(rx.follow_up_on, 1))}`,
      `SUMMARY:${esc(`🩺 Follow-up with ${rx.doctor_name}`)}`,
      ...(where ? [`LOCATION:${esc(where)}`] : []),
      `DESCRIPTION:${esc([rx.follow_up_note, `Prescription ${rx.code}`].filter(Boolean).join("\n"))}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${esc(`Doctor visit tomorrow: ${rx.doctor_name}`)}`,
      "TRIGGER:-PT15H",
      "END:VALARM",
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
