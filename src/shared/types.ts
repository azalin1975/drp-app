export interface Competition {
  nr: number
  name: string
  eventdate: string
  ordering: number
  contributionLimit: number
  subscriptions: number
  sponsors: number
}
export interface CompetitionInput {
  nr?: number
  name: string
  eventdate: string
  contributionLimit: number
}
export interface Category {
  nr: number
  name: string
  alias: string
  subscriptions: number
}
export interface CategoryInput {
  nr?: number
  name: string
  alias: string
}

export const chipTypes = { imported: 0, dummy: 1, rented: 2, custom: 3, private: 4 } as const
export const chipTypeNames = ['Geïmporteerd', 'Dummy', 'Huur', 'Overig', 'Eigen']

export type ParticipantSort = 'nr' | 'name' | 'city' | 'ucicode'
export interface ParticipantQuery {
  text: string
  sort: ParticipantSort
  descending: boolean
  offset: number
  limit: number
}
export interface ParticipantRow {
  nr: number
  firstname: string
  middlename: string
  lastname: string
  city: string
  ucicode: string
  licenseNr: number | null
  licenseYear: number | null
  chips: string | null
}
export interface License {
  year: number
  barcode: number
  /** Ontbreekt bij een basislicentie. */
  nr?: number
  description?: string
}
export interface ParticipantChip {
  code: string
  type: number
  state: number
}
export interface ParticipantInput {
  /** Het bestaande bondslidnummer; ontbreekt bij een nieuwe deelnemer. */
  originalNr?: number
  nr: number
  firstname: string
  middlename: string
  lastname: string
  city: string
  ucicode: string
  uciId: number | null
  district: string
  department: string
}
export interface Participant extends ParticipantInput {
  clubs: { nr: number; name: string; imported: boolean }[]
  licenses: License[]
  basicLicenses: License[]
  chips: ParticipantChip[]
}
export interface Lookups {
  districts: string[]
  departments: string[]
  clubs: string[]
  descriptions: string[]
}

export interface ImportPreview {
  filename: string
  rows: number
  skipped: number
  existing: number
  missing: string[]
}
export interface ImportResult {
  added: number
  updated: number
  skipped: number
}
export interface LastImport {
  filename: string
  imported: string
}

export interface Chip extends ParticipantChip {
  participantNr: number
  participantName: string | null
}
export interface ChipInput {
  code: string
  type: number
  participantNr: number
}

export interface Subscription {
  nr: number
  categoryNr: number
  ordering: number
  participantNr: number
  name: string
  city: string
  licenseBarcode: number | null
  basicBarcode: number | null
  chips: string | null
}
export interface SubscriptionInput {
  nr?: number
  competitionNr: number
  categoryNr: number
  participantNr: number
  ordering: number
}

export type ExportLayout = 'mylapsField' | 'mylapsCriterium' | 'simple' | 'custom'
export type ExportFormat = 'csv' | 'xlsx' | 'pdf'
export interface ExportRequest {
  competitionNr: number
  categoryNr?: number
  subscriptionNrs?: number[]
  layout: ExportLayout
  format: ExportFormat
  columns?: string[]
  suffix: string
}
export const mylapsColumns = [
  'Barcodescanner', 'No', 'FirstName', 'LastName', 'Class', 'CarRegistration', 'DriverRegistration',
  'Transponder1', 'Transponder2', 'Transponder3', 'Additional1', 'Additional2', 'Additional3', 'Additional4',
  'Additional5', 'Additional6', 'Additional7', 'Additional8'
]
export const customColumns = [
  'categorie', 'bondslidnummer', 'licentienummer', 'barcode', 'licentie_omschrijving', 'ucicode', 'rugnummer',
  'voornaam', 'tussenvoegsel', 'achternaam', 'woonplaats', 'vereniging', 'transponders'
]

export interface SponsorInput {
  nr?: number
  name: string
  location: string
  slogan: string
  cents: number
  firstname: string
  middlename: string
  lastname: string
  address: string
  zipcode: string
  city: string
  phone: string
}
export interface Sponsor extends SponsorInput {
  nr: number
}
export interface Contribution {
  nr: number
  categoryNr: number
  sponsorNr: number
  sponsorName: string
  cents: number
  series: number[]
}
export interface ContributionAdd {
  competitionNr: number
  categoryNr?: number
  sponsorNr?: number
}
export interface PremiumRequest {
  competitionNr: number
  categoryNr?: number
  contributionNrs?: number[]
  series?: number[]
}

/** `keyId` is de naam van de sleutel die nodig is om de back-up te openen. */
export interface LockedBackup {
  filename: string
  keyId: string
}
export interface BackupPreview {
  encrypted: boolean
  filename: string
  date: string
  competitions: number
  participants: number
  sponsors: number
}

export interface KeyInfo {
  /** De gegevens zijn versleuteld met een sleutel die DRP niet heeft. */
  locked: boolean
  id: string
  /** De sleutel staat in de beveiligde opslag van Windows of Ubuntu. */
  secured: boolean
  /** De gebruiker heeft de herstelsleutel bewaard. */
  saved: boolean
}

export interface AppInfo {
  version: string
  dbVersion: number
  dataFolder: string
}
export type UpdateState =
  | { status: 'idle' | 'checking' | 'current' | 'offline' }
  | { status: 'available' | 'downloaded'; version: string }
  | { status: 'downloading'; percent: number }
  | { status: 'error'; message: string }

export type Result<T> = { ok: true; value: T } | { ok: false; error: string }

/** Alles wat de schermen aan het hoofdproces kunnen vragen. */
export interface Actions {
  'competitions.list': () => Competition[]
  'competitions.save': (input: CompetitionInput) => number
  'competitions.remove': (nr: number) => void
  'competitions.move': (nr: number, direction: 'up' | 'down') => void
  'categories.list': () => Category[]
  'categories.save': (input: CategoryInput) => number
  'categories.remove': (nr: number) => void
  'participants.search': (query: ParticipantQuery) => { total: number; items: ParticipantRow[] }
  'participants.get': (nr: number) => Participant
  'participants.save': (input: ParticipantInput) => number
  'participants.remove': (nr: number) => void
  'participants.lookups': () => Lookups
  'participants.addClub': (nr: number, name: string) => void
  'participants.removeClub': (nr: number, clubNr: number) => void
  'participants.saveLicense': (nr: number, license: License) => void
  'participants.removeLicense': (nr: number, license: License) => void
  'import.last': () => LastImport | null
  'import.pick': () => Promise<ImportPreview | null>
  'import.run': () => ImportResult
  'chips.list': () => Chip[]
  'chips.add': (input: ChipInput) => void
  'chips.setState': (code: string, participantNr: number, active: boolean) => void
  'chips.remove': (code: string, participantNr: number) => void
  'chips.release': (code: string) => void
  'chips.releaseAll': () => number
  'chips.removeDummies': () => number
  'chips.nextDummy': () => string | null
  'subscriptions.list': (competitionNr: number) => Subscription[]
  'subscriptions.save': (input: SubscriptionInput) => number
  'subscriptions.remove': (nrs: number[]) => void
  'subscriptions.nextNumber': (competitionNr: number, categoryNr: number) => number
  'subscriptions.export': (request: ExportRequest) => Promise<string | null>
  'sponsors.list': () => Sponsor[]
  'sponsors.save': (input: SponsorInput) => number
  'sponsors.remove': (nrs: number[]) => void
  'contributions.list': (competitionNr: number) => Contribution[]
  'contributions.add': (input: ContributionAdd) => number
  'contributions.remove': (nrs: number[]) => void
  'contributions.setSeries': (nr: number, series: number[]) => void
  'contributions.print': (request: PremiumRequest) => Promise<string | null>
  'backup.save': () => Promise<string | null>
  'backup.pick': () => Promise<BackupPreview | LockedBackup | null>
  'backup.unlock': (recoveryKey: string) => BackupPreview
  'backup.restore': () => void
  'key.info': () => KeyInfo
  'key.show': () => string
  'key.savePdf': () => Promise<string | null>
  'key.markSaved': () => void
  'key.unlock': (recoveryKey: string) => Promise<void>
  'key.retry': () => Promise<boolean>
  'key.startEmpty': () => Promise<void>
  'app.info': () => AppInfo
  'app.openDataFolder': () => Promise<void>
  'app.showLastExport': () => void
  'updates.state': () => UpdateState
  'updates.check': () => Promise<void>
  'updates.download': () => Promise<void>
  'updates.install': () => Promise<void>
}

export interface DrpApi {
  call<K extends keyof Actions>(action: K, ...args: Parameters<Actions[K]>): Promise<Awaited<ReturnType<Actions[K]>>>
  onUpdate(listener: (state: UpdateState) => void): () => void
}
