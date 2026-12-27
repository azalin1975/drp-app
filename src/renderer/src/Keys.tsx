import { useEffect, useState } from 'react'
import { ErrorBar, errorText, Field, FormDialog, Page } from './ui'

/** Toont de herstelsleutel van deze installatie, om te bewaren. */
export function RecoveryKeyDialog({ id, saved, onSaved, onClose }: { id: string; saved: boolean; onSaved: (path: string) => void; onClose: () => void }) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  useEffect(() => void window.drp.call('key.show').then(setText, (e) => setError(errorText(e))), [])
  return (
    <FormDialog title={`Herstelsleutel ${id}`} help="recoveryKey" submit="Opslaan als PDF" onClose={onClose}
      onSubmit={async () => {
        const path = await window.drp.call('key.savePdf')
        if (path) onSaved(path)
      }}>
      <p>Hiermee open je de back-ups van deze pc op een andere pc, of als deze pc stuk is. Zonder deze sleutel kan niemand ze dan nog openen.</p>
      <output className="recovery-key" aria-label="Herstelsleutel">{text}</output>
      <p>Bewaar hem op een andere plaats dan je back-ups, bijvoorbeeld op papier in een map.</p>
      <ErrorBar text={error} />
      {!saved && (
        <button type="button" onClick={() => void window.drp.call('key.markSaved').then(() => { onSaved(''); onClose() }, (e) => setError(errorText(e)))}>
          Ik heb de sleutel opgeschreven
        </button>
      )}
    </FormDialog>
  )
}

export function KeyField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <Field label="Herstelsleutel" hint="28 tekens. Hoofdletters, spaties en streepjes maken niet uit.">
      <input className="key-input" value={value} onChange={(e) => onChange(e.target.value)} autoComplete="off" autoFocus />
    </Field>
  )
}

/** Verschijnt als de gegevens er zijn, maar de sleutel op deze pc ontbreekt. */
export function Locked({ onOpen }: { onOpen: () => void }) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [emptying, setEmptying] = useState(false)
  async function attempt(work: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await work()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Page title="DRP is vergrendeld" help="locked">
      <form className="locked" onSubmit={(e) => {
        e.preventDefault()
        void attempt(async () => {
          await window.drp.call('key.unlock', text)
          onOpen()
        })
      }}>
        <p>Je gegevens staan nog op deze pc, maar DRP kan de sleutel ervan niet ophalen. Vul de herstelsleutel in die je hebt bewaard.</p>
        <KeyField value={text} onChange={setText} />
        <ErrorBar text={error} />
        <div className="inline">
          <button className="primary" disabled={busy}>Ontgrendelen</button>
          <button type="button" disabled={busy} onClick={() => attempt(async () => {
            if (!(await window.drp.call('key.retry'))) throw new Error('De sleutel is nog steeds niet op te halen.')
            onOpen()
          })}>Opnieuw proberen</button>
          <button type="button" disabled={busy} onClick={() => setEmptying(true)}>Leeg beginnen</button>
        </div>
      </form>
      {emptying && (
        <FormDialog title="Leeg beginnen?" help="startEmpty" submit="Leeg beginnen" danger onClose={() => setEmptying(false)}
          onSubmit={async () => {
            await window.drp.call('key.startEmpty')
            onOpen()
          }}>
          <p>DRP start dan zonder gegevens. De vergrendelde gegevens blijven als bestand bewaard, maar zijn alleen met de herstelsleutel te openen.</p>
        </FormDialog>
      )}
    </Page>
  )
}
