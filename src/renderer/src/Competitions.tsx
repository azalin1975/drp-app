import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { Competition } from '../../shared/types'
import { Empty, errorText, ErrorBar, Field, FormDialog, Page, useList } from './ui'

const day = new Intl.DateTimeFormat('nl-NL', { day: 'numeric' })
const month = new Intl.DateTimeFormat('nl-NL', { month: 'short' })
const full = new Intl.DateTimeFormat('nl-NL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

export function today(): string {
  const now = new Date()
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
}

export function longDate(eventdate: string): string {
  return full.format(new Date(`${eventdate}T00:00:00`))
}

export function Bib({ date: eventdate }: { date: string }) {
  const date = new Date(`${eventdate}T00:00:00`)
  return (
    <time className="bib" dateTime={eventdate} aria-hidden="true">
      <b>{day.format(date)}</b>
      {month.format(date).replace('.', '')}
    </time>
  )
}

export type CompetitionPage = 'subscriptions' | 'contributions'

export function counts(c: Competition): string {
  const parts = []
  if (c.subscriptions) parts.push(c.subscriptions === 1 ? '1 inschrijving' : `${c.subscriptions} inschrijvingen`)
  if (c.sponsors) parts.push(c.sponsors === 1 ? '1 sponsor' : `${c.sponsors} sponsoren`)
  return parts.join(', ') || 'Nog geen inschrijvingen'
}

export function Competitions({ onOpen }: { onOpen: (competition: Competition, page: CompetitionPage) => void }) {
  const { items, error, setError, reload } = useList(() => window.drp.call('competitions.list'))
  const [editing, setEditing] = useState<Competition | 'new' | null>(null)
  const [removing, setRemoving] = useState<Competition | null>(null)

  async function move(nr: number, direction: 'up' | 'down') {
    try {
      await window.drp.call('competitions.move', nr, direction)
      await reload()
    } catch (e) {
      setError(errorText(e))
    }
  }

  return (
    <Page
      title="Wedstrijden"
      help="competitions"
      action={<button className="primary" onClick={() => setEditing('new')}><Plus />Nieuwe wedstrijd</button>}
    >
      <ErrorBar text={error} />
      {items?.length === 0 && (
        <Empty title="Nog geen wedstrijden" text="Maak je eerste wedstrijd aan. Daarna kun je er deelnemers voor inschrijven." />
      )}
      {!!items?.length && (
        <ul className="rows">
          {items.map((c, i) => (
            <li key={c.nr}>
              <Bib date={c.eventdate} />
              <div className="main">
                <strong><button className="link" onClick={() => onOpen(c, 'subscriptions')}>{c.name}</button></strong>
                <span>{longDate(c.eventdate)}</span>
              </div>
              <span className="meta">{counts(c)}</span>
              <button onClick={() => onOpen(c, 'subscriptions')} aria-label={`Inschrijvingen van ${c.name}`}>Inschrijvingen</button>
              <button onClick={() => onOpen(c, 'contributions')} aria-label={`Premies van ${c.name}`}>Premies</button>
              <div className="actions">
                <button className="icon" aria-label={`${c.name} omhoog`} title="Omhoog" disabled={i === 0} onClick={() => move(c.nr, 'up')}><ArrowUp /></button>
                <button className="icon" aria-label={`${c.name} omlaag`} title="Omlaag" disabled={i === items.length - 1} onClick={() => move(c.nr, 'down')}><ArrowDown /></button>
                <button className="icon" aria-label={`${c.name} bewerken`} title="Bewerken" onClick={() => setEditing(c)}><Pencil /></button>
                <button className="icon" aria-label={`${c.name} verwijderen`} title="Verwijderen" onClick={() => setRemoving(c)}><Trash2 /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {editing && <Editor item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={reload} />}
      {removing && (
        <FormDialog
          title={`${removing.name} verwijderen?`}
          help="competitionRemove"
          submit="Verwijderen"
          danger
          onClose={() => setRemoving(null)}
          onSubmit={async () => {
            await window.drp.call('competitions.remove', removing.nr)
            await reload()
          }}
        >
          <p>De inschrijvingen en sponsorbijdragen van deze wedstrijd worden ook verwijderd. Dit kun je niet ongedaan maken.</p>
        </FormDialog>
      )}
    </Page>
  )
}

function Editor({ item, onClose, onSaved }: { item: Competition | null; onClose: () => void; onSaved: () => Promise<void> }) {
  const [name, setName] = useState(item?.name ?? '')
  const [eventdate, setDate] = useState(item?.eventdate ?? today())
  const [limit, setLimit] = useState(String(item?.contributionLimit ?? 0))
  return (
    <FormDialog
      title={item ? 'Wedstrijd bewerken' : 'Nieuwe wedstrijd'}
      help="competition"
      submit="Opslaan"
      onClose={onClose}
      onSubmit={async () => {
        await window.drp.call('competitions.save', { nr: item?.nr, name, eventdate, contributionLimit: Number(limit) })
        await onSaved()
      }}
    >
      <Field label="Titel"><input value={name} maxLength={100} autoFocus onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Datum"><input type="date" value={eventdate} onChange={(e) => setDate(e.target.value)} /></Field>
      <Field label="Maximum aantal sponsoren" hint="Per categorie en per premieserie. Gebruik 0 voor geen maximum. Bij een lager maximum vallen de laatst gewijzigde sponsoren uit de series die te vol zijn.">
        <input type="number" min="0" step="1" value={limit} onChange={(e) => setLimit(e.target.value)} />
      </Field>
    </FormDialog>
  )
}
