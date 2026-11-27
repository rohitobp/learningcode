// Liga semanal con rivales simulados: todo se calcula a partir de la fecha y de tu XP,
// así que es igual en todos tus dispositivos y no hay que guardar nada.
import { addDays, dayKey, parseDay } from './dates'
import { dayTotals } from './stats'
import type { AppState } from './store-types'

export const TIERS = ['Arena', 'Concha', 'Coral', 'Ámbar', 'Perla', 'Jade', 'Zafiro', 'Rubí', 'Esmeralda', 'Diamante'] as const
export const TIER_COLORS = ['#c9a86a', '#e8b4a0', '#f2745f', '#e9a23b', '#d9d4ea', '#3fae7d', '#3b7fd9', '#d63a55', '#14a06f', '#7fd6e8']
export const SIZE = 20
export const UP = 5
export const DOWN = 5

const NAMES = [
  'Lucía', 'Mateo', 'Sofía', 'Hugo', 'Martina', 'Leo', 'Valeria', 'Daniel', 'Paula', 'Álvaro', 'Julia', 'Pablo', 'Carla', 'Marcos',
  'Noa', 'Adrián', 'Irene', 'Diego', 'Elena', 'Bruno', 'Aitana', 'Iker', 'Nerea', 'Unai', 'Ainhoa', 'Javi', 'Lola', 'Mario', 'Sara',
  'Óscar', 'Alba', 'Nico', 'Vega', 'Raúl', 'Inés', 'Gael', 'Candela', 'Marc', 'Olivia', 'Thiago', 'Abril', 'Kenji', 'Amira', 'Yusuf',
  'Priya', 'Chen', 'Fatima', 'Ana', 'Rocío', 'Sergio', 'Lara', 'Íñigo', 'Mía', 'Rubén', 'Nadia', 'Tomás', 'Clara', 'Joel', 'Emma',
]

function rng(seed: string) {
  let h = 2166136261
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return () => {
    h = (h + 0x6d2b79f5) >>> 0
    let t = h
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Lunes de la semana de un día. */
export function weekOf(day: string) {
  const dow = (parseDay(day).getDay() + 6) % 7
  return addDays(day, -dow)
}

export function userWeekXp(s: AppState, week: string, upTo = addDays(week, 6)) {
  let xp = 0
  for (let d = week; d <= upTo && d <= addDays(week, 6); d = addDays(d, 1)) xp += dayTotals(s, d).xp
  return xp
}

export interface Rival {
  name: string
  xp: number
  color: string
  you?: boolean
}

/** Rivales de una semana y liga; `progress` de 0 a 1 es cuánto de la semana ha pasado. */
function rivals(week: string, tier: number, progress: number): Rival[] {
  const r = rng(`${week}#${tier}`)
  const used = new Set<number>()
  const base = 120 * Math.pow(1.32, tier)
  return Array.from({ length: SIZE - 1 }, () => {
    let i = Math.floor(r() * NAMES.length)
    while (used.has(i)) i = (i + 1) % NAMES.length
    used.add(i)
    const inactive = r() < 0.12
    // cada rival tiene su estilo: madrugador, constante o de última hora
    const style = r()
    const target = inactive ? 0 : Math.round(base * Math.exp((r() - 0.45) * 1.6))
    const shape = style < 0.33 ? Math.sqrt(progress) : style < 0.66 ? progress : progress * progress
    const noise = 0.9 + r() * 0.2
    return { name: NAMES[i], xp: Math.round(target * Math.min(1, shape * noise)), color: `hsl(${Math.floor(r() * 360)} 55% 52%)` }
  })
}

export function standings(week: string, tier: number, progress: number, yourXp: number): Rival[] {
  return [...rivals(week, tier, progress), { name: 'Tú', xp: yourXp, color: '#ffbe4d', you: true }].sort((a, b) => b.xp - a.xp || (a.you ? -1 : 1))
}

/** Liga actual: se repasa semana a semana desde tu primer día con XP. */
export function currentLeague(s: AppState, now = new Date()) {
  const today = dayKey(now)
  const thisWeek = weekOf(today)
  const active = Object.values(s.days).flatMap(d => Object.keys(d)).sort()
  let tier = 0
  let best = 0
  const history: { week: string; tier: number; rank: number; moved: number }[] = []
  if (active.length) {
    for (let w = weekOf(active[0]); w < thisWeek; w = addDays(w, 7)) {
      const xp = userWeekXp(s, w)
      if (xp === 0) continue // semana sin jugar: no participas
      const rank = standings(w, tier, 1, xp).findIndex(x => x.you) + 1
      const moved = rank <= UP && tier < TIERS.length - 1 ? 1 : rank > SIZE - DOWN && tier > 0 ? -1 : 0
      history.push({ week: w, tier, rank, moved })
      tier += moved
      best = Math.max(best, tier)
    }
  }
  const start = parseDay(thisWeek).getTime()
  const end = start + 7 * 864e5
  const progress = Math.min(1, Math.max(0, (now.getTime() - start) / (end - start)))
  const xp = userWeekXp(s, thisWeek, today)
  const table = standings(thisWeek, tier, progress, xp)
  return { tier, best, week: thisWeek, endsIn: end - now.getTime(), xp, table, rank: table.findIndex(x => x.you) + 1, last: history[history.length - 1] }
}
