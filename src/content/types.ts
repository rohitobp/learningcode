export type Level = 1 | 2 | 3

export interface Term {
  id: string
  /** Nombre que se muestra y se pregunta */
  t: string
  /** Nombre en inglés (se puede escuchar) */
  en?: string
  /** Otras respuestas válidas al escribir */
  alias?: string[]
  lvl: Level
  /** Definición muy corta, para emparejar y listas */
  c: string
  /** Definición clara; nunca contiene el propio término */
  def: string
  /** Explicación "para tontos": comparación cotidiana */
  tonto: string
  /** Ejemplo real */
  ej: string
  code?: string
  /** Confusión típica */
  ojo?: string
  /** Situación cuya respuesta es este término */
  caso: string
  /** Frase verdadera */
  v: string
  /** Frase falsa y por qué lo es */
  f: string
  fx: string
  rel?: string[]
  /** Términos que nunca deben ser respuesta incorrecta de este (se solapan) */
  excl?: string[]
}

export interface Lesson {
  id: string
  title: string
  intro: string
  terms: Term[]
}

export type TopicId = 'prog' | 'web' | 'crea' | 'uso' | 'ciber' | 'sis' | 'mates'

export interface Topic {
  id: TopicId
  name: string
  island: string
  blurb: string
  lessons: Lesson[]
}

export interface Duel {
  id: string
  topic: TopicId
  a: string
  b: string
  /** Diferencia en una frase */
  dif: string
  /** Truco para recordarlo */
  truco: string
  /** Frases que encajan con A o con B */
  frases: [string, 'a' | 'b'][]
}
