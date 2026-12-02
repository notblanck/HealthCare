# Scripd Thiruvallur — PRD

Version: 2 Dec 2026. Commit this file as `docs/PRD-thiruvallur.md` in the Scripd repo.

## 1. Problem, goal and context

Rural families in Thiruvallur miss doses, refills, antenatal visits, vaccines and scheme money. Usually they don't understand the prescription, don't know what they qualify for, or nobody reminds them. The MVP fixes this with an app that works like a payments app: scan, see, act.

**MVP goal (pilot of 1–2 rural PHC areas, 3–6 months):** one combined register and reminders for 60+ adults, pregnant women and children under 10. The aim is to raise follow-up rates and medicine continuity.

**Pilot metrics (from the report):** follow-up rate, medicine continuity, BP and sugar control, anaemia control, missed appointments, patient satisfaction. Also track % of women with 4+ ANC visits and % of 60+ diabetics with a BP or sugar reading in the last 6 months.

### Thiruvallur facts the product is built on

| Indicator | Thiruvallur value | Source note |
| --- | --- | --- |
| District population | \~2.33 million (mid-2020) | Report annex |
| Residents aged 60+ | \~3.0–3.3 lakh (M 163k, F 165k, 2025 projection) | IIPS projection |
| Estimated 60+ diabetics | 60,000–75,000 (20–25% assumed) | Derived, not surveyed |
| ANC registrations 2024–25 | \~23,000 | *verify* with DHO |
| Pregnancies per year | 20,000–22,000 | Derived from births |
| Registered births 2020 | 18,790 | Vital statistics |
| Anaemic children 6–59 months | 58.4% | NFHS-5 (2019–21) |
| Stunted / wasted / underweight under-5 | 18.1% / 17.0% / 20.6% | NFHS-5 |
| Mothers taking IFA 180+ days | 53.5% | NFHS-5 |
| Health sub-centres / PHCs / Anganwadis | \~300 / \~50 / 1,760 | Report annex |

NFHS-5 figures are historical. Never show them in the app as 2026 prevalence.

### Known care gaps the app must close

- **60+ with diabetes or BP:** missed follow-ups and medicine lapses when Makkalai Thedi Maruthuvam (MTM) teams are irregular; patients with no BP or sugar test in 6+ months.
- **Pregnant women:** late registration, anaemia, missed 2nd and 3rd ANC visits, incomplete referrals, nutrition kits not reaching everyone.
- **Children:** anaemia, undernutrition, missed vaccines and growth checks.
- **All groups:** low awareness of government schemes, long travel to specialists, Tamil-only literacy, shared family phones.

## 2. Personas

| Persona | Demo name (fictional) | Needs from the app | Main pain |
| --- | --- | --- | --- |
| Elder 60+ (male) | Murugan, 67, Uthukottai — diabetes + BP | Understand each tablet, daily dose reminders, refill date, PHC NCD clinic day | Can't read the doctor's shorthand; poor eyesight |
| Elder 60+ (female) | Valli, 63 — knee arthritis, cataract | Voice read-out, eye check reminder, CMCHIS/pension status | Low literacy, depends on family |
| Pregnant woman | Kavitha, 26, 24 weeks | ANC visit dates, PMSMA days (9th & 24th), IFA reminders, Muthulakshmi Reddy instalment tracker | Missed visits, anaemia, doesn't know about benefits |
| Child under 10 (via parent) | Nila, 16 months | Vaccine due dates (U-WIN schedule), Anganwadi growth checks, deworming, Vitamin A | Parents lose track of the schedule |
| Caregiver | Son in Chennai | Alerts for missed doses and checkups | Distance |
| Frontline worker | Selvi, Village Health Nurse (VHN), Uthukottai sub-centre | Today's visit list, scan QR, record BP, sugar, Hb and weight in one screen, offline | Paper registers, several separate portals |

Doctor and pharmacy roles from current Scripd stay available but are secondary in this MVP.

## 3. Information architecture and features

One sign-in leads to two apps: Beneficiary (5 bottom tabs) and Frontline Worker (3 bottom tabs). Both run on shared services. The full map is on the [IA canvas](https://claude.ai/artifact/FJHT5Ki95DmfEWoKTESDuy).

### 3.1 Sign in (replaces current Scripd login)

- Language first: தமிழ் (default), English, తెలుగు. Telugu is added because the district borders Andhra Pradesh (Tiruttani, Gummidipoondi). Telugu is a P1 nice-to-have.
- Role: "Beneficiary / family" or "Frontline worker (VHN, ASHA, MTM nurse, Anganwadi)". Keep Doctor and Pharmacy behind "Other".
- Demo: keep the current demo-user list and PIN 123456, with new Thiruvallur demo users. Production (not in MVP): mobile OTP or ABHA number for beneficiaries; worker accounts created by the PHC.

### 3.2 Beneficiary app

| Tab | Must have (P0) | Nice to have (P1) |
| --- | --- | --- |
| 1 Home · முகப்பு | Greeting + speaker button that reads the screen in Tamil; today's doses grouped as morning / noon / night with tick-to-take; 4 big round actions (Scan prescription, My medicines, Schemes, Checkups); family row to switch member; next checkup card; refill-due alert; "Show my health QR" | Streak, caregiver nudges |
| 2 Medicines · மருந்து | Scan or upload a prescription; decode shorthand (1-0-1, OD, BD, TDS, HS, A/F, B/F, x30d); map each line to the drug DB (brand → generic → Tamil name → plain-Tamil use); dose pictogram + before/after food; days left + refill date; "free at PHC" flag; reminders set from the prescription | Jan Aushadhi price; generic-swap info (no advice) |
| 3 Schemes · திட்டம் | List schemes auto-matched by age, sex, pregnancy week and child age, labelled "You may be eligible"; each shows what you get, where to go, documents, official link; benefit tracker for Muthulakshmi Reddy (5 stages, ₹18,000) shown like a payment history; "Ask my VHN" button | Document checklist upload |
| 4 Checkups · பரிசோதனை | One family timeline, filter chips per member; schedules for elder, pregnancy and child (section 4); overdue in red with a reason; records added by the worker appear here | SMS + voice-call reminders (stub in MVP) |
| 5 Family · குடும்பம் | Add and switch members (one phone, many people); per-member QR (on screen + printable card PDF); IDs: ABHA, RCH/PICME, CMCHIS (masked); my VHN with call button; text size and voice settings | Caregiver mode |

### 3.3 Frontline worker app

| Tab | Must have (P0) | Nice to have (P1) |
| --- | --- | --- |
| 1 Today · இன்று | Visit list for the worker's sub-centre area; counts for due, done and overdue; priority flags: high-risk pregnancy, Hb < 11 g/dL in pregnancy, no BP/sugar in 6+ months, refill within 7 days, vaccine overdue; filter 60+ / pregnant / children; offline banner with pending-sync count | Route grouped by street |
| 2 Scan & update | Scan QR from phone or printed card (manual ID entry as fallback); one-tap status: visited, not at home, referred to PHC; readings: BP, random sugar, Hb, weight, MUAC for children; items handed over (IFA, calcium, nutrition kit, MTM medicines); next visit auto-proposed from the schedule and editable; saves offline | Tamil voice note |
| 3 My area · பகுதி | Combined register for all three groups; coverage cards: % with 4+ ANC, % 60+ with a reading in 6 months, vaccines overdue; pending scheme follow-ups; add new beneficiary | Export register as CSV for the PHC |

### 3.4 UX rules (all screens)

- Tamil is the primary language. Every user-facing string comes from i18n files (`ta`, `en`, later `te`). No hard-coded English in components.
- Base text 18px, touch targets 56px or more, contrast 4.5:1 or better. Icons always carry a text label. Never rely on colour alone.
- Each persona has a colour and a word label: elder green, pregnancy plum, child blue.
- Payments-app pattern: Home shows a few big actions; every flow ends in a clear confirmation screen ("Reminder set for 8:00 PM ✓").
- Must work on a 5-inch Android phone over a 2G/3G link. Worker app is offline-first.

### 3.5 Conditions, vitals and actions (new — not in current Scripd)

Scripd will now recognise the conditions behind a prescription, record vitals, and turn both into clear next actions. Each step is rule-based and reviewed by a clinician. Conditions come from three sources, each with a different trust level:

| Level | Where it comes from | Label shown | Who sees it | Confirmation |
| --- | --- | --- | --- | --- |
| 1. Written | Diagnosis the doctor wrote on the prescription ("Dx: T2DM, HTN", "G2P1 24 wks", "Anaemia"), read by OCR + abbreviation dictionary | "Doctor's note: Diabetes, BP" | Beneficiary + worker | None needed; raw text shown beside it |
| 2. Suggested from medicines | Drug class → condition map in `data/condition-map.json` (e.g. Metformin → diabetes; Amlodipine, Telmisartan → high BP; Atorvastatin → cholesterol; Levothyroxine → thyroid; Salbutamol inhaler → asthma/COPD) | Beneficiary: "Your medicines are for: blood sugar, BP". Worker: "Probable: T2DM, HTN — confirm" | Worker sees the probable label; beneficiary sees only "medicines for" | Worker or doctor taps Confirm / Not correct. Only confirmed conditions drive schedules and schemes |
| 3. Flagged from vitals | Readings the worker or user enters, checked against thresholds in `data/thiruvallur/vital-rules.json` | "BP is high today — see PHC within 7 days" (never "You have hypertension") | Both | A flag is a screening result, not a diagnosis; it creates an action, not a condition |

The app never suggests a condition from symptoms alone and never adds a condition the medicines and readings don't support.

**Vitals recorded:** BP, random blood sugar (glucometer), Hb, weight, MUAC (children 6–59 months), temperature. Optional: fasting sugar, HbA1c from lab report (typed in). Each reading is stored with date, who took it and the device used.

**Starter rules for clinician sign-off (all `needs_verification` until a medical officer approves):**

| Reading | Group | Flag | Action created |
| --- | --- | --- | --- |
| BP ≥ 140/90 | Adult 60+ | High | Recheck in 7 days; if still high, PHC NCD clinic visit; first time → "Probable hypertension — screen at PHC" |
| BP ≥ 180/110 | Adult | Very high | Same-day PHC referral; worker alerted |
| BP ≥ 140/90 | Pregnant | High in pregnancy | Same-day PHC referral; danger-sign check |
| BP ≥ 160/110, or high BP + headache / blurred vision | Pregnant | Emergency | Danger screen: call 108 / 102 |
| Random sugar ≥ 140 mg/dL (not known diabetic) | Adult | Screen positive | Refer for confirmation test at PHC (NP-NCD pathway) |
| Random sugar > 300 or < 70 mg/dL | Known diabetic | Urgent | Same-day PHC; < 70 shows the low-sugar first-aid card approved by the MO |
| Hb 10–10.9 / 7–9.9 / < 7 g/dL | Pregnant | Mild / moderate / severe anaemia | IFA adherence check + recheck 4 weeks / PHC visit (IV iron under Anaemia-Free TN) / urgent referral |
| MUAC < 11.5 cm | Child 6–59 m | Severe acute malnutrition | Referral to PHC / Nutrition Rehabilitation Centre (*verify Thiruvallur NRC*) |
| MUAC 11.5–12.5 cm | Child 6–59 m | Moderate | Anganwadi supplementary nutrition + monthly growth check |
| No BP/sugar reading in 6+ months | Known diabetic/BP | Overdue | Worker home visit this week |

**Actions** are the output of every condition or flag. Each one is a ScheduleEvent or Task with an owner (self, caregiver, worker), a due date and a plain-Tamil line, e.g. "ஞாயிறுக்குள் PHC-யில் BP பார்க்கவும் / Get BP checked at the PHC by Sunday". A Home "What to do now" card shows the top 3 actions. Worker Today list is ordered by flag severity.

**Sensitive conditions** (TB, HIV/ART, mental health, high-risk pregnancy details) inferred from medicines are never shown on the family view or to a caregiver. They appear only in that member's PIN-protected view and to the assigned worker.

## 4. Thiruvallur seed data (all in `data/thiruvallur/*.json`, never hard-coded)

Every record carries `source`, `source_url`, `last_verified` and `status: verified | needs_verification`. The app shows a small "Last checked: \<date>" line on scheme and facility cards.

### 4.1 Schemes and matching rules

| Scheme | Who (match rule) | What the app shows | Official link |
| --- | --- | --- | --- |
| CMCHIS | Eligible low-income family (family card flag) | Cashless treatment at empanelled hospitals, up to ₹5 lakh per family per year | cmchistn.com |
| CMEHIS | Age ≥ 70, TN resident, no income ceiling | Govt-paid insurance for major procedures | cmchistn.com |
| PM-JAY + Ayushman Vay Vandana | PM-JAY eligible; age ≥ 70 any income | ₹5 lakh family cover; 70+ extension | beneficiary.nha.gov.in |
| Old-age pension (IGNOAPS / TN OAP) | Age ≥ 60 + income criteria | Monthly pension; apply via taluk | oap.tn.gov.in |
| Uzhavar Pathukappu Thittam | Registered farmer / agri labourer | Social security, old-age pension | TN govt |
| NPHCE, NP-NCD, MTM | Age ≥ 60 (NCD screening from 30; MTM medicine delivery from 45) | Free geriatric OPD, BP/sugar screening, home medicine delivery | nhm.tn.gov.in |
| Dr. Muthulakshmi Reddy Maternity Benefit (co-branded PMMVY 2.0) | Registered pregnancy with PICME RCH ID | ₹18,000 total: kit ₹2,000 (3rd month), ₹6,000 (4th month), kit ₹2,000 (6th month), ₹6,000 (4 months after delivery), ₹2,000 (9 months after delivery). **Never add PMMVY on top.** | picme.tn.gov.in |
| JSY | Institutional delivery | ₹700 rural / ₹600 urban | nhm.tn.gov.in |
| JSSK | Pregnant woman; sick infant < 1 year | Free delivery (normal + caesarean), medicines, tests, blood, diet, transport and drop-back | nhm.tn.gov.in |
| PMSMA | Pregnancy in 2nd/3rd trimester | Free specialist ANC on the 9th and 24th of every month | nhm.tn.gov.in |
| Anaemia Mukt Bharat / Anaemia-Free TN | Child 6–59 m, 5–9 y, pregnant, lactating | IFA, deworming, Hb test | nhm.tn.gov.in |
| POSHAN 2.0 | Child < 6, pregnant, lactating | Supplementary nutrition and growth checks at Anganwadi | wcd.gov.in |
| RBSK | Child 0–18 | Screening for 30 conditions; Thiruvallur District Early Intervention Centre at Govt Medical College Hospital | nhm.tn.gov.in/rbsk |
| NTEP | TB patients, all ages | Free tests and medicines, nutrition support | — |

Copy for all matches: "You may be eligible. Your VHN or PHC will confirm." Insurance benefits are never shown as adding up.

### 4.2 Facilities (seed list)

| Facility | Area | Level |
| --- | --- | --- |
| Government Medical College Hospital, Tiruvallur | Perumbakkam | Advanced, \~700 beds, District Early Intervention Centre |
| Government Taluk Hospital, Tiruvallur | J.N. Road | 24-hour emergency, 200 beds |
| Government Hospitals | Poonamallee, Avadi, Ponneri, Gummidipoondi, Uthukottai, Pallipattu, Tiruttani | Taluk hospitals |
| Government Hospitals | Pulicat, R.K. Pet | Non-taluk hospitals |

Open question: names, GPS points and NCD-clinic days of the \~50 PHCs and \~300 sub-centres. Request from the DHO or the TN Directorate of Medical and Rural Health Services institution list. Until then, use clearly labelled demo PHCs. Reuse the existing DIGIPIN + directions link from Scripd. Private hospitals in the report appear only when the user's insurance card covers them (empanelment must be checked).

### 4.3 Checkup and reminder schedules (clinical config, sign-off needed)

Schedules live in `data/thiruvallur/schedules.json` as rules. A PHC medical officer must approve them before the pilot.

- **Elder 60+ with diabetes/BP:** BP + sugar monthly at the PHC NCD clinic or MTM visit; HbA1c every 3 months; eye and foot check yearly; refill reminder 7 days before medicines run out.
- **Pregnancy:** register before 12 weeks; ANC 1 (≤ 12 wk), ANC 2 (14–26 wk), ANC 3 (28–34 wk), ANC 4 (36 wk–term); next PMSMA day (9th/24th); Hb at every visit; sugar test (OGTT) at first visit and 24–28 wk; Td doses; IFA daily from 2nd trimester for 180 days; calcium; postnatal checks + newborn vaccines.
- **Child 0–10:** national immunisation (UIP) schedule as on U-WIN: birth, 6/10/14 weeks, 9–12 months, 16–24 months, 5–6 years. *Verify JE for Thiruvallur.* Vitamin A every 6 months from 9 months to 5 years; deworming every 6 months from 1 year; monthly growth check at Anganwadi until 5 years.

### 4.4 Drug database

File `data/thiruvallur/drugs.json`, seeded with the \~60 generics most often given at Thiruvallur PHCs and taluk hospitals. Start with the NCD, antenatal and child lists; confirm against the TNMSC essential drug list.

| Field | Example |
| --- | --- |
| `generic` | Metformin |
| `strengths` / `form` | 500 mg, 850 mg / tablet |
| `brand_aliases` | Common brand names doctors write (used only to match) |
| `name_ta` | மெட்ஃபார்மின் |
| `use_ta` / `use_en` | சர்க்கரை நோய்க்கு / For blood sugar |
| `free_at_govt` | true (TNMSC list, *verify*) |
| `jan_aushadhi_mrp` | Number or null (*verify*) |
| `pregnancy_note` | Only "Tell your doctor you are pregnant" style notes, never dose advice |
| `reviewed_by` / `reviewed_on` | Pharmacist name + date; unreviewed rows show "Not yet checked by a pharmacist" |

Shorthand dictionary (`data/rx-shorthand.json`): OD, BD, TDS, QID, HS, SOS, STAT, 1-0-1 patterns, A/F, B/F, AC, PC, x N days/weeks, tab, cap, syp, inj. Each maps to Tamil words and a pictogram.

## 5. Guardrails (non-negotiable)

The AI assistant must treat these as hard rules. Breaking any one is a failed milestone.

### Clinical safety

1. The app only shows what the doctor wrote, in simpler Tamil. It never makes a new diagnosis from symptoms, changes a dose, suggests a substitute medicine or says a medicine is "not needed".
2. Unmatched or low-confidence lines (OCR or match confidence < 0.85, or two possible drugs) show the raw text with "Could not read clearly. Ask your pharmacist or VHN." They never get a guessed drug.
3. Every decoded prescription shows the original scan or text next to the translation, plus a "Something looks wrong?" button that flags it to the worker.
4. Danger signs open a fixed screen with call buttons for 108 (ambulance) and 102 (mother & child transport) and the nearest 24-hour facility. Pregnancy: bleeding, severe headache, blurred vision, fits, reduced baby movement, high fever. Elder: chest pain, one-sided weakness, slurred speech. Child: fast breathing, convulsions, not feeding, lethargy. The app gives no other advice there.
5. Schedules, danger-sign lists and drug-DB rows are config files reviewed by a named medical officer or pharmacist. Code never invents clinical content. Missing content shows "Not yet available", never generated text.
6. Use no LLM output at runtime for medical content in the MVP. Tamil strings are written once, reviewed by a native Tamil speaker and a health worker, and stored in i18n files.

### Data accuracy (Thiruvallur-specific)

7. Every number, scheme amount, date and facility in the UI comes from `data/thiruvallur/*` with a source. No national averages, other-state data or generic "India" copy where a Thiruvallur or Tamil Nadu value exists.
8. Scheme matches always say "You may be eligible". Never "You are eligible", never a promise of money, never benefits added together (e.g. Muthulakshmi Reddy + PMMVY is one benefit).
9. Historical survey figures (NFHS-5, 2019–21) appear only in the worker "My area" context, labelled with their year. They are never shown to beneficiaries as current facts.
10. Records marked `needs_verification` show a visible "Being checked" tag in demo builds and are blocked from production builds by a CI check.

### Privacy and consent

11. Demo builds use only fictional people (names in section 2). No real patient data in the repo, seed files, screenshots or logs.
12. Follow India's Digital Personal Data Protection Act 2023: clear consent screen in Tamil at first use and when adding a family member; consent recorded with a timestamp; delete-my-data option.
13. The QR holds only an opaque beneficiary token. It holds no name, phone, Aadhaar or diagnosis. A worker can only open records for beneficiaries in their assigned area; every scan and edit is written to an audit log.
14. Never store or show Aadhaar numbers. ABHA, RCH and CMCHIS IDs are masked to the last 4 digits.
15. Health data is encrypted at rest. Offline worker data is encrypted on the device and wiped after sync + 30 days.

### Product honesty

16. Keep the existing "Demo data — not medical advice" banner on every screen in demo mode.
17. Prices are labelled "approximate, checked on \<date>". Treatment-cost ranges from the report are not shown to beneficiaries in the MVP.
18. The app never claims to be a government app or uses government logos. It links to official portals (PICME, U-WIN, CMCHIS, eSanjeevani, NALAM AI) instead of copying them.

### Conditions and vitals

19. Only three condition sources are allowed: written by the doctor, suggested from medicines (needs worker or doctor confirmation), and flagged from vitals (a screening result, never called a diagnosis). Nothing is inferred from symptoms, photos or free text.
20. Unconfirmed suggestions never change a schedule, a scheme match or a caregiver alert. Every suggestion shows why ("because Metformin is prescribed") and can be rejected.
21. Vital thresholds and actions live only in `vital-rules.json`, approved by a named medical officer with a date. Emergency-level flags always open the danger screen (108 / 102).
22. Sensitive conditions (TB, HIV, mental health) are hidden from the family view, caregiver mode and notifications.

## 6. Data model

| Entity | Key fields |
| --- | --- |
| Household | id, village, block, sub\_centre\_id, phc\_id, assigned\_worker\_id, family\_card\_flags |
| Member | id, household\_id, name, sex, dob, persona (elder / pregnant / child / other), lmp\_date or edd (pregnancy), abha\_masked, rch\_id\_masked, cmchis\_masked, qr\_token, consent\_at |
| Prescription | id, member\_id, image\_ref, raw\_text, doctor, facility, date, items\[\] |
| PrescriptionItem | raw\_line, drug\_id or null, strength, dose\_pattern (e.g. 1-0-1), food\_timing, duration\_days, confidence, needs\_review |
| DoseLog | item\_id, slot (morning / noon / night), date, taken\_at, source (self / caregiver / worker) |
| ScheduleEvent | member\_id, rule\_id, type (ANC, vaccine, NCD check, growth, deworming...), due\_date, window, status (due / done / overdue / missed), done\_by\_visit\_id |
| SchemeMatch | member\_id, scheme\_id, rule\_version, stage tracker (e.g. MRMBS stage 1–5 with status and date), last\_checked |
| Visit | id, member\_id, worker\_id, status (visited / not home / referred), bp\_sys, bp\_dia, sugar\_random, hb, weight, muac, items\_given\[\], next\_visit\_date, created\_offline, synced\_at |
| AuditLog | actor, action, member\_id, at |

Added for section 3.5: **Condition** (member\_id, code, label\_ta, source: written / from\_medicine / confirmed, evidence: item\_id or raw text, status: suggested / confirmed / rejected, confirmed\_by, sensitive flag); **VitalReading** (member\_id, type, value, unit, taken\_by, device, at); **Flag** (reading\_id, rule\_id, rule\_version, severity); **Action** (member\_id, source flag or condition, text\_key, owner, due\_date, status). `Prescription` gains `diagnosis_written`.

## 7. Acceptance criteria (demo)

- [ ] A Thiruvallur demo login exists for Murugan (elder), Kavitha (24 weeks), Nila (16 months, via parent) and Selvi (VHN). PIN 123456.
- [ ] Scanning the sample prescription "Tab Metformin 500 1-0-1 A/F x30d, Tab Amlodipine 5 1-0-0 x30d, Tab Atorvastatin 10 0-0-1 x30d" shows 3 matched medicines in Tamil with pictograms, refill date and "free at govt" tags, and creates reminders.
- [ ] An unreadable line shows the "Ask your pharmacist" state, not a guess.
- [ ] Kavitha sees Muthulakshmi Reddy with 5 stages (₹8,000 received, ₹10,000 pending, demo), plus JSSK, JSY, PMSMA and Anaemia Mukt. PMMVY does not appear as a separate amount.
- [ ] Nila's checkups show the next vaccines from the UIP schedule with dates computed from her date of birth.
- [ ] Selvi scans Kavitha's QR offline, records Hb 9.2 and BP 118/76, marks the IFA + nutrition kit given, and saves. After going online it syncs, and Kavitha's checkup timeline updates.
- [ ] Hb < 11 in pregnancy and no BP reading in 6+ months appear as priority flags on Selvi's Today list.
- [ ] Every screen works in Tamil with no English leftovers; the speaker button reads the main content aloud (device TTS).
- [ ] Lighthouse accessibility ≥ 90 on beneficiary screens; usable at 360px width.
- [ ] CI fails if any data record lacks `source` or if a production build contains `needs_verification` records.

* [ ] Murugan's prescription with "Dx: T2DM, HTN" shows "Doctor's note: Diabetes, BP". The same prescription without a Dx line shows "Medicines for: blood sugar, BP" to him, and "Probable T2DM, HTN — confirm" to Selvi.
* [ ] Selvi records Kavitha's BP 150/96: a same-day PHC referral action appears for both, and the danger-sign check opens.
* [ ] Hb 9.2 in pregnancy creates a "moderate anaemia" flag and a PHC visit action; it is not labelled as a diagnosis.
* [ ] A TB medicine on a test member is not visible in the family view or caregiver alerts.

## 8. Milestones

1. **M0 — Audit (0.5 day):** read the current Scripd code; write `docs/CURRENT-STATE.md`; propose the file plan. Stop for approval.
2. **M1 — Foundations (2 days):** i18n (ta/en), design tokens, roles (beneficiary / worker), Thiruvallur demo users, data folder + schema validation, guardrail CI check.
3. **M2 — Medicines (3 days):** prescription decode against the drug DB + shorthand dictionary, written-diagnosis extraction, condition suggestions from medicines, reminders, Home tab with "What to do now".
4. **M3 — Schemes + Checkups (3 days):** rule engine, scheme cards, Muthulakshmi Reddy tracker, family timeline, schedules.
5. **M4 — Worker app (3 days):** Today list ordered by flag severity, QR scan + update form with vitals, vital rules → flags → actions, condition confirm/reject, offline queue + sync, My area register.
6. **M5 — Polish + review pack (1 day):** Tamil review sheet (every string, CSV), clinical review sheet (schedules, danger signs, drug rows), demo script.

After M5: Phase 2 modules M6–M13 (section 9), one at a time, each only after its approvals are in place. M1 already adds their "Coming soon" entry points to the UI.

## 9. Phase 2 modules (M6–M13), inside the same app UI

Everything that was out of scope becomes a module of the same Scripd app, not a separate product. In the MVP (M1) each module already has its **entry point in the UI**, shown as a "Coming soon · விரைவில்" card or button behind a feature flag (`features.<module>` in config). Each milestone below switches its flag on. Order follows impact for Thiruvallur families and how fast approvals can come.

| Milestone | Module | Where it lives in the app UI | What it does | Needed before build | Extra guardrails |
| --- | --- | --- | --- | --- | --- |
| M6 | Doctor e-prescription | Doctor role (existing Scripd login) → "New prescription"; patient Medicines tab → "Scan doctor's QR" | PHC doctor picks medicines from the same drug DB, adds diagnosis and next visit; the patient scans a QR and gets a structured prescription with no OCR guessing | 2–3 PHC doctors willing to pilot; drug DB reviewed | Doctor login per PHC; prescription signed with doctor ID and time; can't be edited after sharing |
| M7 | ABHA + health records (ABDM) | Family tab → "Link ABHA"; Checkups → "Get my records" | Create or link ABHA; pull and share records through ABDM consent | ABDM sandbox registration, then production approval for Scripd as a health app | Consent screen per request, in Tamil; consent log; revoke button |
| M8 | Government programme sync: PICME, U-WIN, MTM | Worker → My area → "Sync"; beneficiary Checkups shows "From PICME / U-WIN" tags | Read visit, vaccine and NCD data from the state systems so workers don't enter twice; until approved, deep links + CSV export for the PHC | Data-sharing approval from TN NHM / DHO Thiruvallur (no public APIs) | Read-only first; state records win if they conflict; show sync date |
| M9 | CMCHIS / PM-JAY card + hospitals | Schemes tab → scheme card → "My card" and "Hospitals near me" | Show card status; list empanelled hospitals in Thiruvallur by distance and covered treatments | Empanelled-hospital list for the district; card-status access through the scheme portal or partner | Never promise coverage; "Hospital will confirm" on every card |
| M10 | Teleconsult (eSanjeevani) | Home → "Talk to a doctor"; Worker → "Assisted consult" at the sub-centre | Book a consult on eSanjeevani; the worker can run it for elders without phones; the e-prescription comes back into Medicines | eSanjeevani deep-link / partnership; sub-centre tablet | Opens the official service; Scripd doesn't host video or prescribe |
| M11 | Health payments (the "GPay for health" layer) | Medicines → "Get these medicines"; Schemes tracker | Find the nearest Jan Aushadhi / govt pharmacy with price; pay pharmacy or lab through the user's own UPI app (UPI intent link); scheme money shown as received / pending, read-only | Pharmacy partners; UPI merchant IDs from partners | Scripd never holds money or keeps a balance (no wallet licence needed); no loans or ads |
| M12 | Tamil voice assistant | Speaker/mic button on every screen | Answers "when is my next tablet?", "what scheme money is pending?" from the user's own data, by voice, in Tamil | Approved FAQ content; speech-to-text quality test with elders | Answers only from app data + approved content; never medical advice or diagnosis; hands off to VHN |
| M13 | More districts | Admin console for the DHO; district pack picker | Each district is a data pack: `data/<district>/` with schemes, facilities, schedules, rules | Next district chosen; local data collected | Same source and verification rules per district |

Still out of scope: holding money or wallet balances, AI diagnosis, and selling user data.

## Open questions before the pilot

- [ ] PHC and sub-centre list for the pilot blocks, with NCD-clinic and vaccination session days (DHO).
- [ ] TNMSC free-drug list and Jan Aushadhi prices for the seeded generics (pharmacist).
- [ ] Medical officer sign-off on schedules and danger signs.
- [ ] Is JE vaccine part of the Thiruvallur schedule?
- [ ] Telugu in MVP or later?

## Sources

- Research report (uploaded PDF, 2 Dec 2026): senior-citizen health, maternal and child health, Thiruvallur annex, digital apps in TN.
- [Current Scripd demo](https://scripd-lake.vercel.app/login)
- [IA canvas](https://claude.ai/artifact/FJHT5Ki95DmfEWoKTESDuy)
