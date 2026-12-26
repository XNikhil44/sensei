import type { Bridge } from '../shared/ipc'
import { record } from './mic'

const { sensei } = window as unknown as { sensei: Bridge }
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const log = $('log')
const text = $<HTMLInputElement>('text')
const keyInput = $<HTMLInputElement>('key')
const mic = $<HTMLButtonElement>('mic')
const shortcuts = document.querySelectorAll<HTMLButtonElement>('button[data-command]')
let busy = false
let recording: Awaited<ReturnType<typeof record>> | null = null
let micBusy = false

function add(kind: 'user' | 'model' | 'info', message: string) {
  $('welcome').hidden = true
  const el = document.createElement('div')
  el.className = 'msg ' + kind
  el.textContent = message
  log.appendChild(el)
  log.scrollTop = log.scrollHeight
}

function showKey(open: boolean) {
  $('keyForm').hidden = !open
  $('settings').setAttribute('aria-expanded', String(open))
  if (!open) keyInput.value = ''
  log.scrollTop = log.scrollHeight
}

$('settings').addEventListener('click', () => {
  showKey(!!$('keyForm').hidden)
  if (!$('keyForm').hidden) keyInput.focus()
})
sensei.hasKey().then((has) => showKey(!has))

$('keyForm').addEventListener('submit', async (e) => {
  e.preventDefault()
  const result = await sensei.saveKey(keyInput.value)
  keyInput.value = ''
  if (result.ok) showKey(false)
  add('info', result.ok ? 'Key encrypt hokar save ho gayi' : result.error)
})

function controls() {
  const locked = busy || micBusy || !!recording
  shortcuts.forEach((button) => { button.disabled = locked })
  $<HTMLButtonElement>('send').disabled = locked
  mic.disabled = busy || micBusy
  mic.setAttribute('aria-pressed', String(!!recording))
  mic.title = recording ? 'Recording roko' : 'Bolne ke liye dabao'
  $('status').textContent = recording ? 'Sun rahi hoon…' : micBusy ? 'Mic…' : busy ? 'Soch rahi hoon…' : 'Ready'
  $('typing').hidden = !busy
}

async function send(message: string) {
  if (!message || busy || micBusy || recording) return
  busy = true
  controls()
  add('user', message)
  if (/screen (dekh|check)|dekho (meri )?screen|look at (my |the )?screen/i.test(message))
    add('info', 'Poori screen ka ek screenshot Gemini ko jayega')
  try {
    const result = await sensei.chat(message)
    add(result.ok ? 'model' : 'info', result.ok ? result.text : result.error)
  } catch {
    add('info', 'Jawab nahi mila. Dobara try karo.')
  } finally {
    busy = false
    controls()
    log.scrollTop = log.scrollHeight
  }
}

$('chatForm').addEventListener('submit', (e) => {
  e.preventDefault()
  if (busy || micBusy || recording) return
  const message = text.value.trim()
  text.value = ''
  void send(message)
})
// A shortcut sends just its local command, leaving any typed draft intact.
shortcuts.forEach((button) => button.addEventListener('click', () => void send(button.dataset.command!)))

async function toggleMic() {
  if (micBusy || busy) return
  micBusy = true
  controls()
  try {
    if (!recording) {
      recording = await record(toggleMic)
      return
    }
    const active = recording
    recording = null
    controls()
    const heard = await sensei.transcribe(await active.stop())
    if (!heard.ok) return add('info', heard.error)
    micBusy = false
    await send(heard.text.slice(0, 2000).trim())
  } catch {
    recording = null
    add('info', 'Mic nahi chala. Windows Settings > Privacy > Microphone check karo')
  } finally {
    micBusy = false
    controls()
  }
}
mic.addEventListener('click', toggleMic)
