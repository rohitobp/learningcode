import type { QuizConfig } from './quiz'
import { go } from './router'

let current: QuizConfig | null = null

/** Prepara un test y abre la pantalla de juego. */
export function startQuiz(cfg: QuizConfig) {
  current = cfg
  go('/jugar')
}

export const clearQuiz = () => {
  current = null
}

export const currentQuiz = () => current
