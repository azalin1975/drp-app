export interface Competition {
  nr: number
  name: string
  eventdate: string
  ordering: number
  contributionLimit: number
  subscriptions: number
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

export interface DrpApi {
  competitions: {
    list(): Promise<Competition[]>
    save(input: CompetitionInput): Promise<number>
    remove(nr: number): Promise<void>
    move(nr: number, direction: 'up' | 'down'): Promise<void>
  }
  categories: {
    list(): Promise<Category[]>
    save(input: CategoryInput): Promise<number>
    remove(nr: number): Promise<void>
  }
  app: { info(): Promise<AppInfo>; openDataFolder(): Promise<void> }
  updates: {
    state(): Promise<UpdateState>
    check(): Promise<void>
    download(): Promise<void>
    install(): Promise<void>
    onChange(listener: (state: UpdateState) => void): () => void
  }
}
