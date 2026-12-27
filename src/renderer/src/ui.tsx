import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'

export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** Haalt een lijst op en laat hem opnieuw laden na een wijziging. */
export function useList<T>(load: () => Promise<T[]>) {
  const [items, setItems] = useState<T[] | null>(null)
  const [error, setError] = useState('')
  const loader = useRef(load)
  const reload = useCallback(async () => {
    try {
      setItems(await loader.current())
      setError('')
    } catch (e) {
      setError(errorText(e))
    }
  }, [])
  useEffect(() => void reload(), [reload])
  return { items, error, setError, reload }
}

export function Page({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="page">
      <header>
        <h1>{title}</h1>
        {action}
      </header>
      {children}
    </section>
  )
}

export function ErrorBar({ text }: { text: string }) {
  return text ? (
    <p className="error" role="alert">
      {text}
    </p>
  ) : null
}

export function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="empty">
      <h2>{title}</h2>
      <p>{text}</p>
    </div>
  )
}

interface DialogProps {
  title: string
  submit: string
  danger?: boolean
  onSubmit: () => Promise<void>
  onClose: () => void
  children: ReactNode
}

/** Blijft bij een fout open, zodat ingevulde gegevens niet verloren gaan. */
export function FormDialog({ title, submit, danger, onSubmit, onClose, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal()
  }, [])
  async function send(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      await onSubmit()
      onClose()
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }
  return (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); onClose() }} aria-labelledby="dialog-title">
      <form onSubmit={send} noValidate>
        <h2 id="dialog-title">{title}</h2>
        {children}
        <ErrorBar text={error} />
        <footer>
          <button type="button" onClick={onClose} autoFocus={danger}>Annuleren</button>
          <button className={danger ? 'danger' : 'primary'} disabled={busy}>{submit}</button>
        </footer>
      </form>
    </dialog>
  )
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  )
}
