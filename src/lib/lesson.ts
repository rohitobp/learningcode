// Ejercicios de las lecciones tipo «ruta»: se construye la lista de pasos de cada sesión.
import { allRefs, getRef, getTerm, type Lesson, type Term, type TopicId } from '../content'
import { makeMatch, makeMc, makeVf, makeWrite, shuffle, type MatchQuestion, type McQuestion, type Question, type Rng, type VfQuestion, type WriteQuestion } from './quiz'
import { weakness } from './srs'
import type { AppState } from './store-types'
import { norm } from './text'

export interface TilesQuestion {
  kind: 'tiles'
  termId: string
  label: string
  prompt: string
  tiles: { id: number; text: string }[]
  answer: string
}
export interface ListenQuestion {
  kind: 'listen'
  termId: string
  label: string
  say: string
  options: { id: string; text: string }[]
  answerId: string
}
export type Exercise = McQuestion | VfQuestion | WriteQuestion | MatchQuestion | TilesQuestion | ListenQuestion
export type Step = { kind: 'teach'; termId: string } | { kind: 'ex'; ex: Exercise; retry?: boolean }

const words = (s: string) => s.replace(/[.,;:¿?¡!«»()]/g, '').split(/\s+/).filter(Boolean)

/** Construir el significado corto con fichas de palabras, como en un ejercicio de traducir. */
export function makeTiles(term: Term, rng: Rng): TilesQuestion {
  const right = words(term.c)
  const topic = getRef(term.id)!.topic
  const extra = shuffle(topic.lessons.flatMap(l => l.terms).filter(t => t.id !== term.id).flatMap(t => words(t.c)), rng)
  const used = new Set(right.map(w => norm(w)))
  const fake: string[] = []
  for (const w of extra) {
    if (fake.length >= Math.min(4, Math.max(2, 9 - right.length))) break
    if (!used.has(norm(w)) && w.length > 2) {
      used.add(norm(w))
      fake.push(w)
    }
  }
  return {
    kind: 'tiles', termId: term.id, label: 'Forma el significado', prompt: term.t,
    tiles: shuffle([...right, ...fake], rng).map((text, id) => ({ id, text })),
    answer: norm(right.join(' ')),
  }
}

export const tilesCorrect = (q: TilesQuestion, chosen: string[]) => norm(chosen.join(' ')) === q.answer

export function makeListen(term: Term, rng: Rng): ListenQuestion {
  const base = makeMc(term, rng, 'def')
  return { kind: 'listen', termId: term.id, label: 'Escucha y elige lo que oyes', say: term.en ?? term.t, options: base.options, answerId: term.id }
}

type Kind = 'caso' | 'tonto' | 'def' | 'quees' | 'vf' | 'write' | 'tiles' | 'listen'

function make(term: Term, kind: Kind, rng: Rng): Exercise {
  switch (kind) {
    case 'vf': return makeVf(term, rng)
    case 'write': return makeWrite(term)
    case 'tiles': return makeTiles(term, rng)
    case 'listen': return makeListen(term, rng)
    default: return makeMc(term, rng, kind)
  }
}

function pick<T>(list: [T, number][], rng: Rng): T {
  let r = rng() * list.reduce((a, [, w]) => a + w, 0)
  for (const [v, w] of list) if ((r -= w) <= 0) return v
  return list[0][0]
}

/**
 * Pasos de una lección. La primera vez enseña cada término nuevo; las siguientes
 * veces no enseña y pide más ejercicios de escribir y de fichas.
 */
export function planLesson(lesson: Lesson, s: AppState, rng: Rng, opts: { listen: boolean }): Step[] {
  const round = s.lessons[lesson.id]?.n ?? 0
  const terms = lesson.terms
  const steps: Step[] = []
  for (const t of terms) {
    if (round === 0 && !s.terms[t.id]?.seen) {
      steps.push({ kind: 'teach', termId: t.id })
      steps.push({ kind: 'ex', ex: make(t, rng() < 0.5 ? 'quees' : 'tonto', rng) })
    } else steps.push({ kind: 'ex', ex: make(t, pick<Kind>([['quees', 2], ['tonto', 2], ['tiles', 2], ['vf', 2]], rng), rng) })
  }
  const hard: [Kind, number][] = [['caso', 4], ['tiles', 3], ['vf', 2], ['def', 2], ['write', 1 + round * 2]]
  if (opts.listen) hard.push(['listen', 1.5])
  const second: Step[] = shuffle(terms, rng).map(t => ({ kind: 'ex', ex: make(t, pick(hard, rng), rng) }))
  if (terms.length >= 4) second.splice(Math.floor(second.length / 2), 0, { kind: 'ex', ex: makeMatch(shuffle(terms, rng).slice(0, 4), rng) })
  if (round > 0) for (const t of shuffle(terms, rng).slice(0, 2)) second.push({ kind: 'ex', ex: make(t, pick(hard, rng), rng) })
  return [...steps, ...second]
}

/** Ejercicio de repaso para volver a intentar un término fallado, distinto del anterior. */
export function retryFor(ex: Exercise, rng: Rng): Exercise {
  if (ex.kind === 'match') return makeMatch(ex.termIds.map(id => getTerm(id)!), rng)
  const term = getTerm(ex.termId)!
  const options: Kind[] = (['quees', 'tonto', 'caso', 'tiles', 'def'] as Kind[]).filter(k => k !== (ex.kind === 'mc' ? ex.variant : ex.kind))
  return make(term, options[Math.floor(rng() * options.length)], rng)
}

/** Práctica rápida, examen de isla o prueba para saltar: solo ejercicios. */
export function planMixed(terms: Term[], count: number, rng: Rng, opts: { listen: boolean; hard?: boolean }): Step[] {
  const kinds: [Kind, number][] = opts.hard
    ? [['caso', 4], ['write', 3], ['tiles', 2], ['vf', 2], ['def', 2]]
    : [['caso', 3], ['quees', 2], ['tonto', 2], ['tiles', 2], ['vf', 2], ['write', 1]]
  if (opts.listen) kinds.push(['listen', 1])
  const list = shuffle(terms, rng)
  const steps: Step[] = []
  for (let i = 0; i < count; i++) steps.push({ kind: 'ex', ex: make(list[i % list.length], pick(kinds, rng), rng) })
  if (terms.length >= 4 && count >= 8) steps.splice(Math.floor(count / 2), 1, { kind: 'ex', ex: makeMatch(list.slice(0, 4), rng) })
  return steps
}

/** Términos para practicar: primero los que fallas y los pendientes de repaso. */
export function practiceTerms(s: AppState, n: number, rng: Rng): Term[] {
  const seen = allRefs.filter(r => s.terms[r.term.id]?.seen).map(r => r.term)
  const pool = seen.length >= 4 ? seen : allRefs.slice(0, 20).map(r => r.term)
  return pool
    .map(t => ({ t, k: Math.pow(rng(), 1 / (1 + weakness(s.terms[t.id]) * 4 + ((s.terms[t.id]?.due ?? Infinity) <= Date.now() ? 2 : 0))) }))
    .sort((a, b) => b.k - a.k)
    .slice(0, n)
    .map(x => x.t)
}

export const topicTermList = (id: TopicId) => allRefs.filter(r => r.topic.id === id).map(r => r.term)

export const exerciseTerms = (ex: Exercise) => (ex.kind === 'match' ? ex.termIds : [ex.termId])
export type { Question }
