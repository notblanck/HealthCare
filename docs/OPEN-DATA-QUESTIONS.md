# Open data questions (Thiruvallur MVP)

Every record in `data/` is `needs_verification` until a named person checks it. The demo build shows "Being checked" on it, and a production build (`SCRIPD_BUILD=production`) refuses to build (`npm run check:data`). This page lists what is **missing** or **drafted**, and who should answer it. Nothing here was looked up and filled in by the AI assistant.

## Missing: needs the District Health Office (DHO) / TN DMS&RHS

| Item | Where it is used | What is there now |
|---|---|---|
| Names, GPS points and NCD-clinic / vaccination days of the ~50 PHCs and ~300 sub-centres in the pilot blocks | Facilities, visit cards, directions, worker area | Two **demo** places: "Uthukottai PHC (demo)" and "Uthukottai Health Sub-Centre (demo)", with demo coordinates and demo days (Tuesday NCD clinic, Wednesday vaccination) |
| GPS points for the 11 government hospitals in PRD §4.2 | Directions, "nearest 24-hour facility" on the danger screen | `lat`/`lng` are null, so no directions are shown |
| Which hospitals have 24-hour emergency | Danger screen | Only Government Taluk Hospital, Tiruvallur is marked (PRD §4.2); the others are "unknown" |
| Thiruvallur Nutrition Rehabilitation Centre (NRC) | MUAC < 11.5 cm referral | Rule says "PHC or NRC"; NRC not named |
| Is JE vaccine part of the Thiruvallur schedule? | Child vaccine timeline | Left out (`schedules.json` → `excluded`) |
| Health worker phone numbers | Family tab "My VHN" call button | Not stored; shows "Number not added yet" |

## Drafted by the AI assistant: needs a pharmacist / medical officer (Q2 decision)

| Item | File | Note |
|---|---|---|
| 60 drug rows: generic names, strengths, forms, brand aliases, plain-English use, pregnancy note, sensitive flag | `data/thiruvallur/drugs.json` | `reviewed_by` is null on every row; from M2 the medicine screens show "Not yet checked by a pharmacist" |
| "Free at govt" flags | `drugs.json` → `free_at_govt` | Drafts; confirm against the TNMSC essential drug list |
| Jan Aushadhi prices | `drugs.json` → `jan_aushadhi_mrp` | All null (not looked up) |
| UIP vaccine names per age (BCG, OPV, Pentavalent, Rotavirus, fIPV, PCV, MR, DPT boosters) | `schedules.json` → `vaccines`, `uip_*` rules | PRD gives the ages, not the names; check against U-WIN |
| Td in pregnancy (Td-1 at registration, Td-2 four weeks later) | `schedules.json` → `td1`, `td2` | PRD only says "Td doses" |
| Calcium in pregnancy: start and duration | `schedules.json` → `calcium` | Start set to 13 weeks; duration not in the PRD (null) |
| Postnatal check schedule | `schedules.json` → `postnatal` | Not in the PRD; will show "Not yet available" |
| Drug → condition suggestions beyond the PRD's six examples (other diabetes drugs, losartan, HCTZ, budesonide-formoterol, TB, HIV and mental-health drugs) | `data/condition-map.json` | Beta-blockers deliberately not mapped (used for heart conditions too) |
| Diagnosis abbreviations beyond the PRD examples | `data/dx-abbreviations.json` | |
| Shorthand words (OD, BD, TDS, HS, SOS, A/F, B/F, AC, PC…) | `data/rx-shorthand.json` | QID and STAT are marked "not schedulable": always "Ask your pharmacist or VHN" |

## Clinical rules: need medical-officer sign-off (PRD §3.5, §4.3)

| Item | File | Question for the MO |
|---|---|---|
| All 12 vital-sign rules | `vital-rules.json` | `approved_by` / `approved_on` are null |
| MUAC 11.5–12.5 cm boundary | `muac_mam` | Is 12.5 cm itself "moderate" or "normal"? Coded as `< 12.5` |
| BP thresholds for adults 30–59 | `vital-rules.json` | The PRD sets ≥ 140/90 only for 60+ and pregnancy; only ≥ 180/110 applies to all adults |
| Second trimester start (PMSMA eligibility, IFA and calcium start) | `schemes.json` → `pmsma`, `schedules.json` | Coded as 13 weeks |
| ANC 4 window "36 weeks – term" | `schedules.json` → `anc4` | Term coded as 40 weeks |
| Vitamin A "every 6 months from 9 months to 5 years" | `schedules.json` → `vitamin_a` | Taken literally from the PRD (9, 15, 21… months) |
| Deworming upper age | `schedules.json` → `deworming` | PRD says "from 1 year"; coded until 10 years (the MVP's age range) |
| Low-sugar (< 70 mg/dL) first-aid card | `vital-rules.json` → `low_sugar_card` | Content not supplied; will show "Not yet available" |
| Danger-sign lists | `danger-signs.json` | From PRD guardrail 4; needs sign-off |
| All schedules | `schedules.json` | `approved_by` / `approved_on` are null |
| Reminder clock times | `src/lib/schedule.ts` → `slotTime` | Meals assumed at 8:00, 13:00, 20:00; "before food" 30 min earlier, "after food" 30 min later, empty stomach 6:30 AM / 10 PM. Should these be configurable per family? |
| Which medicines get a refill reminder | `src/lib/family-meds.ts` | Courses of 28 days or more, 7 days before they run out (PRD §4.3 says "refill reminder 7 days before medicines run out" for elders with diabetes/BP) |
| Decoder confidence threshold 0.85 and name matching | `src/lib/rx/decode.ts` | From PRD guardrail 2; a one-letter OCR slip in a 9-letter name still matches. A pharmacist should test it on real slips |

## Schemes: details the PRD does not give

| Item | Note |
|---|---|
| "Where to go" | Only known for old-age pension (taluk office), POSHAN 2.0 (Anganwadi) and RBSK (District Early Intervention Centre); the rest will show "Not yet available" |
| Documents needed | Not in the PRD for any scheme; all will show "Not yet available" |
| Old-age pension monthly amount | Not in the PRD (null) |
| Official links for Uzhavar Pathukappu Thittam and NTEP | Not in the PRD (null) |
| Facts the match rules need | Household flags `cmchis_card`, `pmjay_eligible`, `bpl_income`, `farmer_registered` must be recorded by the health worker; unknown = "Ask your VHN", never a match |
| Anaemia Mukt Bharat for lactating mothers | No "lactating" status in the data model yet |
| Every scheme record | Source is the PRD / research report; each needs checking against its official portal (`last_verified` is null) |
| Muthulakshmi Reddy stage dates | The tracker's received / expected dates are demo values (stage month from the PRD, day offsets invented). The real status comes from PICME; no sync until M8 |
| Grace period before "overdue" | One-off checks without a window turn overdue 28 days after the due date; repeating checks after 28 days or the interval, whichever is shorter (`src/lib/checkups/schedule.ts`). Needs MO confirmation |

## Product decisions that change the PRD

- **English only** (user decision, 2 Dec 2026). No Tamil strings, language picker or Tamil font. This replaces the Tamil-first rules in PRD §3.1, §3.4, guardrails 6 and 12, and the Tamil acceptance check in §7.
