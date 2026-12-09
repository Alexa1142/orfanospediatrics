// Shared helpers used by both the public site and the admin portal.

export const pad = (n) => String(n).padStart(2, '0');
export const iso = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const parseIso = (s) => new Date(s + 'T00:00:00');
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const toMin = (t) => { const [h, m] = String(t).split(':'); return (+h) * 60 + (+m); };
export const toTime = (m) => pad(Math.floor(m / 60)) + ':' + pad(m % 60) + ':00';
export const fmt = (m) => { const h = Math.floor(m / 60), mm = m % 60, ap = h >= 12 ? 'PM' : 'AM'; return (((h + 11) % 12) + 1) + (mm ? ':' + pad(mm) : '') + ' ' + ap; };
export const fmtT = (m) => { const h = Math.floor(m / 60), mm = m % 60, ap = h >= 12 ? 'PM' : 'AM'; return (((h + 11) % 12) + 1) + ':' + pad(mm) + ' ' + ap; };

// Fallback clinic data (used in demo mode, or if the database can't be reached).
// hours: index 0 = Sunday … 6 = Saturday, each a list of [startMinute, endMinute]
const WK = [[480, 1200]], SATB = [[540, 780]], WK9 = [[540, 1200]];
export const DEFAULT_LOCATIONS = [
  { id: 'trenton', city: 'Edinburg', area: 'W Trenton Rd', address: '2703 W Trenton Rd, Edinburg, TX 78539', phone: '(956) 682-9559', hours: [[[960, 1200]], WK, WK, WK, WK, WK, [[540, 840], [1020, 1200]]], slot_minutes: 30, capacity: 1, booking_days: 14, active: true, sort: 1 },
  { id: 'fm2812', city: 'Edinburg', area: 'FM 2812', address: '2617 FM 2812, Edinburg, TX 78542', phone: '(956) 682-9559', hours: [[], WK9, WK9, WK9, WK9, WK9, SATB], slot_minutes: 30, capacity: 1, booking_days: 14, active: true, sort: 2 },
  { id: 'mission', city: 'Mission', area: 'N Shary Rd', address: '1905 N Shary Rd, Mission, TX 78572', phone: '(956) 682-9559', hours: [[], WK9, WK9, WK9, WK9, WK9, SATB], slot_minutes: 30, capacity: 1, booking_days: 14, active: true, sort: 3 },
  { id: 'pharr', city: 'Pharr', area: 'S Cage Blvd', address: '3715 S Cage Blvd, Pharr, TX 78577', phone: '(956) 682-9559', hours: [[], [[480, 1140]], [[480, 1140]], [[480, 1140]], [[480, 1140]], [[480, 1140]], SATB], slot_minutes: 30, capacity: 1, booking_days: 14, active: true, sort: 4 }
];

// All slot start minutes for a location on a date (ignores bookings)
export function daySlots(loc, date) {
  const out = [], step = loc.slot_minutes || 30;
  for (const r of (loc.hours[date.getDay()] || [])) for (let m = r[0]; m + step <= r[1]; m += step) out.push(m);
  return out;
}

export const REASONS = [
  ['well', 'Well-child checkup', 'Chequeo de niño sano'],
  ['sick', 'Sick visit', 'Consulta por enfermedad'],
  ['vacc', 'Vaccines', 'Vacunas'],
  ['phys', 'Sports / school physical', 'Examen deportivo / escolar'],
  ['newborn', 'Newborn visit', 'Visita de recién nacido'],
  ['vision', 'Vision & hearing', 'Vista y audición'],
  ['follow', 'Follow-up', 'Seguimiento'],
  ['other', 'Other', 'Otro']
];
export const reasonName = (k, es) => { const r = REASONS.find((x) => x[0] === k); return r ? (es ? r[2] : r[1]) : (k || ''); };

export const PLANS = ['Superior Health', 'Centene Superior', 'Molina Healthcare', 'UHC Texas CHIP', 'Wellpoint Texas CHIP', 'UHC AARP', 'Aetna', 'Ambetter', 'BCBS', 'Cigna', 'Humana', 'UHC Navigate', 'Friday Gold'];
export const insuranceName = (v, es) => v === 'other' ? (es ? 'Otro seguro' : 'Other plan') : v === 'self' ? (es ? 'Sin seguro / pago propio' : 'No insurance / self-pay') : (v || '');

export const RELATIONSHIPS = [['mother', 'Mother', 'Madre'], ['father', 'Father', 'Padre'], ['grand', 'Grandparent', 'Abuelo(a)'], ['legal', 'Legal guardian', 'Tutor legal'], ['self', 'I am the patient (18–21)', 'Soy el paciente (18–21)'], ['other', 'Other', 'Otro']];
export const relationshipName = (k, es) => { const r = RELATIONSHIPS.find((x) => x[0] === k); return r ? (es ? r[2] : r[1]) : (k || ''); };

export function ageText(dobIso, es) {
  if (!dobIso) return '';
  const d = parseIso(dobIso), now = new Date();
  if (isNaN(d)) return '';
  let mo = (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth());
  if (now.getDate() < d.getDate()) mo--;
  if (mo < 0) return '';
  return mo < 24 ? mo + (es ? ' meses' : ' mo') : Math.floor(mo / 12) + (es ? ' años' : ' yrs');
}

export const HAND_D = 'M70 236 C66 208 54 188 42 170 L14 132 C5 119 19 104 32 114 L58 142 L52 64 C51 48 70 47 71 62 L76 118 L80 38 C81 22 101 22 101 38 L100 116 L109 44 C111 29 129 31 128 46 L121 122 L135 78 C139 64 156 68 153 82 L140 150 C135 186 130 208 132 236 Z';
