import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { formatEuro, parseEuro } from '../../shared/money'
import type { Sponsor } from '../../shared/types'
import { Empty, ErrorBar, Field, FormDialog, fullName, Page, useList } from './ui'

/** Een getypte \n is alleen bedoeld voor de premielijst. */
export const oneLine = (text: string) => text.replace(/\\n|\r?\n/g, ' ')

export function Sponsors() {
  const { items, error, reload } = useList(() => window.drp.call('sponsors.list'))
  const [text, setText] = useState('')
  const [checked, setChecked] = useState<Set<number>>(new Set())
  const [editing, setEditing] = useState<Sponsor | 'new' | null>(null)
  const [removing, setRemoving] = useState(false)
  const needle = text.trim().toLowerCase()
  const shown = items?.filter((s) => `${oneLine(s.name)} ${s.location} ${fullName(s)}`.toLowerCase().includes(needle)) ?? []
  // Alleen wat zichtbaar is, telt mee voor verwijderen.
  const chosen = shown.filter((s) => checked.has(s.nr)).map((s) => s.nr)
  const toggle = (nrs: number[], on: boolean) => {
    const next = new Set(checked)
    for (const nr of nrs) if (on) next.add(nr); else next.delete(nr)
    setChecked(next)
  }
  return (
    <Page
      title="Sponsoren"
      help="sponsors"
      action={
        <>
          <button disabled={!chosen.length} onClick={() => setRemoving(true)}><Trash2 />Verwijderen{chosen.length > 0 && ` (${chosen.length})`}</button>
          <button className="primary" onClick={() => setEditing('new')}><Plus />Nieuwe sponsor</button>
        </>
      }
    >
      <ErrorBar text={error} />
      {items?.length === 0 && <Empty title="Nog geen sponsoren" text="Voeg een sponsor toe. Daarna kun je per wedstrijd bij Premies de series verdelen." />}
      {!!items?.length && (
        <>
          <div className="filter">
            <label className="search">
              <Search />
              <input type="search" aria-label="Sponsor zoeken" placeholder="Zoek op naam, locatie of contactpersoon" value={text} onChange={(e) => setText(e.target.value)} />
            </label>
          </div>
          <table>
            <thead>
              <tr>
                <th><input type="checkbox" aria-label="Alle sponsoren selecteren" checked={shown.length > 0 && chosen.length === shown.length} onChange={(e) => toggle(shown.map((s) => s.nr), e.target.checked)} /></th>
                <th>Bedrijf</th><th>Locatie</th><th>Contactpersoon</th><th className="right">Bedrag</th><th><span className="hidden">Acties</span></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((s) => (
                <tr key={s.nr}>
                  <td><input type="checkbox" aria-label={`${oneLine(s.name)} selecteren`} checked={checked.has(s.nr)} onChange={(e) => toggle([s.nr], e.target.checked)} /></td>
                  <td><strong><button className="link" onClick={() => setEditing(s)}>{oneLine(s.name)}</button></strong></td>
                  <td>{s.location}</td>
                  <td>{fullName(s)}{s.phone && <div className="meta">{s.phone}</div>}</td>
                  <td className="num right">€ {formatEuro(s.cents)}</td>
                  <td className="actions"><button className="icon" title="Bewerken" aria-label={`${oneLine(s.name)} bewerken`} onClick={() => setEditing(s)}><Pencil /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {editing && <SponsorDialog item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={reload} />}
      {removing && (
        <FormDialog title={chosen.length === 1 ? 'Sponsor verwijderen?' : `${chosen.length} sponsoren verwijderen?`} help="sponsorsRemove" submit="Verwijderen" danger onClose={() => setRemoving(false)}
          onSubmit={async () => {
            await window.drp.call('sponsors.remove', chosen)
            setChecked(new Set())
            await reload()
          }}>
          <p>Ze verdwijnen ook uit de premies van alle wedstrijden. Dit kun je niet ongedaan maken.</p>
        </FormDialog>
      )}
    </Page>
  )
}

const blank = { name: '', location: '', slogan: '', firstname: '', middlename: '', lastname: '', address: '', zipcode: '', city: '', phone: '' }

export function SponsorDialog({ item, onClose, onSaved }: { item: Sponsor | null; onClose: () => void; onSaved: (nr: number) => Promise<void> }) {
  const [form, setForm] = useState({ ...blank, ...item })
  const [amount, setAmount] = useState(item ? formatEuro(item.cents) : '')
  const input = (key: keyof typeof blank, label: string, props?: { hint?: string; autoFocus?: boolean }) => (
    <Field label={label} hint={props?.hint}>
      <input value={form[key]} maxLength={200} autoFocus={props?.autoFocus} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </Field>
  )
  return (
    <FormDialog title={item ? 'Sponsor bewerken' : 'Nieuwe sponsor'} help="sponsor" submit="Opslaan" wide onClose={onClose}
      onSubmit={async () => onSaved(await window.drp.call('sponsors.save', { ...form, nr: item?.nr, cents: parseEuro(amount) }))}>
      {input('name', 'Bedrijfsnaam', { autoFocus: true })}
      <div className="grid two">
        {input('location', 'Locatie')}
        <Field label="Bedrag in euro"><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
      </div>
      <Field label="Slogan" hint="Een nieuwe regel komt ook zo op de premielijst.">
        <textarea rows={3} value={form.slogan.replaceAll('\\n', '\n')} maxLength={1000} onChange={(e) => setForm({ ...form, slogan: e.target.value })} />
      </Field>
      <h3>Contactpersoon</h3>
      <div className="grid">{input('firstname', 'Voornaam')}{input('middlename', 'Tussenvoegsel')}{input('lastname', 'Achternaam')}</div>
      <div className="grid two">{input('address', 'Adres')}{input('zipcode', 'Postcode')}{input('city', 'Woonplaats')}{input('phone', 'Telefoon')}</div>
    </FormDialog>
  )
}
