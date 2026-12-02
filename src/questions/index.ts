import type { Question, Topic } from './types'
import { frontend } from './frontend'
import { backend } from './backend'
import { databases } from './databases'
import { devops } from './devops'
import { architecture } from './architecture'
import { aiMl } from './ai-ml'
import { llm } from './llm'
import { methodology } from './methodology'
import { security } from './security'
import { fundamentals } from './fundamentals'
import { workplace } from './workplace'

export type { Question, Topic } from './types'

export const topics: Topic[] = [
  frontend, backend, databases, devops, architecture, aiMl, llm, methodology, security, fundamentals, workplace,
]

/** Stable id from the question text, so progress survives reordering. */
function hash(s: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(36)
}

export const questions: Question[] = topics.flatMap(t =>
  t.qs.map(([q, ok, w1, w2, x, ex]) => ({ id: `${t.id}:${hash(q)}`, topic: t.id, q, options: [ok, w1, w2], x, ex })),
)

const byId = new Map(questions.map(q => [q.id, q]))
export const getQuestion = (id: string) => byId.get(id)
export const getTopic = (id: string) => topics.find(t => t.id === id)
export const topicQuestions = (id: string) => questions.filter(q => q.topic === id)
