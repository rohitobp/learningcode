import { useSyncExternalStore } from 'react'
import { checkAchievements, type Achievement } from './achievements'
import { dayKey } from './dates'
import { merge, sanitize, HISTORY_MAX } from './merge'
import { completedMissions, type Mission } from './missions'
import { newProgress, review, testAnswer, type Grade } from './srs'
import { level, totals } from './stats'
import { MAX_HEARTS, PRICES, gems, heartsNow, REGEN } from './economy'
import { emptyState, type AppState, type CounterKey, type HistoryEntry, type Settings, type TermProgress } from './store-types'

const K_STATE = 'polislas.state'
const K_META = 'polislas.meta'

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    return null
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* almacenamiento lleno o bloqueado: seguimos en memoria */
  }
}

interface Meta {
  device: string
  rev: number
  dirty: boolean
  /** este dispositivo ya entró alguna vez: permite usar la app sin conexión */
  authed: boolean
}

const makeId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('')

let state: AppState = sanitize(read(K_STATE)) ?? emptyState()
const meta: Meta = { device: makeId(), rev: 0, dirty: false, authed: false, ...(read(K_META) as Partial<Meta> | null) }
write(K_META, meta)

/** checking: preguntando · login: pide contraseña · ok: sincroniza · offline: sin conexión · local: no hay servidor */
export type SyncStatus = 'checking' | 'login' | 'ok' | 'saving' | 'offline' | 'local'
let sync: SyncStatus = 'checking'

export type Toast =
  | { id: string; kind: 'ach'; ach: Achievement }
  | { id: string; kind: 'mission'; mission: Mission }
  | { id: string; kind: 'level'; n: number; rank: string }
let toasts: Toast[] = []

const listeners = new Set<() => void>()
const emit = () => listeners.forEach(l => l())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export const getState = () => state
/** Ya entró antes en este dispositivo: se puede jugar mientras se comprueba la sesión. */
export const knownDevice = () => meta.authed
export const useApp = () => useSyncExternalStore(subscribe, () => state)
export const useSync = () => useSyncExternalStore(subscribe, () => sync)
export const useToasts = () => useSyncExternalStore(subscribe, () => toasts)
export const dismissToast = (id: string) => {
  toasts = toasts.filter(t => t.id !== id)
  emit()
}
const toast = (t: Toast) => {
  toasts = [...toasts.slice(-3), t]
}

function setSync(s: SyncStatus) {
  if (s !== sync) {
    sync = s
    emit()
  }
}

/* ---------- cambios ---------- */

function bump(s: AppState, inc: Partial<Record<CounterKey, number>>): AppState {
  const day = dayKey()
  const dev = s.days[meta.device] ?? {}
  const cur = { ...dev[day] }
  for (const [k, n] of Object.entries(inc) as [CounterKey, number][]) if (n) cur[k] = (cur[k] ?? 0) + n
  return { ...s, days: { ...s.days, [meta.device]: { ...dev, [day]: cur } } }
}

/** Premia misiones, logros y subidas de nivel que resulten de un cambio. */
function rewards(before: AppState, s: AppState): AppState {
  const day = dayKey()
  let next = s
  for (const m of completedMissions(next, day)) {
    next = bump({ ...next, missions: { ...next.missions, [day]: [...(next.missions[day] ?? []), m.id] } }, { xp: m.xp, gems: 5 })
    toast({ id: `m-${day}-${m.id}`, kind: 'mission', mission: m })
  }
  for (const a of checkAchievements(next)) {
    next = { ...next, ach: { ...next.ach, [a.id]: Date.now() } }
    toast({ id: `a-${a.id}`, kind: 'ach', ach: a })
  }
  const was = level(totals(before).xp)
  const now = level(totals(next).xp)
  if (now.n > was.n) toast({ id: `l-${now.n}`, kind: 'level', n: now.n, rank: now.rank })
  return next
}

function commit(next: AppState, withRewards = true) {
  state = withRewards ? rewards(state, next) : next
  write(K_STATE, state)
  meta.dirty = true
  write(K_META, meta)
  emit()
  schedulePush()
}

function patchTerm(s: AppState, id: string, fn: (p: TermProgress) => TermProgress): AppState {
  return { ...s, terms: { ...s.terms, [id]: fn(s.terms[id] ?? newProgress()) } }
}

export const actions = {
  /** Lección leída: entra en el repaso desde mañana. */
  introduce(ids: string[]) {
    const fresh = ids.filter(id => !state.terms[id]?.seen)
    if (!fresh.length) return
    let next = state
    for (const id of fresh) next = patchTerm(next, id, p => ({ ...p, u: Date.now(), seen: true, due: Date.now() + 8 * 36e5 }))
    commit(bump(next, { nuevas: fresh.length, xp: fresh.length * 2 }))
  },
  gradeCard(id: string, g: Grade) {
    const isNew = !state.terms[id]?.seen
    const next = patchTerm(state, id, p => review(p, g))
    commit(bump(next, { cards: 1, nuevas: isNew ? 1 : 0, xp: g === 'again' ? 1 : 2 }))
  },
  answer(id: string, correct: boolean, written = false) {
    const isNew = !state.terms[id]?.seen
    const next = patchTerm(state, id, p => testAnswer(p, correct))
    commit(bump(next, { ok: correct ? 1 : 0, ko: correct ? 0 : 1, written: correct && written ? 1 : 0, nuevas: isNew ? 1 : 0 }))
  },
  finish(entry: Omit<HistoryEntry, 'id' | 'at'>, opts: { lessonId?: string; complete?: boolean; gems?: number } = {}): HistoryEntry {
    const full: HistoryEntry = { ...entry, id: makeId(), at: Date.now() }
    let next: AppState = { ...state, history: [full, ...state.history].slice(0, HISTORY_MAX) }
    const pct = full.total ? full.ok / full.total : 0
    const perfect = full.total >= 5 && full.ok === full.total
    if (opts.lessonId) {
      const prev = next.lessons[opts.lessonId]
      const done = opts.complete ?? pct >= 0.7
      next = { ...next, lessons: { ...next.lessons, [opts.lessonId]: { best: Math.max(prev?.best ?? 0, pct), at: Date.now(), n: (prev?.n ?? 0) + (done ? 1 : 0) } } }
    }
    const rec = { ...next.records }
    const key = full.mode === 'vidas' ? ['vidas', full.ok] : full.mode === 'contrarreloj' ? ['contrarreloj', full.points] : null
    if (key) rec[key[0] as string] = Math.max(rec[key[0] as string] ?? 0, key[1] as number)
    rec.combo = Math.max(rec.combo ?? 0, full.bestCombo)
    next = { ...next, records: rec }
    commit(
      bump(next, {
        xp: full.xp,
        tests: full.mode === 'leccion' || full.mode === 'duelo' ? 0 : 1,
        lessons: full.mode === 'leccion' && (opts.complete ?? pct >= 0.7) ? 1 : 0,
        gems: opts.gems ?? 0,
        duels: full.mode === 'duelo' ? 1 : 0,
        perfect: perfect ? 1 : 0,
      }),
    )
    return full
  },
  /** Marca cofres abiertos, islas saltadas, exámenes y ascensos. */
  mark(key: string, gemsWon = 0) {
    if (state.lessons[key]) return
    commit(bump({ ...state, lessons: { ...state.lessons, [key]: { best: 1, at: Date.now(), n: 1 } } }, { gems: gemsWon }))
  },
  loseHeart() {
    if (!state.settings.hearts) return
    const now = Date.now()
    const cur = heartsNow(state, now)
    if (cur.n <= 0) return
    // si estaban llenas, el reloj de recuperación empieza ahora
    const at = cur.n >= MAX_HEARTS ? now : state.hearts.at + cur.regen * REGEN
    commit({ ...state, hearts: { n: cur.n - 1, at, u: now } }, false)
  },
  gainHearts(k: number) {
    const now = Date.now()
    const cur = heartsNow(state, now)
    const n = Math.min(MAX_HEARTS, cur.n + k)
    commit({ ...state, hearts: { n, at: n >= MAX_HEARTS ? now : state.hearts.at + cur.regen * REGEN, u: now } }, false)
  },
  buy(item: keyof typeof PRICES): boolean {
    if (gems(state) < PRICES[item]) return false
    if (item === 'refill') {
      const now = Date.now()
      commit(bump({ ...state, hearts: { n: MAX_HEARTS, at: now, u: now } }, { spent: PRICES.refill }), false)
    } else commit(bump(state, { spent: PRICES.freeze, freeze: 1 }), false)
    return true
  },
  /** Guarda récords que no vienen de un test (por ejemplo, la mejor liga). */
  record(key: string, value: number) {
    if ((state.records[key] ?? 0) >= value) return
    commit({ ...state, records: { ...state.records, [key]: value } })
  },
  toggleFav(id: string) {
    commit(patchTerm(state, id, p => ({ ...p, u: Date.now(), fav: !p.fav })))
  },
  setNote(id: string, note: string) {
    commit(patchTerm(state, id, p => ({ ...p, u: Date.now(), note: note || undefined })), false)
  },
  settings(patch: Partial<Settings>) {
    commit({ ...state, settings: { ...state.settings, ...patch, u: Date.now() } }, false)
  },
  reset() {
    commit({ ...emptyState(), resetAt: Date.now(), settings: { ...state.settings, u: Date.now() } }, false)
  },
  /** Restaura una copia: sustituye todo, también en los demás dispositivos. */
  restore(raw: unknown): boolean {
    const s = sanitize(raw)
    if (!s) return false
    commit({ ...s, resetAt: Date.now() }, false)
    return true
  },
}

/* ---------- sincronización con el servidor ---------- */

const PUSH_DELAY = 1500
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
  if (sync !== 'ok' && sync !== 'saving' && sync !== 'offline') return
  clearTimeout(pushTimer)
  pushTimer = setTimeout(push, PUSH_DELAY)
}

function absorb(data: { rev: number; state: unknown }) {
  const remote = sanitize(data.state)
  meta.rev = data.rev
  if (remote) {
    state = merge(state, remote)
    write(K_STATE, state)
  } else if (Object.keys(state.terms).length) meta.dirty = true
  write(K_META, meta)
  emit()
}

async function push(): Promise<void> {
  if (busy || !meta.dirty) return
  busy = true
  setSync('saving')
  for (let attempt = 0; attempt < 4; attempt++) {
    const sent = state
    const r = await call('/api/progress', { method: 'PUT', body: JSON.stringify({ baseRev: meta.rev, state: sent }) })
    if (!r) { busy = false; return setSync('offline') }
    if (r.status === 401) { busy = false; return setSync('login') }
    if (r.status === 409) { absorb(r.data); continue }
    if (r.status === 200) {
      meta.rev = r.data.rev
      meta.dirty = sent !== state // hubo cambios mientras se enviaba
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
  if (r.data.rev !== meta.rev || !r.data.state) absorb(r.data)
  setSync('ok')
  if (meta.dirty) await push()
}

export async function startSync() {
  const r = await call('/api/session')
  if (!r) return setSync(meta.authed ? 'offline' : navigator.onLine ? 'local' : 'offline')
  if (r.status !== 200 || r.data?.app !== 'polislas') return setSync(r.status >= 500 ? 'offline' : 'local')
  if (!r.data.ok) return setSync('login')
  meta.authed = true
  write(K_META, meta)
  await pull()
}

export async function login(password: string): Promise<string | null> {
  const r = await call('/api/login', { method: 'POST', body: JSON.stringify({ password }) })
  if (!r) return 'No hay conexión con el servidor'
  if (r.status !== 200) return r.data?.error ?? 'No se ha podido entrar'
  meta.authed = true
  write(K_META, meta)
  await pull()
  return null
}

/** Cierra la sesión y borra la copia de este dispositivo (lo guardado en el servidor sigue ahí). */
export async function logout(everywhere = false) {
  if (meta.dirty) await push()
  const r = await call(everywhere ? '/api/logout-all' : '/api/logout', { method: 'POST', body: '{}' })
  if (!r || r.status !== 200) return false
  if (meta.dirty) return false
  state = { ...emptyState(), settings: state.settings }
  meta.rev = 0
  meta.authed = false
  write(K_STATE, state)
  write(K_META, meta)
  // también se borra la copia sin conexión de la app
  try {
    for (const r of await navigator.serviceWorker?.getRegistrations() ?? []) await r.unregister()
    for (const k of await caches.keys()) await caches.delete(k)
  } catch {
    /* sin service worker */
  }
  location.replace('/')
  return true
}

export const syncNow = () => (sync === 'login' ? Promise.resolve() : startSync())

addEventListener('online', () => void syncNow())
addEventListener('offline', () => { if (sync === 'ok' || sync === 'saving') setSync('offline') })
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { if (sync === 'ok' || sync === 'offline') void pull() }
  else if (meta.dirty && sync === 'ok') void push()
})
setInterval(() => { if (sync === 'offline' && navigator.onLine && document.visibilityState === 'visible') void syncNow() }, 30_000)
