import { DEFAULT_CFG, PHASE_LABEL, initial, left, start, pause, reset, setPhase, skip, advance, refresh, clampCfg,
  dur, dayKey, addFocus, fmtClock, fmtMinutes, fmtAgo } from './timer.js';

const $ = id => document.getElementById(id);
const K = { cfg: 'pomo2-cfg', state: 'pomo2-state', days: 'pomo2-days' };
const RING = 2 * Math.PI * 46;

const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* stockage indisponible : l'app reste utilisable */ } };

let cfg = clampCfg(load(K.cfg, {}));
let st = load(K.state, null);
if (!st || !['focus', 'short', 'long'].includes(st.phase) || !['ready', 'running', 'paused'].includes(st.status)) st = initial(cfg);
let days = load(K.days, {});
let armed = null;           // 'reset' | 'skip' : double appui de confirmation
let armTimer = 0, pulseTimer = 0;

/* ---------- son (débloqué au premier geste de l'utilisateur) ---------- */
let ac = null;
function unlockAudio() {
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
  } catch { ac = null; }
}
function chime(up) {
  if (!cfg.sound || !ac) return;
  const notes = up ? [660, 880, 1175] : [880, 660, 523];
  notes.forEach((f, i) => {
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * 0.22;
    o.type = 'sine'; o.frequency.value = f; o.connect(g); g.connect(ac.destination);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o.start(t); o.stop(t + 0.55);
  });
}

/* ---------- écran maintenu allumé ---------- */
let lock = null;
async function wake() {
  if (!cfg.wake || !('wakeLock' in navigator) || lock || document.visibilityState !== 'visible') return;
  try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } catch { lock = null; }
}
function unwake() { if (lock) { lock.release().catch(() => {}); lock = null; } }

/* ---------- rendu ---------- */
const shell = $('shell');
function render(now = Date.now()) {
  const ms = left(st, now), total = dur(cfg, st.phase);
  const name = PHASE_LABEL[st.phase];
  shell.dataset.phase = st.phase; shell.dataset.status = st.status; shell.dataset.glass = cfg.glass;

  const txt = fmtClock(ms);
  if ($('time').textContent !== txt) $('time').textContent = txt;
  $('time').classList.toggle('long', txt.length > 5);
  $('prog').style.strokeDasharray = RING.toFixed(2);
  $('prog').style.strokeDashoffset = (RING * (1 - Math.min(1, ms / total))).toFixed(2);

  const state = st.status === 'paused' ? `${name} · en pause` : st.status === 'ready' ? `${name} · prêt` : name;
  if ($('state').textContent !== state) $('state').textContent = state;
  $('end').textContent = st.status === 'running'
    ? 'Fin à ' + new Date(st.endAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    : st.status === 'paused' ? 'En pause' : fmtMinutes(cfg[st.phase]);
  $('go').textContent = st.status === 'running' ? 'Pause' : st.status === 'paused' ? 'Reprendre' : 'Démarrer';

  document.querySelectorAll('#seg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.p === st.phase)));
  const dots = $('dots');
  if (dots.children.length !== cfg.every) dots.innerHTML = '<i></i>'.repeat(cfg.every);
  [...dots.children].forEach((d, i) => d.classList.toggle('on', i < st.cycle));
  const t = days[dayKey(now)];
  $('today').textContent = t ? `Aujourd'hui : ${t.n} session${t.n > 1 ? 's' : ''} · ${fmtMinutes(t.min)}` : '';
  if (document.activeElement !== $('label')) $('label').value = cfg.label;
  document.title = st.status === 'running' ? `${txt} · ${name}` : 'Pomodoro';
  for (const [id, key] of [['reset', 'reset'], ['skip', 'skip']]) {
    const b = $(id); if (armed === key) { b.dataset.armed = '1'; b.textContent = 'Confirmer'; } else if (b.dataset.armed) { delete b.dataset.armed; b.innerHTML = ICON[id]; }
  }
}
const ICON = { reset: $('reset').innerHTML, skip: $('skip').innerHTML };

/* ---------- boucle ---------- */
function persist() { save(K.state, st); }
function tick() {
  const now = Date.now();
  const r = advance(st, cfg, now);
  if (r.events.length) {
    st = r.state;
    if (r.focusDone) { for (let i = 0; i < r.events.length; i++) if (r.events[i].phase === 'focus') days = addFocus(days, dayKey(r.events[i].at), cfg.focus); save(K.days, days); }
    const last = r.events[r.events.length - 1], age = now - last.at;
    if (age < 10000) { chime(last.phase !== 'focus'); shell.dataset.pulse = '1'; clearTimeout(pulseTimer); pulseTimer = setTimeout(() => delete shell.dataset.pulse, 1300); }
    else showLate(`« ${PHASE_LABEL[last.phase]} » terminé ${fmtAgo(age)}.`);
    if (st.status !== 'running') unwake();
    persist();
  }
  render(now);
}
function showLate(msg) { const l = $('late'); l.textContent = msg; l.hidden = false; }
$('late').onclick = () => { $('late').hidden = true; };

function setState(next) { st = next; persist(); render(); }
function disarm() { armed = null; clearTimeout(armTimer); }
function arm(k) { armed = k; clearTimeout(armTimer); armTimer = setTimeout(() => { armed = null; render(); }, 3000); render(); }

$('go').onclick = () => {
  unlockAudio(); disarm(); $('late').hidden = true;
  if (st.status === 'running') { setState(pause(st, Date.now())); unwake(); } else { setState(start(st, Date.now())); wake(); }
};
const inProgress = () => st.status !== 'ready' && left(st, Date.now()) < dur(cfg, st.phase);
$('reset').onclick = () => {
  if (inProgress() && armed !== 'reset') return arm('reset');
  disarm(); unwake(); setState(reset(st, cfg));
};
$('skip').onclick = () => {
  if (inProgress() && armed !== 'skip') return arm('skip');
  disarm(); unwake(); setState(skip(st, cfg));
};
$('seg').onclick = e => { const p = e.target.dataset && e.target.dataset.p; if (p && st.status !== 'running') { disarm(); setState(setPhase(st, cfg, p)); } };
$('label').onchange = e => { cfg = clampCfg({ ...cfg, label: e.target.value }); save(K.cfg, cfg); };
$('label').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };

/* ---------- réglages ---------- */
const sheet = $('sheet');
const fields = { focus: 'c-focus', short: 'c-short', long: 'c-long', every: 'c-every' };
function fillSheet() {
  for (const [k, id] of Object.entries(fields)) $(id).value = cfg[k];
  $('c-auto').checked = cfg.auto; $('c-sound').checked = cfg.sound; $('c-wake').checked = cfg.wake;
  document.querySelectorAll('#glass button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.g === cfg.glass)));
  const t = days[dayKey(Date.now())];
  $('stats').textContent = t ? `${t.n} session${t.n > 1 ? 's' : ''} de travail · ${fmtMinutes(t.min)}` : 'Aucune session terminée pour le moment.';
  $('install-hint').hidden = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
}
function applyCfg(patch) {
  const prevWake = cfg.wake;
  cfg = clampCfg({ ...cfg, ...patch }); save(K.cfg, cfg);
  st = refresh(st, cfg); persist(); render();
  if (cfg.wake && !prevWake && st.status === 'running') wake(); if (!cfg.wake) unwake();
}
$('gear').onclick = () => { fillSheet(); sheet.showModal(); };
for (const [k, id] of Object.entries(fields)) $(id).onchange = () => { applyCfg({ [k]: $(id).value }); fillSheet(); };
$('c-auto').onchange = e => applyCfg({ auto: e.target.checked });
$('c-sound').onchange = e => { unlockAudio(); applyCfg({ sound: e.target.checked }); if (e.target.checked) chime(true); };
$('c-wake').onchange = e => applyCfg({ wake: e.target.checked });
$('glass').onclick = e => { const g = e.target.dataset && e.target.dataset.g; if (g) { applyCfg({ glass: g }); fillSheet(); } };
$('presets').onclick = e => { const d = e.target.dataset; if (d && d.f) { applyCfg({ focus: d.f, short: d.s, long: d.l }); fillSheet(); } };
sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });

/* ---------- cycle de vie ---------- */
setInterval(tick, 250);
for (const ev of ['visibilitychange', 'pageshow', 'focus']) window.addEventListener(ev, () => { tick(); if (document.visibilityState === 'visible' && st.status === 'running') wake(); });
tick();
if (st.status === 'running') wake();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
