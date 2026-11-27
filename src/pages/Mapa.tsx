import { useEffect } from 'react'
import { allTerms, topics, type TopicId } from '../content'
import { dayKey } from '../lib/dates'
import { missionsFor, pickOfDay } from '../lib/missions'
import { dayTotals, dueIds, globalMastery, islandStage, lessonStars, level, nextLesson, streak, topicMastery, totals, xpForLevel } from '../lib/stats'
import { useApp } from '../lib/store'
import { boatScene } from '../lowpoly/islands'
import { Island, LowPoly } from '../lowpoly/LowPoly'
import { LinkBtn, Meter, Panel } from '../ui/bits'
import { Icon } from '../ui/Icon'

// posición (%) de cada isla: ancho de escritorio y columna de móvil
const POS: Record<TopicId, { d: [number, number]; m: [number, number] }> = {
  prog: { d: [17, 15], m: [32, 7] },
  web: { d: [50, 20], m: [68, 21] },
  crea: { d: [83, 14], m: [32, 35] },
  uso: { d: [70, 51], m: [68, 49] },
  mates: { d: [31, 53], m: [32, 63] },
  sis: { d: [18, 86], m: [68, 77] },
  ciber: { d: [58, 87], m: [34, 91] },
}

const route = (k: 'd' | 'm') => topics.map((t, i) => `${i ? 'L' : 'M'}${POS[t.id][k].join(' ')}`).join(' ')
const boat = boatScene()

export function Mapa() {
  const s = useApp()
  useEffect(() => {
    document.title = 'Polislas'
  }, [])
  const day = dayKey()
  const today = dayTotals(s, day)
  const next = nextLesson(s)
  const due = dueIds(s).length
  const lv = level(totals(s).xp)
  const st = streak(s)
  const all = globalMastery(s)
  const word = pickOfDay(allTerms, day)
  const started = all.seen > 0
  const goal = s.settings.dailyXp

  return (
    <div className="home">
      <aside className="log" aria-label="Cuaderno de hoy">
        <Panel as="div" className="today">
          <h1>{started ? `Nivel ${lv.n}: ${lv.rank}` : '¡Todo el mundo a bordo!'}</h1>
          {started ? (
            <p>Llevas {all.seen} de {all.total} términos descubiertos y {all.mastered} dominados.</p>
          ) : (
            <p>Siete islas, {all.total} términos de IA y programación. Cada lección que superas hace crecer su isla.</p>
          )}
          {next && (
            <LinkBtn kind="sun" wide icon="right" to={`/leccion/${next.lesson.id}`}>
              {started ? 'Seguir' : 'Empezar'}: {next.lesson.title}
            </LinkBtn>
          )}
          {due > 0 && <LinkBtn wide icon="cards" to="/repaso">Repasar {due} {due === 1 ? 'tarjeta' : 'tarjetas'}</LinkBtn>}
          {!next && due === 0 && <LinkBtn kind="sun" wide icon="bolt" to="/entrenar">Hacer un test</LinkBtn>}
          <div className="goal">
            <div><span>Objetivo de hoy</span><b>{today.xp} / {goal} XP</b></div>
            <Meter value={today.xp / goal} label="Objetivo de hoy" className={today.xp >= goal ? 'done' : ''} />
          </div>
          <p className="muted small">Te faltan {xpForLevel(lv.n + 1) - totals(s).xp} XP para el nivel {lv.n + 1}. {st.current > 0 && !st.today ? `Haz algo hoy para no perder tu racha de ${st.current}.` : ''}</p>
        </Panel>

        <Panel as="div" className="missions">
          <h2>Misiones de hoy</h2>
          <ul>
            {missionsFor(day).map(m => {
              const n = Math.min(m.goal, m.at(today, s, day))
              const done = n >= m.goal
              return (
                <li key={m.id} className={done ? 'done' : ''}>
                  <Icon name={done ? 'check' : 'target'} />
                  <div>
                    <span>{m.text}</span>
                    <Meter value={n / m.goal} label={m.text} />
                  </div>
                  <b>{done ? 'Hecha' : `+${m.xp} XP`}</b>
                </li>
              )
            })}
          </ul>
        </Panel>

        <Panel as="div" className="word">
          <h2>Término del día</h2>
          <a href={`#/termino/${word.id}`}>
            <b>{word.t}</b>
            <span>{word.tonto}</span>
          </a>
        </Panel>
      </aside>

      <section className="archipelago" aria-label="Archipiélago">
        {(['d', 'm'] as const).map(k => (
          <svg key={k} className={`route ${k}`} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path d={route(k)} vectorEffect="non-scaling-stroke" />
          </svg>
        ))}
        {topics.map((t, i) => {
          const m = topicMastery(s, t.id)
          const done = t.lessons.filter(l => lessonStars(s.lessons[l.id]?.best) > 0).length
          const here = next?.topic.id === t.id
          const { d, m: mob } = POS[t.id]
          return (
            <a
              key={t.id} href={`#/isla/${t.id}`} className={`isle ${here ? 'here' : ''}`}
              style={{ '--dx': `${d[0]}%`, '--dy': `${d[1]}%`, '--mx': `${mob[0]}%`, '--my': `${mob[1]}%`, '--i': i } as React.CSSProperties}
            >
              <Island topic={t.id} stage={islandStage(m)} />
              {here && <LowPoly scene={boat} className="boat" yaw={-0.4} />}
              <span className="sign">
                <b>{t.name}</b>
                <small><span>{t.island}</span> <span>{done}/{t.lessons.length} lecciones</span></small>
                <Meter value={done / t.lessons.length} label={`Lecciones de ${t.name}`} />
              </span>
            </a>
          )
        })}
      </section>
    </div>
  )
}
