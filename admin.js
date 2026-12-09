// Staff portal — Orfanos Pediatrics
import { h, render } from 'preact';
import { useState, useEffect, useMemo, useRef, useCallback } from 'preact/hooks';
import { html } from 'htm/preact';
import * as api from './api.js';
import { ADMIN_IDLE_MINUTES, MAIN_PHONE } from './config.js';
import { iso, parseIso, addDays, toMin, toTime, fmtT, daySlots, REASONS, reasonName, PLANS, insuranceName, RELATIONSHIPS, relationshipName, ageText, HAND_D, smsText, SMS_KIND_LABEL } from './shared.js';

const STATUS = {
  booked: ['Booked', '#1B3A7A', '#E6EEFA'],
  checked_in: ['Checked in · waiting', '#0B4F8A', '#D8EBFA'],
  room_ready: ['Room ready', '#5B3A00', '#FFF0CC'],
  with_provider: ['With provider', '#4A2A8A', '#ECE5FB'],
  completed: ['Completed', '#2F5A06', '#E3F3C6'],
  no_show: ['No-show', '#8A1C1C', '#FDECEC'],
  cancelled: ['Cancelled', '#5C5A4E', '#EEECE4']
};
const SOURCE = { website: 'Online', phone: 'Phone', walk_in: 'Walk-in', staff: 'Staff', block: 'Blocked' };
const longDate = (d) => d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
const shortDate = (s) => parseIso(s).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const fullName = (a, b) => [a, b].filter(Boolean).join(' ');
const isPatient = (a) => a.source !== 'block';
const active = (a) => a.status !== 'cancelled';
const ARRIVED = ['checked_in', 'room_ready', 'with_provider', 'completed'];
const SMS_ST = { sent: ['Sent', '#2F5A06', '#E3F3C6'], failed: ['Failed', '#8A1C1C', '#FDECEC'], queued: ['Sending…', '#5C5A4E', '#EEECE4'], skipped: ['Not sent', '#5C5A4E', '#EEECE4'], demo: ['Logged (demo)', '#3D4A0A', '#EEF4C8'] };
const SmsBadge = ({ m }) => { const x = SMS_ST[m.status] || SMS_ST.queued; return html`<span class="badge" title=${m.error || ''} style=${{ color: x[1], background: x[2] }}>${x[0]}</span>`; };
const last4 = (p) => p ? '•••-' + String(p).replace(/\D/g, '').slice(-4) : '';
const clock = (ts) => ts ? new Date(ts).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '—';

const Mark = ({ size = 40 }) => html`<svg viewBox="0 0 400 400" width=${size} height=${size} aria-hidden="true"><circle cx="200" cy="200" r="185" fill="#C8DA2E"></circle><path d=${HAND_D} fill="#1B3A7A" transform="translate(92 70) scale(1.25) rotate(-12 100 140)"></path><path d=${HAND_D} fill="#5AA9E6" transform="translate(170 140) scale(.95) rotate(22 100 140) translate(200 0) scale(-1 1)"></path></svg>`;
const Icon = ({ d, size = 18, stroke = 'currentColor', w = 2 }) => html`<svg width=${size} height=${size} viewBox="0 0 24 24" fill="none" stroke=${stroke} stroke-width=${w} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${d}></path></svg>`;
const I = {
  cal: 'M3 9h18M8 3v4M16 3v4M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  plus: 'M12 5v14M5 12h14', x: 'M18 6L6 18M6 6l12 12', left: 'M15 18l-6-6 6-6', right: 'M9 18l6-6-6-6',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3', out: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  phone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z',
  globe: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20',
  walk: 'M13 4a1 1 0 1 0 2 0 1 1 0 0 0-2 0M7 21l3-4 2 1 1 3M10 17l1-6 3 2 3 1M11 11l-3 1-1 3',
  block: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM4.9 4.9l14.2 14.2', download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
  sms: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2zM8 9h8M8 13h5',
  car: 'M5 17h14M6 17v2M18 17v2M3 13l2-6a2 2 0 0 1 2-1.4h10A2 2 0 0 1 19 7l2 6v4H3zM7 13h.01M17 13h.01',
  grid: 'M3 4h18v17H3zM3 9h18M8 2v4M16 2v4M8 13h2M14 13h2M8 17h2M14 17h2',
  globe2: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18',
  users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  key: 'M21 2l-2 2m-7.6 7.6a5.5 5.5 0 1 1-7.8 7.8 5.5 5.5 0 0 1 7.8-7.8zM15.5 7.5l3 3L22 7l-3-3',
  print: 'M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z',
  up: 'M18 15l-6-6-6 6', down: 'M6 9l6 6 6-6', trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6',
  door: 'M3 21h18M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M14 12h.01',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4'
};
const srcIcon = (s) => s === 'website' ? I.globe : s === 'phone' ? I.phone : s === 'walk_in' ? I.walk : s === 'block' ? I.block : I.plus;

function Badge({ status }) {
  const s = STATUS[status] || STATUS.booked;
  return html`<span class="badge" style=${{ color: s[1], background: s[2] }}>${s[0]}</span>`;
}

// ───────────────────────────── LOGIN ─────────────────────────────
function Login({ onIn, recovery, onRecovered }) {
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [mode, setMode] = useState(recovery ? 'newpw' : 'login'), [msg, setMsg] = useState('');
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setMsg('');
    if (mode === 'reset') { setBusy(true); try { await api.resetPassword(email); setMsg('If that email belongs to a staff account, a reset link is on its way.'); } catch (x) { setErr('Could not send the reset email. Try again.'); } setBusy(false); return; }
    if (mode === 'newpw') { if (pw.length < 10) { setErr('Use at least 10 characters.'); return; } setBusy(true); try { await api.updatePassword(pw); setMsg('Password updated. You can sign in now.'); setMode('login'); onRecovered && onRecovered(); } catch (x) { setErr('Could not update the password.'); } setBusy(false); return; }
    if (!email || !pw) { setErr('Enter your email and password.'); return; }
    setBusy(true);
    try { const s = await api.signIn(email, pw); onIn(s); } catch (x) { setErr(x.code === 'BAD_LOGIN' ? 'That email and password don’t match a staff account.' : 'Can’t reach the server. Check your connection and try again.'); setBusy(false); }
  };
  return html`
  <div class="login">
    <div class="login-art">
      <svg viewBox="0 0 400 400" aria-hidden="true" class="login-hand"><path d=${HAND_D} fill="#FFFFFF" transform="translate(92 70) scale(1.25) rotate(-12 100 140)"></path></svg>
      <div style="position:relative;display:flex;align-items:center;gap:12px"><${Mark} size=${48} /><div class="d" style="line-height:1"><div style="font-size:22px;font-weight:800;color:#fff">Orfanos</div><div style="font-size:12px;font-weight:700;letter-spacing:.26em;color:#C8DA2E;margin-top:4px">PEDIATRICS</div></div></div>
      <div style="position:relative">
        <div style="font-size:14px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:#C8DA2E">Staff portal</div>
        <h1 class="d" style="margin:14px 0 0;font-size:clamp(44px,5vw,76px);line-height:.95;letter-spacing:-.045em;color:#fff">Every appointment,<br/><span style="color:#C8DA2E">one place.</span></h1>
      </div>
      <div style="position:relative;font-size:14px;color:#8C9AB8">Authorized staff only.</div>
    </div>
    <div class="login-form-wrap">
      <form class="login-form" onSubmit=${submit} style="animation:fade .6s cubic-bezier(.22,1,.36,1) both">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:26px;color:#1B3A7A"><${Icon} d=${I.lock} size=${20} /><span style="font-size:14px;font-weight:700;letter-spacing:.08em;text-transform:uppercase">Secure sign-in</span></div>
        <h2 class="d" style="margin:0 0 6px;font-size:34px;letter-spacing:-.03em">${mode === 'reset' ? 'Reset password' : mode === 'newpw' ? 'Choose a new password' : 'Welcome back'}</h2>
        <p style="margin:0 0 26px;color:#4A5468;font-size:15px">${mode === 'reset' ? 'We’ll email you a secure reset link.' : mode === 'newpw' ? 'At least 10 characters.' : 'Sign in to manage appointments.'}</p>
        ${api.DEMO && mode === 'login' ? html`<div class="note-demo"><strong>Demo mode.</strong> Sign in with <code>demo@orfanos.test</code> / <code>orfanos-demo</code>. Data is stored in this browser only until Supabase is connected.</div>` : null}
        ${mode !== 'newpw' ? html`<label class="lb" for="em">Email</label><input id="em" class="fi" type="email" autocomplete="username" value=${email} onInput=${(e) => setEmail(e.target.value)} />` : null}
        ${mode !== 'reset' ? html`<label class="lb" for="pw" style="margin-top:16px">${mode === 'newpw' ? 'New password' : 'Password'}</label>
        <div style="position:relative"><input id="pw" class="fi" type=${show ? 'text' : 'password'} autocomplete=${mode === 'newpw' ? 'new-password' : 'current-password'} value=${pw} onInput=${(e) => setPw(e.target.value)} style="padding-right:52px" />
        <button type="button" class="icon-btn" onClick=${() => setShow(!show)} aria-label=${show ? 'Hide password' : 'Show password'} style="position:absolute;right:4px;top:4px"><${Icon} d=${I.eye} /></button></div>` : null}
        ${err ? html`<div role="alert" class="alert">${err}</div>` : null}
        ${msg ? html`<div role="status" class="ok">${msg}</div>` : null}
        <button class="btn-primary lift" type="submit" disabled=${busy} style="width:100%;margin-top:22px;min-height:56px">${busy ? 'Please wait…' : mode === 'reset' ? 'Send reset link' : mode === 'newpw' ? 'Save password' : 'Sign in'}</button>
        <div style="margin-top:18px;text-align:center">${mode === 'login' ? html`<button type="button" class="link" onClick=${() => { setMode('reset'); setErr(''); }}>Forgot password?</button>` : html`<button type="button" class="link" onClick=${() => { setMode('login'); setErr(''); }}>Back to sign in</button>`}</div>
        <div style="margin-top:28px;text-align:center;font-size:13px"><a href="index.html" style="color:#4A5468">← Back to website</a></div>
      </form>
    </div>
  </div>`;
}

// ───────────────────────── NEW / EDIT FORM ─────────────────────────
const emptyForm = (pre) => Object.assign({ kind: 'phone', location_id: '', appt_date: iso(new Date()), appt_time: '', block_count: 1, patient_status: 'returning', reason: 'well', notes: '', child_first: '', child_last: '', child_dob: '', child_sex: '', insurance: '', member_id: '', allergies: '', guardian_first: '', guardian_last: '', relationship: '', phone: '', email: '', preferred_language: 'en', contact_pref: 'call', staff_notes: '' }, pre || {});
const fmtPhone = (v) => { const d = String(v).replace(/\D/g, '').slice(0, 10); return d.length > 6 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : d.length > 3 ? '(' + d.slice(0, 3) + ') ' + d.slice(3) : d; };

function SlotPicker({ locs, appts, form, set, ignoreId }) {
  const loc = locs.find((l) => l.id === form.location_id);
  const date = form.appt_date ? parseIso(form.appt_date) : null;
  if (!loc || !date) return html`<div class="muted-box">Choose a clinic and date to see open times.</div>`;
  const slots = daySlots(loc, date);
  if (!slots.length) return html`<div class="muted-box">${loc.city} · ${loc.area} is closed on this day.</div>`;
  const used = (m) => appts.filter((a) => a.id !== ignoreId && active(a) && a.location_id === loc.id && a.appt_date === form.appt_date && toMin(a.appt_time) === m).length;
  return html`<div class="slot-grid">${slots.map((m) => { const u = used(m), left = loc.capacity - u, sel = form.appt_time === toTime(m);
    return html`<button type="button" class=${'slot' + (sel ? ' sel' : '') + (left <= 0 ? ' full' : '')} disabled=${left <= 0 && !sel} onClick=${() => set({ appt_time: toTime(m) })}>
      <span>${fmtT(m)}</span><small>${left <= 0 ? 'Full' : loc.capacity > 1 ? left + ' open' : 'Open'}</small></button>`; })}</div>`;
}

function ApptForm({ locs, appts, initial, onClose, onSaved, staff, onCreated }) {
  const [f, setF] = useState(emptyForm(initial)); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const set = (p) => { setF((x) => Object.assign({}, x, p)); setErr(''); };
  const inp = (k) => (e) => set({ [k]: e.target.value });
  const block = f.kind === 'block';
  const save = async () => {
    if (!f.location_id || !f.appt_date || !f.appt_time) { setErr('Choose a clinic, date and time.'); return; }
    if (!block && (!f.child_first.trim() || !f.child_last.trim() || !f.guardian_first.trim() || f.phone.replace(/\D/g, '').length !== 10)) { setErr('Child’s name, parent’s first name and a 10-digit phone are required.'); return; }
    setBusy(true);
    try {
      const base = { source: block ? 'block' : f.kind, status: 'booked', location_id: f.location_id, appt_date: f.appt_date, staff_notes: f.staff_notes || null };
      if (block) {
        const loc = locs.find((l) => l.id === f.location_id), slots = daySlots(loc, parseIso(f.appt_date)), start = slots.indexOf(toMin(f.appt_time));
        const pick = slots.slice(start, start + Math.max(1, +f.block_count || 1));
        for (const m of pick) await api.createAppointment(Object.assign({}, base, { appt_time: toTime(m), notes: f.notes || 'Blocked' }), staff.id);
      } else {
        const created = await api.createAppointment(Object.assign({}, base, f.kind === 'walk_in' && f.appt_date === iso(new Date()) ? { status: 'checked_in', arrived_at: new Date().toISOString() } : {}, { appt_time: f.appt_time, patient_status: f.patient_status, reason: f.reason, notes: f.notes, child_first: f.child_first.trim(), child_last: f.child_last.trim(), child_dob: f.child_dob || null, child_sex: f.child_sex, insurance: f.insurance, member_id: f.member_id, allergies: f.allergies, guardian_first: f.guardian_first.trim(), guardian_last: f.guardian_last.trim(), relationship: f.relationship, phone: f.phone, email: f.email.trim(), preferred_language: f.preferred_language, contact_pref: f.contact_pref, guardian_attested: true }), staff.id);
        if (onCreated) await onCreated(created);
      }
      onSaved(block ? 'Time blocked' : 'Appointment booked for ' + f.child_first.trim());
    } catch (x) { setErr(x.code === 'SLOT_TAKEN' ? 'That time just filled up. Pick another time.' : x.code === 'NOT_ALLOWED' ? 'Your account isn’t allowed to do that.' : 'Couldn’t save. Check your connection and try again.'); setBusy(false); }
  };
  const loc = locs.find((l) => l.id === f.location_id);
  const maxBlock = loc && f.appt_time ? Math.max(1, daySlots(loc, parseIso(f.appt_date)).filter((m) => m >= toMin(f.appt_time)).length) : 1;
  return html`
  <div class="overlay" onClick=${(e) => e.target === e.currentTarget && onClose()}>
    <div class="modal" role="dialog" aria-modal="true" aria-label="New appointment">
      <div class="modal-head"><div><div class="eyebrow">Front desk</div><h2 class="d">New appointment</h2></div><button class="icon-btn" onClick=${onClose} aria-label="Close"><${Icon} d=${I.x} /></button></div>
      <div class="modal-body">
        <div class="seg">${[['phone', 'Phone call', I.phone], ['walk_in', 'Walk-in', I.walk], ['block', 'Block time', I.block]].map((k) => html`<button type="button" class=${f.kind === k[0] ? 'on' : ''} onClick=${() => set({ kind: k[0] })}><${Icon} d=${k[2]} size=${16} />${k[1]}</button>`)}</div>
        ${block ? html`<p class="hint">Blocked time is removed from online booking (lunch, meetings, provider out, holidays).</p>` : null}
        ${block && f.location_id && f.appt_date && loc && daySlots(loc, parseIso(f.appt_date)).length ? html`<button type="button" class="btn-ghost sm" style="margin-top:12px" onClick=${() => { const sl = daySlots(loc, parseIso(f.appt_date)); set({ appt_time: toTime(sl[0]), block_count: sl.length, notes: f.notes || 'Closed' }); }}>Block the whole day</button>` : null}
        <div class="grid2">
          <div><label class="lb">Clinic *</label><select class="fi" value=${f.location_id} onChange=${(e) => set({ location_id: e.target.value, appt_time: '' })}><option value="">Select…</option>${locs.filter((l) => l.active).map((l) => html`<option value=${l.id}>${l.city} · ${l.area}</option>`)}</select></div>
          <div><label class="lb">Date *</label><input class="fi" type="date" value=${f.appt_date} onInput=${(e) => set({ appt_date: e.target.value, appt_time: '' })} /></div>
        </div>
        <label class="lb" style="margin-top:16px">Time *</label>
        <${SlotPicker} locs=${locs} appts=${appts} form=${f} set=${set} />
        ${block ? html`<div class="grid2" style="margin-top:16px">
            <div><label class="lb">How many slots</label><input class="fi" type="number" min="1" max=${maxBlock} value=${f.block_count} onInput=${inp('block_count')} /></div>
            <div><label class="lb">Reason</label><input class="fi" value=${f.notes} onInput=${inp('notes')} placeholder="e.g. Lunch, Dr. out" /></div></div>`
        : html`
          <div class="section-title">Visit</div>
          <div class="grid2">
            <div><label class="lb">Patient</label><select class="fi" value=${f.patient_status} onChange=${inp('patient_status')}><option value="returning">Returning patient</option><option value="new">New patient</option></select></div>
            <div><label class="lb">Reason</label><select class="fi" value=${f.reason} onChange=${inp('reason')}>${REASONS.map((r) => html`<option value=${r[0]}>${r[1]}</option>`)}</select></div>
          </div>
          <label class="lb" style="margin-top:14px">Notes from family</label><textarea class="fi" rows="2" value=${f.notes} onInput=${inp('notes')}></textarea>
          <div class="section-title">Child</div>
          <div class="grid2">
            <div><label class="lb">First name *</label><input class="fi" value=${f.child_first} onInput=${inp('child_first')} /></div>
            <div><label class="lb">Last name *</label><input class="fi" value=${f.child_last} onInput=${inp('child_last')} /></div>
            <div><label class="lb">Date of birth</label><input class="fi" type="date" max=${iso(new Date())} value=${f.child_dob} onInput=${inp('child_dob')} /></div>
            <div><label class="lb">Sex</label><select class="fi" value=${f.child_sex} onChange=${inp('child_sex')}><option value="">—</option><option value="f">Female</option><option value="m">Male</option><option value="x">Prefer not to say</option></select></div>
            <div><label class="lb">Insurance</label><select class="fi" value=${f.insurance} onChange=${inp('insurance')}><option value="">—</option>${PLANS.map((p) => html`<option value=${p}>${p}</option>`)}<option value="other">Other plan</option><option value="self">No insurance / self-pay</option></select></div>
            <div><label class="lb">Member ID</label><input class="fi" value=${f.member_id} onInput=${inp('member_id')} /></div>
          </div>
          <label class="lb" style="margin-top:14px">Allergies / conditions</label><input class="fi" value=${f.allergies} onInput=${inp('allergies')} />
          <div class="section-title">Parent / guardian</div>
          <div class="grid2">
            <div><label class="lb">First name *</label><input class="fi" value=${f.guardian_first} onInput=${inp('guardian_first')} /></div>
            <div><label class="lb">Last name</label><input class="fi" value=${f.guardian_last} onInput=${inp('guardian_last')} /></div>
            <div><label class="lb">Phone *</label><input class="fi" type="tel" value=${f.phone} onInput=${(e) => set({ phone: fmtPhone(e.target.value) })} placeholder="(956) 555-0123" /></div>
            <div><label class="lb">Email</label><input class="fi" type="email" value=${f.email} onInput=${inp('email')} /></div>
            <div><label class="lb">Relationship</label><select class="fi" value=${f.relationship} onChange=${inp('relationship')}><option value="">—</option>${RELATIONSHIPS.map((r) => html`<option value=${r[0]}>${r[1]}</option>`)}</select></div>
            <div><label class="lb">Language</label><select class="fi" value=${f.preferred_language} onChange=${inp('preferred_language')}><option value="en">English</option><option value="es">Español</option></select></div>
          </div>`}
        <label class="lb" style="margin-top:16px">Internal staff note</label><input class="fi" value=${f.staff_notes} onInput=${inp('staff_notes')} placeholder="Only visible to staff" />
        ${err ? html`<div role="alert" class="alert">${err}</div>` : null}
      </div>
      <div class="modal-foot"><button class="btn-ghost" onClick=${onClose}>Cancel</button><button class="btn-primary lift" disabled=${busy} onClick=${save}>${busy ? 'Saving…' : block ? 'Block time' : 'Book appointment'}</button></div>
    </div>
  </div>`;
}

// ───────────────────────────── DRAWER ─────────────────────────────
function Drawer({ appt, locs, appts, onClose, onChanged, staff, sms }) {
  const [notes, setNotes] = useState(appt.staff_notes || ''); const [busy, setBusy] = useState(''); const [err, setErr] = useState('');
  const [resched, setResched] = useState(null); const [confirmCancel, setConfirmCancel] = useState(false);
  useEffect(() => { setNotes(appt.staff_notes || ''); setResched(null); setConfirmCancel(false); setErr(''); }, [appt.id]);
  const loc = locs.find((l) => l.id === appt.location_id) || {};
  const doUpdate = async (patch, label) => {
    setBusy(label); setErr('');
    try { await api.updateAppointment(appt.id, patch, staff.id); onChanged(label); setResched(null); setConfirmCancel(false); }
    catch (x) { setErr(x.code === 'SLOT_TAKEN' ? 'That time is full. Choose another.' : 'Couldn’t save. Try again.'); }
    setBusy('');
  };
  const block = !isPatient(appt);
  const Row = ({ k, v }) => v ? html`<div class="kv"><span>${k}</span><strong>${v}</strong></div>` : null;
  return html`
  <div class="overlay right" onClick=${(e) => e.target === e.currentTarget && onClose()}>
    <aside class="drawer" role="dialog" aria-modal="true" aria-label="Appointment details">
      <div class="drawer-head">
        <div style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start">
          <div><div class="eyebrow" style="color:#C8DA2E">${block ? 'Blocked time' : 'Appointment · #' + appt.code}</div>
          <h2 class="d" style="margin:8px 0 6px;font-size:32px;letter-spacing:-.03em;line-height:1.05">${block ? (appt.notes || 'Blocked') : fullName(appt.child_first, appt.child_last)}</h2>
          <div style="color:#B9C4DE;font-size:15px">${shortDate(appt.appt_date)} · ${fmtT(toMin(appt.appt_time))} · ${loc.city} ${loc.area}</div></div>
          <button class="icon-btn dark" onClick=${onClose} aria-label="Close"><${Icon} d=${I.x} /></button>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px"><${Badge} status=${appt.status} /><span class="badge" style="background:rgba(255,255,255,.1);color:#fff"><${Icon} d=${srcIcon(appt.source)} size=${13} /> ${SOURCE[appt.source]}</span>${appt.patient_status ? html`<span class="badge" style="background:rgba(200,218,46,.16);color:#C8DA2E">${appt.patient_status === 'new' ? 'New patient' : 'Returning'}</span>` : null}</div>
      </div>
      <div class="drawer-body">
        ${appt.status !== 'cancelled' ? html`<div class="actions">
          ${!block && appt.status === 'booked' ? html`<button class="act" disabled=${!!busy} onClick=${() => doUpdate({ status: 'checked_in', arrived_at: new Date().toISOString(), kiosk_flags: Array.from(new Set((appt.kiosk_flags || []).concat('Checked in by staff'))) }, 'Checked in')}>Check in</button>` : null}
          ${!block && appt.status === 'checked_in' ? html`<button class="act" disabled=${!!busy} onClick=${() => doUpdate({ status: 'room_ready' }, 'Room ready')}>Room ready</button>` : null}
          ${!block && (appt.status === 'checked_in' || appt.status === 'room_ready') ? html`<button class="act" disabled=${!!busy} onClick=${() => doUpdate({ status: 'with_provider' }, 'With provider')}>With provider</button>` : null}
          ${!block && appt.status !== 'completed' ? html`<button class="act lime" disabled=${!!busy} onClick=${() => doUpdate({ status: 'completed' }, 'Marked complete')}>Complete</button>` : null}
          ${!block && appt.status === 'booked' ? html`<button class="act" disabled=${!!busy} onClick=${() => doUpdate({ status: 'no_show' }, 'Marked no-show')}>No-show</button>` : null}
          ${appt.status !== 'booked' && !block ? html`<button class="act" disabled=${!!busy} onClick=${() => doUpdate({ status: 'booked' }, 'Reset to booked')}>Undo</button>` : null}
          <button class="act" disabled=${!!busy} onClick=${() => setResched({ location_id: appt.location_id, appt_date: appt.appt_date, appt_time: appt.appt_time })}>Reschedule</button>
          <button class="act danger" disabled=${!!busy} onClick=${() => setConfirmCancel(true)}>${block ? 'Remove block' : 'Cancel'}</button>
        </div>` : html`<div class="actions"><button class="act" disabled=${!!busy} onClick=${() => doUpdate({ status: 'booked' }, 'Restored')}>Restore appointment</button></div>`}
        ${confirmCancel ? html`<div class="confirm"><div><strong>${block ? 'Remove this block?' : 'Cancel this appointment?'}</strong><div style="font-size:14px;color:#6B3A00;margin-top:2px">The time opens up for online booking again. ${block ? '' : 'Let the family know.'}</div></div><div style="display:flex;gap:8px"><button class="act" onClick=${() => setConfirmCancel(false)}>Keep</button><button class="act danger solid" onClick=${() => doUpdate({ status: 'cancelled' }, block ? 'Block removed' : 'Appointment cancelled')}>Yes, ${block ? 'remove' : 'cancel'}</button></div></div>` : null}
        ${resched ? html`<div class="resched"><div class="section-title" style="margin-top:0">Reschedule</div>
          <div class="grid2"><div><label class="lb">Clinic</label><select class="fi" value=${resched.location_id} onChange=${(e) => setResched(Object.assign({}, resched, { location_id: e.target.value, appt_time: '' }))}>${locs.map((l) => html`<option value=${l.id}>${l.city} · ${l.area}</option>`)}</select></div>
          <div><label class="lb">Date</label><input class="fi" type="date" value=${resched.appt_date} onInput=${(e) => setResched(Object.assign({}, resched, { appt_date: e.target.value, appt_time: '' }))} /></div></div>
          <div style="margin-top:12px"><${SlotPicker} locs=${locs} appts=${appts} form=${resched} set=${(p) => setResched(Object.assign({}, resched, p))} ignoreId=${appt.id} /></div>
          <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="act" onClick=${() => setResched(null)}>Close</button><button class="act lime" disabled=${!resched.appt_time || !!busy} onClick=${() => doUpdate(resched, 'Rescheduled')}>Save new time</button></div></div>` : null}
        ${err ? html`<div role="alert" class="alert">${err}</div>` : null}
        ${block ? null : html`
          <div class="section-title">Visit</div>
          ${appt.arrived_at ? html`<div class="arrived"><strong>Arrived ${clock(appt.arrived_at)}</strong>${(appt.kiosk_flags || []).map((f) => html`<span class="flag">${f}</span>`)}${appt.npp_ack_at ? html`<span class="flag ok">Privacy notice received</span>` : null}</div>` : null}
          <${Row} k="Reason" v=${reasonName(appt.reason)} /><${Row} k="Clinic" v=${loc.address} /><${Row} k="Provider" v="First available" />
          ${appt.notes ? html`<div class="quote">${appt.notes}</div>` : null}
          <div class="section-title">Patient</div>
          <${Row} k="Name" v=${fullName(appt.child_first, appt.child_last)} />
          <${Row} k="Date of birth" v=${appt.child_dob ? parseIso(appt.child_dob).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) + ' · ' + ageText(appt.child_dob) : ''} />
          <${Row} k="Sex" v=${{ f: 'Female', m: 'Male', x: 'Prefer not to say' }[appt.child_sex]} />
          <${Row} k="Allergies / conditions" v=${appt.allergies} /><${Row} k="Previous pediatrician" v=${appt.prev_pediatrician} />
          <div class="section-title">Insurance</div>
          <${Row} k="Plan" v=${insuranceName(appt.insurance) || '—'} /><${Row} k="Member ID" v=${appt.member_id} />
          <div class="section-title">Parent / guardian</div>
          <${Row} k="Name" v=${fullName(appt.guardian_first, appt.guardian_last)} /><${Row} k="Relationship" v=${relationshipName(appt.relationship)} />
          ${appt.phone ? html`<div class="kv"><span>Phone</span><a href=${'tel:' + appt.phone.replace(/\D/g, '')}><strong>${appt.phone}</strong></a></div>` : null}
          ${appt.email ? html`<div class="kv"><span>Email</span><a href=${'mailto:' + appt.email}><strong>${appt.email}</strong></a></div>` : null}
          <${Row} k="Language" v=${appt.preferred_language === 'es' ? 'Español' : 'English'} /><${Row} k="Contact by" v=${{ text: 'Text', call: 'Call', email: 'Email' }[appt.contact_pref]} />
          ${appt.emergency_name ? html`<div class="section-title">Emergency contact</div><${Row} k="Name" v=${appt.emergency_name} /><${Row} k="Relationship" v=${appt.emergency_rel} />${appt.emergency_phone ? html`<div class="kv"><span>Phone</span><a href=${'tel:' + appt.emergency_phone.replace(/\D/g, '')}><strong>${appt.emergency_phone}</strong></a></div>` : null}<div class="section-title">Preferences</div>` : null}
          <${Row} k="Text reminders" v=${appt.sms_reminders ? 'Yes' : 'No'} /><${Row} k="Guardian confirmed" v=${appt.guardian_attested ? 'Yes' : ''} />`}
        ${block ? null : html`<div class="section-title">Text updates</div>
          ${appt.sms_opt_in ? html`<div class="smsrow"><span class="flag ok"><${Icon} d=${I.sms} size=${12} /> Texts on · ${last4(appt.sms_phone || appt.phone)}${appt.sms_lang === 'es' ? ' · Español' : ''}</span>${appt.wait_in_car ? html`<span class="flag"><${Icon} d=${I.car} size=${12} /> Waiting in car</span>` : null}</div>
            <div class="actions" style="margin-top:10px">${[['window', 'Text: come to front window'], ['room', 'Text: room ready'], ['next', 'Text: you’re next']].map((k) => html`<button class="act" disabled=${!!busy} onClick=${async () => { setBusy(k[0]); try { await api.staffSms(appt.id, k[0], staff.id); onChanged('Text queued'); } catch (x) { setErr(x.code === 'OPTED_OUT' ? 'This family replied STOP. Texts are off.' : 'Couldn’t send the text.'); } setBusy(''); }}>${k[1]}</button>`)}</div>`
          : html`<div class="sub">This family didn’t opt in to texts.</div>`}
          ${(sms || []).filter((m) => m.appointment_id === appt.id).length ? html`<div class="smslist">${(sms || []).filter((m) => m.appointment_id === appt.id).sort((a, b) => a.created_at.localeCompare(b.created_at)).map((m) => html`<div class="smsitem"><div class="smsmeta"><strong>${SMS_KIND_LABEL[m.kind] || m.kind}</strong> · ${clock(m.created_at)} <${SmsBadge} m=${m} /></div><div class="bubble">${m.body}</div></div>`)}</div>` : null}`}
        <div class="section-title">Staff notes</div>
        <textarea class="fi" rows="3" value=${notes} onInput=${(e) => setNotes(e.target.value)} placeholder="Visible to staff only"></textarea>
        <div style="display:flex;justify-content:flex-end;margin-top:8px"><button class="act" disabled=${notes === (appt.staff_notes || '') || !!busy} onClick=${() => doUpdate({ staff_notes: notes }, 'Note saved')}>Save note</button></div>
        <div class="meta">Booked ${new Date(appt.created_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} via ${SOURCE[appt.source]}${appt.updated_at && appt.updated_at !== appt.created_at ? ' · Updated ' + new Date(appt.updated_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''}</div>
      </div>
    </aside>
  </div>`;
}

// ───────────────────────────── SCHEDULE ─────────────────────────────
function Schedule({ locs, appts, date, setDate, locFilter, newIds, open, add, showCancelled }) {
  const d = parseIso(date), shown = locs.filter((l) => l.active && (locFilter === 'all' || l.id === locFilter));
  const dayAppts = appts.filter((a) => a.appt_date === date && (locFilter === 'all' || a.location_id === locFilter));
  const pts = dayAppts.filter((a) => active(a) && isPatient(a));
  const totalSlots = shown.reduce((s, l) => s + daySlots(l, d).length * l.capacity, 0);
  const usedSlots = dayAppts.filter(active).length;
  const times = [...new Set(shown.flatMap((l) => daySlots(l, d)))].sort((a, b) => a - b);
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes(), isToday = date === iso(new Date());
  const kpis = [['Patients', pts.length, '#0B1633', '#C8DA2E'], ['Booked online', pts.filter((a) => a.source === 'website').length, '#FFFFFF', '#0B1633'], ['Phone & walk-in', pts.filter((a) => a.source === 'phone' || a.source === 'walk_in').length, '#FFFFFF', '#0B1633'], ['New patients', pts.filter((a) => a.patient_status === 'new').length, '#FFFFFF', '#0B1633'], ['Open slots left', Math.max(0, totalSlots - usedSlots), '#D8EBFA', '#0B1633']];
  return html`
  <div>
    <div class="day-nav">
      <div style="display:flex;align-items:center;gap:8px">
        <button class="icon-btn" aria-label="Previous day" onClick=${() => setDate(iso(addDays(d, -1)))}><${Icon} d=${I.left} /></button>
        <button class="icon-btn" aria-label="Next day" onClick=${() => setDate(iso(addDays(d, 1)))}><${Icon} d=${I.right} /></button>
        <h2 class="d" style="margin:0 0 0 8px;font-size:clamp(26px,3vw,38px);letter-spacing:-.03em">${isToday ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'long' })}<span style="color:#8A8676;font-weight:600"> · ${d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}</span></h2>
      </div>
      <div style="display:flex;gap:8px;align-items:center" class="noprint"><button class="btn-ghost sm" onClick=${() => window.print()}><${Icon} d=${I.print} size=${16} /> Print</button>${!isToday ? html`<button class="btn-ghost sm" onClick=${() => setDate(iso(new Date()))}>Jump to today</button>` : null}<input class="fi" type="date" value=${date} onInput=${(e) => e.target.value && setDate(e.target.value)} style="width:auto;min-height:44px" aria-label="Pick date" /></div>
    </div>
    <div class="kpis">${kpis.map((k) => html`<div class="kpi" style=${{ background: k[2], color: k[3] }}><div class="kpi-n d">${k[1]}</div><div class="kpi-l">${k[0]}</div></div>`)}</div>
    ${!times.length ? html`<div class="empty"><div class="d" style="font-size:28px;font-weight:800">All clinics closed</div><div style="color:#4A5468;margin-top:6px">${shown.length === 1 ? shown[0].city + ' · ' + shown[0].area + ' is' : 'Every clinic is'} closed on this day.</div></div>` : html`
    <div class="sched-wrap">
      <table class="sched">
        <thead><tr><th style="width:96px"></th>${shown.map((l) => html`<th><div class="d" style="font-size:18px;font-weight:800">${l.city}</div><div style="font-weight:500;color:#4A5468;font-size:13px">${l.area}</div></th>`)}</tr></thead>
        <tbody>${times.map((m) => html`<tr class=${isToday && m <= nowMin && nowMin < m + 30 ? 'now' : ''}>
          <td class="t">${fmtT(m)}</td>
          ${shown.map((l) => { const open_ = daySlots(l, d).includes(m); const here = dayAppts.filter((a) => a.location_id === l.id && toMin(a.appt_time) === m && (showCancelled || active(a))); const left = l.capacity - here.filter(active).length;
            return html`<td class=${open_ ? '' : 'closed'}>
              ${here.map((a) => html`<button class=${'chip st-' + a.status + (isPatient(a) ? '' : ' blk') + (newIds.has(a.id) ? ' is-new' : '')} onClick=${() => open(a)}>
                ${isPatient(a) ? html`<span class="chip-top"><strong>${fullName(a.child_first, a.child_last)}</strong>${newIds.has(a.id) ? html`<em>NEW</em>` : null}</span><span class="chip-sub"><${Icon} d=${srcIcon(a.source)} size=${12} /> ${reasonName(a.reason)}${a.child_dob ? ' · ' + ageText(a.child_dob) : ''}${a.patient_status === 'new' ? ' · New' : ''}</span>` : html`<span class="chip-top"><${Icon} d=${I.block} size=${13} /> <strong>${a.notes || 'Blocked'}</strong></span>`}
              </button>`)}
              ${open_ && left > 0 ? html`<button class="add" onClick=${() => add({ location_id: l.id, appt_date: date, appt_time: toTime(m) })} aria-label=${'Add at ' + fmtT(m) + ' ' + l.city}><${Icon} d=${I.plus} size=${14} /> ${here.length ? 'Add' : 'Open'}</button>` : null}
            </td>`; })}
        </tr>`)}</tbody>
      </table>
    </div>`}
  </div>`;
}

// ───────────────────────────── LIST ─────────────────────────────
function List({ locs, appts, locFilter, search, newIds, open }) {
  const t = iso(new Date());
  const [from, setFrom] = useState(t), [to, setTo] = useState(iso(addDays(new Date(), 30))), [st, setSt] = useState('active'), [src, setSrc] = useState('all');
  const q = search.trim().toLowerCase();
  const rows = appts.filter((a) => isPatient(a) && a.appt_date >= from && a.appt_date <= to && (locFilter === 'all' || a.location_id === locFilter)
    && (st === 'all' || (st === 'active' ? active(a) : a.status === st)) && (src === 'all' || a.source === src)
    && (!q || [a.child_first, a.child_last, a.guardian_first, a.guardian_last, a.phone, a.email, a.code, a.member_id].join(' ').toLowerCase().includes(q)))
    .sort((a, b) => (a.appt_date + a.appt_time).localeCompare(b.appt_date + b.appt_time));
  const locName = (id) => { const l = locs.find((x) => x.id === id); return l ? l.city + ' · ' + l.area : id; };
  const csv = () => {
    const cols = ['code', 'appt_date', 'appt_time', 'location', 'status', 'source', 'patient_status', 'reason', 'child_first', 'child_last', 'child_dob', 'insurance', 'member_id', 'guardian_first', 'guardian_last', 'relationship', 'phone', 'email', 'preferred_language', 'notes', 'staff_notes', 'created_at'];
    const esc = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const body = [cols.join(',')].concat(rows.map((a) => cols.map((c) => esc(c === 'location' ? locName(a.location_id) : c === 'reason' ? reasonName(a.reason) : a[c])).join(','))).join('\n');
    const url = URL.createObjectURL(new Blob([body], { type: 'text/csv' })); const el = document.createElement('a'); el.href = url; el.download = 'orfanos-appointments-' + from + '-to-' + to + '.csv'; el.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return html`
  <div>
    <div class="list-head">
      <h2 class="d" style="margin:0;font-size:clamp(26px,3vw,38px);letter-spacing:-.03em">Appointments <span style="color:#8A8676;font-weight:600">· ${rows.length}</span></h2>
      <button class="btn-ghost sm" onClick=${csv} disabled=${!rows.length}><${Icon} d=${I.download} size=${16} /> Export CSV</button>
    </div>
    <div class="filters">
      <div><label class="lb">From</label><input class="fi" type="date" value=${from} onInput=${(e) => setFrom(e.target.value)} /></div>
      <div><label class="lb">To</label><input class="fi" type="date" value=${to} onInput=${(e) => setTo(e.target.value)} /></div>
      <div><label class="lb">Status</label><select class="fi" value=${st} onChange=${(e) => setSt(e.target.value)}><option value="active">All active</option><option value="all">Everything</option>${Object.keys(STATUS).map((k) => html`<option value=${k}>${STATUS[k][0]}</option>`)}</select></div>
      <div><label class="lb">Booked via</label><select class="fi" value=${src} onChange=${(e) => setSrc(e.target.value)}><option value="all">Any</option><option value="website">Online</option><option value="phone">Phone</option><option value="walk_in">Walk-in</option></select></div>
    </div>
    <div class="table-wrap">
      <table class="tbl">
        <thead><tr><th>When</th><th>Patient</th><th>Clinic</th><th>Reason</th><th>Guardian</th><th>Via</th><th>Status</th></tr></thead>
        <tbody>${rows.length ? rows.map((a) => html`<tr onClick=${() => open(a)} class=${newIds.has(a.id) ? 'is-new' : ''} tabindex="0" onKeyDown=${(e) => e.key === 'Enter' && open(a)}>
          <td><strong>${shortDate(a.appt_date)}</strong><div class="sub">${fmtT(toMin(a.appt_time))}</div></td>
          <td><strong>${fullName(a.child_first, a.child_last)}</strong>${newIds.has(a.id) ? html` <em class="newtag">NEW</em>` : null}<div class="sub">${a.child_dob ? ageText(a.child_dob) : ''}${a.patient_status === 'new' ? ' · New patient' : ''}</div></td>
          <td>${locName(a.location_id)}</td><td>${reasonName(a.reason)}</td>
          <td>${fullName(a.guardian_first, a.guardian_last)}<div class="sub">${a.phone || ''}</div></td>
          <td><span class="via"><${Icon} d=${srcIcon(a.source)} size=${14} /> ${SOURCE[a.source]}</span></td>
          <td><${Badge} status=${a.status} /></td></tr>`) : html`<tr><td colspan="7" style="text-align:center;padding:48px;color:#4A5468">No appointments match these filters.</td></tr>`}</tbody>
      </table>
    </div>
  </div>`;
}

// ───────────────────────────── SETTINGS ─────────────────────────────
function Settings({ locs, reload, toast, isAdmin }) {
  const mk = (l) => ({ capacity: l.capacity, booking_days: l.booking_days, active: l.active, phone: l.phone || '', slot_minutes: l.slot_minutes || 30, hours: JSON.parse(JSON.stringify(l.hours || [[], [], [], [], [], [], []])) });
  const [draft, setDraft] = useState(() => Object.fromEntries(locs.map((l) => [l.id, mk(l)])));
  const [open, setOpen] = useState(locs[0] && locs[0].id), [adding, setAdding] = useState(null), [rmLoc, setRmLoc] = useState(null), [busy, setBusy] = useState(false);
  useEffect(() => { const miss = locs.filter((l) => !draft[l.id]); if (miss.length) setDraft(Object.assign({}, draft, Object.fromEntries(miss.map((l) => [l.id, mk(l)])))); if (!locs.some((l) => l.id === open) && locs[0]) setOpen(locs[0].id); }, [locs]);
  const slug = (x) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  const createClinic = async () => {
    const a = adding, id = slug(a.city + '-' + a.area);
    if (!a.city.trim() || !a.area.trim() || !a.address.trim()) return;
    setBusy(true);
    try {
      const WD = [[480, 1020]];
      await api.createLocation({ id, city: a.city.trim(), area: a.area.trim(), address: a.address.trim(), phone: a.phone.trim() || null, hours: [[], WD, WD, WD, WD, WD, []], slot_minutes: 30, capacity: 1, booking_days: 14, active: false, sort: Math.max(0, ...locs.map((l) => l.sort || 0)) + 1 });
      toast(a.city + ' · ' + a.area + ' added. Set its hours, then turn on online bookings.'); setAdding(null); await reload(); setOpen(id);
    } catch (x) { toast(x.code === 'EXISTS' ? 'A clinic with that name already exists.' : 'Couldn’t add the clinic (admins only).', true); }
    setBusy(false);
  };
  const removeClinic = async (l) => {
    setBusy(true);
    try { await api.deleteLocation(l.id); toast(l.city + ' · ' + l.area + ' removed'); setRmLoc(null); await reload(); }
    catch (x) { toast(x.code === 'IN_USE' ? 'This clinic has appointment history, so it can’t be deleted. Turn off “Accept online bookings” instead. That hides it from the website and kiosk.' : 'Couldn’t remove the clinic.', true); setRmLoc(null); }
    setBusy(false);
  };
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const TIMES = []; for (let m = 300; m <= 1380; m += 30) TIMES.push(m);
  const set = (id, k, v) => setDraft(Object.assign({}, draft, { [id]: Object.assign({}, draft[id], { [k]: v }) }));
  const setHours = (id, day, ranges) => { const h = draft[id].hours.slice(); h[day] = ranges; set(id, 'hours', h); };
  const valid = (h) => h.every((rs) => rs.every((r) => r[0] < r[1]) && (rs.length < 2 || rs[0][1] <= rs[1][0]));
  const save = async (id) => {
    const d = draft[id];
    if (!valid(d.hours)) { toast('Check the hours: closing must be after opening, and the second shift after the first.', true); return; }
    try { await api.updateLocation(id, { capacity: +d.capacity, booking_days: +d.booking_days, active: !!d.active, phone: d.phone, hours: d.hours }); toast('Clinic settings saved'); reload(); }
    catch (x) { toast('Couldn’t save settings', true); }
  };
  const copyWeekdays = (id) => { const h = draft[id].hours.slice(), mon = JSON.parse(JSON.stringify(h[1])); for (let i = 2; i <= 5; i++) h[i] = JSON.parse(JSON.stringify(mon)); set(id, 'hours', h); };
  const sel = (v, on) => html`<select class="fi tsel" value=${v} onChange=${(e) => on(+e.target.value)}>${TIMES.map((m) => html`<option value=${m}>${fmtT(m)}</option>`)}</select>`;
  return html`<div>
    <h2 class="d" style="margin:0 0 6px;font-size:clamp(26px,3vw,38px);letter-spacing:-.03em">Clinic settings</h2>
    <p style="margin:0 0 24px;color:#4A5468;max-width:700px">Hours here control the website’s booking times, the kiosk and the schedule. “Patients per time slot” is how many families can book the same time (roughly, providers seeing patients at once).</p>
    <div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;align-items:center;margin-bottom:16px"><div class="pills">${locs.map((l) => html`<button class=${open === l.id ? 'on' : ''} onClick=${() => setOpen(l.id)}>${l.city} · ${l.area}${l.active ? '' : ' (off)'}</button>`)}</div>
      ${isAdmin ? html`<button class="btn-primary sm lift" onClick=${() => setAdding({ city: '', area: '', address: '', phone: '' })}><${Icon} d=${I.plus} size=${16} /> Add clinic</button>` : null}</div>
    ${locs.filter((l) => l.id === open && draft[l.id]).map((l) => { const d = draft[l.id]; return html`<div class="set-card" style="max-width:920px">
      <div class="d" style="font-size:26px;font-weight:800">${l.city} · ${l.area}</div><div style="color:#4A5468;font-size:14px;margin:2px 0 18px">${l.address}</div>
      <div class="grid2" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr))">
        <div><label class="lb">Patients per time slot</label><input class="fi" type="number" min="1" max="20" value=${d.capacity} onInput=${(e) => set(l.id, 'capacity', e.target.value)} /></div>
        <div><label class="lb">Book up to (days ahead)</label><input class="fi" type="number" min="1" max="120" value=${d.booking_days} onInput=${(e) => set(l.id, 'booking_days', e.target.value)} /></div>
        <div><label class="lb">Clinic phone</label><input class="fi" value=${d.phone} onInput=${(e) => set(l.id, 'phone', e.target.value)} placeholder=${MAIN_PHONE} /></div>
      </div>
      <label style="display:flex;gap:10px;align-items:center;margin-top:16px;font-weight:600;cursor:pointer"><input type="checkbox" checked=${d.active} onChange=${() => set(l.id, 'active', !d.active)} style="width:20px;height:20px;accent-color:#1B3A7A" /> Accept online bookings (also shows this clinic on the website and kiosk)</label>
      <div class="list-head" style="margin:26px 0 8px"><div class="section-title" style="margin:0">Opening hours</div><button class="link" onClick=${() => copyWeekdays(l.id)}>Copy Monday to Tue–Fri</button></div>
      <div class="hours">${DAYS.map((name, di) => { const rs = d.hours[di] || []; const isOpen = rs.length > 0; return html`<div class="hrow">
        <label class="hday"><input type="checkbox" checked=${isOpen} onChange=${() => setHours(l.id, di, isOpen ? [] : [[480, 1200]])} /><span>${name}</span></label>
        ${isOpen ? html`<div class="hranges">${rs.map((r, ri) => html`<span class="hrange">${sel(r[0], (v) => { const c = rs.map((x) => x.slice()); c[ri][0] = v; setHours(l.id, di, c); })}<span>to</span>${sel(r[1], (v) => { const c = rs.map((x) => x.slice()); c[ri][1] = v; setHours(l.id, di, c); })}${ri === 1 ? html`<button class="link" onClick=${() => setHours(l.id, di, [rs[0]])}>remove</button>` : null}</span>`)}
          ${rs.length === 1 ? html`<button class="link" onClick=${() => setHours(l.id, di, [rs[0], [Math.min(rs[0][1] + 120, 1320), Math.min(rs[0][1] + 300, 1380)]])}>+ second shift (e.g. evening)</button>` : null}</div>` : html`<span class="sub">Closed</span>`}
      </div>`; })}</div>
      <p class="hint">Already-booked appointments aren’t moved when you change hours. Check the Day schedule for anything outside the new hours.</p>
      <div style="display:flex;gap:10px;margin-top:18px"><button class="btn-primary sm lift" onClick=${() => save(l.id)}>Save ${l.city} · ${l.area}</button><button class="btn-ghost sm" onClick=${() => setDraft(Object.assign({}, draft, { [l.id]: mk(l) }))}>Undo changes</button>${isAdmin ? html`<button class="act danger" style="margin-left:auto" onClick=${() => setRmLoc(l)}>Remove clinic</button>` : null}</div>
    </div>`; })}
    ${api.DEMO ? html`<div class="note-demo" style="margin-top:28px">Demo mode: <button class="link" onClick=${() => { api.resetDemo(); location.reload(); }}>reset demo data</button></div>` : null}
    ${adding ? html`<div class="overlay" onClick=${(e) => e.target === e.currentTarget && setAdding(null)}><div class="modal" style="width:min(600px,100%)" role="dialog" aria-modal="true" aria-label="Add clinic">
      <div class="modal-head"><div><div class="eyebrow">New location</div><h2 class="d">Add a clinic</h2></div><button class="icon-btn" onClick=${() => setAdding(null)} aria-label="Close"><${Icon} d=${I.x} /></button></div>
      <div class="modal-body">
        <div class="grid2"><div><label class="lb">City</label><input class="fi" value=${adding.city} onInput=${(e) => setAdding(Object.assign({}, adding, { city: e.target.value }))} placeholder="McAllen" /></div>
          <div><label class="lb">Short name (street)</label><input class="fi" value=${adding.area} onInput=${(e) => setAdding(Object.assign({}, adding, { area: e.target.value }))} placeholder="N 10th St" /></div></div>
        <label class="lb" style="margin-top:14px">Full address</label><input class="fi" value=${adding.address} onInput=${(e) => setAdding(Object.assign({}, adding, { address: e.target.value }))} placeholder="1234 N 10th St, McAllen, TX 78501" />
        <label class="lb" style="margin-top:14px">Clinic phone (optional)</label><input class="fi" value=${adding.phone} onInput=${(e) => setAdding(Object.assign({}, adding, { phone: e.target.value }))} placeholder=${MAIN_PHONE} />
        <p class="hint">The new clinic starts with Mon–Fri 8 AM–5 PM hours and online booking <strong>off</strong>. Set its real hours on the next screen, then turn on “Accept online bookings.” Patients see it as “${adding.city || 'City'} · ${adding.area || 'Street'}.”</p>
      </div>
      <div class="modal-foot"><button class="btn-ghost" onClick=${() => setAdding(null)}>Cancel</button><button class="btn-primary lift" disabled=${busy || !adding.city.trim() || !adding.area.trim() || !adding.address.trim()} onClick=${createClinic}>${busy ? 'Adding…' : 'Add clinic'}</button></div></div></div>` : null}
    ${rmLoc ? html`<div class="overlay" onClick=${(e) => e.target === e.currentTarget && setRmLoc(null)}><div class="modal" style="width:min(500px,100%)" role="dialog" aria-modal="true" aria-label="Remove clinic">
      <div class="modal-head"><div><div class="eyebrow">Remove clinic</div><h2 class="d">Remove ${rmLoc.city} · ${rmLoc.area}?</h2></div></div>
      <div class="modal-body"><p style="margin:0;color:#4A5468">This only works for a clinic with no appointment history (for example, one added by mistake). For a clinic that’s closing, turn off <strong>Accept online bookings</strong> instead; it disappears from the website and kiosk but its records stay.</p></div>
      <div class="modal-foot"><button class="btn-ghost" onClick=${() => setRmLoc(null)}>Keep</button><button class="act danger solid" style="min-height:50px;padding:0 20px" disabled=${busy} onClick=${() => removeClinic(rmLoc)}>Remove</button></div></div></div>` : null}
  </div>`;
}

// ─────────────────────────── CHECK-IN DESK ───────────────────────────
function CheckIns({ locs, appts, walkins, locFilter, open, staff, reload, toast, acceptWalkin, sms }) {
  const [tab, setTab] = useState('in'), [audit, setAudit] = useState(null), [busy, setBusy] = useState(''), [late, setLate] = useState(null);
  const today = iso(new Date()), locName = (id) => { const l = locs.find((x) => x.id === id); return l ? l.city + ' · ' + l.area : id; };
  const A = appts.filter((a) => a.appt_date === today && isPatient(a) && a.status !== 'cancelled' && (locFilter === 'all' || a.location_id === locFilter));
  const arrived = A.filter((a) => ARRIVED.includes(a.status) || (a.status === 'no_show' && a.arrived_at)).sort((x, y) => String(x.arrived_at || x.appt_time).localeCompare(String(y.arrived_at || y.appt_time)));
  const notYet = A.filter((a) => a.status === 'booked').sort((x, y) => x.appt_time.localeCompare(y.appt_time));
  const W = walkins.filter((w) => w.created_at.slice(0, 10) === today && (locFilter === 'all' || w.location_id === locFilter));
  const pend = W.filter((w) => w.state === 'pending');
  const waitingAt = (a) => {
    if (a.status !== 'checked_in') return '—';
    const ahead = A.filter((x) => x.location_id === a.location_id && x.status === 'checked_in' && x.arrived_at && x.arrived_at < a.arrived_at).length;
    const n = 5 + ahead * 10; return 'about ' + n + '–' + (n + 5) + ' min';
  };
  useEffect(() => { if (tab === 'log') api.listAudit().then(setAudit).catch(() => setAudit([])); }, [tab, appts, walkins]);
  const setStatus = async (a, st) => {
    setBusy(a.id);
    try { const patch = { status: st }; if (st === 'checked_in' && !a.arrived_at) patch.arrived_at = new Date().toISOString(); await api.updateAppointment(a.id, patch, staff.id); api.staffLog(a.location_id, 'Status changed to ' + (STATUS[st] || [st])[0], a.code); toast('Status updated'); await reload(); }
    catch (x) { toast('Couldn’t update status', true); }
    setBusy('');
  };
  const deskIn = async (a) => { setBusy(a.id); try { await api.updateAppointment(a.id, { status: 'checked_in', arrived_at: new Date().toISOString(), kiosk_flags: Array.from(new Set((a.kiosk_flags || []).concat('Checked in by staff'))) }, staff.id); api.staffLog(a.location_id, 'Staff checked patient in', a.code); toast('Checked in ' + a.child_first); await reload(); } catch (x) { toast('Couldn’t check in', true); } setBusy(''); };
  const noShow = async (a) => { setBusy(a.id); try { await api.updateAppointment(a.id, { status: 'no_show' }, staff.id); api.staffLog(a.location_id, 'Marked no-show', a.code); toast('Marked no-show'); await reload(); } catch (x) { toast('Couldn’t update', true); } setBusy(''); };
  const decline = async (w) => { setBusy('w' + w.id); try { await api.updateWalkin(w.id, { state: 'declined' }, staff.id); api.staffLog(w.location_id, 'Walk-in request declined', w.code); toast('Walk-in declined'); await reload(); } catch (x) { toast('Couldn’t update', true); } setBusy(''); };
  const stats = [['Scheduled today', A.filter((a) => a.source !== 'walk_in').length], ['Checked in', arrived.filter((a) => a.status !== 'no_show').length], ['Waiting', A.filter((a) => a.status === 'checked_in').length], ['Walk-in requests', pend.length], ['Completed', A.filter((a) => a.status === 'completed').length]];
  const S = (sms || []).filter((m) => m.created_at.slice(0, 10) === today && (locFilter === 'all' || m.location_id === locFilter)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const tabs = [['in', 'Checked in (' + arrived.length + ')'], ['not', 'Not yet arrived (' + notYet.length + ')'], ['walk', 'Walk-in requests (' + pend.length + ')'], ['sms', 'Texts (' + S.length + ')'], ['log', 'Activity log']];
  const nameFor = (m) => { if (m.appointment_id) { const a = appts.find((x) => x.id === m.appointment_id); if (a) return fullName(a.child_first, a.child_last); } if (m.walkin_id) { const w = walkins.find((x) => x.id === m.walkin_id); if (w) return fullName(w.child_first, w.child_last) + ' (walk-in)'; } return '—'; };
  const sendWindow = async (a) => { setBusy('s' + a.id); try { await api.staffSms(a.id, 'window', staff.id); toast('Texted ' + a.child_first + '’s family: come to the front window'); } catch (x) { toast(x.code === 'OPTED_OUT' ? 'This family replied STOP — texts are off' : 'Couldn’t send text', true); } setBusy(''); };
  const sendLate = async () => { setBusy('late'); try { const n = await api.staffSmsDelay(late.loc, +late.min, staff.id); toast('Running-late text sent to ' + n + ' famil' + (n === 1 ? 'y' : 'ies')); setLate(null); } catch (x) { toast('Couldn’t send', true); } setBusy(''); };
  const lateCount = late ? A.filter((a) => a.location_id === late.loc && ['checked_in', 'room_ready'].includes(a.status) && a.sms_opt_in).length : 0;
  const statusOpts = ['checked_in', 'room_ready', 'with_provider', 'completed', 'no_show'];
  return html`<div>
    <div class="list-head"><div><h2 class="d" style="margin:0;font-size:clamp(26px,3vw,38px);letter-spacing:-.03em">Today’s check-ins</h2><div class="sub" style="font-size:14px">${new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })} · live from the waiting-room kiosk</div></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn-ghost sm" onClick=${() => setLate({ loc: locFilter !== 'all' ? locFilter : (locs.find((l) => l.active) || {}).id, min: 20 })}><${Icon} d=${I.sms} size=${16} /> Running late…</button><a class="btn-ghost sm" href="kiosk.html" target="_blank" rel="noopener"><${Icon} d=${I.door} size=${16} /> Open kiosk</a></div></div>
    ${late ? html`<div class="overlay" onClick=${(e) => e.target === e.currentTarget && setLate(null)}><div class="modal" style="width:min(560px,100%)" role="dialog" aria-modal="true" aria-label="Running late text">
      <div class="modal-head"><div><div class="eyebrow">Text everyone waiting</div><h2 class="d">Running late</h2></div><button class="icon-btn" onClick=${() => setLate(null)} aria-label="Close"><${Icon} d=${I.x} /></button></div>
      <div class="modal-body"><div class="grid2"><div><label class="lb">Clinic</label><select class="fi" value=${late.loc} onChange=${(e) => setLate(Object.assign({}, late, { loc: e.target.value }))}>${locs.filter((l) => l.active).map((l) => html`<option value=${l.id}>${l.city} · ${l.area}</option>`)}</select></div>
        <div><label class="lb">About how late?</label><select class="fi" value=${late.min} onChange=${(e) => setLate(Object.assign({}, late, { min: e.target.value }))}>${[10, 15, 20, 30, 45, 60, 90].map((m) => html`<option value=${m}>${m} minutes</option>`)}</select></div></div>
        <div class="section-title">Preview</div><div class="bubble">${smsText('delay', 'en', { minutes: late.min })}</div><div class="bubble es">${smsText('delay', 'es', { minutes: late.min })}</div>
        <p class="hint">Goes to <strong>${lateCount}</strong> famil${lateCount === 1 ? 'y' : 'ies'} who are checked in at this clinic and opted in to texts, each in their language.</p></div>
      <div class="modal-foot"><button class="btn-ghost" onClick=${() => setLate(null)}>Cancel</button><button class="btn-primary lift" disabled=${!lateCount || busy === 'late'} onClick=${sendLate}>${busy === 'late' ? 'Sending…' : 'Send text'}</button></div></div></div>` : null}
    <div class="kpis">${stats.map((k, i) => html`<div class="kpi" style=${{ background: i === 3 && k[1] ? '#C8DA2E' : i === 0 ? '#0B1633' : '#FFFFFF', color: i === 0 ? '#C8DA2E' : '#0B1633' }}><div class="kpi-n d">${k[1]}</div><div class="kpi-l">${k[0]}</div></div>`)}</div>
    <div class="tabs" role="tablist">${tabs.map((x) => html`<button role="tab" aria-selected=${tab === x[0]} class=${tab === x[0] ? 'on' : ''} onClick=${() => setTab(x[0])}>${x[1]}</button>`)}</div>
    <div class="table-wrap">
    ${tab === 'in' ? html`<table class="tbl"><thead><tr><th>Patient</th><th>Clinic</th><th>Appt</th><th>Arrived</th><th>Est. wait</th><th>Status</th><th>Texts</th><th>Notes</th></tr></thead><tbody>
      ${arrived.length ? arrived.map((a) => html`<tr onClick=${(e) => { if (!e.target.closest('select') && !e.target.closest('button')) open(a); }}><td><strong>${fullName(a.child_first, a.child_last)}</strong><div class="sub">${reasonName(a.reason)}${a.child_dob ? ' · ' + ageText(a.child_dob) : ''}</div></td><td>${locName(a.location_id)}</td><td>${fmtT(toMin(a.appt_time))}</td><td>${clock(a.arrived_at)}</td><td class="sub">${waitingAt(a)}</td>
        <td><select class="fi stsel" value=${a.status} disabled=${busy === a.id} onChange=${(e) => setStatus(a, e.target.value)} aria-label=${'Status for ' + a.child_first}>${statusOpts.map((s) => html`<option value=${s}>${STATUS[s][0]}</option>`)}</select></td>
        <td style="white-space:nowrap">${a.sms_opt_in ? html`<span class="flag ok" title=${last4(a.sms_phone || a.phone)}><${Icon} d=${I.sms} size=${12} /> On</span>${a.wait_in_car ? html`<span class="flag"><${Icon} d=${I.car} size=${12} /> Car</span>` : null}<br /><button class="act xs" disabled=${busy === 's' + a.id} onClick=${() => sendWindow(a)}>Text: front window</button>` : html`<span class="sub">—</span>`}</td>
        <td>${(a.kiosk_flags || []).length ? (a.kiosk_flags || []).map((f) => html`<span class="flag">${f}</span>`) : html`<span class="sub">—</span>`}</td></tr>`)
      : html`<tr><td colspan="8" class="emptyrow">No one has checked in yet today.</td></tr>`}</tbody></table>` : null}
    ${tab === 'not' ? html`<table class="tbl"><thead><tr><th>Patient</th><th>Clinic</th><th>Appt</th><th>Visit</th><th>Guardian</th><th>Actions</th></tr></thead><tbody>
      ${notYet.length ? notYet.map((a) => html`<tr onClick=${(e) => { if (!e.target.closest('button')) open(a); }}><td><strong>${fullName(a.child_first, a.child_last)}</strong>${a.patient_status === 'new' ? html`<div class="sub">New patient</div>` : null}</td><td>${locName(a.location_id)}</td><td>${fmtT(toMin(a.appt_time))}</td><td>${reasonName(a.reason)}</td><td>${fullName(a.guardian_first, a.guardian_last)}<div class="sub">${a.phone || ''}</div></td>
        <td style="white-space:nowrap"><button class="act lime" disabled=${busy === a.id} onClick=${() => deskIn(a)}>Check in at desk</button> <button class="act" disabled=${busy === a.id} onClick=${() => noShow(a)}>No-show</button></td></tr>`)
      : html`<tr><td colspan="6" class="emptyrow">Everyone scheduled today has arrived.</td></tr>`}</tbody></table>` : null}
    ${tab === 'walk' ? html`<table class="tbl"><thead><tr><th>Patient</th><th>Clinic</th><th>Guardian phone</th><th>Seen here before</th><th>Requested</th><th>Decision</th></tr></thead><tbody>
      ${W.length ? W.slice().reverse().map((w) => html`<tr class=${w.state === 'pending' ? 'is-new' : ''}><td><strong>${fullName(w.child_first, w.child_last)}</strong><div class="sub">#${w.code}${w.preferred_language === 'es' ? ' · Español' : ''}</div></td><td>${locName(w.location_id)}</td><td><a href=${'tel:' + String(w.phone).replace(/\D/g, '')}>${w.phone}</a></td><td>${w.is_returning ? 'Yes' : 'No, new patient'}</td><td>${clock(w.created_at)}</td>
        <td style="white-space:nowrap">${w.state === 'pending' ? html`<button class="act lime" disabled=${busy === 'w' + w.id} onClick=${() => acceptWalkin(w)}>Accept & schedule</button> <button class="act" disabled=${busy === 'w' + w.id} onClick=${() => decline(w)}>Decline</button>` : html`<span class=${'flag' + (w.state === 'accepted' ? ' ok' : '')}>${w.state === 'accepted' ? 'Accepted' : 'Declined'}</span>`}</td></tr>`)
      : html`<tr><td colspan="6" class="emptyrow">No walk-in requests today.</td></tr>`}</tbody></table>
      <p class="sub" style="padding:0 16px 14px">A walk-in request is not an appointment and does not replace clinical triage.</p>` : null}
    ${tab === 'sms' ? html`<table class="tbl"><thead><tr><th>Time</th><th>Family</th><th>To</th><th>Type</th><th>Message</th><th>Status</th></tr></thead><tbody>
      ${S.length ? S.map((m) => html`<tr style="cursor:default"><td>${clock(m.created_at)}</td><td><strong>${nameFor(m)}</strong></td><td class="sub">${last4(m.to_phone)}</td><td>${SMS_KIND_LABEL[m.kind] || m.kind}</td><td style="max-width:420px">${m.body}</td><td><${SmsBadge} m=${m} />${m.status === 'failed' && m.error ? html`<div class="sub">${m.error}</div>` : null}</td></tr>`)
      : html`<tr><td colspan="6" class="emptyrow">No texts sent today.</td></tr>`}</tbody></table>
      <p class="sub" style="padding:0 16px 14px">${api.DEMO ? 'Demo mode: texts are logged here but not sent. They go out for real once Twilio is connected.' : 'Texts never include the reason for the visit or a full name. Families can reply STOP at any time.'}</p>` : null}
    ${tab === 'log' ? html`<table class="tbl"><thead><tr><th>Time</th><th>Source</th><th>Event</th><th>Reference</th><th>Clinic</th></tr></thead><tbody>
      ${audit === null ? html`<tr><td colspan="5" class="emptyrow">Loading…</td></tr>` : audit.length ? audit.slice(0, 200).map((e) => html`<tr style="cursor:default"><td>${new Date(e.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</td><td>${e.actor}</td><td>${e.event}</td><td class="sub">${e.ref}</td><td class="sub">${e.location_id ? locName(e.location_id) : '—'}</td></tr>`) : html`<tr><td colspan="5" class="emptyrow">No activity yet.</td></tr>`}</tbody></table>
      <p class="sub" style="padding:0 16px 14px">The log uses confirmation codes only — never names, birth dates or contact details.</p>` : null}
    </div></div>`;
}

// ───────────────────────────── MONTH CALENDAR ─────────────────────────────
function MonthView({ locs, appts, locFilter, date, onPickDay }) {
  const [m, setM] = useState(() => { const d = parseIso(date); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const shown = locs.filter((l) => l.active && (locFilter === 'all' || l.id === locFilter));
  const first = new Date(m.getFullYear(), m.getMonth(), 1), start = addDays(first, -first.getDay());
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const weeks = days[35].getMonth() !== m.getMonth() ? 5 : 6;
  const today = iso(new Date());
  const byDay = {};
  appts.forEach((a) => { if (a.status === 'cancelled' || (locFilter !== 'all' && a.location_id !== locFilter)) return; (byDay[a.appt_date] = byDay[a.appt_date] || []).push(a); });
  const monthAppts = Object.keys(byDay).filter((k) => parseIso(k).getMonth() === m.getMonth() && parseIso(k).getFullYear() === m.getFullYear()).flatMap((k) => byDay[k]).filter(isPatient);
  return html`<div>
    <div class="day-nav">
      <div style="display:flex;align-items:center;gap:8px">
        <button class="icon-btn" aria-label="Previous month" onClick=${() => setM(new Date(m.getFullYear(), m.getMonth() - 1, 1))}><${Icon} d=${I.left} /></button>
        <button class="icon-btn" aria-label="Next month" onClick=${() => setM(new Date(m.getFullYear(), m.getMonth() + 1, 1))}><${Icon} d=${I.right} /></button>
        <h2 class="d" style="margin:0 0 0 8px;font-size:clamp(26px,3vw,38px);letter-spacing:-.03em">${m.toLocaleDateString('en-US', { month: 'long' })}<span style="color:#8A8676;font-weight:600"> ${m.getFullYear()}</span></h2>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="sub">${monthAppts.length} patient visits this month</span><button class="btn-ghost sm" onClick=${() => setM(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}>This month</button></div>
    </div>
    <div class="month">
      ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => html`<div class="mhead">${d}</div>`)}
      ${days.slice(0, weeks * 7).map((d) => {
        const k = iso(d), list = byDay[k] || [], pts = list.filter(isPatient), blocks = list.filter((a) => !isPatient(a)).length;
        const total = shown.reduce((s, l) => s + daySlots(l, d).length * l.capacity, 0), used = list.length, pct = total ? Math.min(100, Math.round(used / total * 100)) : 0;
        const other = d.getMonth() !== m.getMonth(), closed = !total;
        return html`<button class=${'mday' + (other ? ' other' : '') + (k === today ? ' today' : '') + (closed ? ' closed' : '')} onClick=${() => onPickDay(k)} aria-label=${d.toDateString() + ': ' + pts.length + ' patients'}>
          <span class="mnum">${d.getDate()}</span>
          ${closed ? html`<span class="mclosed">Closed</span>` : html`
            <span class="mcount d">${pts.length || ''}</span><span class="mlabel">${pts.length ? (pts.length === 1 ? 'patient' : 'patients') : ''}</span>
            <span class="mchips">${pts.filter((a) => a.source === 'website').length ? html`<i class="c-web">${pts.filter((a) => a.source === 'website').length} online</i>` : null}${pts.filter((a) => a.patient_status === 'new').length ? html`<i class="c-new">${pts.filter((a) => a.patient_status === 'new').length} new</i>` : null}${blocks ? html`<i class="c-blk">${blocks} blocked</i>` : null}</span>
            <span class="mbar" title=${pct + '% of slots booked'}><b style=${{ width: pct + '%', background: pct >= 90 ? '#E0573E' : pct >= 60 ? '#F2B233' : '#C8DA2E' }}></b></span>`}
        </button>`; })}
    </div>
    <div class="legend"><span><b style="background:#C8DA2E"></b>Plenty of room</span><span><b style="background:#F2B233"></b>Filling up</span><span><b style="background:#E0573E"></b>Almost full</span><span class="sub">Click a day to open its schedule.</span></div>
  </div>`;
}

// ───────────────────────────── STAFF ACCOUNTS ─────────────────────────────
const ERRMSG = { EMAIL_TAKEN: 'That email already has a login.', LAST_ADMIN: 'There must always be at least one admin.', SELF: 'You can’t remove your own login.', NOT_ADMIN: 'Only admins can manage staff logins.', BAD_INPUT: 'Check the fields. Passwords need at least 10 characters.', NETWORK: 'Couldn’t reach the server. Check your internet connection.', NOT_SIGNED_IN: 'Supabase didn’t accept your sign-in (error 401). Sign out, sign back in, and try again.', NO_FUNCTION: 'The staff-admin function isn’t deployed in Supabase (error 404).', SERVER: 'The staff-admin function hit an error. Check its Logs in Supabase.' };
const genPw = () => { const c = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'; const a = new Uint32Array(14); crypto.getRandomValues(a); return Array.from(a, (x) => c[x % c.length]).join('').replace(/(.{4})(.{4})(.{4})(.*)/, '$1-$2-$3$4'); };
function StaffAccounts({ toast }) {
  const [list, setList] = useState(null), [err, setErr] = useState(''), [adding, setAdding] = useState(null), [pwFor, setPwFor] = useState(null), [rm, setRm] = useState(null), [busy, setBusy] = useState(false);
  const load = async () => { try { setList(await api.staffAdmin('list')); setErr(''); } catch (x) { setErr(ERRMSG[x.code] || ERRMSG.NETWORK); setList([]); } };
  useEffect(() => { load(); }, []);
  const run = async (action, payload, msg) => { setBusy(true); try { await api.staffAdmin(action, payload); toast(msg); setAdding(null); setPwFor(null); setRm(null); await load(); } catch (x) { toast(ERRMSG[x.code] || 'Couldn’t save', true); } setBusy(false); };
  const ago = (t) => { if (!t) return 'Never'; const d = (Date.now() - new Date(t)) / 864e5; return d < 1 ? 'Today' : d < 2 ? 'Yesterday' : Math.floor(d) + ' days ago'; };
  return html`<div>
    <div class="list-head"><div><h2 class="d" style="margin:0;font-size:clamp(26px,3vw,38px);letter-spacing:-.03em">Staff logins</h2><div class="sub" style="font-size:14px">Who can sign in to this portal. Remove someone the day they leave.</div></div>
      <button class="btn-primary sm lift" onClick=${() => setAdding({ full_name: '', email: '', role: 'staff', password: genPw() })}><${Icon} d=${I.plus} size=${16} /> Add staff member</button></div>
    ${err ? html`<div class="alert">${err}</div>` : null}
    <div class="table-wrap"><table class="tbl"><thead><tr><th>Name</th><th>Email</th><th>Access</th><th>Last sign-in</th><th></th></tr></thead><tbody>
      ${list === null ? html`<tr><td colspan="5" class="emptyrow">Loading…</td></tr>` : list.map((u) => html`<tr style="cursor:default">
        <td><strong>${u.full_name}</strong>${u.me ? html` <span class="flag">You</span>` : null}</td><td>${u.email}</td>
        <td><select class="fi stsel" value=${u.role} disabled=${busy} onChange=${(e) => run('update', { user_id: u.id, role: e.target.value }, 'Access updated')}><option value="staff">Staff</option><option value="admin">Admin</option></select></td>
        <td class="sub">${ago(u.last_sign_in_at)}</td>
        <td style="white-space:nowrap;text-align:right"><button class="act" onClick=${() => setPwFor({ u, password: genPw() })}><${Icon} d=${I.key} size=${14} /> New password</button> ${u.me ? null : html`<button class="act danger" onClick=${() => setRm(u)}>Remove</button>`}</td></tr>`)}
    </tbody></table></div>
    <div class="note-demo" style="margin-top:18px"><strong>Staff</strong> can manage appointments, check-ins and texts. <strong>Admins</strong> can also manage staff logins, the website’s doctors and announcement, and clinic settings.</div>
    ${adding ? html`<div class="overlay" onClick=${(e) => e.target === e.currentTarget && setAdding(null)}><div class="modal" style="width:min(560px,100%)" role="dialog" aria-modal="true" aria-label="Add staff member">
      <div class="modal-head"><div><div class="eyebrow">New login</div><h2 class="d">Add staff member</h2></div><button class="icon-btn" onClick=${() => setAdding(null)} aria-label="Close"><${Icon} d=${I.x} /></button></div>
      <div class="modal-body">
        <label class="lb">Full name</label><input class="fi" value=${adding.full_name} onInput=${(e) => setAdding(Object.assign({}, adding, { full_name: e.target.value }))} />
        <label class="lb" style="margin-top:14px">Email (their username)</label><input class="fi" type="email" value=${adding.email} onInput=${(e) => setAdding(Object.assign({}, adding, { email: e.target.value }))} />
        <label class="lb" style="margin-top:14px">Temporary password</label><div style="display:flex;gap:8px"><input class="fi" value=${adding.password} onInput=${(e) => setAdding(Object.assign({}, adding, { password: e.target.value }))} /><button class="btn-ghost sm" onClick=${() => setAdding(Object.assign({}, adding, { password: genPw() }))}>New</button></div>
        <p class="hint">Give it to them in person (not by email or text). They can change it from the key icon at the bottom-left after signing in.</p>
        <label class="lb" style="margin-top:14px">Access</label><select class="fi" value=${adding.role} onChange=${(e) => setAdding(Object.assign({}, adding, { role: e.target.value }))}><option value="staff">Staff</option><option value="admin">Admin</option></select>
      </div>
      <div class="modal-foot"><button class="btn-ghost" onClick=${() => setAdding(null)}>Cancel</button><button class="btn-primary lift" disabled=${busy || !adding.full_name.trim() || !adding.email.includes('@') || adding.password.length < 10} onClick=${() => run('create', adding, 'Login created for ' + adding.full_name)}>${busy ? 'Creating…' : 'Create login'}</button></div></div></div>` : null}
    ${pwFor ? html`<div class="overlay" onClick=${(e) => e.target === e.currentTarget && setPwFor(null)}><div class="modal" style="width:min(520px,100%)" role="dialog" aria-modal="true" aria-label="Set new password">
      <div class="modal-head"><div><div class="eyebrow">${pwFor.u.full_name}</div><h2 class="d">Set a new password</h2></div><button class="icon-btn" onClick=${() => setPwFor(null)} aria-label="Close"><${Icon} d=${I.x} /></button></div>
      <div class="modal-body"><label class="lb">New temporary password</label><div style="display:flex;gap:8px"><input class="fi" value=${pwFor.password} onInput=${(e) => setPwFor(Object.assign({}, pwFor, { password: e.target.value }))} /><button class="btn-ghost sm" onClick=${() => setPwFor(Object.assign({}, pwFor, { password: genPw() }))}>New</button></div><p class="hint">Their old password stops working right away.</p></div>
      <div class="modal-foot"><button class="btn-ghost" onClick=${() => setPwFor(null)}>Cancel</button><button class="btn-primary lift" disabled=${busy || pwFor.password.length < 10} onClick=${() => run('password', { user_id: pwFor.u.id, password: pwFor.password }, 'Password updated')}>Save password</button></div></div></div>` : null}
    ${rm ? html`<div class="overlay" onClick=${(e) => e.target === e.currentTarget && setRm(null)}><div class="modal" style="width:min(480px,100%)" role="dialog" aria-modal="true" aria-label="Remove login">
      <div class="modal-head"><div><div class="eyebrow">Remove login</div><h2 class="d">Remove ${rm.full_name}?</h2></div></div>
      <div class="modal-body"><p style="margin:0;color:#4A5468">${rm.email} won’t be able to sign in anymore. Appointments they booked stay on the schedule. This can’t be undone (you can add them again later).</p></div>
      <div class="modal-foot"><button class="btn-ghost" onClick=${() => setRm(null)}>Keep</button><button class="act danger solid" style="min-height:50px;padding:0 20px" disabled=${busy} onClick=${() => run('delete', { user_id: rm.id }, rm.full_name + ' removed')}>Yes, remove</button></div></div></div>` : null}
  </div>`;
}

// ───────────────────────────── WEBSITE CONTENT ─────────────────────────────
function WebsiteContent({ toast }) {
  const [provs, setProvs] = useState(null), [banner, setBanner] = useState(null), [rm, setRm] = useState(null), [dirty, setDirty] = useState({}), [upBusy, setUpBusy] = useState('');
  const PHOTO_ERR = { BAD_FILE: 'That file isn’t a photo we can read. Use a JPG or PNG.', SAVE_FIRST: 'Click Add to save this provider first, then upload the photo.', TOO_BIG: 'Demo mode can only hold a few photos. Remove one first.' };
  const pickPhoto = (p) => { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/jpeg,image/png,image/webp,image/*';
    inp.onchange = async () => { const f = inp.files && inp.files[0]; if (!f) return; if (f.size > 15e6) { toast('That photo is too large (15 MB max).', true); return; }
      setUpBusy(p.id); try { await api.uploadProviderPhoto(p, f); toast('Photo saved for ' + p.full_name); await load(); } catch (x) { toast(PHOTO_ERR[x.code] || 'Couldn’t upload the photo (admins only).', true); } setUpBusy(''); };
    inp.click(); };
  const dropPhoto = async (p) => { setUpBusy(p.id); try { await api.removeProviderPhoto(p); toast('Photo removed'); await load(); } catch (x) { toast('Couldn’t remove the photo', true); } setUpBusy(''); };
  const load = async () => { try { setProvs(await api.getProviders(true)); } catch (x) { setProvs([]); toast('Couldn’t load doctors', true); } setBanner(await api.getSetting('banner', { on: false, en: '', es: '', tone: 'lime' })); setDirty({}); };
  useEffect(() => { load(); }, []);
  const edit = (i, k, v) => { const c = provs.slice(); c[i] = Object.assign({}, c[i], { [k]: v }); setProvs(c); setDirty(Object.assign({}, dirty, { [c[i].id || 'new' + i]: true })); };
  const move = async (i, d) => { const c = provs.slice(); const j = i + d; if (j < 0 || j >= c.length) return; [c[i], c[j]] = [c[j], c[i]]; c.forEach((p, n) => { p.sort = n + 1; }); setProvs(c); try { for (const p of c) if (p.id) await api.saveProvider(p); toast('Order saved'); } catch (x) { toast('Couldn’t save order', true); } };
  const save = async (p) => { if (!p.full_name.trim()) { toast('Name is required', true); return; } try { await api.saveProvider(p); toast('Saved ' + p.full_name); await load(); } catch (x) { toast('Couldn’t save (admins only)', true); } };
  const TITLES = [['Doctor of Medicine', 'Doctor en Medicina'], ['Family Nurse Practitioner', 'Enfermero Practicante Familiar'], ['Pediatric Nurse Practitioner', 'Enfermera Practicante Pediátrica'], ['Physician Assistant', 'Asistente Médico']];
  const toneBg = { lime: '#C8DA2E', navy: '#0B1633', alert: '#E0573E' }, toneFg = { lime: '#0B1633', navy: '#FFFFFF', alert: '#FFFFFF' };
  return html`<div>
    <h2 class="d" style="margin:0 0 6px;font-size:clamp(26px,3vw,38px);letter-spacing:-.03em">Website</h2>
    <p class="sub" style="font-size:15px;margin:0 0 26px">Changes show on the public website right away.</p>

    <div class="panel">
      <div class="list-head" style="margin-bottom:6px"><div><h3 class="d panel-h">Announcement banner</h3><div class="sub">A strip across the top of every page, for holidays, closures, flu shots and so on.</div></div>
        ${banner ? html`<label class="switch"><input type="checkbox" checked=${banner.on} onChange=${() => setBanner(Object.assign({}, banner, { on: !banner.on }))} /><span>${banner.on ? 'Showing' : 'Hidden'}</span></label>` : null}</div>
      ${banner ? html`<div class="grid2"><div><label class="lb">English</label><input class="fi" maxlength="160" value=${banner.en} onInput=${(e) => setBanner(Object.assign({}, banner, { en: e.target.value }))} placeholder="e.g. All clinics closed Dec 25. Happy holidays!" /></div>
        <div><label class="lb">Español</label><input class="fi" maxlength="160" value=${banner.es} onInput=${(e) => setBanner(Object.assign({}, banner, { es: e.target.value }))} placeholder="p. ej. Clínicas cerradas el 25 de dic. ¡Felices fiestas!" /></div></div>
        <label class="lb" style="margin-top:14px">Style</label><div class="pills">${[['lime', 'Lime (friendly)'], ['navy', 'Navy (info)'], ['alert', 'Red (important)']].map((t) => html`<button class=${banner.tone === t[0] ? 'on' : ''} onClick=${() => setBanner(Object.assign({}, banner, { tone: t[0] }))}>${t[1]}</button>`)}</div>
        <div class="section-title">Preview</div><div class="bannerprev" style=${{ background: toneBg[banner.tone], color: toneFg[banner.tone], opacity: banner.on ? 1 : 0.45 }}>${banner.en || 'Your announcement'}</div>
        <div style="display:flex;justify-content:flex-end;margin-top:14px"><button class="btn-primary sm lift" onClick=${async () => { try { await api.saveSetting('banner', banner); toast(banner.on ? 'Banner is live on the website' : 'Banner saved (hidden)'); } catch (x) { toast('Couldn’t save (admins only)', true); } }}>Save banner</button></div>` : null}
    </div>

    <div class="panel">
      <div class="list-head" style="margin-bottom:10px"><div><h3 class="d panel-h">Doctors & providers</h3><div class="sub">Shown in “Your care team” on the homepage, in this order.</div></div>
        <button class="btn-ghost sm" onClick=${() => { setProvs((provs || []).concat({ full_name: '', title_en: TITLES[0][0], title_es: TITLES[0][1], sort: (provs || []).length + 1, active: true })); }}><${Icon} d=${I.plus} size=${16} /> Add provider</button></div>
      ${provs === null ? html`<div class="sub">Loading…</div>` : provs.map((p, i) => html`<div class=${'provrow' + (p.active ? '' : ' hidden')}>
        <div class="provphoto">${p.photo_url ? html`<img src=${p.photo_url} alt=${'Photo of ' + p.full_name} />` : html`<div class="provmono d">${((w) => w.length ? (w[0][0] + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase() : '?')(p.full_name.replace(/^Dr\.?\s+/i, '').split(/[\s,]+/).filter((x) => /^[A-ZÁÉÍÓÚÑ]/.test(x) && !/^(MD|M\.D\.|FNP|DO|D\.O\.|PA|PA-C|PNP|NP|FAAP)$/i.test(x)))}</div>`}
          ${p.id ? html`<div class="photobtns"><button class="link sm" disabled=${upBusy === p.id} onClick=${() => pickPhoto(p)}>${upBusy === p.id ? 'Saving…' : p.photo_url ? 'Change photo' : 'Upload photo'}</button>${p.photo_url ? html`<button class="link sm danger" disabled=${upBusy === p.id} onClick=${() => dropPhoto(p)}>Remove</button>` : null}</div>` : null}</div>
        <div class="provfields">
          <input class="fi" placeholder="Full name with credentials, e.g. Ana Ruiz, M.D." value=${p.full_name} onInput=${(e) => edit(i, 'full_name', e.target.value)} />
          <select class="fi" value=${TITLES.findIndex((t) => t[0] === p.title_en)} onChange=${(e) => { const t = TITLES[+e.target.value]; if (t) { edit(i, 'title_en', t[0]); const c = provs.slice(); c[i] = Object.assign({}, c[i], { title_en: t[0], title_es: t[1] }); setProvs(c); } }}>${TITLES.map((t, n) => html`<option value=${n}>${t[0]}</option>`)}${TITLES.findIndex((t) => t[0] === p.title_en) < 0 ? html`<option value="-1">${p.title_en}</option>` : null}</select>
        </div>
        <div class="provactions">
          <label class="switch sm"><input type="checkbox" checked=${p.active} onChange=${() => { edit(i, 'active', !p.active); }} /><span>${p.active ? 'On website' : 'Hidden'}</span></label>
          <button class="icon-btn" aria-label="Move up" disabled=${i === 0 || !p.id} onClick=${() => move(i, -1)}><${Icon} d=${I.up} size=${16} /></button>
          <button class="icon-btn" aria-label="Move down" disabled=${i === provs.length - 1 || !p.id} onClick=${() => move(i, 1)}><${Icon} d=${I.down} size=${16} /></button>
          <button class="act lime" onClick=${() => save(p)}>${p.id ? 'Save' : 'Add'}</button>
          ${p.id ? html`<button class="icon-btn" aria-label=${'Delete ' + p.full_name} onClick=${() => setRm(p)}><${Icon} d=${I.trash} size=${16} /></button>` : html`<button class="icon-btn" aria-label="Discard" onClick=${() => setProvs(provs.filter((_, n) => n !== i))}><${Icon} d=${I.x} size=${16} /></button>`}
        </div></div>`)}
      <p class="hint">Tip: use <strong>Hidden</strong> for someone on leave. Their card disappears from the website without deleting them. Photos are cropped to a square automatically. A clear head-and-shoulders photo against a plain background looks best. Only upload photos the provider has agreed to share.</p>
    </div>
    ${rm ? html`<div class="overlay" onClick=${(e) => e.target === e.currentTarget && setRm(null)}><div class="modal" style="width:min(460px,100%)" role="dialog" aria-modal="true" aria-label="Delete provider">
      <div class="modal-head"><div><div class="eyebrow">Website</div><h2 class="d">Delete ${rm.full_name}?</h2></div></div>
      <div class="modal-body"><p style="margin:0;color:#4A5468">They’ll be removed from the website’s care team. To bring them back later you’d add them again. (Or choose <strong>Hidden</strong> instead.)</p></div>
      <div class="modal-foot"><button class="btn-ghost" onClick=${() => setRm(null)}>Keep</button><button class="act danger solid" style="min-height:50px;padding:0 20px" onClick=${async () => { try { await api.deleteProvider(rm.id); toast('Deleted'); setRm(null); await load(); } catch (x) { toast('Couldn’t delete (admins only)', true); } }}>Delete</button></div></div></div>` : null}
  </div>`;
}

// ───────────────────────────── CHANGE MY PASSWORD ─────────────────────────────
function MyPassword({ onClose, toast }) {
  const [a, setA] = useState(''), [b, setB] = useState(''), [busy, setBusy] = useState(false);
  const ok = a.length >= 10 && a === b;
  return html`<div class="overlay" onClick=${(e) => e.target === e.currentTarget && onClose()}><div class="modal" style="width:min(460px,100%)" role="dialog" aria-modal="true" aria-label="Change my password">
    <div class="modal-head"><div><div class="eyebrow">My account</div><h2 class="d">Change my password</h2></div><button class="icon-btn" onClick=${onClose} aria-label="Close"><${Icon} d=${I.x} /></button></div>
    <div class="modal-body"><label class="lb">New password (10+ characters)</label><input class="fi" type="password" autocomplete="new-password" value=${a} onInput=${(e) => setA(e.target.value)} />
      <label class="lb" style="margin-top:14px">Type it again</label><input class="fi" type="password" autocomplete="new-password" value=${b} onInput=${(e) => setB(e.target.value)} />
      ${b && a !== b ? html`<div class="alert">The passwords don’t match.</div>` : null}</div>
    <div class="modal-foot"><button class="btn-ghost" onClick=${onClose}>Cancel</button><button class="btn-primary lift" disabled=${!ok || busy} onClick=${async () => { setBusy(true); try { await api.updatePassword(a); toast(api.DEMO ? 'Demo mode: password not changed' : 'Password changed'); onClose(); } catch (x) { toast('Couldn’t change password', true); } setBusy(false); }}>Save</button></div></div></div>`;
}

// ───────────────────────────── PORTAL ─────────────────────────────
function Portal({ staff, onOut }) {
  const [locs, setLocs] = useState([]), [appts, setAppts] = useState([]), [loading, setLoading] = useState(true), [loadErr, setLoadErr] = useState('');
  const [view, setView] = useState('schedule'), [date, setDate] = useState(iso(new Date())), [locFilter, setLocFilter] = useState('all'), [search, setSearch] = useState('');
  const [pwOpen, setPwOpen] = useState(false);
  const [walkins, setWalkins] = useState([]), [walkinFor, setWalkinFor] = useState(null), [sms, setSms] = useState([]);
  const [sel, setSel] = useState(null), [adding, setAdding] = useState(null), [toasts, setToasts] = useState([]), [newIds, setNewIds] = useState(new Set()), [live, setLive] = useState(false), [showCancelled, setShowCancelled] = useState(false);
  const toast = useCallback((msg, bad) => { const id = Math.random(); setToasts((t) => t.concat({ id, msg, bad })); setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 5000); }, []);
  const load = useCallback(async () => {
    try {
      const [l, a, w, m] = await Promise.all([api.allLocations(), api.listAppointments(iso(addDays(new Date(), -60)), iso(addDays(new Date(), 180))), api.listWalkins(iso(addDays(new Date(), -1))).catch(() => []), api.listSms(iso(addDays(new Date(), -1))).catch(() => [])]);
      setLocs(l); setAppts(a); setWalkins(w || []); setSms(m || []); setLoadErr('');
    } catch (x) { setLoadErr(x.code === 'NOT_ALLOWED' ? 'Your account doesn’t have access to appointments.' : 'Couldn’t load appointments. Check your connection.'); }
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, []);
  // live updates
  const locsRef = useRef(locs); locsRef.current = locs; const apptsRef = useRef(appts); apptsRef.current = appts;
  useEffect(() => {
    let unsub = null, alive = true;
    api.subscribe((evt) => {
      if (!evt || !evt.row) return;
      if (evt.table === 'kiosk_audit') return;
      if (evt.table === 'sms_messages') { setSms((list) => { const i = list.findIndex((x) => x.id === evt.row.id); if (i >= 0) { const c = list.slice(); c[i] = Object.assign({}, c[i], evt.row); return c; } return list.concat(evt.row); }); return; }
      if (evt.table === 'walkin_requests') {
        setWalkins((list) => { const i = list.findIndex((x) => x.id === evt.row.id); if (i >= 0) { const c = list.slice(); c[i] = Object.assign({}, c[i], evt.row); return c; } return list.concat(evt.row); });
        if (evt.type === 'INSERT') { const l = locsRef.current.find((x) => x.id === evt.row.location_id); toast('New walk-in request · ' + fullName(evt.row.child_first, (evt.row.child_last || '').slice(0, 1) + '.') + (l ? ' · ' + l.city : '')); }
        return;
      }
      if (evt.type === 'UPDATE' && evt.row.status === 'checked_in' && (evt.row.kiosk_flags || []).includes('Checked in at kiosk')) {
        const prev = apptsRef.current.find((x) => x.id === evt.row.id);
        if (prev && prev.status === 'booked') { const l = locsRef.current.find((x) => x.id === evt.row.location_id); toast('Checked in at kiosk · ' + fullName(evt.row.child_first || prev.child_first, ((evt.row.child_last || prev.child_last) || '').slice(0, 1) + '.') + (l ? ' · ' + l.city : '')); }
      }
      setAppts((list) => { const i = list.findIndex((x) => x.id === evt.row.id); if (i >= 0) { const c = list.slice(); c[i] = Object.assign({}, c[i], evt.row); return c; } return list.concat(evt.row); });
      setSel((s) => s && s.id === evt.row.id ? Object.assign({}, s, evt.row) : s);
      if (evt.type === 'INSERT' && evt.row.source === 'website') {
        setNewIds((s) => new Set(s).add(evt.row.id));
        const l = locsRef.current.find((x) => x.id === evt.row.location_id);
        toast('New online booking · ' + fullName(evt.row.child_first, (evt.row.child_last || '').slice(0, 1) + '.') + ' · ' + shortDate(evt.row.appt_date) + ' ' + fmtT(toMin(evt.row.appt_time)) + (l ? ' · ' + l.city : ''));
      }
    }).then((u) => { if (alive) { unsub = u; setLive(true); } else u(); });
    return () => { alive = false; unsub && unsub(); };
  }, []);
  // auto sign-out when idle
  useEffect(() => {
    let t; const reset = () => { clearTimeout(t); t = setTimeout(() => onOut('idle'), ADMIN_IDLE_MINUTES * 60e3); };
    const ev = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart']; ev.forEach((e) => window.addEventListener(e, reset, { passive: true })); reset();
    return () => { clearTimeout(t); ev.forEach((e) => window.removeEventListener(e, reset)); };
  }, []);
  const openAppt = (a) => { setSel(a); if (newIds.has(a.id)) { const s = new Set(newIds); s.delete(a.id); setNewIds(s); } };
  const changed = async (msg) => { toast(msg); await load(); setSel((s) => s && appts.find((x) => x.id === s.id) ? s : s); };
  useEffect(() => { if (sel) { const f = appts.find((x) => x.id === sel.id); if (f && f !== sel) setSel(f); } }, [appts]);
  const todayCount = appts.filter((a) => a.appt_date === iso(new Date()) && active(a) && isPatient(a)).length;
  const pendingWalkins = walkins.filter((w) => w.state === 'pending' && w.created_at.slice(0, 10) === iso(new Date())).length;
  const isAdmin = staff.role === 'admin';
  const nav = [['schedule', 'Day schedule', I.cal], ['month', 'Month', I.grid], ['checkin', 'Check-in desk', I.door], ['list', 'Appointments', I.list]].concat(isAdmin ? [['website', 'Website', I.globe2], ['staff', 'Staff logins', I.users]] : [], [['settings', 'Clinic settings', I.gear]]);
  return html`
  <div class="shell">
    <aside class="side">
      <div style="display:flex;align-items:center;gap:10px;padding:4px 6px 26px"><${Mark} size=${40} /><div class="d" style="line-height:1"><div style="font-size:18px;font-weight:800">Orfanos</div><div style="font-size:10px;font-weight:700;letter-spacing:.26em;color:#C8DA2E;margin-top:3px">STAFF PORTAL</div></div></div>
      <button class="btn-primary lift" style="width:100%;margin-bottom:22px" onClick=${() => setAdding({ location_id: locFilter !== 'all' ? locFilter : '', appt_date: date })}><${Icon} d=${I.plus} size=${18} /> New appointment</button>
      <nav class="side-nav">${nav.map((n) => html`<button class=${view === n[0] ? 'on' : ''} onClick=${() => setView(n[0])}><${Icon} d=${n[2]} />${n[1]}${n[0] === 'schedule' && todayCount ? html`<span class="count">${todayCount}</span>` : null}${n[0] === 'checkin' && pendingWalkins ? html`<span class="count alert">${pendingWalkins}</span>` : null}</button>`)}</nav>
      <div style="margin-top:auto">
        <div class="live"><span class=${'dot' + (live ? ' on' : '')}></span>${live ? 'Live updates on' : 'Connecting…'}</div>
        <div class="me"><div class="avatar d">${(staff.name || staff.email || '?').slice(0, 1).toUpperCase()}</div><div style="min-width:0"><div style="font-weight:700;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${staff.name || 'Staff'}</div><div style="font-size:12px;color:#8C9AB8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${staff.email}</div></div>
        <button class="icon-btn dark" aria-label="Change my password" title="Change my password" onClick=${() => setPwOpen(true)}><${Icon} d=${I.key} size=${16} /></button><button class="icon-btn dark" aria-label="Sign out" title="Sign out" onClick=${() => onOut()}><${Icon} d=${I.out} /></button></div>
      </div>
    </aside>
    <main class="main">
      ${api.DEMO ? html`<div class="note-demo" style="margin-bottom:18px"><strong>Demo mode</strong> — data lives in this browser. Open the public site in another tab and book an appointment to watch it appear here live.</div>` : null}
      <div class="topbar">
        <div class="pills">${[['all', 'All clinics']].concat(locs.filter((l) => l.active).map((l) => [l.id, l.city + ' · ' + l.area])).map((p) => html`<button class=${locFilter === p[0] ? 'on' : ''} onClick=${() => setLocFilter(p[0])}>${p[1]}</button>`)}</div>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
          ${view === 'schedule' ? html`<label style="display:flex;gap:8px;align-items:center;font-size:14px;font-weight:600;cursor:pointer"><input type="checkbox" checked=${showCancelled} onChange=${() => setShowCancelled(!showCancelled)} style="accent-color:#1B3A7A;width:18px;height:18px" /> Show cancelled</label>` : null}
          <div class="search"><${Icon} d=${I.search} size=${17} /><input placeholder="Search name, phone, #code" value=${search} onInput=${(e) => { setSearch(e.target.value); if (e.target.value && view !== 'list') setView('list'); }} aria-label="Search appointments" /></div>
        </div>
      </div>
      ${loading ? html`<div class="empty">Loading appointments…</div>` : loadErr ? html`<div class="alert">${loadErr}</div>`
        : view === 'schedule' ? html`<${Schedule} locs=${locs} appts=${appts} date=${date} setDate=${setDate} locFilter=${locFilter} newIds=${newIds} open=${openAppt} add=${(p) => setAdding(p)} showCancelled=${showCancelled} />`
        : view === 'checkin' ? html`<${CheckIns} sms=${sms} locs=${locs} appts=${appts} walkins=${walkins} locFilter=${locFilter} open=${openAppt} staff=${staff} reload=${load} toast=${toast} acceptWalkin=${(w) => { setWalkinFor(w); setAdding({ kind: 'walk_in', location_id: w.location_id, appt_date: iso(new Date()), child_first: w.child_first, child_last: w.child_last, phone: w.phone, patient_status: w.is_returning ? 'returning' : 'new', reason: 'sick', preferred_language: w.preferred_language || 'en', staff_notes: 'From kiosk walk-in #' + w.code }); }} />`
        : view === 'month' ? html`<${MonthView} locs=${locs} appts=${appts} locFilter=${locFilter} date=${date} onPickDay=${(d) => { setDate(d); setView('schedule'); }} />`
        : view === 'website' ? html`<${WebsiteContent} toast=${toast} />`
        : view === 'staff' ? html`<${StaffAccounts} toast=${toast} />`
        : view === 'list' ? html`<${List} locs=${locs} appts=${appts} locFilter=${locFilter} search=${search} newIds=${newIds} open=${openAppt} />`
        : html`<${Settings} locs=${locs} reload=${load} toast=${toast} isAdmin=${isAdmin} />`}
    </main>
    ${sel ? html`<${Drawer} sms=${sms} appt=${sel} locs=${locs} appts=${appts} staff=${staff} onClose=${() => setSel(null)} onChanged=${changed} />` : null}
    ${adding ? html`<${ApptForm} locs=${locs} appts=${appts} initial=${adding} staff=${staff} onClose=${() => { setAdding(null); setWalkinFor(null); }}
      onCreated=${walkinFor ? async (row) => { await api.updateWalkin(walkinFor.id, Object.assign({ state: 'accepted' }, row && row.id ? { appointment_id: row.id } : {}), staff.id); api.staffLog(walkinFor.location_id, 'Walk-in request accepted', walkinFor.code); } : null}
      onSaved=${(m) => { setAdding(null); setWalkinFor(null); changed(m); }} />` : null}
    ${pwOpen ? html`<${MyPassword} onClose=${() => setPwOpen(false)} toast=${toast} />` : null}
    <div class="toasts" aria-live="polite">${toasts.map((t) => html`<div class=${'toast' + (t.bad ? ' bad' : '')}>${t.msg}</div>`)}</div>
  </div>`;
}

// ───────────────────────────── ROOT ─────────────────────────────
function App() {
  const [state, setState] = useState({ phase: 'checking', staff: null, note: '' });
  const [recovery, setRecovery] = useState(false);
  const enter = async (session, note) => {
    if (!session) { setState({ phase: 'login', staff: null, note: note || '' }); return; }
    const prof = await api.getStaffProfile(session);
    if (!prof) { setState({ phase: 'denied', staff: session, note: '' }); return; }
    setState({ phase: 'in', staff: { id: session.id, email: session.email, name: prof.full_name, role: prof.role }, note: '' });
  };
  useEffect(() => { api.onPasswordRecovery(() => { setRecovery(true); setState({ phase: 'login', staff: null, note: '' }); }); api.getSession().then((s) => enter(s)); }, []);
  const out = async (why) => { await api.signOut(); setState({ phase: 'login', staff: null, note: why === 'idle' ? 'You were signed out after ' + ADMIN_IDLE_MINUTES + ' minutes of inactivity.' : '' }); };
  if (state.phase === 'checking') return html`<div class="center"><${Mark} size=${64} /></div>`;
  if (state.phase === 'denied') return html`<div class="center" style="flex-direction:column;gap:14px;text-align:center;padding:24px"><${Mark} size=${56} /><h2 class="d" style="margin:8px 0 0;font-size:30px">No portal access</h2><p style="color:#4A5468;max-width:420px;margin:0">${state.staff.email} isn’t on the staff list yet. Ask an administrator to add you.</p><button class="btn-primary" onClick=${() => out()}>Sign out</button></div>`;
  if (state.phase === 'login') return html`<div>${state.note ? html`<div class="banner">${state.note}</div>` : null}<${Login} onIn=${(s) => enter(s)} recovery=${recovery} onRecovered=${() => setRecovery(false)} /></div>`;
  return html`<${Portal} staff=${state.staff} onOut=${out} />`;
}

render(h(App, {}), document.getElementById('app'));
