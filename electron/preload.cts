import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { MarkletDesktop } from './bridge.js'

const desktop: MarkletDesktop = {
  async readSource(file) {
    const path = webUtils.getPathForFile(file)
    if (path) return ipcRenderer.invoke('source:read', path)
  },
}
contextBridge.exposeInMainWorld('markletDesktop', desktop)
