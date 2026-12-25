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
  openChat(): void
  onSay(cb: (text: string) => void): void
  hasKey(): Promise<boolean>
  saveKey(key: string): Promise<Result>
  chat(message: string): Promise<Result>
  transcribe(wav: Uint8Array): Promise<Result>
}

export type Result = { ok: true; text: string } | { ok: false; error: string }
