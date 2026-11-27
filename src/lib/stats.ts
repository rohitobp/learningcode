import { allTerms, topics, topicTerms, type Topic, type TopicId } from '../content'
import { addDays, dayKey } from './dates'
import { isDue, stage, weakness } from './srs'
import type { AppState, CounterKey, DayCounters } from './store-types'

/** Contadores de un día sumando todos los dispositivos. */
export function dayTotals(s: AppState, day: string): Record<CounterKey, number> {
  const out = { xp: 0, cards: 0, tests: 0, ok: 0, ko: 0, written: 0, lessons: 0, duels: 0, perfect: 0, nuevas: 0, gems: 0, spent: 0, freeze: 0 }
  for (const dev of Object.values(s.days)) {
    const c = dev[day]
    if (c) for (const k of Object.keys(out) as CounterKey[]) out[k] += c[k] ?? 0
  }
  return out
}

export function totals(s: AppState): Record<CounterKey, number> {
  const out = { xp: 0, cards: 0, tests: 0, ok: 0, ko: 0, written: 0, lessons: 0, duels: 0, perfect: 0, nuevas: 0, gems: 0, spent: 0, freeze: 0 }
  for (const dev of Object.values(s.days))
    for (const c of Object.values(dev) as DayCounters[])
      for (const k of Object.keys(out) as CounterKey[]) out[k] += c[k] ?? 0
  return out
}

export function activeDays(s: AppState): Set<string> {
  const out = new Set<string>()
  for (const dev of Object.values(s.days))
    for (const [d, c] of Object.entries(dev)) if ((c.xp ?? 0) > 0) out.add(d)
  return out
}

export interface Streak {
  current: number
  best: number
  shields: number
  today: boolean
}

/**
 * Racha de días. Cada 7 días seguidos ganas un escudo (máx. 2) que
 * protege automáticamente un día perdido.
 */
export function streak(s: AppState, today = dayKey()): Streak {
  const days = activeDays(s)
  // protectores comprados en la tienda, por día
  const bought: Record<string, number> = {}
  for (const dev of Object.values(s.days)) for (const [d, c] of Object.entries(dev)) if (c.freeze) bought[d] = (bought[d] ?? 0) + c.freeze
  const first = [...days].sort()[0]
  if (!first) return { current: 0, best: 0, shields: 0, today: false }
  let current = 0
  let best = 0
  let shields = 0
  for (let d = first; d < today; d = addDays(d, 1)) {
    shields = Math.min(2, shields + (bought[d] ?? 0))
    if (days.has(d)) {
      current++
      if (current % 7 === 0) shields = Math.min(2, shields + 1)
    } else if (shields > 0 && current > 0) shields--
    else current = 0
    best = Math.max(best, current)
  }
  shields = Math.min(2, shields + (bought[today] ?? 0))
  const did = days.has(today)
  if (did) {
    current++
    if (current % 7 === 0) shields = Math.min(2, shields + 1)
  }
  return { current, best: Math.max(best, current), shields, today: did }
}

/* ---------- niveles ---------- */

/** XP total necesaria para alcanzar un nivel. */
export const xpForLevel = (n: number) => Math.round(60 * Math.pow(n - 1, 1.6))

const RANKS = ['Tabla', 'Balsa', 'Canoa', 'Bote', 'Velero', 'Catamarán', 'Goleta', 'Bergantín', 'Fragata', 'Galeón']

export function level(xp: number) {
  let n = 1
  while (xpForLevel(n + 1) <= xp) n++
  const from = xpForLevel(n)
  const to = xpForLevel(n + 1)
  return { n, from, to, pct: (xp - from) / (to - from), rank: RANKS[Math.min(RANKS.length - 1, Math.floor((n - 1) / 2))] }
}

/* ---------- dominio ---------- */

export interface Mastery {
  /** 0–1 */
  pct: number
  seen: number
  solid: number
  mastered: number
  total: number
}

function masteryOf(s: AppState, ids: string[]): Mastery {
  let sum = 0, seen = 0, solid = 0, mastered = 0
  for (const id of ids) {
    const st = stage(s.terms[id])
    sum += st / 3
    if (st > 0) seen++
    if (st >= 2) solid++
    if (st === 3) mastered++
  }
  return { pct: ids.length ? sum / ids.length : 0, seen, solid, mastered, total: ids.length }
}

export const topicMastery = (s: AppState, id: TopicId) => masteryOf(s, topicTerms(id).map(t => t.id))
export const globalMastery = (s: AppState) => masteryOf(s, allTerms.map(t => t.id))

/** Fase de crecimiento de la isla: 0 (roca) a 4 (completa). */
export function islandStage(m: Mastery): 0 | 1 | 2 | 3 | 4 {
  const progress = (m.seen / m.total) * 0.6 + m.pct * 0.4
  if (progress >= 0.85) return 4
  if (progress >= 0.5) return 3
  if (progress >= 0.25) return 2
  if (progress > 0.04) return 1
  return 0
}

export const PASS = 0.7

/** Lección superada: completada en la ruta, o aprobada en el sistema anterior de estrellas. */
export const lessonDone = (s: AppState, id: string) => (s.lessons[id]?.n ?? 0) > 0 || (s.lessons[id]?.best ?? 0) >= PASS

export const lessonStars = (best: number | undefined) =>
  best === undefined || best < PASS ? 0 : best >= 1 ? 3 : best >= 0.85 ? 2 : 1

export function nextLesson(s: AppState, topic?: Topic) {
  for (const t of topic ? [topic] : topics)
    for (const l of t.lessons) if (!lessonDone(s, l.id)) return { topic: t, lesson: l }
  return undefined
}

/* ---------- colas ---------- */

export const dueIds = (s: AppState, now = Date.now()) =>
  allTerms.filter(t => isDue(s.terms[t.id], now)).sort((a, b) => s.terms[a.id].due - s.terms[b.id].due).map(t => t.id)

export const newIds = (s: AppState) => allTerms.filter(t => !s.terms[t.id]?.seen).map(t => t.id)

export const weakIds = (s: AppState) =>
  allTerms
    .map(t => ({ id: t.id, w: weakness(s.terms[t.id]) }))
    .filter(x => x.w >= 0.25)
    .sort((a, b) => b.w - a.w)
    .map(x => x.id)

export const favIds = (s: AppState) => allTerms.filter(t => s.terms[t.id]?.fav).map(t => t.id)
