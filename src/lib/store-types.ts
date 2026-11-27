export type Stage = 0 | 1 | 2 | 3

/** Progreso de un término. `u` = última modificación, para fusionar dispositivos. */
export interface TermProgress {
  u: number
  /** Veces acertado / fallado en tests y repasos */
  ok: number
  ko: number
  /** Repetición espaciada */
  reps: number
  ivl: number
  ease: number
  due: number
  /** Últimos resultados: 1 acierto, 0 fallo (máx. 8) */
  last: number[]
  /** Presentado en una lección o repaso */
  seen?: boolean
  fav?: boolean
  note?: string
}

export type QType = 'mc' | 'vf' | 'match' | 'write'
export type TimeMode = 'none' | 'perQ' | 'total'
export type GameMode = 'test' | 'examen' | 'contrarreloj' | 'vidas' | 'fallos' | 'leccion' | 'duelo'

export interface HistoryEntry {
  id: string
  at: number
  mode: GameMode
  label: string
  total: number
  ok: number
  points: number
  /** duración en ms */
  ms: number
  bestCombo: number
  xp: number
  /** aciertos y total por tema */
  byTopic: Record<string, [number, number]>
  /** aciertos y total por tipo de pregunta */
  byType: Partial<Record<QType, [number, number]>>
  /** ids de términos fallados */
  wrong: string[]
}

export type CounterKey = 'xp' | 'cards' | 'tests' | 'ok' | 'ko' | 'written' | 'lessons' | 'duels' | 'perfect' | 'nuevas' | 'gems' | 'spent' | 'freeze'
export type DayCounters = Partial<Record<CounterKey, number>>

export interface Settings {
  u: number
  theme: 'auto' | 'dia' | 'noche'
  sound: boolean
  motion: 'auto' | 'reducido'
  newPerDay: number
  dailyXp: number
  /** vidas activadas (si no, ilimitadas) */
  hearts: boolean
  /** ejercicios de escuchar */
  listen: boolean
}

export interface AppState {
  v: 1
  resetAt: number
  terms: Record<string, TermProgress>
  /** lecciones, cofres y saltos: n = veces completada */
  lessons: Record<string, { best: number; at: number; n?: number }>
  /** vidas: n en el instante at; se recuperan con el tiempo */
  hearts: { n: number; at: number; u: number }
  /** dispositivo → día → contadores. Se suman sin pisarse entre dispositivos. */
  days: Record<string, Record<string, DayCounters>>
  history: HistoryEntry[]
  ach: Record<string, number>
  missions: Record<string, string[]>
  records: Record<string, number>
  settings: Settings
}

export const defaultSettings: Settings = {
  u: 0, theme: 'auto', sound: true, motion: 'auto', newPerDay: 8, dailyXp: 60, hearts: true, listen: true,
}

export function emptyState(): AppState {
  return {
    v: 1, resetAt: 0, terms: {}, lessons: {}, days: {}, history: [], ach: {}, missions: {},
    records: {}, hearts: { n: 5, at: 0, u: 0 }, settings: { ...defaultSettings },
  }
}
