import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getRef, getTerm, type Lesson, type Topic, type TopicId } from '../content'
import { canSpeak, play, speak } from '../lib/audio'
import { dayKey, fmtDuration } from '../lib/dates'
import { gems, heartsNow, MAX_HEARTS, PRICES, REWARDS, unlimited } from '../lib/economy'
import { exerciseTerms, planLesson, planMixed, practiceTerms, retryFor, tilesCorrect, topicTermList, type Exercise, type ListenQuestion, type Step, type TilesQuestion } from '../lib/lesson'
import { duelOf, shuffle, type MatchQuestion, type McQuestion, type VfQuestion, type WriteQuestion } from '../lib/quiz'
import { go, replace } from '../lib/router'
import { dayTotals, streak } from '../lib/stats'
import { actions, getState, useApp } from '../lib/store'
import { matchAnswer } from '../lib/text'
import { Mascot } from '../lowpoly/LowPoly'
import { Btn } from './bits'
import { Icon } from './Icon'
import { Shards } from './Shards'

export type SessionMode = 'leccion' | 'practica' | 'examen' | 'salto'
export interface SessionCfg {
  mode: SessionMode
  title: string
  steps: Step[]
  lessonId?: string
  topicId?: TopicId
  back: string
}

/* ---------- lanzadores ---------- */

let pending: SessionCfg | null = null
export const currentSession = () => pending
export const clearSession = () => { pending = null }
function open(cfg: SessionCfg) {
  pending = cfg
  go('/sesion')
}

export function startLesson(topic: Topic, lesson: Lesson) {
  const s = getState()
  open({ mode: 'leccion', title: lesson.title, steps: planLesson(lesson, s, Math.random, { listen: s.settings.listen && canSpeak }), lessonId: lesson.id, topicId: topic.id, back: '/' })
}
export function startPractice() {
  const s = getState()
  open({ mode: 'practica', title: 'Práctica', steps: planMixed(practiceTerms(s, 10, Math.random), 10, Math.random, { listen: s.settings.listen && canSpeak }), back: '/practicar' })
}
export function startTopicTest(topic: Topic, mode: 'examen' | 'salto') {
  const terms = shuffle(topicTermList(topic.id))
  open({ mode, title: mode === 'salto' ? `Saltar a ${topic.name}` : `Examen de ${topic.island}`, steps: planMixed(terms, mode === 'salto' ? 12 : 15, Math.random, { listen: false, hard: true }), topicId: topic.id, back: '/' })
}

/* ---------- textos ---------- */

const PRAISE = ['¡Bien hecho!', '¡Genial!', '¡Correcto!', '¡Así se hace!', '¡Perfecto!', '¡Muy bien!']
const SORRY = ['Respuesta correcta:', 'Casi. Era:', 'No pasa nada. Era:']
const pickOne = (l: string[]) => l[Math.floor(Math.random() * l.length)]

function correctText(ex: Exercise) {
  switch (ex.kind) {
    case 'mc': case 'listen': return ex.options.find(o => o.id === ex.answerId)!.text
    case 'vf': return ex.truth ? 'Verdadero' : 'Falso'
    case 'tiles': return getTerm(ex.termId)!.c
    case 'write': return getTerm(ex.termId)!.t
    case 'match': return ''
  }
}

function explain(ex: Exercise): string {
  if (ex.kind === 'match') return 'Repasa las parejas en las que te equivocaste.'
  const t = getTerm(ex.termId)!
  if (ex.kind === 'vf') return ex.truth ? t.c : ex.why
  if (ex.kind === 'mc') {
    const duel = duelOf(ex)
    if (duel) return duel.truco
  }
  return t.tonto
}

/* ---------- sesión ---------- */

interface Result { correct: boolean; typo?: boolean; wrongTerms?: string[] }
type Phase = 'play' | 'nohearts' | 'done' | 'streak' | 'failed'

export function Session({ cfg }: { cfg: SessionCfg }) {
  const s = useApp()
  const [steps, setSteps] = useState<Step[]>(cfg.steps)
  const [i, setI] = useState(0)
  const [answer, setAnswer] = useState<unknown>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [phase, setPhase] = useState<Phase>('play')
  const [ok, setOk] = useState(0)
  const [ko, setKo] = useState(0)
  const [combo, setCombo] = useState(0)
  const [best, setBest] = useState(0)
  const [lives, setLives] = useState(3)
  const [summary, setSummary] = useState<{ xp: number; gems: number; acc: number; ms: number; streak: number; newStreak: boolean } | null>(null)
  const [asking, setAsking] = useState(false)
  const started = useRef(Date.now())
  const retried = useRef(new Set<string>())
  const wrongIds = useRef(new Set<string>())
  const streakBefore = useRef(streak(getState()).today ? -1 : streak(getState()).current)

  const step = steps[i]
  const base = cfg.steps.length
  const progress = Math.min(1, steps.slice(0, i).filter(x => !(x.kind === 'ex' && x.retry)).length / base)
  const useHearts = (cfg.mode === 'leccion' || cfg.mode === 'examen') && !unlimited(s)
  const hearts = cfg.mode === 'salto' ? lives : heartsNow(s).n

  useEffect(() => {
    if (cfg.mode === 'leccion' && useHearts && heartsNow(getState()).n <= 0) setPhase('nohearts')
  }, [cfg.mode, useHearts])

  // botón «atrás» del móvil
  useEffect(() => {
    if (phase !== 'play') return
    if (history.state?.session !== true) history.pushState({ session: true }, '')
    const onPop = () => {
      if (!location.hash.startsWith('#/sesion')) return
      history.pushState({ session: true }, '')
      setAsking(true)
    }
    addEventListener('popstate', onPop)
    return () => removeEventListener('popstate', onPop)
  }, [phase])

  const finish = useCallback(() => {
    const total = ok + ko
    const acc = total ? ok / total : 1
    const perfect = ko === 0
    let gemsWon = 0
    if (cfg.mode === 'leccion') gemsWon = REWARDS.lesson + (perfect ? REWARDS.perfect : 0)
    const xp = 10 + ok + (perfect ? 5 : 0) + (cfg.mode === 'examen' || cfg.mode === 'salto' ? 10 : 0)
    const topicIds = [...new Set(cfg.steps.flatMap(st => (st.kind === 'ex' ? exerciseTerms(st.ex) : [st.termId])).map(id => getRef(id)!.topic.id))]
    actions.finish(
      {
        mode: cfg.mode === 'leccion' ? 'leccion' : cfg.mode === 'practica' ? 'fallos' : 'examen', label: cfg.title, total, ok, points: ok * 10, ms: Date.now() - started.current, bestCombo: best, xp,
        byTopic: Object.fromEntries(topicIds.map(t => [t, [ok, total] as [number, number]])), byType: {}, wrong: [...wrongIds.current],
      },
      { lessonId: cfg.lessonId, complete: cfg.mode === 'leccion', gems: gemsWon },
    )
    if (cfg.mode === 'practica') actions.gainHearts(1)
    if (cfg.topicId && cfg.mode === 'examen' && acc >= 0.8) actions.mark(`examen-${cfg.topicId}`, REWARDS.exam)
    if (cfg.topicId && cfg.mode === 'salto') actions.mark(`salto-${cfg.topicId}`, REWARDS.jump)
    if (cfg.mode === 'examen' && acc >= 0.8) gemsWon += REWARDS.exam
    if (cfg.mode === 'salto') gemsWon += REWARDS.jump
    const now = streak(getState())
    setSummary({ xp, gems: gemsWon, acc, ms: Date.now() - started.current, streak: now.current, newStreak: streakBefore.current >= 0 && now.today })
    play('win')
    setPhase('done')
  }, [ok, ko, best, cfg])

  const check = useCallback((forced?: { v: unknown }) => {
    if (!step || step.kind !== 'ex' || result) return
    const ex = step.ex
    const a = forced ? forced.v : answer
    let r: Result
    switch (ex.kind) {
      case 'mc': case 'listen': r = { correct: a === ex.answerId }; break
      case 'vf': r = { correct: a === ex.truth }; break
      case 'tiles': r = { correct: tilesCorrect(ex, Array.isArray(a) ? a : []) }; break
      case 'write': {
        const m = matchAnswer(typeof a === 'string' && a !== '__skip' ? a : '', ex.accepted, ex.rivals)
        r = { correct: m !== 'no', typo: m === 'typo' }
        break
      }
      case 'match': r = a as Result
    }
    for (const id of exerciseTerms(ex)) {
      const good = r.wrongTerms ? !r.wrongTerms.includes(id) : r.correct
      actions.answer(id, good, ex.kind === 'write')
      if (!good) wrongIds.current.add(id)
    }
    setResult(r)
    play(r.correct ? 'ok' : 'ko')
    if (r.correct) {
      setOk(n => n + 1)
      setCombo(c => { setBest(b => Math.max(b, c + 1)); return c + 1 })
    } else {
      setKo(n => n + 1)
      setCombo(0)
      if (cfg.mode === 'salto') setLives(l => l - 1)
      else if (useHearts) actions.loseHeart()
      // se vuelve a preguntar al final, de otra forma
      const key = exerciseTerms(ex).join()
      if (!retried.current.has(key) && cfg.mode !== 'salto') {
        retried.current.add(key)
        setSteps(list => [...list, { kind: 'ex', ex: retryFor(ex, Math.random), retry: true }])
      }
    }
  }, [step, result, answer, cfg.mode, useHearts])

  const next = useCallback(() => {
    if (step?.kind === 'teach') actions.introduce([step.termId])
    const outOfLives = cfg.mode === 'salto' ? lives <= 0 : useHearts && heartsNow(getState()).n <= 0
    setAnswer(null)
    setResult(null)
    if (outOfLives && result && !result.correct) return setPhase(cfg.mode === 'salto' ? 'failed' : 'nohearts')
    if (i + 1 >= steps.length) return finish()
    setI(i + 1)
  }, [step, i, steps.length, finish, cfg.mode, lives, useHearts, result])

  // Intro para comprobar/continuar
  useEffect(() => {
    if (phase !== 'play' || asking) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat) return
      if (e.target instanceof HTMLInputElement && !result) return
      e.preventDefault()
      if (step?.kind === 'teach' || result) next()
      else if (answer !== null) check()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [phase, asking, step, result, answer, next, check])

  if (phase === 'nohearts') return <NoHearts onRefill={() => { if (actions.buy('refill')) setPhase('play') }} back={cfg.back} />
  if (phase === 'failed') return <End title="No ha podido ser" text="Te has quedado sin vidas en la prueba. Puedes avanzar por la ruta normal o intentarlo otra vez más tarde." pose="sad" onGo={() => replace(cfg.back)} />
  if (phase === 'done' && summary) return <Done cfg={cfg} sum={summary} onContinue={() => (summary.newStreak ? setPhase('streak') : replace(cfg.back))} />
  if (phase === 'streak' && summary) return <StreakScreen n={summary.streak} onGo={() => replace(cfg.back)} />
  if (!step) return null

  const answered = !!result
  const canCheck = step.kind === 'ex' && answer !== null && !(Array.isArray(answer) && answer.length === 0) && !(typeof answer === 'string' && !answer.trim())
  return (
    <div className="lesson">
      <header className="l-top">
        <button type="button" className="iconbtn" aria-label="Salir" onClick={() => setAsking(true)}><Icon name="x" /></button>
        <div className="l-bar" role="progressbar" aria-label="Avance de la lección" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
          <i style={{ width: `${Math.max(4, progress * 100)}%` }} />
          {combo >= 3 && <b className="l-combo">{combo} seguidas</b>}
        </div>
        {cfg.mode === 'practica' || (!useHearts && cfg.mode !== 'salto') ? (
          <span className="l-hearts inf" aria-label="Vidas ilimitadas"><Icon name="heart" />∞</span>
        ) : (
          <span className={`l-hearts ${hearts <= 1 ? 'low' : ''}`} aria-label={`${hearts} vidas`}><Icon name="heart" />{hearts}</span>
        )}
      </header>

      <div className="l-body" key={i}>
        {step.kind === 'teach' ? <Teach termId={step.termId} /> : (
          <>
            {step.retry && <p className="l-retry"><Icon name="target" /> Error anterior</p>}
            <ExerciseView ex={step.ex} answer={answer} setAnswer={setAnswer} result={result} onPairs={r => check({ v: r })} />
          </>
        )}
      </div>

      <footer className={`l-foot ${result ? (result.correct ? 'good' : 'bad') : ''}`}>
        {result && step.kind === 'ex' && (
          <div className="l-msg" role="status">
            <h2><Icon name={result.correct ? 'check' : 'x'} />{result.correct ? (result.typo ? 'Correcto, pero revisa cómo se escribe:' : pickOne(PRAISE)) : pickOne(SORRY)}</h2>
            {(!result.correct || result.typo) && step.ex.kind !== 'match' && <p className="l-answer">{correctText(step.ex)}</p>}
            {!result.correct && <p className="l-why">{explain(step.ex)}</p>}
          </div>
        )}
        <div className="l-actions">
          {step.kind === 'ex' && !answered && step.ex.kind !== 'match' && (
            <Btn kind="ghost" onClick={() => check({ v: '__skip' })}>No lo sé</Btn>
          )}
          {step.kind === 'teach' ? (
            <Btn kind="sun" className="l-check" onClick={next}>Continuar</Btn>
          ) : answered ? (
            <Btn kind="sun" className="l-check" onClick={next} autoFocus>Continuar</Btn>
          ) : step.ex.kind !== 'match' ? (
            <Btn kind="sun" className="l-check" disabled={!canCheck} onClick={() => check()}>Comprobar</Btn>
          ) : null}
        </div>
      </footer>

      {asking && (
        <div className="sheet-back" onClick={() => setAsking(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label="¿Salir?" onClick={e => e.stopPropagation()}>
            <Mascot pose="sad" className="sheet-mascot" />
            <h2>¡Espera! Si sales ahora perderás el avance de esta lección.</h2>
            <Btn kind="sun" wide onClick={() => setAsking(false)} autoFocus>Seguir aprendiendo</Btn>
            <Btn kind="ghost" wide onClick={() => replace(cfg.back)}>Salir</Btn>
          </div>
        </div>
      )}
    </div>
  )
}

/* ---------- pantallas ---------- */

function Teach({ termId }: { termId: string }) {
  const t = getTerm(termId)!
  useEffect(() => {
    play('flip')
  }, [])
  return (
    <div className="teach">
      <p className="l-new"><Icon name="star" /> Término nuevo</p>
      <div className="teach-head">
        <Mascot pose="think" className="teach-mascot" />
        <div className="bubble">
          <h1>{t.t}</h1>
          {t.en && <span className="en" lang="en">{t.en}</span>}
          {canSpeak && <button type="button" className="iconbtn" aria-label="Escuchar" onClick={() => speak(t.en ?? t.t)}><Icon name="sound" /></button>}
        </div>
      </div>
      <div className="tonto"><h3>Para tontos</h3><p>{t.tonto}</p></div>
      <p className="teach-def">{t.def}</p>
      <p className="muted"><b>Ejemplo:</b> {t.ej}</p>
    </div>
  )
}

function ExerciseView({ ex, answer, setAnswer, result, onPairs }: { ex: Exercise; answer: unknown; setAnswer: (a: unknown) => void; result: Result | null; onPairs: (r: Result) => void }) {
  const done = !!result
  switch (ex.kind) {
    case 'mc': return <Choice ex={ex} answer={answer} setAnswer={setAnswer} done={done} />
    case 'listen': return <Listen ex={ex} answer={answer} setAnswer={setAnswer} done={done} />
    case 'vf': return <TrueFalse ex={ex} answer={answer} setAnswer={setAnswer} done={done} />
    case 'tiles': return <Tiles ex={ex} answer={answer} setAnswer={setAnswer} done={done} />
    case 'write': return <Write ex={ex} answer={answer} setAnswer={setAnswer} done={done} result={result} />
    case 'match': return <Pairs ex={ex} onComplete={onPairs} done={done} />
  }
}

function useNumberKeys(active: boolean, n: number, pick: (i: number) => void) {
  const ref = useRef(pick)
  ref.current = pick
  useEffect(() => {
    if (!active) return
    const h = (e: KeyboardEvent) => {
      const k = Number(e.key)
      if (k >= 1 && k <= n && !(e.target instanceof HTMLInputElement)) ref.current(k - 1)
    }
    addEventListener('keydown', h)
    return () => removeEventListener('keydown', h)
  }, [active, n])
}

function Options({ options, answer, answerId, setAnswer, done }: { options: { id: string; text: string }[]; answer: unknown; answerId: string; setAnswer: (a: unknown) => void; done: boolean }) {
  useNumberKeys(!done, options.length, k => setAnswer(options[k].id))
  return (
    <div className="l-options">
      {options.map((o, k) => {
        const cls = done ? (o.id === answerId ? 'good' : answer === o.id ? 'bad' : 'dim') : answer === o.id ? 'sel' : ''
        return (
          <button key={o.id} type="button" className={`l-opt ${cls}`} disabled={done} aria-pressed={answer === o.id} onClick={() => setAnswer(o.id)}>
            <kbd>{k + 1}</kbd><span>{o.text}</span>
          </button>
        )
      })}
    </div>
  )
}

function Choice({ ex, answer, setAnswer, done }: { ex: McQuestion; answer: unknown; setAnswer: (a: unknown) => void; done: boolean }) {
  const pose = ex.variant === 'quees' ? 'think' : 'idle'
  return (
    <>
      <h2 className="l-q">{ex.label}</h2>
      <div className="l-say">
        <Mascot pose={pose} className="say-mascot" />
        <p className={`bubble ${ex.variant === 'quees' ? 'big' : ''}`}>{ex.prompt}</p>
      </div>
      <Options options={ex.options} answer={answer} answerId={ex.answerId} setAnswer={setAnswer} done={done} />
    </>
  )
}

function Listen({ ex, answer, setAnswer, done }: { ex: ListenQuestion; answer: unknown; setAnswer: (a: unknown) => void; done: boolean }) {
  useEffect(() => {
    const t = setTimeout(() => speak(ex.say), 300)
    return () => clearTimeout(t)
  }, [ex.say])
  return (
    <>
      <h2 className="l-q">{ex.label}</h2>
      <div className="listen-row">
        <button type="button" className="listen-btn" onClick={() => speak(ex.say)} aria-label="Escuchar otra vez"><Icon name="sound" /></button>
        <p className="muted">Se pronuncia en inglés, como lo oirás en vídeos y documentación.</p>
      </div>
      <Options options={ex.options} answer={answer} answerId={ex.answerId} setAnswer={setAnswer} done={done} />
    </>
  )
}

function TrueFalse({ ex, answer, setAnswer, done }: { ex: VfQuestion; answer: unknown; setAnswer: (a: unknown) => void; done: boolean }) {
  useEffect(() => {
    if (done) return
    const h = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'v') setAnswer(true)
      if (e.key.toLowerCase() === 'f') setAnswer(false)
    }
    addEventListener('keydown', h)
    return () => removeEventListener('keydown', h)
  }, [done, setAnswer])
  return (
    <>
      <h2 className="l-q">¿Verdadero o falso?</h2>
      <div className="l-say">
        <Mascot pose="think" className="say-mascot" />
        <p className="bubble"><b>{getTerm(ex.termId)!.t}:</b> {ex.prompt}</p>
      </div>
      <div className="l-options two">
        {[true, false].map(v => {
          const cls = done ? (v === ex.truth ? 'good' : answer === v ? 'bad' : 'dim') : answer === v ? 'sel' : ''
          return <button key={String(v)} type="button" className={`l-opt big ${cls}`} disabled={done} aria-pressed={answer === v} onClick={() => setAnswer(v)}><span>{v ? 'Verdadero' : 'Falso'}</span></button>
        })}
      </div>
    </>
  )
}

function Tiles({ ex, answer, setAnswer, done }: { ex: TilesQuestion; answer: unknown; setAnswer: (a: unknown) => void; done: boolean }) {
  const [picked, setPicked] = useState<number[]>([])
  const text = (id: number) => ex.tiles.find(t => t.id === id)!.text
  const set = (p: number[]) => {
    setPicked(p)
    setAnswer(p.length ? p.map(text) : null)
  }
  useEffect(() => {
    if (answer === '__skip') setPicked([])
  }, [answer])
  return (
    <>
      <h2 className="l-q">{ex.label}</h2>
      <div className="l-say">
        <Mascot pose="idle" className="say-mascot" />
        <p className="bubble big">{ex.prompt}</p>
      </div>
      <div className="tile-line" aria-label="Tu respuesta">
        {picked.map(id => <button key={id} type="button" className="tile" disabled={done} onClick={() => set(picked.filter(x => x !== id))}>{text(id)}</button>)}
      </div>
      <div className="tile-bank" aria-label="Palabras disponibles">
        {ex.tiles.map(t => (
          <button key={t.id} type="button" className={`tile ${picked.includes(t.id) ? 'ghost' : ''}`} disabled={done || picked.includes(t.id)} onClick={() => set([...picked, t.id])}>{t.text}</button>
        ))}
      </div>
    </>
  )
}

function Write({ ex, answer, setAnswer, done, result }: { ex: WriteQuestion; answer: unknown; setAnswer: (a: unknown) => void; done: boolean; result: Result | null }) {
  const [hint, setHint] = useState(false)
  return (
    <>
      <h2 className="l-q">Escribe el término</h2>
      <div className="l-say">
        <Mascot pose="think" className="say-mascot" />
        <p className="bubble">{ex.prompt}</p>
      </div>
      <input
        className={`l-input ${done ? (result?.correct ? 'good' : 'bad') : ''}`} value={String(answer === '__skip' ? '' : (answer ?? ''))} onChange={e => setAnswer(e.target.value)}
        disabled={done} autoFocus placeholder="En español o en inglés" aria-label="Tu respuesta" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} enterKeyHint="done"
      />
      {!done && (hint ? <p className="hint">{ex.hint}</p> : <Btn kind="ghost" icon="bulb" onClick={() => setHint(true)}>Pista</Btn>)}
    </>
  )
}

function Pairs({ ex, onComplete, done }: { ex: MatchQuestion; onComplete: (r: Result) => void; done: boolean }) {
  const [sel, setSel] = useState<string | null>(null)
  const [ok, setOk] = useState<string[]>([])
  const [bad, setBad] = useState<string[]>([])
  const [shake, setShake] = useState<string | null>(null)
  const right = useMemo(() => ex.right, [ex])
  const pick = (id: string) => {
    if (!sel || done) return
    if (sel === id) {
      const n = [...ok, id]
      setOk(n)
      setSel(null)
      play('flip')
      if (n.length === ex.termIds.length) {
        const wrongTerms = [...new Set(bad)]
        onComplete({ correct: wrongTerms.length === 0, wrongTerms })
      }
    } else {
      setBad([...bad, sel])
      setShake(id)
      setTimeout(() => setShake(null), 400)
    }
  }
  return (
    <>
      <h2 className="l-q">Toca las parejas</h2>
      <div className="match">
        <div>{ex.left.map(o => <button key={o.id} type="button" className={`l-opt ${sel === o.id ? 'sel' : ''} ${ok.includes(o.id) ? 'done' : ''}`} disabled={done || ok.includes(o.id)} onClick={() => setSel(o.id)}><span>{o.text}</span></button>)}</div>
        <div>{right.map(o => <button key={o.id} type="button" className={`l-opt thin ${ok.includes(o.id) ? 'done' : ''} ${shake === o.id ? 'shake' : ''}`} disabled={done || ok.includes(o.id)} onClick={() => pick(o.id)}><span>{o.text}</span></button>)}</div>
      </div>
    </>
  )
}

function Done({ cfg, sum, onContinue }: { cfg: SessionCfg; sum: { xp: number; gems: number; acc: number; ms: number }; onContinue: () => void }) {
  const title = cfg.mode === 'salto' ? '¡Isla desbloqueada!' : cfg.mode === 'examen' ? (sum.acc >= 0.8 ? '¡Examen superado!' : 'Examen terminado') : cfg.mode === 'practica' ? '¡Práctica completada!' : '¡Lección completada!'
  return (
    <div className="l-end">
      <Shards />
      <Mascot pose="happy" className="end-mascot" />
      <h1>{title}</h1>
      {cfg.mode === 'practica' && <p className="muted">Has recuperado una vida.</p>}
      <div className="end-tiles">
        <div className="end-tile xp"><span>XP total</span><b><Icon name="bolt" />{sum.xp}</b></div>
        <div className="end-tile acc"><span>{sum.acc >= 0.9 ? 'Increíble' : sum.acc >= 0.7 ? 'Bien' : 'Precisión'}</span><b><Icon name="target" />{Math.round(sum.acc * 100)} %</b></div>
        <div className="end-tile time"><span>Tiempo</span><b><Icon name="clock" />{fmtDuration(sum.ms)}</b></div>
      </div>
      {sum.gems > 0 && <p className="end-gems"><Icon name="gem" /> +{sum.gems} gemas</p>}
      <Btn kind="sun" wide onClick={onContinue} autoFocus>Continuar</Btn>
    </div>
  )
}

function StreakScreen({ n, onGo }: { n: number; onGo: () => void }) {
  const s = useApp()
  const today = dayKey()
  const days = Array.from({ length: 7 }, (_, k) => {
    const d = new Date()
    d.setDate(d.getDate() - 6 + k)
    const key = dayKey(d)
    return { label: d.toLocaleDateString('es-ES', { weekday: 'narrow' }), on: dayTotals(s, key).xp > 0, today: key === today }
  })
  useEffect(() => play('win'), [])
  return (
    <div className="l-end streak-end">
      <div className="big-flame"><Icon name="flame" /><b>{n}</b></div>
      <h1>{n === 1 ? '¡Empiezas una racha!' : `¡${n} días de racha!`}</h1>
      <p className="muted">Vuelve mañana para que siga creciendo.</p>
      <ol className="week">{days.map((d, k) => <li key={k} className={`${d.on ? 'on' : ''} ${d.today ? 'today' : ''}`}><span>{d.label}</span><i><Icon name={d.on ? 'check' : 'flame'} /></i></li>)}</ol>
      <Btn kind="sun" wide onClick={onGo} autoFocus>Continuar</Btn>
    </div>
  )
}

function End({ title, text, pose, onGo }: { title: string; text: string; pose: 'sad' | 'happy'; onGo: () => void }) {
  return (
    <div className="l-end">
      <Mascot pose={pose} className="end-mascot" />
      <h1>{title}</h1>
      <p className="muted">{text}</p>
      <Btn kind="sun" wide onClick={onGo} autoFocus>Continuar</Btn>
    </div>
  )
}

function NoHearts({ onRefill, back }: { onRefill: () => void; back: string }) {
  const s = useApp()
  const h = heartsNow(s)
  const g = gems(s)
  const mins = Math.ceil(h.nextIn / 60000)
  return (
    <div className="l-end">
      <Mascot pose="sad" className="end-mascot" />
      <h1>Te has quedado sin vidas</h1>
      <p className="muted">La próxima vida llega en {mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${mins} min`}. Mientras, puedes practicar: cada práctica te devuelve una.</p>
      <div className="hearts-row" aria-label={`${h.n} de ${MAX_HEARTS} vidas`}>{Array.from({ length: MAX_HEARTS }, (_, k) => <Icon key={k} name="heart" className={k < h.n ? 'on' : ''} />)}</div>
      <Btn kind="sun" wide icon="gem" disabled={g < PRICES.refill} onClick={onRefill}>Recargar vidas · {PRICES.refill} gemas (tienes {g})</Btn>
      <Btn wide icon="target" onClick={() => startPractice()}>Practicar para ganar una vida</Btn>
      <Btn kind="ghost" wide onClick={() => replace(back)}>Ahora no</Btn>
    </div>
  )
}

export function SessionPage() {
  const [cfg] = useState(currentSession)
  useEffect(() => {
    if (!cfg) replace('/')
    return () => clearSession()
  }, [cfg])
  return cfg ? <Session cfg={cfg} /> : null
}

