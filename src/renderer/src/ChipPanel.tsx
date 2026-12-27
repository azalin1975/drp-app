import { Plus, Trash2, Undo2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { chipTypeNames, chipTypes, type Participant } from '../../shared/types'
import { HelpButton } from './help'
import { Combo, ErrorBar, errorText, FormDialog, Field } from './ui'

const { imported, dummy, rented, custom, private: own } = chipTypes

/** Transponders van één deelnemer: in- en uitschakelen, toevoegen, vrijgeven en verwijderen. */
export function ChipPanel({ participant, onChange }: { participant: Participant; onChange: () => Promise<void> }) {
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)
  const { nr, chips } = participant

  async function run(action: Promise<unknown>) {
    try {
      await action
      setError('')
      await onChange()
    } catch (e) {
      setError(errorText(e))
    }
  }

  return (
    <section className="panel">
      <header>
        <h2>Transponders<HelpButton topic="participantChips" /></h2>
        <button type="button" onClick={() => setAdding(true)}><Plus />Toevoegen</button>
      </header>
      <ErrorBar text={error} />
      {chips.length === 0 && <p className="meta">Geen transponders.</p>}
      <ul className="compact">
        {chips.map((c) => (
          <li key={c.code}>
            <label className="check">
              <input type="checkbox" checked={c.state === 1} onChange={(e) => run(window.drp.call('chips.setState', c.code, nr, e.target.checked))} />
              <strong>{c.code}</strong>
              <span className="meta">{chipTypeNames[c.type]}{c.state ? '' : ', uitgeschakeld'}</span>
            </label>
            {c.type === rented && (
              <button type="button" className="icon" title="Vrijgeven" aria-label={`${c.code} vrijgeven`} onClick={() => run(window.drp.call('chips.release', c.code))}><Undo2 /></button>
            )}
            {c.type !== imported && c.type !== rented && (
              <button type="button" className="icon" title="Verwijderen" aria-label={`${c.code} verwijderen`} onClick={() => run(window.drp.call('chips.remove', c.code, nr))}><Trash2 /></button>
            )}
          </li>
        ))}
      </ul>
      {adding && <AddChip participantNr={nr} onClose={() => setAdding(false)} onSaved={onChange} />}
    </section>
  )
}

export function AddChip({ participantNr, onClose, onSaved }: { participantNr: number; onClose: () => void; onSaved: () => Promise<void> }) {
  const [type, setType] = useState<number>(rented)
  const [code, setCode] = useState('')
  const [free, setFree] = useState<string[]>([])
  useEffect(() => {
    void window.drp.call('chips.list').then((all) => setFree(all.filter((c) => c.type === rented && c.participantNr === 0).map((c) => c.code)))
  }, [])
  async function change(next: number) {
    setType(next)
    setCode(next === dummy ? ((await window.drp.call('chips.nextDummy')) ?? '') : '')
  }
  const options = [...(participantNr ? [own] : []), rented, custom, dummy]
  return (
    <FormDialog
      title="Transponder toevoegen"
      help="chipAdd"
      submit="Toevoegen"
      onClose={onClose}
      onSubmit={async () => {
        await window.drp.call('chips.add', { code, type, participantNr })
        await onSaved()
      }}
    >
      <Field label="Type">
        <select value={type} onChange={(e) => change(Number(e.target.value))}>
          {options.map((t) => <option key={t} value={t}>{t === dummy ? 'Dummy (geen transponder)' : chipTypeNames[t]}</option>)}
        </select>
      </Field>
      <Field label="Code" hint={type === rented && participantNr ? `${free.length} huurtransponders vrij. Kies er een of typ een nieuwe code.` : 'Bijvoorbeeld FG-12345.'}>
        <Combo id="free-chips" options={type === rented && participantNr ? free : []} value={code} onChange={setCode} />
      </Field>
    </FormDialog>
  )
}
