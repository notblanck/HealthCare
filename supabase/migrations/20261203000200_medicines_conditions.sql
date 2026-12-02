-- =============================================================================
-- Thiruvallur MVP, M2: decoded prescriptions, conditions and actions
-- (PRD §3.2 Medicines, §3.5, §6; guardrails 1-3, 19-22).
-- =============================================================================

-- ---------------------------------------------------------------- prescriptions keep what was written
alter table public.prescriptions drop constraint prescriptions_source_check;
alter table public.prescriptions
  add constraint prescriptions_source_check check (source in ('e_rx','scanned','photo','typed')),
  add column raw_text          text,                 -- the prescription as written / transcribed (guardrail 3)
  add column diagnosis_written text,                 -- the Dx line exactly as written
  add column decoder_version   text,
  -- any line is a TB / HIV / mental-health medicine: never on the family view (guardrails 20, 22)
  add column sensitive         boolean not null default false;

alter table public.prescription_items drop constraint prescription_items_check;
alter table public.prescription_items
  add column raw_line      text,
  add column drug_key      text,                    -- id in data/thiruvallur/drugs.json
  add column confidence    numeric(3,2) check (confidence between 0 and 1),
  -- could not be decoded: shown as written with "Ask your pharmacist or VHN"; never scheduled
  add column needs_review  boolean not null default false,
  add column sensitive     boolean not null default false,
  add constraint prescription_items_check check (needs_review or sos or morning + afternoon + night > 0);

-- ---------------------------------------------------------------- conditions (three sources only)
create table public.conditions (
  id            uuid primary key default gen_random_uuid(),
  member_id     uuid not null references public.patients(id) on delete cascade,
  code          text not null,                     -- key in data/condition-map.json
  source        text not null check (source in ('written','from_medicine')),
  -- written by the doctor = confirmed; suggested from medicines until a worker or doctor confirms
  status        text not null check (status in ('suggested','confirmed','rejected')),
  evidence      text not null,                     -- "Metformin" or the Dx line as written
  evidence_rx   uuid references public.prescriptions(id) on delete set null,
  sensitive     boolean not null default false,
  confirmed_by  uuid,
  decided_at    timestamptz,
  created_at    timestamptz not null default now(),
  unique (member_id, code, source),
  check (source <> 'written' or (status = 'confirmed' and confirmed_by is null))
);
create index conditions_member on public.conditions (member_id);

-- ---------------------------------------------------------------- actions
create table public.actions (
  id          uuid primary key default gen_random_uuid(),
  member_id   uuid not null references public.patients(id) on delete cascade,
  code        text not null,                       -- e.g. rx_review
  text        text not null,
  owner       text not null check (owner in ('self','caregiver','worker')),
  due_on      date not null,
  status      text not null default 'open' check (status in ('open','done','dismissed')),
  source_rx   uuid references public.prescriptions(id) on delete cascade,
  sensitive   boolean not null default false,
  created_by  uuid,
  created_at  timestamptz not null default now(),
  closed_at   timestamptz
);
create index actions_member on public.actions (member_id, status);

-- ---------------------------------------------------------------- who may act for whom
-- A family login acts for every member of its household; the old single-patient
-- login for itself.
create or replace function scripd_private.can_act_for(p_member uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  -- coalesce: never NULL, so "if not can_act_for(...)" always refuses a stranger
  select coalesce(p_member = scripd_private.my_patient_id(), false)
      or exists (select 1 from public.patients p where p.id = p_member and p.household_id is not null
                 and p.household_id = scripd_private.my_household_id())
$$;
create or replace function scripd_private.in_my_area(p_member uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.patients p join public.households h on h.id = p.household_id
                 where p.id = p_member and h.area_id = scripd_private.my_area_id())
$$;
grant execute on function scripd_private.can_act_for(uuid), scripd_private.in_my_area(uuid) to authenticated;

-- ---------------------------------------------------------------- RLS
drop policy prescriptions_read on public.prescriptions;
create policy prescriptions_read on public.prescriptions for select to authenticated using (
  patient_id = (select scripd_private.my_patient_id())
  or (scripd_private.can_act_for(patient_id) and not sensitive)
  or scripd_private.in_my_area(patient_id)
  or clinic_id = (select scripd_private.my_clinic_id())
  or exists (select 1 from public.pharmacy_orders o where o.rx_id = prescriptions.id and o.pharmacy_id = (select scripd_private.my_pharmacy_id()))
);

drop policy prescription_items_read on public.prescription_items;
create policy prescription_items_read on public.prescription_items for select to authenticated using (
  exists (select 1 from public.prescriptions r where r.id = prescription_items.rx_id)
  and (not sensitive or (select scripd_private.my_role()) is distinct from 'beneficiary')
);

drop policy dose_logs_read on public.dose_logs;
create policy dose_logs_read on public.dose_logs for select to authenticated using (
  patient_id = (select scripd_private.my_patient_id())
  or ((select scripd_private.my_role()) in ('beneficiary','worker','doctor')
      and exists (select 1 from public.prescription_items i where i.id = dose_logs.item_id))
);

alter table public.conditions enable row level security;
alter table public.actions    enable row level security;
revoke all on public.conditions, public.actions from anon;
grant select on public.conditions, public.actions to authenticated;

create policy conditions_read on public.conditions for select to authenticated using (
  (scripd_private.can_act_for(member_id) and not sensitive)
  or scripd_private.in_my_area(member_id)
);
create policy actions_read on public.actions for select to authenticated using (
  (scripd_private.can_act_for(member_id) and not sensitive)
  or scripd_private.in_my_area(member_id)
);

-- ---------------------------------------------------------------- write: save a decoded prescription
-- The app decodes on the server with the reviewed dictionaries and sends the
-- result here. This function checks who is saving and the shape of every line.
create or replace function public.save_member_prescription(p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid := (p->>'member_id')::uuid;
  v_today date := scripd_private.today();
  v_rx uuid;
  v_code text;
  it jsonb;
  c jsonb;
  pos integer := 0;
  v_review boolean;
  v_m numeric; v_a numeric; v_n numeric;
  v_days integer;
  v_sensitive boolean := false;
begin
  if scripd_private.my_role() is distinct from 'beneficiary' or scripd_private.can_act_for(v_member) is not true then
    raise exception 'not a member of your family' using errcode = '42501';
  end if;
  if p->>'source' not in ('photo','typed') then raise exception 'invalid source' using errcode = '22023'; end if;
  if length(coalesce(p->>'raw_text', '')) not between 1 and 4000 then raise exception 'prescription text is required' using errcode = '22023'; end if;
  if jsonb_typeof(p->'items') <> 'array' or jsonb_array_length(p->'items') not between 1 and 20 then
    raise exception 'between 1 and 20 medicine lines' using errcode = '22023';
  end if;
  select coalesce(bool_or(coalesce((x->>'sensitive')::boolean, false)), false) into v_sensitive from jsonb_array_elements(p->'items') x;
  v_sensitive := v_sensitive or exists (select 1 from jsonb_array_elements(coalesce(p->'conditions', '[]')) x where (x->>'sensitive')::boolean);

  loop
    v_code := scripd_private.new_code();
    exit when not exists (select 1 from public.prescriptions where code = v_code);
  end loop;
  insert into public.prescriptions (code, patient_id, doctor_name, issued_on, diagnosis, source, verified, received_at,
                                    raw_text, diagnosis_written, decoder_version, sensitive, created_by)
  values (v_code, v_member, left(coalesce(nullif(trim(p->>'doctor_name'), ''), 'Not written'), 80), v_today,
          left(nullif(trim(p->>'diagnosis_written'), ''), 200), p->>'source', false, now(),
          p->>'raw_text', left(nullif(trim(p->>'diagnosis_written'), ''), 300), left(p->>'decoder_version', 10), v_sensitive, auth.uid())
  returning id into v_rx;

  for it in select * from jsonb_array_elements(p->'items') loop
    pos := pos + 1;
    v_review := coalesce((it->>'needs_review')::boolean, true);
    v_m := coalesce((it->>'morning')::numeric, 0);
    v_a := coalesce((it->>'afternoon')::numeric, 0);
    v_n := coalesce((it->>'night')::numeric, 0);
    v_days := nullif(it->>'days', '')::integer;
    if least(v_m, v_a, v_n) < 0 or greatest(v_m, v_a, v_n) > 4 then raise exception 'line %: dose out of range', pos using errcode = '22023'; end if;
    if v_days is not null and v_days not between 1 and 365 then raise exception 'line %: duration out of range', pos using errcode = '22023'; end if;
    if not v_review and (nullif(it->>'drug_key', '') is null or coalesce((it->>'confidence')::numeric, 0) < 0.85) then
      raise exception 'line %: only confidently matched lines can be scheduled', pos using errcode = '22023';
    end if;
    insert into public.prescription_items (rx_id, position, name, strength, form, dose, morning, afternoon, night, sos, food,
                                           start_on, days, instructions, purpose, raw_line, drug_key, confidence, needs_review, sensitive)
    values (v_rx, pos,
            left(coalesce(nullif(trim(it->>'name'), ''), it->>'raw_line', 'Unreadable line'), 80),
            left(nullif(it->>'strength', ''), 40),
            coalesce(nullif(it->>'form', ''), 'tablet'),
            left(coalesce(nullif(it->>'dose', ''), 'As written'), 40),
            case when v_review then 0 else v_m end, case when v_review then 0 else v_a end, case when v_review then 0 else v_n end,
            not v_review and coalesce((it->>'sos')::boolean, false),
            coalesce(nullif(it->>'food', ''), 'any'),
            v_today, case when v_review then null else v_days end, null,
            left(nullif(it->>'purpose', ''), 200),
            left(it->>'raw_line', 200), case when v_review then null else it->>'drug_key' end,
            least(greatest(coalesce((it->>'confidence')::numeric, 0), 0), 1), v_review,
            coalesce((it->>'sensitive')::boolean, false));
  end loop;

  for c in select * from jsonb_array_elements(coalesce(p->'conditions', '[]')) loop
    if c->>'source' not in ('written','from_medicine') then raise exception 'invalid condition source' using errcode = '22023'; end if;
    insert into public.conditions (member_id, code, source, status, evidence, evidence_rx, sensitive)
    values (v_member, left(c->>'code', 40), c->>'source',
            case when c->>'source' = 'written' then 'confirmed' else 'suggested' end,
            left(coalesce(c->>'evidence', ''), 300), v_rx, coalesce((c->>'sensitive')::boolean, false))
    on conflict (member_id, code, source) do nothing;
  end loop;

  perform scripd_private.audit('rx.saved', v_member, jsonb_build_object('rx', v_rx, 'lines', pos, 'source', p->>'source'));
  return v_rx;
end;
$$;

-- "Something looks wrong?" on a decoded prescription → a task for the family's health worker (guardrail 3).
create or replace function public.flag_prescription(p_rx uuid, p_note text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare r public.prescriptions; v uuid;
begin
  select * into r from public.prescriptions where id = p_rx;
  if r.id is null or scripd_private.can_act_for(r.patient_id) is not true then raise exception 'not your prescription' using errcode = '42501'; end if;
  insert into public.actions (member_id, code, text, owner, due_on, source_rx, sensitive, created_by)
  values (r.patient_id, 'rx_review', left(coalesce(nullif(trim(p_note), ''), 'The family says something on this prescription looks wrong.'), 300),
          'worker', scripd_private.today() + 7, r.id, r.sensitive, auth.uid())
  returning id into v;
  perform scripd_private.audit('rx.flagged', r.patient_id, jsonb_build_object('rx', r.id));
  return v;
end;
$$;

-- Dose logging now works for anyone the caller can act for (a family logs for each member).
create or replace function public.log_dose(p_item uuid, p_on date, p_slot text, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  it public.prescription_items;
  v_patient uuid;
  v_today date := scripd_private.today();
begin
  select i.* into it from public.prescription_items i where i.id = p_item;
  select r.patient_id into v_patient from public.prescription_items i join public.prescriptions r on r.id = i.rx_id where i.id = p_item;
  if it.id is null or scripd_private.can_act_for(v_patient) is not true or it.needs_review then
    raise exception 'not your medicine' using errcode = '42501';
  end if;
  if p_on > v_today or p_on < v_today - 14 or p_on < it.start_on or (it.end_on is not null and p_on > it.end_on) then
    raise exception 'that day is outside this medicine''s course' using errcode = '22023';
  end if;
  if not (
    (p_slot = 'morning' and it.morning > 0) or (p_slot = 'afternoon' and it.afternoon > 0) or
    (p_slot = 'night' and it.night > 0) or (p_slot = 'sos' and it.sos)
  ) then
    raise exception 'this medicine is not taken at that time' using errcode = '22023';
  end if;
  if p_status is null then
    delete from public.dose_logs where item_id = p_item and dose_on = p_on and slot = p_slot;
  elsif p_status in ('taken','skipped') then
    insert into public.dose_logs (patient_id, item_id, dose_on, slot, status)
    values (v_patient, p_item, p_on, p_slot, p_status)
    on conflict (item_id, dose_on, slot) do update set status = excluded.status, logged_at = now();
  else
    raise exception 'invalid status' using errcode = '22023';
  end if;
end;
$$;

revoke execute on function public.save_member_prescription(jsonb), public.flag_prescription(uuid, text) from public, anon;
grant execute on function public.save_member_prescription(jsonb), public.flag_prescription(uuid, text) to authenticated;
