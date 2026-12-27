import { app, type BrowserWindow } from 'electron'
import updater from 'electron-updater'
import type { UpdateState } from '../shared/types'

const { autoUpdater } = updater
let state: UpdateState = { status: 'idle' }

export function setupUpdates(window: () => BrowserWindow | null) {
  const set = (next: UpdateState) => {
    state = next
    window()?.webContents.send('updates:changed', state)
  }
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = false
  // Testversies krijgen ook nieuwe testversies aangeboden; gewone versies niet.
  autoUpdater.allowPrerelease = app.getVersion().includes('-')
  autoUpdater.on('update-available', (info) => set({ status: 'available', version: info.version }))
  autoUpdater.on('update-not-available', () => set({ status: 'current' }))
  autoUpdater.on('download-progress', (p) => set({ status: 'downloading', percent: Math.round(p.percent) }))
  autoUpdater.on('update-downloaded', (info) => set({ status: 'downloaded', version: info.version }))
  // Fouten bij controleren en downloaden worden hieronder per actie afgehandeld. Hier blijft het
  // installeren over, bijvoorbeeld als iemand op Ubuntu het wachtwoordvenster annuleert.
  autoUpdater.on('error', (error) => {
    console.error(error)
    if (state.status === 'downloaded') set({ status: 'error', message: 'Installeren van de update is niet gelukt. Probeer het opnieuw.' })
  })

  return {
    state: () => state,
    async check() {
      if (!app.isPackaged) return set({ status: 'current' })
      if (state.status === 'checking' || state.status === 'downloading' || state.status === 'downloaded') return
      set({ status: 'checking' })
      try {
        await autoUpdater.checkForUpdates()
      } catch (error) {
        const text = String(error)
        const offline = /ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ERR_NETWORK|ENOTFOUND|ETIMEDOUT|ERR_CONNECTION/.test(text)
        set(offline ? { status: 'offline' } : { status: 'error', message: 'Controleren op updates is niet gelukt.' })
      }
    },
    async download() {
      if (state.status !== 'available') return
      set({ status: 'downloading', percent: 0 })
      try {
        await autoUpdater.downloadUpdate()
      } catch {
        set({ status: 'error', message: 'Downloaden van de update is niet gelukt.' })
      }
    },
    async install() {
      if (state.status === 'downloaded') {
        // Zonder vragen bijwerken en daarna opnieuw starten. Ubuntu vraagt hierbij om het wachtwoord.
        autoUpdater.quitAndInstall(true, true)
      }
    }
  }
}
