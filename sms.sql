-- =====================================================================
--  Orfanos Pediatrics — TEXT MESSAGE (SMS) add-on
--  Run AFTER schema.sql and kiosk.sql:  SQL Editor → New query → paste → Run.
--  Safe to re-run. Texts are only QUEUED here; the "send-sms" Edge
--  Function delivers them through Twilio (see SMS-SETUP in README).
--  Texts never contain the reason for the visit or a full name.
-- =====================================================================

alter table public.appointments
  add column if not exists sms_opt_in      boolean not null default false,
  add column if not exists sms_opt_in_at   timestamptz,
  add column if not exists sms_phone       text,
  add column if not exists sms_lang        text default 'en',
  add column if not exists wait_in_car     boolean not null default false,
  add column if not exists sms_last_ahead  int,
  add column if not exists sms_last_pos_at timestamptz;

alter table public.walkin_requests
  add column if not exists sms_opt_in boolean not null default false;

create table if not exists public.sms_messages (
  id             bigint generated always as identity primary key,
  created_at     timestamptz not null default now(),
  location_id    text,
  appointment_id uuid references public.appointments(id),
  walkin_id      bigint references public.walkin_requests(id),
  to_phone       text not null,                 -- E.164, e.g. +19565550123
  lang           text not null default 'en',
  kind           text not null,
  body           text not null,
  status         text not null default 'queued' check (status in ('queued','sent','failed','skipped')),
  provider_id    text,
  error          text,
  sent_at        timestamptz,
  created_by     uuid
);
create index if not exists sms_messages_day_idx on public.sms_messages (created_at desc);
create index if not exists sms_messages_appt_idx on public.sms_messages (appointment_id);

create table if not exists public.sms_optouts (
  phone text primary key,                       -- E.164
  at    timestamptz not null default now()
);

-- ---------- helpers ----------
create or replace function public.e164(p text) returns text language sql immutable as $$
  select case when length(regexp_replace(coalesce(p,''),'\D','','g')) = 10 then '+1' || regexp_replace(p,'\D','','g')
              when length(regexp_replace(coalesce(p,''),'\D','','g')) = 11 and left(regexp_replace(p,'\D','','g'),1) = '1' then '+' || regexp_replace(p,'\D','','g')
              else null end
$$;

-- Message wording (keep in sync with smsText() in shared.js)
create or replace function public.sms_text(p_kind text, p_lang text, p jsonb default '{}') returns text
language plpgsql immutable as $$
declare es boolean := coalesce(p_lang,'en') = 'es'; n int := coalesce((p->>'ahead')::int, 0);
        clinic text := coalesce(p->>'clinic',''); car boolean := coalesce((p->>'car')::boolean,false); tail text;
begin
  tail := 'Orfanos Pediatrics: ';
  return tail || case p_kind
    when 'welcome' then case when es then 'Su llegada quedó registrada en nuestra clínica de ' || clinic || '. Le enviaremos aquí actualizaciones de la visita de hoy. Frecuencia variable. Pueden aplicar tarifas de mensajes y datos. Responda HELP para ayuda o STOP para cancelar.'
                              else 'You''re checked in at our ' || clinic || ' clinic. We''ll text updates about today''s visit here. Msg frequency varies. Msg & data rates may apply. Reply HELP for help, STOP to opt out.' end
    when 'car' then case when es then 'Puede esperar en su carro. Le enviaremos un mensaje cuando sea su turno.' else 'You can wait in your car. We''ll text you when it''s your turn.' end
    when 'position' then case when es then (case when n = 1 then 'Actualización: hay 1 paciente antes que usted.' else 'Actualización: hay ' || n || ' pacientes antes que usted.' end)
                               else (case when n = 1 then 'Update: there is 1 patient ahead of you.' else 'Update: there are ' || n || ' patients ahead of you.' end) end
    when 'next' then case when es then (case when car then '¡Usted sigue! Por favor, entre y avise en recepción que ya llegó.' else '¡Usted sigue! Por favor, quédese cerca de la sala de espera.' end)
                           else (case when car then 'You''re next! Please head inside and let the front desk know you''re here.' else 'You''re next! Please stay close to the waiting room.' end) end
    when 'window' then case when es then 'Por favor, pase a la ventanilla de recepción cuando pueda. ¡Gracias!' else 'Please come to the front window when you can. Thank you!' end
    when 'room' then case when es then (case when car then '¡Su cuarto está listo! Por favor, entre y avise en recepción.' else '¡Su cuarto está listo! Por favor, avise en recepción que está aquí.' end)
                           else (case when car then 'Your exam room is ready! Please come inside and let the front desk know.' else 'Your exam room is ready! Please let the front desk know you''re here.' end) end
    when 'delay' then case when es then 'Hoy vamos con unos ' || coalesce(p->>'minutes','15') || ' minutos de retraso. ¡Gracias por su paciencia!' else 'We''re running about ' || coalesce(p->>'minutes','15') || ' minutes behind today. Thank you for your patience!' end
    when 'walkin_received' then case when es then 'Recibimos su solicitud sin cita en nuestra clínica de ' || clinic || '. Le avisaremos pronto si podemos atenderle hoy. No se garantiza la consulta. Responda STOP para cancelar.'
                                      else 'We got your walk-in request at our ' || clinic || ' clinic. We''ll text you soon to let you know if we can see you today. A visit is not guaranteed. Reply STOP to opt out.' end
    when 'walkin_accepted' then case when es then '¡Buenas noticias! Podemos atenderle hoy a las ' || coalesce(p->>'time','') || '. Quédese cerca; le avisaremos cuando su cuarto esté listo.' else 'Good news! We can see you today at ' || coalesce(p->>'time','') || '. Please stay nearby; we''ll text when your room is ready.' end
    when 'walkin_declined' then case when es then 'Lo sentimos, hoy no podemos atenderle. Llame al (956) 682-9559 para hacer una cita. Si es una emergencia, llame al 911.' else 'We''re sorry, we can''t see you today. Please call (956) 682-9559 to schedule. If this is an emergency, call 911.' end
    else '' end;
end $$;

-- Queue one text (checks opt-in + opt-out). Returns the message id or null.
create or replace function public.sms_enqueue(p_appt uuid, p_walkin bigint, p_kind text, p jsonb default '{}', p_by uuid default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare a public.appointments; w public.walkin_requests; ph text; lang text; loc text; l public.locations; params jsonb := coalesce(p,'{}'); mid bigint;
begin
  if p_appt is not null then
    select * into a from public.appointments where id = p_appt;
    if not found or not a.sms_opt_in then return null; end if;
    ph := public.e164(coalesce(a.sms_phone, a.phone)); lang := coalesce(a.sms_lang,'en'); loc := a.location_id;
    params := params || jsonb_build_object('car', a.wait_in_car);
  elsif p_walkin is not null then
    select * into w from public.walkin_requests where id = p_walkin;
    if not found or not w.sms_opt_in then return null; end if;
    ph := public.e164(w.phone); lang := coalesce(w.preferred_language,'en'); loc := w.location_id;
  end if;
  if ph is null then return null; end if;
  if exists (select 1 from public.sms_optouts where phone = ph) then return null; end if;
  select * into l from public.locations where id = loc;
  params := jsonb_build_object('clinic', coalesce(l.area,'')) || params;
  insert into public.sms_messages (location_id, appointment_id, walkin_id, to_phone, lang, kind, body, created_by)
  values (loc, p_appt, p_walkin, ph, lang, p_kind, public.sms_text(p_kind, lang, params), p_by)
  returning id into mid;
  return mid;
end $$;

-- Recalculate "patients ahead of you" for everyone waiting at a clinic today.
create or replace function public.sms_refresh_queue(p_location text) returns void
language plpgsql security definer set search_path = public as $$
declare r record; ahead int; sent_pos int;
begin
  for r in select * from public.appointments
            where location_id = p_location and appt_date = public.clinic_today() and status = 'checked_in' and sms_opt_in and arrived_at is not null
            order by arrived_at loop
    select count(*) into ahead from public.appointments x
     where x.location_id = p_location and x.appt_date = public.clinic_today() and x.status = 'checked_in'
       and x.arrived_at is not null and x.arrived_at < r.arrived_at;
    continue when r.sms_last_ahead is not distinct from ahead;
    if ahead = 0 then
      perform public.sms_enqueue(r.id, null, 'next');
      update public.appointments set sms_last_ahead = 0, sms_last_pos_at = now() where id = r.id;
    else
      select count(*) into sent_pos from public.sms_messages where appointment_id = r.id and kind = 'position';
      if sent_pos < 3 and (r.sms_last_ahead is null or ahead < r.sms_last_ahead)
         and (r.sms_last_pos_at is null or r.sms_last_pos_at < now() - interval '10 minutes') then
        perform public.sms_enqueue(r.id, null, 'position', jsonb_build_object('ahead', ahead));
        update public.appointments set sms_last_ahead = ahead, sms_last_pos_at = now() where id = r.id;
      end if;
    end if;
  end loop;
end $$;

-- ---------- automatic texts ----------
create or replace function public.sms_on_appt_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    if new.status = 'room_ready' then perform public.sms_enqueue(new.id, null, 'room'); end if;
    if old.status = 'checked_in' or new.status = 'checked_in' then perform public.sms_refresh_queue(new.location_id); end if;
  elsif tg_op = 'INSERT' and new.status = 'checked_in' then
    perform public.sms_refresh_queue(new.location_id);
  end if;
  return null;
end $$;
drop trigger if exists appointments_sms on public.appointments;
create trigger appointments_sms after insert or update of status on public.appointments
  for each row execute function public.sms_on_appt_change();

create or replace function public.sms_on_walkin_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare a public.appointments;
begin
  if tg_op = 'INSERT' then
    perform public.sms_enqueue(null, new.id, 'walkin_received');
  elsif new.state is distinct from old.state and new.sms_opt_in then
    if new.state = 'accepted' then
      if new.appointment_id is not null then
        update public.appointments set sms_opt_in = true, sms_opt_in_at = now(), sms_phone = new.phone, sms_lang = coalesce(new.preferred_language,'en')
         where id = new.appointment_id returning * into a;
        perform public.sms_enqueue(null, new.id, 'walkin_accepted', jsonb_build_object('time', to_char(a.appt_time, 'FMHH12:MI AM')));
        perform public.sms_refresh_queue(new.location_id);
      else
        perform public.sms_enqueue(null, new.id, 'walkin_accepted', jsonb_build_object('time', '—'));
      end if;
    elsif new.state = 'declined' then
      perform public.sms_enqueue(null, new.id, 'walkin_declined');
    end if;
  end if;
  return null;
end $$;
drop trigger if exists walkin_sms on public.walkin_requests;
create trigger walkin_sms after insert or update of state on public.walkin_requests
  for each row execute function public.sms_on_walkin_change();

-- ---------- KIOSK: opt in after check-in ----------
create or replace function public.kiosk_sms_opt_in(p_id uuid, p_last text, p_dob date, p_phone text, p_car boolean, p_lang text)
returns text language plpgsql security definer set search_path = public as $$
declare a public.appointments; ph text;
begin
  a := public.kiosk_verify(p_id, p_last, p_dob);
  ph := public.e164(coalesce(nullif(trim(p_phone),''), a.phone));
  if ph is null then raise exception 'BAD_INPUT'; end if;
  delete from public.sms_optouts where phone = ph;   -- new consent given at the kiosk
  update public.appointments set sms_opt_in = true, sms_opt_in_at = now(), sms_phone = ph,
         sms_lang = case when p_lang = 'es' then 'es' else 'en' end, wait_in_car = coalesce(p_car,false), sms_last_ahead = null
   where id = a.id;
  perform public.sms_enqueue(a.id, null, 'welcome');
  if coalesce(p_car,false) then perform public.sms_enqueue(a.id, null, 'car'); end if;
  perform public.sms_refresh_queue(a.location_id);
  perform public.kiosk_log(a.location_id, 'Kiosk', 'Family opted in to text updates', a.code);
  return right(ph, 4);
end $$;

-- walk-in request with optional text opt-in (replaces the kiosk.sql version)
create or replace function public.kiosk_walkin(p jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare loc text := p->>'location_id'; r public.walkin_requests; opt boolean := coalesce((p->>'sms_opt_in')::boolean,false);
begin
  if not exists (select 1 from public.locations where id = loc and active) then raise exception 'BAD_LOCATION'; end if;
  if coalesce(trim(p->>'child_first'),'') = '' or coalesce(trim(p->>'child_last'),'') = ''
     or length(regexp_replace(coalesce(p->>'phone',''),'\D','','g')) <> 10
     or coalesce((p->>'npp_ack')::boolean,false) = false then raise exception 'BAD_INPUT'; end if;
  if (select count(*) from public.walkin_requests where location_id = loc and created_at > now() - interval '1 hour') >= 40 then
    raise exception 'LOCKED';
  end if;
  if opt then delete from public.sms_optouts where phone = public.e164(p->>'phone'); end if;
  insert into public.walkin_requests (location_id, child_first, child_last, phone, is_returning, preferred_language, npp_ack, sms_opt_in)
  values (loc, left(trim(p->>'child_first'),80), left(trim(p->>'child_last'),80), left(p->>'phone',20),
          coalesce((p->>'returning')::boolean,false), left(coalesce(p->>'preferred_language','en'),5), true, opt)
  returning * into r;
  perform public.kiosk_log(loc, 'Kiosk', 'Walk-in request submitted', r.code);
  return r.code;
end $$;

-- ---------- STAFF: send a text now ----------
create or replace function public.staff_sms(p_appt uuid, p_kind text) returns bigint
language plpgsql security definer set search_path = public as $$
declare mid bigint; a public.appointments;
begin
  if not public.is_staff() then raise exception 'NOT_ALLOWED'; end if;
  if p_kind not in ('window','room','next') then raise exception 'BAD_INPUT'; end if;
  select * into a from public.appointments where id = p_appt;
  if not a.sms_opt_in then raise exception 'NOT_OPTED_IN'; end if;
  mid := public.sms_enqueue(p_appt, null, p_kind, '{}', auth.uid());
  if mid is null then raise exception 'OPTED_OUT'; end if;
  insert into public.kiosk_audit (location_id, actor, event, ref) values (a.location_id, 'Staff', 'Sent text: ' || p_kind, a.code);
  return mid;
end $$;

create or replace function public.staff_sms_delay(p_location text, p_minutes int) returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  if not public.is_staff() then raise exception 'NOT_ALLOWED'; end if;
  if p_minutes not between 5 and 180 then raise exception 'BAD_INPUT'; end if;
  for r in select id from public.appointments where location_id = p_location and appt_date = public.clinic_today()
             and status in ('checked_in','room_ready') and sms_opt_in loop
    if public.sms_enqueue(r.id, null, 'delay', jsonb_build_object('minutes', p_minutes), auth.uid()) is not null then n := n + 1; end if;
  end loop;
  insert into public.kiosk_audit (location_id, actor, event, ref) values (p_location, 'Staff', 'Sent running-late text to ' || n || ' families', '—');
  return n;
end $$;

-- ---------- permissions ----------
revoke all on function public.sms_enqueue(uuid,bigint,text,jsonb,uuid) from public, anon, authenticated;
revoke all on function public.sms_refresh_queue(text) from public, anon, authenticated;
revoke all on function public.kiosk_sms_opt_in(uuid,text,date,text,boolean,text) from public;
revoke all on function public.staff_sms(uuid,text) from public, anon;
revoke all on function public.staff_sms_delay(text,int) from public, anon;
grant execute on function public.kiosk_sms_opt_in(uuid,text,date,text,boolean,text) to anon, authenticated;
grant execute on function public.kiosk_walkin(jsonb) to anon, authenticated;
grant execute on function public.staff_sms(uuid,text) to authenticated;
grant execute on function public.staff_sms_delay(text,int) to authenticated;

alter table public.sms_messages enable row level security;
alter table public.sms_optouts enable row level security;
revoke all on public.sms_messages from anon;
revoke all on public.sms_optouts from anon;
drop policy if exists "staff read sms" on public.sms_messages;
create policy "staff read sms" on public.sms_messages for select to authenticated using (public.is_staff());
drop policy if exists "staff read optouts" on public.sms_optouts;
create policy "staff read optouts" on public.sms_optouts for select to authenticated using (public.is_staff());

do $$ begin alter publication supabase_realtime add table public.sms_messages;
exception when duplicate_object then null; when undefined_object then null; end $$;
