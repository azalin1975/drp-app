import { Bike, Check, ChevronRight, Flag, Handshake, Radio, Tags } from 'lucide-react'
import icon from '../../../build/icon.svg'
import type { Competition } from '../../shared/types'
import { Bib, type CompetitionPage, counts, longDate, today } from './Competitions'
import { HelpButton } from './help'
import { ErrorBar, useList } from './ui'

type Target = 'competitions' | 'categories' | 'participants' | 'chips' | 'sponsors'
interface Props {
  onOpen: (competition: Competition, page: CompetitionPage) => void
  onNavigate: (target: Target) => void
}

const number = new Intl.NumberFormat('nl-NL')
const relative = new Intl.RelativeTimeFormat('nl-NL', { numeric: 'auto' })

/** Hoe ver een datum weg is, zoals morgen, over 12 dagen of 3 maanden geleden. */
function distance(date: string, from: string): string {
  const days = Math.round((Date.parse(date) - Date.parse(from)) / 86_400_000)
  if (Math.abs(days) < 60) return relative.format(days, 'day')
  if (Math.abs(days) < 730) return relative.format(Math.round(days / 30.44), 'month')
  return relative.format(Math.round(days / 365.25), 'year')
}

/** De eerste wedstrijd vanaf vandaag, of anders de laatste die geweest is. */
function pickCompetition(items: Competition[], now: string): Competition | undefined {
  const byDate = items.toSorted((a, b) => a.eventdate.localeCompare(b.eventdate))
  return byDate.find((c) => c.eventdate >= now) ?? byDate.at(-1)
}

async function load() {
  const [competitions, categories, participants, chips, sponsors] = await Promise.all([
    window.drp.call('competitions.list'),
    window.drp.call('categories.list'),
    window.drp.call('participants.search', { text: '', sort: 'nr', descending: false, offset: 0, limit: 1 }),
    window.drp.call('chips.list'),
    window.drp.call('sponsors.list')
  ])
  return [{
    competitions,
    categories: categories.length,
    participants: participants.total,
    chips: new Set(chips.map((c) => c.code)).size,
    sponsors: sponsors.length
  }]
}

export function Home({ onOpen, onNavigate }: Props) {
  const { items, error } = useList(load)
  const data = items?.[0]
  return (
    <section className="page home">
      <header>
        <img src={icon} alt="" width="76" height="76" />
        <div>
          <div className="heading"><h1>Welkom bij DRP</h1><HelpButton topic="home" /></div>
          <p>Deelnemer &amp; Sponsor Registratie Programma</p>
        </div>
      </header>
      <ErrorBar text={error} />
      {data && <Overview data={data} onOpen={onOpen} onNavigate={onNavigate} />}
    </section>
  )
}

function Overview({ data, onOpen, onNavigate }: Props & { data: Awaited<ReturnType<typeof load>>[number] }) {
  const now = today()
  const next = pickCompetition(data.competitions, now)
  const steps: { target: Target; title: string; text: string; done: boolean }[] = [
    { target: 'participants', title: 'Deelnemers importeren', text: 'Lees de deelnemerslijst van de KNWU in.', done: data.participants > 0 },
    { target: 'categories', title: 'Categorieën maken', text: 'Bijvoorbeeld Nieuwelingen, Junioren en Elite.', done: data.categories > 0 },
    { target: 'competitions', title: 'Wedstrijd maken', text: 'Daarna kun je deelnemers inschrijven.', done: !!next }
  ]
  const current = steps.find((s) => !s.done)
  const links: { target: Target; label: string; icon: typeof Flag; count: number }[] = [
    { target: 'competitions', label: 'Wedstrijden', icon: Flag, count: data.competitions.length },
    { target: 'categories', label: 'Categorieën', icon: Tags, count: data.categories },
    { target: 'participants', label: 'Deelnemers', icon: Bike, count: data.participants },
    { target: 'chips', label: 'Losse transponders', icon: Radio, count: data.chips },
    { target: 'sponsors', label: 'Sponsoren', icon: Handshake, count: data.sponsors }
  ]
  return (
    <>
      {next && (
        <section className="next" aria-labelledby="next-title">
          <Bib date={next.eventdate} />
          <div className="main">
            <span>{next.eventdate >= now ? 'Eerstvolgende wedstrijd' : 'Laatste wedstrijd'}, {distance(next.eventdate, now)}</span>
            <h2 id="next-title">{next.name}</h2>
            <span>{longDate(next.eventdate)}</span>
            <span>{counts(next)}</span>
          </div>
          <div className="toolbar">
            <button onClick={() => onOpen(next, 'contributions')}>Premies</button>
            <button className={current ? undefined : 'primary'} onClick={() => onOpen(next, 'subscriptions')}>Inschrijvingen</button>
          </div>
        </section>
      )}
      {current ? (
        <section aria-labelledby="steps-title">
          <h2 id="steps-title">Zo begin je</h2>
          <ol className="steps">
            {steps.map((s, i) => (
              <li key={s.target}>
                <span className={s.done ? 'mark done' : 'mark'}>{s.done ? <Check role="img" aria-label="Klaar" /> : i + 1}</span>
                <div className="main"><strong>{s.title}</strong><span>{s.text}</span></div>
                {!s.done && <button className={s === current ? 'primary' : undefined} aria-label={s.title} onClick={() => onNavigate(s.target)}>Beginnen</button>}
              </li>
            ))}
          </ol>
        </section>
      ) : (
        <section aria-labelledby="links-title">
          <h2 id="links-title">Direct naar</h2>
          <ul className="links">
            {links.map(({ target, label, icon: Icon, count }) => (
              <li key={target}>
                <button onClick={() => onNavigate(target)}><Icon />{label}<b>{number.format(count)}</b><ChevronRight /></button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
