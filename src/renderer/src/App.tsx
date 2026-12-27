import { Bike, Flag, Handshake, Info, Radio, Tags } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Competition, UpdateState } from '../../shared/types'
import { About } from './About'
import { Categories } from './Categories'
import { ChipsPage } from './Chips'
import { Competitions } from './Competitions'
import { Participants } from './Participants'
import { Subscriptions } from './Subscriptions'

type View = 'competitions' | 'categories' | 'participants' | 'chips' | 'about'
const nav: { view?: View; label: string; icon: typeof Flag }[] = [
  { view: 'competitions', label: 'Wedstrijden', icon: Flag },
  { view: 'categories', label: 'Categorieën', icon: Tags },
  { view: 'participants', label: 'Deelnemers', icon: Bike },
  { view: 'chips', label: 'Transponders', icon: Radio },
  { label: 'Sponsoren', icon: Handshake }
]

export function App() {
  const [view, setView] = useState<View>('competitions')
  const [competition, setCompetition] = useState<Competition | null>(null)
  const [update, setUpdate] = useState<UpdateState>({ status: 'idle' })
  useEffect(() => {
    const stop = window.drp.onUpdate(setUpdate)
    void window.drp.call('updates.state').then(setUpdate)
    return stop
  }, [])
  function open(target: View) {
    setCompetition(null)
    setView(target)
  }
  const waiting = update.status === 'available' || update.status === 'downloaded'
  return (
    <div className="app">
      <div className="titlebar">DRP</div>
      <nav aria-label="Hoofdmenu">
        {nav.map(({ view: target, label, icon: Icon }) => (
          <button key={label} disabled={!target} aria-current={target === view ? 'page' : undefined} onClick={() => target && open(target)}>
            <Icon />
            {label}
            {!target && <small>volgt</small>}
          </button>
        ))}
        <button className="last" aria-current={view === 'about' ? 'page' : undefined} onClick={() => open('about')}>
          <Info />
          Over DRP
          {waiting && <small className="new">update</small>}
        </button>
      </nav>
      <main>
        {view === 'competitions' && !competition && <Competitions onOpen={setCompetition} />}
        {competition && <Subscriptions competition={competition} onBack={() => setCompetition(null)} />}
        {view === 'categories' && <Categories />}
        {view === 'participants' && <Participants />}
        {view === 'chips' && <ChipsPage />}
        {view === 'about' && <About update={update} />}
      </main>
    </div>
  )
}
