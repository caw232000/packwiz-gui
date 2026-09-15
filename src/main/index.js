import { app, shell, BrowserWindow, Menu } from 'electron'
import { join } from 'path'
import { pathToFileURL } from 'url'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { setupHandlers } from './handlers'
import { setUserAgent, buildUserAgent } from './userAgent'
import { safeExternalUrl } from '../shared/links'
import { homepage } from '../../package.json'

let mainWindow

/**
 * Electron ships no context menu by default, so right-clicking a text field
 * did nothing and paste was only reachable via Ctrl+V. This restores the
 * standard editing menu for every input in the app.
 */
function attachContextMenu(webContents) {
  webContents.on('context-menu', (event, params) => {
    const { isEditable, editFlags, selectionText } = params
    const template = []

    if (isEditable) {
      template.push(
        { role: 'undo', enabled: editFlags.canUndo },
        { role: 'redo', enabled: editFlags.canRedo },
        { type: 'separator' },
        { role: 'cut', enabled: editFlags.canCut },
        { role: 'copy', enabled: editFlags.canCopy },
        { role: 'paste', enabled: editFlags.canPaste },
        { type: 'separator' },
        { role: 'selectAll' }
      )
    } else if (selectionText && selectionText.trim()) {
      template.push({ role: 'copy' })
    }

    if (template.length === 0) return
    Menu.buildFromTemplate(template).popup({ window: BrowserWindow.fromWebContents(webContents) })
  })
}

/**
 * Only ever hand plain web links to the operating system. shell.openExternal
 * passes a URL to whichever program handles its scheme, so file:, ms-msdt: and
 * custom protocols could otherwise launch local programs.
 */
function openExternalSafely(url) {
  const safe = safeExternalUrl(url)
  if (safe) shell.openExternal(safe)
}

/**
 * The app is a single page and never navigates its own window. Anything that
 * tries to - a link without target="_blank", a redirect - is refused here, and
 * web links open in the browser instead.
 */
function lockNavigation(webContents, rendererUrl, indexFile) {
  const indexUrl = pathToFileURL(indexFile).href
  const isAppPage = (url) =>
    rendererUrl ? url.startsWith(rendererUrl) : url.split('#')[0] === indexUrl

  webContents.on('will-navigate', (event, legacyUrl) => {
    const url = event.url ?? legacyUrl
    if (isAppPage(url)) return
    event.preventDefault()
    openExternalSafely(url)
  })

  webContents.on('will-redirect', (event, legacyUrl) => {
    const url = event.url ?? legacyUrl
    if (!isAppPage(url)) event.preventDefault()
  })

  webContents.setWindowOpenHandler(({ url }) => {
    openExternalSafely(url)
    return { action: 'deny' }
  })
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 820,
    // The GitHub tab holds two columns of cards; below this it stops being usable.
    minWidth: 940,
    minHeight: 640,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      // Stated explicitly, even where these match Electron's defaults, so a
      // future change cannot quietly weaken them. The sandbox works because the
      // preload only uses contextBridge and ipcRenderer.
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true
    }
  })

  attachContextMenu(mainWindow.webContents)

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  const rendererUrl = is.dev ? process.env['ELECTRON_RENDERER_URL'] : null
  const indexFile = join(__dirname, '../renderer/index.html')
  lockNavigation(mainWindow.webContents, rendererUrl, indexFile)

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (rendererUrl) {
    mainWindow.loadURL(rendererUrl)
  } else {
    mainWindow.loadFile(indexFile)
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('io.github.caw232000.packwizgui')

  // Identify ourselves to Modrinth and GitHub with the real version and a
  // contact URL, as Modrinth's API terms ask.
  setUserAgent(buildUserAgent({ version: app.getVersion(), homepage }))

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  createWindow()

  // IPC setup
  setupHandlers()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
