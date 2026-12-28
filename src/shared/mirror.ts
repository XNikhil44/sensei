// Camera se mile haath aur chehre ko Shushi ki pose mein badalna.
import type { Emotion } from './mood'

export type Point = [number, number]
export interface Body {
  /** har haath ke 21 points; x aur y dono frame ki chaudai se bhaag diye hue */
  hands: Point[][]
  face: { x: number; y: number; w: number; roll: number } | null
}
/** 0 = khuli, 1 = band: angutha, tarjani, beech wali, anamika, chhoti */
export type Curl = [number, number, number, number, number]
export interface Arm {
  /** chehre se neeche (-) ya upar (+), chehre ki chaudai mein */
  up: number
  /** chehre se apni taraf kitna door */
  out: number
  curl: Curl
}
export type Sign = 'heart' | 'fingerHeart' | 'thumbsUp' | 'peace' | 'wave'
/** left/right Shushi ke haath hain (aaine ki tarah) */
export interface Mirror { left: Arm | null; right: Arm | null; tilt: number; lean: number }
/** renderer ko jaane wala: pose ke saath chehra aur pyaar */
export interface MirrorFrame extends Mirror { face: ReturnType<typeof mirrorFace>; love: boolean }

type V3 = [number, number, number]
type ArmPose = [V3, V3]
/** daayen haath ke padaav [upper, lower]; baayen ke liye y aur z ulte */
const DOWN: ArmPose = [[0, 0, 1.25], [0, 0.08, 0.08]]
const CHEST: ArmPose = [[-0.45, 0, 1.2], [0, 2, 0.1]]
const FACE: ArmPose = [[-0.6, -0.18, 1.14], [0, 2.37, 0.05]]
const SIDE: ArmPose = [[0, 0, -0.25], [0, 0, -1.5]]

const mix = (a: ArmPose, b: ArmPose, k: number) =>
  a.map((bone, i) => bone.map((v, j) => v + (b[i][j] - v) * k)) as ArmPose

/** utha hua haath ho to hatheli saamne ghuma do */
export const palmTwist = (arm: Arm) => 1.2 * unit((arm.up + 3.2) / 1.2)

export function armPose(arm: Arm, side: 'left' | 'right'): ArmPose {
  // chehre se door = haath bagal mein utha; paas = chhaati ya chehre ke aage
  const front = mix(CHEST, FACE, unit((arm.up + 2) / 2))
  const raised = mix(front, SIDE, unit((arm.out - 0.9) / 0.8))
  const pose = mix(DOWN, raised, unit((arm.up + 3.2) / 1.2))
  // wave: kohni se aage ka hissa haath ke saath jhoolta hai
  pose[1][2] -= Math.min(0.6, Math.max(-0.6, (arm.out - 1.7) * 0.6)) * unit((arm.out - 0.9) / 0.8)
  return side === 'right' ? pose : pose.map(([x, y, z]) => [x, -y, -z]) as ArmPose
}

const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
const unit = (v: number) => Math.min(1, Math.max(0, v))
/** hatheli ka naap: kalai se beech wali ungli ki jad */
const palm = (h: Point[]) => dist(h[0], h[9]) || 1e-6

export function fingerCurl(h: Point[]): Curl {
  // ungli seedhi ho to sira kalai se beech wale jod se door hota hai
  const finger = (mcp: number) => unit((1.25 - dist(h[0], h[mcp + 3]) / (dist(h[0], h[mcp + 1]) || 1e-6)) / 0.4)
  // angutha band ho to sira chhoti ungli ki jad ke paas aata hai
  const thumb = unit((1.55 - dist(h[4], h[17]) / (dist(h[5], h[17]) || 1e-6)) / 0.5)
  return [thumb, finger(5), finger(9), finger(13), finger(17)]
}

const open = (c: number) => c < 0.4
const shut = (c: number) => c > 0.55

/** ek haath ka ishara */
export function handSign(h: Point[]): 'fingerHeart' | 'thumbsUp' | 'peace' | null {
  const c = fingerCurl(h)
  const [thumb, index, middle, ring, little] = c
  const rest = [middle, ring, little]
  if (open(index) && open(middle) && shut(ring) && shut(little)) return 'peace'
  if (!rest.every(shut)) return null
  // angutha aur tarjani ke sire mile hue, aur hatheli se bahar (mutthi mein andar hote hain)
  if (dist(h[4], h[8]) < palm(h) * 0.4 && dist(h[0], h[8]) > palm(h) * 1.2) return 'fingerHeart'
  if (open(thumb) && shut(index) && h[4][1] < h[5][1] - palm(h) * 0.5) return 'thumbsUp'
  return null
}

/** dono haathon se dil: angutha angutha se aur tarjani tarjani se mili hui */
export function twoHandHeart(a: Point[], b: Point[]): boolean {
  const size = (palm(a) + palm(b)) / 2
  const thumbs = dist(a[4], b[4])
  const index = dist(a[8], b[8])
  // tarjani upar, angutha neeche: isse namaste aur taali alag ho jaate hain
  const shape = (a[4][1] + b[4][1]) / 2 - (a[8][1] + b[8][1]) / 2
  return thumbs < size * 0.8 && index < size * 0.8 && shape > size * 0.35 && dist(a[0], b[0]) > size * 1.2
}

export function toMirror(body: Body): Mirror {
  const face = body.face ?? { x: 0.5, y: 0.3, w: 0.18, roll: 0 }
  const arms: { left: Arm | null; right: Arm | null } = { left: null, right: null }
  const sorted = [...body.hands].sort((a, b) => a[9][0] - b[9][0])
  for (const h of sorted) {
    // tasveer mein baayin taraf = user ka daayan haath = Shushi ka baayan (aaina)
    const alone = sorted.length === 1
    const side = (alone ? h[9][0] < face.x : h === sorted[0]) ? 'left' : 'right'
    const dx = (h[9][0] - face.x) / face.w
    arms[side] = { up: (face.y - h[9][1]) / face.w, out: side === 'left' ? -dx : dx, curl: fingerCurl(h) }
  }
  const clamp = (v: number, max: number) => Math.min(max, Math.max(-max, v))
  return { ...arms, tilt: clamp(face.roll, 0.4), lean: body.face ? clamp((face.x - 0.5) * 0.4, 0.14) : 0 }
}

/** ishaare kai frame tak pakke hon tabhi maano */
export interface Tracker {
  held: Partial<Record<Sign, number>>
  /** haath ki pichhli jagah aur disha, wave ke liye */
  x: number | null
  way: number
  turns: number[]
  fired: Partial<Record<Sign, number>>
}
export const emptyTracker = (): Tracker => ({ held: {}, x: null, way: 0, turns: [], fired: {} })

const HOLD = 3
const AGAIN = 8000

export function track(t: Tracker, body: Body, now: number): { tracker: Tracker; sign: Sign | null } {
  const seen = new Set<Sign>()
  const [a, b] = body.hands
  if (b && twoHandHeart(a, b)) seen.add('heart')
  else for (const h of body.hands) { const s = handSign(h); if (s) seen.add(s) }

  // wave: khula haath chehre ke aas-paas, daayein-baayein palatta hua
  let { x, way, turns } = t
  const waving = body.hands.find((h) => fingerCurl(h).slice(1).filter(open).length >= 3 &&
    (!body.face || h[9][1] < body.face.y + body.face.w * 2))
  if (waving) {
    const at = waving[9][0]
    const step = x === null ? 0 : at - x
    if (x === null) x = at
    else if (Math.abs(step) > palm(waving) * 0.2) {
      const next = Math.sign(step)
      if (way && next !== way) turns = [...turns, now]
      way = next
      x = at
    }
    turns = turns.filter((at) => now - at < 1800)
    if (turns.length >= 2) seen.add('wave')
  } else { x = null; way = 0; turns = [] }

  const held: Tracker['held'] = {}
  for (const s of seen) held[s] = (t.held[s] ?? 0) + 1
  const sign = [...seen].find((s) => (held[s]! >= HOLD || s === 'wave') && now - (t.fired[s] ?? -AGAIN) >= AGAIN) ?? null
  return { tracker: { held, x, way, turns, fired: sign ? { ...t.fired, [sign]: now } : t.fired }, sign }
}

export const SIGN_LINES: Record<Sign, string[]> = {
  heart: ['Aww, itna bada dil! Ye lo mera bhi.', 'Dil mila! Main toh sharma gayi.'],
  fingerHeart: ['Chhota sa dil! Mera bhi lo.', 'Hehe, finger heart! Kitne cute ho.'],
  thumbsUp: ['Thumbs up! Sab badhiya.', 'Superb! Aise hi lage raho.'],
  peace: ['Peace! Say cheese.', 'Yay, peace!'],
  wave: ['Hiii! Main yahin hoon.', 'Hello hello!']
}

/** chehra copy karne ke liye: kaunsa expression kitna */
export function mirrorFace(emotion: Emotion | 'noface'): 'happy' | 'sad' | 'angry' | 'surprised' | null {
  if (emotion === 'happy' || emotion === 'sad' || emotion === 'angry' || emotion === 'surprised') return emotion
  return emotion === 'fearful' ? 'sad' : null
}

export function mirrorCommand(text: string): 'on' | 'off' | null {
  const s = text.trim().replace(/^shushi[, ]+/i, '').replace(/[.!?।]+$/, '')
  if (/^(?:mirror(?: mode)?|copy mode) (?:off|band|stop)(?: karo| kar do)?$|^(?:copy (?:band|mat) karo|stop copying(?: me)?)$/i.test(s)) return 'off'
  if (/^(?:mirror(?: mode)?|copy mode)(?: on| chalu)?(?: karo| kar do)?$|^(?:copy me|(?:meri|mujhe) copy karo|mujhe dekh (?:ke|kar) (?:karo|copy karo))$/i.test(s)) return 'on'
  return null
}
