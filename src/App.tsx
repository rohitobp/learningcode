import { useEffect, useState } from 'react'
import { getQuestion, questions, topicQuestions, topics, type Question } from './questions'
import { Results } from './Results'
import { Quiz } from './Quiz'
import { EXAM_MAX_MISTAKES, EXAM_MINUTES, EXAM_SIZE, newSession, pickExam, shuffle } from './lib/quiz'
import { actions, knownDevice, login, useAppState, useSession, useSync, type State } from './lib/store'

const QUICK_SIZE = 20

export const mistakeIds = (s: State) => Object.entries(s.stats).filter(([id, st]) => st.last === 0 && getQuestion(id)).map(([id]) => id)

function startExam() {
  actions.start(newSession('exam', 'Mock exam', pickExam(questions)))
}
function startPractice(label: string, qs: Question[]) {
  if (qs.length) actions.start(newSession('practice', label, qs))
}

export function App() {
  const session = useSession()
  const sync = useSync()

  if (sync === 'checking' && !knownDevice()) return <div className="boot" role="status">Loading…</div>
  if (sync === 'login') return <Login />
  if (session?.finishedAt) return <Results session={session} />
  if (session) return <Quiz key={session.startedAt} session={session} />
  return <Home />
}

function Home() {
  const state = useAppState()
  const sync = useSync()
  const mistakes = mistakeIds(state)
  useEffect(() => { document.title = 'Interview Prep' }, [])

  return (
    <div className="page">
      <header className="top">
        <h1>Interview Prep</h1>
        <span className={`sync sync-${sync}`}>{{ ok: 'Saved', offline: 'Offline', local: 'This device', checking: '…', login: '' }[sync]}</span>
      </header>

      <section className="card exam-card">
        <h2>Mock exam</h2>
        <p className="muted">{EXAM_SIZE} questions from every topic · {EXAM_MINUTES} minutes · pass with {EXAM_MAX_MISTAKES} mistakes or fewer</p>
        <button className="btn primary big" onClick={startExam}>Start exam</button>
      </section>

      <div className="row2">
        <button className="btn" onClick={() => startPractice('Quick practice', shuffle(questions).slice(0, QUICK_SIZE))}>
          Quick practice<small>{QUICK_SIZE} random questions</small>
        </button>
        <button className="btn" disabled={!mistakes.length} onClick={() => startPractice('Review mistakes', mistakes.map(id => getQuestion(id)!))}>
          Review mistakes<small>{mistakes.length ? `${mistakes.length} to review` : 'No mistakes yet'}</small>
        </button>
      </div>

      <h2 className="section">Practise by topic</h2>
      <ul className="topics">
        {topics.map(t => {
          const qs = topicQuestions(t.id)
          const ok = qs.filter(q => state.stats[q.id]?.last === 1).length
          return (
            <li key={t.id}>
              <button onClick={() => startPractice(t.name, qs)}>
                <span className="t-name">{t.name}</span>
                <span className="t-blurb">{t.blurb}</span>
                <span className="t-score">{ok}/{qs.length}</span>
                <span className="bar" aria-hidden><i style={{ width: `${(ok / qs.length) * 100}%` }} /></span>
              </button>
            </li>
          )
        })}
      </ul>

      {state.history.length > 0 && (
        <>
          <h2 className="section">Recent results</h2>
          <ul className="history">
            {state.history.slice(0, 10).map(h => (
              <li key={h.id}>
                <span>{h.label}<small>{new Date(h.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small></span>
                <span className="h-score">{h.ok}/{h.total}</span>
                {h.passed !== undefined && <span className={`tag ${h.passed ? 'pass' : 'fail'}`}>{h.passed ? 'PASS' : 'FAIL'}</span>}
              </li>
            ))}
          </ul>
        </>
      )}

      <footer className="foot">
        <span>{questions.length} questions · {topics.length} topics</span>
        <button className="link" onClick={() => { if (confirm('Delete all your answers and results?')) actions.reset() }}>Reset progress</button>
      </footer>
    </div>
  )
}

function Login() {
  const [pw, setPw] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  return (
    <div className="page narrow">
      <form
        className="card login"
        onSubmit={async e => {
          e.preventDefault()
          setBusy(true)
          setError(await login(pw))
          setBusy(false)
        }}
      >
        <h1>Interview Prep</h1>
        <input type="text" name="username" value="polislas" autoComplete="username" readOnly hidden />
        <label htmlFor="pw">Password</label>
        <input id="pw" type="password" autoComplete="current-password" value={pw} onChange={e => setPw(e.target.value)} autoFocus required />
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary" disabled={busy || !pw}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  )
}
