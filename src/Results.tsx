import { useEffect } from 'react'
import { getQuestion } from './questions'
import { EXAM_MAX_MISTAKES, fmtTime, newSession, score, type Session } from './lib/quiz'
import { actions } from './lib/store'

export function Results({ session: s }: { session: Session }) {
  const sc = score(s)
  const exam = s.kind === 'exam'
  const answered = sc.total - sc.unanswered
  const total = exam ? sc.total : answered
  const pct = total ? Math.round((sc.ok / total) * 100) : 0
  const missed = s.ids
    .map((id, i) => ({ q: getQuestion(id), chosen: s.answers[i], n: i + 1 }))
    .filter(r => r.q && r.chosen !== 0 && (exam || r.chosen !== null))
  const mistakes = sc.total - sc.ok

  useEffect(() => { document.title = `Results · ${s.label}` }, [s.label])

  const again = () => {
    const qs = missed.map(r => r.q!)
    actions.close()
    actions.start(newSession('practice', 'Review mistakes', qs))
  }

  return (
    <div className="page">
      <section className={`card result ${exam ? (sc.passed ? 'pass' : 'fail') : ''}`}>
        <p className="muted">{s.label}</p>
        {exam && <p className="verdict">{sc.passed ? 'PASS' : 'FAIL'}</p>}
        <p className="big-score">{sc.ok} / {total}</p>
        <p className="muted">
          {pct}% correct · {fmtTime((s.finishedAt ?? Date.now()) - s.startedAt)}
          {exam && <> · {mistakes} mistake{mistakes === 1 ? '' : 's'} (max {EXAM_MAX_MISTAKES}){sc.unanswered > 0 && `, ${sc.unanswered} unanswered`}</>}
        </p>
        <div className="row2">
          <button className="btn primary" onClick={() => actions.close()}>Back to home</button>
          {missed.length > 0 && <button className="btn" onClick={again}>Practise the {missed.length} missed</button>}
        </div>
      </section>

      {missed.length > 0 && (
        <>
          <h2 className="section">Review</h2>
          <ol className="review">
            {missed.map(({ q, chosen, n }) => (
              <li key={q!.id} className="card">
                <p className="q-topic">Question {n}</p>
                <h3>{q!.q}</h3>
                {chosen === null
                  ? <p className="ans ko">Not answered</p>
                  : <p className="ans ko"><span>Your answer</span>{q!.options[chosen]}</p>}
                <p className="ans ok"><span>Correct answer</span>{q!.options[0]}</p>
                <p className="explain">{q!.x}</p>
                <div className="example"><span>Example</span>{q!.ex}</div>
              </li>
            ))}
          </ol>
        </>
      )}
      {missed.length === 0 && total > 0 && <p className="center muted">No mistakes. Well done!</p>}
    </div>
  )
}
