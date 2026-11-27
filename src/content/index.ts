import type { Duel, Lesson, Term, Topic, TopicId } from './types'
import { prog } from './prog'
import { web } from './web'
import { crea } from './crea'
import { uso } from './uso'
import { ciber } from './ciber'
import { sis } from './sis'
import { mates } from './mates'
import { duels } from './duels'
import { creaMas, usoMas } from './mas-ia'
import { progMas, webMas } from './mas-prog-web'
import { ciberMas, matesMas, sisMas } from './mas-resto'

export type { Duel, Lesson, Term, Topic, TopicId } from './types'

/** Orden recomendado de la ruta: de la base a lo avanzado. */
const plus = (t: Topic, more: Topic['lessons']): Topic => ({ ...t, lessons: [...t.lessons, ...more] })
export const topics: Topic[] = [
  plus(prog, progMas), plus(web, webMas), plus(crea, creaMas), plus(uso, usoMas),
  plus(mates, matesMas), plus(sis, sisMas), plus(ciber, ciberMas),
]
export { duels }

export interface TermRef {
  term: Term
  topic: Topic
  lesson: Lesson
}

const byId = new Map<string, TermRef>()
for (const topic of topics)
  for (const lesson of topic.lessons)
    for (const term of lesson.terms) byId.set(term.id, { term, topic, lesson })

export const allRefs: TermRef[] = [...byId.values()]
export const allTerms: Term[] = allRefs.map(r => r.term)
export const getRef = (id: string) => byId.get(id)
export const getTerm = (id: string) => byId.get(id)?.term
export const getTopic = (id: string) => topics.find(t => t.id === id)
export const getLesson = (id: string) => {
  for (const topic of topics) {
    const lesson = topic.lessons.find(l => l.id === id)
    if (lesson) return { topic, lesson }
  }
  return undefined
}
export const topicTerms = (id: TopicId) => allRefs.filter(r => r.topic.id === id).map(r => r.term)
export const duelTerms = (d: Duel) => ({ a: getTerm(d.a)!, b: getTerm(d.b)! })
