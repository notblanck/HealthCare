-- =============================================================================
-- Thiruvallur MVP, M1: households, workers, areas, family members, consent and
-- the audit log (PRD §6, guardrails 12-14).
--
-- The existing `patients` table becomes the Member table: doctor, pharmacy,
-- prescriptions, doses and orders already point at it.
-- =============================================================================

-- ---------------------------------------------------------------- places and people
create table public.areas (
  id              uuid primary key default gen_random_uuid(),
  key             text not null unique,          -- id in data/thiruvallur/demo-users.json
  sub_centre_key  text not null,                 -- facility id in data/thiruvallur/facilities.json
  phc_key         text not null,
  block           text not null
);

create table public.workers (
  id       uuid primary key default gen_random_uuid(),
  key      text not null unique,
  name     text not null,
  kind     text not null check (kind in ('vhn','asha','mtm_nurse','anganwadi')),
  area_id  uuid not null references public.areas(id) on delete cascade
);

create table public.households (
  id                  uuid primary key default gen_random_uuid(),
  key                 text unique,
  area_id             uuid not null references public.areas(id),
  village             text not null,
  assigned_worker_id  uuid references public.workers(id),
  -- facts some schemes depend on (PRD §4.1); null = not known yet
  cmchis_card         boolean,
  pmjay_eligible      boolean,
  bpl_income          boolean,
  farmer_registered   boolean,
  created_at          timestamptz not null default now()
);
create index households_area on public.households (area_id);

alter table public.patients
  add column household_id  uuid references public.households(id) on delete cascade,
  add column persona       text check (persona in ('elder','pregnant','child','other')),
  add column dob           date,
  add column lmp_date      date,
  add column edd           date,
  add column obstetric     text,                                        -- e.g. G2P1
  add column abha_last4    text check (abha_last4 ~ '^\d{4}$'),         -- IDs: last 4 digits only (guardrail 14)
  add column rch_last4     text check (rch_last4 ~ '^\d{4}$'),
  add column cmchis_last4  text check (cmchis_last4 ~ '^\d{4}$'),
  -- the only thing a member's QR carries (guardrail 13): random, opaque, no personal data
  add column qr_token      text not null unique default replace(gen_random_uuid()::text, '-', ''),
  add column consent_at    timestamptz;
create index patients_household on public.patients (household_id);

-- ---------------------------------------------------------------- logins
alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles drop constraint profiles_check;
alter table public.profiles
  add column household_id uuid references public.households(id) on delete cascade,
  add column worker_id    uuid references public.workers(id) on delete cascade,
  add constraint profiles_role_check check (role in ('patient','doctor','pharmacy','beneficiary','worker')),
  add constraint profiles_check check (
    (role = 'patient'     and patient_id   is not null) or
    (role = 'doctor'      and doctor_id    is not null) or
    (role = 'pharmacy'    and pharmacy_id  is not null) or
    (role = 'beneficiary' and household_id is not null) or
    (role = 'worker'      and worker_id    is not null)
  );

-- ---------------------------------------------------------------- consent (DPDP Act 2023) and audit
create table public.consents (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  member_id     uuid references public.patients(id) on delete cascade,
  user_id       uuid not null,
  scope         text not null check (scope in ('first_use','add_member')),
  version       text not null,
  agreed        boolean not null,
  at            timestamptz not null default now()
);

create table public.audit_log (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  actor       uuid,
  actor_role  text,
  action      text not null,
  member_id   uuid,
  detail      jsonb not null default '{}'
);
create index audit_log_member on public.audit_log (member_id, at desc);

create trigger consents_immutable before update or delete on public.consents
  for each row execute function scripd_private.reject_change();
create trigger audit_log_immutable before update or delete on public.audit_log
  for each row execute function scripd_private.reject_change();

-- ---------------------------------------------------------------- who is calling
create or replace function scripd_private.my_household_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select household_id from public.profiles where user_id = auth.uid()
$$;
create or replace function scripd_private.my_worker_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select worker_id from public.profiles where user_id = auth.uid()
$$;
create or replace function scripd_private.my_area_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select w.area_id from public.profiles p join public.workers w on w.id = p.worker_id where p.user_id = auth.uid()
$$;

create or replace function scripd_private.audit(p_action text, p_member uuid, p_detail jsonb default '{}')
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor, actor_role, action, member_id, detail)
  values (auth.uid(), scripd_private.my_role(), p_action, p_member, coalesce(p_detail, '{}'))
$$;

-- ---------------------------------------------------------------- RLS
alter table public.areas      enable row level security;
alter table public.workers    enable row level security;
alter table public.households enable row level security;
alter table public.consents   enable row level security;
alter table public.audit_log  enable row level security;   -- no policies: not readable through the API
revoke all on public.areas, public.workers, public.households, public.consents, public.audit_log from anon;
revoke all on public.audit_log from authenticated;
grant select on public.areas, public.workers, public.households, public.consents to authenticated;

create policy areas_read on public.areas for select to authenticated using (true);

-- a family sees its own health worker; a worker sees colleagues in the same area
create policy workers_read on public.workers for select to authenticated using (
  area_id = (select scripd_private.my_area_id())
  or exists (select 1 from public.households h where h.id = (select scripd_private.my_household_id()) and h.area_id = workers.area_id)
);

create policy households_read on public.households for select to authenticated using (
  id = (select scripd_private.my_household_id())
  or area_id = (select scripd_private.my_area_id())
);

create policy consents_read on public.consents for select to authenticated using (
  household_id = (select scripd_private.my_household_id())
);

-- members: add "my household" and "households in my area" to the existing rule
drop policy patients_read on public.patients;
create policy patients_read on public.patients for select to authenticated using (
  id = (select scripd_private.my_patient_id())
  or household_id = (select scripd_private.my_household_id())
  or exists (select 1 from public.households h where h.id = patients.household_id and h.area_id = (select scripd_private.my_area_id()))
  or exists (select 1 from public.prescriptions r where r.patient_id = patients.id and r.clinic_id = (select scripd_private.my_clinic_id()))
  or exists (select 1 from public.pharmacy_orders o where o.patient_id = patients.id and o.pharmacy_id = (select scripd_private.my_pharmacy_id()))
);

-- ---------------------------------------------------------------- writes
-- Consent at first use (all members of the household) or when a member is added.
create or replace function public.record_consent(p_scope text, p_version text, p_agreed boolean, p_member uuid default null)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  v_household uuid := scripd_private.my_household_id();
  v_at timestamptz := now();
begin
  if v_household is null then raise exception 'family accounts only' using errcode = '42501'; end if;
  if p_scope not in ('first_use','add_member') then raise exception 'invalid scope' using errcode = '22023'; end if;
  if p_scope = 'add_member' and not exists (select 1 from public.patients where id = p_member and household_id = v_household) then
    raise exception 'not a member of your family' using errcode = '42501';
  end if;
  if length(coalesce(p_version, '')) not between 1 and 40 then raise exception 'invalid version' using errcode = '22023'; end if;
  insert into public.consents (household_id, member_id, user_id, scope, version, agreed, at)
  values (v_household, p_member, auth.uid(), p_scope, p_version, p_agreed, v_at);
  if p_agreed then
    update public.patients set consent_at = v_at
     where household_id = v_household and (p_scope = 'first_use' or id = p_member);
  end if;
  perform scripd_private.audit('consent.' || case when p_agreed then 'given' else 'declined' end, p_member,
                               jsonb_build_object('scope', p_scope, 'version', p_version));
  return v_at;
end;
$$;

revoke execute on function public.record_consent(text, text, boolean, uuid) from public, anon;
grant execute on function public.record_consent(text, text, boolean, uuid) to authenticated;
revoke execute on function scripd_private.audit(text, uuid, jsonb) from public, anon, authenticated;
revoke execute on all functions in schema scripd_private from public, anon;
grant execute on function scripd_private.my_household_id(), scripd_private.my_worker_id(), scripd_private.my_area_id() to authenticated;
