-- =============================================================================
-- Row Level Security and the write path.
-- Default deny: every table has RLS on and only SELECT policies exist.
-- Every write goes through a SECURITY DEFINER function below that checks the
-- caller's role and ownership.
-- =============================================================================

-- ---------------------------------------------------------------- who is calling
create or replace function scripd_private.my_role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where user_id = auth.uid()
$$;
create or replace function scripd_private.my_patient_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select patient_id from public.profiles where user_id = auth.uid()
$$;
create or replace function scripd_private.my_doctor_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select doctor_id from public.profiles where user_id = auth.uid()
$$;
create or replace function scripd_private.my_clinic_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select d.clinic_id from public.profiles p join public.doctors d on d.id = p.doctor_id where p.user_id = auth.uid()
$$;
create or replace function scripd_private.my_pharmacy_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select pharmacy_id from public.profiles where user_id = auth.uid()
$$;

create or replace function scripd_private.km(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision language sql immutable strict set search_path = '' as $$
  select 6371.0088 * 2 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
  ))
$$;

-- 8 characters from a 32-letter alphabet without 0/O/1/I; 40 bits from gen_random_uuid()
create or replace function scripd_private.new_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  b bytea := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  s text := '';
begin
  for i in 0..7 loop
    -- skip bytes 6 and 8, which carry the UUID version and variant bits
    s := s || substr(alphabet, get_byte(b, case when i < 6 then i else i + 4 end) % 32 + 1, 1);
  end loop;
  return s;
end;
$$;

-- total doses a prescription line covers (for dispensing limits)
create or replace function scripd_private.line_total(i public.prescription_items) returns numeric
language sql stable set search_path = '' as $$
  select case
    when i.morning + i.afternoon + i.night = 0 then 10   -- only when needed: up to 10 doses
    when i.days is not null then (i.morning + i.afternoon + i.night) * i.days
    -- continuing medicine: whatever has been due so far plus a 30-day supply
    else (i.morning + i.afternoon + i.night) * (greatest(scripd_private.today() - i.start_on, 0) + 30)
  end
$$;

-- ---------------------------------------------------------------- grants
grant usage on schema scripd_private to authenticated;
revoke all on all tables in schema public from anon;
grant select on public.demo_accounts to anon;
grant select on all tables in schema public to authenticated;

-- ---------------------------------------------------------------- RLS
alter table public.clinics            enable row level security;
alter table public.doctors            enable row level security;
alter table public.pharmacies         enable row level security;
alter table public.patients           enable row level security;
alter table public.medicines          enable row level security;
alter table public.prescriptions      enable row level security;
alter table public.prescription_items enable row level security;
alter table public.dose_logs          enable row level security;
alter table public.pharmacy_orders    enable row level security;
alter table public.dispensations      enable row level security;
alter table public.profiles           enable row level security;
alter table public.demo_accounts      enable row level security;

create policy demo_accounts_read on public.demo_accounts for select to anon, authenticated using (true);
create policy profiles_self on public.profiles for select to authenticated using (user_id = (select auth.uid()));

-- directory data: any signed-in user
create policy clinics_read    on public.clinics    for select to authenticated using (true);
create policy doctors_read    on public.doctors    for select to authenticated using (true);
create policy pharmacies_read on public.pharmacies for select to authenticated using (true);
create policy medicines_read  on public.medicines  for select to authenticated using (true);

-- patients: themselves; doctors at a clinic that has prescribed for them; a pharmacy they ordered from
create policy patients_read on public.patients for select to authenticated using (
  id = (select scripd_private.my_patient_id())
  or exists (select 1 from public.prescriptions r where r.patient_id = patients.id and r.clinic_id = (select scripd_private.my_clinic_id()))
  or exists (select 1 from public.pharmacy_orders o where o.patient_id = patients.id and o.pharmacy_id = (select scripd_private.my_pharmacy_id()))
);

create policy prescriptions_read on public.prescriptions for select to authenticated using (
  patient_id = (select scripd_private.my_patient_id())
  or clinic_id = (select scripd_private.my_clinic_id())
  or exists (select 1 from public.pharmacy_orders o where o.rx_id = prescriptions.id and o.pharmacy_id = (select scripd_private.my_pharmacy_id()))
);

create policy prescription_items_read on public.prescription_items for select to authenticated using (
  exists (select 1 from public.prescriptions r where r.id = prescription_items.rx_id)
);

-- adherence: the patient, and doctors at the prescribing clinic (useful at the follow-up visit)
create policy dose_logs_read on public.dose_logs for select to authenticated using (
  patient_id = (select scripd_private.my_patient_id())
  or exists (
    select 1 from public.prescription_items i join public.prescriptions r on r.id = i.rx_id
    where i.id = dose_logs.item_id and r.clinic_id = (select scripd_private.my_clinic_id())
  )
);

create policy orders_read on public.pharmacy_orders for select to authenticated using (
  patient_id = (select scripd_private.my_patient_id())
  or pharmacy_id = (select scripd_private.my_pharmacy_id())
);

create policy dispensations_read on public.dispensations for select to authenticated using (
  exists (select 1 from public.prescriptions r where r.id = dispensations.rx_id)
  or pharmacy_id = (select scripd_private.my_pharmacy_id())
);

-- ---------------------------------------------------------------- shared validation
-- Validates and inserts prescription lines. Raises on the first bad line.
create or replace function scripd_private.insert_items(p_rx uuid, p_items jsonb, p_start date)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  it    jsonb;
  pos   integer := 0;
  med   public.medicines;
  v_m   numeric; v_a numeric; v_n numeric;
  v_sos boolean;
  v_days integer;
  v_food text;
  v_name text;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'at least one medicine is required' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) > 15 then
    raise exception 'at most 15 medicines per prescription' using errcode = '22023';
  end if;
  for it in select * from jsonb_array_elements(p_items) loop
    pos := pos + 1;
    med := null;
    if nullif(it->>'medicine_id', '') is not null then
      select * into med from public.medicines where id = (it->>'medicine_id')::uuid;
    end if;
    v_name := coalesce(med.generic, nullif(trim(it->>'name'), ''));
    if v_name is null or length(v_name) > 80 then
      raise exception 'line %: medicine name is required (max 80 characters)', pos using errcode = '22023';
    end if;
    v_m := coalesce((it->>'morning')::numeric, 0);
    v_a := coalesce((it->>'afternoon')::numeric, 0);
    v_n := coalesce((it->>'night')::numeric, 0);
    v_sos := coalesce((it->>'sos')::boolean, false);
    v_days := nullif(it->>'days', '')::integer;
    v_food := coalesce(nullif(it->>'food', ''), 'after');
    if least(v_m, v_a, v_n) < 0 or greatest(v_m, v_a, v_n) > 4 then
      raise exception 'line %: dose per time must be between 0 and 4', pos using errcode = '22023';
    end if;
    if not v_sos and v_m + v_a + v_n = 0 then
      raise exception 'line %: choose at least one time of day, or mark it "only when needed"', pos using errcode = '22023';
    end if;
    if v_days is not null and (v_days < 1 or v_days > 365) then
      raise exception 'line %: duration must be 1-365 days', pos using errcode = '22023';
    end if;
    if v_food not in ('before','after','with','empty','any') then
      raise exception 'line %: invalid food timing', pos using errcode = '22023';
    end if;
    insert into public.prescription_items
      (rx_id, position, medicine_id, name, strength, form, dose, morning, afternoon, night, sos, food, start_on, days, instructions, purpose)
    values (
      p_rx, pos, med.id, v_name,
      coalesce(med.strength, nullif(trim(it->>'strength'), '')),
      coalesce(med.form, nullif(it->>'form', ''), 'tablet'),
      left(coalesce(nullif(trim(it->>'dose'), ''), '1 tablet'), 40),
      v_m, v_a, v_n, v_sos, v_food, p_start, v_days,
      left(nullif(trim(it->>'instructions'), ''), 200),
      coalesce(nullif(trim(it->>'purpose'), ''), med.purpose,
        (select m2.purpose from public.medicines m2 where lower(m2.generic) = lower(v_name) order by m2.strength limit 1))
    );
  end loop;
  return pos;
end;
$$;

-- ---------------------------------------------------------------- doctor
create or replace function public.find_patients(p_q text)
returns table (id uuid, name text, sex text, age integer, phone_last4 text, home_digipin text, allergies text[], conditions text[], caregiver_note text)
language plpgsql stable security definer set search_path = '' as $$
declare q text := trim(coalesce(p_q, ''));
begin
  if scripd_private.my_role() is distinct from 'doctor' then
    raise exception 'doctors only' using errcode = '42501';
  end if;
  if length(q) < 2 then return; end if;
  return query
    select p.id, p.name, p.sex, extract(year from scripd_private.today())::integer - p.birth_year,
           right(p.phone, 4), p.home_digipin, p.allergies, p.conditions, p.caregiver_note
    from public.patients p
    where p.name ilike '%' || q || '%'
       or (q ~ '^\d{4,}$' and regexp_replace(p.phone, '\D', '', 'g') like '%' || q)
    order by p.name
    limit 8;
end;
$$;

create or replace function public.issue_prescription(p jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  doc   public.doctors;
  cl    public.clinics;
  v_id  uuid;
  v_code text;
  v_fu  date := nullif(p->>'follow_up_on', '')::date;
  v_today date := scripd_private.today();
begin
  select d.* into doc from public.doctors d where d.id = scripd_private.my_doctor_id();
  if doc.id is null then
    raise exception 'doctors only' using errcode = '42501';
  end if;
  select * into cl from public.clinics where id = doc.clinic_id;
  if not exists (select 1 from public.patients where id = (p->>'patient_id')::uuid) then
    raise exception 'unknown patient' using errcode = '22023';
  end if;
  if v_fu is not null and (v_fu < v_today or v_fu > v_today + 365) then
    raise exception 'follow-up must be within the next year' using errcode = '22023';
  end if;
  loop
    v_code := scripd_private.new_code();
    exit when not exists (select 1 from public.prescriptions where code = v_code);
  end loop;
  insert into public.prescriptions
    (code, patient_id, doctor_id, clinic_id, doctor_name, doctor_meta, clinic_name, issued_on,
     diagnosis, advice, tests, follow_up_on, follow_up_note, source, verified, created_by)
  values (
    v_code, (p->>'patient_id')::uuid, doc.id, cl.id, doc.name, doc.qualification || ' · Reg. ' || doc.reg_no, cl.name, v_today,
    left(nullif(trim(p->>'diagnosis'), ''), 200),
    left(nullif(trim(p->>'advice'), ''), 600),
    coalesce((select array_agg(left(trim(t), 80)) from jsonb_array_elements_text(coalesce(p->'tests', '[]')) t where trim(t) <> ''), '{}'),
    v_fu, left(nullif(trim(p->>'follow_up_note'), ''), 200),
    'e_rx', true, auth.uid()
  ) returning id into v_id;
  perform scripd_private.insert_items(v_id, p->'items', v_today);
  return v_code;
end;
$$;

-- ---------------------------------------------------------------- patient
create or replace function public.save_scanned_prescription(p jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_patient uuid := scripd_private.my_patient_id();
  v_id    uuid;
  v_code  text;
  v_today date := scripd_private.today();
  v_issued date := coalesce(nullif(p->>'issued_on', '')::date, v_today);
  v_start  date := coalesce(nullif(p->>'start_on', '')::date, v_today);
  v_fu     date := nullif(p->>'follow_up_on', '')::date;
begin
  if v_patient is null then
    raise exception 'patients only' using errcode = '42501';
  end if;
  if v_issued > v_today or v_issued < v_today - 365 then v_issued := v_today; end if;
  if v_start < v_issued or v_start > v_today + 7 then v_start := greatest(v_issued, v_today); end if;
  if v_fu is not null and v_fu < v_issued then v_fu := null; end if;
  loop
    v_code := scripd_private.new_code();
    exit when not exists (select 1 from public.prescriptions where code = v_code);
  end loop;
  insert into public.prescriptions
    (code, patient_id, doctor_name, doctor_meta, clinic_name, issued_on, diagnosis, advice, tests,
     follow_up_on, follow_up_note, source, verified, received_at, created_by)
  values (
    v_code, v_patient,
    left(coalesce(nullif(trim(p->>'doctor_name'), ''), 'Doctor (from photo)'), 80),
    left(nullif(trim(p->>'doctor_meta'), ''), 120),
    left(nullif(trim(p->>'clinic_name'), ''), 120),
    v_issued,
    left(nullif(trim(p->>'diagnosis'), ''), 200),
    left(nullif(trim(p->>'advice'), ''), 600),
    coalesce((select array_agg(left(trim(t), 80)) from jsonb_array_elements_text(coalesce(p->'tests', '[]')) t where trim(t) <> ''), '{}'),
    v_fu, left(nullif(trim(p->>'follow_up_note'), ''), 200),
    'scanned', false, now(), auth.uid()
  ) returning id into v_id;
  perform scripd_private.insert_items(v_id, p->'items', v_start);
  return v_code;
end;
$$;

-- The patient opening a prescription for the first time (by scanning the slip or typing its code).
-- Returns true the first time, false after.
create or replace function public.receive_prescription(p_code text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare r public.prescriptions;
begin
  select * into r from public.prescriptions where code = upper(p_code);
  if r.id is null or r.patient_id is distinct from scripd_private.my_patient_id() then
    raise exception 'not your prescription' using errcode = '42501';
  end if;
  if r.received_at is not null then return false; end if;
  update public.prescriptions set received_at = now() where id = r.id;
  return true;
end;
$$;

-- Mark a dose taken / skipped, or clear it (p_status null).
create or replace function public.log_dose(p_item uuid, p_on date, p_slot text, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_patient uuid := scripd_private.my_patient_id();
  it public.prescription_items;
  v_today date := scripd_private.today();
begin
  select i.* into it from public.prescription_items i join public.prescriptions r on r.id = i.rx_id
  where i.id = p_item and r.patient_id = v_patient;
  if it.id is null then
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

create or replace function public.set_home(p_lat double precision, p_lng double precision, p_address text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_patient uuid := scripd_private.my_patient_id(); v_pin text;
begin
  if v_patient is null then raise exception 'patients only' using errcode = '42501'; end if;
  if scripd_private.digipin(p_lat, p_lng) is null then
    raise exception 'location is outside India' using errcode = '22023';
  end if;
  update public.patients
     set home_lat = p_lat, home_lng = p_lng, home_address = coalesce(left(nullif(trim(p_address), ''), 200), home_address)
   where id = v_patient
  returning home_digipin into v_pin;
  return v_pin;
end;
$$;

create or replace function public.place_order(p_code text, p_pharmacy uuid, p_mode text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_patient uuid := scripd_private.my_patient_id();
  r  public.prescriptions;
  pt public.patients;
  ph public.pharmacies;
  v_code text;
begin
  select * into r from public.prescriptions where code = upper(p_code);
  if r.id is null or r.patient_id is distinct from v_patient then
    raise exception 'not your prescription' using errcode = '42501';
  end if;
  select * into ph from public.pharmacies where id = p_pharmacy;
  if ph.id is null then raise exception 'unknown pharmacy' using errcode = '22023'; end if;
  if p_mode not in ('delivery','pickup') then raise exception 'invalid mode' using errcode = '22023'; end if;
  select * into pt from public.patients where id = v_patient;
  if p_mode = 'delivery' then
    if pt.home_lat is null then
      raise exception 'set your home DIGIPIN first' using errcode = 'P0001', hint = 'no_home';
    end if;
    if scripd_private.km(pt.home_lat, pt.home_lng, ph.lat, ph.lng) > ph.delivery_radius_km then
      raise exception '% does not deliver to your DIGIPIN', ph.name using errcode = 'P0001', hint = 'out_of_range';
    end if;
  end if;
  if exists (select 1 from public.pharmacy_orders where rx_id = r.id and status in ('placed','packed','out_for_delivery')) then
    raise exception 'this prescription already has an open order' using errcode = 'P0001', hint = 'open_order';
  end if;
  v_code := 'OR' || left(scripd_private.new_code(), 6);
  insert into public.pharmacy_orders (code, rx_id, patient_id, pharmacy_id, mode, deliver_digipin, deliver_lat, deliver_lng, deliver_address)
  values (
    v_code, r.id, v_patient, ph.id, p_mode,
    case when p_mode = 'delivery' then pt.home_digipin end,
    case when p_mode = 'delivery' then pt.home_lat end,
    case when p_mode = 'delivery' then pt.home_lng end,
    case when p_mode = 'delivery' then pt.home_address end
  );
  return v_code;
end;
$$;

-- ---------------------------------------------------------------- pharmacy
-- Dispense against a prescription. Holding the code (the paper slip or the
-- patient's screen) is what lets a pharmacy see and dispense it, as with paper.
create or replace function public.dispense(p_code text, p_items jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_ph uuid := scripd_private.my_pharmacy_id();
  r  public.prescriptions;
  it jsonb;
  line public.prescription_items;
  v_qty numeric;
  v_done numeric;
  n integer := 0;
begin
  if v_ph is null then raise exception 'pharmacies only' using errcode = '42501'; end if;
  select * into r from public.prescriptions where code = upper(p_code);
  if r.id is null then raise exception 'prescription not found' using errcode = '22023'; end if;
  -- serialise concurrent dispensing of the same prescription
  perform 1 from public.prescriptions where id = r.id for update;
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]')) loop
    v_qty := (it->>'qty')::numeric;
    continue when v_qty is null or v_qty <= 0;
    select * into line from public.prescription_items where id = (it->>'item_id')::uuid and rx_id = r.id;
    if line.id is null then raise exception 'line not on this prescription' using errcode = '22023'; end if;
    select coalesce(sum(qty), 0) into v_done from public.dispensations where item_id = line.id;
    if v_done + v_qty > scripd_private.line_total(line) then
      raise exception '%: only % left to dispense', line.name, trim_scale(scripd_private.line_total(line) - v_done)
        using errcode = 'P0001', hint = 'over_dispense';
    end if;
    insert into public.dispensations (rx_id, item_id, pharmacy_id, qty, dispensed_by) values (r.id, line.id, v_ph, v_qty, auth.uid());
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'nothing to dispense' using errcode = '22023'; end if;
  update public.pharmacy_orders set status = 'packed', updated_at = now()
   where rx_id = r.id and pharmacy_id = v_ph and status = 'placed';
  return n;
end;
$$;

create or replace function public.set_order_status(p_order uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.pharmacy_orders;
begin
  select * into o from public.pharmacy_orders where id = p_order and pharmacy_id = scripd_private.my_pharmacy_id() for update;
  if o.id is null then raise exception 'not your order' using errcode = '42501'; end if;
  if not (
    (o.status = 'placed' and p_status in ('packed','cancelled')) or
    (o.status = 'packed' and p_status = 'cancelled') or
    (o.status = 'packed' and o.mode = 'delivery' and p_status = 'out_for_delivery') or
    (o.status = 'packed' and o.mode = 'pickup' and p_status = 'picked_up') or
    (o.status = 'out_for_delivery' and p_status = 'delivered')
  ) then
    raise exception 'cannot move an order from % to %', o.status, p_status using errcode = 'P0001';
  end if;
  update public.pharmacy_orders set status = p_status, updated_at = now() where id = o.id;
end;
$$;

-- ---------------------------------------------------------------- read: one prescription, by role
create or replace function public.get_rx(p_code text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  r    public.prescriptions;
  v_role text := scripd_private.my_role();
  v_ph uuid := scripd_private.my_pharmacy_id();
  v_viewer text;
  v_has_order boolean;
begin
  select * into r from public.prescriptions where code = upper(regexp_replace(coalesce(p_code, ''), '[\s-]', '', 'g'));
  if r.id is null then return null; end if;

  if r.patient_id = scripd_private.my_patient_id() then v_viewer := 'patient';
  elsif r.clinic_id is not null and r.clinic_id = scripd_private.my_clinic_id() then v_viewer := 'doctor';
  elsif v_role = 'pharmacy' then v_viewer := 'pharmacy';
  else return jsonb_build_object('denied', true);
  end if;

  v_has_order := v_viewer = 'pharmacy' and exists (select 1 from public.pharmacy_orders where rx_id = r.id and pharmacy_id = v_ph);

  return jsonb_build_object(
    'viewer', v_viewer,
    'rx', to_jsonb(r) - 'created_by',
    'patient', (
      select jsonb_build_object(
        'name', p.name, 'sex', p.sex, 'age', extract(year from scripd_private.today())::integer - p.birth_year,
        'allergies', p.allergies, 'conditions', p.conditions, 'caregiver_note', p.caregiver_note,
        'home_digipin', case when v_viewer <> 'pharmacy' or v_has_order then p.home_digipin end,
        'phone_last4', right(p.phone, 4)
      ) from public.patients p where p.id = r.patient_id),
    'clinic', (
      select jsonb_build_object('name', c.name, 'address', c.address, 'phone', c.phone, 'hours', c.hours,
                                'digipin', c.digipin, 'lat', c.lat, 'lng', c.lng)
      from public.clinics c where c.id = r.clinic_id),
    'items', coalesce((
      select jsonb_agg(to_jsonb(i) || jsonb_build_object(
               'total', scripd_private.line_total(i),
               'dispensed', (select coalesce(sum(d.qty), 0) from public.dispensations d where d.item_id = i.id)
             ) order by i.position)
      from public.prescription_items i where i.rx_id = r.id), '[]'),
    'orders', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', o.id, 'code', o.code, 'mode', o.mode, 'status', o.status, 'placed_at', o.placed_at, 'updated_at', o.updated_at,
               'deliver_digipin', o.deliver_digipin, 'pharmacy', ph.name, 'pharmacy_id', ph.id, 'pharmacy_digipin', ph.digipin,
               'pharmacy_phone', ph.phone) order by o.placed_at desc)
      from public.pharmacy_orders o join public.pharmacies ph on ph.id = o.pharmacy_id
      where o.rx_id = r.id and (v_viewer <> 'pharmacy' or o.pharmacy_id = v_ph)), '[]')
  );
end;
$$;

-- ---------------------------------------------------------------- execute grants
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on all functions in schema scripd_private from public, anon;
grant execute on function
  scripd_private.my_role(), scripd_private.my_patient_id(), scripd_private.my_doctor_id(),
  scripd_private.my_clinic_id(), scripd_private.my_pharmacy_id(), scripd_private.today()
to authenticated;
