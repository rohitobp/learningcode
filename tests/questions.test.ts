import { describe, expect, it } from 'vitest'
import { questions, topics } from '../src/questions'
import { EXAM_SIZE, newSession, pickExam, score } from '../src/lib/quiz'
import { emptyState, merge, sanitize, type State } from '../src/lib/state'

describe('question bank', () => {
  it('has unique ids', () => {
    expect(new Set(questions.map(q => q.id)).size).toBe(questions.length)
  })
  it('every question has 3 different options, an explanation and an example', () => {
    for (const q of questions) {
      const opts = q.options.map(o => o.trim().toLowerCase())
      expect(new Set(opts).size, q.q).toBe(3)
      expect(opts.every(Boolean), q.q).toBe(true)
      expect(q.x.length, q.q).toBeGreaterThan(10)
      expect(q.ex?.length ?? 0, q.q).toBeGreaterThan(10)
    }
  })
  it('every topic has enough questions', () => {
    for (const t of topics) expect(t.qs.length, t.name).toBeGreaterThanOrEqual(20)
  })
  it('the correct answer is not almost always the longest one', () => {
    const maxWrong = (q: (typeof questions)[number]) => Math.max(q.options[1].length, q.options[2].length)
    const longest = questions.filter(q => q.options[0].length > maxWrong(q)).length
    const muchLonger = questions.filter(q => q.options[0].length > 1.3 * maxWrong(q)).map(q => q.q)
    expect(longest / questions.length).toBeLessThan(0.6)
    expect(muchLonger.length, muchLonger.join(' | ')).toBeLessThan(15)
  })
})

describe('exam', () => {
  it('picks 30 distinct questions spread over all topics', () => {
    const qs = pickExam(questions)
    expect(qs).toHaveLength(EXAM_SIZE)
    expect(new Set(qs.map(q => q.id)).size).toBe(EXAM_SIZE)
    expect(new Set(qs.map(q => q.topic)).size).toBe(topics.length)
  })
  it('passes with 3 mistakes and fails with 4 (unanswered counts)', () => {
    const s = newSession('exam', 'x', questions.slice(0, 30))
    s.answers = s.answers.map((_, i) => (i < 27 ? 0 : 1))
    expect(score(s).passed).toBe(true)
    s.answers[26] = null
    expect(score(s)).toMatchObject({ passed: false, unanswered: 1, wrong: 3 })
  })
})

describe('sync merge', () => {
  const st = (patch: Partial<State>): State => ({ ...emptyState(), ...patch })
  it('keeps the newest answer per question and joins histories', () => {
    const a = st({ stats: { q1: { ok: 1, ko: 0, last: 1, u: 10 } }, history: [{ id: 'h1', at: 5, kind: 'exam', label: '', total: 30, ok: 28, ms: 1 }] })
    const b = st({ stats: { q1: { ok: 1, ko: 1, last: 0, u: 20 } }, history: [{ id: 'h2', at: 6, kind: 'practice', label: '', total: 5, ok: 5, ms: 1 }] })
    const m = merge(a, b)
    expect(m.stats.q1.last).toBe(0)
    expect(m.history.map(h => h.id)).toEqual(['h2', 'h1'])
  })
  it('a reset on one device wipes older data on the other', () => {
    const old = st({ stats: { q1: { ok: 1, ko: 0, last: 1, u: 10 } } })
    expect(merge(old, st({ resetAt: 50 })).stats).toEqual({})
  })
  it('ignores data from the old app', () => {
    expect(sanitize({ v: 1, terms: {} })).toBeNull()
  })
})
