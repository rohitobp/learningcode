import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { topics, type Lesson, type Topic, type TopicId } from '../content'
import { REWARDS } from '../lib/economy'
import { islandStage, lessonDone, topicMastery } from '../lib/stats'
import { actions, useApp } from '../lib/store'
import type { AppState } from '../lib/store-types'
import { Emblem, Island, Mascot } from '../lowpoly/LowPoly'
import { startLesson, startTopicTest } from '../ui/Session'
import { Btn, LinkBtn } from '../ui/bits'
import { Icon, type IconName } from '../ui/Icon'

export const UNIT_COLORS: Record<TopicId, [string, string]> = {
  prog: ['#e4574c', '#a8342b'],
  web: ['#1f9a96', '#136a67'],
  crea: ['#e8742c', '#a84b13'],
  uso: ['#4a72d9', '#2d4fa8'],
  mates: ['#c9922b', '#8f6312'],
  sis: ['#3b97c4', '#21688c'],
  ciber: ['#7a5bc4', '#533a91'],
}

type Node =
  | { kind: 'lesson'; lesson: Lesson; index: number }
  | { kind: 'chest'; key: string }
  | { kind: 'exam' }

function nodesOf(topic: Topic): Node[] {
  const out: Node[] = []
  topic.lessons.forEach((lesson, index) => {
    out.push({ kind: 'lesson', lesson, index })
    if (index % 3 === 2 && index < topic.lessons.length - 1) out.push({ kind: 'chest', key: `cofre-${topic.id}-${index}` })
  })
  out.push({ kind: 'exam' })
  return out
}

/** Una isla se abre al terminar la anterior o al superar su prueba para saltar. */
const unitOpen = (s: AppState, ti: number) =>
  ti === 0 || !!s.lessons[`salto-${topics[ti].id}`] || topics[ti - 1].lessons.every(l => lessonDone(s, l.id)) || topics[ti].lessons.some(l => lessonDone(s, l.id))

type State = 'locked' | 'open' | 'done'

function nodeState(s: AppState, ti: number, nodes: Node[], k: number): State {
  const n = nodes[k]
  const done = n.kind === 'lesson' ? lessonDone(s, n.lesson.id) : n.kind === 'chest' ? !!s.lessons[n.key] : !!s.lessons[`examen-${topics[ti].id}`]
  if (done) return 'done'
  if (!unitOpen(s, ti)) return 'locked'
  const prevLessons = nodes.slice(0, k).filter((x): x is Extract<Node, { kind: 'lesson' }> => x.kind === 'lesson')
  return prevLessons.every(x => lessonDone(s, x.lesson.id)) ? 'open' : 'locked'
}

export function Ruta() {
  const s = useApp()
  const [openNode, setOpenNode] = useState<string | null>(null)
  const current = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    document.title = 'Polislas'
  }, [])
  // al entrar, la ruta se coloca en la siguiente lección
  useLayoutEffect(() => {
    current.current?.scrollIntoView({ block: 'center' })
  }, [])

  let currentSet = false
  return (
    <div className="ruta" onClick={e => { if (!(e.target as Element).closest('.node, .pop')) setOpenNode(null) }}>
      {topics.map((topic, ti) => {
        const nodes = nodesOf(topic)
        const [c1, c2] = UNIT_COLORS[topic.id]
        const open = unitOpen(s, ti)
        const doneCount = topic.lessons.filter(l => lessonDone(s, l.id)).length
        return (
          <section key={topic.id} className="unit" style={{ '--u1': c1, '--u2': c2 } as React.CSSProperties} aria-label={topic.name}>
            <header className="unit-head">
              <div>
                <small>Isla {ti + 1} · {doneCount}/{topic.lessons.length} lecciones</small>
                <h2>{topic.name}</h2>
              </div>
              <a className="guide" href={`#/isla/${topic.id}`} aria-label={`Guía de ${topic.name}`}><Icon name="book" /><span>Guía</span></a>
            </header>
            {!open && (
              <div className="jump">
                <p>¿Ya sabes de esto? Supera una prueba y salta directamente aquí.</p>
                <Btn icon="bolt" onClick={() => startTopicTest(topic, 'salto')}>Saltar a esta isla</Btn>
              </div>
            )}
            <ol className="path-nodes">
              {nodes.map((n, k) => {
                const st = nodeState(s, ti, nodes, k)
                const isCurrent = !currentSet && st === 'open' && n.kind !== 'chest'
                if (isCurrent) currentSet = true
                const id = `${topic.id}-${k}`
                const x = Math.round(Math.sin(k * 0.95) * 72)
                const deco = k === 2 || k === 8
                const round = n.kind === 'lesson' ? (s.lessons[n.lesson.id]?.n ?? 0) : 0
                const icon: IconName = n.kind === 'chest' ? 'gem' : n.kind === 'exam' ? 'trophy' : st === 'done' ? 'check' : st === 'locked' ? 'lock' : 'star'
                const label = n.kind === 'lesson' ? `Lección ${n.index + 1}: ${n.lesson.title}` : n.kind === 'chest' ? 'Cofre' : `Examen de ${topic.island}`
                return (
                  <li key={id} style={{ '--x': `${x}px` } as React.CSSProperties} className={`n-${n.kind} st-${st} ${isCurrent ? 'current' : ''}`}>
                    {deco && (
                      <div className={`deco ${x > 0 ? 'left' : 'right'}`} aria-hidden="true">
                        {k === 2 ? <Island topic={topic.id} stage={islandStage(topicMastery(s, topic.id))} /> : <Emblem topic={topic.id} size={60} />}
                      </div>
                    )}
                    {isCurrent && <div className="start-tag" aria-hidden="true">{round || doneCount ? 'Sigue' : 'Empieza'}</div>}
                    {isCurrent && <Mascot pose="idle" className={`path-mascot ${x > 0 ? 'left' : 'right'}`} />}
                    <button
                      ref={isCurrent ? current : undefined} type="button" className="node" aria-label={`${label}${st === 'locked' ? ', bloqueada' : st === 'done' ? ', completada' : ''}`}
                      aria-expanded={openNode === id} onClick={() => setOpenNode(openNode === id ? null : id)}
                    >
                      <Icon name={icon} />
                      {round > 1 && <small className="round">{Math.min(round, 9)}</small>}
                    </button>
                    {openNode === id && <Pop topic={topic} node={n} st={st} onClose={() => setOpenNode(null)} />}
                  </li>
                )
              })}
            </ol>
          </section>
        )
      })}
      <div className="path-end">
        <Mascot pose="happy" className="end-mascot" />
        <p>Has llegado al final del archipiélago. Sigue repasando para no olvidar nada.</p>
        <LinkBtn to="/practicar" icon="target">Practicar</LinkBtn>
      </div>
    </div>
  )
}

function Pop({ topic, node, st, onClose }: { topic: Topic; node: Node; st: State; onClose: () => void }) {
  const s = useApp()
  if (node.kind === 'chest')
    return (
      <div className="pop" role="dialog" aria-label="Cofre">
        <h3>Cofre</h3>
        {st === 'done' ? <p>Ya lo abriste.</p> : st === 'locked' ? <p>Completa las lecciones anteriores para abrirlo.</p> : (
          <>
            <p>Dentro hay {REWARDS.chest} gemas.</p>
            <Btn kind="sun" wide icon="gem" onClick={() => { actions.mark((node as { key: string }).key, REWARDS.chest); onClose() }}>Abrir</Btn>
          </>
        )}
      </div>
    )
  if (node.kind === 'exam')
    return (
      <div className="pop" role="dialog" aria-label="Examen de la isla">
        <h3>Examen de {topic.island}</h3>
        <p>{st === 'locked' ? 'Se abre al completar todas las lecciones de la isla.' : `15 preguntas difíciles de toda la isla. Con un 80 % ganas ${REWARDS.exam} gemas.`}</p>
        {st !== 'locked' && <Btn kind="sun" wide onClick={() => startTopicTest(topic, 'examen')}>{st === 'done' ? 'Repetir examen' : 'Empezar'}</Btn>}
      </div>
    )
  const { lesson, index } = node
  const round = s.lessons[lesson.id]?.n ?? 0
  return (
    <div className="pop" role="dialog" aria-label={lesson.title}>
      <h3>{lesson.title}</h3>
      <p className="muted">Lección {index + 1} de {topic.lessons.length} · {lesson.terms.length} términos</p>
      {st === 'locked' ? (
        <p>Completa la lección anterior para desbloquearla.</p>
      ) : (
        <>
          <Btn kind="sun" wide onClick={() => startLesson(topic, lesson)}>{round ? `Repasar · +${10 + lesson.terms.length * 2} XP` : `Empezar · +${10 + lesson.terms.length * 2} XP`}</Btn>
          <LinkBtn kind="ghost" wide to={`/leccion/${lesson.id}`}>Leer la teoría</LinkBtn>
        </>
      )}
      {round > 0 && <p className="muted small">Completada {round} {round === 1 ? 'vez' : 'veces'}. Cada repaso tiene ejercicios más difíciles.</p>}
    </div>
  )
}
