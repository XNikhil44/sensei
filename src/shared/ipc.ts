import type { Mode } from './pet'
import type { GestureName } from './gestures'

export interface Frame {
  mode: Mode
  facing: -1 | 0 | 1
  /** cursor, window ke top-left ke hisaab se */
  cursorX: number
  cursorY: number
  /** window ki screen position */
  x: number
  y: number
}

/** text = Windows awaaz se bolo; pcm = Gemini audio ka tukda (first = naya jawab) */
export type Say = { text: string } | { pcm: Uint8Array; first: boolean }

export interface Bridge {
  loadModel(): Promise<Uint8Array>
  onFrame(cb: (f: Frame) => void): void
  setClickThrough(on: boolean): void
  dragStart(): void
  dragEnd(): void
  openChat(): void
  onSay(cb: (say: Say) => void): void
  onGesture(cb: (name: GestureName) => void): void
  hasKey(): Promise<boolean>
  saveKey(key: string): Promise<Result>
  chat(message: string): Promise<Result>
  transcribe(wav: Uint8Array): Promise<Result>
}

export type Result = { ok: true; text: string } | { ok: false; error: string }
