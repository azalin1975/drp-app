import { FileDown, Pencil, Search, Trash2, X } from 'lucide-react'
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react'
import {
  type Category, type Competition, customColumns, type ExportFormat, type ExportLayout, mylapsColumns, type Participant, type ParticipantRow, type Subscription
} from '../../shared/types'
import { ChipPanel } from './ChipPanel'
import { HelpButton } from './help'
import { ParticipantEditor } from './ParticipantEditor'
import { ScanButton } from './Scanner'
import { Empty, ErrorBar, errorText, Field, FormDialog, fullName, Notice, Page, toNumber, useDelayed } from './ui'

const search = (text: string) => window.drp.call('participants.search', { text, sort: 'name', descending: false, offset: 0, limit: 20 })

export function Subscriptions({ competition, onBack }: { competition: Competition; onBack: () => void }) {
  const [items, setItems] = useState<Subscription[] | null>(null)
  const [categories, setCategories] = useState<Category[]>([])
  const [tab, setTab] = useState(0)
  const [checked, setChecked] = useState<Set<number>>(new Set())
  const [editing, setEditing] = useState<Subscription | null>(null)
  const [selected, setSelected] = useState<Participant | null>(null)
  const [person, setPerson] = useState<number | 'new' | null>(null)
  const [code, setCode] = useState('')
  const [dialog, setDialog] = useState<'export' | 'remove' | null>(null)
  const [notice, setNotice] = useState('')
  const [exported, setExported] = useState(false)
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    try {
      setCategories(await window.drp.call('categories.list'))
      setItems(await window.drp.call('subscriptions.list', competition.nr))
    } catch (e) {
      setError(errorText(e))
    }
  }, [competition.nr])
  useEffect(() => void reload(), [reload])

  async function select(nr: number | null) {
    try {
      setSelected(nr === null ? null : await window.drp.call('participants.get', nr))
      setError('')
    } catch (e) {
      setSelected(null)
      setError(errorText(e))
    }
  }
  const say = (text: string, file = false) => {
    setNotice(text)
    setExported(file)
  }

  if (person !== null) {
    return (
      <ParticipantEditor
        nr={person === 'new' ? undefined : person}
        code={code}
        backLabel={competition.name}
        onClose={(nr) => {
          setPerson(null)
          void select(nr ?? null)
          void reload()
        }}
      />
    )
  }

  const used = categories.filter((c) => items?.some((s) => s.categoryNr === c.nr))
  const active = used.find((c) => c.nr === tab) ?? used[0]
  const shown = items?.filter((s) => s.categoryNr === active?.nr) ?? []
  const allChecked = shown.length > 0 && shown.every((s) => checked.has(s.nr))
  const toggle = (nrs: number[], on: boolean) => {
    const next = new Set(checked)
    for (const nr of nrs) if (on) next.add(nr); else next.delete(nr)
    setChecked(next)
  }

  return (
    <Page
      title={competition.name}
      help="subscriptions"
      wide
      back={{ label: 'Wedstrijden', onClick: onBack }}
      action={
        <>
          <button disabled={!checked.size} onClick={() => setDialog('remove')}><Trash2 />Verwijderen{checked.size > 0 && ` (${checked.size})`}</button>
          <button disabled={!items?.length} onClick={() => setDialog('export')}><FileDown />Exporteren</button>
        </>
      }
    >
      <ErrorBar text={error} />
      <Notice text={notice}>{exported && <button onClick={() => window.drp.call('app.showLastExport')}>Tonen in map</button>}</Notice>
      <div className="split">
        <div>
          {items?.length === 0 && (
            <Empty title="Nog geen inschrijvingen" text={categories.length ? 'Zoek hiernaast een deelnemer of scan de barcode van een licentie.' : 'Maak eerst een categorie aan. Daarna kun je deelnemers inschrijven.'} />
          )}
          {active && (
            <>
              <div className="tabs" role="tablist" aria-label="Categorieën">
                {used.map((c) => (
                  <button key={c.nr} role="tab" aria-selected={c.nr === active.nr} onClick={() => setTab(c.nr)}>
                    {c.name} <span className="meta">{items!.filter((s) => s.categoryNr === c.nr).length}</span>
                  </button>
                ))}
              </div>
              <table>
                <thead>
                  <tr>
                    <th><input type="checkbox" aria-label="Alles in deze categorie selecteren" checked={allChecked} onChange={(e) => toggle(shown.map((s) => s.nr), e.target.checked)} /></th>
                    <th>Rugnr.</th><th>Deelnemer</th><th>Barcode</th><th>Transponders</th><th><span className="hidden">Acties</span></th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((s) => (
                    <tr key={s.nr} aria-current={editing?.nr === s.nr || undefined}>
                      <td><input type="checkbox" aria-label={`${s.name} selecteren`} checked={checked.has(s.nr)} onChange={(e) => toggle([s.nr], e.target.checked)} /></td>
                      <td className="num"><strong>{s.ordering}</strong></td>
                      <td><div>{s.name}</div><span className="meta">{s.participantNr}</span></td>
                      <td className="num">{s.licenseBarcode ?? s.basicBarcode}</td>
                      <td className="lines">{s.chips?.split(', ').join('\n')}</td>
                      <td className="actions">
                        <button className="icon" title="Bewerken" aria-label={`${s.name} bewerken`} onClick={() => { setEditing(s); void select(s.participantNr) }}><Pencil /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
        <Enrol
          key={editing?.nr ?? 'new'}
          competition={competition}
          categories={categories}
          editing={editing}
          selected={selected}
          onSelect={select}
          onEditPerson={(nr, scanned = '') => { setCode(scanned); setPerson(nr) }}
          onCancel={() => { setEditing(null); void select(null) }}
          onSaved={async (categoryNr, text) => {
            setEditing(null)
            setSelected(null)
            setTab(categoryNr)
            say(text)
            await reload()
          }}
          initialCategory={active?.nr ?? (categories.length === 1 ? categories[0].nr : 0)}
          onChipsChanged={async () => { await select(selected!.nr); await reload() }}
        />
      </div>
      {dialog === 'remove' && (
        <FormDialog title={checked.size === 1 ? 'Inschrijving verwijderen?' : `${checked.size} inschrijvingen verwijderen?`} help="subscriptionsRemove" submit="Verwijderen" danger onClose={() => setDialog(null)}
          onSubmit={async () => {
            await window.drp.call('subscriptions.remove', [...checked])
            setChecked(new Set())
            setEditing(null)
            await reload()
          }}>
          <p>De deelnemers zelf blijven bestaan. Dit kun je niet ongedaan maken.</p>
        </FormDialog>
      )}
      {dialog === 'export' && active && (
        <ExportDialog competition={competition} category={active} checked={[...checked]} onClose={() => setDialog(null)} onDone={(path) => say(`Opgeslagen als ${path}`, true)} />
      )}
    </Page>
  )
}

interface EnrolProps {
  competition: Competition
  categories: Category[]
  editing: Subscription | null
  selected: Participant | null
  initialCategory: number
  onSelect: (nr: number | null) => Promise<void>
  onEditPerson: (nr: number | 'new', scanned?: string) => void
  onCancel: () => void
  onSaved: (categoryNr: number, text: string) => Promise<void>
  onChipsChanged: () => Promise<void>
}

function Enrol({ competition, categories, editing, selected, initialCategory, onSelect, onEditPerson, onCancel, onSaved, onChipsChanged }: EnrolProps) {
  const [text, setText] = useState('')
  const [results, setResults] = useState<ParticipantRow[] | null>(null)
  const [picked, setPicked] = useState(editing?.categoryNr ?? 0)
  const [number, setNumber] = useState(editing ? String(editing.ordering) : '')
  const [error, setError] = useState('')
  const [round, setRound] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const submit = useRef<HTMLButtonElement>(null)
  const query = useDelayed(text)
  const category = picked || initialCategory

  useEffect(() => {
    let current = true
    if (!query.trim()) setResults(null)
    else void search(query).then((r) => current && setResults(r.items), (e) => setError(errorText(e)))
    return () => { current = false }
  }, [query])
  useEffect(() => {
    if (!editing) void window.drp.call('subscriptions.nextNumber', competition.nr, category).then((n) => setNumber(String(n)))
  }, [editing, competition.nr, category, round])
  useEffect(() => {
    if (selected) submit.current?.focus()
    else input.current?.focus()
  }, [selected?.nr])

  // Een barcodescanner typt de code en geeft Enter; de camera geeft de code in één keer.
  async function find(code: string) {
    if (!code.trim()) return
    try {
      const { items } = await search(code)
      setResults(items)
      if (items.length === 1) await choose(items[0].nr)
      else input.current?.focus()
    } catch (e) {
      setError(errorText(e))
    }
  }
  async function choose(nr: number) {
    setText('')
    setResults(null)
    setError('')
    await onSelect(nr)
  }
  async function save(event: FormEvent) {
    event.preventDefault()
    try {
      const ordering = toNumber(number)
      await window.drp.call('subscriptions.save', { nr: editing?.nr, competitionNr: competition.nr, categoryNr: category, participantNr: selected!.nr, ordering })
      setError('')
      await onSaved(category, `${fullName(selected!)} is ${editing ? 'bijgewerkt' : 'ingeschreven'} met rugnummer ${ordering}.`)
      setRound(round + 1)
    } catch (e) {
      setError(errorText(e))
    }
  }

  return (
    <aside className="enrol" aria-label={editing ? 'Inschrijving bewerken' : 'Deelnemer inschrijven'}>
      <h2>{editing ? 'Inschrijving bewerken' : 'Deelnemer inschrijven'}<HelpButton topic="enrol" /></h2>
      {!selected && (
        <>
          <form onSubmit={(e) => { e.preventDefault(); void find(text) }}>
            <label className="search">
              <Search />
              <input ref={input} type="search" aria-label="Deelnemer zoeken" placeholder="Zoek of scan een barcode" value={text} onChange={(e) => setText(e.target.value)} />
            </label>
          </form>
          <ScanButton onCode={(code) => { setText(code); void find(code) }} />
          {results?.length === 0 && <p className="meta">Geen deelnemer gevonden.</p>}
          {!!results?.length && (
            <ul className="results">
              {results.map((p) => (
                <li key={p.nr}>
                  <button type="button" onClick={() => choose(p.nr)}>
                    <strong>{fullName(p)}</strong>
                    <span className="meta">{p.nr}, <span className="city">{p.city.toLowerCase()}</span></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <ErrorBar text={error} />
          <button type="button" onClick={() => onEditPerson('new', results?.length === 0 && /^\d{8,15}$/.test(text.trim()) ? text.trim() : '')}>Nieuwe deelnemer maken</button>
        </>
      )}
      {selected && (
        <>
          <div className="chosen">
            <div className="main">
              <strong>{fullName(selected)}</strong>
              <span className="city">{selected.city.toLowerCase()}</span>
              <span>Bondslidnr. {selected.nr}{selected.ucicode && `, ${selected.ucicode}`}</span>
              <span>{selected.licenses[0] ? `Licentie ${selected.licenses[0].nr} (${selected.licenses[0].year})${selected.licenses[0].description ? `, ${selected.licenses[0].description}` : ''}` : 'Geen licentie'}</span>
            </div>
            <button type="button" className="icon" title="Deelnemer bewerken" aria-label="Deelnemer bewerken" onClick={() => onEditPerson(selected.nr)}><Pencil /></button>
            <button type="button" className="icon" title="Andere deelnemer kiezen" aria-label="Andere deelnemer kiezen" onClick={() => onSelect(null)}><X /></button>
          </div>
          <form onSubmit={save} noValidate>
            <Field label="Categorie">
              <select value={category} onChange={(e) => setPicked(Number(e.target.value))}>
                <option value={0}>Kies een categorie</option>
                {categories.map((c) => <option key={c.nr} value={c.nr}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Rugnummer"><input type="number" min="1" value={number} onChange={(e) => setNumber(e.target.value)} /></Field>
            <ErrorBar text={error} />
            <button ref={submit} className="primary">{editing ? 'Opslaan' : 'Inschrijven'}</button>
          </form>
          <ChipPanel participant={selected} onChange={onChipsChanged} />
        </>
      )}
      {editing && <button type="button" onClick={onCancel}>Annuleren</button>}
    </aside>
  )
}

const layouts: [ExportLayout, string][] = [
  ['mylapsField', 'MyLaps veldrit'], ['mylapsCriterium', 'MyLaps criterium'], ['simple', 'Eenvoudige printlijst'], ['custom', 'Algemene lijst']
]

function ExportDialog({ competition, category, checked, onClose, onDone }: { competition: Competition; category: Category; checked: number[]; onClose: () => void; onDone: (path: string) => void }) {
  const [scope, setScope] = useState(checked.length ? 'checked' : 'all')
  const [layout, setLayout] = useState<ExportLayout>('mylapsField')
  const [format, setFormat] = useState<ExportFormat>('csv')
  const [suffix, setSuffix] = useState('')
  const [off, setOff] = useState<Set<string>>(new Set())
  const columns = layout === 'simple' ? [] : layout === 'custom' ? customColumns : mylapsColumns
  return (
    <FormDialog title="Inschrijvingen exporteren" help="export" submit="Exporteren" onClose={onClose}
      onSubmit={async () => {
        const path = await window.drp.call('subscriptions.export', {
          competitionNr: competition.nr,
          categoryNr: scope === 'category' ? category.nr : undefined,
          subscriptionNrs: scope === 'checked' ? checked : undefined,
          layout, format, suffix,
          columns: columns.length ? columns.filter((c) => !off.has(c)) : undefined
        })
        if (path) onDone(path)
      }}>
      <Field label="Inschrijvingen">
        <select value={scope} onChange={(e) => setScope(e.target.value)}>
          <option value="all">Alle categorieën</option>
          <option value="category">Alleen {category.name}</option>
          {checked.length > 0 && <option value="checked">Selectie ({checked.length})</option>}
        </select>
      </Field>
      <Field label="Indeling">
        <select value={layout} onChange={(e) => { setLayout(e.target.value as ExportLayout); setOff(new Set()); if (e.target.value === 'simple') setFormat('pdf') }}>
          {layouts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </Field>
      <Field label="Bestandsformaat">
        <select value={format} onChange={(e) => setFormat(e.target.value as ExportFormat)}>
          <option value="csv">CSV</option><option value="xlsx">Excel</option><option value="pdf">PDF</option>
        </select>
      </Field>
      {columns.length > 0 && (
        <details>
          <summary>Kolommen kiezen ({columns.length - off.size} van {columns.length})</summary>
          <div className="columns">
            {columns.map((c) => (
              <label key={c} className="check">
                <input type="checkbox" checked={!off.has(c)} onChange={(e) => { const next = new Set(off); if (e.target.checked) next.delete(c); else next.add(c); setOff(next) }} />
                {c}
              </label>
            ))}
          </div>
        </details>
      )}
      <Field label="Toevoeging aan bestandsnaam"><input value={suffix} maxLength={50} onChange={(e) => setSuffix(e.target.value)} /></Field>
    </FormDialog>
  )
}
