import { dayKey } from './dates'
import { defaultSettings, emptyState, type AppState, type CounterKey, type DayCounters, type TermProgress } from './store-types'

export const HISTORY_MAX = 400

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

/** Acepta datos de fuera (servidor o copia) y rellena lo que falte. */
export function sanitize(raw: unknown): AppState | null {
  if (!isObj(raw) || raw.v !== 1) return null
  const base = emptyState()
  const pick = <K extends keyof AppState>(k: K) => (isObj(raw[k]) ? (raw[k] as AppState[K]) : base[k])
  const terms: AppState['terms'] = {}
  for (const [id, p] of Object.entries(pick('terms'))) {
    if (!isObj(p) || typeof p.u !== 'number') continue
    const t = p as unknown as TermProgress
    terms[id] = {
      ...t,
      ok: Number(t.ok) || 0, ko: Number(t.ko) || 0, reps: Number(t.reps) || 0, ivl: Number(t.ivl) || 0,
      ease: Number(t.ease) || 2.4, due: Number(t.due) || 0, last: Array.isArray(t.last) ? t.last.slice(-8) : [],
    }
  }
  return {
    ...base,
    resetAt: Number(raw.resetAt) || 0,
    terms,
    lessons: pick('lessons'),
    days: pick('days'),
    history: Array.isArray(raw.history) ? (raw.history as AppState['history']).filter(h => isObj(h) && typeof h.id === 'string' && typeof h.at === 'number') : [],
    ach: pick('ach'),
    missions: pick('missions'),
    records: pick('records'),
    hearts: isObj(raw.hearts) && typeof raw.hearts.n === 'number' ? (raw.hearts as AppState['hearts']) : base.hearts,
    settings: { ...defaultSettings, ...pick('settings') },
  }
}

/** Quita lo anterior a un borrado hecho en otro dispositivo. */
function dropBefore(s: AppState, ts: number): AppState {
  const day = dayKey(ts)
  const days: AppState['days'] = {}
  for (const [dev, map] of Object.entries(s.days))
    days[dev] = Object.fromEntries(Object.entries(map).filter(([d]) => d > day))
  return {
    ...s,
    terms: Object.fromEntries(Object.entries(s.terms).filter(([, p]) => p.u > ts)),
    lessons: Object.fromEntries(Object.entries(s.lessons).filter(([, l]) => l.at > ts)),
    days,
    history: s.history.filter(h => h.at > ts),
    ach: Object.fromEntries(Object.entries(s.ach).filter(([, at]) => at > ts)),
    missions: Object.fromEntries(Object.entries(s.missions).filter(([d]) => d > day)),
    records: {},
  }
}

function mergeMap<T>(a: Record<string, T>, b: Record<string, T>, pick: (x: T, y: T) => T): Record<string, T> {
  const out = { ...a }
  for (const [k, v] of Object.entries(b)) out[k] = k in out ? pick(out[k], v) : v
  return out
}

/**
 * Une el progreso de dos dispositivos sin perder nada: da igual el orden y
 * repetirlo no cambia el resultado.
 */
export function merge(x: AppState, y: AppState): AppState {
  let a = x
  let b = y
  if (a.resetAt > b.resetAt) b = dropBefore(b, a.resetAt)
  else if (b.resetAt > a.resetAt) a = dropBefore(a, b.resetAt)

  const maxCounters = (p: DayCounters, q: DayCounters): DayCounters => mergeMap(p as Record<CounterKey, number>, q as Record<CounterKey, number>, Math.max)
  const history = new Map([...a.history, ...b.history].map(h => [h.id, h]))
  return {
    v: 1,
    resetAt: Math.max(a.resetAt, b.resetAt),
    terms: mergeMap(a.terms, b.terms, (p, q) => (q.u > p.u ? q : p)),
    lessons: mergeMap(a.lessons, b.lessons, (p, q) => ({ best: Math.max(p.best, q.best), at: Math.max(p.at, q.at), n: Math.max(p.n ?? 0, q.n ?? 0) })),
    days: mergeMap(a.days, b.days, (p, q) => mergeMap(p, q, maxCounters)),
    history: [...history.values()].sort((p, q) => q.at - p.at).slice(0, HISTORY_MAX),
    ach: mergeMap(a.ach, b.ach, Math.min),
    missions: mergeMap(a.missions, b.missions, (p, q) => [...new Set([...p, ...q])]),
    records: mergeMap(a.records, b.records, Math.max),
    hearts: (b.hearts?.u ?? 0) > (a.hearts?.u ?? 0) ? b.hearts : a.hearts,
    settings: b.settings.u > a.settings.u ? b.settings : a.settings,
  }
}
