import { contextBridge, ipcRenderer } from 'electron'
import type { DrpApi, Result, UpdateState } from '../shared/types'

async function call(channel: string, ...args: unknown[]) {
  const result = (await ipcRenderer.invoke(channel, ...args)) as Result<never>
  if (!result.ok) throw new Error(result.error)
  return result.value
}

const api: DrpApi = {
  competitions: {
    list: () => call('competitions:list'),
    save: (input) => call('competitions:save', input),
    remove: (nr) => call('competitions:remove', nr),
    move: (nr, direction) => call('competitions:move', nr, direction)
  },
  categories: {
    list: () => call('categories:list'),
    save: (input) => call('categories:save', input),
    remove: (nr) => call('categories:remove', nr)
  },
  app: { info: () => call('app:info'), openDataFolder: () => call('app:openDataFolder') },
  updates: {
    state: () => call('updates:state'),
    check: () => call('updates:check'),
    download: () => call('updates:download'),
    install: () => call('updates:install'),
    onChange: (listener) => {
      const handler = (_event: unknown, state: UpdateState) => listener(state)
      ipcRenderer.on('updates:changed', handler)
      return () => ipcRenderer.removeListener('updates:changed', handler)
    }
  }
}
contextBridge.exposeInMainWorld('drp', api)
