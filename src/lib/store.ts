import { useSyncExternalStore } from 'react'
import type { Session } from './quiz'
import { HISTORY_MAX, emptyState, merge, sanitize, type Attempt, type Stat, type State } from './state'

export * from './state'

/* ---------- local storage ---------- */

const K_STATE = 'prep.state'
const K_META = 'prep.meta'
const K_SESSION = 'prep.session'

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    return null
  }
}
function write(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage blocked: keep going in memory */
  }
}

const makeId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('')

let state: State = sanitize(read(K_STATE)) ?? emptyState()
const meta = { rev: 0, dirty: false, authed: false, ...(read(K_META) as object | null) }
let session: Session | null = (read(K_SESSION) as Session | null) ?? null

export type SyncStatus = 'checking' | 'login' | 'ok' | 'offline' | 'local'
let sync: SyncStatus = 'checking'

const listeners = new Set<() => void>()
const emit = () => listeners.forEach(l => l())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export const useAppState = () => useSyncExternalStore(subscribe, () => state)
export const useSession = () => useSyncExternalStore(subscribe, () => session)
export const useSync = () => useSyncExternalStore(subscribe, () => sync)
export const knownDevice = () => meta.authed

function setSync(s: SyncStatus) {
  if (s !== sync) {
    sync = s
    emit()
  }
}

function commit(next: State) {
  state = next
  write(K_STATE, state)
  meta.dirty = true
  write(K_META, meta)
  emit()
  schedulePush()
}

/* ---------- actions ---------- */

function withAnswer(s: State, id: string, correct: boolean): State {
  const p = s.stats[id] ?? { ok: 0, ko: 0, last: 0, u: 0 }
  const stat: Stat = { ok: p.ok + (correct ? 1 : 0), ko: p.ko + (correct ? 0 : 1), last: correct ? 1 : 0, u: Date.now() }
  return { ...s, stats: { ...s.stats, [id]: stat } }
}

export const actions = {
  start(s: Session) {
    session = s
    write(K_SESSION, session)
    emit()
  },
  update(patch: Partial<Session>) {
    if (!session) return
    session = { ...session, ...patch }
    write(K_SESSION, session)
    emit()
  },
  /** Records one answer in the per-question stats. */
  record(id: string, correct: boolean) {
    commit(withAnswer(state, id, correct))
  },
  /** Marks the session as finished (results screen) and saves the attempt. */
  finish(attempt: Omit<Attempt, 'id' | 'at'>, answers: [id: string, correct: boolean][] = []) {
    if (!session || session.finishedAt) return
    session = { ...session, finishedAt: Date.now() }
    write(K_SESSION, session)
    if (attempt.total === 0) return emit()
    let next = state
    for (const [id, ok] of answers) next = withAnswer(next, id, ok)
    commit({ ...next, history: [{ ...attempt, id: makeId(), at: Date.now() }, ...next.history].slice(0, HISTORY_MAX) })
  },
  close() {
    session = null
    write(K_SESSION, null)
    emit()
  },
  reset() {
    commit({ ...emptyState(), resetAt: Date.now() })
  },
}

/* ---------- server sync (optional: without server it works locally) ---------- */

let pushTimer: ReturnType<typeof setTimeout> | undefined
let busy = false

async function call(path: string, init?: RequestInit): Promise<{ status: number; data: any } | null> {
  try {
    const r = await fetch(path, { ...init, headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(10_000) })
    if (!(r.headers.get('content-type') ?? '').includes('application/json')) return { status: 0, data: null }
    return { status: r.status, data: await r.json() }
  } catch {
    return null
  }
}

function schedulePush() {
  if (sync !== 'ok' && sync !== 'offline') return
  clearTimeout(pushTimer)
  pushTimer = setTimeout(push, 1200)
}

function absorb(data: { rev: number; state: unknown }) {
  const remote = sanitize(data.state)
  meta.rev = data.rev
  if (remote) {
    state = merge(state, remote)
    write(K_STATE, state)
  } else meta.dirty = true // server has nothing (or the old app's data): upload ours
  write(K_META, meta)
  emit()
}

async function push(): Promise<void> {
  if (busy || !meta.dirty) return
  busy = true
  for (let attempt = 0; attempt < 4; attempt++) {
    const sent = state
    const r = await call('/api/progress', { method: 'PUT', body: JSON.stringify({ baseRev: meta.rev, state: sent }) })
    if (!r) { busy = false; return setSync('offline') }
    if (r.status === 401) { busy = false; return setSync('login') }
    if (r.status === 409) { absorb(r.data); continue }
    if (r.status === 200) {
      meta.rev = r.data.rev
      meta.dirty = sent !== state
      write(K_META, meta)
      busy = false
      setSync('ok')
      if (meta.dirty) schedulePush()
      return
    }
    break
  }
  busy = false
  setSync('offline')
}

async function pull(): Promise<void> {
  if (busy) return
  const r = await call('/api/progress')
  if (!r) return setSync('offline')
  if (r.status === 401) return setSync('login')
  if (r.status !== 200) return setSync(r.status === 0 ? 'local' : 'offline')
  if (r.data.rev !== meta.rev || !sanitize(r.data.state)) absorb(r.data)
  setSync('ok')
  if (meta.dirty) await push()
}

export async function startSync() {
  const r = await call('/api/session')
  if (!r) return setSync(meta.authed ? 'offline' : 'local')
  if (r.status !== 200 || r.data?.app !== 'polislas') return setSync(r.status >= 500 ? 'offline' : 'local')
  if (!r.data.ok) return setSync('login')
  meta.authed = true
  write(K_META, meta)
  await pull()
}

export async function login(password: string): Promise<string | null> {
  const r = await call('/api/login', { method: 'POST', body: JSON.stringify({ password }) })
  if (!r) return 'Cannot reach the server'
  if (r.status !== 200) return r.data?.error ?? 'Could not sign in'
  meta.authed = true
  write(K_META, meta)
  await pull()
  return null
}

addEventListener('online', () => { if (sync !== 'login') void startSync() })
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { if (sync === 'ok' || sync === 'offline') void pull() }
  else if (meta.dirty && sync === 'ok') void push()
})
