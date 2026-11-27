import { useEffect, useState } from 'react'
import { topics, type TopicId } from '../content'
import { clearQuiz, currentQuiz, startQuiz } from '../lib/play'
import { poolFor, type QuizConfig, type Source } from '../lib/quiz'
import { replace } from '../lib/router'
import { useApp } from '../lib/store'
import type { QType } from '../lib/store-types'
import { Btn, Chips, LinkBtn, Panel } from '../ui/bits'
import { Icon, type IconName } from '../ui/Icon'
import { Quiz } from '../ui/Quiz'
import { Page } from '../ui/Shell'

const ALL = topics.map(t => t.id)
const TYPES: { id: QType; label: string }[] = [
  { id: 'mc', label: 'Opción múltiple' }, { id: 'vf', label: 'Verdadero o falso' }, { id: 'match', label: 'Emparejar' }, { id: 'write', label: 'Escribir el término' },
]
const base = { topics: ALL, levels: [1, 2, 3] as (1 | 2 | 3)[], source: 'todos' as Source, back: '/entrenar' }

interface Preset {
  name: string
  text: string
  icon: IconName
  cfg: QuizConfig
  record?: 'contrarreloj' | 'vidas'
}
const PRESETS: Preset[] = [
  { name: 'Rápido', text: '10 preguntas, 20 segundos cada una.', icon: 'bolt', cfg: { ...base, mode: 'test', label: 'Test rápido', types: ['mc', 'vf', 'match', 'write'], count: 10, time: 'perQ', seconds: 20, feedback: true } },
  { name: 'Examen', text: '20 preguntas en 10 minutos. Las soluciones, al final.', icon: 'clock', cfg: { ...base, mode: 'examen', label: 'Examen', types: ['mc', 'vf', 'match', 'write'], count: 20, time: 'total', seconds: 600, feedback: false } },
  { name: 'Contrarreloj', text: '60 segundos. Cada acierto suma 2 más.', icon: 'flame', record: 'contrarreloj', cfg: { ...base, mode: 'contrarreloj', label: 'Contrarreloj', types: ['mc', 'vf'], count: Infinity, time: 'total', seconds: 60, bonus: 2, feedback: true } },
  { name: 'Tres vidas', text: 'Sigue hasta fallar tres veces.', icon: 'heart', record: 'vidas', cfg: { ...base, mode: 'vidas', label: 'Tres vidas', types: ['mc', 'vf', 'write'], count: Infinity, time: 'perQ', seconds: 25, lives: 3, feedback: true } },
  { name: 'Duelo', text: '¿A o B? Parejas que se confunden, 12 segundos.', icon: 'swords', cfg: { ...base, mode: 'duelo', label: 'Duelo de conceptos', types: ['mc'], count: 12, time: 'perQ', seconds: 12, feedback: true } },
]

interface Custom {
  topics: TopicId[]
  levels: (1 | 2 | 3)[]
  source: Source
  types: QType[]
  count: number
  time: 'none' | 'perQ' | 'total'
  perQ: number
  total: number
  feedback: boolean
}
const DEFAULT: Custom = { topics: ALL, levels: [1, 2, 3], source: 'todos', types: ['mc', 'vf', 'match', 'write'], count: 10, time: 'perQ', perQ: 20, total: 5, feedback: true }

function readCustom(): Custom {
  try {
    const c = { ...DEFAULT, ...JSON.parse(localStorage.getItem('polislas.custom') ?? '{}') } as Custom
    return { ...c, topics: c.topics.filter(t => ALL.includes(t)) }
  } catch {
    return DEFAULT
  }
}

export function Entrenar() {
  const s = useApp()
  const [c, setC] = useState<Custom>(readCustom)
  const set = (p: Partial<Custom>) => {
    const next = { ...c, ...p }
    setC(next)
    try { localStorage.setItem('polislas.custom', JSON.stringify(next)) } catch { /* da igual */ }
  }
  const size = poolFor(c, s).length
  const problem = !c.topics.length ? 'Elige al menos un tema.' : !c.levels.length ? 'Elige al menos un nivel.' : !c.types.length ? 'Elige al menos un tipo de pregunta.' : size === 0 ? 'No hay términos con esos filtros.' : c.types.length === 1 && c.types[0] === 'match' && size < 4 ? 'Para emparejar hacen falta al menos 4 términos.' : null

  return (
    <Page title="Tests" intro="Elige un modo rápido o prepara el tuyo. Todo queda en tu historial." wide>
      <div className="presets">
        {PRESETS.map(p => (
          <button key={p.name} type="button" className="panel preset" onClick={() => startQuiz(p.cfg)}>
            <Icon name={p.icon} />
            <b>{p.name}</b>
            <span>{p.text}</span>
            {p.record && s.records[p.record] ? <em>Récord: {s.records[p.record]} {p.record === 'vidas' ? 'aciertos' : 'pts'}</em> : null}
          </button>
        ))}
      </div>

      <Panel as="div" className="custom">
        <h2>Test a tu medida</h2>
        <fieldset className="field">
          <legend>Temas <button type="button" className="linklike" onClick={() => set({ topics: c.topics.length === ALL.length ? [] : ALL })}>{c.topics.length === ALL.length ? 'Quitar todos' : 'Elegir todos'}</button></legend>
          <Chips label="Temas" multi value={c.topics} onChange={v => set({ topics: v })} options={topics.map(t => ({ id: t.id, label: t.name }))} />
        </fieldset>
        <div className="two-col">
          <fieldset className="field">
            <legend>Nivel</legend>
            <Chips label="Nivel" multi value={c.levels} onChange={v => set({ levels: v })} options={[{ id: 1, label: 'Básico' }, { id: 2, label: 'Medio' }, { id: 3, label: 'Avanzado' }]} />
          </fieldset>
          <fieldset className="field">
            <legend>Qué términos</legend>
            <Chips<Source> label="Qué términos" value={[c.source]} onChange={v => set({ source: v[0] })} options={[{ id: 'todos', label: 'Todos' }, { id: 'vistos', label: 'Ya vistos' }, { id: 'nuevos', label: 'Nuevos' }, { id: 'fallos', label: 'Mis fallos' }, { id: 'favoritos', label: 'Favoritos' }]} />
          </fieldset>
          <fieldset className="field">
            <legend>Tipo de pregunta</legend>
            <Chips label="Tipo de pregunta" multi value={c.types} onChange={v => set({ types: v })} options={TYPES} />
          </fieldset>
          <fieldset className="field">
            <legend>Cuántas preguntas</legend>
            <Chips label="Cuántas preguntas" value={[c.count]} onChange={v => set({ count: v[0] })} options={[5, 10, 20, 30, 50].map(n => ({ id: n, label: n }))} />
          </fieldset>
          <fieldset className="field">
            <legend>Tiempo</legend>
            <Chips<Custom['time']> label="Tiempo" value={[c.time]} onChange={v => set({ time: v[0] })} options={[{ id: 'none', label: 'Sin tiempo' }, { id: 'perQ', label: 'Por pregunta' }, { id: 'total', label: 'Tiempo total' }]} />
            {c.time === 'perQ' && <Chips label="Segundos por pregunta" value={[c.perQ]} onChange={v => set({ perQ: v[0] })} options={[10, 15, 20, 30, 45].map(n => ({ id: n, label: `${n} s` }))} />}
            {c.time === 'total' && <Chips label="Minutos en total" value={[c.total]} onChange={v => set({ total: v[0] })} options={[2, 5, 10, 15, 20].map(n => ({ id: n, label: `${n} min` }))} />}
            {c.time === 'perQ' && <p className="muted small">Escribir y emparejar tienen algo más de tiempo.</p>}
          </fieldset>
          <fieldset className="field">
            <legend>Soluciones</legend>
            <Chips label="Soluciones" value={[c.feedback ? 1 : 0]} onChange={v => set({ feedback: v[0] === 1 })} options={[{ id: 1, label: 'Tras cada pregunta' }, { id: 0, label: 'Al final' }]} />
          </fieldset>
        </div>
        <div className="row">
          <Btn
            kind="sun" icon="bolt" disabled={!!problem}
            onClick={() => startQuiz({ ...base, mode: 'test', label: 'Test a medida', topics: c.topics, levels: c.levels, source: c.source, types: c.types, count: c.count, time: c.time, seconds: c.time === 'perQ' ? c.perQ : c.time === 'total' ? c.total * 60 : 0, feedback: c.feedback })}
          >
            Empezar test
          </Btn>
          <span className="muted" role="status">{problem ?? `${size} ${size === 1 ? 'término' : 'términos'} en juego${size < c.count ? '; alguno se repetirá' : ''}`}</span>
        </div>
      </Panel>
      <p className="row center"><LinkBtn kind="ghost" icon="swords" to="/confusiones">Ver las parejas que se confunden</LinkBtn></p>
    </Page>
  )
}

export function Jugar() {
  const [cfg, setCfg] = useState(currentQuiz)
  const [run, setRun] = useState(0)
  useEffect(() => {
    if (!cfg) replace('/entrenar')
    else document.title = `${cfg.label} · Polislas`
  }, [cfg])
  // al salir se olvida: volver «atrás» no debe empezar otro test
  useEffect(() => clearQuiz, [])
  if (!cfg) return null
  return (
    <Quiz
      key={run} cfg={cfg}
      onRestart={c => {
        setCfg(c)
        setRun(r => r + 1)
        scrollTo(0, 0)
      }}
    />
  )
}
