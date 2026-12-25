import { contextBridge, ipcRenderer } from 'electron'
import type { Bridge, Frame } from '../shared/ipc'

const bridge: Bridge = {
  loadModel: () => ipcRenderer.invoke('model:load'),
  onFrame: (cb) => { ipcRenderer.on('pet:frame', (_e, f: Frame) => cb(f)) },
  setClickThrough: (on) => ipcRenderer.send('window:click-through', on),
  dragStart: () => ipcRenderer.send('drag:start'),
  dragEnd: () => ipcRenderer.send('drag:end')
}

contextBridge.exposeInMainWorld('sensei', bridge)
