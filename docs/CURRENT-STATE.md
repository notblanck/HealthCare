# Scripd — current state (M0 audit, 2 Dec 2026)

This describes the code at commit `e59fbb8` (branch `main`), deployed at https://scripd-lake.vercel.app. It is the baseline for [PRD-thiruvallur.md](PRD-thiruvallur.md).

## 1. Stack

| Layer | What | Notes |
|---|---|---|
| Framework | Next.js 16.4 (App Router, Turbopack), React 19.3, TypeScript 5.9 | Server components + server actions; `src/proxy.ts` refreshes the session and guards routes |
| Styling | Tailwind CSS 4 with design tokens in `src/app/globals.css` | Geist font (Latin only; **no Tamil glyphs**). Base text 16px; buttons 44–52px tall |
| Database / auth | Supabase (project `scripd`, ref `thnbctoahqxralxrihjl`, Mumbai) | Postgres + Row Level Security, email/password auth used for demo PIN logins. Only the publishable key is in the app; no service-role key |
| Hosting | Vercel project `scripd` (team notblancks-projects), Git-connected to `notblanck/HealthCare` | Every push to `main` deploys to production |
| QR | `qrcode` (render, server-side SVG), `html5-qrcode` (camera scan) | |
| Maps | Leaflet + OpenStreetMap tiles | Pharmacy delivery map only |
| AI | `ai` 7 + `@ai-sdk/google` (Gemini Flash, user's key) with AI Gateway fallback | Used only to read photos of paper prescriptions (see §5) |
| Tests | Vitest + PGlite (real migrations + seed run in-process Postgres) | 26 tests: RLS, RPCs, schedule maths, calendar file, DIGIPIN, allergy check, AI-reading limits |
| CI | **None.** No `.github/workflows`; Vercel runs `next build` only | |
| Offline / PWA | **None.** No service worker, no IndexedDB | Sortd (`~/Projects/WasteManagement`) has a tested IndexedDB outbox (`src/lib/offline/queue.ts`) and `public/sw.js` that can be ported |
| i18n | **None.** All copy is hard-coded English in components | |

## 2. Routes

| Route | Who | What it does |
|---|---|---|
| `/` | all | Redirects to the role's home or `/login` |
| `/login` | public | Role tabs (Patient / Doctor / Pharmacy), demo-user list from `demo_accounts`, PIN 123456 |
| `/about` | public | "What's real" table |
| `/patient` | patient | Today: new-prescription banner, next/overdue dose, morning/afternoon/night checklist (tick taken/skip), SOS medicines, 7-day adherence, streak, next visit card (clinic DIGIPIN + directions), open orders, active prescriptions |
| `/patient/scan` | patient | Scripd slip (camera QR or typed 8-char code) **or** photo of a paper prescription → AI reading → patient edits every line → save as "not verified" |
| `/patient/meds` | patient | Current medicines (cards) + past prescriptions |
| `/patient/card` | patient | Health card (blood group, allergies, conditions, current medicines, emergency contact) + set home DIGIPIN (GPS or typed) |
| `/rx/[code]` | patient / doctor of that clinic / any pharmacy | One prescription, role-aware: patient sees schedule, medicine cards, advice, tests, next visit, order panel; pharmacy sees dispense table + its orders |
| `/rx/[code]/ics` | patient | Calendar file: daily alarm per medicine/time + follow-up |
| `/slip/[code]` | doctor / patient | Printable prescription slip with QR |
| `/doctor` | doctor | KPIs, follow-ups with adherence since the visit, recent prescriptions |
| `/doctor/new` | doctor | Prescription writer: patient search, generic formulary, 1-0-1 chips, food, duration, allergy clash warning, tests, follow-up |
| `/pharmacy` | pharmacy | Order queue, status actions, delivery map by DIGIPIN |
| `/pharmacy/scan` | pharmacy | Scan / type a prescription code → `/rx/[code]` |

## 3. Components and libraries worth knowing

- **Shells:** `AppShell` (phone frame + bottom tabs via `MobileNav`, raised centre Scan button), `DeskShell` + `DeskNav` (doctor/pharmacy top bar), `DemoBanner` (on every page: "Prototype with demo data. Not medical advice.").
- **Prescription UI:** `rx/MedicineCard` (purpose, 1-0-1 dots, how much, until, day X of Y, progress), `patient/DoseTimeline` (optimistic tick-to-take), `patient/VisitCard` (next visit + clinic DIGIPIN + directions), `rx/Settled` (the "Prescription added" confirmation moment), `Slot` (morning/afternoon/night icons and colours), `Digipin` (3-3-4 display).
- **Scanning:** `QrScanner` (camera), `ScanCode` (camera with typed-code fallback, used by patient and pharmacy).
- **Pure logic (unit-tested):** `lib/schedule.ts` (meal-anchored times, pattern "1-0-1", course day/days left, doses for a day, next dose, adherence, streak, follow-up status), `lib/ics.ts` (RFC 5545 reminders), `lib/digipin.ts` (India Post algorithm, mirrored in SQL), `lib/allergy.ts`, `lib/rx.ts` (8-char codes), `lib/geo.ts` (distance, directions link), `lib/format.ts` (IST dates).

## 4. Data

**Database (Supabase), `supabase/migrations/`:**
- Directory: `clinics`, `doctors`, `pharmacies` (each with a generated `digipin`), `medicines` (30-row generic formulary with an English `purpose` line).
- People: `patients` (one row per person: sex, birth year, allergies, conditions, emergency contact, caregiver note, home lat/lng → `home_digipin`), `profiles` (login → role + one patient/doctor/pharmacy id), `demo_accounts`.
- Clinical: `prescriptions` (code, doctor/clinic snapshot, diagnosis, advice, tests, follow-up, `source` e_rx | scanned, `verified`, `received_at`), `prescription_items` (name, strength, form, dose, morning/afternoon/night, sos, food, start, days, generated `end_on`, instructions, purpose), `dose_logs`.
- Pharmacy: `pharmacy_orders` (delivery to home DIGIPIN or pickup, status machine), `dispensations` (append-only, limited to the prescribed quantity).
- Rules: prescriptions, lines and dispensations are append-only (triggers). Every write is a role-checked `SECURITY DEFINER` function (`issue_prescription`, `save_scanned_prescription`, `receive_prescription`, `log_dose`, `set_home`, `place_order`, `dispense`, `set_order_status`, `find_patients`, `get_rx`). RLS: patients see their own rows; doctors their clinic's; pharmacies their orders; a pharmacy can open any prescription by its code.

**Seed (`supabase/seed.sql`, function `scripd_private.seed_demo()`):** fictional Tiruppur demo: 2 clinics, 2 doctors, 3 pharmacies, 5 patients (Arun, Lakshmi, Kavin, Fatima, Ravi), 6 prescriptions, ~214 dose logs, 4 orders, 10 logins.

**No `data/` folder exists.** All clinical/reference content is either in the SQL seed (formulary) or hard-coded in TypeScript (meal times, shorthand handling inside the AI prompt, allergy groups, the "What's real" table). Nothing carries `source` / `last_verified` / `status`.

## 5. How login and prescription parsing work today

**Login.** `/login` lists `demo_accounts` (readable by anon). `signIn` (server action) calls Supabase `signInWithPassword(email, PIN)`; the profile's role decides the home route. `getProfile()` / `requireRole()` in `lib/auth.ts` guard layouts. A phone camera opening `/rx/CODE` while signed out returns there after sign-in.

**Prescription input, three paths:**
1. **Doctor-issued (structured):** doctor builds lines from the formulary → `issue_prescription` → slip with QR (`https://…/rx/CODE`). The patient scans or types the code → `receive_prescription` → "Prescription added". No parsing involved.
2. **Photo of a paper prescription:** the phone compresses the image → `readPrescriptionPhoto` → `lib/read-rx.ts` asks a vision LLM (Gemini Flash, fallback chain; or Claude via AI Gateway) for a JSON reading (`lib/extract.ts`), which `normaliseReading()` clamps (0–4 per dose, 1–365 days, ≤ 15 lines). The LLM interprets shorthand itself (OD/BD/TDS/HS, AC/PC, "x 1 wk") from instructions in the prompt. The patient reviews and edits every line, then `save_scanned_prescription` stores it with `verified = false`.
3. There is no typed-text path and no drug-database matching: AI-read lines are matched to the formulary only by exact generic name, to fill the `purpose` line.

**This conflicts with PRD guardrails 2, 5 and 6** (no LLM output at runtime for medical content; no guessed drugs; confidence < 0.85 → raw text + "Ask your pharmacist"). Path 2 has to change in M2; see the questions in [PLAN-M1-M5.md](PLAN-M1-M5.md).

## 6. Reuse vs change

| Keep as is | Adapt | Replace / new |
|---|---|---|
| Supabase auth + demo PIN login flow, `requireRole`, proxy | Login UI → language first, then Beneficiary / Frontline worker, Doctor + Pharmacy under "Other" | i18n layer (ta/en) and Tamil font |
| `DemoBanner` (all screens) | `patients` → Member (add household, persona, dob, LMP/EDD, masked IDs, QR token) | `data/` config folder + schema validation + CI |
| DIGIPIN lib (TS + SQL), directions link, `VisitCard` | `AppShell` / `MobileNav` → 5 beneficiary tabs, 3 worker tabs; 18px base, 56px targets | Households, workers, areas, visits, vitals, flags, actions, conditions, scheme stages, audit log tables |
| `schedule.ts` dose maths, `DoseTimeline`, `MedicineCard`, `Settled` confirmation | `MedicineCard` → Tamil name + use from `drugs.json`, pictogram, refill date, "free at govt" tag, raw line beside it | Prescription decoder (shorthand + drug DB + confidence) |
| `ics.ts` reminders | `PhotoFlow` → OCR-only step + deterministic decoder (pending decision) | Scheme rule engine + Muthulakshmi Reddy tracker |
| Doctor + pharmacy apps (secondary; untouched except shared Member model) | Seed → Thiruvallur households alongside Tiruppur | Checkup schedules (elder / ANC / UIP) from config |
| Append-only + RLS + definer-function write pattern | | Worker app: offline outbox (port from Sortd), encrypted cache, QR scan, vitals form, flags |
| Vitest + PGlite harness | | Danger-sign screen, consent screen, audit log, feature flags + "Coming soon" entry points |
