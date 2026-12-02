-- =============================================================================
-- Thiruvallur MVP, M3: scheme benefit stages, checkup completions, "Ask my VHN",
-- and "Delete my family's data" (PRD §3.2, §6; guardrails 8, 12).
-- =============================================================================

-- Stage tracker for staged benefits (Muthulakshmi Reddy: 5 stages, one ₹18,000 benefit).
-- Read-only in the app: the state systems (PICME) are the source; the demo seeds it.
create table public.scheme_stages (
  id           uuid primary key default gen_random_uuid(),
  member_id    uuid not null references public.patients(id) on delete cascade,
  scheme_id    text not null,                     -- id in data/thiruvallur/schemes.json
  stage        smallint not null check (stage between 1 and 10),
  status       text not null check (status in ('received','pending')),
  status_on    date,                              -- when it was received
  expected_on  date,                              -- when it is expected (pending)
  source       text not null default 'demo' check (source in ('demo','worker','picme')),
  updated_at   timestamptz not null default now(),
  unique (member_id, scheme_id, stage)
);

-- What was done, and when. Due dates are always computed from
-- data/thiruvallur/schedules.json; only completions are stored.
create table public.schedule_completions (
  id           uuid primary key default gen_random_uuid(),
  member_id    uuid not null references public.patients(id) on delete cascade,
  rule_id      text not null,                     -- id in data/thiruvallur/schedules.json
  occurrence   smallint not null default 1,
  done_on      date not null,
  source       text not null check (source in ('demo','worker')),
  recorded_by  uuid,
  created_at   timestamptz not null default now(),
  unique (member_id, rule_id, occurrence)
);
create index schedule_completions_member on public.schedule_completions (member_id, rule_id);

alter table public.scheme_stages        enable row level security;
alter table public.schedule_completions enable row level security;
revoke all on public.scheme_stages, public.schedule_completions from anon;
grant select on public.scheme_stages, public.schedule_completions to authenticated;

create policy scheme_stages_read on public.scheme_stages for select to authenticated using (
  scripd_private.can_act_for(member_id) or scripd_private.in_my_area(member_id)
);
create policy schedule_completions_read on public.schedule_completions for select to authenticated using (
  scripd_private.can_act_for(member_id) or scripd_private.in_my_area(member_id)
);

-- ---------------------------------------------------------------- "Ask my VHN"
create or replace function public.ask_worker(p_member uuid, p_topic text, p_text text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if scripd_private.my_role() is distinct from 'beneficiary' or scripd_private.can_act_for(p_member) is not true then
    raise exception 'not a member of your family' using errcode = '42501';
  end if;
  if p_topic not in ('scheme','checkup') then raise exception 'invalid topic' using errcode = '22023'; end if;
  insert into public.actions (member_id, code, text, owner, due_on, created_by)
  values (p_member, 'ask_' || p_topic, left(coalesce(nullif(trim(p_text), ''), 'The family has a question.'), 300), 'worker', scripd_private.today() + 7, auth.uid())
  returning id into v;
  perform scripd_private.audit('ask.' || p_topic, p_member, '{}');
  return v;
end;
$$;

-- ---------------------------------------------------------------- erasure (DPDP Act 2023)
-- Append-only tables may be cleared only while seeding the demo or erasing a family's data.
create or replace function scripd_private.reject_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'prescriptions' and tg_op = 'UPDATE'
     and (to_jsonb(new) - 'received_at') = (to_jsonb(old) - 'received_at') then
    return new;
  end if;
  if current_setting('scripd.seeding', true) = 'on' or (tg_op = 'DELETE' and current_setting('scripd.erasing', true) = 'on') then
    return coalesce(new, old);
  end if;
  raise exception '% rows are append-only', tg_table_name using errcode = '42501';
end;
$$;

-- Deletes every record of the caller's household, including the login. The
-- audit log keeps one line that an erasure happened, without names or IDs.
create or replace function public.delete_family_data(p_confirm text)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_household uuid := scripd_private.my_household_id();
  v_users uuid[];
  v_members uuid[];
  n integer;
begin
  if v_household is null then raise exception 'family accounts only' using errcode = '42501'; end if;
  if p_confirm is distinct from 'DELETE' then raise exception 'type DELETE to confirm' using errcode = '22023'; end if;
  perform set_config('scripd.erasing', 'on', true);

  select array_agg(user_id) into v_users from public.profiles where household_id = v_household;
  select array_agg(id) into v_members from public.patients where household_id = v_household;
  n := coalesce(array_length(v_members, 1), 0);

  delete from public.dispensations where rx_id in (select id from public.prescriptions where patient_id = any (v_members));
  delete from public.pharmacy_orders where patient_id = any (v_members);
  delete from public.audit_log where member_id = any (v_members);
  delete from public.consents where household_id = v_household;
  delete from public.patients where household_id = v_household;      -- cascades prescriptions, doses, conditions, actions, stages, completions
  delete from public.households where id = v_household;              -- cascades the family's login profile
  insert into public.audit_log (actor, actor_role, action, member_id, detail)
  values (null, 'beneficiary', 'data.erased', null, jsonb_build_object('members', n));
  -- the demo sign-in list names the family too
  delete from public.demo_accounts where email in (select email from auth.users where id = any (v_users));
  delete from auth.users where id = any (v_users);
  return n;
end;
$$;

revoke execute on function public.ask_worker(uuid, text, text), public.delete_family_data(text) from public, anon;
grant execute on function public.ask_worker(uuid, text, text), public.delete_family_data(text) to authenticated;
