import type { Travel } from './stride'
import type { Mode } from './pet'
import type { GestureName } from './gestures'
import type { MirrorFrame } from './mirror'

export interface Frame {
  mode: Mode
  travel?: Travel
  facing: -1 | 0 | 1
  /** baithte/lette waqt window taskbar par kitne pixel neeche khiski hai */
  dip: number; sitting?: boolean
  /** cursor, window ke top-left ke hisaab se */
  cursorX: number
  cursorY: number
  /** window ki screen position */
  x: number
  y: number
  /** window ki speed (pixels/s), jhoolne ke liye */
  vx: number
  vy: number
}

/** text = Windows awaaz se bolo; pcm = Gemini audio ka tukda (first = naya jawab) */
export type Say = { text: string } | { pcm: Uint8Array; first: boolean }

export interface Bridge {
  loadModel(): Promise<Uint8Array>
  /** assets/animations ki VRMA files, naam ke hisaab se */
  loadAnimations(): Promise<Record<string, Uint8Array>>
  animationLengths(seconds: Record<string, number>): void
  onFrame(cb: (f: Frame) => void): void
  setPoseBusy(busy: boolean): void
  setClickThrough(on: boolean): void
  /** hipY = window mein hip kitne pixel neeche hai */
  dragStart(hipY: number): void
  poke(part: 'head' | 'body'): void
  /** khade hue hip window mein kitne pixel neeche hai */
  onBubble(cb: (text: string) => void): void
  dragEnd(): void
  openChat(): void
  onSay(cb: (say: Say) => void): void
  onGesture(cb: (name: GestureName) => void): void
  /** camera se copy karne wali pose; null = band */
  onMirror(cb: (m: MirrorFrame | null) => void): void
  hasKey(): Promise<boolean>
  saveKey(key: string): Promise<Result>
  chat(message: string): Promise<Result>
  transcribe(wav: Uint8Array): Promise<Result>
}

export type Result = { ok: true; text: string } | { ok: false; error: string }
