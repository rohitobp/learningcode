/** [question, correct answer, wrong answer, wrong answer, short explanation, concrete example] */
export type Q = [q: string, ok: string, w1: string, w2: string, x: string, ex: string]

export interface Topic {
  id: string
  name: string
  blurb: string
  qs: Q[]
}

export interface Question {
  id: string
  topic: string
  q: string
  /** options[0] is always the correct one; the UI shuffles them */
  options: [string, string, string]
  x: string
  ex: string
}
