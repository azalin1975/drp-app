import { ScanBarcode } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Hint } from './decode'
import { HelpButton } from './help'
import { ErrorBar, errorText, Field } from './ui'

const remembered = 'camera'
const patience = 1500

const hints: Record<Hint, string> = {
  '': 'Houd de code groot in beeld. DRP leest hem vanzelf, ook als je een beetje beweegt.',
  dark: 'Het beeld is donker. Houd de code bij een lamp; het scherm licht nu ook mee.',
  small: 'DRP ziet een code, maar die is klein. Houd hem dichter bij de camera.'
}

function cameraError(error: unknown): string {
  switch (error instanceof DOMException ? error.name : '') {
    case 'NotFoundError':
      return 'Geen camera gevonden. Sluit een camera aan en probeer het opnieuw.'
    case 'NotAllowedError':
      return 'DRP mag de camera niet gebruiken. Zet in Windows bij Instellingen, Privacy en beveiliging, Camera de toegang voor bureaublad-apps aan.'
    case 'NotReadableError':
    case 'AbortError':
      return 'De camera geeft geen beeld. Sluit andere programma’s die de camera gebruiken en probeer het opnieuw.'
    default:
      return `De camera kan niet starten. ${errorText(error)}`
  }
}

/** Knop die de camera opent en de gelezen streepjescode doorgeeft. */
export function ScanButton({ onCode }: { onCode: (code: string) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}><ScanBarcode />Scannen met camera</button>
      {/* Buiten het formulier geplaatst: de knop kan ook in een formulier staan. */}
      {open && createPortal(<ScanDialog onCode={onCode} onClose={() => setOpen(false)} />, document.body)}
    </>
  )
}

function ScanDialog({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const done = useRef(onCode)
  const id = useId()
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([])
  const [camera, setCamera] = useState(() => localStorage.getItem(remembered) ?? '')
  const [active, setActive] = useState('')
  const [mirrored, setMirrored] = useState(true)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState('')
  const [hint, setHint] = useState<Hint>('')

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])

  useEffect(() => {
    let running = true
    let stream: MediaStream | undefined
    const stop = () => {
      running = false
      stream?.getTracks().forEach((track) => track.stop())
    }
    const fail = (e: unknown) => {
      if (!running) return
      stop()
      setActive('')
      setError(cameraError(e))
    }
    async function scan() {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 }, ...(camera ? { deviceId: { ideal: camera } } : { facingMode: { ideal: 'environment' } }) }
      })
      if (!running) return stop()
      const [track] = stream.getVideoTracks()
      track.addEventListener('ended', () => fail(new DOMException('', 'NotReadableError')))
      const settings = track.getSettings()
      setActive(settings.deviceId ?? '')
      setMirrored(settings.facingMode !== 'environment')
      setCameras((await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput'))
      const { createReader } = await import('./decode')
      const view = video.current
      if (!running || !view) return
      view.srcObject = stream
      await view.play()

      const context = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })!
      const read = createReader()
      let calm = performance.now()
      let shown: Hint = ''
      while (running) {
        const { videoWidth: width, videoHeight: height } = view
        if (width && height) {
          if (context.canvas.width !== width || context.canvas.height !== height) Object.assign(context.canvas, { width, height })
          context.drawImage(view, 0, 0)
          const { code, hint: next } = await read(context.getImageData(0, 0, width, height))
          if (!running) return
          if (code) {
            stop()
            dialog.current?.close()
            done.current(code)
            return
          }
          // Een aanwijzing pas na een poosje wisselen, anders flikkert de tekst.
          if (next === shown) calm = performance.now()
          else if (performance.now() - calm > patience) {
            shown = next
            setHint(next)
          }
        }
        await new Promise((resolve) => setTimeout(resolve, 10))
      }
    }
    setError('')
    scan().catch(fail)
    return stop
  }, [camera, attempt])

  return (
    <dialog ref={dialog} className={hint === 'dark' ? 'wide scan-dialog lamp' : 'wide scan-dialog'} aria-labelledby={id} onClose={onClose}
      onCancel={(e) => e.stopPropagation() /* React geeft Esc anders door aan het venster eronder. */}>
      <h2 id={id}>Streepjescode scannen</h2>
      {error ? <ErrorBar text={error} /> : (
        <>
          <p role="status">{hints[hint]}</p>
          <div className="viewfinder"><video ref={video} className={mirrored ? 'mirrored' : undefined} muted playsInline aria-label="Beeld van de camera" /></div>
        </>
      )}
      {cameras.length > 1 && (
        <Field label="Camera">
          <select value={active} onChange={(e) => { localStorage.setItem(remembered, e.target.value); setCamera(e.target.value) }}>
            {!active && <option value="">Kies een camera</option>}
            {cameras.map((c, i) => <option key={c.deviceId} value={c.deviceId}>{c.label || `Camera ${i + 1}`}</option>)}
          </select>
        </Field>
      )}
      <footer>
        {error && <button type="button" className="primary" onClick={() => setAttempt(attempt + 1)}>Opnieuw proberen</button>}
        <button type="button" onClick={() => dialog.current?.close()}>Annuleren</button>
      </footer>
      <HelpButton topic="scan" />
    </dialog>
  )
}
