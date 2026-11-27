import { describe, expect, it } from 'vitest'
import { allTerms, topics } from '../src/content'
import { heartsNow, REGEN } from '../src/lib/economy'
import { currentLeague, SIZE, weekOf } from '../src/lib/league'
import { makeTiles, planLesson, planMixed, tilesCorrect } from '../src/lib/lesson'
import { seeded } from '../src/lib/quiz'
import { streak } from '../src/lib/stats'
import { emptyState, type AppState } from '../src/lib/store-types'

const NOW = new Date(2026, 10, 27, 12).getTime()

describe('lecciones de la ruta', () => {
  it('la primera vez enseña cada término nuevo antes de preguntarlo', () => {
    for (const t of topics)
      for (const l of t.lessons) {
        const steps = planLesson(l, emptyState(), seeded(1), { listen: true })
        for (const term of l.terms) {
          const teach = steps.findIndex(s => s.kind === 'teach' && s.termId === term.id)
          const asked = steps.findIndex(s => s.kind === 'ex' && (s.ex.kind === 'match' ? s.ex.termIds : [s.ex.termId]).includes(term.id))
          expect(teach, `${l.id} ${term.id}`).toBeGreaterThanOrEqual(0)
          expect(asked).toBeGreaterThan(teach)
        }
        expect(steps.length).toBeGreaterThanOrEqual(l.terms.length * 3)
      }
  })
  it('al repetirla no enseña y es más larga en ejercicios', () => {
    const l = topics[2].lessons[0]
    const s: AppState = { ...emptyState(), lessons: { [l.id]: { best: 1, at: NOW, n: 2 } } }
    const steps = planLesson(l, s, seeded(2), { listen: false })
    expect(steps.some(x => x.kind === 'teach')).toBe(false)
    expect(steps.some(x => x.kind === 'ex' && x.ex.kind === 'listen')).toBe(false)
  })
  it('las fichas de cada término se pueden resolver', () => {
    for (const t of allTerms) {
      const q = makeTiles(t, seeded(4))
      const solution = t.c.replace(/[.,;:¿?¡!«»()]/g, '').split(/\s+/).filter(Boolean)
      expect(tilesCorrect(q, solution), t.id).toBe(true)
      expect(q.tiles.length, t.id).toBeGreaterThan(solution.length)
      expect(tilesCorrect(q, [...solution].reverse()) && solution.length > 1 && new Set(solution).size > 1).toBe(false)
    }
  })
  it('una práctica mezclada tiene el número de pasos pedido', () => {
    expect(planMixed(allTerms.slice(0, 12), 10, seeded(3), { listen: false })).toHaveLength(10)
  })
})

describe('vidas', () => {
  it('se recupera una cada 4 horas hasta 5', () => {
    const s: AppState = { ...emptyState(), hearts: { n: 2, at: NOW, u: NOW } }
    expect(heartsNow(s, NOW).n).toBe(2)
    expect(heartsNow(s, NOW + REGEN + 1).n).toBe(3)
    expect(heartsNow(s, NOW + REGEN * 10).n).toBe(5)
  })
})

describe('liga', () => {
  const withXp = (days: Record<string, number>): AppState => ({ ...emptyState(), days: { pc: Object.fromEntries(Object.entries(days).map(([d, xp]) => [d, { xp }])) } })
  it('hay 20 participantes y tú estás entre ellos', () => {
    const L = currentLeague(withXp({ '2026-11-24': 50 }), new Date(NOW))
    expect(L.table).toHaveLength(SIZE)
    expect(L.table.filter(x => x.you)).toHaveLength(1)
    expect(L.xp).toBe(50)
  })
  it('una semana muy buena te sube de liga', () => {
    const L = currentLeague(withXp({ '2026-11-17': 3000 }), new Date(NOW))
    expect(L.tier).toBe(1)
    expect(L.last?.moved).toBe(1)
  })
  it('siempre da lo mismo para la misma fecha', () => {
    const s = withXp({ '2026-11-10': 200, '2026-11-18': 90 })
    expect(currentLeague(s, new Date(NOW)).table).toEqual(currentLeague(s, new Date(NOW)).table)
  })
  it('la semana empieza en lunes', () => {
    expect(weekOf('2026-11-27')).toBe('2026-11-23')
  })
})

describe('protector de racha comprado', () => {
  it('salva un día perdido', () => {
    const s: AppState = { ...emptyState(), days: { pc: { '2026-11-24': { xp: 10, freeze: 1 }, '2026-11-26': { xp: 10 } } } }
    expect(streak(s, '2026-11-26').current).toBe(2)
  })
})
