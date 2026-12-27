// Gestures = time ke hisaab se bone poses. VRM 1.0 ke axes mein likhe hain (radians).
export type V3 = [number, number, number]
export type Bone =
  | 'hips' | 'spine' | 'chest' | 'neck' | 'head' | 'leftFoot' | 'rightFoot'
  | 'leftUpperArm' | 'rightUpperArm' | 'leftLowerArm' | 'rightLowerArm' | 'leftHand' | 'rightHand'
  | 'leftUpperLeg' | 'rightUpperLeg' | 'leftLowerLeg' | 'rightLowerLeg'
export type Hand = 'fist' | 'peace'
export type Face = 'happy' | 'relaxed' | 'surprised' | 'sad' | 'angry' | 'blink' | 'blinkLeft'
export type Effect = 'hearts' | 'sparkle' | 'notes' | 'zzz' | 'anger' | 'sweat' | 'question' | 'stars'

export interface Pose {
  bones: Partial<Record<Bone, V3>>
  face?: Partial<Record<Face, number>>
  left?: Hand
  right?: Hand
  /** poore body ki uchhaal (metres) aur ghumav (radians) */
  lift?: number
  turn?: number
  /** 1 = baithna/letna: body zameen par tiki rahe */
  drop?: number
  /** sirf kamar taskbar par tike, pair neeche latkein */
  seat?: boolean
  /** taskbar ke neeche wala hissa chhup jaata hai (jhaankna) */
  sink?: boolean
  /** lete hue gardan kamar se kitni oonchi (metres) */
  rest?: number
  /** poora body tedha (letna), radians */
  roll?: number
  /** gaal laal, 0..1 */
  blush?: number
  /** sar ke upar udne wali cheez */
  fx?: Effect
}

export interface Gesture {
  seconds: number
  pose(t: number): Pose
}

const { sin, abs, PI, min, max } = Math

// taskbar ke kinare seedha baithna: ghutne saath, pindli neeche latakti, haath god mein
const perchPose = (t: number): Pose => {
    const a = max(0, sin(t * 2.6)), b = max(0, -sin(t * 2.6))
    return { bones: {
      leftUpperLeg: [-1.5, 0, -0.035], rightUpperLeg: [-1.5, 0, 0.035],
      leftLowerLeg: [1.5 - a * 0.5, 0, 0], rightLowerLeg: [1.5 - b * 0.5, 0, 0],
      leftFoot: [a * 0.25, 0, 0], rightFoot: [b * 0.25, 0, 0],
      leftUpperArm: [0, -0.18, -1.25], leftLowerArm: [0, -1.08, -0.6],
      rightUpperArm: [0, 0.18, 1.25], rightLowerArm: [0, 1.08, 0.6],
      spine: [0.04, 0, sin(t * 1.4) * 0.035], chest: [0.03, 0, 0],
      head: [0.03, -0.2 + sin(t * 0.5) * 0.18, sin(t * 1.4) * 0.1] },
      drop: 1, seat: true, turn: 0.35, face: { happy: t % 9 > 6 ? 0.9 : 0, relaxed: 0.45 }, fx: t % 9 > 6 ? 'notes' : undefined }
}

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
      face: { happy: 1 }, lift: abs(beat) * 0.035, fx: 'notes',
      turn: t > 4 && t < 5.2 ? ((t - 4) / 1.2) * 2 * PI : 0 }
  } },
  stretch: { seconds: 3.5, pose: (t) => ({
    bones: { leftUpperArm: [0, 0, 1.3], rightUpperArm: [0, 0, -1.3], leftLowerArm: [0, 0, 0.2], rightLowerArm: [0, 0, -0.2],
      spine: [-0.08, 0, sin(t * 1.8) * 0.12], head: [-0.2, 0, 0] },
    face: { blink: 1 }, lift: 0.012 }) },
  think: { seconds: 3.5, pose: (t) => ({
    fx: 'question', bones: { rightUpperArm: [-0.34, 0.71, 1.34], rightLowerArm: [0, 2.39, -0.08], leftUpperArm: [-0.1, 0, -1.28], leftLowerArm: [0, -0.25, -0.08],
      head: [-0.06, 0, 0.18 + sin(t * 1.5) * 0.03] },
    face: { relaxed: 0.4 } }) },
  shy: { seconds: 2.6, pose: (t) => ({
    bones: { leftUpperArm: [0.35, 0, -1.3], rightUpperArm: [0.35, 0, 1.3], head: [0.22, -0.25, 0.14],
      spine: [0.06, sin(t * 4) * 0.12, 0], leftUpperLeg: [0, 0, -0.04], rightUpperLeg: [0, 0, 0.04] },
    face: { happy: 0.6 }, blush: 1 }) },
  bow: { seconds: 2, pose: () => ({ bones: { spine: [0.35, 0, 0], chest: [0.2, 0, 0], head: [0.15, 0, 0] }, face: { relaxed: 1 } }) },
  peace: { seconds: 2.6, pose: (t) => ({
    bones: { rightUpperArm: [-0.6, -0.18, 1.14], rightLowerArm: [0, 2.37, 0.05], head: [0, 0, 0.2 + sin(t * 5) * 0.03],
      spine: [0, 0, 0.07], leftUpperArm: [0, 0, -1.1] },
    right: 'peace', face: { happy: 1 } }) },
  nyan: { seconds: 3, pose: (t) => {
    const paw = sin(t * 8) * 0.12
    return { bones: {
      leftUpperArm: [-0.26, 0, -1.39], leftLowerArm: [0, -2.42 + paw, 0], rightUpperArm: [-0.26, 0, 1.39], rightLowerArm: [0, 2.42 + paw, 0],
      head: [0, 0, sin(t * 4) * 0.18], spine: [0, 0, -sin(t * 4) * 0.06] },
      left: 'fist', right: 'fist', face: { happy: 1 }, lift: abs(sin(t * 8)) * 0.012, fx: 'sparkle', blush: 0.5 }
  } },
  heart: { seconds: 2.8, pose: (t) => ({
    bones: { leftUpperArm: [0, -0.36, 0.97], leftLowerArm: [0, -1.4, 1.37], rightUpperArm: [0, 0.36, -0.97], rightLowerArm: [0, 1.4, -1.37],
      head: [0, 0, sin(t * 3) * 0.14], spine: [0, 0, sin(t * 3) * 0.07] },
    face: { happy: 1 }, fx: 'hearts', blush: 0.6 }) },
  hips: { seconds: 2.8, pose: (t) => ({
    bones: { leftUpperArm: [0.14, 0, -0.73], leftLowerArm: [0, -1.98, -1.28], rightUpperArm: [0.14, 0, 0.73], rightLowerArm: [0, 1.98, 1.28],
      head: [-0.05, 0, sin(t * 2.5) * 0.1], spine: [0, 0, 0.05] },
    left: 'fist', right: 'fist', face: { relaxed: 0.7 } }) },
  pout: { seconds: 2.8, pose: (t) => ({
    bones: { leftUpperArm: [0.14, 0, -0.73], leftLowerArm: [0, -1.98, -1.28], rightUpperArm: [0.14, 0, 0.73], rightLowerArm: [0, 1.98, 1.28],
      head: [-0.1, t < 1.6 ? 0.45 : 0, -0.08], spine: [-0.03, 0.12, 0] },
    left: 'fist', right: 'fist', face: { angry: 0.8 }, fx: 'anger' }) },
  stomp: { seconds: 2.2, pose: (t) => {
    const step = max(0, sin(t * 11))
    return { bones: {
      leftUpperArm: [0.2, 0, -1.05], rightUpperArm: [0.2, 0, 1.05], rightUpperLeg: [-step * 0.6, 0, 0], rightLowerLeg: [step * 1.1, 0, 0],
      head: [0.1, sin(t * 7) * 0.12, 0], spine: [0.08, 0, 0] },
      left: 'fist', right: 'fist', face: { angry: 1 }, lift: step * 0.012, fx: 'anger' }
  } },
  giggle: { seconds: 2.4, pose: (t) => ({
    bones: { rightUpperArm: [-0.68, 0.25, 1.37], rightLowerArm: [0, 2.41, 0.22], head: [0.08, 0, 0.14],
      spine: [0.07 + abs(sin(t * 12)) * 0.04, 0, 0] },
    face: { happy: 1 }, lift: abs(sin(t * 12)) * 0.01 }) },
  hide: { seconds: 2.6, pose: (t) => ({
    bones: { leftUpperArm: [-0.64, -0.36, -1.31], leftLowerArm: [0, -2.39, 0], rightUpperArm: [-0.64, 0.36, 1.31], rightLowerArm: [0, 2.39, 0],
      head: [0.2, 0, 0], spine: [0.1, sin(t * 5) * 0.14, 0] },
    face: { happy: 0.5 } }) },
  twirl: { seconds: 1.8, pose: (t) => {
    const k = min(1, t / 1.5)
    return { bones: { leftUpperArm: [0, 0, -0.45], rightUpperArm: [0, 0, 0.45], head: [0, 0, 0.14] },
      face: { happy: 1 }, turn: k * k * (3 - 2 * k) * 2 * PI, lift: sin(k * PI) * 0.06 }
  } },
  yawn: { seconds: 3.2, pose: () => ({
    bones: { rightUpperArm: [-0.68, 0.25, 1.37], rightLowerArm: [0, 2.41, 0.22], leftUpperArm: [0, 0, 0.5], leftLowerArm: [0, -0.3, 0.9],
      head: [-0.2, 0, 0.08], spine: [-0.07, 0, 0] },
    face: { blink: 1, surprised: 0.4 } }) },
  dizzy: { seconds: 3, pose: (t) => ({
    bones: { head: [sin(t * 5) * 0.2, 0, sin(t * 5 + PI / 2) * 0.25], spine: [sin(t * 3) * 0.07, 0, sin(t * 3 + PI / 2) * 0.12],
      leftUpperArm: [0, 0, -0.85], rightUpperArm: [0, 0, 0.85] },
    face: { sad: 0.8, blink: 0.6 }, fx: 'stars' }) },
  lookAround: { seconds: 3.5, pose: (t) => ({ bones: { head: [0, sin(t * 1.8) * 0.6, 0], chest: [0, sin(t * 1.8) * 0.12, 0] } }) },
  land: { seconds: 0.5, pose: () => ({
    bones: { leftUpperLeg: [-0.6, 0, 0], rightUpperLeg: [-0.6, 0, 0], leftLowerLeg: [1.1, 0, 0], rightLowerLeg: [1.1, 0, 0],
      spine: [0.25, 0, 0], leftUpperArm: [0, 0, -0.8], rightUpperArm: [0, 0, 0.8] },
    face: { surprised: 0.6 }, lift: -0.07 }) },
  // baithne/letne ke poses 3/4 ghoom kar, warna saamne se jaangh dikhti hi nahi.
  // drop = avatar body ka sabse neecha hissa taskbar par tika deta hai.
  // taskbar ke kinare seedha baithna: ghutne saath, pindli neeche latakti, haath god mein
  perch: { seconds: 30, pose: (t) => perchPose(t) },
  // jahan utha kar rakha wahin baithi rahe, jab tak dobara na uthao
  airSit: { seconds: Infinity, pose: (t) => perchPose(t) },
  // ghutnon par baithna (seiza), haath god mein
  floorSit: { seconds: 25, pose: (t) => ({
    bones: {
      leftUpperLeg: [-1.4, 0, -0.03], rightUpperLeg: [-1.4, 0, 0.03],
      leftLowerLeg: [2.75, 0, 0], rightLowerLeg: [2.75, 0, 0], leftFoot: [0.9, 0, 0], rightFoot: [0.9, 0, 0],
      leftUpperArm: [-0.3, 0, -1.3], rightUpperArm: [-0.3, 0, 1.3], leftLowerArm: [0, -0.75, -0.1], rightLowerArm: [0, 0.75, 0.1],
      spine: [0.03 + sin(t * 1.6) * 0.012, 0, 0], head: [0.04, -0.35, sin(t * 0.9) * 0.1] },
    drop: 1, turn: 0.75, face: { relaxed: 0.7 } }) },
  // dono ghutne ek taraf, ek haath zameen par
  sideSit: { seconds: 25, pose: (t) => ({
    bones: {
      leftUpperLeg: [-1.55, 0.5, 0], rightUpperLeg: [-1.3, 0.5, 0.05],
      leftLowerLeg: [3.0, 0, 0], rightLowerLeg: [2.85, 0, 0], leftFoot: [0.7, 0, 0], rightFoot: [0.7, 0, 0],
      leftUpperArm: [-0.45, 0, -1.3], leftLowerArm: [0, -0.8, -0.1], rightUpperArm: [0.15, 0, 0.95], rightLowerArm: [0, 0, 0.05],
      rightHand: [0, 0, 0.6],
      spine: [0, -0.2, 0.14 + sin(t * 1.6) * 0.012], head: [0, -0.3, -0.16 + sin(t * 0.9) * 0.06] },
    drop: 1, turn: 0.65, face: { relaxed: 0.5, happy: t % 8 > 6 ? 0.8 : 0 } }) },
  // pet ke bal: baahein taskbar par aage, seena aur sir utha kar dekhti hai, pair hawa mein
  lie: { seconds: 25, pose: (t) => {
    const a = sin(t * 2.4)
    return { bones: {
      spine: [-0.2, 0, 0], chest: [-0.34 + sin(t * 1.5) * 0.02, 0, 0],
      neck: [-0.4, 0.35, 0], head: [-0.32, 0.55, 0.08 + sin(t * 0.9) * 0.12],
      leftUpperArm: [-0.04, -1.21, -0.47], leftLowerArm: [0, -1.69, 1],
      rightUpperArm: [-0.04, 1.21, 0.47], rightLowerArm: [0, 1.69, -1],
      leftUpperLeg: [0.02, 0, -0.03], rightUpperLeg: [0.02, 0, 0.03],
      leftLowerLeg: [1.6 + a * 0.45, 0, -0.14], rightLowerLeg: [1.6 - a * 0.45, 0, 0.14],
      leftFoot: [0.5, 0, 0], rightFoot: [0.5, 0, 0] },
      drop: 1, rest: 0.22, roll: PI / 2, turn: -1.2, blush: 0.25,
      face: { happy: t % 8 > 5.5 ? 0.9 : 0, relaxed: 0.35 }, fx: t % 8 > 5.5 ? 'hearts' : undefined }
  } },
  // usi tarah let kar, sir haathon par; pair dheele
  sleep: { seconds: Infinity, pose: (t) => ({
    bones: { spine: [-0.03, 0, 0], chest: [-0.07 + sin(t * 1.3) * 0.025, 0, 0],
      neck: [-0.3, 0.25, 0.14], head: [-0.2, 0.45, 0.3 + sin(t * 1.3) * 0.02],
      leftUpperArm: [-0.82, -0.95, 0.29], leftLowerArm: [0, -2.14, 0.15],
      rightUpperArm: [-0.82, 0.95, -0.29], rightLowerArm: [0, 2.14, -0.15],
      leftUpperLeg: [0.02, 0, 0], rightUpperLeg: [0.02, 0, 0],
      leftLowerLeg: [0.75, 0, 0], rightLowerLeg: [1.2, 0, 0], leftFoot: [0.6, 0, 0], rightFoot: [0.6, 0, 0] },
    drop: 1, rest: 0.05, roll: PI / 2, turn: -1.2, face: { blink: 1, relaxed: 0.5 }, fx: 'zzz', blush: 0.3 }) },
  // jhuk kar, ghutnon par haath, tumhe gaur se dekhti hai
  lean: { seconds: 6, pose: (t) => ({
    bones: { spine: [0.45, 0, 0], chest: [0.3, 0, 0], neck: [-0.3, -0.25, 0], head: [-0.32, -0.45, 0.16 + sin(t * 2) * 0.08],
      leftUpperArm: [-0.55, 0, -1.38], leftLowerArm: [0, -0.15, -0.08],
      rightUpperArm: [-0.55, 0, 1.38], rightLowerArm: [0, 0.15, 0.08],
      leftUpperLeg: [-0.12, 0, -0.03], rightUpperLeg: [-0.12, 0, 0.03], leftLowerLeg: [0.18, 0, 0], rightLowerLeg: [0.18, 0, 0] },
    turn: 0.95, face: { happy: t % 3 > 1.8 ? 0.8 : 0 } }) },
  // taskbar ke peeche chhup kar sirf upar se jhaankna, haath kinare par
  peek: { seconds: 10, pose: (t) => ({
    bones: { spine: [0.08, 0, 0], head: [0.06, sin(t * 0.8) * 0.3, 0.22 * sin(t * 1.3)],
      leftUpperArm: [-0.17, 0.22, -0.92], leftLowerArm: [0, -1.41, -1.07],
      rightUpperArm: [-0.17, -0.22, 0.92], rightLowerArm: [0, 1.41, 1.07] },
    sink: true, face: { happy: t % 5 > 3.5 ? 0.8 : 0 } }) },
  blush: { seconds: 3, pose: (t) => ({
    bones: { leftUpperArm: [-0.64, -0.36, -1.31], leftLowerArm: [0, -2.3, 0], rightUpperArm: [-0.64, 0.36, 1.31], rightLowerArm: [0, 2.3, 0],
      head: [0.14, sin(t * 3) * 0.12, 0.14], spine: [0.05, sin(t * 3) * 0.14, 0], leftUpperLeg: [0, 0, -0.04], rightUpperLeg: [0, 0, 0.04] },
    face: { happy: 0.8 }, blush: 1, fx: 'hearts' }) },
  wink: { seconds: 2.2, pose: () => ({
    bones: { rightUpperArm: [-0.6, -0.18, 1.14], rightLowerArm: [0, 2.37, 0.05], head: [0, 0, 0.24], spine: [0, -0.1, 0.09], hips: [0, 0, -0.05] },
    right: 'peace', face: { blinkLeft: 1, relaxed: 0.6 }, blush: 0.5, fx: 'sparkle' }) },
  chu: { seconds: 2.6, pose: (t) => {
    const out = min(1, max(0, (t - 1) / 0.5))
    return { bones: {
      rightUpperArm: [-0.68 - out * 0.3, 0.25 + out * 0.4, 1.37 - out * 0.3], rightLowerArm: [0, 2.41 - out * 1.8, 0.22],
      head: [-0.05, 0, 0.18], spine: [0.08 * out, 0, 0] },
      face: { blink: t < 1 ? 1 : 0, happy: t >= 1 ? 0.8 : 0 }, blush: 0.8, fx: t > 1 ? 'hearts' : undefined }
  } },
  sway: { seconds: 5, pose: (t) => {
    const s = sin(t * 3)
    return { bones: { hips: [0, 0, s * 0.07], spine: [0, s * 0.12, -s * 0.11], head: [0, 0, s * 0.2],
      leftUpperArm: [0.45, 0, -1.2], rightUpperArm: [0.45, 0, 1.2], leftLowerArm: [0, 0, -0.4], rightLowerArm: [0, 0, 0.4] },
      face: { relaxed: 1 }, fx: 'notes', blush: 0.3 }
  } },
  idol: { seconds: 6.4, pose: (t) => {
    const beat = sin(t * PI * 2.5), side = sin(t * PI * 1.25) > 0
    return { bones: {
      rightUpperArm: side ? [-0.6, -0.18, 1.14] : [0, 0, -0.9 - beat * 0.3], rightLowerArm: side ? [0, 2.37, 0.05] : [0, 0.3, -0.5],
      leftUpperArm: side ? [0, 0, 0.9 + beat * 0.3] : [0.14, 0, -0.73], leftLowerArm: side ? [0, -0.3, 0.5] : [0, -1.98, -1.28],
      hips: [0, 0, beat * 0.08], spine: [0, 0, -beat * 0.09], head: [0, 0, beat * 0.18],
      leftLowerLeg: [!side ? max(0, beat) * 1.2 : 0, 0, 0], rightLowerLeg: [side ? max(0, -beat) * 1.2 : 0, 0, 0] },
      right: side ? 'peace' : undefined, face: { happy: 1 }, lift: abs(beat) * 0.035, fx: side ? 'sparkle' : 'notes' }
  } },
} satisfies Record<string, Gesture>

export type GestureName = keyof typeof ALL
export const GESTURES: Record<GestureName, Gesture> = ALL

/** VRMA file ho to chhote gesture uski lambaai tak chalte hain; baithne/letne wale apne waqt tak loop */
export function gestureSeconds(name: GestureName, clips: Partial<Record<string, number>>): number {
  const { seconds, pose } = GESTURES[name]
  return !Number.isFinite(seconds) || pose(0).drop ? seconds : clips[name] ?? seconds
}

/** shuru aur ant mein smooth; baithne/letne mein zyada waqt (blend) lagta hai */
export const weight = (t: number, seconds: number, blend = 0.45) => {
  const x = max(0, min(1, t / blend, (seconds - t) / blend))
  return x * x * x * (x * (x * 6 - 15) + 10) // dheere shuru, dheere khatam
}

export const IDLE_GESTURES: GestureName[] = ['stretch', 'lookAround', 'think', 'wave', 'shy', 'peace', 'nyan', 'hips', 'giggle', 'twirl', 'yawn', 'heart', 'sway']
export const CHARM_GESTURES: GestureName[] = ['blush', 'wink', 'chu', 'dance', 'idol', 'lean']
export const REST_GESTURES: GestureName[] = ['perch', 'perch', 'perch', 'floorSit', 'sideSit', 'lie', 'peek']

/** khali baithe kya kare: zyadatar chhote gesture, kabhi adaa/dance, kabhi aaram */
export function pickIdle(rand: () => number = Math.random): GestureName {
  const roll = rand()
  const list = roll < 0.5 ? IDLE_GESTURES : roll < 0.72 ? CHARM_GESTURES : REST_GESTURES
  return list[Math.floor(rand() * list.length)]
}

const COMMANDS: [RegExp, GestureName][] = [
  [/^(?:dance|nach|naacho|nacho)(?: karo| karke dikhao| dikhao)?$/i, 'dance'],
  [/^(?:wave|bye bye|hi bolo)(?: karo)?$/i, 'wave'],
  [/^(?:clap|taali)(?: karo| bajao)?$/i, 'clap'],
  [/^(?:jump|cheer|kudo)(?: karo)?$/i, 'cheer'],
  [/^(?:stretch|angdai)(?: karo| lo)?$/i, 'stretch'],
  [/^(?:bow|namaste|jhuko)(?: karo)?$/i, 'bow'],
  [/^(?:so jao|sleep)$/i, 'sleep'],
  [/^(?:baitho|baith jao|sit)$/i, 'perch'],
  [/^(?:neeche baitho|zameen par baitho)$/i, 'floorSit'],
  [/^(?:side mein baitho|araam se baitho)$/i, 'sideSit'],
  [/^(?:let jao|leto|lie down)$/i, 'lie'],
  [/^(?:utho|khadi ho jao|jaag jao|stand up|neeche aao|neeche utro)$/i, 'nod'],
  [/^(?:wink)(?: karo| maaro)?$/i, 'wink'],
  [/^(?:sharmao|blush(?: karo)?)$/i, 'blush'],
  [/^(?:jhuko|jhuk(?: kar|ke) dekho)$/i, 'lean'],
  [/^(?:peek(?: karo)?|jhaanko|jhanko|jhaank(?: kar|ke) dekho)$/i, 'peek'],
  [/^(?:flying kiss|chu)(?: do| karo)?$/i, 'chu'],
  [/^(?:jhoomo|sway)(?: karo)?$/i, 'sway'],
  [/^(?:idol dance)(?: karo| dikhao)?$/i, 'idol'],
  [/^(?:peace|v sign|victory)(?: karo| dikhao)?$/i, 'peace'],
  [/^(?:nyan|meow|billi bano)(?: karo)?$/i, 'nyan'],
  [/^(?:heart|dil)(?: banao| dikhao)?$/i, 'heart'],
  [/^(?:twirl|gol ghumo|ghoomo)(?: karo)?$/i, 'twirl'],
  [/^(?:hide|chhup jao)$/i, 'hide'],
  [/^(?:pout|gussa(?: karo| dikhao)?)$/i, 'stomp'],
  [/^(?:hasso|giggle)$/i, 'giggle']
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
