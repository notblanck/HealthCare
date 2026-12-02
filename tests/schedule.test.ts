import { describe, expect, it } from "vitest";
import { adherence, course, courseEnd, dosesForDay, followUp, frequency, nextDose, logIndex, pattern, qtyLabel, slotLabel, streak, type Item } from "@/lib/schedule";
import { buildIcs } from "@/lib/ics";
import { allergyClash } from "@/lib/allergy";
import { formatRxCode, normaliseRxCode, rxCodeFromScan } from "@/lib/rx";

const item = (o: Partial<Item>): Item => ({
  id: o.name ?? "x", name: "Med", strength: null, form: "tablet", dose: "1 tablet", morning: 0, afternoon: 0, night: 0, sos: false,
  food: "after", start_on: "2026-12-01", days: 5, end_on: "2026-12-05", instructions: null, purpose: null, ...o,
});

const metformin = item({ name: "Metformin", morning: 1, night: 1, days: 30, end_on: "2026-12-30" });
const azithro = item({ name: "Azithromycin", morning: 1, food: "before", days: 3, end_on: "2026-12-03" });
const thyroid = item({ name: "Levothyroxine", morning: 1, food: "empty", days: null, end_on: null });

describe("schedule", () => {
  it("writes the Indian 1-0-1 shorthand and plain frequency", () => {
    expect(pattern(metformin)).toBe("1-0-1");
    expect(pattern(item({ morning: 0.5, night: 1 }))).toBe("½-0-1");
    expect(frequency(metformin)).toBe("Twice a day");
    expect(frequency(item({ sos: true }))).toBe("Only when needed");
  });

  it("labels times by meal and food timing", () => {
    expect(slotLabel("morning", "before")).toBe("Before breakfast");
    expect(slotLabel("night", "after")).toBe("After dinner");
    expect(slotLabel("morning", "empty")).toBe("On waking, empty stomach");
    expect(qtyLabel({ dose: "1 tablet" }, 2)).toBe("2 tablets");
    expect(qtyLabel({ dose: "5 ml" }, 2)).toBe("2 × 5 ml");
  });

  it("lists a day's doses in clock order and drops finished courses", () => {
    const d2 = dosesForDay([metformin, azithro, thyroid], "2026-12-02").map((d) => `${d.time} ${d.item.name}`);
    expect(d2).toEqual(["06:30 Levothyroxine", "07:30 Azithromycin", "08:30 Metformin", "20:30 Metformin"]);
    const d4 = dosesForDay([metformin, azithro, thyroid], "2026-12-04").map((d) => d.item.name);
    expect(d4).not.toContain("Azithromycin");
  });

  it("knows where each line is in its course", () => {
    expect(course(azithro, "2026-12-02")).toEqual({ state: "active", day: 2, of: 3, left: 2 });
    expect(course(azithro, "2026-12-05")).toEqual({ state: "done", endedDaysAgo: 2 });
    expect(course(thyroid, "2027-03-01")).toMatchObject({ state: "active", left: null });
    expect(courseEnd([metformin, azithro])).toBe("2026-12-30");
    expect(courseEnd([metformin, thyroid])).toBeNull();
  });

  it("picks the next dose and measures adherence and streaks", () => {
    const logs = [
      { item_id: "Metformin", dose_on: "2026-12-01", slot: "morning" as const, status: "taken" as const },
      { item_id: "Metformin", dose_on: "2026-12-01", slot: "night" as const, status: "taken" as const },
      { item_id: "Metformin", dose_on: "2026-12-02", slot: "morning" as const, status: "taken" as const },
    ];
    const doses = dosesForDay([metformin], "2026-12-02");
    expect(nextDose(doses, logIndex(logs), "2026-12-02")?.slot).toBe("night");
    expect(nextDose(doses, logIndex([]), "2026-12-02")?.slot).toBe("morning");
    expect(adherence([metformin], logs, "2026-12-01", "2026-12-02")).toEqual({ due: 4, taken: 3, pct: 75 });
    expect(streak([metformin], logs, "2026-12-02")).toBe(1);
  });

  it("describes the follow-up", () => {
    expect(followUp("2026-12-01", "2026-12-04")).toEqual({ kind: "overdue", days: 3 });
    expect(followUp("2026-12-05", "2026-12-04")).toEqual({ kind: "tomorrow", days: 1 });
    expect(followUp(null, "2026-12-04")).toBeNull();
  });
});

describe("calendar export", () => {
  it("has one daily reminder per medicine and time, and the follow-up", () => {
    const ics = buildIcs(
      { code: "ARUN4FVR", doctor_name: "Dr. A. Meenakshi", clinic_name: "Kongu Family Clinic", follow_up_on: "2026-12-07", follow_up_note: "Bring CBC" },
      [metformin, azithro],
      { today: "2026-12-02", stamp: new Date("2026-12-02T00:00:00Z") },
    );
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(4);
    expect(ics).toContain("DTSTART;TZID=Asia/Kolkata:20261202T073000");
    expect(ics).toContain("RRULE:FREQ=DAILY;UNTIL=20261203T235959");
    expect(ics).toContain("DTSTART;VALUE=DATE:20261207");
    expect(ics.split("\r\n").every((l) => l.length <= 75)).toBe(true);
  });
});

describe("allergy check", () => {
  it("catches direct and cross-group matches", () => {
    expect(allergyClash(["Penicillin"], "Amoxicillin")).toMatch(/penicillin group/);
    expect(allergyClash(["Aspirin"], "Diclofenac")).toMatch(/NSAID/);
    expect(allergyClash(["Penicillin"], "Azithromycin")).toBeNull();
  });
});

describe("prescription codes", () => {
  it("reads typed codes and scanned URLs", () => {
    expect(normaliseRxCode("arun 4fvr")).toBe("ARUN4FVR");
    expect(normaliseRxCode("ARUN4FV0")).toBeNull();
    expect(rxCodeFromScan("https://scripd.vercel.app/rx/ARUN4FVR")).toBe("ARUN4FVR");
    expect(formatRxCode("ARUN4FVR")).toBe("ARUN 4FVR");
  });
});

describe("AI reading limits", () => {
  it("clamps what the model returns before the patient sees it", async () => {
    const { normaliseReading } = await import("@/lib/extract");
    const line = { name: " Paracetamol ", strength: "650 mg", form: "tablet" as const, dose: "1 tablet", morning: 9, afternoon: -1, night: 0.4, sos: false, food: "after" as const, days: 999.6, instructions: null, uncertain: false };
    const r = normaliseReading({
      readable: true, doctor_name: null, doctor_meta: null, clinic_name: null, issued_on: "28/11/2026", diagnosis: null, advice: null, tests: [], follow_up_on: "2026-12-12", follow_up_note: null,
      items: [line, { ...line, name: "  ", morning: 0, night: 0 }, ...Array.from({ length: 20 }, () => line)],
    });
    expect(r.items).toHaveLength(15);
    expect(r.items[0]).toMatchObject({ name: "Paracetamol", morning: 4, afternoon: 0, night: 0.5, days: 365 });
    expect(r.issued_on).toBeNull();
    expect(r.follow_up_on).toBe("2026-12-12");
  });
});
