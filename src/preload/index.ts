import { contextBridge, ipcRenderer } from 'electron'
import type { Bridge, Frame } from '../shared/ipc'

const bridge: Bridge = {
  loadModel: () => ipcRenderer.invoke('model:load'),
  onFrame: (cb) => { ipcRenderer.on('pet:frame', (_e, f: Frame) => cb(f)) },
  setClickThrough: (on) => ipcRenderer.send('window:click-through', on),
  dragStart: () => ipcRenderer.send('drag:start'),
  dragEnd: () => ipcRenderer.send('drag:end'),
  openChat: () => ipcRenderer.send('chat:open'),
  onSay: (cb) => { ipcRenderer.on('pet:say', (_e, text: string) => cb(text)) },
  hasKey: () => ipcRenderer.invoke('key:has'),
  saveKey: (key) => ipcRenderer.invoke('key:save', key),
  chat: (message) => ipcRenderer.invoke('chat:send', message),
  transcribe: (wav) => ipcRenderer.invoke('chat:transcribe', wav)
}

contextBridge.exposeInMainWorld('sensei', bridge)
