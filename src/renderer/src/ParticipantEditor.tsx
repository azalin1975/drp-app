import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { License, Lookups, Participant } from '../../shared/types'
import { ChipPanel } from './ChipPanel'
import { HelpButton } from './help'
import { ScanButton } from './Scanner'
import { Combo, ErrorBar, errorText, Field, FormDialog, fullName, Notice, Page, toNumber } from './ui'

const blank = { nr: '', firstname: '', middlename: '', lastname: '', city: '', ucicode: '', uciId: '', district: '', department: '' }
type Form = typeof blank

/** Een licentie bewaart de barcode als getal, en dat is tot vijftien cijfers precies. */
const isLicenseCode = (code: string) => /^\d{1,15}$/.test(code) && Number(code) > 0

/** Codes van de KNWU beginnen met het jaar. Is dat niet zo, dan geldt de licentie voor dit jaar. */
function licenseYear(code: string): number {
  const now = new Date().getFullYear()
  const year = Number(code.slice(0, 4))
  return code.length === 13 && year >= 2000 && year <= now + 1 ? year : now
}

interface Props {
  nr?: number
  backLabel: string
  /** Een al gescande code voor een nieuwe deelnemer. */
  code?: string
  /** Krijgt het bondslidnummer als de deelnemer (nog) bestaat. */
  onClose: (nr?: number) => void
}

export function ParticipantEditor({ nr, code = '', backLabel, onClose }: Props) {
  const [current, setCurrent] = useState(nr)
  const [saved, setSaved] = useState<Participant | null>(null)
  const [form, setForm] = useState<Form>(blank)
  const [lookups, setLookups] = useState<Lookups>({ districts: [], departments: [], clubs: [], descriptions: [] })
  const [club, setClub] = useState('')
  const [barcode, setBarcode] = useState(code)
  const [license, setLicense] = useState<License | null>(null)
  const [removing, setRemoving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async (target: number | undefined, resetForm: boolean) => {
    setLookups(await window.drp.call('participants.lookups'))
    if (target === undefined) return
    const p = await window.drp.call('participants.get', target)
    setSaved(p)
    if (resetForm) {
      const { firstname, middlename, lastname, city, ucicode, district, department } = p
      setForm({ nr: String(p.nr), firstname, middlename, lastname, city, ucicode, uciId: p.uciId ? String(p.uciId) : '', district, department })
    }
  }, [])
  useEffect(() => void load(nr, true).catch((e) => setError(errorText(e))), [load, nr])

  // Alleen de gekoppelde gegevens opnieuw laden; wat in het formulier is getypt blijft staan.
  const refresh = () => load(current, false)
  async function run(action: () => Promise<unknown>) {
    try {
      setNotice('')
      await action()
      setError('')
    } catch (e) {
      setError(errorText(e))
    }
  }
  const save = () =>
    run(async () => {
      const uciId = form.uciId.trim() ? toNumber(form.uciId) : null
      const code = saved ? '' : barcode.trim()
      if (code && !isLicenseCode(code)) throw new Error('De barcode van de licentie mag alleen uit cijfers bestaan, hooguit vijftien.')
      // Een barcodescanner typt in het vak dat toevallig gekozen is.
      if (!saved && /^\d{12,}$/.test(form.nr.trim())) throw new Error('Bij Bondslidnummer staat een streepjescode. Zet die in het vak Barcode van de licentie.')
      const next = await window.drp.call('participants.save', { ...form, originalNr: current, nr: toNumber(form.nr), uciId })
      setCurrent(next)
      if (code) await window.drp.call('participants.saveLicense', next, { year: licenseYear(code), barcode: Number(code) })
      await load(next, true)
      setNotice('De deelnemer is opgeslagen.')
    })
  async function scanned(code: string) {
    setNotice('')
    setBarcode(code)
    if (!isLicenseCode(code)) return setError(`Code ${code} kan niet bij een licentie staan. DRP bewaart daar alleen cijfers, hooguit vijftien.`)
    await run(async () => {
      const { items } = await window.drp.call('participants.search', { text: code, sort: 'name', descending: false, offset: 0, limit: 1 })
      if (items.length) throw new Error(`Code ${code} hoort al bij ${fullName(items[0])}.`)
    })
  }
  const text = (key: keyof Form) => ({ value: form[key], onChange: (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value }) })

  // Pas tonen na het laden, anders kan een snelle wijziging worden overschreven.
  if (nr !== undefined && !saved) {
    return <Page title="Deelnemer" help="participant" back={{ label: backLabel, onClick: () => onClose() }}><ErrorBar text={error} /></Page>
  }
  return (
    <Page
      title={saved ? fullName(saved) : 'Nieuwe deelnemer'}
      help="participant"
      back={{ label: backLabel, onClick: () => onClose(current) }}
      action={
        <>
          {saved && <button onClick={() => setRemoving(true)}><Trash2 />Verwijderen</button>}
          <button className="primary" form="participant" type="submit">Opslaan</button>
        </>
      }
    >
      <ErrorBar text={error} />
      <Notice text={notice} />
      <form id="participant" className="grid" noValidate onSubmit={(e) => { e.preventDefault(); void save() }}>
        <Field label="Voornaam"><input {...text('firstname')} maxLength={50} autoFocus={!nr} /></Field>
        <Field label="Tussenvoegsel"><input {...text('middlename')} maxLength={25} /></Field>
        <Field label="Achternaam"><input {...text('lastname')} maxLength={200} /></Field>
        <Field label="Bondslidnummer"><input {...text('nr')} inputMode="numeric" /></Field>
        <Field label="UCI-code"><input {...text('ucicode')} maxLength={50} /></Field>
        <Field label="UCI-ID"><input {...text('uciId')} inputMode="numeric" /></Field>
        <Field label="Woonplaats"><input {...text('city')} maxLength={50} /></Field>
        <Field label="District"><Combo id="districts" options={lookups.districts} value={form.district} onChange={(district) => setForm({ ...form, district })} /></Field>
        <Field label="Afdeling"><Combo id="departments" options={lookups.departments} value={form.department} onChange={(department) => setForm({ ...form, department })} /></Field>
        {!saved && (
          <div className="with-scan whole">
            <Field label="Barcode van de licentie" hint="Mag leeg blijven. Hiermee vind je de deelnemer later terug door de licentie te scannen.">
              <input value={barcode} inputMode="numeric" onChange={(e) => setBarcode(e.target.value)}
                onKeyDown={(e) => {
                  // Een barcodescanner geeft na de code Enter. Dan nog niet opslaan.
                  if (e.key !== 'Enter' || !barcode.trim()) return
                  e.preventDefault()
                  void scanned(barcode.trim())
                }} />
            </Field>
            <ScanButton onCode={scanned} />
          </div>
        )}
      </form>
      {!saved && <p className="meta">Na het opslaan kun je licenties, verenigingen en transponders toevoegen.</p>}
      {saved && (
        <div className="panels">
          <ChipPanel participant={saved} onChange={refresh} />
          <section className="panel">
            <header>
              <h2>Licenties<HelpButton topic="licenses" /></h2>
              <button type="button" onClick={() => setLicense({ year: new Date().getFullYear(), barcode: NaN, nr: NaN, description: '' })}><Plus />Toevoegen</button>
            </header>
            {!saved.licenses.length && !saved.basicLicenses.length && <p className="meta">Geen licenties.</p>}
            <ul className="compact">
              {[...saved.licenses, ...saved.basicLicenses].map((l) => {
                const label = `${l.nr === undefined ? 'Basislicentie' : `Licentie ${l.nr}`} ${l.year}`
                return (
                  <li key={label}>
                    <div className="main"><strong>{label}</strong><span>{l.description && `${l.description}, `}barcode {l.barcode}</span></div>
                    <button type="button" className="icon" title="Bewerken" aria-label={`${label} bewerken`} onClick={() => setLicense(l)}><Pencil /></button>
                    <button type="button" className="icon" title="Verwijderen" aria-label={`${label} verwijderen`} onClick={() => run(async () => { await window.drp.call('participants.removeLicense', saved.nr, l); await refresh() })}><Trash2 /></button>
                  </li>
                )
              })}
            </ul>
          </section>
          <section className="panel">
            <header><h2>Verenigingen<HelpButton topic="clubs" /></h2></header>
            {!saved.clubs.length && <p className="meta">Geen lid van een vereniging.</p>}
            <ul className="compact">
              {saved.clubs.map((c) => (
                <li key={c.nr}>
                  <div className="main"><strong>{c.name}</strong></div>
                  {!c.imported && <button type="button" className="icon" title="Verwijderen" aria-label={`${c.name} verwijderen`} onClick={() => run(async () => { await window.drp.call('participants.removeClub', saved.nr, c.nr); await refresh() })}><Trash2 /></button>}
                </li>
              ))}
            </ul>
            <form className="inline" onSubmit={(e) => { e.preventDefault(); void run(async () => { await window.drp.call('participants.addClub', saved.nr, club); setClub(''); await refresh() }) }}>
              <Combo id="clubs" aria-label="Vereniging toevoegen" placeholder="Vereniging" options={lookups.clubs} value={club} onChange={setClub} />
              <button>Toevoegen</button>
            </form>
          </section>
        </div>
      )}
      {license && saved && <LicenseDialog nr={saved.nr} license={license} descriptions={lookups.descriptions} onClose={() => setLicense(null)} onSaved={refresh} />}
      {removing && saved && (
        <FormDialog title={`${fullName(saved)} verwijderen?`} help="participantRemove" submit="Verwijderen" danger onClose={() => setRemoving(false)}
          onSubmit={async () => { await window.drp.call('participants.remove', saved.nr); onClose() }}>
          <p>Alle inschrijvingen, licenties en transponders van deze deelnemer worden ook verwijderd. Huurtransponders komen weer vrij. Dit kun je niet ongedaan maken.</p>
        </FormDialog>
      )}
    </Page>
  )
}

function LicenseDialog({ nr, license, descriptions, onClose, onSaved }: { nr: number; license: License; descriptions: string[]; onClose: () => void; onSaved: () => Promise<void> }) {
  const isNew = Number.isNaN(license.barcode)
  const show = (n?: number) => (n === undefined || Number.isNaN(n) ? '' : String(n))
  const [basic, setBasic] = useState(license.nr === undefined)
  const [form, setForm] = useState({ nr: show(license.nr), year: show(license.year), barcode: show(license.barcode), description: license.description ?? '' })
  return (
    <FormDialog title={isNew ? 'Licentie toevoegen' : 'Licentie bewerken'} help="license" submit="Opslaan" onClose={onClose}
      onSubmit={async () => {
        const common = { year: toNumber(form.year), barcode: toNumber(form.barcode) }
        const next: License = basic ? common : { ...common, nr: toNumber(form.nr), description: form.description }
        await window.drp.call('participants.saveLicense', nr, next)
        if (!isNew && license.year !== next.year) await window.drp.call('participants.removeLicense', nr, license)
        await onSaved()
      }}>
      {isNew && (
        <Field label="Soort">
          <select value={basic ? 'basic' : 'full'} onChange={(e) => setBasic(e.target.value === 'basic')}>
            <option value="full">Licentie</option>
            <option value="basic">Basislicentie</option>
          </select>
        </Field>
      )}
      <Field label="Jaar" hint="Per jaar is er één licentie en één basislicentie."><input inputMode="numeric" value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} /></Field>
      {!basic && <Field label="Licentienummer"><input inputMode="numeric" value={form.nr} onChange={(e) => setForm({ ...form, nr: e.target.value })} /></Field>}
      <Field label="Barcode"><input inputMode="numeric" value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} /></Field>
      {!basic && <Field label="Omschrijving"><Combo id="descriptions" options={descriptions} value={form.description} onChange={(description) => setForm({ ...form, description })} /></Field>}
    </FormDialog>
  )
}
