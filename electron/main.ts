import { app, BrowserWindow, dialog, ipcMain, net, protocol } from 'electron'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { archiveLimits } from '@evidenceworks/document'
import { readLocalFile } from '@evidenceworks/document/local-file'
import { installMenu } from './menu.js'

const editorUrl = 'marklet://app/'
app.setName('Marklet')
app.setAppUserModelId('com.williamcotton.marklet')
if (process.platform === 'linux') app.setDesktopName('com.williamcotton.marklet.desktop')
const contentSecurityPolicy = [
  "default-src 'self'",
  "img-src 'self' data: blob:",
  "style-src 'self' 'unsafe-inline'",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-src 'none'",
].join('; ')

protocol.registerSchemesAsPrivileged([{
  scheme: 'marklet',
  privileges: { standard: true, secure: true, supportFetchAPI: true },
}])

async function serveEditor(request: Request) {
  const url = new URL(request.url)
  if (url.protocol !== 'marklet:' || url.host !== 'app') return new Response(null, { status: 404 })
  if (request.method !== 'GET') return new Response(null, { status: 405 })

  const root = join(app.getAppPath(), 'dist')
  try {
    const pathname = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)
    const filename = resolve(root, `.${pathname}`)
    const asset = relative(root, filename)
    if (!asset || asset === '..' || asset.startsWith(`..${sep}`) || isAbsolute(asset)) {
      return new Response(null, { status: 404 })
    }

    const response = await net.fetch(pathToFileURL(filename).href)
    if (asset !== 'index.html') return response

    const headers = new Headers(response.headers)
    headers.set('Content-Security-Policy', contentSecurityPolicy)
    return new Response(response.body, { status: response.status, headers })
  } catch {
    return new Response(null, { status: 404 })
  }
}

ipcMain.handle('source:read', (event, path: unknown) => {
  if (event.senderFrame !== event.sender.mainFrame || event.senderFrame?.url !== editorUrl ||
      typeof path !== 'string' || !isAbsolute(path)) throw new Error('Choose a local image.')
  return readLocalFile(path, archiveLimits.payload)
})

function openEditor(file?: { name: string; bytes: Uint8Array<ArrayBuffer> }) {
  const window = new BrowserWindow({
    title: 'Marklet',
    width: 1280,
    height: 850,
    minWidth: 420,
    minHeight: 580,
    backgroundColor: '#faf8f3',
    ...(process.platform === 'linux' ? { icon: join(app.getAppPath(), 'electron/resources/icon.png') } : {}),
    webPreferences: {
      preload: fileURLToPath(new URL('./preload.cjs', import.meta.url)),
      sandbox: true, contextIsolation: true, nodeIntegration: false,
    },
  })

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', event => event.preventDefault())
  if (file) window.webContents.once('did-finish-load', () => window.webContents.send('project:open', file))
  window.webContents.on('will-prevent-unload', event => {
    const choice = dialog.showMessageBoxSync(window, {
      type: 'warning',
      title: 'Unsaved Changes',
      message: 'Discard unsaved changes?',
      detail: 'Keep editing to save your project before closing Marklet.',
      buttons: ['Keep Editing', 'Discard Changes'],
      defaultId: 0,
      cancelId: 0,
    })
    // Prevent Electron from honoring the renderer's request to cancel closing.
    if (choice === 1) event.preventDefault()
  })
  void window.loadURL(editorUrl)
  return window
}

const documentExtension = /\.(marklet|ew-annotate|passage|webstamp|juxtapose)$/iu
const pendingDocuments: string[] = []
let ready = false

async function openDocument(path: string) {
  if (!documentExtension.test(path)) return
  if (!ready) { pendingDocuments.push(path); return }
  try {
    openEditor(await readLocalFile(path, archiveLimits.bytes))
  } catch (error) {
    dialog.showErrorBox('Could not open Marklet document', error instanceof Error ? error.message : String(error))
  }
}

function openArguments(args: string[], cwd: string) {
  for (const value of args.filter(argument => !argument.startsWith('-') && documentExtension.test(argument))) {
    try { void openDocument(value.startsWith('file://') ? fileURLToPath(value) : resolve(cwd, value)) } catch { /* Invalid file URL. */ }
  }
}

app.on('open-file', (event, path) => { event.preventDefault(); void openDocument(path) })
openArguments(process.argv.slice(app.isPackaged ? 1 : 2), process.cwd())
void app.whenReady().then(() => {
  protocol.handle('marklet', serveEditor)
  installMenu(() => openEditor(), editorUrl)
  ready = true
  if (!pendingDocuments.length) openEditor()
  for (const path of pendingDocuments.splice(0)) void openDocument(path)
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) openEditor()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
