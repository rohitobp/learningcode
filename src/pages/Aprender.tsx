import { useEffect, useRef, useState } from 'react'
import { duels, duelTerms, getLesson, getRef, getTopic, topics, type Lesson, type Topic } from '../content'
import { startQuiz } from '../lib/play'
import { startLesson } from '../ui/Session'
import { go } from '../lib/router'
import { useSwipe } from '../lib/swipe'
import { islandStage, lessonStars, topicMastery } from '../lib/stats'
import { stage } from '../lib/srs'
import { actions, useApp } from '../lib/store'
import { Island } from '../lowpoly/LowPoly'
import { Back, Btn, Empty, LinkBtn, Panel, Stars, TermCard } from '../ui/bits'
import { Page } from '../ui/Shell'

export function lessonQuiz(topic: Topic, lesson: Lesson) {
  return startLesson(topic, lesson)
}

export function oldLessonQuiz(topic: Topic, lesson: Lesson) {
  const ids = lesson.terms.map(t => t.id)
  startQuiz({
    mode: 'leccion', label: `Lección · ${lesson.title}`, topics: [topic.id], levels: [1, 2, 3], source: 'todos',
    types: ['mc', 'vf', 'write'], termIds: ids, lessonId: lesson.id, count: Math.max(6, ids.length), time: 'none', seconds: 0, feedback: true, back: `/isla/${topic.id}`,
  })
}

const PHASE = ['Islote por descubrir', 'Primeros pasos', 'En construcción', 'Casi lista', 'Isla completa']

export function Isla({ id }: { id: string }) {
  const s = useApp()
  const topic = getTopic(id)
  if (!topic) return <Missing />
  const m = topicMastery(s, topic.id)
  const st = islandStage(m)
  const nextIdx = topic.lessons.findIndex(l => lessonStars(s.lessons[l.id]?.best) === 0)
  const myDuels = duels.filter(d => d.topic === topic.id)
  return (
    <Page title={topic.name} intro={topic.blurb} wide>
      <div className="island-page">
        <Panel as="div" className="island-hero">
          <Island topic={topic.id} stage={st} spin className="hero-isle" />
          <h2>{topic.island}</h2>
          <p className="muted">{PHASE[st]}. Arrastra la isla para girarla.</p>
          <dl className="facts">
            <div><dt>Descubiertos</dt><dd>{m.seen}/{m.total}</dd></div>
            <div><dt>Asentados</dt><dd>{m.solid}</dd></div>
            <div><dt>Dominados</dt><dd>{m.mastered}</dd></div>
          </dl>
          <div className="row">
            <Btn
              kind="sun" icon="bolt"
              onClick={() => startQuiz({ mode: 'test', label: `Test · ${topic.name}`, topics: [topic.id], levels: [1, 2, 3], source: 'todos', types: ['mc', 'vf', 'match', 'write'], count: 10, time: 'perQ', seconds: 25, feedback: true, back: `/isla/${topic.id}` })}
            >
              Test de la isla
            </Btn>
            <LinkBtn icon="book" to={`/glosario?tema=${topic.id}`}>Ver términos</LinkBtn>
          </div>
        </Panel>

        <div className="path-col">
          <ol className="path">
            {topic.lessons.map((l, i) => {
              const best = s.lessons[l.id]?.best
              const stars = lessonStars(best)
              const solid = l.terms.filter(t => stage(s.terms[t.id]) >= 2).length
              return (
                <li key={l.id} className={i === nextIdx ? 'next' : stars ? 'done' : ''}>
                  <span className="node" aria-hidden="true">{i + 1}</span>
                  <Panel as="div">
                    <div className="lesson-head">
                      <h3>{l.title}</h3>
                      <Stars n={stars} />
                    </div>
                    <p>{l.terms.map(t => t.t).join(' · ')}</p>
                    <div className="row">
                      <LinkBtn kind={i === nextIdx ? 'sun' : 'plain'} to={`/leccion/${l.id}`}>{stars ? 'Releer' : 'Aprender'}</LinkBtn>
                      <Btn kind="ghost" onClick={() => lessonQuiz(topic, l)}>{stars ? 'Mejorar nota' : 'Ya me lo sé: ir a la prueba'}</Btn>
                    </div>
                    {best !== undefined && <p className="muted small">Mejor nota: {Math.round(best * 100)} %{solid ? ` · ${solid} de ${l.terms.length} asentados` : ''}</p>}
                  </Panel>
                </li>
              )
            })}
          </ol>
          {myDuels.length > 0 && (
            <Panel as="div">
              <h2>Parejas que se confunden</h2>
              <ul className="duel-list">
                {myDuels.map(d => {
                  const { a, b } = duelTerms(d)
                  return <li key={d.id}><b>{a.t} / {b.t}</b><span>{d.dif}</span></li>
                })}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </Page>
  )
}

export function Leccion({ id }: { id: string }) {
  const found = getLesson(id)
  const [step, setStep] = useState(0)
  useEffect(() => setStep(0), [id])
  const n = found?.lesson.terms.length ?? 0
  const area = useRef<HTMLDivElement>(null)
  useSwipe(area, () => setStep(x => Math.min(n - 1, x + 1)), () => setStep(x => Math.max(0, x - 1)))

  useEffect(() => {
    scrollTo(0, 0)
  }, [step])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('input,textarea,pre')) return
      if (e.key === 'ArrowRight') setStep(x => Math.min(n - 1, x + 1))
      if (e.key === 'ArrowLeft') setStep(x => Math.max(0, x - 1))
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [n])

  if (!found) return <Missing />
  const { topic, lesson } = found
  const term = lesson.terms[step]
  const last = step === n - 1
  const num = topic.lessons.indexOf(lesson) + 1
  return (
    <Page title={lesson.title} bare>
      <div className="page-head lesson-top">
        <div>
          <a href={`#/isla/${topic.id}`} className="crumb">{topic.name} · lección {num}</a>
          <h1>{lesson.title}</h1>
          {step === 0 && <p>{lesson.intro}</p>}
        </div>
      <div className="lesson-steps" role="group" aria-label="Términos de la lección">
        {lesson.terms.map((t, i) => (
          <button key={t.id} type="button" className={i === step ? 'on' : i < step ? 'past' : ''} aria-current={i === step ? 'step' : undefined} aria-label={`${i + 1}. ${t.t}`} title={t.t} onClick={() => setStep(i)} />
        ))}
      </div>
      </div>
      <div ref={area}><Panel as="div" className="term-panel"><TermCard key={term.id} term={term} /></Panel></div>
      <div className="lesson-nav">
        <Btn icon="left" disabled={step === 0} onClick={() => setStep(step - 1)}>Anterior</Btn>
        <span className="muted">{step + 1} de {n}</span>
        {last ? (
          <Btn
            kind="sun" icon="bolt"
            onClick={() => {
              actions.introduce(lesson.terms.map(t => t.id))
              lessonQuiz(topic, lesson)
            }}
          >
            Hacer la prueba
          </Btn>
        ) : (
          <Btn kind="sun" icon="right" onClick={() => setStep(step + 1)}>Siguiente</Btn>
        )}
      </div>
    </Page>
  )
}

export function Termino({ id }: { id: string }) {
  const s = useApp()
  const ref = getRef(id)
  const [note, setNote] = useState('')
  useEffect(() => setNote(s.terms[id]?.note ?? ''), [id, s.terms[id]?.note])
  if (!ref) return <Missing />
  const { term, topic, lesson } = ref
  const p = s.terms[id]
  const mine = duels.filter(d => d.a === id || d.b === id)
  const total = (p?.ok ?? 0) + (p?.ko ?? 0)
  return (
    <Page title={term.t} bare>
      <Back to="/glosario">Glosario</Back>
      <Panel as="div" className="term-panel"><TermCard term={term} head="h1" showTopic /></Panel>

      {mine.length > 0 && (
        <Panel as="div">
          <h2>No lo confundas</h2>
          <ul className="duel-list">
            {mine.map(d => {
              const { a, b } = duelTerms(d)
              const other = d.a === id ? b : a
              return <li key={d.id}><b>Con <a href={`#/termino/${other.id}`}>{other.t}</a></b><span>{d.dif} <em>Truco: {d.truco}</em></span></li>
            })}
          </ul>
        </Panel>
      )}

      {term.rel && term.rel.length > 0 && (
        <Panel as="div">
          <h2>Relacionados</h2>
          <div className="chips">
            {term.rel.map(r => <a key={r} className="chip" href={`#/termino/${r}`}>{getRef(r)!.term.t}</a>)}
          </div>
        </Panel>
      )}

      <Panel as="div">
        <h2>Tu nota</h2>
        <label htmlFor="note" className="muted">Explícalo con tus palabras: es la mejor forma de saber si lo entiendes.</label>
        <textarea id="note" rows={3} value={note} maxLength={600} onChange={e => setNote(e.target.value)} onBlur={() => note !== (p?.note ?? '') && actions.setNote(id, note.trim())} />
      </Panel>

      <Panel as="div" className="term-foot">
        <p className="muted">
          {total ? `${p!.ok} aciertos y ${p!.ko} fallos.` : 'Todavía no lo has practicado.'}
          {p?.seen && p.due > Date.now() ? ` Próximo repaso: ${new Date(p.due).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}.` : p?.seen ? ' Te toca repasarlo hoy.' : ''}
        </p>
        <div className="row">
          <Btn icon="bolt" onClick={() => startQuiz({ mode: 'test', label: `Práctica · ${term.t}`, topics: [topic.id], levels: [1, 2, 3], source: 'todos', types: ['mc', 'vf', 'write'], termIds: [id, ...(term.rel ?? [])].slice(0, 5), count: 6, time: 'none', seconds: 0, feedback: true, back: `/termino/${id}` })}>Practicar</Btn>
          <LinkBtn kind="ghost" to={`/leccion/${lesson.id}`}>Lección: {lesson.title}</LinkBtn>
        </div>
      </Panel>
    </Page>
  )
}

export function Confusiones() {
  const [topic, setTopic] = useState<string>('')
  const list = duels.filter(d => !topic || d.topic === topic)
  return (
    <Page
      title="Parejas que se confunden" intro="Dos términos que todo el mundo mezcla, la diferencia en una frase y un truco para no olvidarla."
      actions={<Btn kind="sun" icon="swords" onClick={() => startQuiz({ mode: 'duelo', label: 'Duelo de conceptos', topics: topics.filter(t => !topic || t.id === topic).map(t => t.id), levels: [1, 2, 3], source: 'todos', types: ['mc'], count: 12, time: 'perQ', seconds: 12, feedback: true, back: '/confusiones' })}>Jugar un duelo</Btn>}
      wide
    >
      <div className="chips" role="group" aria-label="Tema">
        <button type="button" className={`chip ${topic === '' ? 'on' : ''}`} aria-pressed={topic === ''} onClick={() => setTopic('')}>Todas</button>
        {topics.map(t => <button key={t.id} type="button" className={`chip ${topic === t.id ? 'on' : ''}`} aria-pressed={topic === t.id} onClick={() => setTopic(t.id)}>{t.name}</button>)}
      </div>
      <div className="duel-grid">
        {list.map(d => {
          const { a, b } = duelTerms(d)
          return (
            <Panel key={d.id} as="article">
              <h2 className="versus"><a href={`#/termino/${a.id}`}>{a.t}</a><span className="vs">vs</span><a href={`#/termino/${b.id}`}>{b.t}</a></h2>
              <p>{d.dif}</p>
              <p className="trick"><b>Truco:</b> {d.truco}</p>
            </Panel>
          )
        })}
      </div>
    </Page>
  )
}

export function Missing() {
  return (
    <Page title="No encuentro esa página">
      <Panel as="div"><Empty title="Puede que el enlace esté mal"><Btn kind="sun" onClick={() => go('/')}>Ir al mapa</Btn></Empty></Panel>
    </Page>
  )
}
