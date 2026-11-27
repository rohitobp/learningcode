import { useRef, useState } from 'react'
import { dayKey } from '../lib/dates'
import { install, isIOS, isStandalone, useInstall } from '../lib/pwa'
import { actions, getState, logout, syncNow, useApp, useSync } from '../lib/store'
import type { Settings } from '../lib/store-types'
import { Btn, Chips, Modal, Panel } from '../ui/bits'
import { Page, syncText } from '../ui/Shell'

export function Ajustes() {
  const s = useApp()
  const sync = useSync()
  const ev = useInstall()
  const file = useRef<HTMLInputElement>(null)
  const [ask, setAsk] = useState<'reset' | 'logout' | 'all' | null>(null)
  const [pending, setPending] = useState<unknown>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const st = s.settings
  const set = (p: Partial<Settings>) => actions.settings(p)

  const download = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(getState(), null, 1)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `polislas-${dayKey()}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const open = async (f: File | undefined) => {
    if (!f) return
    try {
      const data = JSON.parse(await f.text())
      // vale tanto la copia de esta página como el progreso.json del servidor
      setPending(data && typeof data === 'object' && 'state' in data ? data.state : data)
    } catch {
      setMsg('Ese archivo no es una copia de Polislas.')
    }
    if (file.current) file.current.value = ''
  }

  return (
    <Page title="Ajustes">
      <Panel as="div" className="settings">
        <h2>Juego</h2>
        <fieldset className="field"><legend>Aspecto</legend>
          <Chips<Settings['theme']> label="Aspecto" value={[st.theme]} onChange={v => set({ theme: v[0] })} options={[{ id: 'auto', label: 'Como el sistema' }, { id: 'dia', label: 'Día' }, { id: 'noche', label: 'Noche' }]} />
        </fieldset>
        <fieldset className="field"><legend>Sonido</legend>
          <Chips label="Sonido" value={[st.sound ? 1 : 0]} onChange={v => set({ sound: v[0] === 1 })} options={[{ id: 1, label: 'Activado' }, { id: 0, label: 'Silencio' }]} />
        </fieldset>
        <fieldset className="field"><legend>Vidas</legend>
          <Chips label="Vidas" value={[st.hearts ? 1 : 0]} onChange={v => set({ hearts: v[0] === 1 })} options={[{ id: 1, label: 'Activadas (como en el juego)' }, { id: 0, label: 'Ilimitadas' }]} />
        </fieldset>
        <fieldset className="field"><legend>Ejercicios de escuchar</legend>
          <Chips label="Ejercicios de escuchar" value={[st.listen ? 1 : 0]} onChange={v => set({ listen: v[0] === 1 })} options={[{ id: 1, label: 'Sí' }, { id: 0, label: 'No, estoy en público' }]} />
        </fieldset>
        <fieldset className="field"><legend>Animaciones</legend>
          <Chips<Settings['motion']> label="Animaciones" value={[st.motion]} onChange={v => set({ motion: v[0] })} options={[{ id: 'auto', label: 'Como el sistema' }, { id: 'reducido', label: 'Reducidas' }]} />
        </fieldset>
      </Panel>

      <Panel as="div" className="settings">
        <h2>Ritmo</h2>
        <fieldset className="field"><legend>Objetivo diario</legend>
          <Chips label="Objetivo diario" value={[st.dailyXp]} onChange={v => set({ dailyXp: v[0] })} options={[{ id: 30, label: '30 XP · tranquilo' }, { id: 60, label: '60 XP · normal' }, { id: 120, label: '120 XP · intenso' }, { id: 200, label: '200 XP · a tope' }]} />
        </fieldset>
        <fieldset className="field"><legend>Tarjetas nuevas al día en Repaso</legend>
          <Chips label="Tarjetas nuevas al día" value={[st.newPerDay]} onChange={v => set({ newPerDay: v[0] })} options={[0, 4, 8, 12, 20].map(n => ({ id: n, label: n }))} />
        </fieldset>
      </Panel>

      {!isStandalone() && (
        <Panel as="div" className="settings">
          <h2>Instalar la app</h2>
          {ev ? (
            <><p>Se abrirá en su propia ventana y funcionará sin conexión.</p><Btn kind="sun" onClick={() => void install()}>Instalar Polislas</Btn></>
          ) : isIOS() ? (
            <p>En Safari, pulsa Compartir y después «Añadir a pantalla de inicio».</p>
          ) : (
            <p className="muted">Abre el menú del navegador y elige «Instalar» o «Añadir a pantalla de inicio». Necesita HTTPS.</p>
          )}
        </Panel>
      )}

      <Panel as="div" className="settings">
        <h2>Tu progreso</h2>
        <p>{syncText(sync)}.</p>
        <div className="row">
          {(sync === 'ok' || sync === 'offline' || sync === 'local') && <Btn icon="cloud" onClick={() => void syncNow()}>Sincronizar ahora</Btn>}
          <Btn onClick={download}>Descargar copia</Btn>
          <Btn onClick={() => file.current?.click()}>Restaurar copia</Btn>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={e => void open(e.target.files?.[0])} />
        </div>
        {msg && <p role="status">{msg}</p>}
        <div className="row">
          {sync === 'ok' && <Btn kind="ghost" icon="lock" onClick={() => setAsk('logout')}>Cerrar sesión</Btn>}
          {sync === 'ok' && <Btn kind="ghost" icon="shield" onClick={() => setAsk('all')}>Cerrar en todos los dispositivos</Btn>}
          <Btn kind="ghost" icon="trash" onClick={() => setAsk('reset')}>Empezar de cero</Btn>
        </div>
      </Panel>

      <Modal open={ask === 'reset'} onClose={() => setAsk(null)} title="¿Borrar todo tu progreso?">
        <p>Se borran lecciones, historial, racha y logros, también en tu servidor y en tus otros dispositivos. No se puede deshacer, así que descarga antes una copia si dudas.</p>
        <div className="row">
          <Btn kind="sun" onClick={() => setAsk(null)}>Cancelar</Btn>
          <Btn kind="bad" onClick={() => { actions.reset(); setAsk(null); setMsg('Progreso borrado.') }}>Borrar todo</Btn>
        </div>
      </Modal>
      <Modal open={ask === 'logout'} onClose={() => setAsk(null)} title="¿Cerrar sesión en este dispositivo?">
        <p>Tu progreso se queda guardado en el servidor. Aquí se borrará y tendrás que volver a escribir la contraseña.</p>
        <div className="row">
          <Btn kind="sun" onClick={() => setAsk(null)}>Cancelar</Btn>
          <Btn onClick={async () => { const ok = await logout(); setAsk(null); if (!ok) setMsg('No se ha podido cerrar: hay cambios sin guardar o no hay conexión.') }}>Cerrar sesión</Btn>
        </div>
      </Modal>
      <Modal open={ask === 'all'} onClose={() => setAsk(null)} title="¿Cerrar sesión en todas partes?">
        <p>Úsalo si pierdes el móvil o dudas de algún dispositivo. Todos, incluido este, tendrán que volver a escribir la contraseña. Tu progreso sigue en el servidor.</p>
        <div className="row">
          <Btn kind="sun" onClick={() => setAsk(null)}>Cancelar</Btn>
          <Btn onClick={async () => { const ok = await logout(true); setAsk(null); if (!ok) setMsg('No se ha podido cerrar: hay cambios sin guardar o no hay conexión.') }}>Cerrar todas</Btn>
        </div>
      </Modal>
      <Modal open={pending !== null} onClose={() => setPending(null)} title="¿Restaurar esta copia?">
        <p>Sustituirá todo tu progreso actual, también en el servidor.</p>
        <div className="row">
          <Btn kind="sun" onClick={() => setPending(null)}>Cancelar</Btn>
          <Btn onClick={() => { setMsg(actions.restore(pending) ? 'Copia restaurada.' : 'Ese archivo no es una copia de Polislas.'); setPending(null) }}>Restaurar</Btn>
        </div>
      </Modal>
    </Page>
  )
}
