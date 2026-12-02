import type { Question } from '../questions'

export type Kind = 'exam' | 'practice'

export const EXAM_SIZE = 30
export const EXAM_MINUTES = 30
export const EXAM_MAX_MISTAKES = 3

export interface Session {
  kind: Kind
  label: string
  /** question ids */
  ids: string[]
  /** for each question, the display order of options (indexes into question.options) */
  orders: number[][]
  /** chosen original option index (0 = correct) or null */
  answers: (number | null)[]
  current: number
  startedAt: number
  /** ms; only exams */
  limit?: number
  finishedAt?: number
}

export function shuffle<T>(arr: T[], rnd = Math.random): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function newSession(kind: Kind, label: string, qs: Question[], rnd = Math.random): Session {
  const ids = shuffle(qs, rnd).map(q => q.id)
  return {
    kind,
    label,
    ids,
    orders: ids.map(() => shuffle([0, 1, 2], rnd)),
    answers: ids.map(() => null),
    current: 0,
    startedAt: Date.now(),
    limit: kind === 'exam' ? EXAM_MINUTES * 60_000 : undefined,
  }
}

/** Picks exam questions spread evenly across topics. */
export function pickExam(all: Question[], n = EXAM_SIZE, rnd = Math.random): Question[] {
  const byTopic = new Map<string, Question[]>()
  for (const q of all) byTopic.set(q.topic, [...(byTopic.get(q.topic) ?? []), q])
  const pools = shuffle([...byTopic.values()].map(p => shuffle(p, rnd)), rnd)
  const out: Question[] = []
  while (out.length < n && pools.some(p => p.length))
    for (const p of pools) if (p.length && out.length < n) out.push(p.pop()!)
  return out
}

export interface Score {
  total: number
  ok: number
  wrong: number
  unanswered: number
  passed?: boolean
}

export function score(s: Session): Score {
  const total = s.ids.length
  const ok = s.answers.filter(a => a === 0).length
  const unanswered = s.answers.filter(a => a === null).length
  const wrong = total - ok - unanswered
  return { total, ok, wrong, unanswered, passed: s.kind === 'exam' ? total - ok <= EXAM_MAX_MISTAKES : undefined }
}

export const fmtTime = (ms: number) => {
  const t = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}
