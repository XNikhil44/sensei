import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, screen, Tray } from 'electron'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createPet, release, step, type Area, type Pet } from '../shared/pet'
import type { Frame } from '../shared/ipc'

const W = 260
const H = 420

let win: BrowserWindow
let tray: Tray
let pet: Pet
let grab: { dx: number; dy: number } | null = null

const settingsFile = () => join(app.getPath('userData'), 'settings.json')

function readSettings(): { model?: string } {
  try { return JSON.parse(readFileSync(settingsFile(), 'utf8')) } catch { return {} }
}

/** Pehle chuna hua model, phir assets/models/shushi.vrm, warna placeholder. */
function modelPath(): string {
  const dir = join(app.getAppPath(), 'assets', 'models')
  const picks = [readSettings().model, join(dir, 'shushi.vrm'), join(dir, 'placeholder.vrm')]
  return picks.find((p): p is string => !!p && existsSync(p))!
}

function area(): Area {
  const { workArea } = screen.getDisplayNearestPoint({ x: Math.round(pet?.x ?? 0) + W / 2, y: Math.round(pet?.y ?? 0) + H / 2 })
  return { minX: workArea.x, maxX: workArea.x + workArea.width - W, floorY: workArea.y + workArea.height - H }
}

function createWindow() {
  win = new BrowserWindow({
    width: W, height: H,
    frame: false, transparent: true, resizable: false, movable: false,
    alwaysOnTop: true, skipTaskbar: true, hasShadow: false, fullscreenable: false,
    webPreferences: { preload: join(__dirname, '../preload/index.js'), backgroundThrottling: false }
  })
  win.setAlwaysOnTop(true, 'screen-saver')
  if (process.env.ELECTRON_RENDERER_URL) win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else win.loadFile(join(__dirname, '../renderer/index.html'))
}

async function chooseModel() {
  const r = await dialog.showOpenDialog({ title: 'VRM model chuno', filters: [{ name: 'VRM', extensions: ['vrm'] }], properties: ['openFile'] })
  if (r.canceled) return
  writeFileSync(settingsFile(), JSON.stringify({ ...readSettings(), model: r.filePaths[0] }))
  win.reload()
}

function createTray() {
  const px = Buffer.alloc(16 * 16 * 4)
  for (let i = 0; i < px.length; i += 4) px.set([180, 105, 255, 255], i) // BGRA pink
  tray = new Tray(nativeImage.createFromBitmap(px, { width: 16, height: 16 }))
  tray.setToolTip('SENSEI - Shushi')
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Shushi ko wapas lao', click: () => { pet = createPet(area()); win.showInactive() } },
    { label: 'Model badlo (.vrm)...', click: chooseModel },
    { type: 'separator' },
    { label: 'Band karo', click: () => app.quit() }
  ]))
}

function loop() {
  let last = Date.now()
  setInterval(() => {
    if (win.isDestroyed()) return
    const now = Date.now()
    const dt = Math.min((now - last) / 1000, 0.05)
    last = now
    const cursor = screen.getCursorScreenPoint()
    if (grab) {
      const x = cursor.x - grab.dx
      const y = cursor.y - grab.dy
      if (dt > 0) pet = { ...pet, vx: (x - pet.x) / dt, vy: (y - pet.y) / dt }
      pet = { ...pet, x, y }
    } else {
      pet = step(pet, dt, area())
    }
    const x = Math.round(pet.x)
    const y = Math.round(pet.y)
    win.setBounds({ x, y, width: W, height: H })
    const frame: Frame = { mode: pet.mode, facing: pet.facing, cursorX: cursor.x - x, cursorY: cursor.y - y }
    win.webContents.send('pet:frame', frame)
  }, 16)
}

ipcMain.handle('model:load', () => readFileSync(modelPath()))
ipcMain.on('window:click-through', (_e, on: boolean) => win.setIgnoreMouseEvents(on, { forward: true }))
ipcMain.on('drag:start', () => {
  const c = screen.getCursorScreenPoint()
  grab = { dx: c.x - pet.x, dy: c.y - pet.y }
  pet = { ...pet, mode: 'drag', facing: 0, vx: 0, vy: 0 }
})
ipcMain.on('drag:end', () => {
  if (!grab) return
  grab = null
  pet = release(pet)
})

if (!app.requestSingleInstanceLock()) app.quit()
else app.whenReady().then(() => {
  pet = createPet(area())
  createWindow()
  createTray()
  loop()
})

app.on('window-all-closed', () => app.quit())
