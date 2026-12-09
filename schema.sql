-- =====================================================================
--  Orfanos Pediatrics — Supabase schema
--  Run this whole file once in Supabase → SQL Editor → New query → Run.
--  Safe to re-run: it drops and recreates functions/policies, keeps data.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- LOCATIONS
-- hours: 7 arrays (index 0 = Sunday … 6 = Saturday) of [startMinute, endMinute]
--        e.g. [[480,1200]] = 8:00 AM – 8:00 PM
-- capacity: how many patients can be booked into the same time slot
--           (roughly: number of providers seeing patients at once)
-- ---------------------------------------------------------------------
create table if not exists public.locations (
  id            text primary key,
  city          text not null,
  area          text not null,
  address       text not null,
  phone         text,
  hours         jsonb not null,
  slot_minutes  int  not null default 30 check (slot_minutes in (10,15,20,30,45,60)),
  capacity      int  not null default 1 check (capacity between 1 and 20),
  booking_days  int  not null default 14 check (booking_days between 1 and 120),
  active        boolean not null default true,
  sort          int not null default 0
);

insert into public.locations (id, city, area, address, phone, hours, sort) values
 ('trenton','Edinburg','W Trenton Rd','2703 W Trenton Rd, Edinburg, TX 78539','(956) 682-9559',
  '[[[960,1200]],[[480,1200]],[[480,1200]],[[480,1200]],[[480,1200]],[[480,1200]],[[540,840],[1020,1200]]]', 1),
 ('fm2812','Edinburg','FM 2812','2617 FM 2812, Edinburg, TX 78542','(956) 682-9559',
  '[[],[[540,1200]],[[540,1200]],[[540,1200]],[[540,1200]],[[540,1200]],[[540,780]]]', 2),
 ('mission','Mission','N Shary Rd','1905 N Shary Rd, Mission, TX 78572','(956) 682-9559',
  '[[],[[540,1200]],[[540,1200]],[[540,1200]],[[540,1200]],[[540,1200]],[[540,780]]]', 3),
 ('pharr','Pharr','S Cage Blvd','3715 S Cage Blvd, Pharr, TX 78577','(956) 682-9559',
  '[[],[[480,1140]],[[480,1140]],[[480,1140]],[[480,1140]],[[480,1140]],[[540,780]]]', 4)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- STAFF allow-list (only users listed here can see appointments)
-- ---------------------------------------------------------------------
create table if not exists public.staff (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  full_name  text not null,
  role       text not null default 'staff' check (role in ('staff','admin')),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- APPOINTMENTS
-- ---------------------------------------------------------------------
create table if not exists public.appointments (
  id                 uuid primary key default gen_random_uuid(),
  code               text unique not null default upper(substr(replace(gen_random_uuid()::text,'-',''),1,6)),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  source             text not null default 'website' check (source in ('website','phone','walk_in','staff','block')),
  status             text not null default 'booked'  check (status in ('booked','checked_in','completed','cancelled','no_show')),
  location_id        text not null references public.locations(id),
  appt_date          date not null,
  appt_time          time not null,
  patient_status     text check (patient_status in ('new','returning')),
  reason             text,
  notes              text,
  child_first        text,
  child_last         text,
  child_dob          date,
  child_sex          text,
  insurance          text,
  member_id          text,
  allergies          text,
  prev_pediatrician  text,
  guardian_first     text,
  guardian_last      text,
  relationship       text,
  phone              text,
  email              text,
  preferred_language text default 'en',
  contact_pref       text default 'text',
  guardian_attested  boolean default false,
  sms_reminders      boolean default false,
  staff_notes        text,
  created_by         uuid references auth.users(id),
  updated_by         uuid references auth.users(id)
);

create index if not exists appointments_slot_idx on public.appointments (location_id, appt_date, appt_time) where status <> 'cancelled';
create index if not exists appointments_date_idx on public.appointments (appt_date);

-- ---------------------------------------------------------------------
-- HELPERS
-- ---------------------------------------------------------------------
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff where user_id = auth.uid());
$$;

-- Is minute-of-day m inside the location's open hours on date d (and a real slot start)?
create or replace function public.slot_is_open(p_loc text, d date, t time) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare loc public.locations; r jsonb; m int := extract(hour from t)*60 + extract(minute from t);
begin
  select * into loc from public.locations where id = p_loc and active;
  if not found then return false; end if;
  for r in select * from jsonb_array_elements(loc.hours -> extract(dow from d)::int) loop
    if m >= (r->>0)::int and m + loc.slot_minutes <= (r->>1)::int
       and ((m - (r->>0)::int) % loc.slot_minutes) = 0 then
      return true;
    end if;
  end loop;
  return false;
end $$;

-- Capacity guard: runs on every insert/update (website, phone, staff — all paths)
create or replace function public.enforce_slot_capacity() returns trigger
language plpgsql security definer set search_path = public as $$
declare cap int; used int;
begin
  new.updated_at := now();
  if new.status = 'cancelled' then return new; end if;
  if tg_op = 'UPDATE' and old.status <> 'cancelled'
     and old.location_id = new.location_id and old.appt_date = new.appt_date and old.appt_time = new.appt_time then
    return new;  -- same slot, just editing details/status
  end if;
  perform pg_advisory_xact_lock(hashtext(new.location_id || new.appt_date::text || new.appt_time::text));
  select capacity into cap from public.locations where id = new.location_id;
  select count(*) into used from public.appointments
   where location_id = new.location_id and appt_date = new.appt_date and appt_time = new.appt_time
     and status <> 'cancelled' and id <> new.id;
  if used >= cap then
    raise exception 'SLOT_TAKEN' using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists appointments_capacity on public.appointments;
create trigger appointments_capacity before insert or update on public.appointments
  for each row execute function public.enforce_slot_capacity();

-- ---------------------------------------------------------------------
-- PUBLIC RPC: which slots are full? (no patient information exposed)
-- ---------------------------------------------------------------------
create or replace function public.get_booked_slots(p_location text, p_from date, p_to date)
returns table (appt_date date, appt_time time, booked int, capacity int)
language sql stable security definer set search_path = public as $$
  select a.appt_date, a.appt_time, count(*)::int, max(l.capacity)
    from public.appointments a join public.locations l on l.id = a.location_id
   where a.location_id = p_location and a.status <> 'cancelled'
     and a.appt_date between p_from and least(p_to, p_from + 120)
   group by a.appt_date, a.appt_time;
$$;

-- ---------------------------------------------------------------------
-- PUBLIC RPC: book an appointment from the website (finalized immediately)
-- ---------------------------------------------------------------------
create or replace function public.book_appointment(p jsonb)
returns table (id uuid, code text)
language plpgsql security definer set search_path = public as $$
declare
  d date := (p->>'appt_date')::date;
  t time := (p->>'appt_time')::time;
  local_now timestamp := (now() at time zone 'America/Chicago');
  dob date := nullif(p->>'child_dob','')::date;
  loc public.locations;
  rec public.appointments;
begin
  select * into loc from public.locations where locations.id = p->>'location_id' and active;
  if not found then raise exception 'BAD_LOCATION'; end if;
  if d is null or t is null or (d + t) < local_now + interval '30 minutes' or d > local_now::date + loc.booking_days then
    raise exception 'BAD_TIME';
  end if;
  if not public.slot_is_open(loc.id, d, t) then raise exception 'BAD_TIME'; end if;
  if coalesce(trim(p->>'child_first'),'') = '' or coalesce(trim(p->>'child_last'),'') = ''
     or coalesce(trim(p->>'guardian_first'),'') = '' or coalesce(trim(p->>'guardian_last'),'') = ''
     or length(regexp_replace(coalesce(p->>'phone',''),'\D','','g')) <> 10
     or coalesce(p->>'email','') !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$'
     or coalesce(p->>'reason','') = '' or coalesce(p->>'patient_status','') not in ('new','returning')
     or dob is null or dob > local_now::date or dob < (local_now::date - interval '22 years')
     or coalesce((p->>'guardian_attested')::boolean, false) = false then
    raise exception 'BAD_INPUT';
  end if;

  insert into public.appointments (source, status, location_id, appt_date, appt_time, patient_status, reason, notes,
    child_first, child_last, child_dob, child_sex, insurance, member_id, allergies, prev_pediatrician,
    guardian_first, guardian_last, relationship, phone, email, preferred_language, contact_pref, guardian_attested, sms_reminders)
  values ('website', 'booked', loc.id, d, t, p->>'patient_status', left(p->>'reason',60), left(p->>'notes',2000),
    left(trim(p->>'child_first'),80), left(trim(p->>'child_last'),80), dob, left(p->>'child_sex',20),
    left(p->>'insurance',80), left(p->>'member_id',60), left(p->>'allergies',1000), left(p->>'prev_pediatrician',160),
    left(trim(p->>'guardian_first'),80), left(trim(p->>'guardian_last'),80), left(p->>'relationship',40),
    left(p->>'phone',20), left(lower(trim(p->>'email')),160), left(coalesce(p->>'preferred_language','en'),5),
    left(coalesce(p->>'contact_pref','text'),10), true, coalesce((p->>'sms_reminders')::boolean,false))
  returning * into rec;

  return query select rec.id, rec.code;
end $$;

revoke all on function public.book_appointment(jsonb) from public;
revoke all on function public.get_booked_slots(text, date, date) from public;
grant execute on function public.book_appointment(jsonb) to anon, authenticated;
grant execute on function public.get_booked_slots(text, date, date) to anon, authenticated;
grant execute on function public.is_staff() to authenticated;

-- ---------------------------------------------------------------------
-- ROW LEVEL SECURITY
--  • The public (anon key) can read locations and call the two RPCs above.
--  • The public can NOT read, change or delete any appointment row.
--  • Only signed-in users listed in public.staff can see / manage appointments.
-- ---------------------------------------------------------------------
alter table public.locations    enable row level security;
alter table public.appointments enable row level security;
alter table public.staff        enable row level security;

drop policy if exists "locations readable" on public.locations;
create policy "locations readable" on public.locations for select using (true);
drop policy if exists "staff edit locations" on public.locations;
create policy "staff edit locations" on public.locations for update to authenticated using (public.is_staff()) with check (public.is_staff());

drop policy if exists "staff read appointments" on public.appointments;
create policy "staff read appointments" on public.appointments for select to authenticated using (public.is_staff());
drop policy if exists "staff insert appointments" on public.appointments;
create policy "staff insert appointments" on public.appointments for insert to authenticated with check (public.is_staff());
drop policy if exists "staff update appointments" on public.appointments;
create policy "staff update appointments" on public.appointments for update to authenticated using (public.is_staff()) with check (public.is_staff());
-- (no delete policy: appointments are cancelled, never deleted, so there is always a record)

drop policy if exists "staff read own profile" on public.staff;
create policy "staff read own profile" on public.staff for select to authenticated using (user_id = auth.uid() or public.is_staff());

revoke all on public.appointments from anon;
revoke all on public.staff from anon;

-- ---------------------------------------------------------------------
-- REALTIME: admin dashboard updates live when a website booking comes in
-- ---------------------------------------------------------------------
do $$ begin
  alter publication supabase_realtime add table public.appointments;
exception when duplicate_object then null; when undefined_object then null; end $$;

-- =====================================================================
--  ADD A STAFF MEMBER (after creating their login in Authentication → Users):
--  insert into public.staff (user_id, full_name, role)
--  select id, 'Front Desk', 'admin' from auth.users where email = 'frontdesk@example.com';
-- =====================================================================
