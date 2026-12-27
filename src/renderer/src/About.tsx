import { Download, FolderOpen, Upload } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { AppInfo, BackupPreview, UpdateState } from '../../shared/types'
import { HelpButton } from './help'
import { ErrorBar, errorText, FormDialog, Notice, Page } from './ui'

export function updateText(s: UpdateState): string {
  switch (s.status) {
    case 'idle': return 'Nog niet gecontroleerd.'
    case 'checking': return 'Controleren op updates.'
    case 'current': return 'Je gebruikt de nieuwste versie.'
    case 'offline': return 'Geen internetverbinding. Je kunt DRP gewoon blijven gebruiken.'
    case 'available': return `Versie ${s.version} is beschikbaar.`
    case 'downloading': return `Downloaden: ${s.percent}%`
    case 'downloaded': return `Versie ${s.version} staat klaar om te installeren.`
    case 'error': return s.message
  }
}

export function About({ update }: { update: UpdateState }) {
  const [info, setInfo] = useState<AppInfo | null>(null)
  useEffect(() => void window.drp.call('app.info').then(setInfo), [])
  const [backup, setBackup] = useState<BackupPreview | null>(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  async function attempt(work: () => Promise<void>) {
    setNotice('')
    setError('')
    try {
      await work()
    } catch (e) {
      setError(errorText(e))
    }
  }
  return (
    <Page title="Over DRP" help="about">
      <ErrorBar text={error} />
      <Notice text={notice} />
      <p className="dedication">
        Opgedragen aan Willem van Niel
        <small>Overleden op 4 april 2023</small>
      </p>
      <div className="settings">
        <div>
          <div className="main">
            <strong>Updates<HelpButton topic="updates" /></strong>
            <span role="status">{updateText(update)}</span>
          </div>
          {update.status === 'available' ? (
            <button className="primary" onClick={() => window.drp.call('updates.download')}>Downloaden</button>
          ) : update.status === 'downloaded' ? (
            <button className="primary" onClick={() => window.drp.call('updates.install')}>Installeren en herstarten</button>
          ) : (
            <button disabled={update.status === 'checking' || update.status === 'downloading'} onClick={() => window.drp.call('updates.check')}>Nu controleren</button>
          )}
        </div>
        <div>
          <div className="main">
            <strong>Back-up<HelpButton topic="backup" /></strong>
            <span>Bewaar alle gegevens in één bestand, bijvoorbeeld op een usb-stick, of zet ze terug.</span>
          </div>
          <button onClick={() => attempt(async () => setBackup(await window.drp.call('backup.pick')))}><Upload />Terugzetten</button>
          <button onClick={() => attempt(async () => {
            const path = await window.drp.call('backup.save')
            if (path) setNotice(`Back-up opgeslagen als ${path}`)
          })}><Download />Back-up maken</button>
        </div>
        <div>
          <div className="main">
            <strong>Gegevens op deze pc<HelpButton topic="dataFolder" /></strong>
            <span>{info?.dataFolder}</span>
          </div>
          <button onClick={() => window.drp.call('app.openDataFolder')}><FolderOpen />Map openen</button>
        </div>
        <div>
          <div className="main">
            <strong>Deelnemer &amp; Sponsor Registratie Programma</strong>
            <span>Versie {info?.version}, databaseversie {info?.dbVersion}</span>
            <span>Copyright © {new Date().getFullYear()} Alex van Niel</span>
          </div>
        </div>
      </div>
      {backup && (
        <FormDialog title="Back-up terugzetten?" help="backupRestore" submit="Terugzetten" danger onClose={() => setBackup(null)}
          onSubmit={async () => {
            await window.drp.call('backup.restore')
            setNotice('De back-up is teruggezet. De vorige gegevens staan nog in de map back-ups.')
          }}>
          <p>{backup.filename} van {new Date(backup.date).toLocaleString('nl-NL', { dateStyle: 'long', timeStyle: 'short' })}.</p>
          <p>Hierin staan {backup.competitions} wedstrijden, {backup.participants} deelnemers en {backup.sponsors} sponsoren.</p>
          <p>Alle gegevens die nu in DRP staan, worden vervangen. DRP bewaart er eerst een kopie van.</p>
        </FormDialog>
      )}
    </Page>
  )
}
