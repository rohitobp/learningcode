import { useEffect } from 'react'
import { usePath } from './lib/router'
import { knownDevice, useApp, useSync } from './lib/store'
import { Sea } from './lowpoly/LowPoly'
import { Ajustes } from './pages/Ajustes'
import { Confusiones, Isla, Leccion, Missing, Termino } from './pages/Aprender'
import { Entrenar, Jugar } from './pages/Entrenar'
import { Glosario } from './pages/Glosario'
import { Mapa } from './pages/Mapa'
import { Liga } from './pages/Liga'
import { Practicar, Tienda } from './pages/Practicar'
import { Ruta } from './pages/Ruta'
import { SessionPage } from './ui/Session'
import { Progreso } from './pages/Progreso'
import { Repaso } from './pages/Repaso'
import { Hud, Login, Toasts, UpdatePrompt } from './ui/Shell'

/** Aplica día/noche y animaciones al documento. */
function useTheme() {
  const { theme, motion } = useApp().settings
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const t = theme === 'auto' ? (mq.matches ? 'noche' : 'dia') : theme
      document.documentElement.dataset.theme = t
      document.documentElement.dataset.motion = motion
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'noche' ? '#0c2236' : '#2f8fa8')
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme, motion])
}

function View({ path }: { path: string }) {
  const [p, query] = path.split('?')
  const [a = '', b = ''] = p.split('/').slice(1)
  switch (a) {
    case '': return <Ruta />
    case 'mapa': return <Mapa />
    case 'sesion': return <SessionPage />
    case 'liga': return <Liga />
    case 'practicar': return <Practicar />
    case 'tienda': return <Tienda />
    case 'isla': return <Isla key={b} id={b} />
    case 'leccion': return <Leccion key={b} id={b} />
    case 'termino': return <Termino key={b} id={b} />
    case 'confusiones': return <Confusiones />
    case 'repaso': return <Repaso />
    case 'entrenar': return <Entrenar />
    case 'jugar': return <Jugar />
    case 'glosario': return <Glosario key={query} tema={new URLSearchParams(query).get('tema') ?? undefined} />
    case 'progreso': return <Progreso tab={b} />
    case 'ajustes': return <Ajustes />
    default: return <Missing />
  }
}

export function App() {
  useTheme()
  const path = usePath()
  const sync = useSync()
  // con llaves: en navegadores recientes scrollTo devuelve una promesa y React la tomaría por limpieza
  useEffect(() => { scrollTo(0, 0) }, [path])

  if (sync === 'checking' && !knownDevice()) return <><Sea /><div className="boot" role="status"><span className="sr">Cargando…</span></div></>
  if (sync === 'login') return <><Sea /><Login /></>
  const playing = path.startsWith('/jugar') || path.startsWith('/sesion')
  return (
    <>
      <Sea />
      <a className="skip" href="#main" onClick={e => { e.preventDefault(); document.getElementById('main')?.focus() }}>Saltar al contenido</a>
      <Hud path={path} />
      <main id="main" tabIndex={-1} className={playing ? 'playing' : ''}><View path={path} /></main>
      <Toasts />
      <UpdatePrompt />
    </>
  )
}
