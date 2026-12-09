// Data layer. Talks to Supabase when configured; otherwise uses a
// browser-only DEMO backend (localStorage) so the site can be tried
// end-to-end before the database is connected.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { DEFAULT_LOCATIONS, daySlots, iso, addDays, toTime, toMin, parseIso, smsText, e164, fmtT } from './shared.js';

export const DEMO = !SUPABASE_URL || SUPABASE_URL.startsWith('YOUR_') || !SUPABASE_ANON_KEY || SUPABASE_ANON_KEY.startsWith('YOUR_');

let _sb = null;
async function sb() {
  if (!_sb) {
    const { createClient } = await import('@supabase/supabase-js');
    _sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'orfanos-staff-session' } });
  }
  return _sb;
}

// Turn a Postgres / RPC error into one of our short codes
function code(err) {
  const m = String((err && (err.message || err.details || err.hint)) || err || '');
  for (const c of ['SLOT_TAKEN', 'BAD_TIME', 'BAD_INPUT', 'BAD_LOCATION']) if (m.includes(c)) return c;
  if (/JWT|not authorized|permission|row-level/i.test(m)) return 'NOT_ALLOWED';
  return 'NETWORK';
}
const fail = (c) => { const e = new Error(c); e.code = c; throw e; };

// ───────────────────────── DEMO backend ─────────────────────────
const DKEY = 'orfanos_demo_appointments_v1', DLOC = 'orfanos_demo_locations_v1', DSESS = 'orfanos_demo_session';
const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('orfanos-demo') : null;
const dLocs = () => { try { return JSON.parse(localStorage.getItem(DLOC)) || DEFAULT_LOCATIONS; } catch (e) { return DEFAULT_LOCATIONS; } };
const dSave = (rows, evt) => { localStorage.setItem(DKEY, JSON.stringify(rows)); if (bc && evt) bc.postMessage(evt); };
function dRows() {
  let rows = null;
  try { rows = JSON.parse(localStorage.getItem(DKEY)); } catch (e) {}
  if (rows) return rows;
  // Seed a few sample appointments so the admin portal isn't empty
  const today = new Date(), mk = (dayOff, locId, min, extra) => {
    const loc = DEFAULT_LOCATIONS.find((l) => l.id === locId); let d = addDays(today, dayOff);
    while (!daySlots(loc, d).length) d = addDays(d, 1);
    const slots = daySlots(loc, d); const m = slots.includes(min) ? min : slots[Math.min(slots.length - 1, 2)];
    return Object.assign({ id: crypto.randomUUID(), code: Math.random().toString(36).slice(2, 8).toUpperCase(), created_at: new Date(Date.now() - 3600e3 * (5 + dayOff)).toISOString(), updated_at: new Date().toISOString(), status: 'booked', location_id: locId, appt_date: iso(d), appt_time: toTime(m), preferred_language: 'en', contact_pref: 'text', guardian_attested: true, sms_reminders: true }, extra);
  };
  rows = [
    mk(0, 'trenton', 600, { source: 'website', patient_status: 'returning', reason: 'well', child_first: 'Sofia', child_last: 'Ramirez', child_dob: '2019-05-14', child_sex: 'f', insurance: 'Superior Health', member_id: 'SH-204331', guardian_first: 'Elena', guardian_last: 'Ramirez', relationship: 'mother', phone: '(956) 555-0141', email: 'elena.r@example.com', preferred_language: 'es' }),
    mk(0, 'trenton', 690, { source: 'phone', patient_status: 'new', reason: 'sick', notes: 'Fever since last night, 101°F', child_first: 'Mateo', child_last: 'Garza', child_dob: '2022-01-03', child_sex: 'm', insurance: 'UHC Texas CHIP', guardian_first: 'Luis', guardian_last: 'Garza', relationship: 'father', phone: '(956) 555-0177', email: 'lgarza@example.com' }),
    mk(0, 'mission', 570, { source: 'website', patient_status: 'returning', reason: 'vacc', child_first: 'Ava', child_last: 'Trevino', child_dob: '2020-09-21', child_sex: 'f', insurance: 'Aetna', guardian_first: 'Marisol', guardian_last: 'Trevino', relationship: 'mother', phone: '(956) 555-0102', email: 'marisol.t@example.com' }),
    mk(0, 'pharr', 840, { source: 'block', notes: 'Staff meeting', status: 'booked' }),
    mk(1, 'fm2812', 600, { source: 'website', patient_status: 'new', reason: 'phys', notes: 'Needs UIL sports form', child_first: 'Diego', child_last: 'Salinas', child_dob: '2011-02-11', child_sex: 'm', insurance: 'BCBS', member_id: 'BCX99812', guardian_first: 'Ana', guardian_last: 'Salinas', relationship: 'mother', phone: '(956) 555-0190', email: 'ana.salinas@example.com' }),
    mk(1, 'trenton', 960, { source: 'walk_in', patient_status: 'returning', reason: 'follow', child_first: 'Isabella', child_last: 'Cantu', child_dob: '2017-07-30', child_sex: 'f', insurance: 'Molina Healthcare', guardian_first: 'Rosa', guardian_last: 'Cantu', relationship: 'grand', phone: '(956) 555-0123', email: '' }),
    mk(2, 'mission', 660, { source: 'website', patient_status: 'returning', reason: 'newborn', child_first: 'Baby', child_last: 'Hinojosa', child_dob: iso(addDays(today, -9)), child_sex: 'm', insurance: 'Wellpoint Texas CHIP', guardian_first: 'Daniela', guardian_last: 'Hinojosa', relationship: 'mother', phone: '(956) 555-0155', email: 'dani.h@example.com', preferred_language: 'es' })
  ];
  dSave(rows);
  return rows;
}
function dCapacityCheck(rows, r) {
  if (r.status === 'cancelled') return;
  const loc = dLocs().find((l) => l.id === r.location_id);
  const used = rows.filter((x) => x.id !== r.id && x.status !== 'cancelled' && x.location_id === r.location_id && x.appt_date === r.appt_date && x.appt_time === r.appt_time).length;
  if (used >= (loc ? loc.capacity : 1)) fail('SLOT_TAKEN');
}
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

// ───────────────────────── PUBLIC API ─────────────────────────
export async function getLocations() {
  if (DEMO) return dLocs().filter((l) => l.active);
  try {
    const { data, error } = await (await sb()).from('locations').select('*').eq('active', true).order('sort');
    if (error || !data || !data.length) return DEFAULT_LOCATIONS;
    return data;
  } catch (e) { return DEFAULT_LOCATIONS; }
}

// Returns { 'YYYY-MM-DD|minute': {booked, capacity} }
export async function getBookedSlots(locId, fromIso, toIso) {
  let rows;
  if (DEMO) {
    const cap = (dLocs().find((l) => l.id === locId) || {}).capacity || 1, m = {};
    dRows().filter((r) => r.location_id === locId && r.status !== 'cancelled' && r.appt_date >= fromIso && r.appt_date <= toIso)
      .forEach((r) => { const k = r.appt_date + '|' + r.appt_time; m[k] = (m[k] || 0) + 1; });
    rows = Object.keys(m).map((k) => ({ appt_date: k.split('|')[0], appt_time: k.split('|')[1], booked: m[k], capacity: cap }));
  } else {
    const { data, error } = await (await sb()).rpc('get_booked_slots', { p_location: locId, p_from: fromIso, p_to: toIso });
    if (error) fail(code(error));
    rows = data || [];
  }
  const out = {};
  rows.forEach((r) => { out[r.appt_date + '|' + toMin(r.appt_time)] = { booked: r.booked, capacity: r.capacity }; });
  return out;
}

export async function bookAppointment(p) {
  if (DEMO) {
    await delay(700);
    const rows = dRows();
    const row = Object.assign({ id: crypto.randomUUID(), code: Math.random().toString(36).slice(2, 8).toUpperCase(), created_at: new Date().toISOString(), updated_at: new Date().toISOString(), source: 'website', status: 'booked' }, p);
    dCapacityCheck(rows, row);
    rows.push(row); dSave(rows, { type: 'INSERT', row: row });
    return { id: row.id, code: row.code };
  }
  const { data, error } = await (await sb()).rpc('book_appointment', { p: p });
  if (error) fail(code(error));
  return Array.isArray(data) ? data[0] : data;
}

// ───────────────────────── STAFF API ─────────────────────────
export async function getSession() {
  if (DEMO) { try { return JSON.parse(sessionStorage.getItem(DSESS)); } catch (e) { return null; } }
  const { data } = await (await sb()).auth.getSession();
  return data.session ? { email: data.session.user.email, id: data.session.user.id } : null;
}
export async function signIn(email, password) {
  if (DEMO) {
    await delay(500);
    if (email.trim().toLowerCase() === 'demo@orfanos.test' && password === 'orfanos-demo') {
      const s = { email: 'demo@orfanos.test', id: 'demo', name: 'Front Desk (demo)', role: 'admin' };
      sessionStorage.setItem(DSESS, JSON.stringify(s)); return s;
    }
    fail('BAD_LOGIN');
  }
  const { data, error } = await (await sb()).auth.signInWithPassword({ email: email.trim(), password });
  if (error) fail('BAD_LOGIN');
  return { email: data.user.email, id: data.user.id };
}
export async function signOut() {
  if (DEMO) { sessionStorage.removeItem(DSESS); return; }
  await (await sb()).auth.signOut();
}
export async function resetPassword(email) {
  if (DEMO) { await delay(400); return; }
  const { error } = await (await sb()).auth.resetPasswordForEmail(email.trim(), { redirectTo: location.origin + location.pathname });
  if (error) fail('NETWORK');
}
export async function updatePassword(pw) {
  if (DEMO) return;
  const { error } = await (await sb()).auth.updateUser({ password: pw });
  if (error) fail('NETWORK');
}
export async function onPasswordRecovery(cb) {
  if (DEMO) return;
  (await sb()).auth.onAuthStateChange((evt) => { if (evt === 'PASSWORD_RECOVERY') cb(); });
}
export async function getStaffProfile(session) {
  if (DEMO) return { full_name: session.name, role: session.role };
  const { data, error } = await (await sb()).from('staff').select('full_name, role').eq('user_id', session.id).maybeSingle();
  if (error || !data) return null;   // signed in, but not on the staff allow-list
  return data;
}
export async function listAppointments(fromIso, toIso) {
  if (DEMO) { await delay(150); return dRows().filter((r) => r.appt_date >= fromIso && r.appt_date <= toIso); }
  const { data, error } = await (await sb()).from('appointments').select('*').gte('appt_date', fromIso).lte('appt_date', toIso).order('appt_date').order('appt_time').limit(5000);
  if (error) fail(code(error));
  return data;
}
export async function createAppointment(row, staffId) {
  if (DEMO) {
    await delay(250);
    const rows = dRows();
    const r = Object.assign({ id: crypto.randomUUID(), code: Math.random().toString(36).slice(2, 8).toUpperCase(), created_at: new Date().toISOString(), updated_at: new Date().toISOString(), status: 'booked', created_by: staffId }, row);
    dCapacityCheck(rows, r); rows.push(r); dSave(rows, { type: 'INSERT', row: r }); if (r.status === 'checked_in') dRefreshQueue(r.location_id); return r;
  }
  const { data, error } = await (await sb()).from('appointments').insert(Object.assign({}, row, { created_by: staffId })).select().single();
  if (error) fail(code(error));
  return data;
}
export async function updateAppointment(id, patch, staffId) {
  if (DEMO) {
    await delay(200);
    const rows = dRows(), i = rows.findIndex((r) => r.id === id); if (i < 0) fail('NETWORK');
    const r = Object.assign({}, rows[i], patch, { updated_at: new Date().toISOString(), updated_by: staffId });
    const old = rows[i]; const moved = old.location_id !== r.location_id || old.appt_date !== r.appt_date || old.appt_time !== r.appt_time || old.status === 'cancelled';
    if (moved) dCapacityCheck(rows, r);
    rows[i] = r; dSave(rows, { type: 'UPDATE', row: r });
    if (old.status !== r.status) { if (r.status === 'room_ready') dEnqueue(r.id, null, 'room'); if (old.status === 'checked_in' || r.status === 'checked_in') dRefreshQueue(r.location_id); }
    return dRows().find((x) => x.id === id);
  }
  const { data, error } = await (await sb()).from('appointments').update(Object.assign({}, patch, { updated_by: staffId })).eq('id', id).select().single();
  if (error) fail(code(error));
  return data;
}
export async function updateLocation(id, patch) {
  if (DEMO) { const l = dLocs().map((x) => x.id === id ? Object.assign({}, x, patch) : x); localStorage.setItem(DLOC, JSON.stringify(l)); return; }
  const { error } = await (await sb()).from('locations').update(patch).eq('id', id);
  if (error) fail(code(error));
}
export async function allLocations() {
  if (DEMO) return dLocs();
  const { data, error } = await (await sb()).from('locations').select('*').order('sort');
  if (error) fail(code(error));
  return data;
}
// Live updates. cb({type:'INSERT'|'UPDATE', row}). Returns an unsubscribe function.
export async function subscribe(cb) {
  if (DEMO) {
    const h = (e) => cb(e.data); bc && bc.addEventListener('message', h);
    return () => bc && bc.removeEventListener('message', h);
  }
  const c = await sb();
  const ch = c.channel('appointments-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'appointments' }, (p) => cb({ table: 'appointments', type: p.eventType, row: p.new }))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'walkin_requests' }, (p) => cb({ table: 'walkin_requests', type: p.eventType, row: p.new }))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'sms_messages' }, (p) => cb({ table: 'sms_messages', type: p.eventType, row: p.new }))
    .subscribe();
  return () => c.removeChannel(ch);
}
export function resetDemo() { localStorage.removeItem(DKEY); localStorage.removeItem(DLOC); localStorage.removeItem(DWALK); localStorage.removeItem(DAUDIT); localStorage.removeItem(DSMS); }
export { parseIso };

// ───────────────────────── KIOSK (public, no login) ─────────────────────────
const DWALK = 'orfanos_demo_walkins_v1', DAUDIT = 'orfanos_demo_audit_v1';
const jget = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
export const normName = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
function dLog(loc, actor, event, ref) {
  const a = jget(DAUDIT, []); a.unshift({ id: Date.now() + Math.random(), at: new Date().toISOString(), location_id: loc, actor, event, ref: ref || '—' });
  localStorage.setItem(DAUDIT, JSON.stringify(a.slice(0, 300))); if (bc) bc.postMessage({ table: 'kiosk_audit', type: 'INSERT', row: a[0] });
}
const todayIso = () => iso(new Date());
const maskRow = (a) => ({ id: a.id, code: a.code, child_first: a.child_first, appt_time: a.appt_time, reason: a.reason, status: a.status, patient_status: a.patient_status,
  phone_last4: String(a.phone || '').replace(/\D/g, '').slice(-4), email_masked: a.email && a.email.includes('@') ? a.email[0] + '•••@' + a.email.split('@')[1] : '',
  emergency_name: a.emergency_name ? a.emergency_name.split(' ')[0] + ' ' + ((a.emergency_name.split(' ')[1] || ' ')[0]) + '.' : '', emergency_rel: a.emergency_rel || '',
  insurance: a.insurance || '', member_last4: String(a.member_id || '').slice(-4), arrived: ['checked_in', 'room_ready', 'with_provider', 'completed'].includes(a.status) });
function dVerify(id, last, dob) {
  const rows = dRows(), i = rows.findIndex((a) => a.id === id && a.appt_date === todayIso() && a.source !== 'block' && a.status !== 'cancelled' && normName(a.child_last) === normName(last) && a.child_dob === dob);
  if (i < 0) fail('NOT_FOUND'); return { rows, i };
}
const addFlag = (a, f) => { a.kiosk_flags = Array.from(new Set((a.kiosk_flags || []).concat(f))); };

export async function kioskFind(locId, last, dob) {
  if (DEMO) {
    await delay(500);
    const fails = jget(DAUDIT, []).filter((e) => e.location_id === locId && e.event === 'Appointment lookup failed' && Date.now() - new Date(e.at) < 300e3).length;
    if (fails >= 12) fail('LOCKED');
    const hits = dRows().filter((a) => a.location_id === locId && a.appt_date === todayIso() && a.source !== 'block' && !['cancelled', 'no_show'].includes(a.status) && normName(a.child_last) === normName(last) && a.child_dob === dob)
      .sort((x, y) => x.appt_time.localeCompare(y.appt_time)).map(maskRow);
    dLog(locId, 'Kiosk', hits.length ? 'Appointment found and verified' : 'Appointment lookup failed');
    return hits;
  }
  const { data, error } = await (await sb()).rpc('kiosk_find', { p_location: locId, p_last: last, p_dob: dob });
  if (error) fail(String(error.message).includes('LOCKED') ? 'LOCKED' : code(error));
  return data || [];
}
export async function kioskUpdate(id, last, dob, patch) {
  if (DEMO) {
    await delay(350);
    const { rows, i } = dVerify(id, last, dob), a = rows[i];
    if (patch.phone || patch.email) { if (patch.phone) a.phone = patch.phone; if (patch.email) a.email = patch.email; addFlag(a, 'Contact info updated'); dLog(a.location_id, 'Kiosk', 'Family updated contact information', a.code); }
    if (patch.emergency_name) { a.emergency_name = patch.emergency_name; a.emergency_rel = patch.emergency_rel; a.emergency_phone = patch.emergency_phone; addFlag(a, 'Emergency contact updated'); dLog(a.location_id, 'Kiosk', 'Family updated emergency contact', a.code); }
    dSave(rows, { table: 'appointments', type: 'UPDATE', row: a }); return;
  }
  const { error } = await (await sb()).rpc('kiosk_update', { p_id: id, p_last: last, p_dob: dob, p: patch });
  if (error) fail(code(error));
}
export async function kioskCheckIn(id, last, dob, ack) {
  if (DEMO) {
    await delay(600);
    const { rows, i } = dVerify(id, last, dob), a = rows[i];
    if (a.status !== 'booked') { dLog(a.location_id, 'Kiosk', 'Repeat check-in attempt', a.code); return 'ALREADY'; }
    a.status = 'checked_in'; a.arrived_at = new Date().toISOString(); a.npp_ack_at = a.arrived_at; addFlag(a, 'Checked in at kiosk');
    dSave(rows, { table: 'appointments', type: 'UPDATE', row: a }); dLog(a.location_id, 'Kiosk', 'Patient checked in', a.code); dRefreshQueue(a.location_id); return 'OK';
  }
  const { data, error } = await (await sb()).rpc('kiosk_check_in', { p_id: id, p_last: last, p_dob: dob, p_ack: !!ack });
  if (error) fail(code(error));
  return data;
}
export async function kioskWalkin(p) {
  if (DEMO) {
    await delay(600);
    const w = Object.assign({ id: Date.now(), code: 'W-' + Math.random().toString(36).slice(2, 7).toUpperCase(), created_at: new Date().toISOString(), state: 'pending', npp_ack: true }, p, { is_returning: !!p.returning });
    delete w.returning; const all = jget(DWALK, []); all.push(w); localStorage.setItem(DWALK, JSON.stringify(all));
    w.sms_opt_in = !!p.sms_opt_in; localStorage.setItem(DWALK, JSON.stringify(all));
    if (bc) bc.postMessage({ table: 'walkin_requests', type: 'INSERT', row: w }); dLog(p.location_id, 'Kiosk', 'Walk-in request submitted', w.code); if (w.sms_opt_in) dEnqueue(null, w.id, 'walkin_received'); return w.code;
  }
  const { data, error } = await (await sb()).rpc('kiosk_walkin', { p: p });
  if (error) fail(String(error.message).includes('LOCKED') ? 'LOCKED' : code(error));
  return data;
}
export async function kioskEvent(locId, event) {
  try {
    if (DEMO) { dLog(locId, 'Kiosk', event); return; }
    await (await sb()).rpc('kiosk_event', { p_location: locId, p_event: event });
  } catch (e) {}
}
// demo-only helper for the kiosk "Demo guide"
export function demoTodayPatients(locId) {
  if (!DEMO) return [];
  return dRows().filter((a) => a.appt_date === todayIso() && a.location_id === locId && a.source !== 'block' && a.status !== 'cancelled' && a.child_dob)
    .map((a) => ({ name: a.child_first + ' ' + a.child_last, dob: a.child_dob, time: a.appt_time, arrived: a.status !== 'booked' }));
}

// ───────────────────────── STAFF: check-in desk ─────────────────────────
export async function listWalkins(fromIso) {
  if (DEMO) return jget(DWALK, []).filter((w) => w.created_at.slice(0, 10) >= fromIso);
  const { data, error } = await (await sb()).from('walkin_requests').select('*').gte('created_at', fromIso + 'T00:00:00').order('created_at');
  if (error) fail(code(error));
  return data;
}
export async function updateWalkin(id, patch, staffId) {
  const full = Object.assign({}, patch, { handled_by: staffId === 'demo' ? null : staffId, handled_at: new Date().toISOString() });
  if (DEMO) {
    const all = jget(DWALK, []), w = all.find((x) => x.id === id), oldState = w.state; Object.assign(w, full); localStorage.setItem(DWALK, JSON.stringify(all));
    if (w.sms_opt_in && oldState !== w.state) {
      if (w.state === 'accepted') {
        let time = '—';
        if (w.appointment_id) { const rows = dRows(), a = rows.find((x) => x.id === w.appointment_id); if (a) { Object.assign(a, { sms_opt_in: true, sms_opt_in_at: new Date().toISOString(), sms_phone: e164(w.phone), sms_lang: w.preferred_language || 'en' }); dSave(rows, { table: 'appointments', type: 'UPDATE', row: a }); time = fmtT(toMin(a.appt_time)); } }
        dEnqueue(null, w.id, 'walkin_accepted', { time }); if (w.appointment_id) dRefreshQueue(w.location_id);
      } else if (w.state === 'declined') dEnqueue(null, w.id, 'walkin_declined');
    }
    if (bc) bc.postMessage({ table: 'walkin_requests', type: 'UPDATE', row: w }); return w;
  }
  const { data, error } = await (await sb()).from('walkin_requests').update(full).eq('id', id).select().single();
  if (error) fail(code(error));
  return data;
}
export async function listAudit() {
  if (DEMO) return jget(DAUDIT, []);
  const { data, error } = await (await sb()).from('kiosk_audit').select('*').order('at', { ascending: false }).limit(300);
  if (error) fail(code(error));
  return data;
}
export async function staffLog(locId, event, ref) {
  try {
    if (DEMO) { dLog(locId, 'Staff', event, ref); return; }
    await (await sb()).from('kiosk_audit').insert({ location_id: locId, actor: 'Staff', event: event, ref: ref || '—' });
  } catch (e) {}
}

// ───────────────────────── TEXT MESSAGES ─────────────────────────
const DSMS = 'orfanos_demo_sms_v1';
function dEnqueue(apptId, walkinId, kind, params, by) {
  let ph, lang, loc, car = false;
  if (apptId) { const a = dRows().find((x) => x.id === apptId); if (!a || !a.sms_opt_in) return null; ph = e164(a.sms_phone || a.phone); lang = a.sms_lang || 'en'; loc = a.location_id; car = !!a.wait_in_car; }
  else { const w = jget(DWALK, []).find((x) => x.id === walkinId); if (!w || !w.sms_opt_in) return null; ph = e164(w.phone); lang = w.preferred_language || 'en'; loc = w.location_id; }
  if (!ph) return null;
  const L = dLocs().find((l) => l.id === loc) || {};
  const m = { id: Date.now() + Math.floor(Math.random() * 1000), created_at: new Date().toISOString(), location_id: loc, appointment_id: apptId, walkin_id: walkinId, to_phone: ph, lang, kind,
    body: smsText(kind, lang, Object.assign({ clinic: L.area || '', car }, params || {})), status: 'demo', created_by: by || null };
  const all = jget(DSMS, []); all.push(m); localStorage.setItem(DSMS, JSON.stringify(all.slice(-500)));
  if (bc) bc.postMessage({ table: 'sms_messages', type: 'INSERT', row: m });
  return m.id;
}
function dRefreshQueue(loc) {
  const today = todayIso(), rows = dRows();
  const waiting = rows.filter((x) => x.location_id === loc && x.appt_date === today && x.status === 'checked_in' && x.arrived_at).sort((a, b) => a.arrived_at.localeCompare(b.arrived_at));
  let changed = false;
  waiting.forEach((a, idx) => {
    if (!a.sms_opt_in || a.sms_last_ahead === idx) return;
    if (idx === 0) { dEnqueue(a.id, null, 'next'); a.sms_last_ahead = 0; a.sms_last_pos_at = new Date().toISOString(); changed = true; return; }
    const sent = jget(DSMS, []).filter((m) => m.appointment_id === a.id && m.kind === 'position').length;
    if (sent < 3 && (a.sms_last_ahead == null || idx < a.sms_last_ahead) && (!a.sms_last_pos_at || Date.now() - new Date(a.sms_last_pos_at) > 600e3)) {
      dEnqueue(a.id, null, 'position', { ahead: idx }); a.sms_last_ahead = idx; a.sms_last_pos_at = new Date().toISOString(); changed = true;
    }
  });
  if (changed) dSave(rows);
}
export async function kioskSmsOptIn(id, last, dob, phone, car, lang) {
  if (DEMO) {
    await delay(400);
    const { rows, i } = dVerify(id, last, dob), a = rows[i], ph = e164(phone || a.phone);
    if (!ph) fail('BAD_INPUT');
    Object.assign(a, { sms_opt_in: true, sms_opt_in_at: new Date().toISOString(), sms_phone: ph, sms_lang: lang === 'es' ? 'es' : 'en', wait_in_car: !!car, sms_last_ahead: null });
    dSave(rows, { table: 'appointments', type: 'UPDATE', row: a });
    dEnqueue(a.id, null, 'welcome'); if (car) dEnqueue(a.id, null, 'car'); dRefreshQueue(a.location_id);
    dLog(a.location_id, 'Kiosk', 'Family opted in to text updates', a.code); return ph.slice(-4);
  }
  const { data, error } = await (await sb()).rpc('kiosk_sms_opt_in', { p_id: id, p_last: last, p_dob: dob, p_phone: phone || null, p_car: !!car, p_lang: lang });
  if (error) fail(code(error));
  return data;
}
export async function listSms(fromIso) {
  if (DEMO) return jget(DSMS, []).filter((m) => m.created_at.slice(0, 10) >= fromIso);
  const { data, error } = await (await sb()).from('sms_messages').select('*').gte('created_at', fromIso + 'T00:00:00').order('created_at', { ascending: false }).limit(1000);
  if (error) fail(code(error));
  return data;
}
export async function staffSms(apptId, kind, staffId) {
  if (DEMO) {
    await delay(250);
    const a = dRows().find((x) => x.id === apptId); if (!a || !a.sms_opt_in) fail('NOT_OPTED_IN');
    const mid = dEnqueue(apptId, null, kind, {}, staffId); dLog(a.location_id, 'Staff', 'Sent text: ' + kind, a.code); return mid;
  }
  const { data, error } = await (await sb()).rpc('staff_sms', { p_appt: apptId, p_kind: kind });
  if (error) fail(String(error.message).includes('NOT_OPTED_IN') ? 'NOT_OPTED_IN' : String(error.message).includes('OPTED_OUT') ? 'OPTED_OUT' : code(error));
  return data;
}
export async function staffSmsDelay(locId, minutes, staffId) {
  if (DEMO) {
    await delay(300);
    let n = 0; dRows().filter((a) => a.location_id === locId && a.appt_date === todayIso() && ['checked_in', 'room_ready'].includes(a.status) && a.sms_opt_in)
      .forEach((a) => { if (dEnqueue(a.id, null, 'delay', { minutes }, staffId)) n++; });
    dLog(locId, 'Staff', 'Sent running-late text to ' + n + ' families'); return n;
  }
  const { data, error } = await (await sb()).rpc('staff_sms_delay', { p_location: locId, p_minutes: minutes });
  if (error) fail(code(error));
  return data;
}

// ───────────────────────── WEBSITE CONTENT + STAFF ACCOUNTS ─────────────────────────
const DPROV = 'orfanos_demo_providers_v1', DSET = 'orfanos_demo_settings_v1', DSTAFF = 'orfanos_demo_staff_v1';
export const DEFAULT_PROVIDERS = [
  { id: 'p1', full_name: 'G. Athanasi Orfanos, M.D.', title_en: 'Doctor of Medicine', title_es: 'Doctor en Medicina', sort: 1, active: true },
  { id: 'p2', full_name: 'Ricardo Ochoa, M.D.', title_en: 'Doctor of Medicine', title_es: 'Doctor en Medicina', sort: 2, active: true },
  { id: 'p3', full_name: 'Juan Saucedo, FNP', title_en: 'Family Nurse Practitioner', title_es: 'Enfermero Practicante Familiar', sort: 3, active: true },
  { id: 'p4', full_name: 'Homero De Leon, FNP', title_en: 'Family Nurse Practitioner', title_es: 'Enfermero Practicante Familiar', sort: 4, active: true }
];
export async function getProviders(includeHidden) {
  if (DEMO) return jget(DPROV, DEFAULT_PROVIDERS).filter((p) => includeHidden || p.active).sort((a, b) => a.sort - b.sort);
  try {
    let qy = (await sb()).from('providers').select('*').order('sort');
    if (!includeHidden) qy = qy.eq('active', true);
    const { data, error } = await qy;
    if (error) throw error;
    return data;
  } catch (e) { if (includeHidden) fail(code(e)); return DEFAULT_PROVIDERS; }
}
export async function saveProvider(p) {
  const row = { full_name: p.full_name, title_en: p.title_en, title_es: p.title_es, sort: +p.sort || 0, active: !!p.active };
  if (DEMO) {
    const all = jget(DPROV, DEFAULT_PROVIDERS); const i = all.findIndex((x) => x.id === p.id);
    if (i >= 0) all[i] = Object.assign({}, all[i], row); else all.push(Object.assign({ id: 'p' + Date.now() }, row));
    localStorage.setItem(DPROV, JSON.stringify(all)); return;
  }
  const c = await sb();
  const { error } = p.id ? await c.from('providers').update(row).eq('id', p.id) : await c.from('providers').insert(row);
  if (error) fail(code(error));
}
export async function deleteProvider(id) {
  if (DEMO) { localStorage.setItem(DPROV, JSON.stringify(jget(DPROV, DEFAULT_PROVIDERS).filter((x) => x.id !== id))); return; }
  const c = await sb();
  const { data: row } = await c.from('providers').select('photo_path').eq('id', id).maybeSingle();
  const { error } = await c.from('providers').delete().eq('id', id);
  if (error) fail(code(error));
  if (row && row.photo_path) await c.storage.from('provider-photos').remove([row.photo_path]);
}
export async function getSetting(key, dflt) {
  if (DEMO) return jget(DSET, {})[key] || dflt;
  try { const { data } = await (await sb()).from('site_settings').select('value').eq('key', key).maybeSingle(); return (data && data.value) || dflt; } catch (e) { return dflt; }
}
export async function saveSetting(key, value) {
  if (DEMO) { const all = jget(DSET, {}); all[key] = value; localStorage.setItem(DSET, JSON.stringify(all)); return; }
  const { error } = await (await sb()).from('site_settings').upsert({ key, value, updated_at: new Date().toISOString() });
  if (error) fail(code(error));
}
// Staff logins (admins only). Real mode calls the "staff-admin" Edge Function.
export async function staffAdmin(action, payload) {
  if (DEMO) {
    await delay(300);
    const list = jget(DSTAFF, [{ id: 'demo', full_name: 'Front Desk (demo)', email: 'demo@orfanos.test', role: 'admin', created_at: new Date().toISOString(), last_sign_in_at: new Date().toISOString() },
      { id: 's2', full_name: 'Maria Lopez', email: 'maria@example.com', role: 'staff', created_at: new Date(Date.now() - 864e5 * 30).toISOString(), last_sign_in_at: new Date(Date.now() - 864e5 * 2).toISOString() }]);
    const save = () => localStorage.setItem(DSTAFF, JSON.stringify(list));
    const t = list.find((x) => x.id === (payload && payload.user_id));
    if (action === 'list') return list.map((x) => Object.assign({}, x, { me: x.id === 'demo' }));
    if (action === 'create') { if (list.some((x) => x.email === payload.email.toLowerCase())) fail('EMAIL_TAKEN'); list.push({ id: 's' + Date.now(), full_name: payload.full_name, email: payload.email.toLowerCase(), role: payload.role, created_at: new Date().toISOString(), last_sign_in_at: null }); save(); return; }
    if (!t) fail('NOT_FOUND');
    if (action === 'update') { if (t.role === 'admin' && payload.role === 'staff' && list.filter((x) => x.role === 'admin').length <= 1) fail('LAST_ADMIN'); Object.assign(t, payload.full_name ? { full_name: payload.full_name } : {}, payload.role ? { role: payload.role } : {}); save(); return; }
    if (action === 'password') return;
    if (action === 'delete') { if (t.id === 'demo') fail('SELF'); list.splice(list.indexOf(t), 1); save(); return; }
    return;
  }
  const c = await sb(), body = Object.assign({ action }, payload || {});
  // send the signed-in staff member's token explicitly; if it was stale, refresh once and retry
  const call = async () => { const { data: { session } } = await c.auth.getSession();
    return c.functions.invoke('staff-admin', { body, headers: session ? { Authorization: 'Bearer ' + session.access_token } : {} }); };
  let { data, error } = await call();
  if (error && error.context && error.context.status === 401) { await c.auth.refreshSession(); ({ data, error } = await call()); }
  if (error) {
    const st = error.context && error.context.status;
    let k = st === 401 ? 'NOT_SIGNED_IN' : st === 404 ? 'NO_FUNCTION' : st ? 'SERVER' : 'NETWORK';
    try { k = (await error.context.json()).error || k; } catch (e) {}
    fail(k);
  }
  return action === 'list' ? data.staff : data;
}

// ───────────────────────── CLINICS (admins) ─────────────────────────
export async function createLocation(row) {
  if (DEMO) {
    const all = dLocs().slice(); if (all.some((l) => l.id === row.id)) fail('EXISTS');
    all.push(Object.assign({ slot_minutes: 30, capacity: 1, booking_days: 14, active: true, sort: all.length + 1 }, row)); localStorage.setItem(DLOC, JSON.stringify(all)); return;
  }
  const { error } = await (await sb()).from('locations').insert(row);
  if (error) fail(/duplicate|unique/i.test(error.message) ? 'EXISTS' : code(error));
}
export async function deleteLocation(id) {
  if (DEMO) {
    if (dRows().some((a) => a.location_id === id) || jget(DWALK, []).some((w) => w.location_id === id)) fail('IN_USE');
    localStorage.setItem(DLOC, JSON.stringify(dLocs().filter((l) => l.id !== id))); return;
  }
  const { error } = await (await sb()).from('locations').delete().eq('id', id);
  if (error) fail(/foreign key|violates/i.test(error.message) ? 'IN_USE' : code(error));
}

// ───────────────────────── DOCTOR PHOTOS (admins) ─────────────────────────
// Square-crops and shrinks a photo in the browser before upload (keeps files small).
export function squarePhoto(file, size) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type)) { reject(Object.assign(new Error('BAD_FILE'), { code: 'BAD_FILE' })); return; }
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const s = Math.min(img.naturalWidth, img.naturalHeight), c = document.createElement('canvas'); c.width = c.height = size;
      const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, size, size);
      // bias the crop slightly upward so faces aren't cut off in tall portraits
      const sx = (img.naturalWidth - s) / 2, sy = Math.max(0, (img.naturalHeight - s) * 0.25);
      ctx.drawImage(img, sx, sy, s, s, 0, 0, size, size); URL.revokeObjectURL(url);
      c.toBlob((b) => b ? resolve(b) : reject(Object.assign(new Error('BAD_FILE'), { code: 'BAD_FILE' })), 'image/jpeg', 0.86);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(Object.assign(new Error('BAD_FILE'), { code: 'BAD_FILE' })); };
    img.src = url;
  });
}
export async function uploadProviderPhoto(p, file) {
  if (!p.id) fail('SAVE_FIRST');
  if (DEMO) {
    const blob = await squarePhoto(file, 360);
    const dataUrl = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
    const all = jget(DPROV, DEFAULT_PROVIDERS).map((x) => x.id === p.id ? Object.assign({}, x, { photo_url: dataUrl, photo_path: 'demo' }) : x);
    try { localStorage.setItem(DPROV, JSON.stringify(all)); } catch (e) { fail('TOO_BIG'); }
    return dataUrl;
  }
  const blob = await squarePhoto(file, 800), c = await sb(), path = p.id + '/' + Date.now() + '.jpg';
  const { error } = await c.storage.from('provider-photos').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false });
  if (error) fail(code(error));
  const url = c.storage.from('provider-photos').getPublicUrl(path).data.publicUrl;
  const { error: e2 } = await c.from('providers').update({ photo_url: url, photo_path: path }).eq('id', p.id);
  if (e2) { await c.storage.from('provider-photos').remove([path]); fail(code(e2)); }
  if (p.photo_path) await c.storage.from('provider-photos').remove([p.photo_path]);
  return url;
}
export async function removeProviderPhoto(p) {
  if (DEMO) { localStorage.setItem(DPROV, JSON.stringify(jget(DPROV, DEFAULT_PROVIDERS).map((x) => x.id === p.id ? Object.assign({}, x, { photo_url: null, photo_path: null }) : x))); return; }
  const c = await sb();
  const { error } = await c.from('providers').update({ photo_url: null, photo_path: null }).eq('id', p.id);
  if (error) fail(code(error));
  if (p.photo_path) await c.storage.from('provider-photos').remove([p.photo_path]);
}
