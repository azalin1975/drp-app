import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, session, shell } from 'electron'
import { join } from 'node:path'
import type { AppInfo, Result } from '../shared/types'
import { schemaVersion } from './schema'
import { Store, UserError } from './store'
import { setupUpdates } from './updates'

// DRP_DATA is voor tests; DRP_SMOKE laat de app starten, controleren en direct afsluiten.
if (process.env.DRP_DATA) app.setPath('userData', process.env.DRP_DATA)
const smoke = process.env.DRP_SMOKE === '1'

// De app mag alleen voor de updatecontrole het internet op, dus Chromium zelf niet.
app.commandLine.appendSwitch('disable-background-networking')
app.commandLine.appendSwitch('disable-component-update')

let window: BrowserWindow | null = null
let store: Store

function titleBar() {
  return { color: '#00000000', symbolColor: nativeTheme.shouldUseDarkColors ? '#ffffff' : '#1b1b1b', height: 44 }
}

function createWindow(): void {
  window = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 620,
    show: false,
    title: 'DRP',
    titleBarStyle: 'hidden',
    titleBarOverlay: titleBar(),
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#1b201e' : '#e9efec',
    webPreferences: { preload: join(import.meta.dirname, '../preload/index.cjs'), sandbox: true, contextIsolation: true, spellcheck: false }
  })
  window.once('ready-to-show', () => !smoke && window?.show())
  window.on('closed', () => (window = null))
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  if (smoke) {
    window.webContents.once('did-finish-load', async () => {
      const ok = await window!.webContents.executeJavaScript('window.drp.competitions.list().then(Array.isArray)')
      app.exit(ok ? 0 : 1)
    })
  }
  if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) window.loadURL(process.env.ELECTRON_RENDERER_URL)
  else window.loadFile(join(import.meta.dirname, '../renderer/index.html'))
}

function handle<A extends unknown[], T>(channel: string, action: (...args: A) => T | Promise<T>): void {
  ipcMain.handle(channel, async (_event, ...args): Promise<Result<T>> => {
    try {
      return { ok: true, value: await action(...(args as A)) }
    } catch (error) {
      if (!(error instanceof UserError)) console.error(channel, error)
      return { ok: false, error: error instanceof UserError ? error.message : 'Er ging iets mis bij het verwerken van de gegevens.' }
    }
  })
}

function start(): void {
  Menu.setApplicationMenu(null)
  store = new Store(join(app.getPath('userData'), 'drp.sqlite'))

  handle('competitions:list', () => store.listCompetitions())
  handle('competitions:save', (input: Parameters<Store['saveCompetition']>[0]) => store.saveCompetition(input))
  handle('competitions:remove', (nr: number) => store.removeCompetition(nr))
  handle('competitions:move', (nr: number, direction: 'up' | 'down') => store.moveCompetition(nr, direction))
  handle('categories:list', () => store.listCategories())
  handle('categories:save', (input: Parameters<Store['saveCategory']>[0]) => store.saveCategory(input))
  handle('categories:remove', (nr: number) => store.removeCategory(nr))
  handle('app:info', (): AppInfo => ({ version: app.getVersion(), dbVersion: schemaVersion, dataFolder: app.getPath('userData') }))
  handle('app:openDataFolder', async () => void (await shell.openPath(app.getPath('userData'))))

  const updates = setupUpdates(() => window)
  handle('updates:state', () => updates.state())
  handle('updates:check', () => updates.check())
  handle('updates:download', () => updates.download())
  handle('updates:install', () => updates.install())

  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  nativeTheme.on('updated', () => process.platform === 'win32' && window?.setTitleBarOverlay(titleBar()))
  createWindow()
  if (!smoke) setTimeout(() => void updates.check(), 5000)
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore()
    window?.focus()
  })
  app.on('window-all-closed', () => app.quit())
  app.on('will-quit', () => store?.close())
  app.whenReady().then(start).catch((error: unknown) => {
    console.error(error)
    if (!smoke) dialog.showErrorBox('DRP kan niet starten', error instanceof Error ? error.message : String(error))
    app.exit(1)
  })
}
