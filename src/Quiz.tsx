import { useEffect, useState } from 'react'
import { getQuestion, getTopic } from './questions'
import { fmtTime, score, type Session } from './lib/quiz'
import { actions } from './lib/store'

const LETTERS = ['A', 'B', 'C']

/** Saves stats (exams record at the end) and moves to the results screen. */
export function finishSession(s: Session) {
  const sc = score(s)
  // practice records each answer on the spot; exams record everything at the end
  const answers = s.kind === 'exam'
    ? s.ids.flatMap((id, i): [string, boolean][] => (s.answers[i] === null ? [] : [[id, s.answers[i] === 0]]))
    : []
  const answered = sc.total - sc.unanswered
  actions.finish({
    kind: s.kind,
    label: s.label,
    total: s.kind === 'exam' ? sc.total : answered,
    ok: sc.ok,
    ms: Date.now() - s.startedAt,
    passed: sc.passed,
  }, answers)
}

export function Quiz({ session: s }: { session: Session }) {
  const i = s.current
  const q = getQuestion(s.ids[i])
  const order = s.orders[i]
  const chosen = s.answers[i]
  const exam = s.kind === 'exam'
  const revealed = !exam && chosen !== null
  const last = i === s.ids.length - 1
  const answeredCount = s.answers.filter(a => a !== null).length
  const remaining = useRemaining(s)

  useEffect(() => { document.title = `${s.label} · ${i + 1}/${s.ids.length}` }, [s.label, i, s.ids.length])

  // time is up
  useEffect(() => { if (remaining !== null && remaining <= 0) finishSession(s) }, [remaining, s])

  const choose = (orig: number) => {
    if (revealed) return
    const answers = [...s.answers]
    answers[i] = orig
    actions.update({ answers })
    if (!exam) actions.record(s.ids[i], orig === 0)
  }
  const go = (n: number) => actions.update({ current: Math.max(0, Math.min(s.ids.length - 1, n)) })
  const next = () => (last ? finishExamOrPractice() : go(i + 1))

  function finishExamOrPractice() {
    if (exam) {
      const missing = s.ids.length - answeredCount
      if (missing && !confirm(`${missing} question${missing > 1 ? 's are' : ' is'} unanswered and will count as mistakes. Finish anyway?`)) return
    }
    finishSession(s)
  }
  function quit() {
    if (exam) { if (confirm('Quit the exam? It will not be saved.')) actions.close() }
    else if (answeredCount) finishSession(s)
    else actions.close()
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest('input, textarea')) return
      const k = e.key.toLowerCase()
      const pos = ['1', '2', '3'].indexOf(k) >= 0 ? ['1', '2', '3'].indexOf(k) : ['a', 'b', 'c'].indexOf(k)
      if (pos >= 0) { e.preventDefault(); choose(order[pos]) }
      else if (k === 'enter' && (exam || revealed) && !(e.target as HTMLElement).closest('button')) { e.preventDefault(); next() }
      else if (k === 'arrowright' && (exam || revealed)) next()
      else if (k === 'arrowleft' && exam) go(i - 1)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  if (!q) {
    // the question was removed from the bank: skip it
    return <div className="page"><p>Question not found.</p><button className="btn" onClick={() => actions.close()}>Back</button></div>
  }

  return (
    <div className="page quiz">
      <header className="quiz-top">
        <button className="link" onClick={quit}>{exam ? '✕ Quit' : '✕ End'}</button>
        <span className="q-count">Question {i + 1} / {s.ids.length}</span>
        {remaining !== null
          ? <span className={`timer ${remaining < 60_000 ? 'low' : ''}`} aria-label="Time left">{fmtTime(remaining)}</span>
          : <span className="q-live">{s.answers.filter(a => a === 0).length} ✓</span>}
      </header>
      <div className="progress" aria-hidden><i style={{ width: `${((exam ? answeredCount : i + (revealed ? 1 : 0)) / s.ids.length) * 100}%` }} /></div>

      <article className="card question">
        <p className="q-topic">{getTopic(q.topic)?.name}</p>
        <h2 className="q-text">{q.q}</h2>
        <ol className="options">
          {order.map((orig, pos) => {
            const cls = revealed
              ? orig === 0 ? 'correct' : orig === chosen ? 'wrong' : 'dim'
              : orig === chosen ? 'selected' : ''
            return (
              <li key={orig}>
                <button className={`option ${cls}`} onClick={() => choose(orig)} aria-pressed={orig === chosen} disabled={revealed && orig !== chosen && orig !== 0}>
                  <span className="letter">{LETTERS[pos]}</span>
                  <span>{q.options[orig]}</span>
                </button>
              </li>
            )
          })}
        </ol>

        {revealed && (
          <div className={`feedback ${chosen === 0 ? 'ok' : 'ko'}`} role="status">
            <strong>{chosen === 0 ? '✓ Correct' : '✗ Incorrect'}</strong>
            {chosen !== 0 && <p className="right-answer">Correct answer: <b>{q.options[0]}</b></p>}
            <p>{q.x}</p>
            <div className="example"><span>Example</span>{q.ex}</div>
          </div>
        )}
      </article>

      <div className="quiz-nav">
        {exam && <button className="btn" onClick={() => go(i - 1)} disabled={i === 0}>← Previous</button>}
        {(exam || revealed) && (
          <button className="btn primary" onClick={next} autoFocus={revealed}>
            {last ? (exam ? 'Finish exam' : 'See results') : 'Next →'}
          </button>
        )}
      </div>

      {exam && (
        <>
          <nav className="grid" aria-label="Questions">
            {s.ids.map((_, n) => (
              <button key={n} className={`${n === i ? 'cur' : ''} ${s.answers[n] !== null ? 'done' : ''}`} onClick={() => go(n)} aria-label={`Question ${n + 1}${s.answers[n] !== null ? ', answered' : ''}`}>
                {n + 1}
              </button>
            ))}
          </nav>
          {!last && <button className="link finish" onClick={finishExamOrPractice}>Finish exam now</button>}
        </>
      )}
      <p className="hint">Keys: 1 2 3 or A B C to answer · Enter for next</p>
    </div>
  )
}

function useRemaining(s: Session): number | null {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!s.limit) return
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [s.limit])
  return s.limit ? s.startedAt + s.limit - now : null
}
