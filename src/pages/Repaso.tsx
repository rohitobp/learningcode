import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getRef, getTerm } from '../content'
import { play, speak, canSpeak } from '../lib/audio'
import { dayKey } from '../lib/dates'
import { startQuiz } from '../lib/play'
import { shuffle } from '../lib/quiz'
import { newProgress, nextInterval, type Grade } from '../lib/srs'
import { dayTotals, dueIds, newIds, weakIds } from '../lib/stats'
import { actions, getState, useApp } from '../lib/store'
import { maskTerm } from '../lib/text'
import { Btn, Empty, LinkBtn, Meter, Panel, TopicTag } from '../ui/bits'
import { Icon } from '../ui/Icon'
import { Page } from '../ui/Shell'

type Side = 'termino' | 'caso'
type Mode = Side | 'mezcla'

function readMode(): Mode {
  try {
    return (localStorage.getItem('polislas.cards') as Mode) || 'mezcla'
  } catch {
    return 'mezcla'
  }
}

const GRADES: { g: Grade; label: string; key: string }[] = [
  { g: 'again', label: 'No lo sabía', key: '1' },
  { g: 'hard', label: 'Me costó', key: '2' },
  { g: 'good', label: 'Bien', key: '3' },
  { g: 'easy', label: 'Fácil', key: '4' },
]

const when = (d: number) => (d === 0 ? 'ahora' : d === 1 ? 'mañana' : d < 30 ? `${d} días` : `${Math.round(d / 30)} ${Math.round(d / 30) === 1 ? 'mes' : 'meses'}`)

/** Cartas pendientes más las nuevas que quedan para hoy. */
function buildQueue(): string[] {
  const s = getState()
  const left = Math.max(0, s.settings.newPerDay - dayTotals(s, dayKey()).nuevas)
  return [...shuffle(dueIds(s)), ...newIds(s).slice(0, left)]
}

export function Repaso() {
  const s = useApp()
  const [queue, setQueue] = useState<string[] | null>(null)
  const [mode, setMode] = useState<Mode>(readMode)
  const due = dueIds(s).length
  const today = dayTotals(s, dayKey())
  const fresh = Math.min(newIds(s).length, Math.max(0, s.settings.newPerDay - today.nuevas))
  const weak = weakIds(s)

  if (queue) return <Session start={queue} mode={mode} onExit={() => setQueue(null)} />

  return (
    <Page title="Repaso" intro="Las tarjetas vuelven justo antes de que se te olviden: cada vez que aciertas, tardan más en salir.">
      <Panel as="div" className="review-start">
        <div className="big-nums">
          <div><strong>{due}</strong><span>por repasar</span></div>
          <div><strong>{fresh}</strong><span>nuevas para hoy</span></div>
          <div><strong>{today.cards}</strong><span>hechas hoy</span></div>
        </div>
        <fieldset className="field">
          <legend>Qué ves primero</legend>
          <div className="chips">
            {([['mezcla', 'Mezclado'], ['termino', 'El término'], ['caso', 'La situación']] as [Mode, string][]).map(([id, label]) => (
              <button
                key={id} type="button" className={`chip ${mode === id ? 'on' : ''}`} aria-pressed={mode === id}
                onClick={() => {
                  setMode(id)
                  try { localStorage.setItem('polislas.cards', id) } catch { /* da igual */ }
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>
        {due + fresh > 0 ? (
          <Btn kind="sun" icon="cards" wide onClick={() => setQueue(buildQueue())}>Empezar ({due + fresh} {due + fresh === 1 ? 'tarjeta' : 'tarjetas'})</Btn>
        ) : (
          <Empty title="Todo al día">
            <p>No te queda nada pendiente. Puedes hacer un test o aprender una lección nueva.</p>
            <div className="row center"><LinkBtn kind="sun" to="/entrenar">Hacer un test</LinkBtn><LinkBtn to="/">Ir al mapa</LinkBtn></div>
          </Empty>
        )}
      </Panel>

      <Panel as="div">
        <h2>Tus puntos flojos</h2>
        {weak.length ? (
          <>
            <p className="muted">Los términos que más fallas últimamente.</p>
            <div className="chips">{weak.slice(0, 12).map(id => <a key={id} className="chip" href={`#/termino/${id}`}>{getTerm(id)!.t}</a>)}</div>
            <Btn icon="target" onClick={() => startQuiz({ mode: 'fallos', label: 'Repaso de fallos', topics: [], levels: [1, 2, 3], source: 'fallos', types: ['mc', 'vf', 'write'], termIds: weak.slice(0, 15), count: Math.max(5, Math.min(15, weak.length)), time: 'none', seconds: 0, feedback: true, back: '/repaso' })}>
              Test solo con mis fallos
            </Btn>
          </>
        ) : (
          <p className="muted">Cuando falles algo en un test o en una tarjeta, aparecerá aquí para que lo practiques aparte.</p>
        )}
      </Panel>
    </Page>
  )
}

function Session({ start, mode, onExit }: { start: string[]; mode: Mode; onExit: () => void }) {
  const [queue, setQueue] = useState(start)
  const [open, setOpen] = useState(false)
  const [done, setDone] = useState(0)
  const [again, setAgain] = useState(0)
  const [turn, setTurn] = useState(0)
  const s = useApp()
  const id = queue[0]
  const card = useRef<HTMLDivElement>(null)
  const side: Side = useMemo(() => (mode === 'mezcla' ? (Math.random() < 0.5 ? 'termino' : 'caso') : mode), [mode, turn])

  const flip = useCallback(() => {
    setOpen(true)
    play('flip')
  }, [])
  const grade = useCallback((g: Grade) => {
    actions.gradeCard(id, g)
    // la fallada vuelve a salir dentro de unas cuantas
    setQueue(q => (g === 'again' ? [...q.slice(1, 5), q[0], ...q.slice(5)] : q.slice(1)))
    if (g === 'again') setAgain(n => n + 1)
    else setDone(n => n + 1)
    setOpen(false)
    setTurn(n => n + 1)
  }, [id])

  useEffect(() => {
    if (!id) return
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (!open && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault()
        flip()
      } else if (open) {
        const g = GRADES.find(x => x.key === e.key)
        if (g) grade(g.g)
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [id, open, flip, grade])

  useEffect(() => {
    card.current?.focus({ preventScroll: true })
    scrollTo(0, 0)
  }, [turn])

  if (!id)
    return (
      <Page title="Repaso terminado">
        <Panel as="div" className="results">
          <h2>{done} {done === 1 ? 'tarjeta repasada' : 'tarjetas repasadas'}</h2>
          <p className="muted">{again ? `Fallaste ${again} ${again === 1 ? 'vez' : 'veces'}, pero ya las has vuelto a ver.` : 'Sin fallar ninguna.'} Próximas pendientes: vuelve mañana.</p>
          <div className="row center"><LinkBtn kind="sun" to="/">Ir al mapa</LinkBtn><Btn onClick={onExit}>Volver a Repaso</Btn></div>
        </Panel>
      </Page>
    )

  const term = getTerm(id)!
  const ref = getRef(id)!
  const p = s.terms[id] ?? newProgress()
  const total = done + queue.length
  return (
    <div className="page cards">
      <div className="quiz-count cards-top">
        <button type="button" className="iconbtn" aria-label="Terminar el repaso" onClick={onExit}><Icon name="x" /></button>
        <Meter value={done / total} label="Avance del repaso" />
        <b>{queue.length}</b>
      </div>
      <Panel as="div" className={`flash ${open ? 'open' : ''}`}>
        <div ref={card} tabIndex={-1} key={turn} className="flash-in" onClick={() => !open && flip()}>
          <TopicTag topic={ref.topic.id} name={ref.topic.name} />
          {side === 'termino' ? (
            <>
              <p className="q-label">¿Qué significa?</p>
              <h1>{term.t}</h1>
            </>
          ) : (
            <>
              <p className="q-label">¿Qué término es?</p>
              <p className="q-prompt">{maskTerm(term.caso, term)}</p>
            </>
          )}
          {open && (
            <div className="flash-back">
              {side === 'caso' && <h1>{term.t}</h1>}
              <div className="row tight">
                {term.en && <span className="en" lang="en">{term.en}</span>}
                {canSpeak && <button type="button" className="iconbtn" aria-label="Escuchar en inglés" onClick={() => speak(term.en ?? term.t)}><Icon name="sound" /></button>}
              </div>
              <p>{term.def}</p>
              <div className="tonto"><h3>Para tontos</h3><p>{term.tonto}</p></div>
              {p.note && <p className="mynote"><b>Tu nota:</b> {p.note}</p>}
            </div>
          )}
        </div>
      </Panel>
      {open ? (
        <div className="grades">
          {GRADES.map(g => (
            <button key={g.g} type="button" className={`grade ${g.g}`} onClick={() => grade(g.g)}>
              <b>{g.label}</b>
              <small>{when(nextInterval(p, g.g))}</small>
              <kbd>{g.key}</kbd>
            </button>
          ))}
        </div>
      ) : (
        <Btn kind="sun" wide onClick={flip}>Ver la respuesta</Btn>
      )}
    </div>
  )
}
