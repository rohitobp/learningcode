import { topics } from '../content'
import { globalMastery, islandStage, lessonDone, lessonStars, streak, topicMastery, totals } from './stats'
import type { AppState } from './store-types'

export interface Achievement {
  id: string
  name: string
  desc: string
  icon: 'star' | 'flame' | 'bolt' | 'book' | 'cards' | 'gem' | 'shield' | 'heart' | 'clock' | 'map' | 'pen' | 'swords'
  /** progreso actual y meta */
  at: (s: AppState) => [number, number]
}

const starCount = (s: AppState) => topics.flatMap(t => t.lessons).reduce((n, l) => n + lessonStars(s.lessons[l.id]?.best), 0)
const lessonsDone = (s: AppState) => topics.flatMap(t => t.lessons).filter(l => lessonDone(s, l.id)).length
const lessonTotal = topics.flatMap(t => t.lessons).length
const islandsAt = (s: AppState, stage: number) => topics.filter(t => islandStage(topicMastery(s, t.id)) >= stage).length
const bestExam = (s: AppState) => Math.max(0, ...s.history.filter(h => h.mode === 'examen' && h.total >= 20).map(h => Math.round((h.ok / h.total) * 100)))

export const achievements: Achievement[] = [
  { id: 'primera', name: 'Tierra a la vista', desc: 'Completa tu primera lección', icon: 'map', at: s => [lessonsDone(s), 1] },
  { id: 'lec10', name: 'Pies en la arena', desc: 'Completa 10 lecciones', icon: 'map', at: s => [lessonsDone(s), 10] },
  { id: 'lecall', name: 'Archipiélago recorrido', desc: 'Completa todas las lecciones', icon: 'map', at: s => [lessonsDone(s), lessonTotal] },
  { id: 'est30', name: 'Cielo estrellado', desc: 'Consigue 30 estrellas en las lecciones', icon: 'star', at: s => [starCount(s), 30] },
  { id: 'cofres', name: 'Buscatesoros', desc: 'Abre 5 cofres de la ruta', icon: 'gem', at: s => [Object.keys(s.lessons).filter(k => k.startsWith('cofre-')).length, 5] },
  { id: 'liga', name: 'Ascenso', desc: 'Sube de liga por primera vez', icon: 'star', at: s => [s.records.liga ?? 0, 1] },
  { id: 'racha3', name: 'Chispa', desc: 'Racha de 3 días', icon: 'flame', at: s => [streak(s).best, 3] },
  { id: 'racha7', name: 'Hoguera', desc: 'Racha de 7 días', icon: 'flame', at: s => [streak(s).best, 7] },
  { id: 'racha30', name: 'Faro encendido', desc: 'Racha de 30 días', icon: 'flame', at: s => [streak(s).best, 30] },
  { id: 'cards100', name: 'Buena memoria', desc: 'Repasa 100 tarjetas', icon: 'cards', at: s => [totals(s).cards, 100] },
  { id: 'cards1000', name: 'Memoria de elefante', desc: 'Repasa 1.000 tarjetas', icon: 'cards', at: s => [totals(s).cards, 1000] },
  { id: 'test1', name: 'Primer examen', desc: 'Termina un test', icon: 'clock', at: s => [totals(s).tests, 1] },
  { id: 'test25', name: 'Veterano', desc: 'Termina 25 tests', icon: 'clock', at: s => [totals(s).tests, 25] },
  { id: 'perfecto', name: 'Sin un rasguño', desc: 'Termina un test sin fallos (5 preguntas o más)', icon: 'gem', at: s => [totals(s).perfect, 1] },
  { id: 'perfecto10', name: 'Diamante', desc: 'Termina 10 tests sin fallos', icon: 'gem', at: s => [totals(s).perfect, 10] },
  { id: 'examen90', name: 'Matrícula', desc: 'Saca un 90 % en un examen de 20 preguntas', icon: 'star', at: s => [bestExam(s), 90] },
  { id: 'combo10', name: 'Imparable', desc: 'Acierta 10 seguidas', icon: 'bolt', at: s => [s.records.combo ?? 0, 10] },
  { id: 'combo25', name: 'Rayo', desc: 'Acierta 25 seguidas', icon: 'bolt', at: s => [s.records.combo ?? 0, 25] },
  { id: 'vidas20', name: 'Superviviente', desc: 'Llega a 20 aciertos en Tres vidas', icon: 'heart', at: s => [s.records.vidas ?? 0, 20] },
  { id: 'escribe50', name: 'De puño y letra', desc: 'Acierta 50 términos escribiéndolos', icon: 'pen', at: s => [totals(s).written, 50] },
  { id: 'duelos10', name: 'No los confundo', desc: 'Juega 10 duelos', icon: 'swords', at: s => [totals(s).duels, 10] },
  { id: 'notas5', name: 'Cuaderno de bitácora', desc: 'Escribe 5 notas propias', icon: 'pen', at: s => [Object.values(s.terms).filter(t => t.note).length, 5] },
  { id: 'dom25', name: 'Asentado', desc: 'Domina 25 términos', icon: 'shield', at: s => [globalMastery(s).mastered, 25] },
  { id: 'dom100', name: 'Biblioteca viviente', desc: 'Domina 100 términos', icon: 'book', at: s => [globalMastery(s).mastered, 100] },
  { id: 'isla1', name: 'Isla construida', desc: 'Lleva una isla a su fase final', icon: 'map', at: s => [islandsAt(s, 4), 1] },
  { id: 'isla7', name: 'Archipiélago vivo', desc: 'Lleva las siete islas a su fase final', icon: 'map', at: s => [islandsAt(s, 4), 7] },
]

export const checkAchievements = (s: AppState) =>
  achievements.filter(a => {
    if (s.ach[a.id]) return false
    const [n, goal] = a.at(s)
    return n >= goal
  })
