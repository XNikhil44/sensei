// Gestures = time ke hisaab se bone poses. VRM 1.0 ke axes mein likhe hain (radians).
export type V3 = [number, number, number]
export type Bone =
  | 'spine' | 'chest' | 'neck' | 'head'
  | 'leftUpperArm' | 'rightUpperArm' | 'leftLowerArm' | 'rightLowerArm' | 'leftHand' | 'rightHand'
  | 'leftUpperLeg' | 'rightUpperLeg' | 'leftLowerLeg' | 'rightLowerLeg'
export type Face = 'happy' | 'relaxed' | 'surprised' | 'sad' | 'blink'

export interface Pose {
  bones: Partial<Record<Bone, V3>>
  face?: Partial<Record<Face, number>>
  /** poore body ki uchhaal (metres) aur ghumav (radians) */
  lift?: number
  turn?: number
}

export interface Gesture {
  seconds: number
  pose(t: number): Pose
}

const { sin, abs, PI, min, max } = Math

const ALL = {
  wave: { seconds: 2.4, pose: (t) => ({
    bones: { rightUpperArm: [0, 0, -0.25], rightLowerArm: [0, 0, -1.5 + sin(t * 11) * 0.4], rightHand: [0, 0, sin(t * 11 - 0.6) * 0.25],
      head: [0, 0, -0.12], spine: [0, 0, -0.04] },
    face: { happy: 1 } }) },
  nod: { seconds: 1.4, pose: (t) => ({ bones: { head: [max(0, sin(t * 9)) * 0.3, 0, 0], neck: [max(0, sin(t * 9)) * 0.1, 0, 0] }, face: { relaxed: 0.8 } }) },
  shake: { seconds: 1.5, pose: (t) => ({ bones: { head: [0.05, sin(t * 11) * 0.4, 0] }, face: { sad: 0.5 } }) },
  clap: { seconds: 2.2, pose: (t) => {
    const open = abs(sin(t * 12)) * 0.22
    return { bones: {
      leftUpperArm: [-0.33, 0, -1.26], rightUpperArm: [-0.33, 0, 1.26],
      leftLowerArm: [0, -2.05 + open, -0.55], rightLowerArm: [0, 2.05 - open, 0.55],
      head: [0.05, 0, sin(t * 6) * 0.08] }, face: { happy: 1 }, lift: abs(sin(t * 6)) * 0.015 }
  } },
  cheer: { seconds: 2, pose: (t) => ({
    bones: { leftUpperArm: [0, 0, 1.05 + sin(t * 10) * 0.1], rightUpperArm: [0, 0, -1.05 - sin(t * 10) * 0.1],
      leftLowerArm: [0, 0, 0.35], rightLowerArm: [0, 0, -0.35], head: [-0.15, 0, 0],
      leftLowerLeg: [abs(sin(t * 7)) * 0.5, 0, 0], rightLowerLeg: [abs(sin(t * 7)) * 0.5, 0, 0] },
    face: { happy: 1 }, lift: abs(sin(t * 7)) * 0.09 }) },
  dance: { seconds: 6, pose: (t) => {
    const beat = sin(t * 2 * PI * 1.6)
    const half = sin(t * PI * 1.6)
    return { bones: {
      spine: [0, beat * 0.08, half * 0.14], chest: [0, 0, -half * 0.08], head: [abs(beat) * 0.1, 0, -half * 0.18],
      leftUpperArm: [0, 0, -0.3 + half * 0.8], rightUpperArm: [0, 0, 0.3 + half * 0.8],
      leftLowerArm: [0, -0.6, 0.6 + beat * 0.3], rightLowerArm: [0, 0.6, -0.6 + beat * 0.3],
      leftUpperLeg: [-max(0, beat) * 0.3, 0, 0], leftLowerLeg: [max(0, beat) * 0.7, 0, 0],
      rightUpperLeg: [-max(0, -beat) * 0.3, 0, 0], rightLowerLeg: [max(0, -beat) * 0.7, 0, 0] },
      face: { happy: 1 }, lift: abs(beat) * 0.035,
      turn: t > 4 && t < 5.2 ? ((t - 4) / 1.2) * 2 * PI : 0 }
  } },
  stretch: { seconds: 3.5, pose: (t) => ({
    bones: { leftUpperArm: [0, 0, 1.3], rightUpperArm: [0, 0, -1.3], leftLowerArm: [0, 0, 0.2], rightLowerArm: [0, 0, -0.2],
      spine: [-0.08, 0, sin(t * 1.8) * 0.12], head: [-0.2, 0, 0] },
    face: { blink: 1 }, lift: 0.012 }) },
  think: { seconds: 3.5, pose: (t) => ({
    bones: { rightUpperArm: [-0.34, 0.71, 1.34], rightLowerArm: [0, 2.39, -0.08], leftUpperArm: [-0.1, 0, -1.28], leftLowerArm: [0, -0.25, -0.08],
      head: [-0.06, 0, 0.18 + sin(t * 1.5) * 0.03] },
    face: { relaxed: 0.4 } }) },
  shy: { seconds: 2.6, pose: (t) => ({
    bones: { leftUpperArm: [0.35, 0, -1.3], rightUpperArm: [0.35, 0, 1.3], head: [0.22, -0.25, 0.14],
      spine: [0.06, sin(t * 4) * 0.12, 0], leftUpperLeg: [0, 0, -0.04], rightUpperLeg: [0, 0, 0.04] },
    face: { happy: 0.6 } }) },
  bow: { seconds: 2, pose: () => ({ bones: { spine: [0.35, 0, 0], chest: [0.2, 0, 0], head: [0.15, 0, 0] }, face: { relaxed: 1 } }) },
  lookAround: { seconds: 3.5, pose: (t) => ({ bones: { head: [0, sin(t * 1.8) * 0.6, 0], chest: [0, sin(t * 1.8) * 0.12, 0] } }) },
  land: { seconds: 0.5, pose: () => ({
    bones: { leftUpperLeg: [-0.6, 0, 0], rightUpperLeg: [-0.6, 0, 0], leftLowerLeg: [1.1, 0, 0], rightLowerLeg: [1.1, 0, 0],
      spine: [0.25, 0, 0], leftUpperArm: [0, 0, -0.8], rightUpperArm: [0, 0, 0.8] },
    face: { surprised: 0.6 }, lift: -0.07 }) },
  sleep: { seconds: Infinity, pose: (t) => ({
    bones: { head: [0.35 + sin(t * 1.2) * 0.03, 0, 0.2], spine: [0.08 + sin(t * 1.2) * 0.02, 0, 0] },
    face: { blink: 1, relaxed: 0.5 } }) }
} satisfies Record<string, Gesture>

export type GestureName = keyof typeof ALL
export const GESTURES: Record<GestureName, Gesture> = ALL

/** shuru aur ant mein smooth */
export const weight = (t: number, seconds: number) => max(0, min(1, t / 0.25, (seconds - t) / 0.25))

export const IDLE_GESTURES: GestureName[] = ['stretch', 'lookAround', 'think', 'wave', 'shy']

const COMMANDS: [RegExp, GestureName][] = [
  [/^(?:dance|nach|naacho|nacho)(?: karo| karke dikhao| dikhao)?$/i, 'dance'],
  [/^(?:wave|bye bye|hi bolo)(?: karo)?$/i, 'wave'],
  [/^(?:clap|taali)(?: karo| bajao)?$/i, 'clap'],
  [/^(?:jump|cheer|kudo)(?: karo)?$/i, 'cheer'],
  [/^(?:stretch|angdai)(?: karo| lo)?$/i, 'stretch'],
  [/^(?:bow|namaste|jhuko)(?: karo)?$/i, 'bow'],
  [/^(?:so jao|sleep)$/i, 'sleep']
]

/** "dance karo" jaise seedhe commands */
export function parseGesture(input: string): GestureName | null {
  const s = input.trim().replace(/^shushi[, ]+/i, '').replace(/[.!?।]+$/, '')
  return COMMANDS.find(([re]) => re.test(s))?.[1] ?? null
}

/** Jawab ke text se mood ka gesture */
export function gestureFor(reply: string): GestureName | null {
  if (/\b(hi|hello|hey|namaste|bye)\b/i.test(reply)) return 'wave'
  if (/(shabash|congrat|badhai|poore!|great job|awesome)/i.test(reply)) return 'clap'
  if (/\b(yay|woohoo|party)\b/i.test(reply)) return 'cheer'
  if (/\b(sorry|nahi pata|maaf)\b/i.test(reply)) return 'shake'
  if (/\b(haan|bilkul|sure|theek hai|zaroor)\b/i.test(reply)) return 'nod'
  if (/(cute|pyaari|sweet ho|sharma)/i.test(reply)) return 'shy'
  return null
}
