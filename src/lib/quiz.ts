import { allRefs, duels, duelTerms, getRef, getTerm, type Term, type TopicId } from '../content'
import { weakness } from './srs'
import { favIds, weakIds } from './stats'
import type { AppState, GameMode, QType } from './store-types'
import { acceptedAnswers, maskTerm } from './text'

export interface Option {
  id: string
  text: string
}

export interface McQuestion {
  kind: 'mc'
  variant: 'caso' | 'def' | 'tonto' | 'quees' | 'duelo'
  termId: string
  label: string
  prompt: string
  options: Option[]
  answerId: string
}
export interface VfQuestion {
  kind: 'vf'
  termId: string
  label: string
  prompt: string
  truth: boolean
  why: string
}
export interface MatchQuestion {
  kind: 'match'
  termIds: string[]
  label: string
  prompt: string
  left: Option[]
  right: Option[]
}
export interface WriteQuestion {
  kind: 'write'
  termId: string
  label: string
  prompt: string
  accepted: string[]
  rivals: string[]
  hint: string
}
export type Question = McQuestion | VfQuestion | MatchQuestion | WriteQuestion

export type Source = 'todos' | 'vistos' | 'fallos' | 'favoritos' | 'nuevos'

export interface QuizConfig {
  mode: GameMode
  label: string
  topics: TopicId[]
  levels: (1 | 2 | 3)[]
  source: Source
  types: QType[]
  /** número de preguntas; Infinity en modos sin fin */
  count: number
  time: 'none' | 'perQ' | 'total'
  /** segundos por pregunta o en total */
  seconds: number
  feedback: boolean
  lives?: number
  /** segundos que se suman por acierto (contrarreloj) */
  bonus?: number
  /** lista cerrada de términos (lecciones, repetir fallos) */
  termIds?: string[]
  lessonId?: string
  back: string
}

export type Rng = () => number

/** Generador con semilla, para que los tests automáticos sean repetibles. */
export function seeded(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function shuffle<T>(arr: readonly T[], rng: Rng = Math.random): T[] {
  const out = [...arr]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

const overlaps = (a: Term, b: Term) => !!a.excl?.includes(b.id) || !!b.excl?.includes(a.id)

/** Respuestas falsas creíbles: primero las relacionadas, luego la misma lección y el mismo tema. */
export function distractors(term: Term, n: number, rng: Rng): Term[] {
  const ref = getRef(term.id)!
  const ok = (t: Term) => t.id !== term.id && !overlaps(term, t)
  const related = (term.rel ?? []).map(id => getTerm(id)!).filter(ok)
  const lesson = ref.lesson.terms.filter(ok)
  const topic = ref.topic.lessons.flatMap(l => l.terms).filter(ok)
  const picked: Term[] = []
  for (const group of [shuffle(related, rng).slice(0, 2), shuffle(lesson, rng), shuffle(topic, rng)])
    for (const t of group) if (picked.length < n && !picked.some(p => p.id === t.id)) picked.push(t)
  return picked
}

const MC_LABEL = {
  caso: '¿Qué término encaja con esta situación?',
  def: '¿Qué término es?',
  tonto: '¿De qué habla esta comparación?',
  quees: '¿Qué significa?',
} as const

export function makeMc(term: Term, rng: Rng, force?: 'caso' | 'def' | 'tonto' | 'quees'): McQuestion {
  const r = rng()
  const variant = force ?? (r < 0.45 ? 'caso' : r < 0.65 ? 'def' : r < 0.85 ? 'tonto' : 'quees')
  const opts = [term, ...distractors(term, 3, rng)]
  return {
    kind: 'mc', variant, termId: term.id, label: MC_LABEL[variant],
    prompt: variant === 'quees' ? term.t : variant === 'tonto' ? maskTerm(term.tonto, term) : maskTerm(term[variant], term),
    options: shuffle(opts, rng).map(t => ({ id: t.id, text: variant === 'quees' ? t.c : t.t })),
    answerId: term.id,
  }
}

export function makeVf(term: Term, rng: Rng): VfQuestion {
  const truth = rng() < 0.5
  return { kind: 'vf', termId: term.id, label: `¿Verdadero o falso? · ${term.t}`, prompt: truth ? term.v : term.f, truth, why: truth ? term.def : term.fx }
}

export function makeWrite(term: Term): WriteQuestion {
  return {
    kind: 'write', termId: term.id, label: 'Escribe el término', prompt: maskTerm(term.def, term),
    accepted: acceptedAnswers(term),
    rivals: allRefs.filter(r => r.term.id !== term.id && !overlaps(term, r.term)).map(r => r.term.t),
    hint: `${term.t[0]}${term.t.slice(1).replace(/[\p{L}\p{N}]/gu, '·')}`,
  }
}

export function makeMatch(terms: Term[], rng: Rng): MatchQuestion {
  return {
    kind: 'match', termIds: terms.map(t => t.id), label: 'Empareja', prompt: 'Une cada término con su significado',
    left: shuffle(terms, rng).map(t => ({ id: t.id, text: t.t })),
    right: shuffle(terms, rng).map(t => ({ id: t.id, text: t.c })),
  }
}

/** Compañeros para emparejar sin significados que se solapen. */
function matchGroup(term: Term, pool: Term[], rng: Rng): Term[] | null {
  const topic = getRef(term.id)!.topic.id
  const same = shuffle(pool.filter(t => t.id !== term.id && getRef(t.id)!.topic.id === topic), rng)
  const rest = shuffle(pool.filter(t => t.id !== term.id && getRef(t.id)!.topic.id !== topic), rng)
  const group = [term]
  for (const t of [...same, ...rest]) {
    if (group.length === 4) break
    if (!group.some(g => overlaps(g, t))) group.push(t)
  }
  return group.length === 4 ? group : null
}

/** Términos que entran en un test según los filtros elegidos. */
export function poolFor(cfg: Pick<QuizConfig, 'topics' | 'levels' | 'source' | 'termIds'>, s: AppState): Term[] {
  if (cfg.termIds) return cfg.termIds.map(id => getTerm(id)).filter((t): t is Term => !!t)
  const fav = new Set(favIds(s))
  const weak = new Set(weakIds(s))
  return allRefs
    .filter(({ term, topic }) => {
      if (!cfg.topics.includes(topic.id) || !cfg.levels.includes(term.lvl)) return false
      switch (cfg.source) {
        case 'vistos': return !!s.terms[term.id]?.seen
        case 'nuevos': return !s.terms[term.id]?.seen
        case 'fallos': return weak.has(term.id)
        case 'favoritos': return fav.has(term.id)
        default: return true
      }
    })
    .map(r => r.term)
}

/** Orden aleatorio en el que salen antes los términos que peor llevas. */
function weightedOrder(pool: Term[], s: AppState, rng: Rng): Term[] {
  return pool
    .map(t => {
      const p = s.terms[t.id]
      const weight = 1 + weakness(p) * 2.5 + (p?.seen ? 0 : 0.4)
      return { t, k: Math.pow(rng(), 1 / weight) }
    })
    .sort((a, b) => b.k - a.k)
    .map(x => x.t)
}

/** Va sacando preguntas sin repetir término hasta agotar la lista; luego vuelve a empezar. */
export class QuizSource {
  private queue: Term[] = []
  private pool: Term[]
  private lastType: QType | null = null

  constructor(private cfg: QuizConfig, private state: AppState, private rng: Rng = Math.random) {
    this.pool = poolFor(cfg, state)
  }

  get size() {
    return this.pool.length
  }

  private pickType(): QType {
    const types = this.cfg.types.filter(t => t !== 'match' || this.pool.length >= 4)
    const weights: Record<QType, number> = { mc: 5, vf: 3, write: 3, match: 1.5 }
    const list = (types.length ? types : (['mc'] as QType[])).map(t => ({ t, w: weights[t] * (t === this.lastType && types.length > 1 ? 0.6 : 1) }))
    let r = this.rng() * list.reduce((a, b) => a + b.w, 0)
    for (const { t, w } of list) if ((r -= w) <= 0) return t
    return list[0].t
  }

  next(): Question {
    if (this.cfg.mode === 'duelo') return this.nextDuel()
    if (!this.queue.length) this.queue = weightedOrder(this.pool, this.state, this.rng)
    const term = this.queue.shift()!
    const type = this.pickType()
    this.lastType = type
    if (type === 'match') {
      const group = matchGroup(term, this.pool, this.rng)
      if (group) {
        const used = new Set(group.map(g => g.id))
        this.queue = this.queue.filter(t => !used.has(t.id))
        return makeMatch(group, this.rng)
      }
      return makeMc(term, this.rng)
    }
    if (type === 'vf') return makeVf(term, this.rng)
    if (type === 'write') return makeWrite(term)
    return makeMc(term, this.rng)
  }

  private duelQueue: McQuestion[] = []
  private nextDuel(): Question {
    if (!this.duelQueue.length) {
      const list = duels.filter(d => this.cfg.topics.includes(d.topic))
      const all = list.flatMap(d => d.frases.map(f => ({ d, f })))
      this.duelQueue = shuffle(all, this.rng).map(({ d, f }) => {
        const { a, b } = duelTerms(d)
        const answer = f[1] === 'a' ? a : b
        return {
          kind: 'mc', variant: 'duelo', termId: answer.id, label: `¿${a.t} o ${b.t}?`, prompt: f[0],
          options: [{ id: a.id, text: a.t }, { id: b.id, text: b.t }], answerId: answer.id,
        }
      })
    }
    return this.duelQueue.shift()!
  }
}

/** Duelo al que pertenece una pregunta A/B, para explicar la diferencia. */
export const duelOf = (q: McQuestion) =>
  duels.find(d => q.options.length === 2 && q.options.some(o => o.id === d.a) && q.options.some(o => o.id === d.b))

/* ---------- puntuación ---------- */

const BASE: Record<QType, number> = { vf: 10, mc: 12, match: 24, write: 20 }

export interface ScoreInput {
  kind: QType
  lvl: number
  correct: boolean
  /** aciertos parciales (emparejar) de 0 a 1 */
  partial: number
  hint: boolean
  combo: number
  /** fracción de tiempo restante 0–1, o null si no hay tiempo por pregunta */
  timeLeft: number | null
}

export function comboMultiplier(combo: number) {
  return combo >= 10 ? 1.5 : combo >= 5 ? 1.25 : combo >= 3 ? 1.1 : 1
}

export function score(i: ScoreInput): number {
  const base = BASE[i.kind] * (1 + (i.lvl - 1) * 0.25)
  if (!i.correct) return i.kind === 'match' ? Math.round(base * i.partial * 0.5) : 0
  const speed = i.timeLeft === null ? 1 : 1 + 0.5 * Math.max(0, Math.min(1, i.timeLeft))
  return Math.round(base * speed * comboMultiplier(i.combo) * (i.hint ? 0.5 : 1))
}

export const xpFrom = (points: number) => Math.ceil(points / 8)

/** Más tiempo para los tipos que tardan más. */
export function questionSeconds(q: Question, base: number) {
  return q.kind === 'match' ? Math.round(base * 2.5) : q.kind === 'write' ? Math.round(base * 1.5) : base
}

export const questionTerms = (q: Question) => (q.kind === 'match' ? q.termIds : [q.termId])
