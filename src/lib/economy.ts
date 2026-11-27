import { totals } from './stats'
import type { AppState } from './store-types'

export const MAX_HEARTS = 5
/** cada 4 horas vuelve una vida */
export const REGEN = 4 * 36e5

export const PRICES = { refill: 60, freeze: 120 } as const
export const REWARDS = { lesson: 10, perfect: 5, chest: 25, jump: 40, exam: 30 } as const

export function heartsNow(s: AppState, now = Date.now()) {
  const h = s.hearts ?? { n: MAX_HEARTS, at: 0, u: 0 }
  if (h.n >= MAX_HEARTS || !h.at) return { n: MAX_HEARTS, regen: 0, nextIn: 0 }
  const regen = Math.max(0, Math.floor((now - h.at) / REGEN))
  const n = Math.min(MAX_HEARTS, h.n + regen)
  return { n, regen, nextIn: n >= MAX_HEARTS ? 0 : h.at + (regen + 1) * REGEN - now }
}

export const unlimited = (s: AppState) => !s.settings.hearts

export const gems = (s: AppState) => {
  const t = totals(s)
  return Math.max(0, t.gems - t.spent)
}

export const fmtWait = (ms: number) => {
  const m = Math.ceil(ms / 60000)
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`
}
