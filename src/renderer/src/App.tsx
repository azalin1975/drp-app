import { Bike, Flag, Handshake, Info, Radio, Tags } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { UpdateState } from '../../shared/types'
import { About } from './About'
import { Categories } from './Categories'
import { Competitions } from './Competitions'

type View = 'competitions' | 'categories' | 'about'
const nav: { view?: View; label: string; icon: typeof Flag }[] = [
  { view: 'competitions', label: 'Wedstrijden', icon: Flag },
  { view: 'categories', label: 'Categorieën', icon: Tags },
  { label: 'Deelnemers', icon: Bike },
  { label: 'Transponders', icon: Radio },
  { label: 'Sponsoren', icon: Handshake }
]

export function App() {
  const [view, setView] = useState<View>('competitions')
  const [update, setUpdate] = useState<UpdateState>({ status: 'idle' })
  useEffect(() => {
    const stop = window.drp.updates.onChange(setUpdate)
    void window.drp.updates.state().then(setUpdate)
    return stop
  }, [])
  const waiting = update.status === 'available' || update.status === 'downloaded'
  return (
    <div className="app">
      <div className="titlebar">DRP</div>
      <nav aria-label="Hoofdmenu">
        {nav.map(({ view: target, label, icon: Icon }) => (
          <button key={label} disabled={!target} aria-current={target === view ? 'page' : undefined} onClick={() => target && setView(target)}>
            <Icon />
            {label}
            {!target && <small>volgt</small>}
          </button>
        ))}
        <button className="last" aria-current={view === 'about' ? 'page' : undefined} onClick={() => setView('about')}>
          <Info />
          Over DRP
          {waiting && <small className="new">update</small>}
        </button>
      </nav>
      <main>
        {view === 'competitions' && <Competitions />}
        {view === 'categories' && <Categories />}
        {view === 'about' && <About update={update} />}
      </main>
    </div>
  )
}
