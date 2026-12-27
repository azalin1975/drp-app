import { Bike, Flag, Handshake, House, Info, Radio, Tags } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Competition, KeyInfo, UpdateState } from '../../shared/types'
import { About } from './About'
import { Categories } from './Categories'
import { ChipsPage } from './Chips'
import { type CompetitionPage, Competitions } from './Competitions'
import { Contributions } from './Contributions'
import { HelpButton } from './help'
import { Home } from './Home'
import { Locked } from './Keys'
import { Participants } from './Participants'
import { Sponsors } from './Sponsors'
import { Subscriptions } from './Subscriptions'

type View = 'home' | 'competitions' | 'categories' | 'participants' | 'chips' | 'sponsors' | 'about'
const nav: { view: View; label: string; icon: typeof Flag }[] = [
  { view: 'home', label: 'Start', icon: House },
  { view: 'competitions', label: 'Wedstrijden', icon: Flag },
  { view: 'categories', label: 'Categorieën', icon: Tags },
  { view: 'participants', label: 'Deelnemers', icon: Bike },
  { view: 'chips', label: 'Transponders', icon: Radio },
  { view: 'sponsors', label: 'Sponsoren', icon: Handshake }
]

export function App() {
  const [view, setView] = useState<View>('home')
  const [competition, setCompetition] = useState<{ item: Competition; page: CompetitionPage } | null>(null)
  const [update, setUpdate] = useState<UpdateState>({ status: 'idle' })
  const [keyInfo, setKeyInfo] = useState<KeyInfo | null>(null)
  const loadKey = () => void window.drp.call('key.info').then(setKeyInfo)
  useEffect(loadKey, [])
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
  if (!keyInfo) return null
  if (keyInfo.locked) {
    return (
      <div className="app locked-app">
        <div className="titlebar">DRP</div>
        <main><Locked onOpen={loadKey} /></main>
      </div>
    )
  }
  return (
    <div className="app">
      <div className="titlebar">DRP<HelpButton topic="start" /></div>
      <nav aria-label="Hoofdmenu">
        {nav.map(({ view: target, label, icon: Icon }) => (
          <button key={target} aria-current={target === view ? 'page' : undefined} onClick={() => open(target)}>
            <Icon />
            {label}
          </button>
        ))}
        <button className="last" aria-current={view === 'about' ? 'page' : undefined} onClick={() => open('about')}>
          <Info />
          Over DRP
          {waiting ? <small className="new">update</small> : !keyInfo.saved && <small className="new">sleutel</small>}
        </button>
      </nav>
      <main>
        {view === 'home' && (
          <Home onNavigate={open} onOpen={(item, page) => {
            setView('competitions')
            setCompetition({ item, page })
          }} />
        )}
        {view === 'competitions' && !competition && <Competitions onOpen={(item, page) => setCompetition({ item, page })} />}
        {competition?.page === 'subscriptions' && <Subscriptions competition={competition.item} onBack={() => setCompetition(null)} />}
        {competition?.page === 'contributions' && <Contributions competition={competition.item} onBack={() => setCompetition(null)} />}
        {view === 'categories' && <Categories />}
        {view === 'participants' && <Participants />}
        {view === 'chips' && <ChipsPage />}
        {view === 'sponsors' && <Sponsors />}
        {view === 'about' && <About update={update} keyInfo={keyInfo} onKeyChange={loadKey} />}
      </main>
    </div>
  )
}
