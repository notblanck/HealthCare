# Scripd — UPI for prescriptions (prototype)

Scripd is the healthcare sibling of Sortd (UPI for waste collection). UPI turned a payment into one scan-and-confirm. Scripd does the same for a doctor's prescription:

1. The doctor writes the prescription on Scripd. The paper slip carries a QR.
2. The patient scans it, with the Scripd app or any phone camera.
3. Everything that follows comes from that one record: every medicine with its purpose, dose, time of day, before or after food and last day; today's checklist; calendar reminders; the next visit with the clinic's DIGIPIN; an order to a nearby pharmacy delivered to the home DIGIPIN; and the pharmacy's dispensing record.

Paper prescriptions from any doctor work too: photograph the slip, AI reads it, the patient checks every line, and it is saved as "read by AI, not verified".

- Live demo: **https://scripd-lake.vercel.app** (demo PIN `123456`)
- **Now evolving into a family health wallet for Thiruvallur district** (60+ adults, pregnant women, children under 10, and a frontline-worker app). Spec: [docs/PRD-thiruvallur.md](docs/PRD-thiruvallur.md) · plan and progress: [docs/PLAN-M1-M5.md](docs/PLAN-M1-M5.md) · open data questions: [docs/OPEN-DATA-QUESTIONS.md](docs/OPEN-DATA-QUESTIONS.md). English only.
- Code: https://github.com/notblanck/HealthCare

> **Prototype — demo data only. Not medical advice.** Every patient, doctor, clinic, pharmacy and phone number is fictional. See `/about` for what is real and what is mocked.

## Who uses it

| Role | Device | What they do |
|---|---|---|
| **Patient** | Phone (PWA-style frame) | Scan the slip QR, type its code, or photograph a paper prescription. **Today**: next dose, a morning/afternoon/night checklist (taken / skipped), 7-day adherence and streak, next visit with the clinic DIGIPIN and directions. **Prescription**: each medicine explained in plain words, "1-0-1" with day X of Y and days left, advice, tests, `.ics` calendar reminders, order for delivery or pickup with live status. **Health card**: blood group, allergies, current medicines, emergency contact, and the home DIGIPIN (from GPS or typed). |
| **Doctor** | Desktop | Find the patient (allergies shown), add medicines from a generic-name formulary, one-tap 1-0-0 / 1-0-1 / 1-1-1 / SOS, food timing, duration chips, allergy clash warnings (incl. penicillin, NSAID and sulfa cross-reactions), tests, follow-up. Issue → printable slip with QR. Dashboard: follow-ups due and overdue with **each patient's dose adherence since the visit**, whether the patient opened it, whether it was dispensed. |
| **Pharmacy** | Counter PC or phone | Scan any Scripd slip to see what was prescribed and what is left to give. Dispense; the database refuses anything beyond the prescription, so a slip cannot be filled twice. Order queue (placed → packed → out for delivery → delivered, or ready → picked up) and a map of delivery DIGIPINs within its radius. |

## DIGIPIN

India Post's 10-character code for a ~4 m × 4 m square. Computed with the official algorithm in both TypeScript (`src/lib/digipin.ts`) and Postgres (`scripd_private.digipin`), tested against India Post's published examples and against each other.

- Every clinic and pharmacy has one (generated column). The slip prints the clinic's; the next-visit card shows it with a directions link.
- Patients set their home DIGIPIN from the phone's GPS (encoded on the phone) or by typing one they know.
- Delivery orders carry the home DIGIPIN; `place_order` refuses pharmacies whose delivery radius doesn't reach it. The pharmacy map plots each drop point.

## Demo logins

Open `/login`, pick a role and user, PIN **123456** ("Use demo PIN" fills it in).

| Role | Demo user | Good for |
|---|---|---|
| Patient | **Arun Prakash** | A prescription issued today and not yet opened: scan or type **`ARUN 4FVR`** for the "Prescription added" moment; then order delivery |
| Patient | Lakshmi Sundaram | Diabetes + BP: 4 daily medicines, day 13 of 30, adherence history, delivered order |
| Patient | Kavin Murugan (child) | Signed in as his mother: syrup course + SOS fever syrup |
| Patient | Fatima Begum | Ongoing thyroid tablet, follow-up 3 days overdue, refill order waiting |
| Patient | Ravi Chandran | No home DIGIPIN yet: set one on the Health card |
| Doctor | Dr. A. Meenakshi | Write a prescription (try Arun: penicillin allergy → add Amoxicillin to see the warning); follow-ups with adherence |
| Doctor | Dr. R. Karthik | Paediatric clinic: sees only his clinic's prescriptions |
| Pharmacy | Sri Kumaran Medicals | A delivery (Fatima) and a pickup (Ravi) waiting; delivery map |
| Pharmacy | Sakthi / Amman | Scan `LKSM 3DBT` to see a prescription without the patient's address (no order with them) |

Other seeded codes: `LKSM3DBT`, `KAVN7AMX`, `FTMA9THY`, `RVCH6BKP`.

## Run locally

Requires Node 22+ and a Supabase project.

```bash
npm install
cp .env.example .env.local     # Supabase URL + publishable (anon) key
npm run dev
```

### Database

Apply `supabase/migrations/*.sql` in filename order, then `supabase/seed.sql` (SQL editor, `psql`, or the Supabase MCP). The seed is a function, so the hosted demo resets with:

```sql
select scripd_private.seed_demo();
```

It regenerates everything relative to today (India time), including dose history. To reset both the Tiruppur demo and the Thiruvallur families:

```sql
select scripd_private.seed_all();
```

The Thiruvallur seed (`supabase/seed-thiruvallur.sql`) is generated from `data/thiruvallur/demo-users.json` with `npm run gen:seed`; a test fails if they drift apart.

### Reference data (`data/`) and the guardrail check

Schemes, facilities, schedules, vital-sign rules, danger signs, drugs, shorthand and condition maps live in `data/` as JSON. Every record carries `source`, `source_url`, `last_verified` and `status`. `npm run check:data` validates them (schemas in `src/data/schemas.ts`, generated JSON Schemas in `data/schema/`) and runs before every build and in CI. With `SCRIPD_BUILD=production` it fails while any record is `needs_verification`, so only the demo build can deploy until a medical officer and pharmacist sign off.

### Reading paper prescriptions (AI)

`src/lib/read-rx.ts` sends the compressed photo to a vision model and asks for a plain JSON schema (`src/lib/extract.ts`); `normaliseReading()` then applies the limits (0-4 per dose, 1-365 days, at most 15 medicines). Nothing is saved until the patient reviews it.

- With `GOOGLE_GENERATIVE_AI_API_KEY` set it calls **Gemini** directly, trying `gemini-3-flash-preview`, `gemini-3.5-flash`, then `gemini-3.1-flash-lite` (25 s each; free-tier capacity varies by model). Pin one with `SCRIPD_GEMINI_MODEL`.
- Without it, it uses **Vercel AI Gateway** (`anthropic/claude-sonnet-5.5`, override with `SCRIPD_VISION_MODEL`): OIDC on Vercel, or `AI_GATEWAY_API_KEY`. The gateway's free credit needs a card on the Vercel team.

Try it outside the app: `npx tsx --env-file=.env.local scripts/read-rx.mts photo.jpg`

### Environment variables

| Variable | Notes |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Safe in the browser: every table has RLS and all writes are role-checked SQL functions |
| `GOOGLE_GENERATIVE_AI_API_KEY` (or AI Gateway: `VERCEL_OIDC_TOKEN` / `AI_GATEWAY_API_KEY`) | Only for reading photos of paper prescriptions. Server-only; never prefix with `NEXT_PUBLIC_` |

**No service-role key is used anywhere.** The app always runs as the signed-in user.

## How it works

- **One immutable record.** `prescriptions` + `prescription_items` are append-only (triggers). The only field that ever changes is `received_at`, when the patient first opens it.
- **Write path.** Browsers never write tables. Every write is a `SECURITY DEFINER` function that checks role and ownership: `issue_prescription`, `save_scanned_prescription`, `receive_prescription`, `log_dose`, `set_home`, `place_order`, `dispense`, `set_order_status`.
- **Who sees what (RLS).** Patients: their own records. Doctors: their clinic's prescriptions, those patients, and their dose logs. Pharmacies: orders addressed to them; any prescription by its code (`get_rx`), as with a paper slip, but the patient's home DIGIPIN only when there is an order with them.
- **Dispensing limits.** `dose per day × days`, a rolling 30-day supply for ongoing medicines, 10 doses for SOS-only lines. Concurrent dispensing is serialised with a row lock.
- **Schedule.** `src/lib/schedule.ts` is pure: meal-anchored times (before breakfast 7:30, after dinner 8:30 PM…), day X of Y, days left, next dose, adherence, streaks, follow-up status. The same code drives the Today screen, the prescription page and the `.ics` export.

## Checks

```bash
npm run lint
npm run typecheck
npm test     # Vitest; runs the real migrations + seed in an in-process Postgres (PGlite)
npm run build
```

Tests cover RLS (patient isolation, anonymous, cross-clinic, pharmacy address hiding), the issue → receive → dispense flow and over-dispensing, validation, immutability, dose logging rules, ordering (home DIGIPIN, radius, one open order), AI-read prescriptions saved as unverified, DIGIPIN (India Post examples, TS ↔ SQL), schedule maths, the calendar file, allergy cross-reactions and code parsing.
