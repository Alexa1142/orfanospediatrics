// Orfanos Pediatrics — waiting-room check-in kiosk
// PRIVACY: patient data lives only in memory for the current session. Nothing about a
// patient is written to localStorage, sessionStorage, cookies or IndexedDB. The screen
// clears itself after inactivity and after every completed check-in.
import { h, render, Component } from 'preact';
import { html } from 'htm/preact';
import * as api from './api.js';
import { DEFAULT_LOCATIONS, HAND_D, fmtT, toMin, reasonName } from './shared.js';
import { MAIN_PHONE } from './config.js';

const CFG = { IDLE_WARN: 45, IDLE_END: 60, DONE_END: 20, MAX_FAIL: 3, LOCK_SEC: 30, WELCOME_IDLE: 90 };
const CLINIC_KEY = 'orfanos_kiosk_clinic';   // only which clinic this tablet is at — never patient data

// ───────────── Spanish ─────────────
const ES = {
  'Welcome to Orfanos Pediatrics': 'Bienvenidos a Orfanos Pediatrics', 'Welcome.': 'Bienvenidos.', 'Let’s get you checked in.': 'Vamos a registrar su llegada.',
  'I have an appointment': 'Tengo una cita', 'Check in for a scheduled visit.': 'Registre su llegada para una cita.',
  'I’m a walk-in': 'No tengo cita', 'We don’t have an appointment today.': 'Queremos que nos atiendan hoy.',
  'Accessibility options': 'Opciones de accesibilidad', 'Need help? Please ask the front desk.': '¿Necesita ayuda? Pregunte en recepción.',
  'Demo guide': 'Guía de demostración', 'Back': 'Atrás', 'Start over': 'Empezar de nuevo', 'Step': 'Paso', 'of': 'de',
  'Let’s find the appointment.': 'Busquemos la cita.', 'Enter the patient’s information. For your child, use your child’s name and birthday.': 'Escriba los datos del paciente. Si es su hijo(a), use el nombre y la fecha de nacimiento de su hijo(a).',
  'Patient’s last name': 'Apellido del paciente', 'Patient’s date of birth': 'Fecha de nacimiento del paciente', 'Month': 'Mes', 'Day': 'Día', 'Year': 'Año', 'Continue': 'Continuar',
  'We couldn’t find a visit for today with that information. Please check it and try again, or ask the front desk.': 'No encontramos una cita para hoy con esos datos. Revíselos e inténtelo de nuevo, o pregunte en recepción.',
  'Please enter a valid date of birth.': 'Escriba una fecha de nacimiento válida.', 'Please see the front desk.': 'Por favor, pase a recepción.',
  'Too many attempts. A team member will help you check in.': 'Demasiados intentos. Un miembro del equipo le ayudará a registrarse.', 'Return to start': 'Volver al inicio',
  'Who are we checking in?': '¿A quién vamos a registrar?', 'We found more than one visit today.': 'Encontramos más de una cita para hoy.',
  'We found the appointment.': 'Encontramos la cita.', 'Please confirm that the details below are correct.': 'Confirme que los datos sean correctos.',
  'Yes, that’s right': 'Sí, es correcto', 'This isn’t our appointment': 'No es nuestra cita', 'Today': 'Hoy', 'First available provider': 'Primer proveedor disponible',
  'Is your information still correct?': '¿Su información sigue siendo correcta?', 'Please review what we have on file.': 'Revise la información que tenemos registrada.',
  'Parent or guardian contact': 'Contacto del padre, madre o tutor', 'Emergency contact': 'Contacto de emergencia', 'Insurance': 'Seguro médico',
  'Mobile phone': 'Teléfono celular', 'Email': 'Correo electrónico', 'Plan': 'Plan', 'Member ID': 'Número de miembro', 'Edit': 'Editar', 'Add': 'Agregar', 'Updated': 'Actualizado', 'Not on file': 'No registrado',
  'Everything looks correct': 'Todo está correcto', 'I need to make changes': 'Necesito hacer cambios',
  'Update your contact information': 'Actualice su información de contacto', 'Fill in only what has changed.': 'Complete solo lo que cambió.',
  'New mobile phone': 'Teléfono celular nuevo', 'New email': 'Correo electrónico nuevo', 'Save changes': 'Guardar cambios', 'Saving…': 'Guardando…',
  'Please fill in at least one field.': 'Complete al menos un campo.', 'Please check this field.': 'Revise este campo.',
  'Who should we call in an emergency?': '¿A quién debemos llamar en caso de emergencia?', 'Full name': 'Nombre completo', 'Relationship': 'Parentesco', 'Phone number': 'Teléfono',
  'Insurance changes': 'Cambios de seguro', 'Please bring your insurance card to the front desk and a team member will update it with you.': 'Lleve la tarjeta del seguro a recepción y un miembro del equipo la actualizará con usted.', 'Okay': 'Entendido',
  'Notice of Privacy Practices': 'Aviso de prácticas de privacidad',
  'We use and share your child’s health information to provide care, to run our practice, and as the law allows. You have the right to see this information and to ask for changes. A full copy is available at the front desk.': 'Usamos y compartimos la información de salud de su hijo(a) para brindarle atención, para administrar nuestro consultorio y según lo permite la ley. Usted tiene derecho a ver esta información y a pedir cambios. Hay una copia completa en recepción.',
  'I have received the Notice of Privacy Practices.': 'Recibí el Aviso de prácticas de privacidad.', 'Check us in': 'Registrar nuestra llegada', 'Checking in…': 'Registrando…',
  'Almost done.': 'Casi terminamos.', 'Please read and confirm.': 'Lea y confirme.',
  'You’re all checked in.': 'Su llegada está registrada.', 'Thank you': 'Gracias', 'The front desk knows you’re here.': 'Recepción ya sabe que llegaron.',
  'Please have a seat in the waiting area.': 'Por favor, tomen asiento en la sala de espera.', 'Finish': 'Terminar', 'Check in another child': 'Registrar a otro niño(a)',
  'This screen clears itself in': 'Esta pantalla se borrará en', 'seconds.': 'segundos.',
  'You’re already checked in.': 'Ya registraron su llegada.', 'Please have a seat. We’ll be with you shortly.': 'Tomen asiento. Les atenderemos en breve.',
  'Has the patient been seen here before?': '¿El paciente ya se ha atendido aquí?', 'If this is an emergency, please tell the front desk or call 911.': 'Si es una emergencia, avise en recepción o llame al 911.',
  'Yes, we’ve been here before': 'Sí, ya hemos venido', 'No, this is a new patient': 'No, es un paciente nuevo',
  'Tell us who the patient is.': 'Díganos quién es el paciente.', 'We’ll only use this to reach you today.': 'Solo lo usaremos para comunicarnos con usted hoy.',
  'Patient’s first name': 'Nombre del paciente', 'Parent or guardian mobile phone': 'Celular del padre, madre o tutor',
  'Send to front desk': 'Enviar a recepción', 'Sending…': 'Enviando…', 'Your request has been sent.': 'Su solicitud fue enviada.',
  'A team member will let you know if a provider can see the patient today. A visit is not guaranteed.': 'Un miembro del equipo le dirá si un proveedor puede atender al paciente hoy. No se garantiza la consulta.',
  'Text size': 'Tamaño del texto', 'Standard': 'Normal', 'Large': 'Grande', 'Largest': 'Más grande', 'Simple mode': 'Modo simple', 'Shows fewer words on each screen.': 'Muestra menos texto en cada pantalla.', 'On': 'Activado', 'Off': 'Desactivado', 'Done': 'Listo',
  'Are you still there?': '¿Sigue ahí?', 'To protect your privacy, this screen will clear in': 'Para proteger su privacidad, esta pantalla se borrará en', 'I’m still here': 'Sigo aquí', 'Clear screen now': 'Borrar pantalla ahora',
  'Something went wrong. Please try again or ask the front desk.': 'Algo salió mal. Inténtelo de nuevo o pregunte en recepción.',
  'Touch to check in': 'Toque para registrarse', 'Use numbers only.': 'Use solo números.',
  'Want text updates?': '¿Quiere recibir mensajes de texto?', 'We’ll text you when it’s almost your turn, so you can relax.': 'Le avisaremos por mensaje cuando ya casi sea su turno, para que pueda relajarse.',
  'We’ll text': 'Enviaremos mensajes al', 'Use a different number': 'Usar otro número', 'Mobile number for texts': 'Celular para mensajes',
  'We’ll wait in our car. Text us when it’s our turn.': 'Esperaremos en el carro. Avísenos cuando sea nuestro turno.',
  'Yes, text me updates': 'Sí, envíenme mensajes', 'No thanks': 'No, gracias',
  'By tapping “Yes”, you agree to receive automated text messages from Orfanos Pediatrics about today’s visit (check-in, place in line, room ready, delays). Message frequency varies. Msg & data rates may apply. Reply STOP to opt out, HELP for help. Consent is not required to receive care. Terms: orfanos site › SMS Terms.': 'Al tocar “Sí”, acepta recibir mensajes de texto automáticos de Orfanos Pediatrics sobre la visita de hoy (registro, lugar en la fila, cuarto listo, retrasos). La frecuencia varía. Pueden aplicar tarifas de mensajes y datos. Responda STOP para cancelar, HELP para ayuda. No es necesario aceptar para recibir atención. Términos: sitio de Orfanos › Términos de SMS.',
  'We’ll text updates to': 'Enviaremos actualizaciones al',
  'Text me about this request': 'Envíenme mensajes sobre esta solicitud',
  'Automated texts from Orfanos Pediatrics about this walk-in request. Msg & data rates may apply. Reply STOP to opt out. Optional.': 'Mensajes automáticos de Orfanos Pediatrics sobre esta solicitud. Pueden aplicar tarifas de mensajes y datos. Responda STOP para cancelar. Opcional.',
  'We’ll text you at the number you gave us.': 'Le enviaremos un mensaje al número que nos dio.'
};

// ───────────── tiny helpers ─────────────
const fmtPhone = (v) => { const n = String(v).replace(/\D/g, '').slice(0, 10); return n.length > 6 ? `(${n.slice(0, 3)}) ${n.slice(3, 6)}-${n.slice(6)}` : n.length > 3 ? `(${n.slice(0, 3)}) ${n.slice(3)}` : n; };
const Icon = ({ d, size = 28, sw = 1.9, cls = '' }) => html`<svg class=${cls} width=${size} height=${size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width=${sw} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${d}></path></svg>`;
const I = {
  cal: 'M3.5 9.5h17M8 3v4M16 3v4M6 5h12a2.5 2.5 0 0 1 2.5 2.5v11A2.5 2.5 0 0 1 18 21H6a2.5 2.5 0 0 1-2.5-2.5v-11A2.5 2.5 0 0 1 6 5zM9 15l2 2 4-4',
  walk: 'M10 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5M18.5 8v6M15.5 11h6',
  chev: 'M9 5l7 7-7 7', back: 'M15 5l-7 7 7 7', warn: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5V13M12 16.5h.01',
  check: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM7.5 12.5l3 3 6-6.5', eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  shield: 'M12 3l7.5 3v5.5c0 4.5-3 8-7.5 9.5C7.5 19.5 4.5 16 4.5 11.5V6L12 3zM9 12l2.2 2.2L15.5 10', child: 'M12 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM7 22v-6l-2-5 4-1h6l4 1-2 5v6'
};
const Mark = ({ size = 48 }) => html`<svg viewBox="0 0 400 400" width=${size} height=${size} aria-hidden="true"><circle cx="200" cy="200" r="185" fill="#C8DA2E"></circle><path d=${HAND_D} fill="#1B3A7A" transform="translate(92 70) scale(1.25) rotate(-12 100 140)"></path><path d=${HAND_D} fill="#5AA9E6" transform="translate(170 140) scale(.95) rotate(22 100 140) translate(200 0) scale(-1 1)"></path></svg>`;

class Kiosk extends Component {
  constructor() {
    super();
    const url = new URLSearchParams(location.search);
    let clinic = url.get('clinic') || '';
    try { if (!clinic) clinic = localStorage.getItem(CLINIC_KEY) || ''; } catch (e) {}
    this.state = Object.assign({ clinic, locs: DEFAULT_LOCATIONS, now: new Date(), introKey: 1, adm: (url.has('setup') || !clinic) ? this.admFresh() : null }, this.fresh());
    this.taps = [];
    this.last = Date.now();
  }
  fresh(lang) { return { screen: 'attract', lang: lang || 'en', zoom: 1, simple: false, d: {}, err: '', busy: false, hits: [], cur: null, who: '', updated: {}, warn: 0, doneAt: 0, fails: 0, lockUntil: 0, guide: false, pendingSiblings: [] }; }
  componentDidMount() {
    api.getLocations().then((l) => l && l.length && this.setState({ locs: l })).catch(() => {});
    this.tick = setInterval(() => this.onTick(), 1000);
    this.touch = () => { if (!this.state.warn) this.last = Date.now(); };
    ['pointerdown', 'keydown', 'touchstart'].forEach((e) => document.addEventListener(e, this.touch, { passive: true }));
    this.applyPrefs();
  }
  componentWillUnmount() { clearInterval(this.tick); }

  // ───── staff-only clinic change: triple-tap the clinic name (top left) ─────
  admFresh() { return { step: 'login', email: '', pw: '', err: '', busy: false }; }
  tapClinic(e) {
    e.stopPropagation(); e.preventDefault();
    const now = Date.now(); this.taps = this.taps.filter((x) => now - x < 1200).concat(now);
    if (this.taps.length >= 3) { this.taps = []; this.last = Date.now(); this.setState({ adm: this.admFresh() }); }
  }
  setAdm(o) { this.last = Date.now(); this.setState({ adm: Object.assign(this.admFresh(), this.state.adm, o) }); }
  async admLogin(e) {
    e.preventDefault(); const a = this.state.adm; if (!a.email.trim() || !a.pw) return;
    this.setAdm({ busy: true, err: '' });
    try { await api.signIn(a.email, a.pw); this.setAdm({ step: 'pick', pw: '', busy: false }); }
    catch (x) { this.setAdm({ busy: false, pw: '', err: x.code === 'BAD_LOGIN' ? 'That email and password don’t match a staff login.' : 'Can’t reach the server. Check the internet connection.' }); }
  }
  async admClose(clinicId) {
    const was = this.state.adm && this.state.adm.step === 'pick';
    if (clinicId) { try { localStorage.setItem(CLINIC_KEY, clinicId); } catch (e) {} api.kioskEvent(clinicId, 'Kiosk clinic changed by staff'); }
    if (was) { try { await api.signOut(); } catch (e) {} }   // never leave a staff login on the tablet
    if (location.search) history.replaceState(null, '', location.pathname);
    this.setState(Object.assign(clinicId ? { clinic: clinicId } : {}, { adm: null, screen: 'attract', introKey: this.state.introKey + 1 }));
    this.last = Date.now();
  }
  admPanel(first) {
    const a = this.state.adm || this.admFresh(), cur = this.state.clinic;
    const body = a.step === 'login'
      ? html`<form onSubmit=${(e) => this.admLogin(e)} autocomplete="off">
          <label class="fld"><span>Staff email</span><input type="email" inputmode="email" autocapitalize="off" autocomplete="off" value=${a.email} onInput=${(e) => this.setAdm({ email: e.target.value })} /></label>
          <label class="fld"><span>Password</span><input type="password" autocomplete="off" value=${a.pw} onInput=${(e) => this.setAdm({ pw: e.target.value })} /></label>
          ${a.err ? html`<div class="err" role="alert"><${Icon} d=${I.warn} size=${26} /><span>${a.err}</span></div>` : null}
          <button class="go" type="submit" disabled=${a.busy || !a.email.trim() || !a.pw}>${a.busy ? 'Checking…' : 'Sign in'}</button>
          ${first ? null : html`<button class="sec" type="button" onClick=${() => this.admClose()}>Cancel</button>`}</form>`
      : html`<div class="opts">${this.state.locs.map((l) => html`<button class="opt" aria-pressed=${l.id === cur} onClick=${() => this.admClose(l.id)}><span class="tile"><${Icon} d=${I.shield} size=${30} /></span><span class="tx"><b>${l.city} · ${l.area}${l.id === cur ? ' (current)' : ''}</b><span class="ds">${l.address}</span></span><${Icon} d=${I.chev} cls="chev" /></button>`)}</div>
          ${first ? null : html`<button class="sec" onClick=${() => this.admClose()}>Cancel</button>`}`;
    const title = a.step === 'login' ? (first ? 'Set up this kiosk' : 'Change kiosk clinic') : 'Which clinic is this tablet in?';
    const lede = a.step === 'login' ? 'Staff only. Sign in with your staff portal login.' : 'Saved on this tablet only. You’ll be signed out right after.';
    return html`<${Mark} size=${first ? 72 : 56} /><h1 tabindex="-1" class="d">${title}</h1><p class="lede">${lede}</p>${body}`;
  }
  componentDidUpdate(pp, ps) {
    if (ps.screen !== this.state.screen) { window.scrollTo(0, 0); const el = document.querySelector('h1, h2'); if (el) el.focus({ preventScroll: true }); }
    if (ps.zoom !== this.state.zoom || ps.simple !== this.state.simple || ps.lang !== this.state.lang) this.applyPrefs();
  }
  applyPrefs() {
    const s = this.state; document.documentElement.style.setProperty('--z', Math.max(s.zoom, s.simple ? 1.15 : 1));
    document.documentElement.lang = s.lang; document.body.classList.toggle('simple', s.simple);
  }
  t = (k) => (this.state.lang === 'es' && ES[k]) || k;
  loc = () => this.state.locs.find((l) => l.id === this.state.clinic) || DEFAULT_LOCATIONS.find((l) => l.id === this.state.clinic);

  // ───── session ─────
  endSession(reason) {
    const map = { timeout: 'Session cleared after inactivity', done: 'Session cleared after completion', patient: 'Session cleared by patient' };
    if (reason && map[reason]) api.kioskEvent(this.state.clinic, map[reason]);
    this.setState(Object.assign(this.fresh(), { useAlt: false, smsLast4: '', walkSms: false,  fails: this.state.fails, lockUntil: this.state.lockUntil, introKey: this.state.introKey + 1 }));
    this.last = Date.now();
  }
  go(screen, extra) { this.last = Date.now(); this.setState(Object.assign({ screen, err: '', busy: false, doneAt: ['done', 'already', 'wDone'].includes(screen) ? Date.now() : 0 }, extra || {})); }
  setD(k, v) { this.setState({ d: Object.assign({}, this.state.d, { [k]: v }), err: '' }); }
  onTick() {
    const s = this.state, now = Date.now(), sc = s.screen;
    if (sc === 'attract') { if (now % 60000 < 1000) this.setState({ introKey: s.introKey + 1 }); this.setState({ now: new Date() }); return; }
    if (s.adm && s.clinic && now - this.last > 60000) { this.admClose(); return; }
    if (sc === 'setup' || s.adm) return;
    if (s.guide) return;
    if (['done', 'already', 'wDone'].includes(sc)) { const left = CFG.DONE_END - Math.floor((now - s.doneAt) / 1000); if (left <= 0) this.endSession('done'); else this.setState({ doneLeft: left }); return; }
    if (sc === 'lang' || sc === 'welcome' || sc === 'locked') { if (now - this.last > CFG.WELCOME_IDLE * 1000) this.endSession(); if (sc === 'locked' && now > s.lockUntil) this.setState({ lockTick: now }); return; }
    const idle = (now - this.last) / 1000;
    if (idle >= CFG.IDLE_END) this.endSession('timeout');
    else if (idle >= CFG.IDLE_WARN) this.setState({ warn: Math.ceil(CFG.IDLE_END - idle) });
  }

  // ───── actions ─────
  async find() {
    const s = this.state, d = s.d, m = +d.mm, dd = +d.dd, y = +d.yy, yr = new Date().getFullYear();
    if (!(m >= 1 && m <= 12 && dd >= 1 && dd <= 31 && y >= 1900 && y <= yr)) { this.setState({ err: 'Please enter a valid date of birth.', errK: 'mm' }); return; }
    if (Date.now() < s.lockUntil) { this.go('locked'); return; }
    const dob = `${y}-${String(m).padStart(2, '0')}-${String(dd).padStart(2, '0')}`, last = d.ln.trim();
    this.setState({ busy: true });
    try {
      const hits = await api.kioskFind(s.clinic, last, dob);
      if (!hits.length) {
        const fails = s.fails + 1;
        if (fails >= CFG.MAX_FAIL) { api.kioskEvent(s.clinic, 'Lookup locked after repeated failures'); this.go('locked', { fails: 0, lockUntil: Date.now() + CFG.LOCK_SEC * 1000, d: {} }); return; }
        this.setState({ busy: false, fails, err: 'We couldn’t find a visit for today with that information. Please check it and try again, or ask the front desk.', errK: 'ln' }); return;
      }
      const auth = { last, dob };
      if (hits.length > 1) { this.go('pick', { fails: 0, hits, auth, d: {} }); return; }
      this.choose(hits[0], auth, []);
    } catch (e) {
      if (e.code === 'LOCKED') { this.go('locked', { lockUntil: Date.now() + CFG.LOCK_SEC * 1000, d: {} }); return; }
      this.setState({ busy: false, err: 'Something went wrong. Please try again or ask the front desk.', errK: '' });
    }
  }
  choose(hit, auth, siblings) {
    const pending = siblings.filter((x) => x.id !== hit.id && !x.arrived);
    if (hit.arrived) { this.go('already', { cur: hit, auth: auth || this.state.auth, who: hit.child_first, pendingSiblings: pending }); return; }
    this.go('confirm', { fails: 0, cur: hit, auth: auth || this.state.auth, who: hit.child_first, updated: {}, d: {}, pendingSiblings: pending });
  }
  async saveContact() {
    const s = this.state, p = (s.d.nphone || '').trim(), e = (s.d.nemail || '').trim();
    if (!p && !e) { this.setState({ err: 'Please fill in at least one field.', errK: 'nphone' }); return; }
    if (p && p.replace(/\D/g, '').length !== 10) { this.setState({ err: 'Please check this field.', errK: 'nphone' }); return; }
    if (e && !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(e)) { this.setState({ err: 'Please check this field.', errK: 'nemail' }); return; }
    this.setState({ busy: true });
    try {
      await api.kioskUpdate(s.cur.id, s.auth.last, s.auth.dob, { phone: p || null, email: e || null });
      const cur = Object.assign({}, s.cur); if (p) cur.phone_last4 = p.replace(/\D/g, '').slice(-4); if (e) cur.email_masked = e[0] + '•••@' + e.split('@')[1];
      this.go('review', { cur, updated: Object.assign({}, s.updated, p ? { phone: 1 } : {}, e ? { email: 1 } : {}), d: {} });
    } catch (x) { this.setState({ busy: false, err: 'Something went wrong. Please try again or ask the front desk.' }); }
  }
  async saveEc() {
    const s = this.state, n = (s.d.ecn || '').trim(), r = (s.d.ecr || '').trim(), p = (s.d.ecp || '').trim();
    if (p.replace(/\D/g, '').length !== 10) { this.setState({ err: 'Please check this field.', errK: 'ecp' }); return; }
    this.setState({ busy: true });
    try {
      await api.kioskUpdate(s.cur.id, s.auth.last, s.auth.dob, { emergency_name: n, emergency_rel: r, emergency_phone: p });
      const cur = Object.assign({}, s.cur, { emergency_name: n.split(' ')[0] + ' ' + ((n.split(' ')[1] || ' ')[0]) + '.', emergency_rel: r });
      this.go('review', { cur, updated: Object.assign({}, s.updated, { ec: 1 }), d: {} });
    } catch (x) { this.setState({ busy: false, err: 'Something went wrong. Please try again or ask the front desk.' }); }
  }
  async checkIn() {
    const s = this.state; this.setState({ busy: true });
    try {
      const r = await api.kioskCheckIn(s.cur.id, s.auth.last, s.auth.dob, !!s.d.ack);
      this.go(r === 'ALREADY' ? 'already' : 'sms', { d: {}, smsLast4: '' });
    } catch (x) { this.setState({ busy: false, err: 'Something went wrong. Please try again or ask the front desk.' }); }
  }
  async sendWalkin() {
    const s = this.state; this.setState({ busy: true });
    try {
      await api.kioskWalkin({ location_id: s.clinic, child_first: s.d.wf.trim(), child_last: s.d.wl.trim(), phone: s.d.wp.trim(), returning: s.d.wret === 'yes', preferred_language: s.lang, npp_ack: true, sms_opt_in: !!s.d.wsms });
      this.go('wDone', { d: {}, walkSms: !!s.d.wsms });
    } catch (x) { this.setState({ busy: false, err: 'Something went wrong. Please try again or ask the front desk.' }); }
  }
  async smsYes() {
    const s = this.state, alt = (s.d.sphone || '').trim();
    if ((s.useAlt || !s.cur.phone_last4) && alt.replace(/\D/g, '').length !== 10) { this.setState({ err: 'Please check this field.', errK: 'sphone' }); return; }
    this.setState({ busy: true });
    try {
      const last4 = await api.kioskSmsOptIn(s.cur.id, s.auth.last, s.auth.dob, s.useAlt || !s.cur.phone_last4 ? alt : null, !!s.d.car, s.lang);
      this.go('done', { d: {}, smsLast4: last4 || '' });
    } catch (x) { this.setState({ busy: false, err: 'Something went wrong. Please try again or ask the front desk.' }); }
  }
  nextSibling() {
    const s = this.state, rest = s.pendingSiblings;
    if (rest.length) { this.choose(rest[0], s.auth, rest); return; }
    this.go('find', { d: {}, cur: null, auth: null });
  }

  // ───── UI pieces ─────
  field(k, label, o = {}) {
    const s = this.state, bad = s.err && s.errK === k;
    return html`<label class=${'fld' + (bad ? ' bad' : '')}><span>${this.t(label)}</span>
      <input value=${s.d[k] || ''} type=${o.type || 'text'} inputmode=${o.mode || 'text'} maxlength=${o.max || 80} placeholder=${o.ph || ''} autocomplete="off" autocorrect="off" spellcheck=${false} autocapitalize=${o.cap || 'words'} aria-label=${o.aria || this.t(label)} data-k=${k}
        onInput=${(e) => { let v = e.target.value; if (o.num) { v = v.replace(/\D/g, ''); e.target.value = v; if (o.next && v.length === o.max) { const n = document.querySelector(`[data-k="${o.next}"]`); n && n.focus(); } } if (o.phone) { v = fmtPhone(v); e.target.value = v; } this.setD(k, v); }}
        onKeyDown=${(e) => { if (e.key === 'Enter') { const b = document.querySelector('.go:not([disabled])'); if (b) { e.preventDefault(); b.click(); } } }} /></label>`;
  }
  errBox() { return this.state.err ? html`<div class="err" role="alert"><${Icon} d=${I.warn} size=${26} /><span>${this.t(this.state.err)}</span></div>` : null; }
  goBtn(label, onClick, need, busyLabel) { const s = this.state, ok = (need || []).every((k) => k === 'ack' ? !!s.d.ack : (s.d[k] || '').trim()); return html`<button class="go" disabled=${!ok || s.busy} onClick=${onClick}>${s.busy && busyLabel ? this.t(busyLabel) : this.t(label)}</button>`; }
  opt(icon, title, desc, onClick, tone) { return html`<button class=${'opt ' + (tone || '')} onClick=${onClick}><span class="tile"><${Icon} d=${icon} size=${34} /></span><span class="tx"><b>${this.t(title)}</b>${desc ? html`<span class="ds">${this.t(desc)}</span>` : null}</span><${Icon} d=${I.chev} size=${30} cls="chev" /></button>`; }
  inner(n, m, back, body) {
    const t = this.t, pct = n && m ? Math.round(n / m * 100) : 0;
    return html`<main class="shell inner">
      <div class="bar col">${back ? html`<button class="back" onClick=${() => typeof back === 'function' ? back() : this.go(back)}><${Icon} d=${I.back} size=${26} /><span>${t('Back')}</span></button>` : html`<span></span>`}<div class="wm sm"><${Mark} size=${40} /><div><b>Orfanos</b><span>PEDIATRICS</span></div></div></div>
      ${n ? html`<div class="prog col"><div class="track" role="progressbar" aria-valuemin="1" aria-valuemax=${m} aria-valuenow=${n} aria-label=${t('Step') + ' ' + n + ' ' + t('of') + ' ' + m}><i style=${{ width: pct + '%' }}></i></div><p><span>${t('Step')} ${n} ${t('of')} ${m}</span><button class="lk" onClick=${() => this.endSession('patient')}>${t('Start over')}</button></p></div>` : null}
      <div class="body col" key=${this.state.screen}>${body}</div></main>`;
  }
  done(title, lede, extra) {
    const s = this.state, t = this.t, left = s.doneLeft || CFG.DONE_END;
    return html`<main class="shell center"><div class="donewrap">
      <svg class="bigcheck" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="54" fill="#C8DA2E" class="fb" style="animation: pop .6s cubic-bezier(.34,1.56,.64,1) both"></circle><path d="M36 62l16 16 33-35" fill="none" stroke="#0B1633" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1" style="animation: draw .6s .4s cubic-bezier(.65,0,.35,1) forwards"></path></svg>
      <h2 class="big" tabindex="-1">${t(title)}</h2>${lede}${extra}
      <p class="note">${t('This screen clears itself in')} ${left} ${t('seconds.')}</p></div></main>`;
  }

  // ───── screens ─────
  screens = {
    setup: () => html`<main class="shell center"><div class="setup">${this.admPanel(true)}</div></main>`,

    attract: () => {
      const s = this.state, L = this.loc();
      const split = (str, start) => str.split('').map((ch, i) => html`<span style=${{ display: 'inline-block', animation: `letter .6s ${(start + i * 0.028).toFixed(3)}s cubic-bezier(.22,1,.36,1) both` }}>${ch === ' ' ? ' ' : ch}</span>`);
      return html`<button class="attract" key=${s.introKey} onClick=${() => this.go('lang')} aria-label="Touch to check in. Toque para registrarse.">
        <div class="at-top"><span class="clinictap" onClick=${(e) => this.tapClinic(e)}>${L ? L.city + ' · ' + L.area : ''}</span><span>${s.now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</span></div>
        <svg viewBox="0 0 400 400" class="at-logo" aria-hidden="true">
          <defs><clipPath id="oc"><circle cx="200" cy="200" r="185"></circle></clipPath><filter id="sh" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="-6" dy="10" stdDeviation="9" flood-color="#0B1633" flood-opacity=".3"></feDropShadow></filter></defs>
          <circle class="fb" cx="200" cy="200" r="185" fill="none" stroke="#C8DA2E" stroke-width="3" style="animation: ripple 1.3s .55s cubic-bezier(.2,.7,.3,1) both"></circle>
          <circle class="fb" cx="200" cy="200" r="185" fill="none" stroke="#5AA9E6" stroke-width="2" style="animation: ripple 1.6s .8s cubic-bezier(.2,.7,.3,1) both"></circle>
          <circle class="fb" cx="200" cy="200" r="185" fill="#C8DA2E" style="animation: pop .9s .15s cubic-bezier(.34,1.56,.64,1) both"></circle>
          <g transform="translate(92 70) scale(1.25) rotate(-12 100 140)"><g class="fb" style="animation: rise 1s .7s cubic-bezier(.22,1,.36,1) both"><path d=${HAND_D} pathLength="1" fill="#1B3A7A" fill-opacity="0" stroke="#1B3A7A" stroke-width="6" stroke-linejoin="round" stroke-dasharray="1" stroke-dashoffset="1" style="animation: draw 1s .75s cubic-bezier(.65,0,.35,1) forwards, fillin .55s 1.35s ease-out forwards"></path></g></g>
          <g transform="translate(170 140) scale(.95) rotate(22 100 140)"><g class="fb" filter="url(#sh)" style="animation: land .95s 1.85s cubic-bezier(.34,1.3,.64,1) both"><path d=${HAND_D} fill="#5AA9E6" stroke="#5AA9E6" stroke-width="6" stroke-linejoin="round" transform="translate(200 0) scale(-1 1)"></path>
            <g class="fb" style="animation: cross .6s 2.6s cubic-bezier(.34,1.7,.64,1) both"><rect x="90" y="140" width="20" height="56" rx="4" fill="#FFFFFF"></rect><rect x="72" y="158" width="56" height="20" rx="4" fill="#FFFFFF"></rect></g></g></g>
          <g clip-path="url(#oc)"><rect x="160" y="-100" width="70" height="600" fill="#FFFFFF" opacity=".35" style="animation: shine 1.1s 2.95s cubic-bezier(.45,0,.2,1) both"></rect></g>
        </svg>
        <div class="at-word d"><div>${split('ATHANASI ORFANOS, M.D.', 3.0)}</div><div class="lime">${split('PEDIATRICS', 3.35)}</div></div>
        <div class="at-cta"><span class="pulse"></span>Touch to check in <span class="sep">·</span> <span lang="es">Toque para registrarse</span></div>
      </button>`;
    },

    lang: () => html`<div class="langwrap"><div class="split">
        <button class="half en" onClick=${() => this.go('welcome', { lang: 'en' })} aria-label="Continue in English"><span class="kick">Welcome</span><span class="word d">English <${Icon} d="M5 12h14M13 6l6 6-6 6" size=${56} sw=${2.2} cls="arw" /></span></button>
        <button class="half es" onClick=${() => this.go('welcome', { lang: 'es' })} aria-label="Continuar en español"><span class="kick">Bienvenidos</span><span class="word d">Español <${Icon} d="M5 12h14M13 6l6 6-6 6" size=${56} sw=${2.2} cls="arw" /></span></button>
        <div class="fadeLime" aria-hidden="true"></div>
        <div class="langcard"><div><img src="orfanos-logo.png" alt="Athanasi Orfanos, M.D. Pediatrics" /><p>Choose your language · Elija su idioma</p></div></div>
      </div></div>`,

    welcome: () => {
      const t = this.t, s = this.state, L = this.loc();
      return html`<main class="shell welcome">
        <div class="top col"><div class="wm"><${Mark} size=${56} /><div><b>Orfanos</b><span>PEDIATRICS${L ? ' · ' + L.city.toUpperCase() : ''}</span></div></div>
          <div class="lang" role="group" aria-label="Language"><button aria-pressed=${s.lang === 'en'} onClick=${() => this.setState({ lang: 'en' })}>English</button><button lang="es" aria-pressed=${s.lang === 'es'} onClick=${() => this.setState({ lang: 'es' })}>Español</button></div></div>
        <section class="hero col">
          <div><p class="eyebrow">${t('Welcome to Orfanos Pediatrics')}</p><h1 tabindex="-1" class="d">${t('Welcome.')}</h1><p class="lede">${t('Let’s get you checked in.')}</p></div>
          <div class="opts">${this.opt(I.cal, 'I have an appointment', 'Check in for a scheduled visit.', () => this.go('find'), 'lime')}${this.opt(I.walk, 'I’m a walk-in', 'We don’t have an appointment today.', () => this.go('wFirst'), 'navy')}</div>
        </section>
        <footer class="foot col"><div class="row"><button class="lk" onClick=${() => this.go('access')}>${t('Accessibility options')}</button><span>${t('Need help? Please ask the front desk.')}</span></div>
          <div class="sub"><span>${api.DEMO ? html`<button class="lk quiet" onClick=${() => this.setState({ guide: true })}>${t('Demo guide')}</button>` : null}</span><span>${L ? L.address : ''}</span><a class="lk quiet" href="admin.html">Staff</a></div></footer>
      </main>`;
    },

    find: () => {
      if (Date.now() < this.state.lockUntil) return this.screens.locked();
      const t = this.t;
      return this.inner(1, 4, 'welcome', html`<h2 tabindex="-1" class="d">${t('Let’s find the appointment.')}</h2><p class="lede">${t('Enter the patient’s information. For your child, use your child’s name and birthday.')}</p>
        ${this.field('ln', 'Patient’s last name')}
        <fieldset><legend>${t('Patient’s date of birth')}</legend><div class="dob">
          ${this.field('mm', 'Month', { num: 1, max: 2, mode: 'numeric', ph: 'MM', cap: 'off', next: 'dd' })}${this.field('dd', 'Day', { num: 1, max: 2, mode: 'numeric', ph: 'DD', cap: 'off', next: 'yy' })}${this.field('yy', 'Year', { num: 1, max: 4, mode: 'numeric', ph: 'YYYY', cap: 'off' })}
        </div></fieldset>${this.errBox()}${this.goBtn('Continue', () => this.find(), ['ln', 'mm', 'dd', 'yy'], 'Continue')}`);
    },
    locked: () => { const t = this.t; return this.inner(0, 0, () => this.endSession('patient'), html`<div class="iconhead warn"><${Icon} d=${I.warn} size=${56} /></div><h2 tabindex="-1" class="d">${t('Please see the front desk.')}</h2><p class="lede">${t('Too many attempts. A team member will help you check in.')}</p><button class="go" onClick=${() => this.endSession('patient')}>${t('Return to start')}</button>`); },
    pick: () => { const t = this.t, s = this.state; return this.inner(2, 4, 'find', html`<h2 tabindex="-1" class="d">${t('Who are we checking in?')}</h2><p class="lede">${t('We found more than one visit today.')}</p>
      <div class="opts">${s.hits.map((x) => this.opt(I.child, x.child_first, fmtT(toMin(x.appt_time)) + ' · ' + reasonName(x.reason, s.lang === 'es'), () => this.choose(x, s.auth, s.hits)))}</div>`); },
    confirm: () => {
      const t = this.t, s = this.state, a = s.cur, L = this.loc(), es = s.lang === 'es';
      return this.inner(2, 4, s.hits.length > 1 ? 'pick' : 'find', html`<h2 tabindex="-1" class="d">${t('We found the appointment.')}</h2><p class="lede">${t('Please confirm that the details below are correct.')}</p>
        <div class="sum"><div class="sum-top"><div class="nm d">${a.child_first}</div><div class="time d">${fmtT(toMin(a.appt_time))}</div></div>
          <div class="sum-rows"><p><span>${t('Today')}</span><b>${new Date().toLocaleDateString(es ? 'es-US' : 'en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</b></p>
          <p><span>${es ? 'Motivo' : 'Visit'}</span><b>${reasonName(a.reason, es)}</b></p><p><span>${es ? 'Proveedor' : 'Provider'}</span><b>${t('First available provider')}</b></p><p><span>${es ? 'Clínica' : 'Clinic'}</span><b>${L ? L.city + ' · ' + L.area : ''}</b></p></div></div>
        ${this.goBtn('Yes, that’s right', () => this.go('review'))}<button class="sec" onClick=${() => { api.kioskEvent(s.clinic, 'Patient said appointment was not theirs'); this.go('find', { cur: null, d: {} }); }}>${t('This isn’t our appointment')}</button>`);
    },
    review: () => {
      const t = this.t, s = this.state, a = s.cur, U = s.updated;
      const row = (label, val, sec, upd, add) => html`<div class="rw"><div><small>${t(label)}</small>${val || html`<span class="mu">${t('Not on file')}</span>`}${upd ? html`<span class="upd">${t('Updated')}</span>` : null}</div><button class="lk" onClick=${() => this.go({ contact: 'editcontact', ec: 'editec', ins: 'editins' }[sec], { d: {} })}>${t(val || !add ? 'Edit' : 'Add')}<span class="sr"> ${t(label)}</span></button></div>`;
      return this.inner(3, 4, 'confirm', html`<h2 tabindex="-1" class="d">${t('Is your information still correct?')}</h2><p class="lede">${t('Please review what we have on file.')}</p>
        <div class="card"><p class="grp">${t('Parent or guardian contact')}</p>${row('Mobile phone', a.phone_last4 ? '(•••) •••-' + a.phone_last4 : '', 'contact', U.phone)}${row('Email', a.email_masked, 'contact', U.email)}</div>
        <div class="card"><p class="grp">${t('Emergency contact')}</p>${row(a.emergency_rel || 'Emergency contact', a.emergency_name, 'ec', U.ec, true)}</div>
        <div class="card"><p class="grp">${t('Insurance')}</p>${row('Plan', a.insurance === 'self' ? (s.lang === 'es' ? 'Pago propio' : 'Self-pay') : a.insurance === 'other' ? (s.lang === 'es' ? 'Otro seguro' : 'Other plan') : a.insurance, 'ins')}${row('Member ID', a.member_last4 ? '••••' + a.member_last4 : '', 'ins')}</div>
        ${this.goBtn('Everything looks correct', () => this.go('privacy', { d: {} }))}<button class="sec" onClick=${() => this.go('editcontact', { d: {} })}>${t('I need to make changes')}</button>`);
    },
    editcontact: () => { const t = this.t; return this.inner(3, 4, 'review', html`<h2 tabindex="-1" class="d">${t('Update your contact information')}</h2><p class="lede">${t('Fill in only what has changed.')}</p>
      ${this.field('nphone', 'New mobile phone', { type: 'tel', mode: 'tel', phone: 1, max: 14, cap: 'off' })}${this.field('nemail', 'New email', { type: 'email', mode: 'email', cap: 'off', max: 160 })}${this.errBox()}${this.goBtn('Save changes', () => this.saveContact(), [], 'Saving…')}`); },
    editec: () => { const t = this.t; return this.inner(3, 4, 'review', html`<h2 tabindex="-1" class="d">${t('Emergency contact')}</h2><p class="lede">${t('Who should we call in an emergency?')}</p>
      ${this.field('ecn', 'Full name')}${this.field('ecr', 'Relationship')}${this.field('ecp', 'Phone number', { type: 'tel', mode: 'tel', phone: 1, max: 14, cap: 'off' })}${this.errBox()}${this.goBtn('Save changes', () => this.saveEc(), ['ecn', 'ecr', 'ecp'], 'Saving…')}`); },
    editins: () => { const t = this.t; return this.inner(3, 4, 'review', html`<div class="iconhead"><${Icon} d=${I.shield} size=${52} /></div><h2 tabindex="-1" class="d">${t('Insurance changes')}</h2><p class="lede">${t('Please bring your insurance card to the front desk and a team member will update it with you.')}</p>${this.goBtn('Okay', () => this.go('review'))}`); },
    privacy: () => this.privacyScreen(4, 4, 'review', 'Check us in', () => this.checkIn(), 'Checking in…'),
    sms: () => {
      const t = this.t, s = this.state, a = s.cur, alt = s.useAlt || !a.phone_last4;
      return this.inner(0, 0, null, html`<div class="iconhead"><${Icon} d="M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18h2M9 7h6M9 11h4" size=${50} /></div>
        <h2 tabindex="-1" class="d">${t('Want text updates?')}</h2><p class="lede">${t('We’ll text you when it’s almost your turn, so you can relax.')}</p>
        ${alt ? this.field('sphone', 'Mobile number for texts', { type: 'tel', mode: 'tel', phone: 1, max: 14, cap: 'off' })
              : html`<div class="phonebox"><span>${t('We’ll text')} <b>(•••) •••-${a.phone_last4}</b></span><button class="lk" onClick=${() => this.setState({ useAlt: true })}>${t('Use a different number')}</button></div>`}
        <label class="check"><input type="checkbox" checked=${!!s.d.car} onChange=${(e) => this.setD('car', e.target.checked)} /><span>${t('We’ll wait in our car. Text us when it’s our turn.')}</span></label>
        ${this.errBox()}
        <button class="go lime" disabled=${s.busy} onClick=${() => this.smsYes()}>${s.busy ? t('Saving…') : t('Yes, text me updates')}</button>
        <button class="sec" disabled=${s.busy} onClick=${() => this.go('done', { smsLast4: '' })}>${t('No thanks')}</button>
        <p class="consent">${t('By tapping “Yes”, you agree to receive automated text messages from Orfanos Pediatrics about today’s visit (check-in, place in line, room ready, delays). Message frequency varies. Msg & data rates may apply. Reply STOP to opt out, HELP for help. Consent is not required to receive care. Terms: orfanos site › SMS Terms.')}</p>`);
    },
    done: () => {
      const t = this.t, s = this.state;
      return this.done('You’re all checked in.', html`<p class="lede">${t('Thank you')}, ${s.who}. ${t('The front desk knows you’re here.')}</p>${s.smsLast4 ? html`<div class="smsbox">${t('We’ll text updates to')} <b>(•••) •••-${s.smsLast4}</b></div>` : null}`,
        html`<div class="okbox"><${Icon} d=${I.check} size=${30} /><span>${t('Please have a seat in the waiting area.')}</span></div>
        <div class="btnrow"><button class="go" onClick=${() => this.endSession('done')}>${t('Finish')}</button><button class="sec" onClick=${() => this.nextSibling()}>${t('Check in another child')}</button></div>`);
    },
    already: () => { const t = this.t; return this.done('You’re already checked in.', html`<p class="lede">${t('Please have a seat. We’ll be with you shortly.')}</p>`, html`<div class="btnrow"><button class="go" onClick=${() => this.endSession('done')}>${t('Finish')}</button><button class="sec" onClick=${() => this.nextSibling()}>${t('Check in another child')}</button></div>`); },

    wFirst: () => { const t = this.t; return this.inner(1, 3, 'welcome', html`<h2 tabindex="-1" class="d">${t('Has the patient been seen here before?')}</h2><p class="lede emerg"><${Icon} d=${I.warn} size=${24} /> ${t('If this is an emergency, please tell the front desk or call 911.')}</p>
      <div class="opts">${this.opt(I.check, 'Yes, we’ve been here before', '', () => this.go('wInfo', { d: Object.assign({}, this.state.d, { wret: 'yes' }) }), 'lime')}${this.opt(I.child, 'No, this is a new patient', '', () => this.go('wInfo', { d: Object.assign({}, this.state.d, { wret: 'no' }) }), 'navy')}</div>`); },
    wInfo: () => { const t = this.t; return this.inner(2, 3, 'wFirst', html`<h2 tabindex="-1" class="d">${t('Tell us who the patient is.')}</h2><p class="lede">${t('We’ll only use this to reach you today.')}</p>
      ${this.field('wf', 'Patient’s first name')}${this.field('wl', 'Patient’s last name')}${this.field('wp', 'Parent or guardian mobile phone', { type: 'tel', mode: 'tel', phone: 1, max: 14, cap: 'off' })}${this.errBox()}
      ${this.goBtn('Continue', () => { if ((this.state.d.wp || '').replace(/\D/g, '').length !== 10) { this.setState({ err: 'Please check this field.', errK: 'wp' }); return; } this.go('wPriv'); }, ['wf', 'wl', 'wp'])}`); },
    wPriv: () => this.privacyScreen(3, 3, 'wInfo', 'Send to front desk', () => this.sendWalkin(), 'Sending…', true),
    wDone: () => { const t = this.t; return this.done('Your request has been sent.', html`<p class="lede">${t('A team member will let you know if a provider can see the patient today. A visit is not guaranteed.')}</p>${this.state.walkSms ? html`<div class="smsbox">${t('We’ll text you at the number you gave us.')}</div>` : null}<p class="note emerg">${t('If this is an emergency, please tell the front desk or call 911.')}</p>`, html`<button class="go" onClick=${() => this.endSession('done')}>${t('Finish')}</button>`); },

    access: () => {
      const t = this.t, s = this.state, z = [['Standard', 1], ['Large', 1.15], ['Largest', 1.3]];
      return this.inner(0, 0, 'welcome', html`<h2 tabindex="-1" class="d">${t('Accessibility options')}</h2>
        <p class="grp">${t('Text size')}</p><div class="sz">${z.map((x) => html`<button class="opt small" aria-pressed=${s.zoom === x[1]} onClick=${() => this.setState({ zoom: x[1] })}><span class="tx"><b style=${{ fontSize: (1.2 * x[1]) + 'rem' }}>${t(x[0])}</b></span></button>`)}</div>
        <p class="grp">${t('Simple mode')}</p><button class="opt small" aria-pressed=${s.simple} onClick=${() => this.setState({ simple: !s.simple })}><span class="tx"><b>${t(s.simple ? 'On' : 'Off')}</b><span class="ds">${t('Shows fewer words on each screen.')}</span></span></button>
        <br />${this.goBtn('Done', () => this.go('welcome'))}`);
    }
  };
  privacyScreen(n, m, back, label, onGo, busyLabel, walkSms) {
    const t = this.t, s = this.state;
    return this.inner(n, m, back, html`<h2 tabindex="-1" class="d">${t('Almost done.')}</h2><p class="lede">${t('Please read and confirm.')}</p>
      <div class="nppbox"><b>${t('Notice of Privacy Practices')}</b><p>${t('We use and share your child’s health information to provide care, to run our practice, and as the law allows. You have the right to see this information and to ask for changes. A full copy is available at the front desk.')}</p></div>
      <label class="check"><input type="checkbox" checked=${!!s.d.ack} onChange=${(e) => this.setD('ack', e.target.checked)} /><span>${t('I have received the Notice of Privacy Practices.')}</span></label>
      ${walkSms ? html`<label class="check"><input type="checkbox" checked=${!!s.d.wsms} onChange=${(e) => this.setD('wsms', e.target.checked)} /><span>${t('Text me about this request')}<small class="consent-in">${t('Automated texts from Orfanos Pediatrics about this walk-in request. Msg & data rates may apply. Reply STOP to opt out. Optional.')}</small></span></label>` : null}
      ${this.errBox()}${this.goBtn(label, onGo, ['ack'], busyLabel)}`);
  }

  render(_, s) {
    const sc = !s.clinic ? 'setup' : s.screen, t = this.t;
    return html`<div class=${'kiosk sc-' + sc}>
      ${this.screens[sc]()}
      ${s.warn ? html`<div class="scrim"><div class="dlg" role="alertdialog" aria-modal="true" aria-labelledby="wt"><h2 id="wt" class="d">${t('Are you still there?')}</h2><p>${t('To protect your privacy, this screen will clear in')} <b>${s.warn}</b> ${t('seconds.')}</p>
        <button class="go" onClick=${() => { this.last = Date.now(); this.setState({ warn: 0 }); }}>${t('I’m still here')}</button><button class="sec" onClick=${() => this.endSession('patient')}>${t('Clear screen now')}</button></div></div>` : null}
      ${s.adm && s.clinic ? html`<div class="scrim"><div class="dlg wide setup adm" role="dialog" aria-modal="true">${this.admPanel(false)}</div></div>` : null}
      ${s.guide ? html`<div class="scrim"><div class="dlg wide" role="dialog" aria-modal="true" aria-labelledby="gt"><h2 id="gt" class="d">Demo guide</h2><p>Demo data only. To check in, type one of today's patients at this clinic:</p>
        <table class="tbl"><thead><tr><th>Patient</th><th>Date of birth</th><th>Time</th></tr></thead><tbody>${api.demoTodayPatients(s.clinic).map((p) => html`<tr><td>${p.name}${p.arrived ? ' (already in)' : ''}</td><td>${p.dob.slice(5, 7)}/${p.dob.slice(8)}/${p.dob.slice(0, 4)}</td><td>${fmtT(toMin(p.time))}</td></tr>`)}</tbody></table>
        <p class="small">No one listed? Book a visit for today at this clinic on the website, or switch clinics by triple-tapping the clinic name at the top left. Staff view: <a href="admin.html">admin.html</a></p>
        <button class="go" onClick=${() => { this.last = Date.now(); this.setState({ guide: false }); }}>Close</button></div></div>` : null}
    </div>`;
  }
}

render(h(Kiosk, {}), document.getElementById('app'));
