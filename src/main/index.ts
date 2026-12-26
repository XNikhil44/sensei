import { app, BrowserWindow, desktopCapturer, dialog, ipcMain, Menu, nativeImage, Notification, safeStorage, screen, shell, Tray } from 'electron'
import { execFile } from 'node:child_process'
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createPet, release, step, type Area, type Pet } from '../shared/pet'
import type { Frame, Result } from '../shared/ipc'
import { apply, context, emptyMemory, parseCommand, tick, type Memory } from '../shared/companion'
import { OPEN_LIST, parseAction, type Target } from '../shared/actions'
import { gestureFor, GESTURES, parseGesture, type GestureName } from '../shared/gestures'
import { DEFAULT_STYLE, DEFAULT_VOICE, streamSpeech, VOICES } from '../shared/voice'
import { askAboutScreen, askGemini, transcribe, DEFAULT_MODEL, MAX_TURNS, type Turn } from '../shared/brain'

const W = 260
const H = 420

let win: BrowserWindow
let tray: Tray
let pet: Pet
let grab: { dx: number; dy: number } | null = null

const settingsFile = () => join(app.getPath('userData'), 'settings.json')

function readSettings(): { model?: string; geminiModel?: string; key?: string; voice?: string; voiceStyle?: string } {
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
  win.on('closed', () => app.quit())
  if (process.env.ELECTRON_RENDERER_URL) win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else win.loadFile(join(__dirname, '../renderer/index.html'))
}

// --- Chat ---
let chatWin: BrowserWindow | null = null
let history: Turn[] = []

function openChat() {
  if (chatWin) return chatWin.focus()
  chatWin = new BrowserWindow({
    width: 340, height: 460, title: 'Shushi se baat karo', autoHideMenuBar: true,
    webPreferences: { preload: join(__dirname, '../preload/index.js') }
  })
  chatWin.on('closed', () => { chatWin = null })
  const url = process.env.ELECTRON_RENDERER_URL
  if (url) chatWin.loadURL(`${url}/chat.html`)
  else chatWin.loadFile(join(__dirname, '../renderer/chat.html'))
}

function loadKey(): string | null {
  try {
    const stored = readSettings().key
    return stored ? safeStorage.decryptString(Buffer.from(stored, 'base64')) : null
  } catch { return null }
}

// --- Bolna aur gestures ---
/** gesture ya baat ke dauran chalna roko */
function hold(seconds: number) {
  if (pet.mode === 'walk') pet = { ...pet, mode: 'idle', facing: 0 }
  if (pet.mode === 'idle') pet = { ...pet, timer: Math.max(pet.timer, seconds) }
}

function gesture(name: GestureName) {
  hold(Number.isFinite(GESTURES[name].seconds) ? GESTURES[name].seconds + 0.5 : 600)
  win.webContents.send('pet:gesture', name)
}

let speakTurn = 0
async function say(text: string) {
  const turn = ++speakTurn
  const mood = gestureFor(text)
  const { voice = DEFAULT_VOICE, voiceStyle = DEFAULT_STYLE } = readSettings()
  const key = loadKey()
  const stale = () => turn !== speakTurn || win.isDestroyed()
  let started = false
  const start = () => {
    started = true
    hold(Math.min(20, text.length / 12))
    if (mood) gesture(mood)
  }
  if (key && voice !== 'windows') {
    try {
      await streamSpeech(text, key, (pcm) => {
        if (stale()) return
        const first = !started
        if (first) start()
        win.webContents.send('pet:say', { pcm, first })
      }, voice, voiceStyle)
    } catch { /* neeche Windows ki awaaz */ }
  }
  if (started || stale()) return
  start()
  win.webContents.send('pet:say', { text })
}

// --- Memory (disk par encrypted) ---
const memoryFile = () => join(app.getPath('userData'), 'memory.bin')
let memory: Memory = emptyMemory()

function loadMemory() {
  if (!existsSync(memoryFile())) return
  try {
    memory = { ...emptyMemory(), ...JSON.parse(safeStorage.decryptString(readFileSync(memoryFile()))) }
  } catch {
    copyFileSync(memoryFile(), `${memoryFile()}.bak`) // kharab file ko overwrite hone se pehle bacha lo
  }
}

function saveMemory(next: Memory) {
  memory = next
  if (safeStorage.isEncryptionAvailable()) writeFileSync(memoryFile(), safeStorage.encryptString(JSON.stringify(next)))
}

function checkTimer() {
  if (win.webContents.isLoading()) return
  const done = tick(memory, Date.now())
  if (!done) return
  saveMemory(done.memory)
  void say(done.message)
  if (Notification.isSupported()) new Notification({ title: 'Shushi', body: done.message }).show()
}

// --- PC actions ---
async function openTarget(target: Target): Promise<void> {
  if (target.kind === 'url') return shell.openExternal(target.url)
  if (target.kind === 'folder') {
    const error = await shell.openPath(app.getPath(target.folder))
    if (error) throw new Error(error)
    return
  }
  // exe ka naam fixed list se aata hai, user ka koi text argument nahi banta
  await new Promise<void>((resolve, reject) => {
    const child = execFile(target.exe)
    child.once('spawn', () => resolve())
    child.once('error', reject)
  })
}

/** Sirf maangne par ek screenshot. Disk par save nahi hota. */
async function captureScreen(): Promise<string> {
  const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  const { width, height } = display.size
  const scale = Math.min(display.scaleFactor, 1600 / width)
  const hidden = [win, chatWin].filter((w): w is BrowserWindow => !!w && w.isVisible())
  hidden.forEach((w) => w.hide()) // Shushi aur chat screenshot mein na aayein
  try {
    await new Promise((r) => setTimeout(r, 300))
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: Math.round(width * scale), height: Math.round(height * scale) }
    })
    const source = sources.find((s) => s.display_id === String(display.id)) ?? sources[0]
    if (!source || source.thumbnail.isEmpty()) throw new Error('Screenshot nahi le paayi')
    return source.thumbnail.toJPEG(80).toString('base64')
  } finally {
    hidden.forEach((w) => w.showInactive())
    chatWin?.focus()
  }
}

ipcMain.on('chat:open', openChat)
ipcMain.handle('key:has', () => loadKey() !== null)
ipcMain.handle('key:save', (_e, key: unknown): Result => {
  if (typeof key !== 'string' || !key.trim()) return { ok: false, error: 'Key khali hai' }
  if (!safeStorage.isEncryptionAvailable()) return { ok: false, error: 'Is PC par encryption available nahi' }
  const encrypted = safeStorage.encryptString(key.trim()).toString('base64')
  writeFileSync(settingsFile(), JSON.stringify({ ...readSettings(), key: encrypted }))
  return { ok: true, text: '' }
})
ipcMain.handle('chat:send', async (_e, message: unknown): Promise<Result> => {
  if (typeof message !== 'string' || !message.trim()) return { ok: false, error: 'Message khali hai' }
  const command = parseCommand(message)
  if (command) {
    const done = apply(memory, command, Date.now())
    saveMemory(done.memory)
    void say(done.reply)
    return { ok: true, text: done.reply }
  }
  const move = parseGesture(message)
  if (move) {
    gesture(move)
    return { ok: true, text: move === 'sleep' ? 'Good night... zzz' : 'Ye lo!' }
  }
  const action = parseAction(message)
  const speak = (text: string): Result => {
    void say(text)
    return { ok: true, text }
  }
  if (action?.type === 'unknownApp') return speak(`"${action.name}" meri list mein nahi hai. Main ye khol sakti hoon: ${OPEN_LIST}.`)
  if (action?.type === 'open') {
    try {
      await openTarget(action.target)
      return speak(`${action.label} khol rahi hoon.`)
    } catch {
      return { ok: false, error: `${action.label} nahi khul paya. Kya ye installed hai?` }
    }
  }
  const key = loadKey()
  if (!key) return { ok: false, error: 'Pehle API key daalo' }
  const next: Turn[] = [...history, { role: 'user', text: message.slice(0, 2000) }]
  try {
    gesture('think')
    const model = readSettings().geminiModel ?? DEFAULT_MODEL
    const text = action?.type === 'screen'
      ? await askAboutScreen(action.question, await captureScreen(), key, model)
      : await askGemini(next, key, model, fetch, context(memory))
    history = [...next, { role: 'model' as const, text }].slice(-MAX_TURNS * 2)
    void say(text)
    return { ok: true, text }
  } catch (err) {
    gesture('shake')
    return { ok: false, error: err instanceof Error ? err.message : 'Kuch gadbad hui' }
  }
})

ipcMain.handle('chat:transcribe', async (_e, wav: unknown): Promise<Result> => {
  const key = loadKey()
  if (!key) return { ok: false, error: 'Pehle API key daalo' }
  if (!(wav instanceof Uint8Array) || wav.length > 2_000_000) return { ok: false, error: 'Recording sahi nahi hai' }
  try {
    return { ok: true, text: await transcribe(Buffer.from(wav).toString('base64'), key, readSettings().geminiModel) }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Kuch gadbad hui' }
  }
})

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
    { label: 'Chat kholo', click: openChat },
    { label: 'Shushi ko wapas lao', click: () => { pet = createPet(area()); win.showInactive() } },
    { label: 'Model badlo (.vrm)...', click: chooseModel },
    { label: 'Awaaz', submenu: [...VOICES, 'windows'].map((voice) => ({
      label: voice === 'windows' ? 'Windows (offline)' : voice,
      type: 'radio' as const,
      checked: (readSettings().voice ?? DEFAULT_VOICE) === voice,
      click: () => {
        writeFileSync(settingsFile(), JSON.stringify({ ...readSettings(), voice }))
        void say('Hello! Meri ye awaaz kaisi lagi?')
      }
    })) },
    { label: 'Dance', click: () => gesture('dance') },
    { type: 'separator' },
    { label: 'Band karo', click: () => app.quit() }
  ]))
}

function loop() {
  let last = Date.now()
  setInterval(() => {
    if (win.isDestroyed() || win.webContents.isDestroyed()) return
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
    const frame: Frame = { mode: pet.mode, facing: pet.facing, cursorX: cursor.x - x, cursorY: cursor.y - y, x, y }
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
  loadMemory()
  loop()
  setInterval(checkTimer, 1000)
})

app.on('window-all-closed', () => app.quit())
