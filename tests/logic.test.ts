import { describe, expect, it } from 'vitest'
import { allTerms, getTerm } from '../src/content'
import { merge, sanitize } from '../src/lib/merge'
import { distractors, makeMc, makeWrite, QuizSource, score, seeded, type QuizConfig } from '../src/lib/quiz'
import { isDue, newProgress, review, stage, testAnswer, weakness } from '../src/lib/srs'
import { level, streak, xpForLevel } from '../src/lib/stats'
import { emptyState, type AppState } from '../src/lib/store-types'
import { acceptedAnswers, maskTerm, matchAnswer } from '../src/lib/text'

const DAY = 864e5
const NOW = new Date(2026, 10, 24, 12).getTime()

const cfg = (over: Partial<QuizConfig>): QuizConfig => ({
  mode: 'test', label: '', topics: ['prog'], levels: [1, 2, 3], source: 'todos', types: ['mc'], count: 20,
  time: 'none', seconds: 0, feedback: true, back: '/', ...over,
})

describe('respuestas escritas', () => {
  it('acepta acentos, mayúsculas, artículos, inglés y erratas leves', () => {
    const ok = acceptedAnswers(getTerm('funcion')!)
    expect(matchAnswer('funcion', ok)).toBe('exact')
    expect(matchAnswer('La Función', ok)).toBe('exact')
    expect(matchAnswer('function', ok)).toBe('exact')
    expect(matchAnswer('funcon', ok)).toBe('typo')
    expect(matchAnswer('variable', ok)).toBe('no')
    expect(matchAnswer('', ok)).toBe('no')
  })
  it('no da por buena una respuesta que es otro término', () => {
    const bad: string[] = []
    for (const t of allTerms)
      for (const o of allTerms)
        if (t.id !== o.id && matchAnswer(o.t, acceptedAnswers(t), makeWrite(t).rivals) !== 'no' && !t.excl?.includes(o.id) && !o.excl?.includes(t.id)) bad.push(`${o.t} vale como ${t.t}`)
    expect(bad).toEqual([])
  })
  it('oculta el término en los textos', () => {
    expect(maskTerm('La recursividad es rara', getTerm('recursividad')!)).not.toMatch(/recursividad/i)
  })
})

describe('preguntas', () => {
  it('cada término genera 4 opciones distintas con la correcta dentro', () => {
    const rng = seeded(7)
    for (const t of allTerms)
      for (const v of ['caso', 'def', 'tonto', 'quees'] as const) {
        const q = makeMc(t, rng, v)
        expect(new Set(q.options.map(o => o.id)).size, t.id).toBe(4)
        expect(new Set(q.options.map(o => o.text)).size, t.id).toBe(4)
        expect(q.options.some(o => o.id === q.answerId)).toBe(true)
      }
  })
  it('las respuestas falsas nunca se solapan', () => {
    for (const t of allTerms)
      for (const d of distractors(t, 3, seeded(3))) {
        expect(t.excl ?? []).not.toContain(d.id)
        expect(d.excl ?? []).not.toContain(t.id)
      }
  })
  it('los enunciados no contienen la respuesta', () => {
    const bad: string[] = []
    for (const t of allTerms) {
      const texts = [makeWrite(t).prompt, ...(['caso', 'def', 'tonto'] as const).map(v => makeMc(t, seeded(1), v).prompt)]
      for (const x of texts) if (x.toLowerCase().includes(t.t.toLowerCase()) && t.t.length > 4) bad.push(`${t.id}: ${x}`)
    }
    expect(bad).toEqual([])
  })
  it('no repite términos hasta agotar la lista', () => {
    const src = new QuizSource(cfg({ types: ['mc', 'vf', 'write'] }), emptyState(), seeded(1))
    const ids = Array.from({ length: src.size }, () => (src.next() as { termId: string }).termId)
    expect(new Set(ids).size).toBe(src.size)
  })
  it('emparejar usa 4 términos distintos', () => {
    const src = new QuizSource(cfg({ topics: ['crea'], types: ['match'] }), emptyState(), seeded(5))
    for (let i = 0; i < 20; i++) {
      const q = src.next()
      if (q.kind === 'match') expect(new Set(q.termIds).size).toBe(4)
    }
  })
  it('la velocidad, el combo y la dificultad suman; la pista resta', () => {
    const base = { kind: 'mc' as const, lvl: 1, correct: true, partial: 1, hint: false, combo: 0, timeLeft: null }
    const p = score(base)
    expect(score({ ...base, timeLeft: 1 })).toBeGreaterThan(p)
    expect(score({ ...base, combo: 5 })).toBeGreaterThan(p)
    expect(score({ ...base, lvl: 3 })).toBeGreaterThan(p)
    expect(score({ ...base, hint: true })).toBeLessThan(p)
    expect(score({ ...base, correct: false })).toBe(0)
  })
})

describe('repaso espaciado', () => {
  it('los plazos crecen al acertar y se reinician al fallar', () => {
    let p = newProgress(NOW)
    const ivls: number[] = []
    let now = NOW
    for (let i = 0; i < 5; i++) {
      p = review(p, 'good', now)
      ivls.push(p.ivl)
      now = p.due + 36e5
    }
    expect(ivls).toEqual([...ivls].sort((a, b) => a - b))
    expect(stage(p)).toBe(3)
    p = review(p, 'again', now)
    expect(p.ivl).toBe(0)
    expect(isDue(p, now)).toBe(true)
  })
  it('acertar un test antes de tiempo no alarga el plazo', () => {
    const p = review(review(newProgress(NOW), 'easy', NOW), 'easy', NOW)
    const q = testAnswer(p, true, NOW + 1000)
    expect(q.due).toBe(p.due)
    expect(q.ok).toBe(p.ok + 1)
  })
  it('fallar en un test lo trae a hoy', () => {
    const p = review(newProgress(NOW), 'easy', NOW)
    expect(isDue(testAnswer(p, false, NOW + 1000), NOW + 2000)).toBe(true)
  })
  it('la debilidad da más peso a lo reciente', () => {
    const p = newProgress(NOW)
    expect(weakness({ ...p, last: [1, 1, 0] })).toBeGreaterThan(weakness({ ...p, last: [0, 1, 1] }))
  })
})

describe('racha y niveles', () => {
  const withDays = (days: string[]): AppState => ({ ...emptyState(), days: { pc: Object.fromEntries(days.map(d => [d, { xp: 10 }])) } })
  it('cuenta días seguidos y se rompe sin escudo', () => {
    expect(streak(withDays(['2026-11-22', '2026-11-23', '2026-11-24']), '2026-11-24').current).toBe(3)
    expect(streak(withDays(['2026-11-20', '2026-11-21']), '2026-11-24').current).toBe(0)
    expect(streak(withDays(['2026-11-22', '2026-11-23']), '2026-11-24')).toMatchObject({ current: 2, today: false })
  })
  it('un escudo salva un día perdido', () => {
    const days = ['01', '02', '03', '04', '05', '06', '07', '09'].map(d => `2026-11-${d}`)
    expect(streak(withDays(days), '2026-11-09')).toMatchObject({ current: 8, shields: 0 })
  })
  it('el nivel sube en el umbral exacto', () => {
    expect(level(0).n).toBe(1)
    expect(level(xpForLevel(3) - 1).n).toBe(2)
    expect(level(xpForLevel(3)).n).toBe(3)
  })
})

describe('fusión entre dispositivos', () => {
  const pc: AppState = {
    ...emptyState(), terms: { a: { ...newProgress(NOW), ok: 1 } }, days: { pc: { '2026-11-24': { xp: 10 } } },
    lessons: { l1: { best: 0.7, at: NOW } }, records: { vidas: 5 },
  }
  const movil: AppState = {
    ...emptyState(), terms: { a: { ...newProgress(NOW + 5), ok: 9 }, b: newProgress(NOW) }, days: { movil: { '2026-11-24': { xp: 7 } } },
    lessons: { l1: { best: 1, at: NOW - 1 } }, records: { vidas: 3 },
  }
  it('no pierde nada, da igual el orden y repetir no cambia', () => {
    const m = merge(pc, movil)
    expect(m.terms.a.ok).toBe(9)
    expect(m.terms.b).toBeTruthy()
    expect(m.lessons.l1.best).toBe(1)
    expect(m.records.vidas).toBe(5)
    expect(Object.keys(m.days).sort()).toEqual(['movil', 'pc'])
    expect(merge(movil, pc)).toEqual(m)
    expect(merge(m, movil)).toEqual(m)
  })
  it('un borrado en un dispositivo no resucita con lo viejo del otro', () => {
    const m = merge({ ...emptyState(), resetAt: NOW + DAY }, movil)
    expect(m.terms).toEqual({})
    expect(m.days.movil).toEqual({})
    expect(m.records).toEqual({})
  })
  it('rechaza datos con mala forma', () => {
    expect(sanitize(null)).toBeNull()
    expect(sanitize({ v: 2 })).toBeNull()
    expect(sanitize({ v: 1, terms: { x: 'mal' }, history: 'mal' })).toMatchObject({ terms: {}, history: [] })
  })
})
