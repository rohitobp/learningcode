import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { getRef, getTerm, getTopic } from '../content'
import { play } from '../lib/audio'
import { fmtClock, fmtDuration } from '../lib/dates'
import { duelOf, questionSeconds, questionTerms, QuizSource, score, xpFrom, type MatchQuestion, type McQuestion, type Question, type QuizConfig, type VfQuestion, type WriteQuestion } from '../lib/quiz'
import { replace } from '../lib/router'
import { lessonStars, nextLesson, PASS } from '../lib/stats'
import { actions, getState, useApp } from '../lib/store'
import type { HistoryEntry, QType } from '../lib/store-types'
import { matchAnswer } from '../lib/text'
import { Btn, LinkBtn, Meter, Modal, Panel, Stars, TopicTag } from './bits'
import { Icon } from './Icon'
import { Shards } from './Shards'

interface Given {
  correct: boolean
  partial: number
  text: string
  hint?: boolean
  typo?: boolean
  timeout?: boolean
  /** emparejar: términos fallados */
  wrongTerms?: string[]
}
interface Answer {
  q: Question
  given: Given
  points: number
}

type Phase = 'ask' | 'feedback' | 'done'

export function Quiz({ cfg, onRestart }: { cfg: QuizConfig; onRestart: (c: QuizConfig) => void }) {
  const source = useMemo(() => new QuizSource(cfg, getState()), [cfg])
  const [q, setQ] = useState<Question>(() => source.next())
  const [phase, setPhase] = useState<Phase>('ask')
  const [answers, setAnswers] = useState<Answer[]>([])
  const [combo, setCombo] = useState(0)
  const [best, setBest] = useState(0)
  const [lives, setLives] = useState(cfg.lives ?? 0)
  const [left, setLeft] = useState(() => (cfg.time === 'perQ' ? questionSeconds(q, cfg.seconds) : cfg.seconds) * 1000)
  const [entry, setEntry] = useState<HistoryEntry | null>(null)
  const [asking, setAsking] = useState(false)
  const started = useRef(Date.now())
  const leftRef = useRef(left)
  const lock = useRef(false)

  const limit = cfg.time === 'perQ' ? questionSeconds(q, cfg.seconds) * 1000 : cfg.seconds * 1000
  const points = answers.reduce((n, a) => n + a.points, 0)

  const finish = useCallback((list: Answer[], bestCombo: number) => {
    const total = Number.isFinite(cfg.count) ? Math.max(cfg.time === 'total' ? cfg.count : list.length, list.length) : list.length
    const ok = list.filter(a => a.given.correct).length
    const pts = list.reduce((n, a) => n + a.points, 0)
    const byTopic: HistoryEntry['byTopic'] = {}
    const byType: HistoryEntry['byType'] = {}
    const wrong = new Set<string>()
    for (const a of list) {
      const topic = getRef(questionTerms(a.q)[0])!.topic.id
      const bt = (byTopic[topic] ??= [0, 0])
      bt[1]++
      if (a.given.correct) bt[0]++
      const ty = (byType[a.q.kind] ??= [0, 0])
      ty[1]++
      if (a.given.correct) ty[0]++
      else (a.given.wrongTerms ?? questionTerms(a.q)).forEach(id => wrong.add(id))
    }
    if (list.length) {
      const e = actions.finish(
        { mode: cfg.mode, label: cfg.label, total, ok, points: pts, ms: Date.now() - started.current, bestCombo, xp: xpFrom(pts) + 2, byTopic, byType, wrong: [...wrong] },
        { lessonId: cfg.lessonId },
      )
      setEntry(e)
      if (ok / total >= PASS) play('win')
    }
    setPhase('done')
    scrollTo(0, 0)
  }, [cfg])

  const advance = useCallback((list: Answer[], bestCombo: number, livesLeft: number) => {
    const out = (cfg.lives && livesLeft <= 0) || list.length >= cfg.count
    if (out) return finish(list, bestCombo)
    const next = source.next()
    setQ(next)
    if (cfg.time === 'perQ') leftRef.current = questionSeconds(next, cfg.seconds) * 1000
    setLeft(leftRef.current)
    setPhase('ask')
    lock.current = false
  }, [cfg, finish, source])

  const submit = useCallback((given: Given) => {
    if (lock.current) return
    lock.current = true
    const ids = questionTerms(q)
    const lvl = ids.reduce((n, id) => n + getTerm(id)!.lvl, 0) / ids.length
    const pts = score({
      kind: q.kind, lvl, correct: given.correct, partial: given.partial, hint: !!given.hint, combo,
      timeLeft: cfg.time === 'perQ' ? leftRef.current / limit : null,
    })
    for (const id of ids) actions.answer(id, given.wrongTerms ? !given.wrongTerms.includes(id) : given.correct, q.kind === 'write')
    const list = [...answers, { q, given, points: pts }]
    const c = given.correct ? combo + 1 : 0
    const b = Math.max(best, c)
    const lv = given.correct ? lives : lives - 1
    setAnswers(list)
    setCombo(c)
    setBest(b)
    setLives(lv)
    if (given.correct && cfg.bonus) leftRef.current += cfg.bonus * 1000
    if (cfg.feedback) {
      play(given.correct ? 'ok' : 'ko')
      setPhase('feedback')
      // en los modos rápidos, si aciertas sigue solo
      if (given.correct && (cfg.mode === 'contrarreloj' || cfg.mode === 'duelo')) setTimeout(() => advance(list, b, lv), 520)
    } else advance(list, b, lv)
  }, [q, combo, best, lives, answers, cfg, limit, advance])

  // el botón «atrás» del móvil pregunta antes de perder el test
  const running = phase !== 'done'
  useEffect(() => {
    if (!running) return
    if (history.state?.quiz !== true) history.pushState({ quiz: true }, '')
    const onPop = () => {
      if (!location.hash.startsWith('#/jugar')) return
      history.pushState({ quiz: true }, '')
      setAsking(true)
    }
    addEventListener('popstate', onPop)
    return () => removeEventListener('popstate', onPop)
  }, [running])

  // reloj: solo corre mientras se responde
  const timeout = useRef<() => void>(() => {})
  timeout.current = () => {
    if (cfg.time === 'total') finish(answers, best)
    else submit({ correct: false, partial: 0, text: '', timeout: true })
  }
  useEffect(() => {
    if (phase !== 'ask' || cfg.time === 'none' || asking) return
    let last = performance.now()
    let beep = Math.ceil(leftRef.current / 1000)
    const t = setInterval(() => {
      const now = performance.now()
      leftRef.current -= now - last
      last = now
      setLeft(leftRef.current)
      const sec = Math.ceil(leftRef.current / 1000)
      if (sec < beep && sec <= 5 && sec > 0) play('tick')
      beep = sec
      if (leftRef.current <= 0) {
        clearInterval(t)
        timeout.current()
      }
    }, 100)
    return () => clearInterval(t)
  }, [phase, q, cfg.time, asking])

  const lastGiven = answers[answers.length - 1]?.given
  const auto = phase === 'feedback' && lastGiven?.correct && (cfg.mode === 'contrarreloj' || cfg.mode === 'duelo')
  const next = useCallback(() => advance(answers, best, lives), [advance, answers, best, lives])

  useEffect(() => {
    if (phase !== 'feedback' || auto || asking) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement) && !e.repeat) {
        e.preventDefault()
        next()
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [phase, auto, next, asking])

  if (phase === 'done') return <Results cfg={cfg} entry={entry} answers={answers} onRestart={onRestart} />

  const endless = !Number.isFinite(cfg.count)
  const warn = cfg.time !== 'none' && left < (cfg.time === 'perQ' ? 5000 : 20000)
  return (
    <div className="quiz">
      <Panel className="quiz-hud" as="div">
        <button type="button" className="iconbtn" aria-label="Salir del test" onClick={() => setAsking(true)}><Icon name="x" /></button>
        <div className="quiz-count">
          {endless ? <b>{answers.filter(a => a.given.correct).length} aciertos</b> : <b>{Math.min(answers.length + (phase === 'ask' ? 1 : 0), cfg.count)}<small> / {cfg.count}</small></b>}
          {!endless && <Meter value={answers.length / cfg.count} label="Avance del test" />}
        </div>
        {cfg.lives ? (
          <span className="lives" role="img" aria-label={`${lives} vidas`}>
            {Array.from({ length: cfg.lives }, (_, i) => <Icon key={i} name="heart" className={i < lives ? 'on' : ''} />)}
          </span>
        ) : null}
        <span className={`combo ${combo >= 3 ? 'on' : ''}`} title="Aciertos seguidos"><Icon name="bolt" />×{combo}</span>
        <span className="pts"><b>{points}</b> pts</span>
        {cfg.time !== 'none' && (
          <span className={`clock ${warn ? 'warn' : ''}`} role="timer" aria-label="Tiempo restante"><Icon name="clock" />{fmtClock(left)}</span>
        )}
      </Panel>
      {cfg.time === 'perQ' && <div className={`timebar ${warn ? 'warn' : ''}`} aria-hidden="true"><i style={{ transform: `scaleX(${Math.max(0, Math.min(1, left / limit))})` }} /></div>}

      <Panel className="question" as="div" key={answers.length + (phase === 'ask' ? 0 : -1)}>
        <p className="q-label">{q.label}</p>
        {q.kind === 'mc' && <Mc q={q} done={phase === 'feedback'} given={lastGiven} onAnswer={submit} />}
        {q.kind === 'vf' && <Vf q={q} done={phase === 'feedback'} given={lastGiven} onAnswer={submit} />}
        {q.kind === 'match' && <Match q={q} done={phase === 'feedback'} onAnswer={submit} timeoutRef={timeout} timed={cfg.time === 'perQ'} />}
        {q.kind === 'write' && <Write q={q} done={phase === 'feedback'} given={lastGiven} onAnswer={submit} />}
      </Panel>

      {phase === 'feedback' && !auto && (
        <Panel className={`feedback ${lastGiven!.correct ? 'good' : 'bad'}`} as="div">
          <div role="status">
            <h2>
              <Icon name={lastGiven!.correct ? 'check' : 'x'} />
              {lastGiven!.correct ? (lastGiven!.typo ? '¡Correcto! Pero ojo con cómo se escribe' : '¡Correcto!') : lastGiven!.timeout ? 'Se acabó el tiempo' : 'No es eso'}
              {answers[answers.length - 1].points > 0 && <em>+{answers[answers.length - 1].points}</em>}
            </h2>
            <Explain q={q} given={lastGiven!} />
          </div>
          <Btn kind="sun" icon="right" onClick={next} autoFocus>Siguiente</Btn>
        </Panel>
      )}

      <Modal open={asking} onClose={() => setAsking(false)} title="¿Dejar el test?">
        <p>{answers.length ? `Llevas ${answers.length} respondidas. Puedes guardar el resultado hasta aquí o salir sin guardarlo en el historial.` : 'Todavía no has respondido nada.'}</p>
        <div className="row">
          <Btn kind="sun" onClick={() => setAsking(false)}>Seguir jugando</Btn>
          {answers.length > 0 && cfg.mode !== 'leccion' && <Btn onClick={() => { setAsking(false); finish(answers, best) }}>Terminar y guardar</Btn>}
          <Btn kind="ghost" onClick={() => replace(cfg.back)}>Salir sin guardar</Btn>
        </div>
      </Modal>
    </div>
  )
}

/* ---------- tipos de pregunta ---------- */

function useKeys(active: boolean, fn: (e: KeyboardEvent) => void) {
  const ref = useRef(fn)
  ref.current = fn
  useEffect(() => {
    if (!active) return
    const h = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || document.querySelector('dialog[open]')) return
      ref.current(e)
    }
    addEventListener('keydown', h)
    return () => removeEventListener('keydown', h)
  }, [active])
}

function Mc({ q, done, given, onAnswer }: { q: McQuestion; done: boolean; given?: Given; onAnswer: (g: Given) => void }) {
  const pick = (id: string) => onAnswer({ correct: id === q.answerId, partial: 0, text: id })
  useKeys(!done, e => {
    const o = q.options[Number(e.key) - 1]
    if (o) pick(o.id)
  })
  return (
    <>
      <p className={`q-prompt ${q.variant}`}>{q.prompt}</p>
      <div className={`options ${q.options.length === 2 ? 'two' : ''}`}>
        {q.options.map((o, i) => {
          const cls = !done ? '' : o.id === q.answerId ? 'good' : given?.text === o.id ? 'bad' : 'dim'
          return (
            <button key={o.id} type="button" className={`option ${cls}`} disabled={done} onClick={() => pick(o.id)}>
              <kbd>{i + 1}</kbd>
              <span>{o.text}</span>
              {cls === 'good' && <Icon name="check" />}
              {cls === 'bad' && <Icon name="x" />}
            </button>
          )
        })}
      </div>
    </>
  )
}

function Vf({ q, done, given, onAnswer }: { q: VfQuestion; done: boolean; given?: Given; onAnswer: (g: Given) => void }) {
  const pick = (v: boolean) => onAnswer({ correct: v === q.truth, partial: 0, text: v ? 'Verdadero' : 'Falso' })
  useKeys(!done, e => {
    const k = e.key.toLowerCase()
    if (k === 'v' || k === '1') pick(true)
    if (k === 'f' || k === '2') pick(false)
  })
  return (
    <>
      <p className="q-prompt">{q.prompt}</p>
      <div className="options two">
        {[true, false].map(v => {
          const label = v ? 'Verdadero' : 'Falso'
          const cls = !done ? '' : v === q.truth ? 'good' : given?.text === label ? 'bad' : 'dim'
          return (
            <button key={label} type="button" className={`option big ${cls}`} disabled={done} onClick={() => pick(v)}>
              <kbd>{label[0]}</kbd>
              <span>{label}</span>
              {cls === 'good' && <Icon name="check" />}
              {cls === 'bad' && <Icon name="x" />}
            </button>
          )
        })}
      </div>
    </>
  )
}

function Match({ q, done, onAnswer, timeoutRef, timed }: { q: MatchQuestion; done: boolean; onAnswer: (g: Given) => void; timeoutRef: { current: () => void }; timed: boolean }) {
  const [sel, setSel] = useState<string | null>(null)
  const [ok, setOk] = useState<string[]>([])
  const [bad, setBad] = useState<string[]>([])
  const [shake, setShake] = useState<string | null>(null)

  const result = (matched: string[], failed: string[], timeout = false): Given => {
    const missing = q.termIds.filter(id => !matched.includes(id))
    const wrongTerms = [...new Set([...failed, ...missing])]
    return { correct: wrongTerms.length === 0, partial: 1 - wrongTerms.length / q.termIds.length, text: '', wrongTerms, timeout }
  }
  // si se acaba el tiempo, cuentan las parejas ya hechas
  useEffect(() => {
    if (timed) timeoutRef.current = () => onAnswer(result(ok, bad, true))
  })

  const pickRight = (id: string) => {
    if (!sel) return
    if (sel === id) {
      const next = [...ok, id]
      setOk(next)
      setSel(null)
      if (next.length === q.termIds.length) onAnswer(result(next, bad))
      else play('flip')
    } else {
      setBad([...bad, sel])
      setShake(id)
      play('ko')
      setTimeout(() => setShake(null), 400)
    }
  }
  return (
    <>
      <p className="q-prompt small">{q.prompt}. Elige un término y después su significado.</p>
      <div className="match">
        <div>
          {q.left.map(o => (
            <button key={o.id} type="button" aria-pressed={sel === o.id} disabled={done || ok.includes(o.id)} className={`option ${sel === o.id ? 'sel' : ''} ${ok.includes(o.id) ? 'good' : ''}`} onClick={() => setSel(o.id)}>
              <span>{o.text}</span>
            </button>
          ))}
        </div>
        <div>
          {q.right.map(o => (
            <button key={o.id} type="button" disabled={done || ok.includes(o.id) || !sel} className={`option thin ${ok.includes(o.id) ? 'good' : ''} ${shake === o.id ? 'shake' : ''}`} onClick={() => pickRight(o.id)}>
              <span>{o.text}</span>
            </button>
          ))}
        </div>
      </div>
    </>
  )
}

function Write({ q, done, given, onAnswer }: { q: WriteQuestion; done: boolean; given?: Given; onAnswer: (g: Given) => void }) {
  const [text, setText] = useState('')
  const [hint, setHint] = useState(false)
  const send = (value: string) => {
    const m = matchAnswer(value, q.accepted, q.rivals)
    onAnswer({ correct: m !== 'no', partial: 0, text: value.trim(), hint, typo: m === 'typo' })
  }
  return (
    <form onSubmit={e => { e.preventDefault(); if (!done && text.trim()) send(text) }}>
      <p className="q-prompt">{q.prompt}</p>
      <div className="write">
        <input
          value={text} onChange={e => setText(e.target.value)} disabled={done} autoFocus placeholder="En español o en inglés"
          aria-label="Tu respuesta" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} enterKeyHint="done"
          className={done ? (given?.correct ? 'good' : 'bad') : ''}
        />
        <Btn kind="sun" type="submit" disabled={done || !text.trim()}>Comprobar</Btn>
      </div>
      {!done && (
        <div className="row write-help">
          {hint ? <span className="hint" aria-label="Pista">{q.hint}</span> : <Btn kind="ghost" icon="bulb" onClick={() => setHint(true)}>Pista (mitad de puntos)</Btn>}
          <Btn kind="ghost" onClick={() => send('')}>No lo sé</Btn>
        </div>
      )}
    </form>
  )
}

/* ---------- explicación ---------- */

function Explain({ q, given }: { q: Question; given: Given }) {
  if (q.kind === 'match') {
    const wrong = given.wrongTerms ?? []
    if (!wrong.length) return <p>Todas las parejas a la primera.</p>
    return (
      <ul className="explain-list">
        {wrong.map(id => <li key={id}><b>{getTerm(id)!.t}:</b> {getTerm(id)!.c}</li>)}
      </ul>
    )
  }
  const t = getTerm(q.termId)!
  if (q.kind === 'vf')
    return (
      <>
        <p>La frase es <b>{q.truth ? 'verdadera' : 'falsa'}</b>. {!q.truth && q.why}</p>
        <p className="muted"><b>{t.t}:</b> {t.c}</p>
      </>
    )
  const duel = q.kind === 'mc' ? duelOf(q) : undefined
  if (duel)
    return (
      <>
        <p>Es <b>{t.t}</b>. {duel.dif}</p>
        <p className="muted"><b>Truco:</b> {duel.truco}</p>
      </>
    )
  const chosen = q.kind === 'mc' && !given.correct && given.text ? getTerm(given.text) : undefined
  // si la pregunta ya era la definición, no se repite: se da la comparación
  const asked = q.kind === 'write' || q.variant === 'def'
  return (
    <>
      <p>Es <b>{t.t}</b>{t.en && t.en !== t.t ? <> (<span lang="en">{t.en}</span>)</> : null}. {asked ? t.tonto : t.def}</p>
      {!given.correct && !asked && <p className="muted">{t.tonto}</p>}
      {chosen && <p className="muted"><b>{chosen.t}</b> es otra cosa: {chosen.c.toLowerCase()}.</p>}
    </>
  )
}

/* ---------- resultado ---------- */

function correctText(q: Question): string {
  if (q.kind === 'vf') return q.truth ? 'Verdadero' : 'Falso'
  if (q.kind === 'match') return q.termIds.map(id => getTerm(id)!.t).join(', ')
  if (q.kind === 'mc') return q.options.find(o => o.id === q.answerId)!.text
  return getTerm(q.termId)!.t
}

function givenText(a: Answer): string {
  if (a.given.timeout && !a.given.text) return 'sin tiempo'
  if (a.q.kind === 'mc') return a.q.options.find(o => o.id === a.given.text)?.text ?? 'sin responder'
  if (a.q.kind === 'match') return `${a.given.wrongTerms?.length ?? 0} con error`
  return a.given.text || 'sin responder'
}

const TYPE: Record<QType, string> = { mc: 'Opción múltiple', vf: 'Verdadero o falso', match: 'Emparejar', write: 'Escribir' }

function Results({ cfg, entry, answers, onRestart }: { cfg: QuizConfig; entry: HistoryEntry | null; answers: Answer[]; onRestart: (c: QuizConfig) => void }) {
  const s = useApp()
  if (!entry)
    return (
      <Panel className="results">
        <h1>No has respondido ninguna pregunta</h1>
        <div className="row"><Btn kind="sun" onClick={() => onRestart({ ...cfg })}>Volver a empezar</Btn><LinkBtn to={cfg.back}>Salir</LinkBtn></div>
      </Panel>
    )
  const pct = entry.ok / entry.total
  const unanswered = entry.total - answers.length
  const isLesson = cfg.mode === 'leccion'
  const stars = isLesson ? lessonStars(pct) : 0
  const next = isLesson && cfg.lessonId && stars > 0 ? nextLesson(s, getRef(cfg.termIds![0])!.topic) ?? nextLesson(s) : undefined
  const topics = Object.entries(entry.byTopic)
  const title: ReactNode = isLesson
    ? stars > 0 ? '¡Lección superada!' : pct >= 0.5 ? 'Casi: necesitas un 70 %' : 'Relee la lección y vuelve a probar'
    : pct >= 0.95 ? '¡Impecable!' : pct >= 0.8 ? '¡Muy bien!' : pct >= 0.6 ? 'Vas por buen camino' : 'Toca repasar'
  const retry: QuizConfig = {
    ...cfg, mode: 'fallos', label: 'Repetir fallos', termIds: entry.wrong, count: entry.wrong.length, types: ['mc', 'vf', 'write'], time: 'none', seconds: 0, feedback: true, lives: undefined, bonus: undefined, lessonId: undefined,
  }
  return (
    <div className="results-page">
      {pct >= PASS && <Shards />}
      <Panel className="results">
        <p className="q-label">{cfg.label}</p>
        <h1>{title}</h1>
        {isLesson && <Stars n={stars} />}
        <div className="score">
          <strong>{Math.round(pct * 100)}<small>%</small></strong>
          <span>{entry.ok} de {entry.total} aciertos{unanswered > 0 ? ` · ${unanswered} sin responder` : ''}</span>
        </div>
        <dl className="facts">
          <div><dt>Puntos</dt><dd>{entry.points}</dd></div>
          <div><dt>Experiencia</dt><dd>+{entry.xp} XP</dd></div>
          <div><dt>Tiempo</dt><dd>{fmtDuration(entry.ms)}</dd></div>
          <div><dt>Mejor racha</dt><dd>{entry.bestCombo} seguidas</dd></div>
        </dl>
        <div className="row">
          {next && <LinkBtn kind="sun" icon="right" to={`/leccion/${next.lesson.id}`}>Siguiente lección</LinkBtn>}
          {entry.wrong.length > 0 && <Btn kind={next ? 'plain' : 'sun'} icon="target" onClick={() => onRestart(retry)}>Repetir {entry.wrong.length === 1 ? 'el fallo' : `los ${entry.wrong.length} fallos`}</Btn>}
          {isLesson && stars === 0 && <LinkBtn to={`/leccion/${cfg.lessonId}`}>Releer la lección</LinkBtn>}
          <Btn onClick={() => onRestart({ ...cfg })}>Otra vez</Btn>
          <LinkBtn kind="ghost" to={cfg.back}>Volver</LinkBtn>
        </div>
      </Panel>

      {topics.length > 1 && (
        <Panel>
          <h2>Por tema</h2>
          <ul className="bars">
            {topics.map(([id, [ok, total]]) => {
              const name = getTopic(id)!.name
              return <li key={id}><span>{name}</span><Meter value={ok / total} label={name} /><b>{ok}/{total}</b></li>
            })}
          </ul>
        </Panel>
      )}

      <Panel>
        <h2>Repaso de respuestas</h2>
        <ol className="review">
          {answers.map((a, i) => {
            const first = getRef(questionTerms(a.q)[0])!
            return (
              <li key={i} className={a.given.correct ? 'good' : 'bad'}>
                <details open={!a.given.correct}>
                  <summary>
                    <Icon name={a.given.correct ? 'check' : 'x'} />
                    <span className="sr">{a.given.correct ? 'Acertada' : 'Fallada'}: </span>
                    <span>{a.q.prompt}</span>
                  </summary>
                  <div className="review-body">
                    {!a.given.correct && a.q.kind !== 'match' && <p>Tu respuesta: <s>{givenText(a)}</s> · Correcta: <b>{correctText(a.q)}</b></p>}
                    <Explain q={a.q} given={a.given} />
                    <p className="row tight"><TopicTag topic={first.topic.id} name={first.topic.name} /><span className="muted">{TYPE[a.q.kind]}</span>{a.q.kind !== 'match' && <a href={`#/termino/${a.q.termId}`}>Ver ficha de {first.term.t}</a>}</p>
                  </div>
                </details>
              </li>
            )
          })}
        </ol>
      </Panel>
    </div>
  )
}
