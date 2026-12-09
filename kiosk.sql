-- =====================================================================
--  Orfanos Pediatrics — CHECK-IN KIOSK add-on
--  Run AFTER schema.sql:  Supabase → SQL Editor → New query → paste → Run.
--  Safe to re-run.
-- =====================================================================

-- ---------- new appointment fields + statuses ----------
alter table public.appointments
  add column if not exists arrived_at       timestamptz,
  add column if not exists npp_ack_at       timestamptz,
  add column if not exists kiosk_flags      text[] not null default '{}',
  add column if not exists emergency_name   text,
  add column if not exists emergency_rel    text,
  add column if not exists emergency_phone  text;

alter table public.appointments drop constraint if exists appointments_status_check;
alter table public.appointments add constraint appointments_status_check
  check (status in ('booked','checked_in','room_ready','with_provider','completed','cancelled','no_show'));

-- ---------- walk-in requests from the kiosk ----------
create table if not exists public.walkin_requests (
  id              bigint generated always as identity primary key,
  code            text not null default ('W-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,5))),
  created_at      timestamptz not null default now(),
  location_id     text not null references public.locations(id),
  child_first     text not null,
  child_last      text not null,
  phone           text not null,
  is_returning    boolean not null default false,
  preferred_language text default 'en',
  npp_ack         boolean not null default false,
  state           text not null default 'pending' check (state in ('pending','accepted','declined')),
  handled_by      uuid references auth.users(id),
  handled_at      timestamptz,
  appointment_id  uuid references public.appointments(id)
);
create index if not exists walkin_requests_day_idx on public.walkin_requests (location_id, created_at);

-- ---------- activity log (never stores names, birth dates or contact details) ----------
create table if not exists public.kiosk_audit (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  location_id text,
  actor       text not null,          -- 'Kiosk' | 'Staff' | 'System'
  event       text not null,
  ref         text default '—'        -- appointment code / walk-in code only
);
create index if not exists kiosk_audit_at_idx on public.kiosk_audit (at desc);

-- ---------- helpers ----------
create or replace function public.clinic_today() returns date
language sql stable as $$ select (now() at time zone 'America/Chicago')::date $$;

create or replace function public.norm_name(s text) returns text
language sql immutable as $$
  select regexp_replace(translate(lower(trim(coalesce(s,''))), 'áàäâãéèëêíìïîóòöôõúùüûñç''’-', 'aaaaaeeeeiiiiooooouuuunc   '), '\s+', '', 'g')
$$;

create or replace function public.kiosk_log(p_location text, p_actor text, p_event text, p_ref text default '—')
returns void language sql security definer set search_path = public as $$
  insert into public.kiosk_audit (location_id, actor, event, ref) values (p_location, p_actor, left(p_event,120), left(coalesce(p_ref,'—'),20));
$$;

-- too many failed lookups at one clinic in the last 5 minutes?
create or replace function public.kiosk_throttled(p_location text) returns boolean
language sql stable security definer set search_path = public as $$
  select count(*) >= 12 from public.kiosk_audit
   where location_id = p_location and event = 'Appointment lookup failed' and at > now() - interval '5 minutes';
$$;

-- verify a kiosk caller still knows the patient's last name + DOB for today's appointment
create or replace function public.kiosk_verify(p_id uuid, p_last text, p_dob date) returns public.appointments
language plpgsql stable security definer set search_path = public as $$
declare a public.appointments;
begin
  select * into a from public.appointments
   where id = p_id and appt_date = public.clinic_today() and source <> 'block' and status <> 'cancelled'
     and public.norm_name(child_last) = public.norm_name(p_last) and child_dob = p_dob;
  if not found then raise exception 'NOT_FOUND'; end if;
  return a;
end $$;

-- ---------- KIOSK RPC 1: find today's appointment(s) ----------
-- Returns only what the kiosk needs to show, with contact details masked.
create or replace function public.kiosk_find(p_location text, p_last text, p_dob date)
returns table (id uuid, code text, child_first text, appt_time time, reason text, status text, patient_status text,
               phone_last4 text, email_masked text, emergency_name text, emergency_rel text,
               insurance text, member_last4 text, arrived boolean)
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if public.kiosk_throttled(p_location) then raise exception 'LOCKED'; end if;
  return query
    select a.id, a.code, a.child_first, a.appt_time, a.reason, a.status, a.patient_status,
           right(regexp_replace(coalesce(a.phone,''),'\D','','g'),4),
           case when coalesce(a.email,'') like '%@%' then left(a.email,1) || '•••@' || split_part(a.email,'@',2) else '' end,
           case when coalesce(a.emergency_name,'') = '' then '' else split_part(a.emergency_name,' ',1) || ' ' || left(coalesce(nullif(split_part(a.emergency_name,' ',2),''),' '),1) || '.' end,
           coalesce(a.emergency_rel,''),
           coalesce(a.insurance,''), right(coalesce(a.member_id,''),4),
           a.status in ('checked_in','room_ready','with_provider','completed')
      from public.appointments a
     where a.location_id = p_location and a.appt_date = public.clinic_today()
       and a.source <> 'block' and a.status not in ('cancelled','no_show')
       and public.norm_name(a.child_last) = public.norm_name(p_last) and a.child_dob = p_dob
     order by a.appt_time;
  get diagnostics n = row_count;
  if n = 0 then perform public.kiosk_log(p_location, 'Kiosk', 'Appointment lookup failed', '—');
  else perform public.kiosk_log(p_location, 'Kiosk', 'Appointment found and verified', '—'); end if;
end $$;

-- ---------- KIOSK RPC 2: update contact / emergency contact ----------
create or replace function public.kiosk_update(p_id uuid, p_last text, p_dob date, p jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare a public.appointments; ph text := nullif(trim(p->>'phone'),''); em text := nullif(lower(trim(p->>'email')),'');
        en text := nullif(trim(p->>'emergency_name'),''); er text := nullif(trim(p->>'emergency_rel'),''); ep text := nullif(trim(p->>'emergency_phone'),'');
begin
  a := public.kiosk_verify(p_id, p_last, p_dob);
  if ph is not null and length(regexp_replace(ph,'\D','','g')) <> 10 then raise exception 'BAD_INPUT'; end if;
  if em is not null and em !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then raise exception 'BAD_INPUT'; end if;
  if ep is not null and length(regexp_replace(ep,'\D','','g')) <> 10 then raise exception 'BAD_INPUT'; end if;
  if ph is not null or em is not null then
    update public.appointments set phone = coalesce(left(ph,20), phone), email = coalesce(left(em,160), email),
      kiosk_flags = (select array_agg(distinct x) from unnest(kiosk_flags || array['Contact info updated']) x)
     where id = a.id;
    perform public.kiosk_log(a.location_id, 'Kiosk', 'Family updated contact information', a.code);
  end if;
  if en is not null then
    update public.appointments set emergency_name = left(en,120), emergency_rel = left(er,40), emergency_phone = left(ep,20),
      kiosk_flags = (select array_agg(distinct x) from unnest(kiosk_flags || array['Emergency contact updated']) x)
     where id = a.id;
    perform public.kiosk_log(a.location_id, 'Kiosk', 'Family updated emergency contact', a.code);
  end if;
end $$;

-- ---------- KIOSK RPC 3: check in ----------
create or replace function public.kiosk_check_in(p_id uuid, p_last text, p_dob date, p_ack boolean)
returns text language plpgsql security definer set search_path = public as $$
declare a public.appointments;
begin
  a := public.kiosk_verify(p_id, p_last, p_dob);
  if not coalesce(p_ack,false) then raise exception 'BAD_INPUT'; end if;
  if a.status <> 'booked' then
    perform public.kiosk_log(a.location_id, 'Kiosk', 'Repeat check-in attempt', a.code);
    return 'ALREADY';
  end if;
  update public.appointments set status = 'checked_in', arrived_at = now(), npp_ack_at = now(),
    kiosk_flags = (select array_agg(distinct x) from unnest(kiosk_flags || array['Checked in at kiosk']) x)
   where id = a.id;
  perform public.kiosk_log(a.location_id, 'Kiosk', 'Patient checked in', a.code);
  return 'OK';
end $$;

-- ---------- KIOSK RPC 4: walk-in request ----------
create or replace function public.kiosk_walkin(p jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare loc text := p->>'location_id'; r public.walkin_requests;
begin
  if not exists (select 1 from public.locations where id = loc and active) then raise exception 'BAD_LOCATION'; end if;
  if coalesce(trim(p->>'child_first'),'') = '' or coalesce(trim(p->>'child_last'),'') = ''
     or length(regexp_replace(coalesce(p->>'phone',''),'\D','','g')) <> 10
     or coalesce((p->>'npp_ack')::boolean,false) = false then raise exception 'BAD_INPUT'; end if;
  if (select count(*) from public.walkin_requests where location_id = loc and created_at > now() - interval '1 hour') >= 40 then
    raise exception 'LOCKED';
  end if;
  insert into public.walkin_requests (location_id, child_first, child_last, phone, is_returning, preferred_language, npp_ack)
  values (loc, left(trim(p->>'child_first'),80), left(trim(p->>'child_last'),80), left(p->>'phone',20),
          coalesce((p->>'returning')::boolean,false), left(coalesce(p->>'preferred_language','en'),5), true)
  returning * into r;
  perform public.kiosk_log(loc, 'Kiosk', 'Walk-in request submitted', r.code);
  return r.code;
end $$;

-- ---------- KIOSK RPC 5: session events (fixed list only) ----------
create or replace function public.kiosk_event(p_location text, p_event text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_event in ('Session cleared after inactivity','Session cleared after completion','Session cleared by patient',
                 'Lookup locked after repeated failures','Patient said appointment was not theirs') then
    perform public.kiosk_log(p_location, 'Kiosk', p_event, '—');
  end if;
end $$;

-- ---------- permissions ----------
revoke all on function public.kiosk_find(text,text,date) from public;
revoke all on function public.kiosk_update(uuid,text,date,jsonb) from public;
revoke all on function public.kiosk_check_in(uuid,text,date,boolean) from public;
revoke all on function public.kiosk_walkin(jsonb) from public;
revoke all on function public.kiosk_event(text,text) from public;
revoke all on function public.kiosk_log(text,text,text,text) from public;
revoke all on function public.kiosk_verify(uuid,text,date) from public;
grant execute on function public.kiosk_find(text,text,date) to anon, authenticated;
grant execute on function public.kiosk_update(uuid,text,date,jsonb) to anon, authenticated;
grant execute on function public.kiosk_check_in(uuid,text,date,boolean) to anon, authenticated;
grant execute on function public.kiosk_walkin(jsonb) to anon, authenticated;
grant execute on function public.kiosk_event(text,text) to anon, authenticated;
grant execute on function public.kiosk_log(text,text,text,text) to authenticated;

alter table public.walkin_requests enable row level security;
alter table public.kiosk_audit enable row level security;
revoke all on public.walkin_requests from anon;
revoke all on public.kiosk_audit from anon;

drop policy if exists "staff read walkins" on public.walkin_requests;
create policy "staff read walkins" on public.walkin_requests for select to authenticated using (public.is_staff());
drop policy if exists "staff update walkins" on public.walkin_requests;
create policy "staff update walkins" on public.walkin_requests for update to authenticated using (public.is_staff()) with check (public.is_staff());
drop policy if exists "staff read audit" on public.kiosk_audit;
create policy "staff read audit" on public.kiosk_audit for select to authenticated using (public.is_staff());
drop policy if exists "staff write audit" on public.kiosk_audit;
create policy "staff write audit" on public.kiosk_audit for insert to authenticated with check (public.is_staff() and actor = 'Staff');

do $$ begin alter publication supabase_realtime add table public.walkin_requests;
exception when duplicate_object then null; when undefined_object then null; end $$;
