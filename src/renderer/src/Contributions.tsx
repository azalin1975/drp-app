import { Plus, Printer, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { formatEuro } from '../../shared/money'
import type { Category, Competition, Contribution, Sponsor } from '../../shared/types'
import { oneLine, SponsorDialog } from './Sponsors'
import { Empty, ErrorBar, errorText, Field, FormDialog, Notice, Page } from './ui'

export function Contributions({ competition, onBack }: { competition: Competition; onBack: () => void }) {
  const [items, setItems] = useState<Contribution[] | null>(null)
  const [categories, setCategories] = useState<Category[]>([])
  const [sponsors, setSponsors] = useState<Sponsor[]>([])
  const [tab, setTab] = useState(0)
  const [checked, setChecked] = useState<Set<number>>(new Set())
  const [dialog, setDialog] = useState<'add' | 'new' | 'print' | 'remove' | null>(null)
  const [notice, setNotice] = useState('')
  const [printed, setPrinted] = useState(false)
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    try {
      setCategories(await window.drp.call('categories.list'))
      setSponsors(await window.drp.call('sponsors.list'))
      setItems(await window.drp.call('contributions.list', competition.nr))
    } catch (e) {
      setError(errorText(e))
    }
  }, [competition.nr])
  useEffect(() => void reload(), [reload])
  const say = (text: string, file = false) => {
    setNotice(text)
    setPrinted(file)
  }

  const active = categories.find((c) => c.nr === tab) ?? categories[0]
  const shown = items?.filter((c) => c.categoryNr === active?.nr) ?? []
  const allChecked = shown.length > 0 && shown.every((c) => checked.has(c.nr))
  const toggle = (nrs: number[], on: boolean) => {
    const next = new Set(checked)
    for (const nr of nrs) if (on) next.add(nr); else next.delete(nr)
    setChecked(next)
  }
  const used = new Map<number, number>()
  for (const serie of shown.flatMap((c) => c.series)) used.set(serie, (used.get(serie) ?? 0) + 1)
  const max = competition.contributionLimit

  return (
    <Page
      title={`Premies ${competition.name}`}
      help="contributions"
      wide
      back={{ label: 'Wedstrijden', onClick: onBack }}
      action={
        <>
          <button disabled={!checked.size} onClick={() => setDialog('remove')}><Trash2 />Verwijderen{checked.size > 0 && ` (${checked.size})`}</button>
          <button disabled={!items?.some((c) => c.series.length)} onClick={() => setDialog('print')}><Printer />Premielijst maken</button>
          <button className="primary" disabled={!active} onClick={() => setDialog(sponsors.length ? 'add' : 'new')}><Plus />Sponsor toevoegen</button>
        </>
      }
    >
      <ErrorBar text={error} />
      <Notice text={notice}>{printed && <button onClick={() => window.drp.call('app.showLastExport')}>Tonen in map</button>}</Notice>
      {items && !active && <Empty title="Nog geen categorieën" text="Maak eerst een categorie aan. Daarna kun je sponsoren over de premieseries verdelen." />}
      {items && active && (
        <>
          <div className="tabs" role="tablist" aria-label="Categorieën">
            {categories.map((c) => (
              <button key={c.nr} role="tab" aria-selected={c.nr === active.nr} onClick={() => setTab(c.nr)}>
                {c.name} <span className="meta">{items.filter((i) => i.categoryNr === c.nr).length}</span>
              </button>
            ))}
          </div>
          {shown.length === 0 && <Empty title="Nog geen sponsoren in deze categorie" text="Voeg een sponsor toe, of alle sponsoren in één keer." />}
          {shown.length > 0 && (
            <>
              <table>
                <thead>
                  <tr>
                    <th><input type="checkbox" aria-label="Alles in deze categorie selecteren" checked={allChecked} onChange={(e) => toggle(shown.map((c) => c.nr), e.target.checked)} /></th>
                    <th>Sponsor</th><th className="right">Bedrag</th><th className="series">Premieseries</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((c) => (
                    <tr key={c.nr}>
                      <td><input type="checkbox" aria-label={`${oneLine(c.sponsorName)} selecteren`} checked={checked.has(c.nr)} onChange={(e) => toggle([c.nr], e.target.checked)} /></td>
                      <td>{oneLine(c.sponsorName)}</td>
                      <td className="num right">€ {formatEuro(c.cents)}</td>
                      <td className="series"><Series item={c} onSaved={reload} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="usage meta">
                {used.size === 0
                  ? "Typ de nummers van de series met komma's ertussen, bijvoorbeeld 1, 2, 5."
                  : [...used].sort(([a], [b]) => a - b).map(([serie, n]) => <span key={serie}>Serie {serie}: {n}{max > 0 && ` van ${max}`}</span>)}
              </p>
            </>
          )}
        </>
      )}
      {dialog === 'add' && active && (
        <AddDialog competition={competition} category={active} sponsors={sponsors} onClose={() => setDialog(null)} onNew={() => setDialog('new')}
          onDone={async (n) => {
            say(n === 0 ? 'Deze sponsoren stonden er al bij.' : n === 1 ? '1 sponsor toegevoegd.' : `${n} bijdragen toegevoegd.`)
            await reload()
          }} />
      )}
      {dialog === 'new' && active && (
        <SponsorDialog item={null} onClose={() => setDialog(null)}
          onSaved={async (sponsorNr) => {
            await window.drp.call('contributions.add', { competitionNr: competition.nr, categoryNr: active.nr, sponsorNr })
            await reload()
          }} />
      )}
      {dialog === 'remove' && (
        <FormDialog title={checked.size === 1 ? 'Sponsor uit de premies halen?' : `${checked.size} sponsoren uit de premies halen?`} help="contributionsRemove" submit="Verwijderen" danger onClose={() => setDialog(null)}
          onSubmit={async () => {
            await window.drp.call('contributions.remove', [...checked])
            setChecked(new Set())
            await reload()
          }}>
          <p>De sponsoren zelf blijven bestaan. De verdeling over de series kun je niet terughalen.</p>
        </FormDialog>
      )}
      {dialog === 'print' && active && (
        <PrintDialog competition={competition} category={active} items={items!} checked={checked} onClose={() => setDialog(null)} onDone={(path) => say(`Opgeslagen als ${path}`, true)} />
      )}
    </Page>
  )
}

/** Slaat op bij Enter of bij het verlaten van het veld. Een afgekeurde invoer blijft staan. */
function Series({ item, onSaved }: { item: Contribution; onSaved: () => Promise<void> }) {
  const saved = item.series.join(', ')
  const [text, setText] = useState(saved)
  const [error, setError] = useState('')
  useEffect(() => setText(saved), [saved])
  async function save() {
    const parts = text.split(/[\s,;]+/).filter(Boolean)
    try {
      if (parts.join(', ') !== saved) {
        await window.drp.call('contributions.setSeries', item.nr, parts.map((p) => (/^\d+$/.test(p) ? Number(p) : 0)))
        await onSaved()
      } else setText(saved)
      setError('')
    } catch (e) {
      setError(errorText(e))
    }
  }
  return (
    <>
      <input value={text} aria-label={`Series van ${oneLine(item.sponsorName)}`} aria-invalid={!!error} onChange={(e) => setText(e.target.value)} onBlur={save}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
      {error && <div className="invalid" role="alert">{error}</div>}
    </>
  )
}

function AddDialog({ competition, category, sponsors, onClose, onNew, onDone }: { competition: Competition; category: Category; sponsors: Sponsor[]; onClose: () => void; onNew: () => void; onDone: (added: number) => Promise<void> }) {
  const [sponsor, setSponsor] = useState(0)
  const [everywhere, setEverywhere] = useState(false)
  return (
    <FormDialog title="Sponsor toevoegen" help="contributionAdd" submit="Toevoegen" onClose={onClose}
      onSubmit={async () => onDone(await window.drp.call('contributions.add', { competitionNr: competition.nr, categoryNr: everywhere ? undefined : category.nr, sponsorNr: sponsor || undefined }))}>
      <Field label="Sponsor">
        <select value={sponsor} autoFocus onChange={(e) => setSponsor(Number(e.target.value))}>
          <option value={0}>Alle sponsoren ({sponsors.length})</option>
          {sponsors.map((s) => <option key={s.nr} value={s.nr}>{oneLine(s.name)}</option>)}
        </select>
      </Field>
      <Field label="Categorie">
        <select value={everywhere ? 1 : 0} onChange={(e) => setEverywhere(e.target.value === '1')}>
          <option value={0}>Alleen {category.name}</option>
          <option value={1}>Alle categorieën</option>
        </select>
      </Field>
      <button type="button" onClick={onNew}>Nieuwe sponsor maken</button>
    </FormDialog>
  )
}

function PrintDialog({ competition, category, items, checked, onClose, onDone }: { competition: Competition; category: Category; items: Contribution[]; checked: Set<number>; onClose: () => void; onDone: (path: string) => void }) {
  const [scope, setScope] = useState(checked.size ? 'checked' : 'all')
  const [off, setOff] = useState<Set<number>>(new Set())
  const inScope = items.filter((c) => scope === 'all' || (scope === 'category' ? c.categoryNr === category.nr : checked.has(c.nr)))
  const series = [...new Set(inScope.flatMap((c) => c.series))].sort((a, b) => a - b)
  return (
    <FormDialog title="Premielijst maken" help="premiums" submit="Opslaan als PDF" onClose={onClose}
      onSubmit={async () => {
        const path = await window.drp.call('contributions.print', {
          competitionNr: competition.nr,
          categoryNr: scope === 'category' ? category.nr : undefined,
          contributionNrs: scope === 'checked' ? [...checked] : undefined,
          series: series.filter((s) => !off.has(s))
        })
        if (path) onDone(path)
      }}>
      <Field label="Sponsoren">
        <select value={scope} onChange={(e) => setScope(e.target.value)}>
          <option value="all">Alle categorieën</option>
          <option value="category">Alleen {category.name}</option>
          {checked.size > 0 && <option value="checked">Selectie ({checked.size})</option>}
        </select>
      </Field>
      {series.length > 0 && (
        <fieldset>
          <legend>Series</legend>
          <div className="columns">
            {series.map((s) => (
              <label key={s} className="check">
                <input type="checkbox" checked={!off.has(s)} onChange={(e) => { const next = new Set(off); if (e.target.checked) next.delete(s); else next.add(s); setOff(next) }} />
                Serie {s}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <p className="meta">Elke serie krijgt een eigen pagina, met het hoogste bedrag bovenaan. De bedragen zelf staan niet op de lijst.</p>
    </FormDialog>
  )
}
