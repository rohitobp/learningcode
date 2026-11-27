import { useEffect, useState, type ReactNode } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { gems, heartsNow, unlimited } from '../lib/economy'
import { dueIds, streak } from '../lib/stats'
import { dismissToast, login, useApp, useSync, useToasts, type SyncStatus } from '../lib/store'
import { LowPoly } from '../lowpoly/LowPoly'
import { boatScene } from '../lowpoly/islands'
import { Btn, Panel } from './bits'
import { Icon, type IconName } from './Icon'

const NAV: { to: string; label: string; icon: IconName; match: RegExp }[] = [
  { to: '/', label: 'Ruta', icon: 'map', match: /^\/($|isla|leccion|mapa)/ },
  { to: '/practicar', label: 'Practicar', icon: 'target', match: /^\/(practicar|repaso|entrenar|jugar|confusiones)/ },
  { to: '/liga', label: 'Liga', icon: 'trophy', match: /^\/liga/ },
  { to: '/glosario', label: 'Glosario', icon: 'book', match: /^\/(glosario|termino)/ },
  { to: '/progreso', label: 'Perfil', icon: 'chart', match: /^\/(progreso|ajustes|tienda)/ },
]

const SYNC: Record<SyncStatus, string> = {
  checking: 'Conectando…', login: 'Sin entrar', ok: 'Guardado en tu servidor', saving: 'Guardando…',
  offline: 'Sin conexión: se guardará al volver', local: 'Guardado solo en este dispositivo',
}

const boat = boatScene()

export function Hud({ path }: { path: string }) {
  const s = useApp()
  const sync = useSync()
  const st = streak(s)
  const due = dueIds(s).length
  const h = heartsNow(s)
  return (
    <header className="hud">
      <a className="brand" href="#/" aria-label="Polislas, ir al mapa">
        <LowPoly scene={boat} className="brand-boat" />
        <span>Polislas</span>
      </a>
      <nav className="dock" aria-label="Principal">
        {NAV.map(n => {
          const on = n.match.test(path)
          return (
            <a key={n.to} href={`#${n.to}`} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined}>
              <Icon name={n.icon} />
              <span>{n.label}</span>
              {n.to === '/practicar' && due > 0 && <b className="badge" aria-label={`${due} por repasar`}>{due}</b>}
            </a>
          )
        })}
      </nav>
      <div className="stats">
        <a href="#/progreso" className={`stat ${st.today ? 'on' : ''}`} title={`Racha: ${st.current} días${st.shields ? ` · ${st.shields} escudos` : ''}`}>
          <Icon name="flame" />
          <b>{st.current}</b>
          <span className="sr">días de racha</span>
        </a>
        <a className="stat gems" href="#/tienda" title="Gemas"><Icon name="gem" /><b>{gems(s)}</b><span className="sr">gemas</span></a>
        <a className={`stat hearts ${h.n <= 1 && !unlimited(s) ? 'low' : ''}`} href="#/tienda" title="Vidas"><Icon name="heart" /><b>{unlimited(s) ? '∞' : h.n}</b><span className="sr">vidas</span></a>
        <span className={`syncdot ${sync}`} role="img" aria-label={SYNC[sync]} title={SYNC[sync]}><Icon name="cloud" /></span>
        <a className="iconbtn" href="#/ajustes" aria-label="Ajustes" title="Ajustes"><Icon name="gear" /></a>
      </div>
    </header>
  )
}

export const syncText = (s: SyncStatus) => SYNC[s]

export function Toasts() {
  const list = useToasts()
  useEffect(() => {
    if (!list.length) return
    const t = setTimeout(() => dismissToast(list[0].id), list.length > 1 ? 2600 : 4200)
    return () => clearTimeout(t)
  }, [list])
  return (
    <div className="toasts" role="status" aria-live="polite">
      {list.map(t => (
        <button key={t.id} type="button" className={`toast ${t.kind}`} onClick={() => dismissToast(t.id)}>
          <Icon name={t.kind === 'ach' ? t.ach.icon : t.kind === 'mission' ? 'check' : 'gem'} />
          <span>
            <small>{t.kind === 'ach' ? 'Logro conseguido' : t.kind === 'mission' ? `Misión cumplida · +${t.mission.xp} XP` : 'Subes de nivel'}</small>
            <b>{t.kind === 'ach' ? t.ach.name : t.kind === 'mission' ? t.mission.text : `Nivel ${t.n} · ${t.rank}`}</b>
          </span>
        </button>
      ))}
    </div>
  )
}

export function UpdatePrompt() {
  const { needRefresh: [need, setNeed], updateServiceWorker } = useRegisterSW()
  if (!need) return null
  return (
    <div className="update" role="status">
      <span>Hay una versión nueva de Polislas.</span>
      <Btn kind="sun" onClick={() => void updateServiceWorker(true)}>Actualizar</Btn>
      <Btn kind="ghost" onClick={() => setNeed(false)}>Luego</Btn>
    </div>
  )
}

export function Login() {
  const [pw, setPw] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  return (
    <div className="login">
      <Panel as="div" className="login-card">
        <LowPoly scene={boat} className="login-boat" />
        <h1>Polislas</h1>
        <p>Escribe tu contraseña para cargar tu progreso. Este dispositivo la recordará.</p>
        <form
          onSubmit={async e => {
            e.preventDefault()
            setBusy(true)
            setError(await login(pw))
            setBusy(false)
          }}
        >
          <input type="text" name="username" value="polislas" autoComplete="username" readOnly hidden />
          <label htmlFor="pw">Contraseña</label>
          <input id="pw" type="password" autoComplete="current-password" value={pw} onChange={e => setPw(e.target.value)} autoFocus required aria-describedby={error ? 'pw-error' : undefined} />
          {error && <p id="pw-error" className="error" role="alert">{error}</p>}
          <Btn kind="sun" type="submit" wide disabled={busy || !pw}>{busy ? 'Entrando…' : 'Entrar'}</Btn>
        </form>
      </Panel>
    </div>
  )
}

export function Page({ title, intro, children, wide, actions, bare }: { title: string; intro?: ReactNode; children: ReactNode; wide?: boolean; actions?: ReactNode; bare?: boolean }) {
  useEffect(() => {
    document.title = `${title} · Polislas`
  }, [title])
  return (
    <div className={`page ${wide ? 'wide' : ''}`}>
      {!bare && (
        <div className="page-head">
          <div>
            <h1>{title}</h1>
            {intro && <p>{intro}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </div>
  )
}
