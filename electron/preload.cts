import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { MarkletDesktop } from './bridge.js'

const desktop: MarkletDesktop = {
  async readSource(file) {
    const path = webUtils.getPathForFile(file)
    if (path) return ipcRenderer.invoke('source:read', path)
  },
  onOpen(listener) {
    const receive = (_event: unknown, file: Parameters<typeof listener>[0]) => listener(file)
    ipcRenderer.on('project:open', receive)
    return () => ipcRenderer.removeListener('project:open', receive)
  },
}
contextBridge.exposeInMainWorld('markletDesktop', desktop)
