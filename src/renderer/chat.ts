import type { Bridge } from '../shared/ipc'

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
  const result = await sensei.chat(message)
  add(result.ok ? 'model' : 'info', result.ok ? result.text : result.error)
  busy = false
})

refreshKey()
