// Public website — Orfanos Pediatrics
import { h, render, Component } from 'preact';
import { html } from 'htm/preact';
import { getLocations, getBookedSlots, bookAppointment, DEMO, getProviders, getSetting, DEFAULT_PROVIDERS } from './api.js';
import { DEFAULT_LOCATIONS, iso, addDays, toTime } from './shared.js';
import { MAIN_PHONE } from './config.js';

class App extends Component {
  constructor(props) {
    super(props);
    this.state = { phase: 'intro', lang: 'en', exiting: false, view: 'home', step: 1, done: false, showErr: false, f: this.blank('en'), locs: null, booked: {}, submitting: false, bookErr: '', conf: '' };
  }
  blank(lang) {
    return { loc: '', status: '', reason: '', notes: '', date: '', time: -1, cf: '', cl: '', dob: '', sex: '', ins: '', member: '', allergies: '', prev: '', gf: '', gl: '', rel: '', phone: '', email: '', plang: lang, contact: 'text', guardian: false, remind: true };
  }
  componentDidMount() { this.startIntro(); getLocations().then((l) => this.setState({ locs: l })); getProviders().then((pr) => this.setState({ provs: pr })).catch(() => {}); getSetting('banner', null).then((b) => this.setState({ banner: b })).catch(() => {}); }
  componentDidUpdate(pp, ps) {
    const s = this.state;
    if (s.view === 'book' && s.f.loc && (s.f.loc !== this._loadedLoc || (s.step === 3 && ps.step !== 3))) this.loadBooked();
  }
  loadBooked() {
    const locId = this.state.f.loc; this._loadedLoc = locId;
    const L = (this.state.locs || DEFAULT_LOCATIONS).find((l) => l.id === locId); if (!L) return;
    const now = new Date();
    getBookedSlots(locId, iso(now), iso(addDays(now, (L.booking_days || 14) + 1)))
      .then((m) => { if (this.state.f.loc === locId) this.setState({ booked: m }); })
      .catch(() => {});
  }
  async submit() {
    if (this.state.submitting) return;
    const f = this.state.f, es = this.state.lang === 'es';
    const MSG = {
      SLOT_TAKEN: es ? 'Lo sentimos, ese horario se acaba de ocupar. Elija otro horario.' : 'Sorry \u2014 that time was just taken. Please choose another time.',
      BAD_TIME: es ? 'Ese horario ya no está disponible. Elija otro.' : 'That time is no longer available. Please choose another.',
      BAD_INPUT: es ? 'Falta información. Revise los datos e intente de nuevo.' : 'Some information is missing. Please review and try again.',
      NETWORK: es ? 'No pudimos conectar con el sistema de citas. Intente de nuevo o llame al ' + MAIN_PHONE + '.' : 'We couldn\u2019t reach the booking system. Please try again or call ' + MAIN_PHONE + '.'
    };
    this.setState({ submitting: true, bookErr: '', showErr: false });
    const p = { location_id: f.loc, appt_date: f.date, appt_time: toTime(f.time), patient_status: f.status, reason: f.reason, notes: f.notes.trim(),
      child_first: f.cf.trim(), child_last: f.cl.trim(), child_dob: f.dob, child_sex: f.sex, insurance: f.ins, member_id: f.member.trim(), allergies: f.allergies.trim(), prev_pediatrician: f.prev.trim(),
      guardian_first: f.gf.trim(), guardian_last: f.gl.trim(), relationship: f.rel, phone: f.phone, email: f.email.trim(), preferred_language: f.plang, contact_pref: f.contact, guardian_attested: !!f.guardian, sms_reminders: !!f.remind };
    try {
      const r = await bookAppointment(p);
      this.setState({ submitting: false, done: true, conf: (r && r.code) || '' }); this._loadedLoc = null; this.top();
    } catch (e) {
      const c = e.code || 'NETWORK';
      const st = (c === 'SLOT_TAKEN' || c === 'BAD_TIME') ? { step: 3, f: Object.assign({}, f, { time: -1 }) } : {};
      this.setState(Object.assign({ submitting: false, bookErr: MSG[c] || MSG.NETWORK, showErr: true }, st));
      if (st.step) this.loadBooked();
    }
  }
  componentWillUnmount() { this.clear(); }
  clear() { clearTimeout(this.t1); clearTimeout(this.t2); }
  startIntro() {
    this.clear();
    this.t1 = setTimeout(() => this.setState({ exiting: true }), 4500);
    this.t2 = setTimeout(() => this.setState({ phase: 'lang', exiting: false }), 4950);
  }
  top() { try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) {} }
  go(lang) { const f = Object.assign({}, this.state.f, { plang: lang }); this.setState({ phase: 'site', lang: lang, f: f }); this.top(); }
  setF(patch) { this.setState({ f: Object.assign({}, this.state.f, patch), showErr: false, bookErr: '' }); }
  openBook(locId) {
    const patch = locId ? { loc: locId, date: '', time: -1 } : {};
    this.setState({ view: 'book', step: locId ? 2 : 1, done: false, showErr: false, f: Object.assign({}, this.state.f, patch) });
    this.top();
  }
  goSection(id) {
    this.setState({ view: 'home' }, () => setTimeout(() => { try { const el = document.getElementById(id); if (el) el.scrollIntoView({ behavior: 'smooth' }); } catch (e) {} }, 60));
  }

  renderVals() {
    const es = this.state.lang === 'es';
    const en = !es;
    const loc = es ? 'es-MX' : 'en-US';
    const S = this.state, f = S.f;
    const pad = (n) => String(n).padStart(2, '0');
    const iso = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    const fmt = (m) => { const h = Math.floor(m / 60), mm = m % 60, ap = h >= 12 ? 'PM' : 'AM', h12 = ((h + 11) % 12) + 1; return h12 + (mm ? ':' + pad(mm) : '') + ' ' + ap; };
    const fmtT = (m) => { const h = Math.floor(m / 60), mm = m % 60, ap = h >= 12 ? 'PM' : 'AM', h12 = ((h + 11) % 12) + 1; return h12 + ':' + pad(mm) + ' ' + ap; };
    const rng = (r) => r.map((x) => fmt(x[0]) + '–' + fmt(x[1])).join(', ');

    const LOCS = (S.locs || DEFAULT_LOCATIONS).map((l) => ({ id: l.id, city: l.city, area: l.area, addr: l.address, h: l.hours, step: l.slot_minutes || 30, days: l.booking_days || 14 }));
    const DOWS = es ? ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const statusOf = (L) => {
      const today = L.h[now.getDay()];
      for (const r of today) if (nowMin >= r[0] && nowMin < r[1]) return { open: true, text: (es ? 'Abierto · hasta las ' : 'Open now · until ') + fmt(r[1]) };
      for (const r of today) if (nowMin < r[0]) return { open: false, text: (es ? 'Cerrado · abre a las ' : 'Closed · opens ') + fmt(r[0]) };
      for (let k = 1; k < 8; k++) { const d = (now.getDay() + k) % 7; if (L.h[d].length) return { open: false, text: (es ? 'Cerrado · abre ' : 'Closed · opens ') + (k === 1 ? (es ? 'mañana ' : 'tomorrow ') : DOWS[d] + ' ') + fmt(L.h[d][0][0]) }; }
      return { open: false, text: es ? 'Cerrado' : 'Closed' };
    };
    const linesOf = (L) => [
      { d: es ? 'Lun–Vie' : 'Mon–Fri', v: rng(L.h[1]) },
      { d: es ? 'Sábado' : 'Saturday', v: L.h[6].length ? rng(L.h[6]) : (es ? 'Cerrado' : 'Closed') },
      { d: es ? 'Domingo' : 'Sunday', v: L.h[0].length ? rng(L.h[0]) : (es ? 'Cerrado' : 'Closed') }
    ];
    const mapOf = (L) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(L.addr);
    const curLoc = LOCS.find((l) => l.id === f.loc);

    const NC = LOCS.length, CITIES = Array.from(new Set(LOCS.map((l) => l.city)));
    const cityList = (and) => CITIES.length <= 1 ? (CITIES[0] || '') : CITIES.slice(0, -1).join(', ') + ' ' + and + ' ' + CITIES[CITIES.length - 1];
    const NUM_EN = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'], NUM_ES = ['cero', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez'];
    const numEn = NUM_EN[NC] || String(NC), numEs = NUM_ES[NC] || String(NC), cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
    const clinicsEn = NC === 1 ? 'clinic' : 'clinics', clinicsEs = NC === 1 ? 'clínica' : 'clínicas';
    const t = es ? {
      lang: 'es', navServices: 'Servicios', navTeam: 'Equipo', navInsurance: 'Seguros', navVisit: 'Ubicaciones', navBook: 'Agendar cita', switchLabel: 'English',
      eyebrow: 'Pediatría · Valle del Río Grande', heroA: 'Pacientes pequeños.', heroB: 'Gran atención.',
      heroBody: 'Atención médica completa y cariñosa para recién nacidos, niños, adolescentes y jóvenes, en ' + numEs + ' ' + clinicsEs + ' en ' + cityList('y') + '.',
      ctaBook: 'Agendar una cita', ctaCall: 'Llamar (956) 682-9559',
      chip1: 'Recién nacidos a 21 años', chip2: 'Atendemos sin cita', chip3: NC + ' ' + clinicsEs + ' en el Valle',
      servicesTitle: 'Atención en cada etapa de su crecimiento.', servicesSub: 'Un equipo de confianza para su familia, desde las primeras semanas hasta la juventud.',
      s1: 'Visitas de recién nacido', s1b: 'Primeros chequeos, dudas de alimentación y control del crecimiento en esas primeras semanas.',
      s2: 'Vacunas', s2b: 'Vacunas a tiempo, de bebé a adolescente.', s3: 'Exámenes deportivos', s3b: 'Rápidos, completos y listos para jugar.',
      s4: 'Chequeos de niño sano', s4b: 'Atención completa desde el nacimiento hasta los 21 años para un buen crecimiento y desarrollo.',
      s5: 'Consultas por enfermedad', s5b: 'Fiebre, tos, dolor de oído y enfermedades comunes, con atención personal.',
      s6: 'Vista y audición', s6b: 'Exámenes en el consultorio para detectar problemas a tiempo.',
      walkEyebrow: '¿Sin cita? No hay problema.', walkTitle: 'Atendemos sin cita.', walkBody: 'Agende en línea en menos de dos minutos, o simplemente venga en horario de clínica.',
      teamTitle: 'Su equipo médico.', teamSub: 'Médicos y enfermeros practicantes al servicio de las familias del Valle.',
      md: 'Doctor en Medicina', fnp: 'Enfermero Practicante Familiar',
      insTitle: 'Seguros que aceptamos.', insSub: 'Y muchos más. La cobertura puede cambiar; llámenos para confirmar su plan antes de su visita.',
      insMed: 'Medicaid, CHIP y Medicare', insPriv: 'Seguros privados',
      visitTitle: cap(numEs) + ' ' + clinicsEs + ' en el Valle.', visitSub: 'Elija la más cercana. Todas las citas son con el primer proveedor disponible.', bookHere: 'Agendar aquí',
      resTitle: 'Lecturas confiables para padres', read: 'Leer más', tagline: 'Su salud, nuestra dedicación.', replay: 'Ver intro de nuevo', more: '+ muchos más'
    } : {
      lang: 'en', navServices: 'Services', navTeam: 'Our team', navInsurance: 'Insurance', navVisit: 'Locations', navBook: 'Schedule Appointment', switchLabel: 'Español',
      eyebrow: 'Pediatrics · Rio Grande Valley', heroA: 'Little patients.', heroB: 'Big care.',
      heroBody: 'Caring, comprehensive medical care for newborns, kids, teens and young adults — at ' + numEn + ' ' + clinicsEn + ' in ' + cityList('and') + '.',
      ctaBook: 'Schedule an appointment', ctaCall: 'Call (956) 682-9559',
      chip1: 'Newborn to 21', chip2: 'Walk-ins welcome', chip3: NC + ' Valley ' + clinicsEn,
      servicesTitle: 'Care for every stage of growing up.', servicesSub: 'One trusted team for your family, from the newborn weeks through the young-adult years.',
      s1: 'Newborn visits', s1b: 'First checkups, feeding questions and growth tracking in those precious early weeks.',
      s2: 'Vaccines', s2b: 'On-schedule immunizations, baby to teen.', s3: 'Sports physicals', s3b: 'Quick, thorough, cleared to play.',
      s4: 'Well-child checkups', s4b: 'Comprehensive care from birth through age 21 to keep growth and development on track.',
      s5: 'Sick visits', s5b: 'Fevers, coughs, ear aches and everyday illnesses — with one-on-one attention.',
      s6: 'Vision & hearing', s6b: 'In-office screenings to catch concerns early.',
      walkEyebrow: 'No appointment? No problem.', walkTitle: 'Walk-ins welcome.', walkBody: 'Book online in under two minutes, or simply stop by during clinic hours.',
      teamTitle: 'Your care team.', teamSub: 'Physicians and nurse practitioners caring for Rio Grande Valley families.',
      md: 'Doctor of Medicine', fnp: 'Family Nurse Practitioner',
      insTitle: 'Insurance we accept.', insSub: 'Plus many more. Coverage can change, so please call to confirm your plan before your visit.',
      insMed: 'Medicaid, CHIP & Medicare', insPriv: 'Private insurance',
      visitTitle: cap(numEn) + ' ' + clinicsEn + ' across the Valley.', visitSub: 'Pick the one closest to you. Every visit is with the first available provider.', bookHere: 'Book here',
      resTitle: 'Trusted reading for parents', read: 'Read more', tagline: 'Your Health, Our Dedication.', replay: 'Replay intro', more: '+ many more'
    };

    const b = es ? {
      eyebrow: 'Primer proveedor disponible', title: 'Agende una cita.', sub: 'Unos pasos rápidos y su cita queda confirmada al instante, sin esperar una llamada.',
      steps: ['Clínica', 'Visita', 'Fecha y hora', 'Niño(a)', 'Contacto', 'Revisar'],
      s1t: 'Elija una clínica', s1s: 'Cuatro ubicaciones. Los horarios se muestran en tiempo real.',
      s2t: 'Sobre esta visita', s2s: 'Cuéntenos un poco para preparar la visita.', isPatient: '¿Su hijo(a) ya es paciente?',
      newT: 'Paciente nuevo', newS: 'Primera visita con nosotros', retT: 'Paciente actual', retS: 'Ya nos ha visitado antes',
      reasonQ: 'Motivo de la visita', notes: 'Detalles adicionales', notesReq: 'Describa el motivo *', notesPh: 'Síntomas, desde cuándo, o cualquier cosa que debamos saber',
      sickNote: 'Si su hijo(a) tiene dificultad para respirar, no responde o es una emergencia, llame al 911 de inmediato.',
      s3t: 'Elija fecha y hora', soonest: 'Lo más pronto', takeIt: 'Tomar esta cita', pickDate: 'Fecha', pickDateFirst: 'Elija una fecha para ver los horarios disponibles.',
      noSlots: 'Ya no hay horarios para este día. Pruebe con otra fecha.', morning: 'Mañana', afternoon: 'Tarde', evening: 'Noche', today: 'Hoy', closed: 'Cerrado', full: 'Lleno',
      s4t: 'Información del niño(a)', s4s: 'Atendemos desde el nacimiento hasta los 21 años.',
      childFirst: 'Nombre', childLast: 'Apellido', dob: 'Fecha de nacimiento', sex: 'Sexo', insurance: 'Seguro médico', memberId: 'Número de miembro', optional: 'Opcional',
      newPtTitle: 'Para pacientes nuevos', prevDoc: 'Pediatra anterior', allergies: 'Alergias o condiciones médicas',
      s5t: 'Padre, madre o tutor', s5s: 'Así le confirmaremos la cita.', gFirst: 'Nombre', gLast: 'Apellido', relationship: 'Parentesco', phone: 'Teléfono celular', email: 'Correo electrónico',
      prefLang: 'Idioma preferido', contactPref: 'Mejor forma de contactarle',
      guardianCheck: 'Soy el padre, la madre o el tutor legal de este paciente.', remindCheck: 'Acepto recibir recordatorios de citas por mensaje de texto.',
      s6t: 'Revise y confirme', s6s: 'Verifique que todo esté correcto antes de enviar.', edit: 'Editar',
      terms: 'Su cita queda confirmada al tocar Confirmar cita. ¿Necesita cambiarla? Llame al ' + MAIN_PHONE + '. Para emergencias, llame al 911.',
      err: 'Complete los campos marcados para continuar.', back: 'Atrás', next: 'Continuar', submit: 'Confirmar cita',
      yourVisit: 'Su visita', firstAvail: 'Primer proveedor disponible', firstAvailNote: 'le atenderá uno de nuestros médicos o enfermeros practicantes.',
      emergency: '¿Es una emergencia? Llame al 911.', notSet: 'Pendiente',
      lClinic: 'Clínica', lWhen: 'Fecha y hora', lVisit: 'Visita', lPatient: 'Paciente', lIns: 'Seguro', lContact: 'Contacto',
      requested: 'Cita confirmada', patient: 'Paciente', reason: 'Motivo', provider: 'Proveedor', confirmVia: 'N.º de confirmación',
      bring: 'Traiga la tarjeta del seguro y el registro de vacunas de su hijo(a). Llegue 10 minutos antes.', another: 'Agendar para otro niño(a)', backHome: 'Volver al inicio',
      stepOf: 'Paso {n} de 6', years: 'años', months: 'meses', ageTooOld: 'Atendemos hasta los 21 años', ageFuture: 'Fecha no válida'
    } : {
      eyebrow: 'First available provider', title: 'Schedule a visit.', sub: 'A few quick steps and your appointment is booked instantly \u2014 no waiting for a call back.',
      steps: ['Clinic', 'Visit', 'Date & time', 'Child', 'Contact', 'Review'],
      s1t: 'Choose a clinic', s1s: 'Four locations. Hours and open status update live.',
      s2t: 'About this visit', s2s: 'Tell us a little so we can get ready for you.', isPatient: 'Is your child already a patient?',
      newT: 'New patient', newS: 'First visit with us', retT: 'Returning patient', retS: 'Has been seen here before',
      reasonQ: 'Reason for visit', notes: 'Anything else we should know?', notesReq: 'Please describe the reason *', notesPh: 'Symptoms, how long, or anything we should know',
      sickNote: 'If your child is having trouble breathing, is unresponsive, or this is an emergency, call 911 right away.',
      s3t: 'Pick a date & time', soonest: 'Soonest opening', takeIt: 'Take this time', pickDate: 'Date', pickDateFirst: 'Choose a date to see open times.',
      noSlots: 'No more openings on this day. Try another date.', morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', today: 'Today', closed: 'Closed', full: 'Full',
      s4t: 'About your child', s4s: 'We care for patients from birth through age 21.',
      childFirst: 'First name', childLast: 'Last name', dob: 'Date of birth', sex: 'Sex', insurance: 'Insurance', memberId: 'Member ID', optional: 'Optional',
      newPtTitle: 'For new patients', prevDoc: 'Previous pediatrician', allergies: 'Allergies or medical conditions',
      s5t: 'Parent or guardian', s5s: 'This is how we’ll confirm your appointment.', gFirst: 'First name', gLast: 'Last name', relationship: 'Relationship', phone: 'Mobile phone', email: 'Email',
      prefLang: 'Preferred language', contactPref: 'Best way to reach you',
      guardianCheck: 'I am this patient’s parent or legal guardian.', remindCheck: 'Send me appointment reminders by text message.',
      s6t: 'Review & confirm', s6s: 'Make sure everything looks right before you send it.', edit: 'Edit',
      terms: 'Your appointment is confirmed as soon as you tap Book appointment. Need to change it? Call ' + MAIN_PHONE + '. For emergencies, call 911.',
      err: 'Please complete the highlighted fields to continue.', back: 'Back', next: 'Continue', submit: 'Book appointment',
      yourVisit: 'Your visit', firstAvail: 'First available provider', firstAvailNote: 'you’ll be seen by one of our physicians or nurse practitioners.',
      emergency: 'Is this an emergency? Call 911.', notSet: 'Not selected yet',
      lClinic: 'Clinic', lWhen: 'Date & time', lVisit: 'Visit', lPatient: 'Patient', lIns: 'Insurance', lContact: 'Contact',
      requested: 'Appointment confirmed', patient: 'Patient', reason: 'Reason', provider: 'Provider', confirmVia: 'Confirmation #',
      bring: 'Bring your child’s insurance card and vaccine records, and arrive 10 minutes early.', another: 'Book for another child', backHome: 'Back to home',
      stepOf: 'Step {n} of 6', years: 'years', months: 'months', ageTooOld: 'We see patients through age 21', ageFuture: 'Invalid date'
    };

    // ---- options
    const REASONS = [['well', 'Well-child checkup', 'Chequeo de niño sano'], ['sick', 'Sick visit', 'Consulta por enfermedad'], ['vacc', 'Vaccines', 'Vacunas'], ['phys', 'Sports / school physical', 'Examen deportivo / escolar'], ['newborn', 'Newborn visit', 'Visita de recién nacido'], ['vision', 'Vision & hearing', 'Vista y audición'], ['follow', 'Follow-up', 'Seguimiento'], ['other', 'Other', 'Otro']];
    const reasonLabel = (k) => { const r = REASONS.find((x) => x[0] === k); return r ? (es ? r[2] : r[1]) : ''; };
    const PLANS = ['Superior Health', 'Centene Superior', 'Molina Healthcare', 'UHC Texas CHIP', 'Wellpoint Texas CHIP', 'UHC AARP', 'Aetna', 'Ambetter', 'BCBS', 'Cigna', 'Humana', 'UHC Navigate', 'Friday Gold'];
    const insOpts = [{ v: '', l: es ? 'Seleccione…' : 'Select…' }].concat(PLANS.map((p) => ({ v: p, l: p })), [{ v: 'other', l: es ? 'Otro seguro' : 'Other plan' }, { v: 'self', l: es ? 'Sin seguro / pago propio' : 'No insurance / self-pay' }]);
    const insLabel = (v) => { const o = insOpts.find((x) => x.v === v); return o && v ? o.l : ''; };
    const sexOpts = [{ v: '', l: es ? 'Seleccione…' : 'Select…' }, { v: 'f', l: es ? 'Femenino' : 'Female' }, { v: 'm', l: es ? 'Masculino' : 'Male' }, { v: 'x', l: es ? 'Prefiero no decir' : 'Prefer not to say' }];
    const relOpts = [{ v: '', l: es ? 'Seleccione…' : 'Select…' }, { v: 'mother', l: es ? 'Madre' : 'Mother' }, { v: 'father', l: es ? 'Padre' : 'Father' }, { v: 'grand', l: es ? 'Abuelo(a)' : 'Grandparent' }, { v: 'legal', l: es ? 'Tutor legal' : 'Legal guardian' }, { v: 'self', l: es ? 'Soy el paciente (18–21)' : 'I am the patient (18–21)' }, { v: 'other', l: es ? 'Otro' : 'Other' }];

    // ---- age
    let age = null, ageText = '', ageBad = false;
    if (f.dob) {
      const d = new Date(f.dob + 'T00:00:00');
      if (!isNaN(d)) {
        let mo = (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth()); if (now.getDate() < d.getDate()) mo--;
        age = mo;
        if (d > now) { ageBad = true; ageText = b.ageFuture; }
        else if (mo >= 22 * 12) { ageBad = true; ageText = b.ageTooOld; }
        else ageText = mo < 24 ? mo + ' ' + b.months : Math.floor(mo / 12) + ' ' + b.years;
      }
    }

    // ---- dates & slots
    const taken = (dt, m) => { const x = S.booked[iso(dt) + '|' + m]; return !!x && x.booked >= x.capacity; };
    const slotsFor = (L, dt) => {
      const out = []; const isToday = iso(dt) === iso(now);
      for (const r of L.h[dt.getDay()]) for (let m = r[0]; m + L.step <= r[1]; m += L.step) { if (isToday && m <= nowMin + 45) continue; out.push({ m: m, taken: taken(dt, m) }); }
      return out;
    };
    const days = [];
    for (let i = 0; i < (curLoc ? curLoc.days : 14); i++) { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i); days.push(d); }
    let first = null;
    if (curLoc) { for (const d of days) { const s = slotsFor(curLoc, d).find((x) => !x.taken); if (s) { first = { d: d, m: s.m }; break; } } }
    const longDate = (d) => d.toLocaleDateString(loc, { weekday: 'long', month: 'long', day: 'numeric' });
    const shortDate = (d) => d.toLocaleDateString(loc, { weekday: 'short', month: 'short', day: 'numeric' });
    const selDate = f.date ? new Date(f.date + 'T00:00:00') : null;
    const whenLabel = selDate && f.time >= 0 ? shortDate(selDate) + ' · ' + fmtT(f.time) : '';
    const whenLong = selDate && f.time >= 0 ? longDate(selDate) + ' · ' + fmtT(f.time) : '';

    const dates = days.map((d, i) => {
      const k = iso(d), sl = curLoc ? slotsFor(curLoc, d) : [], closed = !curLoc || !sl.length, full = !closed && !sl.some((x) => !x.taken), off = closed || full, sel = f.date === k;
      return { dow: i === 0 ? b.today : d.toLocaleDateString(loc, { weekday: 'short' }).replace('.', ''), num: d.getDate(), note: closed ? b.closed : full ? b.full : d.toLocaleDateString(loc, { month: 'short' }).replace('.', ''),
        closed: off, op: off ? '.4' : '1', cur: off ? 'not-allowed' : 'pointer', bd: sel ? '#0B1633' : '#E2DFD2', bg: sel ? '#0B1633' : '#FFFFFF', fg: sel ? '#FFFFFF' : '#0B1633',
        pick: () => { if (!off) this.setF({ date: k, time: -1 }); } };
    });
    let slotGroups = [], noSlots = false;
    if (curLoc && selDate) {
      const sl = slotsFor(curLoc, selDate);
      const mk = (x) => { const sel = f.time === x.m; return { label: fmtT(x.m), aria: fmtT(x.m) + (x.taken ? ' — ' + b.full : ''), taken: x.taken, td: x.taken ? 'line-through' : 'none', cur: x.taken ? 'not-allowed' : 'pointer',
        bd: sel ? '#C8DA2E' : x.taken ? '#EEEBE0' : '#D9D5C5', bg: sel ? '#C8DA2E' : x.taken ? '#F6F4EC' : '#FFFFFF', fg: x.taken ? '#A39F90' : '#0B1633', pick: () => { if (!x.taken) this.setF({ time: x.m }); } }; };
      const g = [[b.morning, '#5AA9E6', (m) => m < 720], [b.afternoon, '#C8DA2E', (m) => m >= 720 && m < 1020], [b.evening, '#1B3A7A', (m) => m >= 1020]];
      slotGroups = g.map((x) => ({ label: x[0], dot: x[1], slots: sl.filter((s) => x[2](s.m)).map(mk) })).filter((x) => x.slots.length);
      noSlots = !sl.some((x) => !x.taken);
    }

    // ---- validation
    const digits = f.phone.replace(/\D/g, '');
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email);
    const need = {
      1: { loc: !!f.loc },
      2: { status: !!f.status, reason: !!f.reason, notes: f.reason !== 'other' || f.notes.trim().length > 2 },
      3: { date: !!f.date, time: f.time >= 0 },
      4: { cf: !!f.cf.trim(), cl: !!f.cl.trim(), dob: !!f.dob && !ageBad, ins: !!f.ins },
      5: { gf: !!f.gf.trim(), gl: !!f.gl.trim(), rel: !!f.rel, phone: digits.length === 10, email: emailOk, guardian: !!f.guardian },
      6: {}
    };
    const valid = (n) => Object.values(need[n]).every(Boolean);
    const maxReach = (() => { let n = 1; while (n < 6 && valid(n)) n++; return n; })();
    const errC = (step, k) => (S.showErr && S.step === step && !need[step][k]) ? '#D93025' : '#D9D5C5';
    const err = { notes: errC(2, 'notes'), cf: errC(4, 'cf'), cl: errC(4, 'cl'), dob: errC(4, 'dob'), ins: errC(4, 'ins'), gf: errC(5, 'gf'), gl: errC(5, 'gl'), rel: errC(5, 'rel'), phone: errC(5, 'phone'), email: errC(5, 'email'), guardian: S.showErr && S.step === 5 && !f.guardian ? '#D93025' : '#E2DFD2' };

    // ---- input handlers
    const val = (e) => (e && e.target ? e.target.value : e);
    const on = {};
    ['notes', 'cf', 'cl', 'dob', 'sex', 'ins', 'member', 'allergies', 'prev', 'gf', 'gl', 'rel', 'email'].forEach((k) => { on[k] = (e) => this.setF({ [k]: val(e) }); });
    on.phone = (e) => { const d = String(val(e)).replace(/\D/g, '').slice(0, 10); const p = d.length > 6 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : d.length > 3 ? '(' + d.slice(0, 3) + ') ' + d.slice(3) : d; this.setF({ phone: p }); };
    on.guardianT = () => this.setF({ guardian: !f.guardian });
    on.remindT = () => this.setF({ remind: !f.remind });

    const chip = (sel) => ({ bd: sel ? '#0B1633' : '#D9D5C5', bg: sel ? '#0B1633' : '#FFFFFF', fg: sel ? '#FFFFFF' : '#0B1633' });
    const locCards = LOCS.map((L) => { const st = statusOf(L), sel = f.loc === L.id;
      return { city: L.city, area: L.area, addr: L.addr, lines: linesOf(L), status: st.text, map: mapOf(L), dirLabel: (es ? 'Cómo llegar a ' : 'Directions to ') + L.addr,
        stBg: st.open ? '#E3F3C6' : '#F1EFE6', stFg: st.open ? '#2F5A06' : '#5C5A4E', stBgD: st.open ? 'rgba(200,218,46,.16)' : 'rgba(255,255,255,.08)', stFgD: st.open ? '#C8DA2E' : '#B9C4DE',
        bd: sel ? '#0B1633' : '#E2DFD2', bg: sel ? '#F2F7DA' : '#FFFFFF', sh: sel ? '0 14px 30px rgba(11,22,51,.12)' : 'none', ringBd: sel ? '#0B1633' : '#D9D5C5', ringBg: sel ? '#0B1633' : '#FFFFFF', chk: sel ? '#C8DA2E' : 'transparent',
        pick: () => this.setF({ loc: L.id, date: '', time: -1 }), book: () => this.openBook(L.id) }; });

    const statusOpts = [['new', b.newT, b.newS], ['returning', b.retT, b.retS]].map((o) => { const sel = f.status === o[0];
      return { title: o[1], sub: o[2], bd: sel ? '#0B1633' : (S.showErr && S.step === 2 && !f.status ? '#D93025' : '#E2DFD2'), bg: sel ? '#0B1633' : '#FFFFFF', fg: sel ? '#FFFFFF' : '#0B1633', pick: () => this.setF({ status: o[0] }) }; });
    const reasonOpts = REASONS.map((r) => Object.assign({ label: es ? r[2] : r[1], pick: () => this.setF({ reason: r[0] }) }, chip(f.reason === r[0]), (S.showErr && S.step === 2 && !f.reason) ? { bd: '#D93025' } : {}));
    const langOpts = [['en', 'English'], ['es', 'Español']].map((o) => Object.assign({ label: o[1], pick: () => this.setF({ plang: o[0] }) }, chip(f.plang === o[0])));
    const CONTACT = [['text', es ? 'Mensaje' : 'Text'], ['call', es ? 'Llamada' : 'Call'], ['email', 'Email']];
    const contactOpts = CONTACT.map((o) => Object.assign({ label: o[1], pick: () => this.setF({ contact: o[0] }) }, chip(f.contact === o[0])));
    const contactLabel = (CONTACT.find((c) => c[0] === f.contact) || ['', ''])[1];

    // ---- stepper, summary, review
    const stepper = b.steps.map((label, i) => { const n = i + 1, cur = S.step === n, doneS = n < S.step || (n < maxReach && n !== S.step), can = n <= maxReach;
      return { label: label, mark: doneS && !cur ? '✓' : String(n), bd: cur ? '#C8DA2E' : 'rgba(255,255,255,.18)', bg: cur ? '#C8DA2E' : 'transparent', fg: cur ? '#0B1633' : can ? '#FFFFFF' : '#6F7C99',
        dotBg: cur ? '#0B1633' : doneS ? '#C8DA2E' : 'rgba(255,255,255,.1)', dotFg: cur ? '#C8DA2E' : doneS ? '#0B1633' : '#B9C4DE', cur: can ? 'pointer' : 'default',
        go: () => { if (can) this.setState({ step: n, showErr: false }); } }; });
    const locName = curLoc ? curLoc.city + ' · ' + curLoc.area : '';
    const childName = (f.cf + ' ' + f.cl).trim();
    const visitText = [f.status ? (f.status === 'new' ? b.newT : b.retT) : '', reasonLabel(f.reason)].filter(Boolean).join(' · ');
    const sumRow = (label, v) => ({ label: label, value: v || b.notSet, fg: v ? '#FFFFFF' : '#6F7C99', dotBg: v ? '#C8DA2E' : 'rgba(255,255,255,.1)', chk: v ? '#0B1633' : 'transparent' });
    const summary = [sumRow(b.lClinic, locName), sumRow(b.lWhen, whenLabel), sumRow(b.lVisit, visitText), sumRow(b.lPatient, childName ? childName + (ageText && !ageBad ? ' · ' + ageText : '') : ''), sumRow(b.lIns, insLabel(f.ins)), sumRow(b.lContact, f.gf ? (f.gf + ' ' + f.gl).trim() + (f.phone ? ' · ' + f.phone : '') : '')];
    const ed = (n) => () => this.setState({ step: n, showErr: false });
    const review = [
      { label: b.lClinic, value: locName, sub: curLoc ? curLoc.addr : '', edit: ed(1) },
      { label: b.lWhen, value: whenLong, sub: b.firstAvail, edit: ed(3) },
      { label: b.lVisit, value: visitText, sub: f.notes, edit: ed(2) },
      { label: b.lPatient, value: childName + (ageText && !ageBad ? ' · ' + ageText : ''), sub: f.dob ? new Date(f.dob + 'T00:00:00').toLocaleDateString(loc, { month: 'long', day: 'numeric', year: 'numeric' }) : '', edit: ed(4) },
      { label: b.lIns, value: insLabel(f.ins), sub: f.member, edit: ed(4) },
      { label: b.lContact, value: (f.gf + ' ' + f.gl).trim() + (f.rel ? ' (' + (relOpts.find((r) => r.v === f.rel) || {}).l + ')' : ''), sub: [f.phone, f.email, contactLabel].filter(Boolean).join(' · '), edit: ed(5) }
    ];

    const okNow = valid(S.step);
    const split = (s, start) => s.split('').map((ch, i) => ({ ch: ch === ' ' ? ' ' : ch, d: (start + i * 0.028).toFixed(3) + 's' }));
    const mq = en ? ['Newborn visits', 'Vaccines', 'Sports physicals', 'Walk-ins welcome', 'Vision & hearing', CITIES.join(' · ')] : ['Recién nacidos', 'Vacunas', 'Exámenes deportivos', 'Sin cita', 'Vista y audición', CITIES.join(' · ')];
    const steps = en ? [['Book or walk in', 'Schedule online in minutes, or stop by during clinic hours.'], ['Bring your card', 'Bring your child’s insurance card and vaccine records.'], ['See your provider', 'One-on-one, unhurried time with our care team.']]
                     : [['Agende o venga', 'Agende en línea en minutos o visítenos en horario de clínica.'], ['Traiga su tarjeta', 'Traiga la tarjeta de seguro y el registro de vacunas de su hijo.'], ['Vea a su proveedor', 'Atención personal y sin prisas de nuestro equipo.']];
    const resources = [
      { src: 'KidsHealth', title: en ? 'Everyday child health questions, answered' : 'Respuestas a preguntas de salud infantil', href: 'https://kidshealth.org/' },
      { src: 'KidsHealth', title: en ? 'Fevers: when to worry and how to check' : 'La fiebre: cuándo preocuparse y cómo medirla', href: 'https://kidshealth.org/en/parents/fever.html' },
      { src: 'Mayo Clinic', title: en ? 'Nutrition for kids: healthy eating guidelines' : 'Nutrición infantil: guía de alimentación sana', href: 'https://www.mayoclinic.org/healthy-lifestyle/childrens-health/in-depth/nutrition-for-kids/art-20049335' }
    ];
    const navTo = (id) => (e) => { try { e && e.preventDefault && e.preventDefault(); } catch (x) {} this.goSection(id); };

    const TEAMC = [['#C8DA2E', '#0B1633', '#0B1633', '#C8DA2E', '#24310A'], ['#5AA9E6', '#0B1633', '#FFFFFF', '#1B3A7A', '#0B1633'], ['#1B3A7A', '#FFFFFF', '#C8DA2E', '#0B1633', '#C8D3EE'], ['#E9E5D6', '#0B1633', '#1B3A7A', '#FFFFFF', '#4A5468']];
    const initials = (n) => { const w = n.replace(/^Dr\.?\s+/i, '').split(/[\s,]+/).filter((x) => /^[A-ZÁÉÍÓÚÑ]/.test(x) && !/^(MD|M\.D\.|FNP|DO|D\.O\.|PA|PA-C|PNP|NP|FAAP|F\.A\.A\.P\.)$/i.test(x)); return w.length ? (w[0][0] + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase() : '•'; };
    const team = (S.provs || DEFAULT_PROVIDERS).map((pr, i) => { const c = TEAMC[i % 4]; return { photo: pr.photo_url || '', name: pr.full_name, title: es ? pr.title_es : pr.title_en, ini: initials(pr.full_name), bg: c[0], fg: c[1], mbg: c[2], mfg: c[3], sub: c[4] }; });
    const B = S.banner, btone = { lime: ['#C8DA2E', '#0B1633'], navy: ['#1B3A7A', '#FFFFFF'], alert: ['#C62828', '#FFFFFF'] };
    const banner = B && B.on && (es ? (B.es || B.en) : (B.en || B.es)) ? { text: es ? (B.es || B.en) : (B.en || B.es), bg: (btone[B.tone] || btone.lime)[0], fg: (btone[B.tone] || btone.lime)[1] } : null;
    return {
      team: team, banner: banner, cityLine: CITIES.join(' · '),
      showIntro: S.phase === 'intro', showLang: S.phase === 'lang', showSite: S.phase === 'site',
      handsCls: S.exiting ? 'out' : '',
      handD: 'M70 236 C66 208 54 188 42 170 L14 132 C5 119 19 104 32 114 L58 142 L52 64 C51 48 70 47 71 62 L76 118 L80 38 C81 22 101 22 101 38 L100 116 L109 44 C111 29 129 31 128 46 L121 122 L135 78 C139 64 156 68 153 82 L140 150 C135 186 130 208 132 236 Z',
      letters1: split('ATHANASI ORFANOS, M.D.', 3.0), letters2: split('PEDIATRICS', 3.35),
      t: t, b: Object.assign({}, b, S.bookErr ? { err: S.bookErr } : {}, S.submitting ? { submit: es ? 'Confirmando…' : 'Booking…' } : {}), f: f, on: on, err: err,
      isHome: S.view === 'home', isBook: S.view === 'book', tabBg: S.view === 'book' ? '#FFFFFF' : '#C8DA2E',
      marquee: mq.concat(mq),
      nums: en ? [{ big: '0–21', label: 'Ages we care for, from day one to young adulthood' }, { big: String(NC), label: cap(clinicsEn) + ' in ' + cityList('and') }, { big: '7', label: 'Days a week — our Trenton Rd clinic is open Sundays' }]
               : [{ big: '0–21', label: 'Edades que atendemos, desde el primer día hasta la juventud' }, { big: String(NC), label: cap(clinicsEs) + ' en ' + cityList('y') }, { big: '7', label: 'Días a la semana — la clínica de Trenton Rd abre los domingos' }],
      steps: steps.map((s, i) => ({ n: '0' + (i + 1), title: s[0], body: s[1] })),
      resources: resources, homeLocs: locCards, locs: locCards,
      insA: ['Superior Health', 'Centene Superior', 'Molina Healthcare', 'UHC Texas CHIP', 'Wellpoint Texas CHIP', 'UHC AARP', t.more],
      insB: ['Aetna', 'Ambetter', 'BCBS', 'Cigna', 'Humana', 'UHC Navigate', 'Friday Gold', t.more],
      nav: { home: () => { this.setState({ view: 'home' }); this.top(); }, services: navTo('services'), team: navTo('team'), insurance: navTo('insurance'), visit: navTo('visit') },
      openBook: () => this.openBook(),
      done: S.done, notDone: !S.done,
      s1: S.step === 1, s2: S.step === 2, s3: S.step === 3, s4: S.step === 4, s5: S.step === 5, s6: S.step === 6,
      stepper: stepper, progress: Math.round(((S.done ? 6 : S.step - 1) / 6) * 100) + '%', stepOf: b.stepOf.replace('{n}', S.step),
      statusOpts: statusOpts, reasonOpts: reasonOpts, isSick: f.reason === 'sick', notesLabel: f.reason === 'other' ? b.notesReq : b.notes,
      s3sub: curLoc ? (es ? 'Clínica ' : '') + locName + (es ? ' · primer proveedor disponible.' : ' clinic · first available provider.') : '',
      hasFirst: !!first, firstLabel: first ? (iso(first.d) === iso(now) ? b.today + ' · ' + fmtT(first.m) : shortDate(first.d) + ' · ' + fmtT(first.m)) : '',
      takeFirst: () => { if (first) this.setF({ date: iso(first.d), time: first.m }); },
      dates: dates, hasDate: !!selDate, noDate: !selDate, slotGroups: slotGroups, noSlots: noSlots,
      todayIso: iso(now), hasAge: !!ageText, ageText: ageText, ageBg: ageBad ? '#FDECEC' : '#E3F3C6', ageFg: ageBad ? '#8A1C1C' : '#2F5A06',
      sexOpts: sexOpts, insOpts: insOpts, relOpts: relOpts, isNew: f.status === 'new',
      langOpts: langOpts, contactOpts: contactOpts,
      review: review, summary: summary,
      showErr: S.showErr, canBack: S.step > 1, notLast: S.step < 6, isLast: S.step === 6,
      nextBg: okNow ? '#0B1633' : '#C9C6B8', nextFg: okNow ? '#FFFFFF' : '#FFFFFF',
      back: () => { this.setState({ step: Math.max(1, S.step - 1), showErr: false }); },
      next: () => { if (valid(S.step)) { this.setState({ step: S.step + 1, showErr: false }); } else this.setState({ showErr: true }); },
      submit: () => this.submit(),
      doneTitle: (es ? '¡Listo, ' : 'You’re all set, ') + (f.gf || '') + '!',
      doneBody: es ? 'Su cita está confirmada. Guarde su número de confirmación. ¿Necesita cambiarla? Llame al ' + MAIN_PHONE + '.' : 'Your appointment is confirmed \u2014 save your confirmation number. Need to reschedule? Call ' + MAIN_PHONE + '.',
      sum: { when: whenLong, loc: curLoc ? locName + ' — ' + curLoc.addr : '', child: childName, reason: reasonLabel(f.reason), contact: S.conf || '—' },
      bookAnother: () => { const g = this.state.f; const nf = Object.assign(this.blank(g.plang), { loc: g.loc, gf: g.gf, gl: g.gl, rel: g.rel, phone: g.phone, email: g.email, contact: g.contact, guardian: g.guardian, remind: g.remind }); this.setState({ f: nf, step: 2, done: false, showErr: false, conf: '', bookErr: '' }); this.top(); },
      skip: () => { this.clear(); this.setState({ phase: 'lang', exiting: false }); },
      pickEn: () => this.go('en'), pickEs: () => this.go('es'),
      toggle: () => this.setState({ lang: en ? 'es' : 'en' }),
      replay: () => { this.setState({ phase: 'intro', exiting: false, view: 'home' }); this.startIntro(); this.top(); }
    };
  }
  render() {
    const v = this.renderVals();
    return html`<div style="min-height: 100vh; position: relative; overflow-x: hidden">

${v.showIntro && html`
<div style="position: relative; height: 100vh; min-height: 520px; background: #0B1633; overflow: hidden">
<svg viewBox="0 0 400 400" style="position: absolute; left: 50%; top: 46%; width: min(64vw, 52vh, 380px); height: auto; transform: translate(-50%, -50%); overflow: visible" role="img" aria-label="Athanasi Orfanos, M.D. Pediatrics logo">
<defs><clipPath id="oc"><circle cx="200" cy="200" r="185"></circle></clipPath><filter id="sh" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="-6" dy="10" stdDeviation="9" flood-color="#0B1633" flood-opacity=".3"></feDropShadow></filter></defs>
<circle class="fb" cx="200" cy="200" r="185" fill="none" stroke="#C8DA2E" stroke-width="3" style="animation: ripple 1.3s .55s cubic-bezier(.2,.7,.3,1) both"></circle>
<circle class="fb" cx="200" cy="200" r="185" fill="none" stroke="#5AA9E6" stroke-width="2" style="animation: ripple 1.6s .8s cubic-bezier(.2,.7,.3,1) both"></circle>
<circle class="fb" cx="200" cy="200" r="185" fill="#C8DA2E" style="animation: pop .9s .15s cubic-bezier(.34,1.56,.64,1) both"></circle>
<g class=${v.handsCls} style="transform-box: view-box; transform-origin: 200px 200px">
<g transform="translate(92 70) scale(1.25) rotate(-12 100 140)"><g class="fb" style="animation: rise 1s .7s cubic-bezier(.22,1,.36,1) both">
<path d=${v.handD} pathLength="1" fill="#1B3A7A" fill-opacity="0" stroke="#1B3A7A" stroke-width="6" stroke-linejoin="round" stroke-dasharray="1" stroke-dashoffset="1" style="animation: draw 1s .75s cubic-bezier(.65,0,.35,1) forwards, fillin .55s 1.35s ease-out forwards"></path>
</g></g>
<g transform="translate(170 140) scale(.95) rotate(22 100 140)"><g class="fb" filter="url(#sh)" style="animation: land .95s 1.85s cubic-bezier(.34,1.3,.64,1) both">
<path d=${v.handD} fill="#5AA9E6" stroke="#5AA9E6" stroke-width="6" stroke-linejoin="round" transform="translate(200 0) scale(-1 1)"></path>
<g class="fb" style="animation: cross .6s 2.6s cubic-bezier(.34,1.7,.64,1) both"><rect x="90" y="140" width="20" height="56" rx="4" fill="#FFFFFF"></rect><rect x="72" y="158" width="56" height="20" rx="4" fill="#FFFFFF"></rect></g>
</g></g>
<g clip-path="url(#oc)"><rect x="160" y="-100" width="70" height="600" fill="#FFFFFF" opacity=".35" style="animation: shine 1.1s 2.95s cubic-bezier(.45,0,.2,1) both"></rect></g>
</g>
</svg>
<div class=${v.handsCls} style="position: absolute; left: 0; right: 0; top: calc(46% + min(64vw, 52vh, 380px) * .5 + 24px); text-align: center; padding: 0 20px">
<div class="d" style="font-size: clamp(20px, 3.2vw, 30px); font-weight: 800; letter-spacing: .04em; color: #FFFFFF; line-height: 1.1">${v.letters1.map((c) => html`<span style="display: inline-block; animation: letter .6s ${c.d} cubic-bezier(.22,1,.36,1) both">${c.ch}</span>`)}</div>
<div class="d" style="display: inline-block; position: relative; margin-top: 8px; font-size: clamp(20px, 3.2vw, 30px); font-weight: 800; letter-spacing: .3em; color: #C8DA2E; line-height: 1.2; padding-left: .3em">${v.letters2.map((c) => html`<span style="display: inline-block; animation: letter .6s ${c.d} cubic-bezier(.22,1,.36,1) both">${c.ch}</span>`)}
<div style="position: absolute; left: 0; right: 0; bottom: -8px; height: 3px; border-radius: 3px; background: #5AA9E6; transform-origin: left; animation: bar .7s 3.55s cubic-bezier(.65,0,.35,1) both"></div></div>
</div>
<button onClick=${v.skip} style="position: absolute; bottom: 24px; right: 24px; min-height: 44px; padding: 0 18px; border-radius: 999px; border: 1px solid rgba(255,255,255,.25); background: transparent; color: #FFFFFF; font: 600 14px 'Inter', sans-serif; cursor: pointer">Skip intro</button>
</div>
`}

${v.showLang && html`
<div style="position: relative; height: 100vh; min-height: 560px; background: #0B1633">
<div class="split" style="position: absolute; inset: 0; display: flex; animation: reveal 1.05s cubic-bezier(.65,0,.35,1) both">
<button class="half" onClick=${v.pickEn} aria-label="Continue in English" style="position: relative; border: none; margin: 0; padding: 48px; background: #1B3A7A; color: #FFFFFF; cursor: pointer; text-align: left; display: flex; flex-direction: column; justify-content: flex-end; overflow: hidden; font-family: 'Inter', sans-serif">
<svg viewBox="0 0 400 400" aria-hidden="true" style="position: absolute; left: -60px; top: -40px; width: 520px; opacity: .12; animation: bob 8s ease-in-out infinite"><path d=${v.handD} fill="#FFFFFF" transform="translate(92 70) scale(1.25) rotate(-12 100 140)"></path></svg>
<span style="position: relative; font-size: 15px; font-weight: 600; letter-spacing: .14em; text-transform: uppercase; color: #C8DA2E">Welcome</span>
<span class="d" style="position: relative; display: flex; align-items: center; gap: 20px; font-size: clamp(56px, 8vw, 120px); font-weight: 800; letter-spacing: -0.04em; line-height: .95; margin-top: 10px">English<svg class="arw" width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#C8DA2E" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"></path></svg></span>
</button>
<button class="half" onClick=${v.pickEs} aria-label="Continuar en español" style="position: relative; border: none; margin: 0; padding: 48px; background: #C8DA2E; color: #0B1633; cursor: pointer; text-align: right; display: flex; flex-direction: column; justify-content: flex-end; align-items: flex-end; overflow: hidden; font-family: 'Inter', sans-serif">
<svg viewBox="0 0 400 400" aria-hidden="true" style="position: absolute; right: -60px; top: -40px; width: 520px; opacity: .14; animation: bob 9s 1s ease-in-out infinite"><path d=${v.handD} fill="#1B3A7A" transform="translate(200 40) scale(-1.25 1.25) rotate(-12 100 140)"></path></svg>
<span style="position: relative; font-size: 15px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: #1B3A7A">Bienvenidos</span>
<span class="d" style="position: relative; display: flex; align-items: center; gap: 20px; font-size: clamp(56px, 8vw, 120px); font-weight: 800; letter-spacing: -0.04em; line-height: .95; margin-top: 10px">Español<svg class="arw" width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#1B3A7A" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"></path></svg></span>
</button>
<div aria-hidden="true" style="position: absolute; inset: 0; background: #C8DA2E; pointer-events: none; animation: fo .7s .3s cubic-bezier(.4,0,.2,1) forwards"></div>
<div class="langcard" style="position: absolute; left: 50%; top: 46%; transform: translate(-50%, -50%); pointer-events: none"><div style="animation: fade .8s .7s cubic-bezier(.22,1,.36,1) both">
<div style="background: #FFFFFF; border-radius: 28px; padding: 22px 26px; box-shadow: 0 30px 70px rgba(11,22,51,.35); text-align: center"><img src="orfanos-logo.png" alt="Athanasi Orfanos, M.D. Pediatrics" style="width: 180px; height: auto; display: block" /><div style="margin-top: 10px; font-size: 13px; font-weight: 600; color: #4A5468">Choose your language · Elija su idioma</div></div></div>
</div>
</div>
</div>
`}

${v.showSite && html`
<div lang=${v.t.lang}>
${v.banner ? html`<div role="status" style="position: relative; z-index: 21; background: ${v.banner.bg}; color: ${v.banner.fg}; text-align: center; padding: 12px 20px; font-size: 15px; font-weight: 700; line-height: 1.4">${v.banner.text}</div>` : null}
<header style="position: sticky; top: 0; z-index: 20; padding: 16px 20px">
<div style="max-width: 1280px; margin: 0 auto; display: flex; flex-wrap: wrap; align-items: center; gap: 12px 22px; background: rgba(11,22,51,.84); backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); border: 1px solid rgba(255,255,255,.12); border-radius: 22px; padding: 10px 12px 10px 16px; color: #FFFFFF">
<button onClick=${v.nav.home} aria-label="Home" style="display: flex; align-items: center; gap: 10px; background: none; border: none; padding: 0; color: #FFFFFF; cursor: pointer; min-height: 44px">
<svg viewBox="0 0 400 400" width="42" height="42" aria-hidden="true"><circle cx="200" cy="200" r="185" fill="#C8DA2E"></circle><path d=${v.handD} fill="#1B3A7A" transform="translate(92 70) scale(1.25) rotate(-12 100 140)"></path><path d=${v.handD} fill="#5AA9E6" transform="translate(170 140) scale(.95) rotate(22 100 140) translate(200 0) scale(-1 1)"></path></svg>
<span class="d" style="line-height: 1; text-align: left"><span style="display: block; font-size: 18px; font-weight: 800">Orfanos</span><span style="display: block; font-size: 11px; font-weight: 700; letter-spacing: .26em; color: #C8DA2E; margin-top: 3px">PEDIATRICS</span></span>
</button>
<nav class="hnav" style="display: flex; flex-wrap: wrap; gap: 2px 22px; flex: 1 1 300px; justify-content: center; font-size: 15px; font-weight: 500">
<a href="#services" onClick=${v.nav.services} style="color: #FFFFFF; text-decoration: none; padding: 12px 0">${v.t.navServices}</a>
<a href="#team" onClick=${v.nav.team} style="color: #FFFFFF; text-decoration: none; padding: 12px 0">${v.t.navTeam}</a>
<a href="#insurance" onClick=${v.nav.insurance} style="color: #FFFFFF; text-decoration: none; padding: 12px 0">${v.t.navInsurance}</a>
<a href="#visit" onClick=${v.nav.visit} style="color: #FFFFFF; text-decoration: none; padding: 12px 0">${v.t.navVisit}</a>
</nav>
<button onClick=${v.toggle} style="min-height: 44px; padding: 0 14px; border-radius: 14px; border: 1px solid rgba(255,255,255,.22); background: transparent; color: #FFFFFF; font: 600 14px 'Inter', sans-serif; cursor: pointer">${v.t.switchLabel}</button>
<a href="tel:+19566829559" aria-label="Call (956) 682-9559" style="display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; border-radius: 14px; border: 1px solid rgba(255,255,255,.22); color: #FFFFFF"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"></path></svg></a>
<button class="lift" onClick=${v.openBook} style="display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 18px; border-radius: 14px; border: none; background: ${v.tabBg}; color: #0B1633; font: 700 15px 'Inter', sans-serif; cursor: pointer"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"></rect><path d="M3 10h18M8 3v4M16 3v4"></path></svg>${v.t.navBook}</button>
</div>
</header>

${v.isHome && html`
<div>
<section style="position: relative; background: #0B1633; color: #FFFFFF; overflow: hidden; margin-top: -86px; padding-top: 86px">
<div style="max-width: 1280px; margin: 0 auto; padding: 56px 24px 110px; display: flex; flex-wrap: wrap; gap: 48px; align-items: center">
<div style="flex: 1.2 1 520px; min-width: 0; animation: fade 1s .1s cubic-bezier(.22,1,.36,1) both">
<div style="display: inline-flex; align-items: center; gap: 10px; font-size: 14px; font-weight: 600; letter-spacing: .12em; text-transform: uppercase; color: #C8DA2E"><span style="width: 32px; height: 2px; background: #C8DA2E"></span>${v.t.eyebrow}</div>
<h1 style="margin: 22px 0 26px; font-size: clamp(52px, 7.4vw, 108px); line-height: .92; font-weight: 800; letter-spacing: -0.045em">${v.t.heroA}<br /><span style="color: #C8DA2E">${v.t.heroB}</span></h1>
<p style="margin: 0 0 38px; font-size: 19px; line-height: 1.6; color: #B9C4DE; max-width: 520px">${v.t.heroBody}</p>
<div style="display: flex; flex-wrap: wrap; gap: 12px">
<button class="lift" onClick=${v.openBook} style="display: inline-flex; align-items: center; gap: 12px; min-height: 60px; padding: 0 30px; border-radius: 18px; border: none; background: #C8DA2E; color: #0B1633; font: 700 17px 'Inter', sans-serif; cursor: pointer">${v.t.ctaBook}<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"></path></svg></button>
<a class="lift" href="tel:+19566829559" style="display: inline-flex; align-items: center; min-height: 60px; padding: 0 30px; border-radius: 18px; border: 1px solid rgba(255,255,255,.3); color: #FFFFFF; font-weight: 600; font-size: 17px; text-decoration: none">${v.t.ctaCall}</a>
</div>
</div>
<div style="flex: 1 1 400px; min-width: 0; display: flex; justify-content: center; animation: fade 1.1s .3s cubic-bezier(.22,1,.36,1) both">
<div style="position: relative; width: min(100%, 500px); aspect-ratio: 1">
<div style="position: absolute; inset: -4%; border-radius: 50%; border: 2px dashed rgba(200,218,46,.35); animation: spin 40s linear infinite"></div>
<svg viewBox="0 0 400 400" style="position: absolute; inset: 0; width: 100%; height: 100%; animation: bob 7s ease-in-out infinite" role="img" aria-label="Orfanos Pediatrics hands logo"><circle cx="200" cy="200" r="185" fill="#C8DA2E"></circle><path d=${v.handD} fill="#1B3A7A" stroke="#1B3A7A" stroke-width="6" stroke-linejoin="round" transform="translate(92 70) scale(1.25) rotate(-12 100 140)"></path><g transform="translate(170 140) scale(.95) rotate(22 100 140)"><path d=${v.handD} fill="#5AA9E6" stroke="#5AA9E6" stroke-width="6" stroke-linejoin="round" transform="translate(200 0) scale(-1 1)"></path><rect x="90" y="140" width="20" height="56" rx="4" fill="#FFFFFF"></rect><rect x="72" y="158" width="56" height="20" rx="4" fill="#FFFFFF"></rect></g></svg>
<div style="position: absolute; left: -6%; top: 14%; background: #FFFFFF; color: #0B1633; border-radius: 16px; padding: 12px 16px; font-size: 14px; font-weight: 700; box-shadow: 0 16px 40px rgba(0,0,0,.3); animation: bob 6s .5s ease-in-out infinite">${v.t.chip1}</div>
<div style="position: absolute; right: -4%; top: 46%; background: #5AA9E6; color: #0B1633; border-radius: 16px; padding: 12px 16px; font-size: 14px; font-weight: 700; box-shadow: 0 16px 40px rgba(0,0,0,.3); animation: bob 7s 1.4s ease-in-out infinite">${v.t.chip2}</div>
<div style="position: absolute; left: 8%; bottom: 2%; background: #FFFFFF; color: #0B1633; border-radius: 16px; padding: 12px 16px; font-size: 14px; font-weight: 700; box-shadow: 0 16px 40px rgba(0,0,0,.3); animation: bob 6.5s 2.2s ease-in-out infinite">${v.t.chip3}</div>
</div>
</div>
</div>
</section>

<div style="background: #C8DA2E; overflow: hidden; padding: 20px 0; border-top: 1px solid #0B1633; border-bottom: 1px solid #0B1633">
<div class="d" style="display: flex; width: max-content; animation: marq 32s linear infinite; font-size: 28px; font-weight: 800; letter-spacing: -0.01em; color: #0B1633; white-space: nowrap">
${v.marquee.map((m) => html`<span style="display: inline-flex; align-items: center; gap: 28px; padding-right: 28px">${m}<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z" fill="#1B3A7A"></path></svg></span>`)}
</div>
</div>

<section style="max-width: 1280px; margin: 0 auto; padding: 96px 24px 40px">
<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); border-top: 1px solid #0B1633">
${v.nums.map((n) => html`
<div class="rv" style="padding: 32px 24px 8px 0"><div class="d" style="font-size: clamp(64px, 8vw, 110px); font-weight: 800; letter-spacing: -0.05em; line-height: .9; color: #1B3A7A">${n.big}</div><div style="margin-top: 14px; font-size: 17px; font-weight: 600; max-width: 260px; line-height: 1.4">${n.label}</div></div>
`)}
</div>
</section>

<section id="services" style="max-width: 1280px; margin: 0 auto; padding: 80px 24px">
<div class="rv" style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 16px 48px; margin-bottom: 40px">
<h2 style="margin: 0; font-size: clamp(44px, 6vw, 84px); font-weight: 800; letter-spacing: -0.045em; line-height: .95; max-width: 720px">${v.t.servicesTitle}</h2>
<p style="margin: 0; font-size: 18px; color: #4A5468; max-width: 400px; line-height: 1.55">${v.t.servicesSub}</p>
</div>
<div class="bento">
<div class="s2 r2 rv lift" style="position: relative; overflow: hidden; background: #C8DA2E; border-radius: 32px; padding: 36px; display: flex; flex-direction: column; justify-content: space-between; min-height: 476px">
<svg viewBox="0 0 400 400" aria-hidden="true" style="position: absolute; right: -60px; bottom: -80px; width: 380px"><path d=${v.handD} fill="#1B3A7A" transform="translate(92 70) scale(1.25) rotate(-12 100 140)"></path></svg>
<div style="position: relative; font-size: 14px; font-weight: 700; letter-spacing: .12em">01</div>
<div style="position: relative; max-width: 340px"><h3 style="margin: 0 0 12px; font-size: clamp(36px, 4vw, 52px); font-weight: 800; letter-spacing: -0.035em; line-height: 1">${v.t.s1}</h3><p style="margin: 0; font-size: 17px; line-height: 1.55; color: #24310A">${v.t.s1b}</p></div>
</div>
<div class="rv lift" style="background: #5AA9E6; border-radius: 32px; padding: 30px; display: flex; flex-direction: column; justify-content: space-between">
<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#0B1633" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 2l4 4M17 7l3-3M19 9L9 19l-4 1 1-4L16 6zM14 8l2 2M11 11l2 2M3 21l3-3"></path></svg>
<div><h3 style="margin: 0 0 8px; font-size: 26px; font-weight: 800; letter-spacing: -0.02em">${v.t.s2}</h3><p style="margin: 0; font-size: 15px; line-height: 1.5">${v.t.s2b}</p></div>
</div>
<div class="rv lift" style="background: #0B1633; color: #FFFFFF; border-radius: 32px; padding: 30px; display: flex; flex-direction: column; justify-content: space-between">
<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#C8DA2E" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18M3.5 9h17M3.5 15h17"></path></svg>
<div><h3 style="margin: 0 0 8px; font-size: 26px; font-weight: 800; letter-spacing: -0.02em">${v.t.s3}</h3><p style="margin: 0; font-size: 15px; line-height: 1.5; color: #B9C4DE">${v.t.s3b}</p></div>
</div>
<div class="s2 rv lift" style="background: #FFFFFF; border: 1px solid #E2DFD2; border-radius: 32px; padding: 30px; display: flex; gap: 24px; align-items: flex-end; justify-content: space-between; flex-wrap: wrap">
<div style="max-width: 360px"><h3 style="margin: 0 0 8px; font-size: 30px; font-weight: 800; letter-spacing: -0.025em">${v.t.s4}</h3><p style="margin: 0; font-size: 15px; line-height: 1.5; color: #4A5468">${v.t.s4b}</p></div>
<div class="d" style="font-size: 64px; font-weight: 800; letter-spacing: -0.05em; color: #1B3A7A; line-height: 1">0–21</div>
</div>
<div class="s2 rv lift" style="background: #E9E5D6; border-radius: 32px; padding: 30px; display: flex; flex-direction: column; justify-content: space-between">
<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#0B1633" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4v10.5a4 4 0 1 1-4 0V4a2 2 0 1 1 4 0zM12 14v3"></path></svg>
<div><h3 style="margin: 0 0 8px; font-size: 30px; font-weight: 800; letter-spacing: -0.025em">${v.t.s5}</h3><p style="margin: 0; font-size: 15px; line-height: 1.5; color: #4A5468; max-width: 420px">${v.t.s5b}</p></div>
</div>
<div class="s2 rv lift" style="background: #D8EBFA; border-radius: 32px; padding: 30px; display: flex; flex-direction: column; justify-content: space-between">
<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#0B1633" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"></path><circle cx="12" cy="12" r="3"></circle></svg>
<div><h3 style="margin: 0 0 8px; font-size: 30px; font-weight: 800; letter-spacing: -0.025em">${v.t.s6}</h3><p style="margin: 0; font-size: 15px; line-height: 1.5; color: #24324F; max-width: 420px">${v.t.s6b}</p></div>
</div>
</div>
</section>

<section style="background: #1B3A7A; color: #FFFFFF">
<div style="max-width: 1280px; margin: 0 auto; padding: 110px 24px; display: flex; flex-wrap: wrap; gap: 56px; align-items: center">
<div class="rv" style="flex: 1 1 480px; min-width: 0">
<div style="font-size: 14px; font-weight: 600; letter-spacing: .12em; text-transform: uppercase; color: #C8DA2E">${v.t.walkEyebrow}</div>
<h2 style="margin: 16px 0 22px; font-size: clamp(48px, 6.4vw, 96px); font-weight: 800; letter-spacing: -0.045em; line-height: .92">${v.t.walkTitle}</h2>
<p style="margin: 0 0 30px; font-size: 19px; line-height: 1.6; color: #C8D3EE; max-width: 500px">${v.t.walkBody}</p>
<button class="lift" onClick=${v.openBook} style="min-height: 56px; padding: 0 26px; border-radius: 16px; border: none; background: #C8DA2E; color: #0B1633; font: 700 16px 'Inter', sans-serif; cursor: pointer">${v.t.ctaBook}</button>
</div>
<div style="flex: 1 1 400px; min-width: 0; display: flex; flex-direction: column; gap: 14px">
${v.steps.map((st) => html`
<div class="rv" style="display: flex; gap: 22px; align-items: center; background: rgba(255,255,255,.07); border: 1px solid rgba(255,255,255,.14); border-radius: 24px; padding: 22px 26px">
<div class="d" style="font-size: 44px; font-weight: 800; color: #C8DA2E; letter-spacing: -0.04em; line-height: 1; min-width: 52px">${st.n}</div>
<div><div style="font-size: 19px; font-weight: 700">${st.title}</div><div style="font-size: 15px; line-height: 1.5; color: #C8D3EE; margin-top: 4px">${st.body}</div></div>
</div>
`)}
</div>
</div>
</section>

<section id="team" style="background: #FFFFFF; padding: 110px 0">
<div class="rv" style="max-width: 1280px; margin: 0 auto 44px; padding: 0 24px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 16px 48px">
<h2 style="margin: 0; font-size: clamp(44px, 6vw, 84px); font-weight: 800; letter-spacing: -0.045em; line-height: .95">${v.t.teamTitle}</h2>
<p style="margin: 0; font-size: 18px; color: #4A5468; max-width: 400px; line-height: 1.55">${v.t.teamSub}</p>
</div>
<div style="max-width: 1280px; margin: 0 auto; padding: 0 24px; display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 18px">
${v.team.map((pr) => html`<div class="rv lift" style="border-radius: 28px; background: ${pr.bg}; color: ${pr.fg}; padding: 28px; min-height: 250px; display: flex; flex-direction: column; justify-content: space-between; gap: 24px">${pr.photo ? html`<img src=${pr.photo} alt=${pr.name} loading="lazy" style="width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 20px; display: block; background: ${pr.mbg}" />` : html`<div class="d" style="width: 76px; height: 76px; border-radius: 50%; background: ${pr.mbg}; color: ${pr.mfg}; display: flex; align-items: center; justify-content: center; font-size: 28px; font-weight: 800">${pr.ini}</div>`}<div><div class="d" style="font-size: 23px; font-weight: 800; letter-spacing: -0.02em">${pr.name}</div><div style="font-size: 15px; color: ${pr.sub}; margin-top: 6px">${pr.title}</div></div></div>`)}
</div>
</section>

<section id="insurance" style="background: #C8DA2E; padding: 110px 0">
<div style="max-width: 1280px; margin: 0 auto; padding: 0 24px">
<div class="rv" style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 16px 48px; margin-bottom: 48px">
<h2 style="margin: 0; font-size: clamp(44px, 6vw, 84px); font-weight: 800; letter-spacing: -0.045em; line-height: .95; max-width: 700px">${v.t.insTitle}</h2>
<p style="margin: 0; font-size: 17px; color: #24310A; max-width: 380px; line-height: 1.55">${v.t.insSub}</p>
</div>
<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 40px">
<div class="rv"><div style="font-size: 14px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; padding-bottom: 14px; border-bottom: 2px solid #0B1633">${v.t.insMed}</div>${v.insA.map((i) => html`<div class="d" style="font-size: 26px; font-weight: 700; letter-spacing: -0.02em; padding: 14px 0; border-bottom: 1px solid rgba(11,22,51,.25)">${i}</div>`)}</div>
<div class="rv"><div style="font-size: 14px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; padding-bottom: 14px; border-bottom: 2px solid #0B1633">${v.t.insPriv}</div>${v.insB.map((i) => html`<div class="d" style="font-size: 26px; font-weight: 700; letter-spacing: -0.02em; padding: 14px 0; border-bottom: 1px solid rgba(11,22,51,.25)">${i}</div>`)}</div>
</div>
</div>
</section>

<section id="visit" style="max-width: 1280px; margin: 0 auto; padding: 110px 24px">
<div class="rv" style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 16px 48px; margin-bottom: 40px">
<h2 style="margin: 0; font-size: clamp(44px, 6vw, 84px); font-weight: 800; letter-spacing: -0.045em; line-height: .95; max-width: 760px">${v.t.visitTitle}</h2>
<p style="margin: 0; font-size: 18px; color: #4A5468; max-width: 380px; line-height: 1.55">${v.t.visitSub}</p>
</div>
<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(270px, 1fr)); gap: 16px">
${v.homeLocs.map((l) => html`
<div class="rv lift" style="background: #0B1633; color: #FFFFFF; border-radius: 28px; padding: 28px; display: flex; flex-direction: column; gap: 18px">
<div><div class="d" style="font-size: 30px; font-weight: 800; letter-spacing: -0.03em; line-height: 1">${l.city}</div><div style="font-size: 15px; color: #B9C4DE; margin-top: 6px">${l.area}</div></div>
<div style="align-self: flex-start; display: inline-flex; align-items: center; gap: 8px; padding: 7px 12px; border-radius: 999px; background: ${l.stBgD}; font-size: 13px; font-weight: 700; color: ${l.stFgD}"><span style="width: 8px; height: 8px; border-radius: 50%; background: currentColor"></span>${l.status}</div>
<div style="display: flex; flex-direction: column; gap: 6px; font-size: 14px; border-top: 1px solid rgba(255,255,255,.12); padding-top: 16px">${l.lines.map((h) => html`<div style="display: flex; justify-content: space-between; gap: 12px"><span style="color: #B9C4DE">${h.d}</span><span style="font-weight: 600; text-align: right">${h.v}</span></div>`)}</div>
<div style="font-size: 14px; color: #B9C4DE; line-height: 1.45">${l.addr}</div>
<div style="display: flex; gap: 8px; margin-top: auto">
<button class="lift" onClick=${l.book} style="flex: 1; min-height: 48px; border-radius: 14px; border: none; background: #C8DA2E; color: #0B1633; font: 700 14px 'Inter', sans-serif; cursor: pointer">${v.t.bookHere}</button>
<a href=${l.map} aria-label=${l.dirLabel} style="display: inline-flex; align-items: center; justify-content: center; width: 48px; height: 48px; border-radius: 14px; border: 1px solid rgba(255,255,255,.25); color: #FFFFFF"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11l18-8-8 18-2-8z"></path></svg></a>
</div>
</div>
`)}
</div>
</section>

<section style="max-width: 1280px; margin: 0 auto; padding: 0 24px 110px">
<h2 class="rv" style="margin: 0 0 36px; font-size: clamp(36px, 4.4vw, 56px); font-weight: 800; letter-spacing: -0.04em">${v.t.resTitle}</h2>
<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 16px">
${v.resources.map((r) => html`
<a class="rv lift" href=${r.href} style="display: flex; flex-direction: column; justify-content: space-between; min-height: 200px; background: #FFFFFF; border: 1px solid #E2DFD2; border-radius: 28px; padding: 28px; text-decoration: none; color: #0B1633">
<div style="font-size: 13px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: #5B6B12">${r.src}</div>
<div class="d" style="font-size: 24px; font-weight: 700; letter-spacing: -0.02em; line-height: 1.2; margin-top: 16px">${r.title}</div>
<div style="font-size: 15px; font-weight: 700; color: #1B3A7A; margin-top: 18px">${v.t.read} ↗</div>
</a>
`)}
</div>
</section>
</div>
`}

${v.isBook && html`
<div>
<section style="background: #0B1633; color: #FFFFFF; margin-top: -86px; padding-top: 86px; position: relative; overflow: hidden">
<svg viewBox="0 0 400 400" aria-hidden="true" style="position: absolute; right: -80px; top: 40px; width: 460px; opacity: .08"><path d=${v.handD} fill="#FFFFFF" transform="translate(92 70) scale(1.25) rotate(-12 100 140)"></path></svg>
<div style="position: relative; max-width: 1280px; margin: 0 auto; padding: 40px 24px 130px; animation: fade .7s cubic-bezier(.22,1,.36,1) both">
<div style="display: inline-flex; align-items: center; gap: 10px; font-size: 14px; font-weight: 600; letter-spacing: .12em; text-transform: uppercase; color: #C8DA2E"><span style="width: 32px; height: 2px; background: #C8DA2E"></span>${v.b.eyebrow}</div>
<h1 style="margin: 18px 0 14px; font-size: clamp(44px, 6vw, 86px); font-weight: 800; letter-spacing: -0.045em; line-height: .95">${v.b.title}</h1>
<p style="margin: 0 0 36px; font-size: 18px; color: #B9C4DE; max-width: 620px; line-height: 1.55">${v.b.sub}</p>
${v.notDone && html`
<div style="display: flex; flex-wrap: wrap; gap: 8px">
${v.stepper.map((sp) => html`
<button onClick=${sp.go} style="display: inline-flex; align-items: center; gap: 10px; min-height: 46px; padding: 0 16px 0 8px; border-radius: 999px; border: 1px solid ${sp.bd}; background: ${sp.bg}; color: ${sp.fg}; font: 600 14px 'Inter', sans-serif; cursor: ${sp.cur}; transition: all .3s ease">
<span style="width: 30px; height: 30px; border-radius: 50%; background: ${sp.dotBg}; color: ${sp.dotFg}; display: inline-flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 800">${sp.mark}</span>${sp.label}</button>
`)}
</div>
<div style="margin-top: 22px; height: 4px; border-radius: 4px; background: rgba(255,255,255,.12); overflow: hidden; max-width: 900px"><div style="height: 100%; width: ${v.progress}; background: #C8DA2E; border-radius: 4px; transition: width .6s cubic-bezier(.65,0,.35,1)"></div></div>
`}
</div>
</section>

<section style="position: relative; max-width: 1280px; margin: -90px auto 0; padding: 0 24px 120px">
${v.done && html`
<div style="background: #FFFFFF; border-radius: 36px; padding: clamp(32px, 5vw, 64px); box-shadow: 0 30px 80px rgba(11,22,51,.16); display: flex; flex-wrap: wrap; gap: 48px; align-items: center; animation: fade .7s cubic-bezier(.22,1,.36,1) both">
<div style="flex: 1 1 380px; min-width: 0">
<svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="44" fill="#C8DA2E" class="fb" style="animation: pop .6s cubic-bezier(.34,1.56,.64,1) both"></circle><path d="M30 49l12 12 25-26" fill="none" stroke="#0B1633" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1" style="animation: draw .6s .45s cubic-bezier(.65,0,.35,1) forwards"></path></svg>
<h2 style="margin: 24px 0 14px; font-size: clamp(38px, 4.6vw, 60px); font-weight: 800; letter-spacing: -0.04em; line-height: 1">${v.doneTitle}</h2>
<p style="margin: 0 0 30px; font-size: 18px; line-height: 1.6; color: #4A5468; max-width: 520px">${v.doneBody}</p>
<div style="display: flex; flex-wrap: wrap; gap: 12px">
<button class="lift" onClick=${v.bookAnother} style="min-height: 54px; padding: 0 24px; border-radius: 16px; border: none; background: #0B1633; color: #FFFFFF; font: 700 15px 'Inter', sans-serif; cursor: pointer">${v.b.another}</button>
<button onClick=${v.nav.home} style="min-height: 54px; padding: 0 24px; border-radius: 16px; border: 1.5px solid #0B1633; background: #FFFFFF; color: #0B1633; font: 700 15px 'Inter', sans-serif; cursor: pointer">${v.b.backHome}</button>
</div>
</div>
<div style="flex: 1 1 340px; min-width: 0; background: #0B1633; color: #FFFFFF; border-radius: 28px; padding: 30px">
<div style="font-size: 13px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: #C8DA2E">${v.b.requested}</div>
<div class="d" style="font-size: 30px; font-weight: 800; letter-spacing: -0.03em; margin: 10px 0 4px; line-height: 1.1">${v.sum.when}</div>
<div style="font-size: 16px; color: #B9C4DE">${v.sum.loc}</div>
<div style="display: flex; flex-direction: column; gap: 12px; margin-top: 22px; padding-top: 20px; border-top: 1px solid rgba(255,255,255,.14); font-size: 15px">
<div style="display: flex; justify-content: space-between; gap: 12px"><span style="color: #B9C4DE">${v.b.patient}</span><strong style="text-align: right">${v.sum.child}</strong></div>
<div style="display: flex; justify-content: space-between; gap: 12px"><span style="color: #B9C4DE">${v.b.reason}</span><strong style="text-align: right">${v.sum.reason}</strong></div>
<div style="display: flex; justify-content: space-between; gap: 12px"><span style="color: #B9C4DE">${v.b.provider}</span><strong style="text-align: right">${v.b.firstAvail}</strong></div>
<div style="display: flex; justify-content: space-between; gap: 12px"><span style="color: #B9C4DE">${v.b.confirmVia}</span><strong style="text-align: right">${v.sum.contact}</strong></div>
</div>
<div style="margin-top: 22px; padding: 14px 16px; border-radius: 14px; background: rgba(200,218,46,.12); font-size: 14px; line-height: 1.5; color: #E4ECB5">${v.b.bring}</div>
</div>
</div>
`}

${v.notDone && html`
<div style="display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start">
<div style="flex: 999 1 600px; min-width: 0; background: #FFFFFF; border-radius: 36px; padding: clamp(24px, 4vw, 48px); box-shadow: 0 30px 80px rgba(11,22,51,.14)">

${v.s1 && html`
<div style="animation: fade .5s cubic-bezier(.22,1,.36,1) both">
<h2 style="margin: 0 0 8px; font-size: 36px; font-weight: 800; letter-spacing: -0.035em">${v.b.s1t}</h2>
<p style="margin: 0 0 28px; font-size: 16px; color: #4A5468">${v.b.s1s}</p>
<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 14px">
${v.locs.map((l) => html`
<button onClick=${l.pick} style="position: relative; text-align: left; padding: 22px; border-radius: 24px; border: 2px solid ${l.bd}; background: ${l.bg}; cursor: pointer; font-family: 'Inter', sans-serif; color: #0B1633; display: flex; flex-direction: column; gap: 14px; transition: all .25s ease; box-shadow: ${l.sh}">
<span style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px"><span><span class="d" style="display: block; font-size: 26px; font-weight: 800; letter-spacing: -0.03em; line-height: 1">${l.city}</span><span style="display: block; font-size: 14px; color: #4A5468; margin-top: 5px">${l.area}</span></span><span style="width: 28px; height: 28px; flex: none; border-radius: 50%; border: 2px solid ${l.ringBd}; background: ${l.ringBg}; display: inline-flex; align-items: center; justify-content: center"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke=${l.chk} stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"></path></svg></span></span>
<span style="align-self: flex-start; display: inline-flex; align-items: center; gap: 7px; padding: 6px 11px; border-radius: 999px; background: ${l.stBg}; color: ${l.stFg}; font-size: 12px; font-weight: 700"><span style="width: 7px; height: 7px; border-radius: 50%; background: currentColor"></span>${l.status}</span>
<span style="display: flex; flex-direction: column; gap: 4px; font-size: 13px">${l.lines.map((h) => html`<span style="display: flex; justify-content: space-between; gap: 10px"><span style="color: #4A5468">${h.d}</span><span style="font-weight: 600; text-align: right">${h.v}</span></span>`)}</span>
<span style="font-size: 13px; color: #4A5468; border-top: 1px solid #ECE9DD; padding-top: 12px">${l.addr}</span>
</button>
`)}
</div>
</div>
`}

${v.s2 && html`
<div style="animation: fade .5s cubic-bezier(.22,1,.36,1) both">
<h2 style="margin: 0 0 8px; font-size: 36px; font-weight: 800; letter-spacing: -0.035em">${v.b.s2t}</h2>
<p style="margin: 0 0 28px; font-size: 16px; color: #4A5468">${v.b.s2s}</p>
<div class="lb">${v.b.isPatient}</div>
<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin-bottom: 30px">
${v.statusOpts.map((o) => html`
<button onClick=${o.pick} style="text-align: left; padding: 20px 22px; border-radius: 20px; border: 2px solid ${o.bd}; background: ${o.bg}; color: ${o.fg}; cursor: pointer; font-family: 'Inter', sans-serif; transition: all .25s ease"><span class="d" style="display: block; font-size: 22px; font-weight: 800; letter-spacing: -0.02em">${o.title}</span><span style="display: block; font-size: 14px; margin-top: 4px; opacity: .8">${o.sub}</span></button>
`)}
</div>
<div class="lb">${v.b.reasonQ}</div>
<div style="display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 26px">
${v.reasonOpts.map((o) => html`
<button onClick=${o.pick} style="min-height: 48px; padding: 0 18px; border-radius: 999px; border: 1.5px solid ${o.bd}; background: ${o.bg}; color: ${o.fg}; font: 600 15px 'Inter', sans-serif; cursor: pointer; transition: all .2s ease">${o.label}</button>
`)}
</div>
${v.isSick && html`<div style="display: flex; gap: 12px; align-items: flex-start; padding: 16px 18px; border-radius: 16px; background: #FFF4E5; color: #6B3A00; font-size: 14px; line-height: 1.5; margin-bottom: 22px"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" style="flex: none; margin-top: 1px"><path d="M12 3l10 18H2z"></path><path d="M12 10v5M12 18v.5"></path></svg><span>${v.b.sickNote}</span></div>`}
<label class="lb" for="notes">${v.notesLabel}</label>
<textarea id="notes" class="fi" rows="3" value=${v.f.notes} onInput=${v.on.notes} placeholder=${v.b.notesPh} style="resize: vertical; min-height: 96px; border-color: ${v.err.notes}"></textarea>
</div>
`}

${v.s3 && html`
<div style="animation: fade .5s cubic-bezier(.22,1,.36,1) both">
<h2 style="margin: 0 0 8px; font-size: 36px; font-weight: 800; letter-spacing: -0.035em">${v.b.s3t}</h2>
<p style="margin: 0 0 24px; font-size: 16px; color: #4A5468">${v.s3sub}</p>
${v.hasFirst && html`
<div style="display: flex; flex-wrap: wrap; gap: 16px; align-items: center; justify-content: space-between; padding: 20px 22px; border-radius: 22px; background: #0B1633; color: #FFFFFF; margin-bottom: 28px">
<div style="display: flex; gap: 14px; align-items: center"><div style="width: 46px; height: 46px; border-radius: 14px; background: #C8DA2E; display: flex; align-items: center; justify-content: center"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0B1633" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2L4 14h7l-1 8 9-12h-7z"></path></svg></div><div><div style="font-size: 13px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: #C8DA2E">${v.b.soonest}</div><div class="d" style="font-size: 22px; font-weight: 800; letter-spacing: -0.02em; margin-top: 2px">${v.firstLabel}</div></div></div>
<button class="lift" onClick=${v.takeFirst} style="min-height: 48px; padding: 0 22px; border-radius: 14px; border: none; background: #C8DA2E; color: #0B1633; font: 700 15px 'Inter', sans-serif; cursor: pointer">${v.b.takeIt}</button>
</div>
`}
<div class="lb">${v.b.pickDate}</div>
<div style="display: flex; gap: 10px; overflow-x: auto; padding: 4px 2px 14px; margin-bottom: 18px; scroll-snap-type: x mandatory">
${v.dates.map((d) => html`
<button onClick=${d.pick} disabled=${d.closed} style="flex: none; scroll-snap-align: start; width: 82px; padding: 14px 0; border-radius: 20px; border: 2px solid ${d.bd}; background: ${d.bg}; color: ${d.fg}; opacity: ${d.op}; cursor: ${d.cur}; font-family: 'Inter', sans-serif; text-align: center; transition: all .2s ease">
<span style="display: block; font-size: 12px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase">${d.dow}</span>
<span class="d" style="display: block; font-size: 30px; font-weight: 800; letter-spacing: -0.03em; line-height: 1.1; margin: 4px 0">${d.num}</span>
<span style="display: block; font-size: 12px; font-weight: 600">${d.note}</span>
</button>
`)}
</div>
${v.hasDate && html`
<div style="display: flex; flex-direction: column; gap: 22px">
${v.slotGroups.map((g) => html`
<div><div style="display: flex; align-items: center; gap: 10px; font-size: 14px; font-weight: 700; margin-bottom: 12px"><span style="width: 10px; height: 10px; border-radius: 50%; background: ${g.dot}"></span>${g.label}</div>
<div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 8px">
${g.slots.map((s) => html`
<button onClick=${s.pick} disabled=${s.taken} aria-label=${s.aria} style="min-height: 48px; border-radius: 14px; border: 1.5px solid ${s.bd}; background: ${s.bg}; color: ${s.fg}; font: 600 15px 'Inter', sans-serif; text-decoration: ${s.td}; cursor: ${s.cur}; transition: all .2s ease">${s.label}</button>
`)}
</div></div>
`)}
${v.noSlots && html`<div style="padding: 18px; border-radius: 16px; background: #F6F4EC; font-size: 15px; color: #4A5468">${v.b.noSlots}</div>`}
</div>
`}
${v.noDate && html`<div style="padding: 22px; border-radius: 18px; border: 1.5px dashed #D9D5C5; font-size: 15px; color: #4A5468; text-align: center">${v.b.pickDateFirst}</div>`}
</div>
`}

${v.s4 && html`
<div style="animation: fade .5s cubic-bezier(.22,1,.36,1) both">
<h2 style="margin: 0 0 8px; font-size: 36px; font-weight: 800; letter-spacing: -0.035em">${v.b.s4t}</h2>
<p style="margin: 0 0 28px; font-size: 16px; color: #4A5468">${v.b.s4s}</p>
<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 18px 16px">
<div><label class="lb" for="cf">${v.b.childFirst} *</label><input id="cf" class="fi" value=${v.f.cf} onInput=${v.on.cf} autocomplete="off" style="border-color: ${v.err.cf}" /></div>
<div><label class="lb" for="cl">${v.b.childLast} *</label><input id="cl" class="fi" value=${v.f.cl} onInput=${v.on.cl} autocomplete="off" style="border-color: ${v.err.cl}" /></div>
<div><label class="lb" for="dob">${v.b.dob} *</label><input id="dob" type="date" class="fi" value=${v.f.dob} max=${v.todayIso} onInput=${v.on.dob} style="border-color: ${v.err.dob}" />
${v.hasAge && html`<div style="margin-top: 8px; display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 999px; background: ${v.ageBg}; color: ${v.ageFg}; font-size: 13px; font-weight: 700">${v.ageText}</div>`}</div>
<div><label class="lb" for="sex">${v.b.sex}</label><select id="sex" class="fi" value=${v.f.sex} onChange=${v.on.sex}>${v.sexOpts.map((o) => html`<option value=${o.v}>${o.l}</option>`)}</select></div>
<div><label class="lb" for="ins">${v.b.insurance} *</label><select id="ins" class="fi" value=${v.f.ins} onChange=${v.on.ins} style="border-color: ${v.err.ins}">${v.insOpts.map((o) => html`<option value=${o.v}>${o.l}</option>`)}</select></div>
<div><label class="lb" for="mem">${v.b.memberId}</label><input id="mem" class="fi" value=${v.f.member} onInput=${v.on.member} autocomplete="off" placeholder=${v.b.optional} /></div>
</div>
${v.isNew && html`
<div style="margin-top: 18px; padding: 20px; border-radius: 20px; background: #F2F7DA"><div style="font-size: 13px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: #3D4A0A; margin-bottom: 12px">${v.b.newPtTitle}</div>
<label class="lb" for="prev">${v.b.prevDoc}</label><input id="prev" class="fi" value=${v.f.prev} onInput=${v.on.prev} placeholder=${v.b.optional} /></div>
`}
<div style="margin-top: 18px"><label class="lb" for="alg">${v.b.allergies}</label><textarea id="alg" class="fi" rows="2" value=${v.f.allergies} onInput=${v.on.allergies} placeholder=${v.b.optional} style="resize: vertical; min-height: 72px"></textarea></div>
</div>
`}

${v.s5 && html`
<div style="animation: fade .5s cubic-bezier(.22,1,.36,1) both">
<h2 style="margin: 0 0 8px; font-size: 36px; font-weight: 800; letter-spacing: -0.035em">${v.b.s5t}</h2>
<p style="margin: 0 0 28px; font-size: 16px; color: #4A5468">${v.b.s5s}</p>
<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 18px 16px">
<div><label class="lb" for="gf">${v.b.gFirst} *</label><input id="gf" class="fi" value=${v.f.gf} onInput=${v.on.gf} autocomplete="given-name" style="border-color: ${v.err.gf}" /></div>
<div><label class="lb" for="gl">${v.b.gLast} *</label><input id="gl" class="fi" value=${v.f.gl} onInput=${v.on.gl} autocomplete="family-name" style="border-color: ${v.err.gl}" /></div>
<div><label class="lb" for="rel">${v.b.relationship} *</label><select id="rel" class="fi" value=${v.f.rel} onChange=${v.on.rel} style="border-color: ${v.err.rel}">${v.relOpts.map((o) => html`<option value=${o.v}>${o.l}</option>`)}</select></div>
<div><label class="lb" for="ph">${v.b.phone} *</label><input id="ph" type="tel" class="fi" value=${v.f.phone} onInput=${v.on.phone} autocomplete="tel" placeholder="(956) 555-0123" style="border-color: ${v.err.phone}" /></div>
<div style="grid-column: 1 / -1"><label class="lb" for="em">${v.b.email} *</label><input id="em" type="email" class="fi" value=${v.f.email} onInput=${v.on.email} autocomplete="email" placeholder="name@email.com" style="border-color: ${v.err.email}" /></div>
</div>
<div style="display: flex; flex-wrap: wrap; gap: 28px; margin-top: 24px">
<div><div class="lb">${v.b.prefLang}</div><div style="display: flex; gap: 8px">${v.langOpts.map((o) => html`<button onClick=${o.pick} style="min-height: 46px; padding: 0 18px; border-radius: 999px; border: 1.5px solid ${o.bd}; background: ${o.bg}; color: ${o.fg}; font: 600 15px 'Inter', sans-serif; cursor: pointer">${o.label}</button>`)}</div></div>
<div><div class="lb">${v.b.contactPref}</div><div style="display: flex; gap: 8px; flex-wrap: wrap">${v.contactOpts.map((o) => html`<button onClick=${o.pick} style="min-height: 46px; padding: 0 18px; border-radius: 999px; border: 1.5px solid ${o.bd}; background: ${o.bg}; color: ${o.fg}; font: 600 15px 'Inter', sans-serif; cursor: pointer">${o.label}</button>`)}</div></div>
</div>
<div style="display: flex; flex-direction: column; gap: 12px; margin-top: 26px">
<label style="display: flex; gap: 12px; align-items: flex-start; padding: 16px 18px; border-radius: 16px; border: 1.5px solid ${v.err.guardian}; background: #FAF9F4; cursor: pointer; font-size: 15px; line-height: 1.45"><input type="checkbox" checked=${v.f.guardian} onChange=${v.on.guardianT} style="width: 20px; height: 20px; margin: 1px 0 0; accent-color: #1B3A7A; flex: none" />${v.b.guardianCheck} *</label>
<label style="display: flex; gap: 12px; align-items: flex-start; padding: 16px 18px; border-radius: 16px; border: 1.5px solid #E2DFD2; background: #FAF9F4; cursor: pointer; font-size: 15px; line-height: 1.45"><input type="checkbox" checked=${v.f.remind} onChange=${v.on.remindT} style="width: 20px; height: 20px; margin: 1px 0 0; accent-color: #1B3A7A; flex: none" />${v.b.remindCheck}</label>
</div>
</div>
`}

${v.s6 && html`
<div style="animation: fade .5s cubic-bezier(.22,1,.36,1) both">
<h2 style="margin: 0 0 8px; font-size: 36px; font-weight: 800; letter-spacing: -0.035em">${v.b.s6t}</h2>
<p style="margin: 0 0 24px; font-size: 16px; color: #4A5468">${v.b.s6s}</p>
<div style="display: flex; flex-direction: column; border-top: 1px solid #ECE9DD">
${v.review.map((r) => html`
<div style="display: flex; flex-wrap: wrap; gap: 8px 20px; align-items: center; justify-content: space-between; padding: 18px 0; border-bottom: 1px solid #ECE9DD">
<div style="min-width: 0; flex: 1 1 260px"><div style="font-size: 13px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #5B6B12">${r.label}</div><div style="font-size: 17px; font-weight: 600; margin-top: 4px; line-height: 1.4">${r.value}</div><div style="font-size: 14px; color: #4A5468; margin-top: 2px">${r.sub}</div></div>
<button onClick=${r.edit} style="min-height: 40px; padding: 0 14px; border-radius: 12px; border: 1px solid #D9D5C5; background: #FFFFFF; color: #1B3A7A; font: 600 14px 'Inter', sans-serif; cursor: pointer">${v.b.edit}</button>
</div>
`)}
</div>
<p style="margin: 22px 0 0; font-size: 14px; color: #4A5468; line-height: 1.55">${v.b.terms}</p>
</div>
`}

${v.showErr && html`<div role="alert" style="margin-top: 22px; padding: 14px 16px; border-radius: 14px; background: #FDECEC; color: #8A1C1C; font-size: 14px; font-weight: 600">${v.b.err}</div>`}
<div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-top: 32px; padding-top: 24px; border-top: 1px solid #ECE9DD">
${v.canBack && html`<button onClick=${v.back} style="display: inline-flex; align-items: center; gap: 8px; min-height: 54px; padding: 0 20px; border-radius: 16px; border: 1.5px solid #D9D5C5; background: #FFFFFF; color: #0B1633; font: 600 15px 'Inter', sans-serif; cursor: pointer"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"></path></svg>${v.b.back}</button>`}
<span style="font-size: 14px; color: #4A5468; margin-left: auto">${v.stepOf}</span>
${v.notLast && html`<button class="lift" onClick=${v.next} style="display: inline-flex; align-items: center; gap: 10px; min-height: 54px; padding: 0 26px; border-radius: 16px; border: none; background: ${v.nextBg}; color: ${v.nextFg}; font: 700 16px 'Inter', sans-serif; cursor: pointer">${v.b.next}<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"></path></svg></button>`}
${v.isLast && html`<button class="lift" onClick=${v.submit} style="min-height: 58px; padding: 0 30px; border-radius: 16px; border: none; background: #C8DA2E; color: #0B1633; font: 800 17px 'Inter', sans-serif; cursor: pointer">${v.b.submit}</button>`}
</div>
</div>

<aside style="flex: 1 1 320px; min-width: 0; position: sticky; top: 100px; background: #0B1633; color: #FFFFFF; border-radius: 32px; padding: 30px; box-shadow: 0 30px 80px rgba(11,22,51,.2)">
<div style="display: flex; align-items: center; gap: 12px; margin-bottom: 22px">
<svg viewBox="0 0 400 400" width="40" height="40" aria-hidden="true"><circle cx="200" cy="200" r="185" fill="#C8DA2E"></circle><path d=${v.handD} fill="#1B3A7A" transform="translate(92 70) scale(1.25) rotate(-12 100 140)"></path><path d=${v.handD} fill="#5AA9E6" transform="translate(170 140) scale(.95) rotate(22 100 140) translate(200 0) scale(-1 1)"></path></svg>
<div class="d" style="font-size: 22px; font-weight: 800; letter-spacing: -0.02em">${v.b.yourVisit}</div>
</div>
<div style="display: flex; flex-direction: column; gap: 16px">
${v.summary.map((r) => html`
<div style="display: flex; gap: 14px; align-items: flex-start">
<span style="width: 26px; height: 26px; flex: none; border-radius: 50%; background: ${r.dotBg}; color: #0B1633; display: inline-flex; align-items: center; justify-content: center; margin-top: 1px"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke=${r.chk} stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"></path></svg></span>
<div style="min-width: 0"><div style="font-size: 12px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: #8C9AB8">${r.label}</div><div style="font-size: 15px; font-weight: 600; margin-top: 3px; color: ${r.fg}; line-height: 1.4">${r.value}</div></div>
</div>
`)}
</div>
<div style="display: flex; gap: 12px; align-items: center; margin-top: 24px; padding: 16px; border-radius: 18px; background: rgba(90,169,230,.14)">
<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#5AA9E6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex: none"><circle cx="9" cy="8" r="3.5"></circle><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.9.7 3.1 2.4 3.5 5.2"></path></svg>
<div style="font-size: 14px; line-height: 1.45; color: #D3DDF3"><strong style="color: #FFFFFF">${v.b.firstAvail}</strong> · ${v.b.firstAvailNote}</div>
</div>
<div style="margin-top: 14px; font-size: 13px; line-height: 1.5; color: #8C9AB8">${v.b.emergency}</div>
</aside>
</div>
`}
</section>
</div>
`}

<footer style="background: #0B1633; color: #B9C4DE; overflow: hidden">
<div style="max-width: 1280px; margin: 0 auto; padding: 72px 24px 32px">
<div style="display: flex; flex-wrap: wrap; justify-content: space-between; gap: 32px; align-items: flex-start">
<div class="d" style="font-size: clamp(28px, 3vw, 40px); font-weight: 700; color: #FFFFFF; letter-spacing: -0.03em; max-width: 520px; line-height: 1.1">${v.t.tagline}</div>
<div style="display: flex; flex-wrap: wrap; gap: 12px">
<button class="lift" onClick=${v.openBook} style="min-height: 52px; padding: 0 22px; border-radius: 16px; border: none; background: #C8DA2E; color: #0B1633; font: 700 15px 'Inter', sans-serif; cursor: pointer">${v.t.ctaBook}</button>
<button onClick=${v.replay} style="min-height: 52px; padding: 0 22px; border-radius: 16px; border: 1px solid rgba(255,255,255,.22); background: transparent; color: #FFFFFF; font: 600 15px 'Inter', sans-serif; cursor: pointer">${v.t.replay}</button>
</div>
</div>
<div class="d" style="margin-top: 64px; font-size: clamp(64px, 14.5vw, 210px); font-weight: 800; letter-spacing: -0.06em; line-height: .8; color: #C8DA2E; white-space: nowrap">Orfanos</div>
<div style="display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; margin-top: 32px; padding-top: 20px; border-top: 1px solid rgba(255,255,255,.12); font-size: 14px">
<span>© 2026 Athanasi Orfanos, M.D. Pediatrics · <a href="admin.html" style="color: #8C9AB8">Staff login</a> · <a href="sms-terms.html" style="color: #8C9AB8">SMS Terms</a></span><span>${v.cityLine} · <a href="tel:+19566829559" style="color: #FFFFFF">(956) 682-9559</a></span>
</div>
</div>
</footer>
</div>
`}
</div>`;
  }
}

render(h(App, {}), document.getElementById('app'));
if (DEMO) console.info('[Orfanos] Demo mode — bookings are saved in this browser only. Add Supabase keys in js/config.js to go live.');
