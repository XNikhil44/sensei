import type { Mode } from './pet'

export interface Frame {
  mode: Mode
  facing: -1 | 0 | 1
  /** cursor, window ke top-left ke hisaab se */
  cursorX: number
  cursorY: number
}

export interface Bridge {
  loadModel(): Promise<Uint8Array>
  onFrame(cb: (f: Frame) => void): void
  setClickThrough(on: boolean): void
  dragStart(): void
  dragEnd(): void
}
