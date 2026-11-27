import { useEffect, useState } from 'react'
import { fmtWait, gems, heartsNow, MAX_HEARTS, PRICES, unlimited } from '../lib/economy'
import { dueIds, streak, weakIds } from '../lib/stats'
import { actions, useApp } from '../lib/store'
import { Mascot } from '../lowpoly/LowPoly'
import { startPractice } from '../ui/Session'
import { Btn, LinkBtn, Panel } from '../ui/bits'
import { Icon } from '../ui/Icon'
import { Page } from '../ui/Shell'

export function Practicar() {
  const s = useApp()
  const due = dueIds(s).length
  const weak = weakIds(s).length
  return (
    <Page title="Practicar" bare>
      <Panel as="div" className="practice-hero">
        <Mascot pose="think" className="hero-mascot" />
        <div>
          <h1>Practicar</h1>
          <p className="muted">Repasar lo aprendido no gasta vidas y cada práctica te devuelve una.</p>
        </div>
      </Panel>
      <div className="practice-grid">
        <button type="button" className="panel p-card main" onClick={startPractice}>
          <Icon name="target" />
          <b>Práctica rápida</b>
          <span>10 ejercicios con lo que más fallas y lo que toca repasar. +1 vida.</span>
        </button>
        <a className="panel p-card" href="#/repaso">
          <Icon name="cards" />
          <b>Tarjetas</b>
          <span>{due ? `${due} pendientes de repaso` : 'Al día. Puedes aprender nuevas.'}</span>
        </a>
        <a className="panel p-card" href="#/entrenar">
          <Icon name="clock" />
          <b>Tests con tiempo</b>
          <span>Examen, contrarreloj, tres vidas o a tu medida.</span>
        </a>
        <a className="panel p-card" href="#/confusiones">
          <Icon name="swords" />
          <b>Duelos</b>
          <span>Parejas de términos que se confunden.</span>
        </a>
        {weak > 0 && (
          <a className="panel p-card" href="#/repaso">
            <Icon name="warn" />
            <b>Tus errores</b>
            <span>{weak} términos que fallas a menudo.</span>
          </a>
        )}
      </div>
    </Page>
  )
}

export function Tienda() {
  const s = useApp()
  const g = gems(s)
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(t)
  }, [])
  const h = heartsNow(s, now)
  const st = streak(s)
  const [msg, setMsg] = useState('')
  return (
    <Page title="Tienda" bare>
      <Panel as="div" className="shop-head">
        <h1>Tienda</h1>
        <p className="gems-big"><Icon name="gem" /><b>{g}</b> gemas</p>
        <p className="muted small">Se ganan con lecciones (+10, +5 si no fallas), cofres, misiones y exámenes.</p>
      </Panel>
      <Panel as="div" className="shop-item">
        <span className="shop-icon hearts-icon"><Icon name="heart" /><b>{unlimited(s) ? '∞' : `${h.n}/${MAX_HEARTS}`}</b></span>
        <div>
          <b>Recargar vidas</b>
          <p className="muted small">{unlimited(s) ? 'Tienes las vidas desactivadas en Ajustes.' : h.n >= MAX_HEARTS ? 'Las tienes todas.' : `Siguiente vida en ${fmtWait(h.nextIn)}.`}</p>
        </div>
        <Btn kind="sun" icon="gem" disabled={g < PRICES.refill || h.n >= MAX_HEARTS || unlimited(s)} onClick={() => setMsg(actions.buy('refill') ? 'Vidas recargadas.' : '')}>{PRICES.refill}</Btn>
      </Panel>
      <Panel as="div" className="shop-item">
        <span className="shop-icon"><Icon name="shield" /></span>
        <div>
          <b>Protector de racha</b>
          <p className="muted small">Salva tu racha un día que no estudies. Tienes {st.shields} de 2.</p>
        </div>
        <Btn kind="sun" icon="gem" disabled={g < PRICES.freeze || st.shields >= 2} onClick={() => setMsg(actions.buy('freeze') ? 'Protector añadido.' : '')}>{PRICES.freeze}</Btn>
      </Panel>
      {msg && <p className="count" role="status">{msg}</p>}
      <p className="row center"><LinkBtn kind="ghost" to="/ajustes">Vidas ilimitadas y otros ajustes</LinkBtn></p>
    </Page>
  )
}
