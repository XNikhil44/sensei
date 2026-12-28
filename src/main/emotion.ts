// emotion/emotion.py ko chalana aur uski JSON lines padhna.
import { spawn, type ChildProcess } from 'node:child_process'
import { createInterface } from 'node:readline'
import type { Emotion, Reading } from '../shared/mood'
import type { Body } from '../shared/mirror'

export interface Watcher { stop(): void; mirror(on: boolean): void }

/** Windows par `py`, baaki jagah `python3`; SENSEI_PYTHON se badal sakte ho */
function pythons(): [string, string[]][] {
  const own = process.env.SENSEI_PYTHON
  if (own) return [[own, []]]
  return process.platform === 'win32' ? [['python', []], ['py', ['-3']]] : [['python3', []], ['python', []]]
}

export function watchFace(
  script: string, onReading: (r: Reading) => void, onStop: (error: string) => void,
  onReady: () => void = () => {}, onBody: (b: Body) => void = () => {}, patience = 60_000
): Watcher {
  let child: ChildProcess | null = null
  let stopped = false
  let failed = ''
  let mirroring = false
  const tell = () => { if (child?.stdin?.writable) child.stdin.write(`mirror ${mirroring ? 'on' : 'off'}\n`) }
  // camera na khule to hamesha "chalu" na dikhe
  const deadline = setTimeout(() => {
    if (stopped) return
    stopped = true
    child?.kill()
    onStop(`Camera ${patience / 1000} second mein nahi khula. Terminal mein python emotion/emotion.py chala kar dekho.`)
  }, patience)

  const start = (options: [string, string[]][]) => {
    const [[exe, args], ...rest] = options
    let heard = false
    child = spawn(exe, [...args, script], { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true })
    child.stdin!.on('error', () => {}) // Python band ho chuka ho to chup
    if (mirroring) tell()
    const done = (error: string) => {
      if (stopped) return
      // ye Python nahi mila (ya Windows ka khali shortcut tha) to agla try karo
      if (!heard && rest.length) return start(rest)
      stopped = true
      clearTimeout(deadline)
      onStop(error)
    }
    let ended = false
    const end = (error: string) => { if (!ended) { ended = true; done(error) } }
    child.once('error', () => end('Python nahi mila. python.org se install karo.'))
    child.once('close', () => end(failed || (heard ? 'Camera wala process band ho gaya.' : 'Python nahi chala. Python install hai?')))
    createInterface({ input: child.stdout! }).on('line', (line) => {
      try {
        const data = JSON.parse(line) as { type: string; emotion?: Emotion; message?: string } & Partial<Body>
        heard = true
        if (stopped) return
        if (data.type === 'ready') { clearTimeout(deadline); onReady() }
        else if (data.type === 'face' && data.emotion) onReading(data.emotion)
        else if (data.type === 'noface') onReading('noface')
        else if (data.type === 'body' && data.hands) onBody({ hands: data.hands, face: data.face ?? null })
        else if (data.type === 'error') failed = data.message ?? 'Camera mein gadbad hui'
      } catch { /* JSON nahi to chhodo */ }
    })
  }
  start(pythons())

  return {
    mirror(on: boolean) {
      mirroring = on
      tell()
    },
    stop() {
      stopped = true
      clearTimeout(deadline)
      child?.stdin?.end() // Python camera chhod kar khud band hota hai
      const last = child
      setTimeout(() => { if (last?.exitCode === null) last.kill() }, 2000).unref()
    }
  }
}
