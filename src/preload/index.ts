import { contextBridge, ipcRenderer } from 'electron'
import type { DrpApi, Result, UpdateState } from '../shared/types'

const api: DrpApi = {
  async call(action, ...args) {
    const result = (await ipcRenderer.invoke('action', action, args)) as Result<never>
    if (!result.ok) throw new Error(result.error)
    return result.value
  },
  onUpdate(listener) {
    const handler = (_event: unknown, state: UpdateState) => listener(state)
    ipcRenderer.on('updates:changed', handler)
    return () => ipcRenderer.removeListener('updates:changed', handler)
  }
}
contextBridge.exposeInMainWorld('drp', api)
