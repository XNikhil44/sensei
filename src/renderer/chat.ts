import type { Bridge } from '../shared/ipc'
import { record } from './mic'

const { sensei } = window as unknown as { sensei: Bridge }
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const log = $('log')
const text = $<HTMLInputElement>('text')
const keyInput = $<HTMLInputElement>('key')

function add(kind: 'user' | 'model' | 'info', message: string) {
  const el = document.createElement('div')
  el.className = `msg ${kind}`
  el.textContent = message
  log.appendChild(el)
  log.scrollTop = log.scrollHeight
}

async function refreshKey() {
  const has = await sensei.hasKey()
  $('keyForm').hidden = has
  if (!has) add('info', 'Pehle apni free key daalo: aistudio.google.com/apikey')
}

$('keyForm').addEventListener('submit', async (e) => {
  e.preventDefault()
  const result = await sensei.saveKey(keyInput.value)
  keyInput.value = ''
  add('info', result.ok ? 'Key encrypt hokar save ho gayi' : result.error)
  if (result.ok) $('keyForm').hidden = true
})

let busy = false
$('chatForm').addEventListener('submit', async (e) => {
  e.preventDefault()
  const message = text.value.trim()
  if (!message || busy) return
  busy = true
  text.value = ''
  add('user', message)
  if (/screen (dekh|check)|dekho (meri )?screen|look at (my |the )?screen/i.test(message))
    add('info', 'Poori screen ka ek screenshot Gemini ko jayega')
  const result = await sensei.chat(message)
  add(result.ok ? 'model' : 'info', result.ok ? result.text : result.error)
  busy = false
})

const mic = $<HTMLButtonElement>('mic')
let recording: Awaited<ReturnType<typeof record>> | null = null
let micBusy = false

async function toggleMic() {
  if (micBusy || busy) return
  micBusy = true
  try {
    if (!recording) {
      recording = await record(toggleMic)
      mic.textContent = '⏹'
      add('info', 'Sun rahi hoon... rokne ke liye dobara dabao')
      return
    }
    const active = recording
    recording = null
    mic.textContent = '⏳'
    const heard = await sensei.transcribe(await active.stop())
    mic.textContent = '🎤'
    if (!heard.ok) return add('info', heard.error)
    text.value = heard.text.slice(0, 2000)
    $<HTMLFormElement>('chatForm').requestSubmit()
  } catch {
    recording = null
    mic.textContent = '🎤'
    add('info', 'Mic nahi chala. Windows Settings > Privacy > Microphone check karo')
  } finally {
    micBusy = false
  }
}
mic.addEventListener('click', toggleMic)

refreshKey()
