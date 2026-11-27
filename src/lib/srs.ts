import { startOfDayIn } from './dates'
import type { Stage, TermProgress } from './store-types'

export type Grade = 'again' | 'hard' | 'good' | 'easy'

export function newProgress(now = Date.now()): TermProgress {
  return { u: now, ok: 0, ko: 0, reps: 0, ivl: 0, ease: 2.4, due: 0, last: [] }
}

/** Días hasta el próximo repaso según la respuesta (variante sencilla de SM-2). */
export function nextInterval(p: TermProgress, g: Grade): number {
  if (g === 'again') return 0
  if (p.ivl < 1) return g === 'hard' ? 1 : g === 'good' ? (p.reps > 0 ? 2 : 1) : 4
  const factor = g === 'hard' ? 1.2 : g === 'good' ? p.ease : p.ease * 1.35
  return Math.min(180, Math.max(p.ivl + 1, Math.round(p.ivl * factor)))
}

export function review(p: TermProgress, g: Grade, now = Date.now()): TermProgress {
  const ivl = nextInterval(p, g)
  const ease = Math.min(3, Math.max(1.3, p.ease + (g === 'again' ? -0.2 : g === 'hard' ? -0.1 : g === 'easy' ? 0.1 : 0)))
  return {
    ...p, u: now, seen: true, ivl, ease,
    reps: g === 'again' ? 0 : p.reps + 1,
    due: g === 'again' ? now : startOfDayIn(ivl, now),
    ok: p.ok + (g === 'again' ? 0 : 1),
    ko: p.ko + (g === 'again' ? 1 : 0),
    last: [...p.last, g === 'again' ? 0 : 1].slice(-8),
  }
}

/**
 * Una respuesta de test también cuenta para el repaso:
 * fallar lo adelanta a hoy; acertar solo alarga el plazo si ya tocaba (o si era nuevo).
 */
export function testAnswer(p: TermProgress, correct: boolean, now = Date.now()): TermProgress {
  const isNew = p.reps === 0 && p.ivl === 0 && !p.seen
  if (!correct) return review(p, 'again', now)
  if (isNew || p.due <= now) return review(p, 'good', now)
  return { ...p, u: now, seen: true, ok: p.ok + 1, last: [...p.last, 1].slice(-8) }
}

export function isDue(p: TermProgress | undefined, now = Date.now()): boolean {
  return !!p?.seen && p.due <= now
}

/** 0 nuevo · 1 aprendiendo · 2 asentado · 3 dominado */
export function stage(p: TermProgress | undefined): Stage {
  if (!p?.seen) return 0
  if (p.ivl >= 14) return 3
  if (p.ivl >= 4) return 2
  return 1
}

/** Cuánto te cuesta un término: pesa más lo reciente. */
export function weakness(p: TermProgress | undefined): number {
  if (!p || !p.last.length) return 0
  let w = 0
  let sum = 0
  p.last.forEach((r, i) => {
    const k = i + 1
    sum += k
    if (!r) w += k
  })
  return w / sum
}
