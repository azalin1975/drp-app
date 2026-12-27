import { FolderOpen } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { AppInfo, UpdateState } from '../../shared/types'
import { Page } from './ui'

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
  useEffect(() => void window.drp.app.info().then(setInfo), [])
  const { updates } = window.drp
  return (
    <Page title="Over DRP">
      <div className="settings">
        <div>
          <div className="main">
            <strong>Updates</strong>
            <span role="status">{updateText(update)}</span>
          </div>
          {update.status === 'available' ? (
            <button className="primary" onClick={() => updates.download()}>Downloaden</button>
          ) : update.status === 'downloaded' ? (
            <button className="primary" onClick={() => updates.install()}>Installeren en herstarten</button>
          ) : (
            <button disabled={update.status === 'checking' || update.status === 'downloading'} onClick={() => updates.check()}>Nu controleren</button>
          )}
        </div>
        <div>
          <div className="main">
            <strong>Gegevens op deze pc</strong>
            <span>{info?.dataFolder}</span>
          </div>
          <button onClick={() => window.drp.app.openDataFolder()}><FolderOpen />Map openen</button>
        </div>
        <div>
          <div className="main">
            <strong>Deelnemer &amp; Sponsor Registratie Programma</strong>
            <span>Versie {info?.version}, databaseversie {info?.dbVersion}</span>
            <span>© 2013–{new Date().getFullYear()} Wivani, geschreven door Alex van Niel</span>
          </div>
        </div>
      </div>
    </Page>
  )
}
