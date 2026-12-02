import type { Kind } from './quiz'

/* ---------- types ---------- */

export interface Stat {
  ok: number
  ko: number
  /** result of the last answer: 1 correct, 0 wrong */
  last: 0 | 1
  /** last update, used to merge devices */
  u: number
}

export interface Attempt {
  id: string
  at: number
  kind: Kind
  label: string
  total: number
  ok: number
  ms: number
  passed?: boolean
}

export interface State {
  v: 1
  app: 'prep'
  resetAt: number
  stats: Record<string, Stat>
  history: Attempt[]
}

export const HISTORY_MAX = 60
export const emptyState = (): State => ({ v: 1, app: 'prep', resetAt: 0, stats: {}, history: [] })

export function sanitize(raw: unknown): State | null {
  const r = raw as Partial<State> | null
  if (!r || typeof r !== 'object' || r.v !== 1 || r.app !== 'prep') return null
  return {
    v: 1, app: 'prep',
    resetAt: Number(r.resetAt) || 0,
    stats: r.stats && typeof r.stats === 'object' ? r.stats : {},
    history: Array.isArray(r.history) ? r.history : [],
  }
}

/** Combines two copies (e.g. phone and laptop) without losing answers. */
export function merge(a: State, b: State): State {
  const resetAt = Math.max(a.resetAt, b.resetAt)
  const stats: Record<string, Stat> = {}
  for (const src of [a.stats, b.stats])
    for (const [id, s] of Object.entries(src))
      if (s.u >= resetAt && (!stats[id] || s.u > stats[id].u)) stats[id] = s
  const seen = new Map<string, Attempt>()
  for (const h of [...a.history, ...b.history]) if (h.at >= resetAt) seen.set(h.id, h)
  const history = [...seen.values()].sort((x, y) => y.at - x.at).slice(0, HISTORY_MAX)
  return { v: 1, app: 'prep', resetAt, stats, history }
}
