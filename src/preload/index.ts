import { contextBridge, ipcRenderer } from 'electron'
import type { Bridge, Frame, Say } from '../shared/ipc'
import type { GestureName } from '../shared/gestures'
import type { MirrorFrame } from '../shared/mirror'

const bridge: Bridge = {
  loadModel: () => ipcRenderer.invoke('model:load'),
  loadAnimations: () => ipcRenderer.invoke('anim:load'),
  animationLengths: (seconds) => ipcRenderer.send('anim:lengths', seconds),
  onFrame: (cb) => { ipcRenderer.on('pet:frame', (_e, f: Frame) => cb(f)) },
  setPoseBusy: (busy) => ipcRenderer.send('pet:busy', busy),
  setClickThrough: (on) => ipcRenderer.send('window:click-through', on),
  dragStart: (hipY) => ipcRenderer.send('drag:start', hipY),
  poke: (part) => ipcRenderer.send('pet:poke', part),
  onBubble: (cb) => { ipcRenderer.on('pet:bubble', (_e, text: string) => cb(text)) },
  dragEnd: () => ipcRenderer.send('drag:end'),
  openChat: () => ipcRenderer.send('chat:open'),
  onSay: (cb) => { ipcRenderer.on('pet:say', (_e, say: Say) => cb(say)) },
  onGesture: (cb) => { ipcRenderer.on('pet:gesture', (_e, name: GestureName) => cb(name)) },
  onMirror: (cb) => { ipcRenderer.on('pet:mirror', (_e, m: MirrorFrame | null) => cb(m)) },
  hasKey: () => ipcRenderer.invoke('key:has'),
  saveKey: (key) => ipcRenderer.invoke('key:save', key),
  chat: (message) => ipcRenderer.invoke('chat:send', message),
  transcribe: (wav) => ipcRenderer.invoke('chat:transcribe', wav)
}

contextBridge.exposeInMainWorld('sensei', bridge)
