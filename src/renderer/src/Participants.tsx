import { ChevronDown, ChevronUp, FileUp, Plus, Search } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { ImportPreview, LastImport, ParticipantRow, ParticipantSort } from '../../shared/types'
import { ParticipantEditor } from './ParticipantEditor'
import { ScanButton } from './Scanner'
import { Empty, ErrorBar, errorText, FormDialog, fullName, Notice, Page, useDelayed } from './ui'

const limit = 50
const number = new Intl.NumberFormat('nl-NL')
const moment = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'long', timeStyle: 'short' })
const columns: [ParticipantSort, string][] = [['nr', 'Bondslidnr.'], ['name', 'Naam'], ['city', 'Woonplaats'], ['ucicode', 'UCI-code']]

export function Participants() {
  const [text, setText] = useState('')
  const [sort, setSort] = useState<{ by: ParticipantSort; descending: boolean }>({ by: 'name', descending: false })
  const [offset, setOffset] = useState(0)
  const [result, setResult] = useState<{ total: number; items: ParticipantRow[] } | null>(null)
  const [last, setLast] = useState<LastImport | null>(null)
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [editing, setEditing] = useState<number | 'new' | null>(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const query = useDelayed(text)

  const load = useCallback(async () => {
    try {
      setResult(await window.drp.call('participants.search', { text: query, sort: sort.by, descending: sort.descending, offset, limit }))
      setLast(await window.drp.call('import.last'))
    } catch (e) {
      setError(errorText(e))
    }
  }, [query, sort, offset])
  useEffect(() => {
    if (editing === null) void load()
  }, [load, editing])

  async function pick() {
    setError('')
    setNotice('')
    try {
      setPreview(await window.drp.call('import.pick'))
    } catch (e) {
      setError(errorText(e))
    }
  }

  if (editing !== null) {
    return <ParticipantEditor nr={editing === 'new' ? undefined : editing} backLabel="Deelnemers" onClose={() => setEditing(null)} />
  }
  const total = result?.total ?? 0
  return (
    <Page
      title="Deelnemers"
      help="participants"
      wide
      action={
        <>
          <button onClick={pick}><FileUp />Importeren</button>
          <button className="primary" onClick={() => setEditing('new')}><Plus />Nieuwe deelnemer</button>
        </>
      }
    >
      <ErrorBar text={error} />
      <Notice text={notice} />
      <div className="filter">
        <label className="search">
          <Search />
          <input
            type="search"
            autoFocus
            aria-label="Deelnemers zoeken"
            placeholder="Naam, woonplaats, nummer, barcode of transponder"
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              setOffset(0)
            }}
          />
        </label>
        <ScanButton onCode={(code) => { setText(code); setOffset(0) }} />
        {last && <span className="meta">Laatste import: {last.filename}, {moment.format(new Date(`${last.imported.replace(' ', 'T')}Z`))}</span>}
      </div>
      {result && total === 0 && (
        text ? <Empty title="Geen deelnemers gevonden" text="Controleer de spelling of zoek op een deel van de naam." />
          : <Empty title="Nog geen deelnemers" text="Importeer een deelnemerslijst als CSV-bestand, of voeg een deelnemer met de hand toe." />
      )}
      {total > 0 && (
        <>
          <table>
            <thead>
              <tr>
                {columns.map(([key, label]) => (
                  <th key={key} aria-sort={sort.by !== key ? undefined : sort.descending ? 'descending' : 'ascending'}>
                    <button className="sort" onClick={() => { setSort({ by: key, descending: sort.by === key && !sort.descending }); setOffset(0) }}>
                      {label}
                      {sort.by === key && (sort.descending ? <ChevronDown /> : <ChevronUp />)}
                    </button>
                  </th>
                ))}
                <th>Licentie</th>
                <th>Transponders</th>
              </tr>
            </thead>
            <tbody>
              {result!.items.map((p) => (
                <tr key={p.nr}>
                  <td className="num">{p.nr}</td>
                  <td><button className="link" onClick={() => setEditing(p.nr)}>{fullName(p)}</button></td>
                  <td className="city">{p.city.toLowerCase()}</td>
                  <td>{p.ucicode}</td>
                  <td>{p.licenseNr && `${p.licenseNr} (${p.licenseYear})`}</td>
                  <td>{p.chips}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="pager">
            <span className="meta">{number.format(offset + 1)}–{number.format(Math.min(offset + limit, total))} van {number.format(total)}</span>
            <button disabled={offset === 0} onClick={() => setOffset(offset - limit)}>Vorige</button>
            <button disabled={offset + limit >= total} onClick={() => setOffset(offset + limit)}>Volgende</button>
          </div>
        </>
      )}
      {preview && (
        <FormDialog
          title="Deelnemers importeren"
          help="import"
          submit="Importeren"
          onClose={() => setPreview(null)}
          onSubmit={async () => {
            const done = await window.drp.call('import.run')
            setNotice(`${preview.filename} is geïmporteerd: ${number.format(done.added)} toegevoegd, ${number.format(done.updated)} bijgewerkt.`)
            setOffset(0)
            await load()
          }}
        >
          <p><strong>{preview.filename}</strong> bevat {number.format(preview.rows)} deelnemers.{preview.existing > 0 && ` Daarvan staan er ${number.format(preview.existing)} al in DRP. Die worden bijgewerkt.`}</p>
          {preview.skipped > 0 && <p>{number.format(preview.skipped)} regels zonder bondslidnummer of achternaam worden overgeslagen.</p>}
          {preview.missing.length > 0 && <p>Deze kolommen ontbreken en blijven ongewijzigd: {preview.missing.join(', ')}.</p>}
        </FormDialog>
      )}
    </Page>
  )
}
