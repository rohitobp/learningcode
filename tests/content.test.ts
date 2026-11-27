import { describe, expect, it } from 'vitest'
import { allRefs, allTerms, duels, getTerm, topics } from '../src/content'
import { norm } from '../src/lib/text'

describe('contenido', () => {
  it('no hay ids repetidos', () => {
    const ids = topics.flatMap(t => t.lessons.flatMap(l => l.terms.map(x => x.id)))
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([])
    const lessons = topics.flatMap(t => t.lessons.map(l => l.id))
    expect(new Set(lessons).size).toBe(lessons.length)
    expect(new Set(duels.map(d => d.id)).size).toBe(duels.length)
  })

  it('todas las referencias existen', () => {
    const bad: string[] = []
    for (const t of allTerms)
      for (const r of [...(t.rel ?? []), ...(t.excl ?? [])]) if (!getTerm(r)) bad.push(`${t.id} → ${r}`)
    for (const d of duels) for (const r of [d.a, d.b]) if (!getTerm(r)) bad.push(`duelo ${d.id} → ${r}`)
    expect(bad).toEqual([])
  })

  it('las definiciones y resúmenes no contienen el propio término', () => {
    const bad: string[] = []
    for (const t of allTerms) {
      const name = norm(t.t)
      for (const field of ['def', 'c', 'caso'] as const)
        if (` ${norm(t[field])} `.includes(` ${name} `)) bad.push(`${t.id}.${field}`)
    }
    expect(bad).toEqual([])
  })

  it('cada tema tiene bastantes términos para generar respuestas falsas', () => {
    for (const { term, topic } of allRefs) {
      const others = topic.lessons.flatMap(l => l.terms).filter(
        o => o.id !== term.id && !term.excl?.includes(o.id) && !o.excl?.includes(term.id),
      )
      expect(others.length, term.id).toBeGreaterThanOrEqual(6)
    }
  })

  it('los resúmenes cortos son cortos y únicos', () => {
    for (const t of allTerms) expect(t.c.length, t.id).toBeLessThanOrEqual(60)
    expect(new Set(allTerms.map(t => t.c)).size).toBe(allTerms.length)
  })

  it('los duelos tienen frases de los dos lados', () => {
    for (const d of duels) {
      expect(d.frases.filter(f => f[1] === 'a').length, d.id).toBeGreaterThan(0)
      expect(d.frases.filter(f => f[1] === 'b').length, d.id).toBeGreaterThan(0)
    }
  })
})
