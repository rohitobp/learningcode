import { useEffect } from 'react'
import { DOWN, SIZE, TIER_COLORS, TIERS, UP, currentLeague } from '../lib/league'
import { actions, useApp } from '../lib/store'
import { Panel } from '../ui/bits'
import { Icon } from '../ui/Icon'
import { Page } from '../ui/Shell'

const left = (ms: number) => {
  const h = Math.floor(ms / 36e5)
  return h >= 24 ? `${Math.floor(h / 24)} días` : h >= 1 ? `${h} h` : `${Math.ceil(ms / 6e4)} min`
}

export function Liga() {
  const s = useApp()
  const L = currentLeague(s)
  useEffect(() => {
    if (L.best > 0) actions.record('liga', L.best)
  }, [L.best])
  return (
    <Page title={`Liga ${TIERS[L.tier]}`} bare>
      <Panel as="div" className="league-head">
        <ol className="tiers" aria-label="Ligas">
          {TIERS.map((t, i) => (
            <li key={t} className={i === L.tier ? 'on' : i < L.tier ? 'past' : ''} title={t} style={{ '--c': TIER_COLORS[i] } as React.CSSProperties}>
              <Icon name={i < L.tier ? 'check' : i === L.tier ? 'trophy' : 'lock'} />
            </li>
          ))}
        </ol>
        <h1>Liga {TIERS[L.tier]}</h1>
        <p className="muted">Los {UP} primeros suben de liga. Termina en {left(L.endsIn)}.</p>
        {L.last && <p className="small">{L.last.moved > 0 ? `La semana pasada quedaste ${L.last.rank}.º y subiste.` : L.last.moved < 0 ? `La semana pasada quedaste ${L.last.rank}.º y bajaste.` : `La semana pasada quedaste ${L.last.rank}.º.`}</p>}
        {L.xp === 0 && <p className="small">Gana XP esta semana para entrar en la clasificación.</p>}
      </Panel>
      <Panel as="div" className="league">
        <ol>
          {L.table.map((r, i) => (
            <li key={r.name + i} className={`${r.you ? 'you' : ''} ${i < UP ? 'up' : i >= SIZE - DOWN ? 'down' : ''}`}>
              <span className="pos">{i + 1}</span>
              <span className="ava" style={{ background: r.color }} aria-hidden="true">{r.name[0]}</span>
              <span className="who">{r.name}</span>
              <b>{r.xp} XP</b>
              {i === UP - 1 && <span className="zone up-zone">Zona de ascenso</span>}
              {i === SIZE - DOWN - 1 && <span className="zone down-zone">Zona de descenso</span>}
            </li>
          ))}
        </ol>
        <p className="muted small">Los rivales son simulados: compites contra ritmos de estudio realistas, no contra personas.</p>
      </Panel>
    </Page>
  )
}
