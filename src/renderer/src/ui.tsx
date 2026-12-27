import { ArrowLeft } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { HelpButton, type HelpTopic } from './help'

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

interface PageProps {
  title: string
  help: HelpTopic
  back?: { label: string; onClick: () => void }
  action?: ReactNode
  wide?: boolean
  children: ReactNode
}

export function Page({ title, help, back, action, wide, children }: PageProps) {
  return (
    <section className={wide ? 'page wide' : 'page'}>
      {back && <button type="button" className="back" onClick={back.onClick}><ArrowLeft />{back.label}</button>}
      <header>
        <div className="heading"><h1>{title}</h1><HelpButton topic={help} /></div>
        {action && <div className="toolbar">{action}</div>}
      </header>
      {children}
    </section>
  )
}

export function Notice({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div role="status">
      {text && <p className="notice">{text}{children}</p>}
    </div>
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
  help: HelpTopic
  submit: string
  danger?: boolean
  wide?: boolean
  onSubmit: () => Promise<void>
  onClose: () => void
  children: ReactNode
}

/** Blijft bij een fout open, zodat ingevulde gegevens niet verloren gaan. */
export function FormDialog({ title, help, submit, danger, wide, onSubmit, onClose, children }: DialogProps) {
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
    <dialog ref={ref} className={wide ? 'wide' : undefined} onCancel={(e) => { e.preventDefault(); onClose() }} aria-labelledby="dialog-title">
      <form onSubmit={send} noValidate>
        <h2 id="dialog-title">{title}</h2>
        {children}
        <ErrorBar text={error} />
        <footer>
          <button type="button" onClick={onClose} autoFocus={danger}>Annuleren</button>
          <button className={danger ? 'danger' : 'primary'} disabled={busy}>{submit}</button>
        </footer>
        {/* Als laatste, zodat het venster met de cursor in het eerste invulveld opent. */}
        <HelpButton topic={help} />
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

/** Geeft de waarde pas door als er even niet getypt is. */
export function useDelayed<T>(value: T, ms = 150): T {
  const [delayed, setDelayed] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDelayed(value), ms)
    return () => clearTimeout(timer)
  }, [value, ms])
  return delayed
}

export function fullName(p: { firstname: string; middlename: string; lastname: string }): string {
  return [p.firstname, p.middlename, p.lastname].filter(Boolean).join(' ')
}

export function toNumber(text: string): number {
  return /^\s*\d+\s*$/.test(text) ? Number(text) : NaN
}

/** Invoerveld met suggesties waarin je ook een nieuwe waarde kunt typen. */
export function Combo({ id, options, value, onChange, ...rest }: { id: string; options: string[]; value: string; onChange: (value: string) => void; 'aria-label'?: string; placeholder?: string }) {
  return (
    <>
      <input list={id} value={value} onChange={(e) => onChange(e.target.value)} {...rest} />
      <datalist id={id}>{options.map((o) => <option key={o} value={o} />)}</datalist>
    </>
  )
}
