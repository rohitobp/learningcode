import { dayTotals } from './stats'
import { dayKey } from './dates'
import type { AppState, CounterKey } from './store-types'

export interface Mission {
  id: string
  text: string
  goal: number
  xp: number
  at: (c: Record<CounterKey, number>, s: AppState, day: string) => number
}

const bestToday = (s: AppState, day: string) =>
  Math.max(0, ...s.history.filter(h => h.total >= 5 && h.mode !== 'leccion' && dayKey(h.at) === day).map(h => Math.round((h.ok / h.total) * 100)))

// Una de cada grupo: así siempre hay repaso, test y algo distinto.
const groups: Mission[][] = [
  [
    { id: 'cards10', text: 'Repasa 10 tarjetas', goal: 10, xp: 15, at: c => c.cards },
    { id: 'cards20', text: 'Repasa 20 tarjetas', goal: 20, xp: 25, at: c => c.cards },
    { id: 'nuevas5', text: 'Descubre 5 términos nuevos', goal: 5, xp: 15, at: c => c.nuevas },
  ],
  [
    { id: 'test1', text: 'Termina un test', goal: 1, xp: 15, at: c => c.tests },
    { id: 'ok20', text: 'Acierta 20 preguntas', goal: 20, xp: 20, at: c => c.ok },
    { id: 'nota80', text: 'Saca un 80 % en un test', goal: 80, xp: 25, at: (_c, s, d) => bestToday(s, d) },
  ],
  [
    { id: 'lec1', text: 'Completa una lección', goal: 1, xp: 20, at: c => c.lessons },
    { id: 'write5', text: 'Acierta 5 términos escribiendo', goal: 5, xp: 20, at: c => c.written },
    { id: 'duel1', text: 'Juega un duelo de conceptos', goal: 1, xp: 15, at: c => c.duels },
  ],
]

const hash = (s: string) => {
  let h = 2166136261
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  // mezcla final: sin ella, dos fechas seguidas dan restos muy parecidos
  h ^= h >>> 15
  h = Math.imul(h, 2246822519)
  return (h ^ (h >>> 13)) >>> 0
}

export const missionsFor = (day: string): Mission[] => groups.map((g, i) => g[hash(`${day}#${i}`) % g.length])

export function completedMissions(s: AppState, day: string): Mission[] {
  const done = s.missions[day] ?? []
  const c = dayTotals(s, day)
  return missionsFor(day).filter(m => !done.includes(m.id) && m.at(c, s, day) >= m.goal)
}

/** Término del día: el mismo en todos tus dispositivos. */
export const pickOfDay = <T,>(list: T[], day: string): T => list[hash(`t${day}`) % list.length]
