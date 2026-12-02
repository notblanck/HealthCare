-- =============================================================================
-- Scripd core schema.
-- A prescription is issued once and never edited: the QR on the paper slip
-- points at it, so the slip, the patient's phone and the pharmacy always agree.
-- =============================================================================

create schema if not exists scripd_private;

-- ---------------------------------------------------------------- DIGIPIN
-- Port of India Post's reference implementation (INDIAPOST-gov/digipin,
-- src/digipin.js, Apache-2.0). Mirrored in src/lib/digipin.ts; both are tested
-- against India Post's published examples.
create or replace function scripd_private.digipin(p_lat double precision, p_lng double precision)
returns text language plpgsql immutable strict parallel safe set search_path = '' as $$
declare
  g        text[] := array['F','C','9','8','J','3','2','7','K','4','5','6','L','M','P','T'];
  min_lat  double precision := 2.5;
  max_lat  double precision := 38.5;
  min_lon  double precision := 63.5;
  max_lon  double precision := 99.5;
  lat_div  double precision;
  lon_div  double precision;
  r        integer;
  c        integer;
  v        text := '';
begin
  if p_lat < 2.5 or p_lat > 38.5 or p_lng < 63.5 or p_lng > 99.5 then
    return null;
  end if;
  for lvl in 1..10 loop
    lat_div := (max_lat - min_lat) / 4;
    lon_div := (max_lon - min_lon) / 4;
    r := 3 - floor((p_lat - min_lat) / lat_div)::integer;
    c := floor((p_lng - min_lon) / lon_div)::integer;
    r := greatest(0, least(r, 3));
    c := greatest(0, least(c, 3));
    v := v || g[r * 4 + c + 1];
    max_lat := min_lat + lat_div * (4 - r);
    min_lat := min_lat + lat_div * (3 - r);
    min_lon := min_lon + lon_div * c;
    max_lon := min_lon + lon_div;
  end loop;
  return v;
end;
$$;

-- "today" for the service is the date in India
create or replace function scripd_private.today()
returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'Asia/Kolkata')::date
$$;

-- ---------------------------------------------------------------- places and people
create table public.clinics (
  id        uuid primary key default gen_random_uuid(),
  name      text not null,
  address   text not null,
  phone     text,
  hours     text,
  lat       double precision not null,
  lng       double precision not null,
  digipin   text generated always as (scripd_private.digipin(lat, lng)) stored
);

create table public.doctors (
  id             uuid primary key default gen_random_uuid(),
  clinic_id      uuid not null references public.clinics(id) on delete cascade,
  name           text not null,
  qualification  text not null,
  specialty      text not null,
  reg_no         text not null
);

create table public.pharmacies (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null,
  address            text not null,
  phone              text,
  hours              text,
  lat                double precision not null,
  lng                double precision not null,
  digipin            text generated always as (scripd_private.digipin(lat, lng)) stored,
  delivery_radius_km numeric(4,1) not null default 5
);

create table public.patients (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  sex              text not null check (sex in ('F','M','O')),
  birth_year       integer not null check (birth_year between 1900 and 2100),
  phone            text not null,          -- demo numbers only
  blood_group      text check (blood_group in ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
  allergies        text[] not null default '{}',
  conditions       text[] not null default '{}',
  emergency_name   text,
  emergency_phone  text,
  caregiver_note   text,                   -- e.g. "Managed by mother, Selvi"
  home_address     text,
  home_lat         double precision,
  home_lng         double precision,
  home_digipin     text generated always as (scripd_private.digipin(home_lat, home_lng)) stored,
  created_at       timestamptz not null default now()
);
create index patients_phone on public.patients (phone);

-- ---------------------------------------------------------------- formulary
-- Prescribing is by generic name (NMC Professional Conduct Regulations, 2023).
create table public.medicines (
  id        uuid primary key default gen_random_uuid(),
  generic   text not null,
  strength  text not null,
  form      text not null check (form in ('tablet','capsule','syrup','drops','inhaler','ointment','injection','sachet','gel','mouthwash')),
  purpose   text not null,                 -- one plain-language line for the patient
  cautions  text,
  unique (generic, strength, form)
);

-- ---------------------------------------------------------------- prescriptions
create table public.prescriptions (
  id              uuid primary key default gen_random_uuid(),
  code            text not null unique check (code ~ '^[2-9A-HJ-NP-Z]{8}$'),
  patient_id      uuid not null references public.patients(id) on delete cascade,
  doctor_id       uuid references public.doctors(id),
  clinic_id       uuid references public.clinics(id),
  doctor_name     text not null,           -- snapshot (also used for scanned paper slips)
  doctor_meta     text,                    -- qualification · reg. no.
  clinic_name     text,
  issued_on       date not null,
  diagnosis       text,
  advice          text,
  tests           text[] not null default '{}',
  follow_up_on    date,
  follow_up_note  text,
  source          text not null check (source in ('e_rx','scanned')),
  verified        boolean not null,        -- e_rx: signed by the doctor's login; scanned: read by AI, not verified
  received_at     timestamptz,             -- first time the patient opened it
  created_by      uuid,
  created_at      timestamptz not null default now(),
  check (follow_up_on is null or follow_up_on >= issued_on)
);
create index prescriptions_patient on public.prescriptions (patient_id, issued_on desc);
create index prescriptions_clinic on public.prescriptions (clinic_id, created_at desc);

create table public.prescription_items (
  id            uuid primary key default gen_random_uuid(),
  rx_id         uuid not null references public.prescriptions(id) on delete cascade,
  position      smallint not null,
  medicine_id   uuid references public.medicines(id),
  name          text not null,             -- generic name as written
  strength      text,
  form          text not null default 'tablet',
  dose          text not null default '1 tablet',   -- per intake: "1 tablet", "5 ml", "2 puffs"
  morning       numeric(3,1) not null default 0 check (morning between 0 and 4),
  afternoon     numeric(3,1) not null default 0 check (afternoon between 0 and 4),
  night         numeric(3,1) not null default 0 check (night between 0 and 4),
  sos           boolean not null default false,     -- only when needed
  food          text not null default 'after' check (food in ('before','after','with','empty','any')),
  start_on      date not null,
  days          integer check (days between 1 and 365),   -- null = continue until the doctor says
  end_on        date generated always as (case when days is null then null else start_on + (days - 1) end) stored,
  instructions  text,
  purpose       text,
  unique (rx_id, position),
  check (sos or morning + afternoon + night > 0)
);
create index prescription_items_rx on public.prescription_items (rx_id);

-- ---------------------------------------------------------------- adherence
create table public.dose_logs (
  id         uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  item_id    uuid not null references public.prescription_items(id) on delete cascade,
  dose_on    date not null,
  slot       text not null check (slot in ('morning','afternoon','night','sos')),
  status     text not null check (status in ('taken','skipped')),
  logged_at  timestamptz not null default now(),
  unique (item_id, dose_on, slot)
);
create index dose_logs_patient on public.dose_logs (patient_id, dose_on);

-- ---------------------------------------------------------------- pharmacy
create table public.pharmacy_orders (
  id                 uuid primary key default gen_random_uuid(),
  code               text not null unique,
  rx_id              uuid not null references public.prescriptions(id) on delete cascade,
  patient_id         uuid not null references public.patients(id) on delete cascade,
  pharmacy_id        uuid not null references public.pharmacies(id),
  mode               text not null check (mode in ('delivery','pickup')),
  deliver_digipin    text,
  deliver_lat        double precision,
  deliver_lng        double precision,
  deliver_address    text,
  status             text not null default 'placed'
                     check (status in ('placed','packed','out_for_delivery','delivered','picked_up','cancelled')),
  placed_at          timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index pharmacy_orders_pharmacy on public.pharmacy_orders (pharmacy_id, placed_at desc);
create index pharmacy_orders_rx on public.pharmacy_orders (rx_id);
-- at most one open order per prescription
create unique index pharmacy_orders_one_open on public.pharmacy_orders (rx_id)
  where status in ('placed','packed','out_for_delivery');

create table public.dispensations (
  id            uuid primary key default gen_random_uuid(),
  rx_id         uuid not null references public.prescriptions(id) on delete cascade,
  item_id       uuid not null references public.prescription_items(id) on delete cascade,
  pharmacy_id   uuid not null references public.pharmacies(id),
  qty           numeric(6,1) not null check (qty > 0),
  dispensed_at  timestamptz not null default now(),
  dispensed_by  uuid
);
create index dispensations_rx on public.dispensations (rx_id);

-- ---------------------------------------------------------------- logins
create table public.profiles (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  role         text not null check (role in ('patient','doctor','pharmacy')),
  display_name text not null,
  patient_id   uuid references public.patients(id) on delete cascade,
  doctor_id    uuid references public.doctors(id) on delete cascade,
  pharmacy_id  uuid references public.pharmacies(id) on delete cascade,
  check (
    (role = 'patient'  and patient_id  is not null) or
    (role = 'doctor'   and doctor_id   is not null) or
    (role = 'pharmacy' and pharmacy_id is not null)
  )
);

create table public.demo_accounts (
  email  text primary key,
  role   text not null,
  label  text not null,
  hint   text,
  sort   integer not null default 100
);

-- ---------------------------------------------------------------- tamper-evidence
-- Issued prescriptions, their lines and dispensing records cannot be changed or
-- deleted by anyone, including the doctor. (received_at is the one exception:
-- it records when the patient first opened the prescription.)
create or replace function scripd_private.reject_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'prescriptions' and tg_op = 'UPDATE'
     and (to_jsonb(new) - 'received_at') = (to_jsonb(old) - 'received_at') then
    return new;
  end if;
  if current_setting('scripd.seeding', true) = 'on' then
    return coalesce(new, old);
  end if;
  raise exception '% rows are append-only', tg_table_name using errcode = '42501';
end;
$$;

create trigger prescriptions_immutable before update or delete on public.prescriptions
  for each row execute function scripd_private.reject_change();
create trigger prescription_items_immutable before update or delete on public.prescription_items
  for each row execute function scripd_private.reject_change();
create trigger dispensations_immutable before update or delete on public.dispensations
  for each row execute function scripd_private.reject_change();
