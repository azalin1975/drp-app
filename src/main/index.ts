import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, session, shell } from 'electron'
import { readFile, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import type { Actions, ExportRequest, Result } from '../shared/types'
import { Chips } from './chips'
import { buildSheet, toCsv, toExcel, toHtml } from './export'
import { Importer } from './import'
import { Participants } from './participants'
import { schemaVersion } from './schema'
import { Store, UserError } from './store'
import { Subscriptions } from './subscriptions'
import { setupUpdates } from './updates'

// DRP_DATA is voor tests; DRP_SMOKE laat de app starten, controleren en direct afsluiten.
if (process.env.DRP_DATA) app.setPath('userData', process.env.DRP_DATA)
const smoke = process.env.DRP_SMOKE === '1'

// De app mag alleen voor de updatecontrole het internet op, dus Chromium zelf niet.
app.commandLine.appendSwitch('disable-background-networking')
app.commandLine.appendSwitch('disable-component-update')

let window: BrowserWindow | null = null
let store: Store
let lastExport = ''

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
      const ok = await window!.webContents.executeJavaScript('window.drp.call("competitions.list").then(Array.isArray)')
      app.exit(ok ? 0 : 1)
    })
  }
  if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) window.loadURL(process.env.ELECTRON_RENDERER_URL)
  else window.loadFile(join(import.meta.dirname, '../renderer/index.html'))
}

type Handlers = { [K in keyof Actions]: (...args: Parameters<Actions[K]>) => ReturnType<Actions[K]> | Promise<Awaited<ReturnType<Actions[K]>>> }

async function printPdf(html: string, landscape: boolean): Promise<Buffer> {
  const page = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false, spellcheck: false } })
  try {
    await page.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
    return await page.webContents.printToPDF({
      pageSize: 'A4',
      landscape,
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate:
        '<div style="font:7pt Arial;width:100%;text-align:center">Pagina <span class="pageNumber"></span> van <span class="totalPages"></span></div>',
      margins: { top: 0.5, bottom: 0.6, left: 0.45, right: 0.45 }
    })
  } finally {
    page.destroy()
  }
}

async function exportFile(request: ExportRequest): Promise<string | null> {
  const sheet = buildSheet(store, request)
  const kind = { csv: 'CSV-bestand', xlsx: 'Excel-bestand', pdf: 'PDF-bestand' }[request.format]
  const { canceled, filePath } = await dialog.showSaveDialog(window!, {
    defaultPath: join(app.getPath('documents'), `${sheet.filename}.${request.format}`),
    filters: [{ name: kind, extensions: [request.format] }]
  })
  if (canceled || !filePath) return null
  const bytes =
    request.format === 'csv' ? toCsv(sheet)
    : request.format === 'xlsx' ? await toExcel(sheet)
    : await printPdf(toHtml(sheet), sheet.widths.length > 6)
  try {
    await writeFile(filePath, bytes)
  } catch {
    throw new UserError('Opslaan is niet gelukt. Staat het bestand nog open in een ander programma?')
  }
  lastExport = filePath
  return filePath
}

function start(): void {
  Menu.setApplicationMenu(null)
  store = new Store(join(app.getPath('userData'), 'drp.sqlite'))
  const participants = new Participants(store)
  const importer = new Importer(store)
  const chips = new Chips(store)
  const subscriptions = new Subscriptions(store)
  const updates = setupUpdates(() => window)

  const handlers: Handlers = {
    'competitions.list': () => store.listCompetitions(),
    'competitions.save': (input) => store.saveCompetition(input),
    'competitions.remove': (nr) => store.removeCompetition(nr),
    'competitions.move': (nr, direction) => store.moveCompetition(nr, direction),
    'categories.list': () => store.listCategories(),
    'categories.save': (input) => store.saveCategory(input),
    'categories.remove': (nr) => store.removeCategory(nr),
    'participants.search': (query) => participants.search(query),
    'participants.get': (nr) => participants.get(nr),
    'participants.save': (input) => participants.save(input),
    'participants.remove': (nr) => participants.remove(nr),
    'participants.lookups': () => participants.lookups(),
    'participants.addClub': (nr, name) => participants.addClub(nr, name),
    'participants.removeClub': (nr, clubNr) => participants.removeClub(nr, clubNr),
    'participants.saveLicense': (nr, license) => participants.saveLicense(nr, license),
    'participants.removeLicense': (nr, license) => participants.removeLicense(nr, license),
    'import.last': () => importer.last(),
    'import.pick': async () => {
      const { filePaths } = await dialog.showOpenDialog(window!, {
        title: 'Deelnemerslijst kiezen',
        properties: ['openFile'],
        filters: [{ name: 'Deelnemerslijst', extensions: ['csv', 'txt'] }]
      })
      return filePaths[0] ? importer.load(basename(filePaths[0]), await readFile(filePaths[0])) : null
    },
    'import.run': () => importer.run(),
    'chips.list': () => chips.list(),
    'chips.add': (input) => chips.add(input),
    'chips.setState': (code, participantNr, active) => chips.setState(code, participantNr, active),
    'chips.remove': (code, participantNr) => chips.remove(code, participantNr),
    'chips.release': (code) => chips.release(code),
    'chips.releaseAll': () => chips.releaseAll(),
    'chips.removeDummies': () => chips.removeDummies(),
    'chips.nextDummy': () => chips.nextDummy(),
    'subscriptions.list': (competitionNr) => subscriptions.list(competitionNr),
    'subscriptions.save': (input) => subscriptions.save(input),
    'subscriptions.remove': (nrs) => subscriptions.remove(nrs),
    'subscriptions.nextNumber': (competitionNr, categoryNr) => subscriptions.nextNumber(competitionNr, categoryNr),
    'subscriptions.export': exportFile,
    'app.info': () => ({ version: app.getVersion(), dbVersion: schemaVersion, dataFolder: app.getPath('userData') }),
    'app.openDataFolder': async () => void (await shell.openPath(app.getPath('userData'))),
    'app.showLastExport': () => {
      if (lastExport) shell.showItemInFolder(lastExport)
    },
    'updates.state': () => updates.state(),
    'updates.check': () => updates.check(),
    'updates.download': () => updates.download(),
    'updates.install': () => updates.install()
  }
  ipcMain.handle('action', async (_event, action: keyof Actions, args: never[]): Promise<Result<unknown>> => {
    try {
      if (!Object.hasOwn(handlers, action)) throw new Error('Onbekende actie')
      return { ok: true, value: await (handlers[action] as (...a: never[]) => unknown)(...args) }
    } catch (error) {
      if (!(error instanceof UserError)) console.error(action, error)
      return { ok: false, error: error instanceof UserError ? error.message : 'Er ging iets mis bij het verwerken van de gegevens.' }
    }
  })

  // Anders haalt Chromium woordenlijsten op bij Google. Uitzetten alleen is niet genoeg: bij
  // elke start zoekt Chromium toch de woordenlijst, dus wijst het adres ervan nergens heen.
  session.defaultSession.setSpellCheckerDictionaryDownloadURL('http://127.0.0.1:9/')
  session.defaultSession.setSpellCheckerEnabled(false)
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
