import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, safeStorage, session, shell } from 'electron'
import { existsSync, renameSync, statSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import type { Actions, ExportRequest, Result } from '../shared/types'
import { backupKeyId, inspectBackup, protectBackups, restoreBackup, saveBackup } from './backup'
import { Chips } from './chips'
import { fileState, fits, protectDatabase } from './cipher'
import { buildSheet, keyHtml, premiumHtml, toCsv, toExcel, toHtml } from './export'
import { Importer } from './import'
import { type Key, KeyFile, makeKey, parseKey, type SecretStorage } from './key'
import { Participants } from './participants'
import { schemaVersion } from './schema'
import { Sponsors } from './sponsors'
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

const fileKinds = { csv: 'CSV-bestand', xlsx: 'Excel-bestand', pdf: 'PDF-bestand', drp: 'Back-up van DRP' }

/** Vraagt waar het bestand moet komen en schrijft het. Geeft null als de gebruiker annuleert. */
async function saveAs(filename: string, format: keyof typeof fileKinds, write: (path: string) => Promise<void> | void): Promise<string | null> {
  const { canceled, filePath } = await dialog.showSaveDialog(window!, {
    defaultPath: join(app.getPath('documents'), `${filename}.${format}`),
    filters: [{ name: fileKinds[format], extensions: [format] }]
  })
  if (canceled || !filePath) return null
  try {
    await write(filePath)
  } catch (error) {
    console.error(error)
    throw new UserError('Opslaan is niet gelukt. Staat het bestand nog open in een ander programma?')
  }
  lastExport = filePath
  return filePath
}

function exportFile(request: ExportRequest): Promise<string | null> {
  const sheet = buildSheet(store, request)
  return saveAs(sheet.filename, request.format, async (path) =>
    writeFile(
      path,
      request.format === 'csv' ? toCsv(sheet)
      : request.format === 'xlsx' ? await toExcel(sheet)
      : await printPdf(toHtml(sheet), sheet.widths.length > 6)
    )
  )
}

/** Wacht niet eindeloos op een sleutelhanger die geen antwoord geeft. */
function withTimeout<T>(work: Promise<T>): Promise<T> {
  return Promise.race([work, new Promise<never>((_, reject) => setTimeout(() => reject(new Error('geen antwoord')), 60_000).unref())])
}

const systemStorage: SecretStorage = {
  // Zonder sleutelhanger gebruikt Chromium op Linux een vast wachtwoord. Dat beveiligt niets.
  available: async () =>
    (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text') &&
    (await withTimeout(safeStorage.isAsyncEncryptionAvailable())),
  encrypt: async (text) => (await withTimeout(safeStorage.encryptStringAsync(text))).toString('base64'),
  decrypt: async (sealed) => (await withTimeout(safeStorage.decryptStringAsync(Buffer.from(sealed, 'base64')))).result
}

const badKey = 'Deze herstelsleutel klopt niet. Controleer of je alle 28 tekens goed hebt overgenomen.'

async function start(): Promise<void> {
  Menu.setApplicationMenu(null)
  const data = app.getPath('userData')
  const database = join(data, 'drp.sqlite')
  const backups = join(data, 'back-ups')
  const keys = new KeyFile(join(data, 'sleutel.json'), systemStorage)
  let locked = false
  store = new Store(database)

  /** Opent de gegevens. Past er geen sleutel, dan blijft DRP op slot en verandert er niets aan de bestanden. */
  async function openData(): Promise<boolean> {
    let key = await keys.load()
    const encrypted = fileState(database) === 'encrypted'
    locked = encrypted && !(key && fits(database, key))
    if (locked) return false
    if (!key) {
      key = makeKey()
      await keys.use(key, false)
    }
    protectDatabase(database, key)
    protectBackups(backups, key)
    store.open(key)
    return true
  }
  await openData()

  const participants = new Participants(store)
  const importer = new Importer(store)
  const chips = new Chips(store)
  const subscriptions = new Subscriptions(store)
  const sponsors = new Sponsors(store)
  let backup: { path: string; key: Key | null } | null = null
  const updates = setupUpdates(() => window)

  function previewBackup(path: string, key: Key | null) {
    const preview = { ...inspectBackup(path, key, backups), filename: basename(path), date: statSync(path).mtime.toISOString() }
    backup = { path, key }
    return preview
  }
  let lockedBackup = ''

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
    'sponsors.list': () => sponsors.list(),
    'sponsors.save': (input) => sponsors.save(input),
    'sponsors.remove': (nrs) => sponsors.remove(nrs),
    'contributions.list': (competitionNr) => sponsors.contributions(competitionNr),
    'contributions.add': (input) => sponsors.addContributions(input),
    'contributions.remove': (nrs) => sponsors.removeContributions(nrs),
    'contributions.setSeries': (nr, series) => sponsors.setSeries(nr, series),
    'contributions.print': (request) => {
      const { filename, pages } = sponsors.premiums(request)
      return saveAs(filename, 'pdf', async (path) => writeFile(path, await printPdf(premiumHtml(pages), false)))
    },
    'backup.save': () => {
      const now = new Date()
      const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
      return saveAs(`DRP back-up ${date}`, 'drp', (path) => saveBackup(store, path))
    },
    'backup.pick': async () => {
      const { filePaths } = await dialog.showOpenDialog(window!, {
        title: 'Back-up kiezen',
        properties: ['openFile'],
        filters: [{ name: fileKinds.drp, extensions: ['drp'] }]
      })
      if (!filePaths[0]) return null
      const keyId = backupKeyId(filePaths[0])
      if (keyId === null || keyId === store.key!.id) return previewBackup(filePaths[0], keyId === null ? null : store.key)
      lockedBackup = filePaths[0]
      return { filename: basename(filePaths[0]), keyId }
    },
    'backup.unlock': (text) => {
      const key = parseKey(text)
      if (!key) throw new UserError(badKey)
      const needed = backupKeyId(lockedBackup)
      if (key.id !== needed) throw new UserError(`Dit is sleutel ${key.id}. Voor deze back-up is sleutel ${needed} nodig.`)
      return previewBackup(lockedBackup, key)
    },
    'backup.restore': () => {
      if (!backup) throw new UserError('Kies eerst een back-up.')
      restoreBackup(store, backup.path, backup.key, backups)
      backup = null
    },
    'key.info': () => ({ locked, id: keys.key?.id ?? '', secured: keys.secured, saved: keys.saved }),
    'key.show': () => store.key!.text,
    'key.savePdf': async () => {
      const { id, text } = store.key!
      const path = await saveAs(`DRP herstelsleutel ${id}`, 'pdf', async (path) => writeFile(path, await printPdf(keyHtml(id, text), false)))
      if (path) keys.markSaved()
      return path
    },
    'key.markSaved': () => keys.markSaved(),
    'key.unlock': async (text) => {
      if (!locked) return
      const key = parseKey(text)
      if (!key) throw new UserError(badKey)
      if (!fits(database, key)) throw new UserError(`Dit is sleutel ${key.id}. Die hoort niet bij de gegevens op deze pc.`)
      // Wie de sleutel kan invullen, heeft hem bewaard.
      await keys.use(key, true)
      store.open(key)
      locked = false
    },
    'key.retry': async () => !locked || (await openData()),
    'key.startEmpty': async () => {
      if (!locked) return
      const stamp = new Date().toISOString().slice(0, 19).replace('T', ' ').replaceAll(':', '')
      for (const end of ['-wal', '-shm', '']) {
        if (existsSync(database + end)) renameSync(database + end, join(data, `vergrendeld ${stamp}.sqlite${end}`))
      }
      const key = makeKey()
      await keys.use(key, false)
      store.open(key)
      locked = false
    },
    'app.info': () => ({ version: app.getVersion(), dbVersion: schemaVersion, dataFolder: data }),
    'app.openDataFolder': async () => void (await shell.openPath(data)),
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
  // Alleen de camera mag, voor het scannen van streepjescodes. De microfoon en al het andere niet.
  session.defaultSession.setPermissionRequestHandler((contents, permission, callback, details) => {
    const types = 'mediaTypes' in details ? details.mediaTypes ?? [] : []
    callback(permission === 'media' && contents === window?.webContents && types.length > 0 && types.every((type) => type === 'video'))
  })
  nativeTheme.on('updated', () => window?.setTitleBarOverlay(titleBar()))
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
