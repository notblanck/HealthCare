# Scripd Thiruvallur — file plan for M1–M5

Source of truth: [PRD-thiruvallur.md](PRD-thiruvallur.md). Baseline: [CURRENT-STATE.md](CURRENT-STATE.md).
Each milestone ends with lint + typecheck + tests, a list of changed files, a list of things that need a human check, and a stop.

## User decisions (2 Dec 2026)

- **Approved:** the plan with the recommended defaults for Q1–Q7.
- **English only (overrides the PRD):** no Tamil, no language picker, no i18n layer, no Tamil font. This replaces PRD §3.1 (language first), §3.4 (Tamil primary, i18n files), the Tamil parts of guardrails 6 and 12, the Tamil acceptance check in §7, and Q5. Display text lives in English in the `data/` files next to its source. The speaker button reads aloud in English (`en-IN`). The review pack is the clinical sheet only (there is no `tamil-strings.csv`).

## Progress

- **M0 done** (2 Dec): audit, this plan.
- **M1 done** (2 Dec): data + guardrail CI, households/consent/audit, English-only family and worker shells.
- **M2 done** (2 Dec): deterministic decoder (shorthand + drug list, confidence ≥ 0.85, unclear lines never guessed), transcription-only OCR, written Dx vs suggestions from medicines, sensitive prescriptions hidden from family logins, Medicines tab (photo / type / samples → review next to the original → "Reminders set ✓" → calendar file), Home ("What to do now", today's doses per member, read-aloud), "Something looks wrong?" → worker task.
  - Deferred to M4 as planned: the worker's "Probable T2DM, HTN — confirm" view (data is stored now).
  - Photos are not stored; the transcribed text is (shown as "What was written").
  - Refill reminders apply to courses of 28+ days, 7 days before they run out.

- **M3 done** (2 Dec): scheme matcher (may be eligible / ask your VHN when a fact is unknown / hidden; confirmed conditions only; NTEP never on family screens; never summed), Muthulakshmi Reddy 5-stage tracker, checkup engine (ANC, tests, Td, PMSMA days, IFA/calcium from the LMP; UIP vaccines, Vitamin A, deworming, growth from the date of birth; NCD checks only for confirmed diabetes/BP), family timeline with overdue reasons, Home "Next checkup", "Ask my VHN" → worker task, health QR + printable card, text size and read-aloud speed, "Delete my family's data".
  - Erasure deletes the family's audit-log lines too and leaves one anonymous "data.erased" line; confirm this matches the PHC's record-keeping rules.

## 0. Decisions this plan assumes

| # | Decision | Why |
|---|---|---|
| D1 | **Reference content lives in `data/` as JSON** (schemes, facilities, schedules, drugs, vital rules, shorthand, Dx abbreviations, condition map, demo users). It is bundled into the app at build time and read by pure TypeScript. **Personal data lives in Supabase** (members, prescriptions, doses, visits, readings, flags, actions, consent, audit). | PRD §4 and guardrail 7 want reviewed files with sources; the database stays the only place for people's data. |
| D2 | **Validation with Zod schemas** in `src/data/schemas.ts`, exported as JSON Schema files to `data/schema/` (Zod 4 `toJSONSchema`). `scripts/check-data.mts` fails if any record lacks `source`, `source_url`, `last_verified` or `status`, and, when `SCRIPD_BUILD=production`, if any record is `needs_verification`. Run in `prebuild` and in a new GitHub Actions workflow. | Guardrail 10 + acceptance criterion "CI fails if…". |
| D3 | **The deployed site stays a demo build** (`SCRIPD_BUILD=demo` on Vercel), so the "Being checked" tags show and the build is not blocked. A production build is only ever made after the clinical and data sign-offs. | Almost every seed record will start as `needs_verification`; a production-mode build would (correctly) fail today. |
| D4 | **`patients` becomes the Member table** (new columns: `household_id`, `persona`, `dob`, `lmp_date`/`edd`, `abha_last4`, `rch_last4`, `cmchis_last4`, `qr_token`, `consent_at`) instead of a new table. A login can open every member of its household. | Doctor, pharmacy, prescriptions, doses and orders all point at `patients`; renaming would break them for no gain. |
| D5 | **Schedule events are computed, not stored**: due dates come from `schedules.json` + the member's DOB / LMP / confirmed conditions; the database stores only what happened (`schedule_completions`: member, rule, dose number, date, visit). Status (due / done / overdue / missed) is derived. | Keeps the schedule a single reviewed config; changing a rule after sign-off doesn't leave stale rows. |
| D6 | **Flags are computed when a visit is saved** (server action evaluates `vital-rules.json`) and stored with `rule_id` + `rule_version`; Actions are stored with owner, due date and a text key. | PRD §6 keeps `rule_version` on Flag for clinical audit. |
| D7 | ~~i18n (ta/en)~~ **English only** (user decision). UI copy in components; reference-content text in `data/` with its source. | User decision, 2 Dec 2026. |
| D8 | **Offline worker app**: port Sortd's IndexedDB outbox + service worker; encrypt the outbox and the cached area register with AES-GCM (WebCrypto) using a key derived from the worker's PIN (PBKDF2) each session; wipe synced items and the cache 30 days after the last sync. | Guardrail 15; Sortd's queue already has tests for retries and double-sends. |
| D9 | **QR = `SCRIPD:M:<128-bit random token>`**, nothing else. Printable card = a print-styled page (browser "Save as PDF"). | Guardrail 13; no PDF library needed. |
| D10 | **Routes**: beneficiary app under `/b` (`/b`, `/b/medicines`, `/b/schemes`, `/b/checkups`, `/b/family`), worker app under `/w` (`/w`, `/w/scan`, `/w/area`). Existing `/patient`, `/doctor`, `/pharmacy` stay for the "Other" roles. | Lets the old demo keep working while the new apps are built. |

## 1. Gaps and contradictions found in the PRD

1. **OCR vs "no LLM at runtime" (guardrail 6, §7 scan criterion).** The PRD needs OCR to scan prescriptions, but today's OCR is an LLM that also *interprets* the prescription. Guardrail 2's confidence threshold of 0.85 also needs a confidence score, and LLMs don't give calibrated per-line scores. See Q1.
2. **Drug DB and vaccine content aren't in the PRD.** §4.4 asks for ~60 generics with Tamil names and uses, and §4.3 gives vaccine *ages* but not vaccine *names*. But the prompt says to seed "only from PRD section 4", and guardrail 5 says code never invents clinical content. See Q2.
3. **Tiruppur demo vs guardrail 7.** §3.1 says to keep the current demo users. But their clinics and pharmacies are in Tiruppur, which breaks "every facility comes from `data/thiruvallur`". See Q3.
4. **Production check vs the live site.** Almost all seed data starts as `needs_verification`, so the "block production builds" CI check would break the Vercel production deploy. D3 resolves this by keeping the site a demo build; please confirm.
5. **Scheme rules need facts the data model doesn't hold.** CMCHIS needs a family-card flag, the old-age pension needs income criteria, and Uzhavar needs farmer registration. `family_card_flags` is in Household but not defined. Proposal: three household flags (`cmchis_card`, `bpl_income`, `farmer_registered`) entered by the worker. When a flag is unknown, the card shows "Ask your VHN" and is not counted as a match.
6. **Muthulakshmi Reddy stages include in-kind kits.** The ₹8,000 "received" in the acceptance criterion counts a nutrition kit as rupees. Proposal: show stages as "Nutrition kit (₹2,000 value)" and "₹6,000", with the total line "Up to ₹18,000 in 5 stages". It is one scheme, so this is not adding up different benefits.
7. **Thresholds for adults 30–59 aren't set.** `vital-rules.json` covers 60+ and pregnancy for high BP, and has a generic "Adult" row only for ≥ 180/110. NCD screening starts at 30, though. Proposal: apply only the PRD rows as written, and leave the gap unflagged for review.
8. **Tamil TTS isn't guaranteed.** Many low-end Androids don't ship a `ta-IN` voice. Proposal: if no Tamil voice exists, the speaker button says (in Tamil, on screen) that the phone has no Tamil voice, and links to how to add one. The acceptance check will be "reads aloud where a Tamil voice is installed".
9. **The IA canvas link can't be opened** from this session (not found, or not shared). The plan follows PRD §3, which lists the same tabs.
10. **Demo cast is incomplete.** Valli is a persona but has no login, and Nila's parent isn't named. The TB test member (§7) has no name. See Q4.
11. **"Low-sugar first-aid card approved by the MO"** (vital rules): the content isn't in the PRD, so it shows "Not yet available" until it is supplied (guardrail 5).

## 2. Questions (my recommended answer in **bold**; reply "go with defaults" to accept all)

- **Q1 — Reading paper prescriptions in M2.**
  - (a) **The vision model is used as OCR only.** It returns the lines exactly as written, with illegible parts marked `[?]` and no interpretation. All meaning (shorthand, drug, Tamil text, condition) then comes from the reviewed dictionaries, and confidence comes from the deterministic match score. Gemini stays as the OCR provider.
  - (b) On-device Tesseract.js: no AI, but weak on handwriting.
  - (c) No photo OCR in the MVP: typed text + doctor QR only.
- **Q2 — Clinical seed content.** **Draft it myself, every row `needs_verification`, `reviewed_by: null`, listed in `docs/review/clinical-config.csv` for a pharmacist and an MO.** This covers ~60 drugs (Tamil names, Tamil + English uses, brand aliases) and the UIP vaccine names per age. The alternative: you supply the lists and I only load them.
- **Q3 — Old Tiruppur demo.** **Keep it under "Other" (doctor / pharmacy / legacy patient), excluded from the Thiruvallur apps.** The alternative: remove it.
- **Q4 — Demo households.**
  - **Murugan (67) + Valli (63) share one phone; a caregiver son is noted but has no login in the MVP (caregiver mode is P1).**
  - **Kavitha (26, G2P1, 24 wk) + Nila (16 m) are one household; Kavitha's phone is "the parent".**
  - **A fictional test member "Test-TB (demo)" sits in Murugan's household, for the sensitive-condition check.**
  - **Selvi covers the Uthukottai demo sub-centre area.**
- **Q5 — Telugu.** **Later (not in M1–M5).**
- **Q6 — JE vaccine.** **Leave it out until the DHO confirms (open question).**
- **Q7 — Commits.** **One commit per milestone step, pushed at the end of each milestone (each push redeploys scripd-lake.vercel.app).**

## 3. File plan

Legend: **new**, *changed*. Tests go in `tests/`.

### M1 — Foundations (i18n, tokens, roles, demo users, data + validation, guardrail CI, feature flags)

| File | |
|---|---|
| **`data/thiruvallur/{schemes,facilities,schedules,drugs,demo-users,vital-rules,danger-signs}.json`** | Seeded from PRD §4 only (drugs/vaccines per Q2); every record has `source`, `source_url`, `last_verified`, `status`. `danger-signs.json` added because guardrail 5 makes danger-sign lists reviewed config |
| **`data/{rx-shorthand,dx-abbreviations,condition-map}.json`** | Shorthand and Dx dictionaries + drug-class → condition map (PRD §3.5 examples) |
| **`data/features.json`** | `features.<module>` flags for M6–M13, all `false` |
| **`src/data/schemas.ts`**, **`src/data/index.ts`** | Zod schemas + typed loaders (server-only) |
| **`data/schema/*.json`** | Generated JSON Schemas |
| **`scripts/check-data.mts`** | Source/status validator; production mode blocks `needs_verification` |
| **`.github/workflows/ci.yml`** | lint, typecheck, test, check-data (demo) + a production-mode dry run that is expected to fail until sign-off |
| *`package.json`* | `check:data`, `prebuild`, `gen:schemas` scripts |
| *`src/app/globals.css`* | 18px base, 56px targets, persona tokens (elder green, pregnancy plum, child blue), contrast-checked |
| *`src/components/DemoBanner.tsx`* | "Demo data — not medical advice" |
| **`src/components/BeingChecked.tsx`**, **`src/components/LastChecked.tsx`**, **`src/components/ComingSoon.tsx`** | Data-status tags and "Coming soon" cards (feature-flagged) |
| **`src/lib/features.ts`** | Flag reader |
| *`src/app/login/{page,LoginForm}.tsx`* | Beneficiary / Frontline worker / Other (Doctor, Pharmacy, legacy patient) |
| *`src/lib/auth.ts`*, *`src/proxy.ts`* | Roles `beneficiary`, `worker`; homes `/b`, `/w` |
| **`supabase/migrations/20261203000100_thiruvallur_people.sql`** | households, areas (sub-centre/PHC), workers, Member columns on `patients`, household access, consent, audit log, RLS |
| *`supabase/seed.sql`* | Adds Thiruvallur households + logins (Murugan/Valli, Kavitha/Nila, Selvi) from `demo-users.json` |
| **`src/app/b/layout.tsx`**, **`src/app/w/layout.tsx`** + tab placeholders | Shells with 5 / 3 tabs and Phase 2 entry points |
| **`src/app/consent/page.tsx`** | DPDP consent at first use (timestamped) |
| **`tests/data.test.ts`**, *`tests/db.test.ts`* | Every record validates and cross-references resolve; household and area RLS |
| **`docs/OPEN-DATA-QUESTIONS.md`** | Every placeholder and unverified value |

### M2 — Medicines (decode, diagnosis, conditions from medicines, reminders, Home "What to do now")

| File | |
|---|---|
| **`src/lib/rx/decode.ts`** | Line splitter → shorthand (`rx-shorthand.json`) → drug match (`drugs.json`, brand aliases, fuzzy score) → confidence; < 0.85 or two candidates → `needs_review` with raw text |
| **`src/lib/rx/diagnosis.ts`** | "Dx:" line → labels via `dx-abbreviations.json` (raw text kept) |
| **`src/lib/conditions.ts`** | Medicine → suggested condition with evidence; sensitive flag; confirmed-only gate |
| *`src/lib/read-rx.ts`*, *`src/lib/extract.ts`* | Per Q1: OCR-only output (raw lines), no interpretation |
| **`src/app/b/medicines/**`** | Scan / upload / type; decoded lines in plain English with pictogram, before/after food, days left, refill date, "free at govt" tag, raw line beside each; "Something looks wrong?" |
| **`src/components/rx/Pictogram.tsx`**, *`MedicineCard.tsx`* | Dose pictograms; plain-English use from `drugs.json` |
| **`src/app/b/page.tsx`** | Home: greeting + speaker, today's doses, 4 big actions, family switcher, next checkup, refill alert, "What to do now" (top 3), "Show my health QR" |
| **`src/components/Speak.tsx`** | Web Speech API `en-IN`, fallback message |
| **`supabase/migrations/…_rx_decode.sql`** | `raw_text`, `image_ref`, `diagnosis_written`, `member_id` on prescriptions; `raw_line`, `drug_key`, `confidence`, `needs_review` on lines; `conditions`, `actions` tables |
| **`tests/decode.test.ts`**, **`tests/conditions.test.ts`** | The §7 sample prescription, an unreadable line, Dx vs no-Dx, TB hidden |

### M3 — Schemes + Checkups

| File | |
|---|---|
| **`src/lib/schemes/match.ts`** | Rules from `schemes.json` → "You may be eligible" matches; unknown facts → "Ask your VHN"; never sums schemes |
| **`src/app/b/schemes/**`**, **`src/components/schemes/StageTracker.tsx`** | Cards (what you get, where, documents, official link, last checked), Muthulakshmi Reddy 5-stage tracker as a payment history |
| **`src/lib/checkups/schedule.ts`** | Elder / ANC / UIP / growth / Vitamin A / deworming due dates from `schedules.json` + DOB/LMP + confirmed conditions |
| **`src/app/b/checkups/**`** | Family timeline, member filter chips, overdue in red with reason, worker records |
| **`src/app/b/family/**`** | Members, switch, QR (screen + print card), masked IDs, my VHN + call, text size + voice settings |
| **`supabase/migrations/…_schemes_checkups.sql`** | `scheme_stages`, `schedule_completions` |
| **`tests/schemes.test.ts`**, **`tests/checkups.test.ts`** | Kavitha's matches (no separate PMMVY), Nila's next vaccines from her DOB |

### M4 — Worker app

| File | |
|---|---|
| **`src/lib/vitals/rules.ts`** | `vital-rules.json` → flags (severity, rule_version) → actions; emergency → danger screen |
| **`src/app/w/page.tsx`** | Today list for the area ordered by severity; due/done/overdue counts; priority flags; filters; offline banner + pending count |
| **`src/app/w/scan/**`** | QR / manual ID → member; visited / not home / referred; BP, sugar, Hb, weight, MUAC; items given; next visit proposed; condition confirm / reject |
| **`src/app/w/area/**`** | Combined register, coverage cards (NFHS-5 only here, year-labelled), scheme follow-ups, add beneficiary |
| **`src/app/danger/page.tsx`** | Fixed danger-sign screen: 108 / 102 call buttons + nearest 24-hour facility, nothing else |
| **`src/lib/offline/{queue,crypto,register}.ts`**, **`public/sw.js`** | Encrypted outbox + area cache (ported from Sortd), 30-day wipe |
| **`supabase/migrations/…_visits_vitals.sql`** | `visits`, `vital_readings`, `flags`, `record_visit()` (idempotent by client UUID, area check, audit log) |
| **`tests/vitals.test.ts`**, **`tests/offline-sync.test.ts`**, *`tests/db.test.ts`* | Hb 9.2 → moderate anaemia (not a diagnosis); BP 150/96 in pregnancy → same-day referral + danger check; offline save → sync once; worker outside area refused |

### M5 — Polish + review pack

| File | |
|---|---|
| **`scripts/review-pack.mts`** → **`docs/review/clinical-config.csv`** | Every clinical row (schedules, vaccines, danger signs, drug rows, vital rules, shorthand, condition map) with reviewer columns |
| **`docs/DEMO.md`** | The four-part demo script from the prompt |
| Lighthouse pass at 360px on beneficiary screens (≥ 90 accessibility); fixes as found | |
| *`README.md`*, *`src/app/about/page.tsx`* | Thiruvallur scope, real vs demo, guardrails |
