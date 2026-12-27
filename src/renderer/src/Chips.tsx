import { Plus, Search, Trash2, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { type Chip, chipTypeNames, chipTypes } from '../../shared/types'
import { AddChip } from './ChipPanel'
import { Empty, ErrorBar, errorText, FormDialog, Notice, Page, useList } from './ui'

export function ChipsPage() {
  const { items, error, setError, reload } = useList(() => window.drp.call('chips.list'))
  const [type, setType] = useState(0)
  const [text, setText] = useState('')
  const [adding, setAdding] = useState(false)
  const [confirm, setConfirm] = useState<'release' | 'dummies' | Chip | null>(null)
  const [notice, setNotice] = useState('')
  const needle = text.trim().toLowerCase()
  const shown = items?.filter((c) => (!type || c.type === type) && `${c.code} ${c.participantName ?? ''}`.toLowerCase().includes(needle)) ?? []
  const rentedOut = items?.filter((c) => c.type === chipTypes.rented && c.participantNr).length ?? 0
  const dummies = items?.filter((c) => c.type === chipTypes.dummy).length ?? 0

  async function release(code: string) {
    try {
      await window.drp.call('chips.release', code)
      await reload()
    } catch (e) {
      setError(errorText(e))
    }
  }

  return (
    <Page
      title="Transponders"
      help="chips"
      action={
        <>
          <button disabled={!rentedOut} onClick={() => setConfirm('release')}><Undo2 />Alle huur vrijgeven</button>
          <button disabled={!dummies} onClick={() => setConfirm('dummies')}><Trash2 />Dummy's verwijderen</button>
          <button className="primary" onClick={() => setAdding(true)}><Plus />Nieuwe transponder</button>
        </>
      }
    >
      <ErrorBar text={error} />
      <Notice text={notice} />
      {items?.length === 0 && (
        <Empty title="Nog geen losse transponders" text="Voeg hier de huurtransponders toe. Transponders uit een import zie je bij de deelnemer." />
      )}
      {!!items?.length && (
        <>
          <div className="filter">
            <label className="search"><Search /><input type="search" aria-label="Transponders zoeken" placeholder="Code of naam" value={text} onChange={(e) => setText(e.target.value)} /></label>
            <select aria-label="Type" value={type} onChange={(e) => setType(Number(e.target.value))}>
              <option value={0}>Alle typen</option>
              {[2, 3, 4, 1].map((t) => <option key={t} value={t}>{chipTypeNames[t]}</option>)}
            </select>
          </div>
          <table>
            <thead><tr><th>Code</th><th>Type</th><th>Deelnemer</th><th><span className="hidden">Acties</span></th></tr></thead>
            <tbody>
              {shown.map((c) => (
                <tr key={`${c.code}-${c.participantNr}`}>
                  <td><strong>{c.code}</strong></td>
                  <td>{chipTypeNames[c.type]}{c.state ? '' : ', uitgeschakeld'}</td>
                  <td>{c.participantName ?? <span className="meta">{c.type === chipTypes.rented ? 'Vrij' : 'Niet gekoppeld'}</span>}</td>
                  <td className="actions">
                    {c.type === chipTypes.rented && c.participantNr > 0 && <button className="icon" title="Vrijgeven" aria-label={`${c.code} vrijgeven`} onClick={() => release(c.code)}><Undo2 /></button>}
                    <button className="icon" title="Verwijderen" aria-label={`${c.code} verwijderen`} onClick={() => setConfirm(c)}><Trash2 /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!shown.length && <p className="meta">Geen transponders gevonden.</p>}
        </>
      )}
      {adding && <AddChip participantNr={0} onClose={() => setAdding(false)} onSaved={reload} />}
      {confirm && (
        <FormDialog
          title={confirm === 'release' ? 'Alle huurtransponders vrijgeven?' : confirm === 'dummies' ? "Alle dummy's verwijderen?" : `${confirm.code} verwijderen?`}
          help={confirm === 'release' ? 'chipsRelease' : confirm === 'dummies' ? 'chipsDummies' : 'chipRemove'}
          submit={confirm === 'release' ? 'Vrijgeven' : 'Verwijderen'}
          danger
          onClose={() => setConfirm(null)}
          onSubmit={async () => {
            if (confirm === 'release') setNotice(`${await window.drp.call('chips.releaseAll')} huurtransponders zijn vrijgegeven.`)
            else if (confirm === 'dummies') setNotice(`${await window.drp.call('chips.removeDummies')} dummy's zijn verwijderd.`)
            else await window.drp.call('chips.remove', confirm.code, confirm.participantNr)
            await reload()
          }}
        >
          <p>
            {confirm === 'release' ? `${rentedOut} transponders worden losgekoppeld van hun deelnemer. Exporteer eerst de wedstrijd als je de koppeling nog nodig hebt.`
              : confirm === 'dummies' ? `${dummies} dummycodes worden verwijderd, ook bij deelnemers.`
              : confirm.participantName ? `De transponder wordt ook bij ${confirm.participantName} verwijderd.` : 'De transponder verdwijnt uit de lijst.'}
          </p>
        </FormDialog>
      )}
    </Page>
  )
}
