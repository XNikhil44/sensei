import { app, BrowserWindow, desktopCapturer, dialog, ipcMain, Menu, nativeImage, Notification, safeStorage, screen, shell, Tray } from 'electron'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createPet, release, SIT_DROP, sitOn, step, stroll, walkCommand, type Area, type Pet } from '../shared/pet'
import type { Frame, Result } from '../shared/ipc'
import { apply, context, emptyMemory, parseCommand, tick, type Memory } from '../shared/companion'
import { findLedge, followLedge, type Win } from '../shared/ledge'
import { windowLister } from './windows'
import { watchFace, type Watcher } from './emotion'
import { cameraCommand, describeMood, emptyMood, emptyTally, focusReport, record, MOOD_LINES, observe, type MoodEvent, type Reading } from '../shared/mood'
import { emptyTracker, mirrorCommand, mirrorFace, SIGN_LINES, toMirror, track, type Body } from '../shared/mirror'
import { OPEN_LIST, parseAction, type Target } from '../shared/actions'
import { gestureFor, GESTURES, gestureSeconds, parseGesture, type GestureName } from '../shared/gestures'
import { pickIdle } from '../shared/gestures'
import { DEFAULT_STYLE, DEFAULT_VOICE, streamSpeech, VOICES } from '../shared/voice'
import { pokeEvent, react, type Event } from '../shared/reactions'
import { askAboutScreen, askGemini, transcribe, DEFAULT_MODEL, MAX_TURNS, type Turn } from '../shared/brain'

const W = 420 // letne ke liye chaudi; khali jagah click-through hai
const H = 420

let win: BrowserWindow
let tray: Tray
let pet: Pet
let grab: { dx: number; dy: number; toX: number; toY: number } | null = null

const settingsFile = () => join(app.getPath('userData'), 'settings.json')

function readSettings(): { model?: string; geminiModel?: string; key?: string; voice?: string; voiceStyle?: string; quiet?: boolean } {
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
  if (pet.mode === 'walk') pet = { ...pet, mode: 'idle', facing: 0, vx: 0, timer: 12 }
  if (pet.mode === 'idle') pet = { ...pet, timer: Math.max(pet.timer, seconds) }
}

let pendingGesture: GestureName | null = null
/** utha kar kahin baitha di gayi hai */
let perched = false
/** window ke neeche se baithne wali line tak (pixel) */
let perchDip = 0
/** kis window par baithi hai; null = taskbar */
let perchOn: { id: number; offset: number; hipY: number } | null = null
let sinceLook = 0

let lister: (() => Win[]) | null | undefined
/** khuli windows, screen ke logical pixel mein; Windows ke alawa khali */
function openWindows(): Win[] {
  if (lister === undefined) {
    try {
      lister = process.platform === 'win32' ? windowLister(process.pid) : null
    } catch (err) {
      console.warn('Windows ki list nahi mil paayi, sirf taskbar par baithegi:', err)
      lister = null
    }
  }
  return (lister?.() ?? []).map((w) => {
    const r = screen.screenToDipRect(null, { x: w.left, y: w.top, width: w.right - w.left, height: w.bottom - w.top })
    return { ...w, left: r.x, top: r.y, right: r.x + r.width, bottom: r.y + r.height }
  })
}

/** sar screen ke bahar na jaaye, isliye itni neeche wale kinare hi */
const highestLedge = (x: number, y: number) => screen.getDisplayNearestPoint({ x: Math.round(x), y: Math.round(y) }).workArea.y + 170

/** window hile to saath chale; band, chhoti ya dhak jaaye to utar aaye */
function ride(dt: number) {
  if (!perched || !perchOn || (sinceLook += dt) < 0.05) return
  sinceLook = 0
  const at = followLedge(openWindows(), perchOn.id, perchOn.offset, highestLedge(pet.x + W / 2, pet.y + perchOn.hipY))
  if (at) pet = sitOn(pet, at.x, at.top, perchOn.hipY, W)
  else getDown()
}

function getDown() {
  if (!perched) return false
  perched = false
  doing = null
  pet = release(pet)
  return true
}
function gesture(name: GestureName) {
  // baithi hui hai to beech ke reactions use khada na karein
  if (perched && name !== 'airSit') return
  const seconds = gestureSeconds(name, clipSeconds)
  hold(Number.isFinite(seconds) ? seconds + 0.5 : 3600)
  doing = { name, age: 0, auto: false }
  // Send the idle frame first, otherwise a tap mid-stride cancels its own gesture.
  if (pet.mode === 'idle') pendingGesture = name
}

// --- Apni zindagi: kab kya kare ---
/** window itni neeche khisakti hai taaki wo taskbar ke kinare par tik sake */
let seat = 0
function taskbarHeight(): number {
  const { bounds, workArea } = screen.getDisplayNearestPoint({ x: Math.round(pet.x) + W / 2, y: Math.round(pet.y) + H / 2 })
  return Math.max(0, bounds.y + bounds.height - (workArea.y + workArea.height))
}
let doing: { name: GestureName; age: number; auto: boolean } | null = null
let clipSeconds: Record<string, number> = {}
let nextIdle = 8
let still = 0
let lastCursor = ''

function life(dt: number, cursor: { x: number; y: number }) {
  const at = `${cursor.x},${cursor.y}`
  still = at === lastCursor ? still + dt : 0
  lastCursor = at

  if (doing) {
    doing.age += dt
    const hovering = cursor.x > pet.x && cursor.x < pet.x + W && cursor.y > pet.y && cursor.y < pet.y + H
    // apne aap soyi ho to mouse hilte hi jaage; kehne par soyi ho to paas aane par
    const wake = doing.name === 'sleep' && doing.age > 3 && still === 0 && (doing.auto || hovering)
    if (wake) {
      pet = { ...pet, timer: 3 }
      gesture('stretch')
    } else if (doing.age > gestureSeconds(doing.name, clipSeconds) || pet.mode !== 'idle') doing = null
  } else if (pet.mode === 'idle' && !grab) {
    if (still > 180) {
      gesture('sleep')
      doing!.auto = true
    } else if ((nextIdle -= dt) < 0) {
      nextIdle = 8 + Math.random() * 14
      gesture(pickIdle())
    }
  }

  const now = doing && pet.mode === 'idle' && !grab ? GESTURES[doing.name].pose(0) : null
  // jhaankte waqt itna neeche ki kamar se upar hi dikhe
  const target = perched ? 0 : now?.sink ? H * 0.45 : now?.drop ? taskbarHeight() : 0
  seat += (target - seat) * (1 - Math.exp(-dt * 3.5))
}

let speakTurn = 0
async function say(text: string, opts: { cache?: boolean; gesture?: GestureName | null; aloud?: string } = {}) {
  const turn = ++speakTurn
  const mood = opts.gesture !== undefined ? opts.gesture : gestureFor(text)
  win.webContents.send('pet:bubble', text)
  // bubble mein poora, awaaz mein `aloud` (mood ke numbers Google ko na jaayein)
  text = opts.aloud ?? text
  const { voice = DEFAULT_VOICE, voiceStyle = DEFAULT_STYLE } = readSettings()
  const key = loadKey()
  const stale = () => turn !== speakTurn || win.isDestroyed()
  let started = false
  const start = () => {
    started = true
    hold(Math.min(20, text.length / 12))
    if (mood) gesture(mood)
  }
  // fixed dialogues ki awaaz ek baar bankar PC par rakh lete hain: agli baar turant, bina quota
  const file = opts.cache
    ? join(app.getPath('userData'), 'voice', `${createHash('sha1').update(`${voice}|${voiceStyle}|${text}`).digest('hex')}.pcm`)
    : null
  if (file && voice !== 'windows' && existsSync(file)) {
    start()
    win.webContents.send('pet:say', { pcm: readFileSync(file), first: true })
    return
  }
  if (key && voice !== 'windows') {
    const chunks: Uint8Array[] = []
    try {
      await streamSpeech(text, key, (pcm) => {
        chunks.push(pcm)
        if (stale()) return
        const first = !started
        if (first) start()
        win.webContents.send('pet:say', { pcm, first })
      }, voice, voiceStyle)
      if (file) {
        mkdirSync(join(app.getPath('userData'), 'voice'), { recursive: true })
        writeFileSync(file, Buffer.concat(chunks))
      }
    } catch { /* neeche Windows ki awaaz */ }
  }
  if (started || stale()) return
  start()
  win.webContents.send('pet:say', { text })
}

// --- Reactions (uthane, chhoone, akele baithne par) ---
let impact = 0
let pokes: number[] = []
let lastLine = ''
let lastSpoke = 0

/** Gesture aur bubble turant; awaaz har 2.5s mein ek se zyada nahi. */
function reaction(event: Event, delay = 0) {
  const { line, gesture: move } = react(event, lastLine)
  lastLine = line
  setTimeout(() => {
    if (win.isDestroyed()) return
    if (move && pet.mode === 'idle') gesture(move)
    const now = Date.now()
    if (readSettings().quiet || (now - lastSpoke < 2500 && event !== 'hardLand')) return
    lastSpoke = now
    void say(line, { cache: true, gesture: null })
  }, delay * 1000)
}

/** kabhi kabhi khud se kuch bolti hai; focus timer ke waqt chup */
function chatter() {
  setTimeout(() => {
    if (!memory.focus && !chatWin && pet.mode === 'idle' && !readSettings().quiet) reaction('idle')
    chatter()
  }, (4 + Math.random() * 4) * 60_000)
}

// --- Chehre se mood (camera sirf user ke chalu karne par) ---
let watcher: Watcher | null = null
let mood = emptyMood()
let cameraReady = false
let tally = emptyTally()

/** focus khatam: report banao, save karo aur ginti saaf */
function takeReport(): string | null {
  const report = focusReport(tally)
  tally = emptyTally()
  if (report) saveMemory({ ...memory, report })
  return report
}

const MOOD_GESTURES: Record<MoodEvent, GestureName> = {
  happy: 'giggle', sad: 'heart', angry: 'think', surprised: 'lookAround', fearful: 'heart', back: 'wave'
}

// --- Mirror: user ke haath aur chehra copy karna ---
let mirroring = false
let tracker = emptyTracker()
let copiedFace: ReturnType<typeof mirrorFace> = null
let loveUntil = 0

function copyBody(body: Body) {
  if (!mirroring || !win) return
  const now = Date.now()
  const next = track(tracker, body, now)
  tracker = next.tracker
  // copy karte waqt na ghoomne jaaye, na so jaaye
  still = 0
  nextIdle = Math.max(nextIdle, 8)
  if (!perched && pet.mode === 'walk') hold(2)
  if (pet.mode === 'idle' && doing && (doing.auto || doing.name === 'sleep') && doing.name !== 'airSit') gesture('wave')
  if (next.sign) {
    if (next.sign === 'heart' || next.sign === 'fingerHeart') loveUntil = now + 2500
    if (!memory.focus && !readSettings().quiet) {
      const lines = SIGN_LINES[next.sign]
      void say(lines[Math.floor(Math.random() * lines.length)], { cache: true })
    }
    // do haathon ka dil: wo bhi sar par bada dil banati hai
    if (next.sign === 'heart') gesture('heart')
  }
  win.webContents.send('pet:mirror', { ...toMirror(body), face: copiedFace, love: now < loveUntil })
}

function setMirror(on: boolean): string {
  if (on && !watcher) setCamera(true)
  mirroring = on
  tracker = emptyTracker()
  copiedFace = null
  watcher?.mirror(on)
  if (!on) win?.webContents.send('pet:mirror', null)
  createMenu()
  return on ? 'Mirror mode chalu! Haath hilao, ungliyon se dil banao. Kandhe tak camera mein dikho.' : 'Mirror mode band.'
}

function seen(reading: Reading) {
  if (mirroring) copiedFace = mirrorFace(reading)
  const next = observe(mood, reading, Date.now())
  mood = next.mood
  if (memory.focus) tally = record(tally, reading, Date.now())
  // focus ke waqt chup
  if (!next.event || mirroring || memory.focus || readSettings().quiet || chatWin?.isFocused() || pet.mode !== 'idle') return
  const lines = MOOD_LINES[next.event]
  void say(lines[Math.floor(Math.random() * lines.length)], { cache: true, gesture: MOOD_GESTURES[next.event] })
}

function setCamera(on: boolean): string {
  if (on === !!watcher) {
    if (!on) return 'Camera band hi hai.'
    return cameraReady ? 'Camera chalu hai.' : 'Camera abhi khul raha hai, thoda ruko.'
  }
  cameraReady = false
  if (on) {
    mood = emptyMood()
    watcher = watchFace(join(app.getAppPath(), 'emotion', 'emotion.py'), seen, (error) => {
      watcher = null
      if (mirroring) setMirror(false)
      createMenu()
      void say(error)
    }, () => {
      cameraReady = true
      void say('Camera khul gaya, ab main tumhe dekh sakti hoon.')
    }, copyBody)
  } else {
    if (mirroring) setMirror(false)
    watcher?.stop()
    watcher = null
  }
  createMenu()
  return on ? 'Camera khol rahi hoon... Video PC se bahar nahi jaati.' : 'Camera band kar diya.'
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
  const report = takeReport()
  void say(report ? `${done.message}\n${report}` : done.message, { aloud: done.message })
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
  const copy = mirrorCommand(message)
  if (copy) {
    const text = setMirror(copy === 'on')
    void say(text)
    return { ok: true, text }
  }
  const camera = cameraCommand(message)
  if (camera === 'report') {
    const text = (memory.focus ? focusReport(tally) : memory.report)
      ?? 'Abhi koi report nahi hai. "camera on" karke focus shuru karo, jaise "25 minute focus".'
    void say(text, { aloud: 'Ye rahi aapki report.' })
    return { ok: true, text }
  }
  if (camera) {
    const text = camera === 'ask'
      ? (!watcher ? 'Camera band hai. "camera on" likho to dekh kar bataungi.'
        : cameraReady ? describeMood(mood) : 'Camera abhi khul raha hai, thoda ruko.')
      : setCamera(camera === 'on')
    void say(text)
    return { ok: true, text }
  }
  const command = parseCommand(message)
  if (command) {
    const done = apply(memory, command, Date.now())
    saveMemory(done.memory)
    let report: string | null = null
    if (command.type === 'focus') {
      tally = emptyTally()
      if (!watcher) done.reply += ' Mood report chahiye to "camera on" likho.'
    }
    if (command.type === 'stopFocus') report = takeReport()
    const text = report ? `${done.reply}\n${report}` : done.reply
    void say(text, { aloud: done.reply })
    return { ok: true, text }
  }
  const motion = walkCommand(message)
  if ((motion || parseGesture(message)) && getDown()) return { ok: true, text: 'Ek second, neeche aati hoon!' }
  if (motion) {
    if (pet.mode === 'drag' || pet.mode === 'fall') return { ok: true, text: 'Pehle mujhe neeche aane do!' }
    if (motion === 'stop') {
      hold(25)
      return { ok: true, text: 'Theek hai, yahin rukti hoon.' }
    }
    pet = stroll(pet, area())
    return { ok: true, text: pet.mode === 'walk' ? 'Chalo, thoda ghoom lein!' : 'Yahan chalne ki jagah kam hai.' }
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
      : await askGemini(next, key, model, fetch, [context(memory),
        // sirf chalu/band; chehra ya mood Google ko nahi jaata
        `Camera abhi ${!watcher ? 'band' : cameraReady ? 'chalu' : 'khul raha'} hai.`].filter(Boolean).join('\n\n'))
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
  createMenu()
}

/** camera ka tick sahi rahe isliye menu dobara bana sakte hain */
function createMenu() {
  tray?.setContextMenu(Menu.buildFromTemplate([
    { label: 'Chat kholo', click: openChat },
    { label: 'Shushi ko wapas lao', click: () => { perched = false; doing = null; seat = 0; pet = createPet(area()); win.showInactive() } },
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
    { label: 'Mirror mode (meri copy karo)', type: 'checkbox', checked: mirroring,
      click: () => void say(setMirror(!mirroring)) },
    { label: 'Camera se mood pehchano', type: 'checkbox', checked: !!watcher,
      click: (item) => { void say(setCamera(item.checked)) } },
    { label: 'Dance', click: () => { getDown(); gesture('dance') } },
    { label: 'Chup raho (dialogues band)', type: 'checkbox', checked: !!readSettings().quiet,
      click: (item) => writeFileSync(settingsFile(), JSON.stringify({ ...readSettings(), quiet: item.checked })) },
    { type: 'separator' },
    { label: 'Band karo', click: () => app.quit() }
  ]))
}

let poseBusy = true
ipcMain.on('pet:busy', (event, busy: unknown) => {
  if (event.sender === win.webContents && typeof busy === 'boolean') poseBusy = busy
})

function loop() {
  let placed = { x: NaN, y: NaN }
  let sent = ''
  let sentAt = 0
  let last = Date.now()
  setInterval(() => {
    if (win.isDestroyed() || win.webContents.isDestroyed()) return
    const now = Date.now()
    const dt = Math.min((now - last) / 1000, 0.05)
    last = now
    const cursor = screen.getCursorScreenPoint()
    if (grab) {
      // pakad jhatke se nahi, thodi der mein hip par aati hai
      const k = 1 - Math.exp(-dt * 14)
      grab.dx += (grab.toX - grab.dx) * k
      grab.dy += (grab.toY - grab.dy) * k
      const x = cursor.x - grab.dx
      const y = cursor.y - grab.dy
      if (dt > 0) pet = { ...pet, vx: pet.vx * 0.6 + ((x - pet.x) / dt) * 0.4, vy: pet.vy * 0.6 + ((y - pet.y) / dt) * 0.4 }
      pet = { ...pet, x, y }
    } else if (!perched) {
      // Wait for an ongoing pose, sleep or a nearby pointer before roaming.
      const hovering = Math.abs(cursor.x - pet.x - W / 2) < 75 && cursor.y >= pet.y + 50 && cursor.y < pet.y + H
      if (pet.mode === 'idle' && (poseBusy || hovering) && pet.timer < 1) hold(1)
      const before = pet
      pet = step(pet, dt, area())
      if (before.mode === 'fall') {
        impact = Math.max(impact, Math.abs(before.vy))
        if (pet.mode === 'idle') {
          reaction(impact > 1100 ? 'hardLand' : 'softLand', 0.6)
          impact = 0
        }
      }
    }
    ride(dt)
    life(dt, cursor)
    const x = Math.round(pet.x)
    const y = Math.round(pet.y + seat)
    if (x !== placed.x || y !== placed.y) {
      placed = { x, y }
      win.setBounds({ x, y, width: W, height: H })
    }
    const frame: Frame = { mode: pet.mode, facing: pet.facing, dip: perched ? perchDip : Math.round(seat), sitting: perched, cursorX: cursor.x - x, cursorY: cursor.y - y, x, y, vx: pet.vx, vy: pet.vy }
    if (pet.mode === 'walk') {
      frame.travel = { distance: Math.abs(pet.x - pet.startX), total: Math.abs(pet.targetX - pet.startX) }
    }
    // kuch badla hi nahi to bhejne ki zaroorat nahi
    const packed = JSON.stringify(frame)
    // (aadhe second mein ek baar phir bhi: renderer der se taiyar ho to chhoot na jaaye)
    if (packed !== sent || now - sentAt > 500) {
      sent = packed
      sentAt = now
      win.webContents.send('pet:frame', frame)
    }
    if (pendingGesture && pet.mode === 'idle') win.webContents.send('pet:gesture', pendingGesture)
    pendingGesture = null
  }, 16)
}

ipcMain.handle('model:load', () => readFileSync(modelPath()))
ipcMain.handle('anim:load', () => {
  const dir = join(app.getAppPath(), 'assets', 'animations')
  if (!existsSync(dir)) return {}
  return Object.fromEntries(readdirSync(dir)
    .filter((file) => /\.(vrma|json)$/i.test(file))
    .map((file) => [file.replace(/\.vrma$/i, ''), readFileSync(join(dir, file))]))
})
ipcMain.on('anim:lengths', (_e, lengths: unknown) => {
  if (lengths && typeof lengths === 'object') clipSeconds = lengths as Record<string, number>
})
ipcMain.on('window:click-through', (_e, on: boolean) => win.setIgnoreMouseEvents(on, { forward: true }))
ipcMain.on('drag:start', (_e, hipY: unknown) => {
  const c = screen.getCursorScreenPoint()
  doing = null
  perched = false
  pet = { ...pet, y: pet.y + seat }
  seat = 0
  const toY = typeof hipY === 'number' && hipY > 0 && hipY < H ? hipY : H / 2
  grab = { dx: c.x - pet.x, dy: c.y - pet.y, toX: W / 2, toY }
  pet = { ...pet, mode: 'drag', facing: 0, vx: 0, vy: 0 }
  impact = 0
  reaction('pickup')
})
ipcMain.on('pet:poke', (_e, part: unknown) => {
  hold(5)
  const next = pokeEvent(pokes, Date.now(), part === 'head' ? 'head' : 'body')
  pokes = next.times
  reaction(next.event)
})
ipcMain.on('drag:end', () => {
  if (!grab) return
  const hipY = grab.toY
  grab = null
  // sirf window ke upari kinare ya taskbar par; baaki jagah se neeche girti hai
  const x = pet.x + W / 2
  const y = pet.y + hipY + SIT_DROP
  const floor = area().floorY + H
  const thrown = Math.hypot(pet.vx, pet.vy) > 900
  const windows = thrown ? [] : openWindows()
  const ledge = thrown ? null : findLedge(windows, x, y, floor, highestLedge(x, y))
  if (!ledge) {
    pet = release(pet)
    return
  }
  pet = sitOn(pet, x, ledge.top, hipY, W)
  const on = windows.find((w) => w.id === ledge.id)
  perchOn = on ? { id: on.id, offset: x - on.left, hipY } : null
  perched = true
  perchDip = H - SIT_DROP - Math.round(hipY)
  gesture('airSit')
})

if (!app.requestSingleInstanceLock()) app.quit()
else app.whenReady().then(() => {
  pet = createPet(area())
  createWindow()
  createTray()
  loadMemory()
  loop()
  setInterval(checkTimer, 1000)
  chatter()
})

app.on('will-quit', () => watcher?.stop())
app.on('window-all-closed', () => app.quit())
