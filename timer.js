// Logique du minuteur : fonctions pures, basées sur une HEURE DE FIN (jamais sur un compteur de ticks).
// Ainsi le temps affiché reste exact même si Safari suspend la page en arrière-plan.
export const MIN = 60000;
export const DEFAULT_CFG = { focus: 25, short: 5, long: 15, every: 4, auto: false, sound: true, wake: true, glass: 'teinte', label: '' };
export const PHASE_LABEL = { focus: 'Travail', short: 'Pause', long: 'Pause longue' };
export const LIMITS = { focus: [1, 120], short: [1, 30], long: [1, 60], every: [2, 8] };

export const dur = (cfg, p) => cfg[p] * MIN;
export const initial = cfg => ({ phase: 'focus', status: 'ready', remaining: dur(cfg, 'focus'), endAt: null, cycle: 0 });
export const left = (s, now) => (s.status === 'running' ? Math.max(0, s.endAt - now) : s.remaining);

export const start = (s, now) => (s.status === 'running' ? s : { ...s, status: 'running', endAt: now + s.remaining });
export const pause = (s, now) => (s.status !== 'running' ? s : { ...s, status: 'paused', remaining: left(s, now), endAt: null });
export const reset = (s, cfg) => ({ ...s, status: 'ready', remaining: dur(cfg, s.phase), endAt: null });
export const setPhase = (s, cfg, phase) => ({ ...s, phase, status: 'ready', remaining: dur(cfg, phase), endAt: null });

// Phase suivante. counted = la session de travail vient d'être terminée (elle compte dans le cycle).
export function nextOf(s, cfg, counted) {
  if (s.phase !== 'focus') return { phase: 'focus', cycle: s.cycle };
  const cycle = counted ? s.cycle + 1 : s.cycle;
  return cycle >= cfg.every ? { phase: 'long', cycle: 0 } : { phase: 'short', cycle };
}
export function skip(s, cfg) {
  const n = nextOf(s, cfg, false);
  return { phase: n.phase, cycle: n.cycle, status: 'ready', remaining: dur(cfg, n.phase), endAt: null };
}

// Traite toutes les phases terminées jusqu'à `now` (rattrapage après une suspension de la page).
export function advance(s, cfg, now) {
  const events = []; let focusDone = 0, cur = s, guard = 0;
  while (cur.status === 'running' && now >= cur.endAt && guard++ < 100) {
    const at = cur.endAt, ph = cur.phase, counted = ph === 'focus';
    if (counted) focusDone++;
    const n = nextOf(cur, cfg, counted);
    events.push({ phase: ph, at, next: n.phase });
    const d = dur(cfg, n.phase);
    cur = cfg.auto
      ? { phase: n.phase, cycle: n.cycle, status: 'running', remaining: d, endAt: at + d }
      : { phase: n.phase, cycle: n.cycle, status: 'ready', remaining: d, endAt: null };
  }
  return { state: cur, events, focusDone };
}

// Si la durée de la phase change dans les réglages alors qu'elle n'a pas démarré.
export const refresh = (s, cfg) => (s.status === 'ready' ? { ...s, remaining: dur(cfg, s.phase) } : s);

export function clampCfg(c) {
  const out = { ...DEFAULT_CFG, ...c };
  for (const [k, [lo, hi]] of Object.entries(LIMITS)) {
    const v = Math.round(Number(out[k]));
    out[k] = Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : DEFAULT_CFG[k];
  }
  if (!['clair', 'standard', 'teinte', 'opaque'].includes(out.glass)) out.glass = DEFAULT_CFG.glass;
  out.label = String(out.label || '').slice(0, 40);
  return out;
}

// Statistiques du jour
export const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export function addFocus(days, key, minutes, n = 1) {
  const d = { ...(days || {}) }, o = d[key] || { n: 0, min: 0 };
  d[key] = { n: o.n + n, min: o.min + minutes * n };
  const keys = Object.keys(d).sort();
  keys.slice(0, Math.max(0, keys.length - 60)).forEach(k => delete d[k]);
  return d;
}

export function fmtClock(ms) {
  const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60, p = n => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(r)}` : `${p(m)}:${p(r)}`;
}
export const fmtMinutes = m => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`);
export function fmtAgo(ms) {
  const m = Math.floor(ms / 60000);
  if (m < 1) return 'à l\'instant';
  if (m < 60) return `il y a ${m} min`;
  const h = Math.floor(m / 60); return `il y a ${h} h ${String(m % 60).padStart(2, '0')}`;
}
