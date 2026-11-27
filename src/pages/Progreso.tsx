import { useState } from 'react'
import { getTerm, topics } from '../content'
import { achievements } from '../lib/achievements'
import { fmtDuration } from '../lib/dates'
import { startQuiz } from '../lib/play'
import { dayTotals, globalMastery, level, streak, topicMastery, totals } from '../lib/stats'
import { useApp } from '../lib/store'
import type { GameMode, HistoryEntry, QType } from '../lib/store-types'
import { Btn, Empty, LinkBtn, Meter, Panel } from '../ui/bits'
import { Bars, Heat, ScoreLine, stamp } from '../ui/charts'
import { Icon } from '../ui/Icon'
import { Page } from '../ui/Shell'

const MODE: Record<GameMode, string> = { test: 'Test', examen: 'Examen', contrarreloj: 'Contrarreloj', vidas: 'Tres vidas', fallos: 'Fallos', leccion: 'Lección', duelo: 'Duelo' }
const TYPE: Record<QType, string> = { mc: 'Opción múltiple', vf: 'Verdadero o falso', match: 'Emparejar', write: 'Escribir' }
type Tab = 'resumen' | 'historial' | 'logros'
const TABS: [Tab, string][] = [['resumen', 'Resumen'], ['historial', 'Historial'], ['logros', 'Logros']]

export function Progreso({ tab }: { tab: string }) {
  const s = useApp()
  const cur: Tab = TABS.some(([t]) => t === tab) ? (tab as Tab) : 'resumen'
  return (
    <Page title="Perfil" wide actions={<div className="row"><a className="btn btn-plain" href="#/tienda">Tienda</a><a className="btn btn-plain" href="#/ajustes">Ajustes</a></div>}>
      <nav className="tabs" aria-label="Secciones de progreso">
        {TABS.map(([id, label]) => (
          <a key={id} href={`#/progreso/${id}`} className={cur === id ? 'on' : ''} aria-current={cur === id ? 'page' : undefined}>
            {label}
            {id === 'historial' && <small>{s.history.length}</small>}
            {id === 'logros' && <small>{Object.keys(s.ach).length}/{achievements.length}</small>}
          </a>
        ))}
      </nav>
      {cur === 'resumen' && <Resumen />}
      {cur === 'historial' && <Historial />}
      {cur === 'logros' && <Logros />}
    </Page>
  )
}

const isTest = (h: HistoryEntry) => h.mode !== 'leccion' && h.mode !== 'duelo' && h.mode !== 'fallos'

function Resumen() {
  const s = useApp()
  const tot = totals(s)
  const lv = level(tot.xp)
  const st = streak(s)
  const all = globalMastery(s)
  const tests = s.history.filter(isTest)
  const acc = tot.ok + tot.ko ? tot.ok / (tot.ok + tot.ko) : 0
  const byType: Partial<Record<QType, [number, number]>> = {}
  for (const h of s.history)
    for (const [k, v] of Object.entries(h.byType) as [QType, [number, number]][]) {
      const t = (byType[k] ??= [0, 0])
      t[0] += v[0]
      t[1] += v[1]
    }
  const recent = tests.slice(0, 25).reverse()
  return (
    <div className="dash">
      <div className="tiles">
        <Panel as="div" className="tile"><span>Nivel</span><strong>{lv.n}</strong><small>{lv.rank} · {tot.xp} XP</small></Panel>
        <Panel as="div" className="tile"><span>Racha</span><strong>{st.current}</strong><small>Mejor: {st.best}{st.shields ? ` · ${st.shields} ${st.shields === 1 ? 'escudo' : 'escudos'}` : ''}</small></Panel>
        <Panel as="div" className="tile"><span>Aciertos</span><strong>{Math.round(acc * 100)} %</strong><small>{tot.ok} de {tot.ok + tot.ko} respuestas</small></Panel>
        <Panel as="div" className="tile"><span>Dominados</span><strong>{all.mastered}</strong><small>de {all.total} términos</small></Panel>
      </div>

      <Panel as="div" className="span2">
        <h2>Nota de tus últimos tests</h2>
        {recent.length ? <ScoreLine list={recent} /> : <Empty title="Aún no has hecho ningún test"><LinkBtn kind="sun" icon="bolt" to="/entrenar">Hacer el primero</LinkBtn></Empty>}
      </Panel>

      <Panel as="div">
        <h2>Dominio por isla</h2>
        <Bars
          label="Dominio por isla"
          rows={topics.map(t => {
            const m = topicMastery(s, t.id)
            return { id: t.id, label: t.name, value: m.pct, text: `${Math.round(m.pct * 100)} %`, detail: `${m.seen} descubiertos, ${m.solid} asentados y ${m.mastered} dominados de ${m.total}` }
          })}
        />
      </Panel>

      <Panel as="div">
        <h2>Aciertos por tipo de pregunta</h2>
        {Object.keys(byType).length ? (
          <Bars
            label="Aciertos por tipo de pregunta"
            rows={(Object.keys(TYPE) as QType[]).filter(k => byType[k]).map(k => {
              const [ok, n] = byType[k]!
              return { id: k, label: TYPE[k], value: ok / n, text: `${Math.round((ok / n) * 100)} %`, detail: `${ok} aciertos de ${n}` }
            })}
          />
        ) : (
          <p className="muted">Aparecerá cuando termines un test o una lección.</p>
        )}
        <dl className="records">
          <div><dt>Récord en Contrarreloj</dt><dd>{s.records.contrarreloj ? `${s.records.contrarreloj} pts` : 'sin jugar'}</dd></div>
          <div><dt>Récord en Tres vidas</dt><dd>{s.records.vidas ? `${s.records.vidas} aciertos` : 'sin jugar'}</dd></div>
          <div><dt>Más aciertos seguidos</dt><dd>{s.records.combo ?? 0}</dd></div>
        </dl>
      </Panel>

      <Panel as="div" className="span2">
        <h2>Días de estudio</h2>
        <Heat xp={d => dayTotals(s, d).xp} weeks={53} />
      </Panel>
    </div>
  )
}

function Historial() {
  const s = useApp()
  const [mode, setMode] = useState<GameMode | ''>('')
  const [show, setShow] = useState(30)
  const list = s.history.filter(h => !mode || h.mode === mode)
  if (!s.history.length)
    return <Panel as="div"><Empty title="Tu historial está vacío"><p>Cada test, lección o duelo que termines quedará guardado aquí con su puntuación.</p><LinkBtn kind="sun" icon="bolt" to="/entrenar">Hacer un test</LinkBtn></Empty></Panel>
  const modes = [...new Set(s.history.map(h => h.mode))]
  return (
    <>
      <div className="chips" role="group" aria-label="Filtrar por modo">
        <button type="button" className={`chip ${mode === '' ? 'on' : ''}`} aria-pressed={mode === ''} onClick={() => setMode('')}>Todo</button>
        {modes.map(m => <button key={m} type="button" className={`chip ${mode === m ? 'on' : ''}`} aria-pressed={mode === m} onClick={() => setMode(m)}>{MODE[m]}</button>)}
      </div>
      <ul className="history">
        {list.slice(0, show).map(h => {
          const pct = Math.round((h.ok / h.total) * 100)
          return (
            <li key={h.id}>
              <details className="panel">
                <summary>
                  <span className={`pct ${pct >= 70 ? 'good' : pct >= 50 ? 'mid' : 'bad'}`}>{pct}<small>%</small></span>
                  <span className="h-main"><b>{h.label}</b><small>{stamp(h.at)}</small></span>
                  <span className="h-facts"><span>{h.ok}/{h.total} aciertos</span><span>{h.points} pts</span><span>{fmtDuration(h.ms)}</span></span>
                </summary>
                <div className="h-body">
                  <p>Modo {MODE[h.mode].toLowerCase()} · mejor racha de {h.bestCombo} · +{h.xp} XP{h.ok > 0 || h.total ? ` · ${fmtDuration(h.ms / Math.max(1, h.total))} por pregunta` : ''}</p>
                  <ul className="bars">
                    {Object.entries(h.byTopic).map(([id, [ok, n]]) => <li key={id}><span>{topics.find(t => t.id === id)?.name ?? id}</span><Meter value={ok / n} label={id} /><b>{ok}/{n}</b></li>)}
                  </ul>
                  {h.wrong.length > 0 && (
                    <>
                      <p><b>Fallaste:</b></p>
                      <div className="chips">{h.wrong.filter(id => getTerm(id)).map(id => <a key={id} className="chip" href={`#/termino/${id}`}>{getTerm(id)!.t}</a>)}</div>
                      <Btn icon="target" onClick={() => startQuiz({ mode: 'fallos', label: 'Repetir fallos', topics: [], levels: [1, 2, 3], source: 'todos', types: ['mc', 'vf', 'write'], termIds: h.wrong, count: h.wrong.length, time: 'none', seconds: 0, feedback: true, back: '/progreso/historial' })}>Practicar estos fallos</Btn>
                    </>
                  )}
                </div>
              </details>
            </li>
          )
        })}
      </ul>
      {list.length > show && <p className="row center"><Btn onClick={() => setShow(show + 30)}>Ver más</Btn></p>}
    </>
  )
}

function Logros() {
  const s = useApp()
  return (
    <ul className="achs">
      {achievements.map(a => {
        const got = s.ach[a.id]
        const [n, goal] = a.at(s)
        return (
          <li key={a.id} className={`panel ${got ? 'got' : ''}`}>
            <span className="medal"><Icon name={a.icon} /></span>
            <div>
              <b>{a.name}</b>
              <p>{a.desc}</p>
              {got ? <small>Conseguido el {stamp(got)}</small> : <><Meter value={n / goal} label={a.name} /><small>{Math.min(n, goal)} de {goal}</small></>}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
