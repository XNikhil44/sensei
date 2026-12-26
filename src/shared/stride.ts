// Pixel distances are logical desktop pixels, never scaled by devicePixelRatio.
export interface Travel { distance: number; total: number }
export interface Leg {
  thigh: number
  shin: number
  // Sagittal angles measured from the downward vertical in the rest pose.
  thighRest: number
  shinRest: number
  ankleHeight: number
  // Position of the left thigh joint relative to the pelvis in the rest pose.
  socket: { x: number; y: number; z: number }
}

export const VIEW_SCALE = 1.24
export const WALK_YAW = Math.PI * .395
const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
const smooth = (x: number) => clamp01(x) ** 2 * (3 - 2 * clamp01(x))

/** Solve in the plane through the hip and ankle, then tilt that plane sideways. */
function solve(leg: Leg, forward: number, down: number, across: number, pitch: number) {
  const { thigh: a, shin: b, thighRest, shinRest } = leg
  const vertical = Math.hypot(down, across)
  const cosKnee = (vertical ** 2 + forward ** 2 - a * a - b * b) / (2 * a * b)
  const knee = Math.acos(Math.max(-1, Math.min(1, cosKnee)))
  const hip = -Math.atan2(forward, vertical) - Math.atan2(b * Math.sin(knee), a + b * Math.cos(knee))
  const upper = hip - thighRest
  const lower = knee - shinRest + thighRest
  return { upper, lower, lean: Math.atan2(across, down), pitch }
}

/** Each foot has a fixed landing point. The hips travel independently above it. */
export function stride(travel: Travel, leg: Leg, pixelsPerUnit: number) {
  const total = Math.max(1, travel.total)
  const distance = Math.min(total, Math.max(0, travel.distance))
  const size = leg.thigh + leg.shin
  const idealStep = Math.min(60, size * pixelsPerUnit * .38)
  const count = Math.max(1, Math.round(total / idealStep))
  const u = distance / total * count
  const i = Math.floor(u + .5)
  const half = i === 0 || i === count
  const phase = (u - Math.max(0, i - .5)) * (half ? 2 : 1)
  const length = total / count / (pixelsPerUnit * Math.sin(WALK_YAW))
  const side = i % 2 === 0 ? 1 : -1
  const weight = smooth(Math.min(u, count - u) * 2)
  const angle = Math.PI * u
  const arms = Math.sin(angle) * weight
  const shift = -Math.cos(angle - .24) * weight
  const sway = shift * size * .044
  const yaw = -.102 * arms
  const roll = .055 * shift
  // Load just after heel contact, then rise onto the supporting leg.
  const beat = Math.cos(2 * angle - .58) * weight
  const dip = size * weight * (.019 - .014 * Math.cos(2 * angle - .58))

  // Slow push-off, quick pass, soft heel placement. Give the trailing heel
  // more lift than the leading toe, without lifting the whole knee high.
  const swing = clamp01((phase - .045) / .91)
  const arc = Math.sin(Math.PI * swing)
  const pass = smooth(swing - .045 * arc)
  const pitch = arc ** 2 * (.09 + .39 * Math.cos(Math.PI * swing)) * (half ? .7 : 1)
  const clearance = size * (half ? .033 : .047) * arc ** 2 + leg.ankleHeight * (Math.hypot(pitch, .025) - .025) * 1.5
  const from = Math.max(0, i - 1)
  const to = Math.min(count, i + 1)
  const inset = (step: number) => step === 0 || step === count ? 0 : leg.socket.x * .44
  const restDown = leg.thigh * Math.cos(leg.thighRest) + leg.shin * Math.cos(leg.shinRest)
  const restZ = -leg.thigh * Math.sin(leg.thighRest) - leg.shin * Math.sin(leg.shinRest)

  function target(sign: number) {
    const moving = sign === side
    const mark = moving ? from + (to - from) * pass : i
    const narrow = moving ? inset(from) + (inset(to) - inset(from)) * pass : inset(i)
    // Match the pelvis's YXZ rotation in Avatar and subtract the socket travel.
    const { x, y, z } = leg.socket
    const lateral = sign * x * Math.cos(roll) - y * Math.sin(roll)
    const across = sign * (x - narrow) - sway - lateral * Math.cos(yaw) - z * Math.sin(yaw)
    const forward = restZ + (mark - u) * length + lateral * Math.sin(yaw) + z * (1 - Math.cos(yaw))
    const down = restDown + sign * x * Math.sin(roll) + y * (Math.cos(roll) - 1) - (moving ? clearance : 0)
    // On long steps lower the pelvis enough to reach both targets.
    const minDrop = down - Math.sqrt(Math.max(0, size ** 2 - across ** 2 - forward ** 2))
    return { across, forward, down, minDrop, pitch: moving ? pitch : 0 }
  }

  const left = target(1)
  const right = target(-1)
  // Reserve a slight knee bend. Hitting the exact reach limit makes a
  // straight leg snap back as soon as its ankle comes closer to the hip.
  const margin = .005 * size * weight
  const softMax = (a: number, b: number) => {
    const overlap = Math.max(0, margin - Math.abs(a - b))
    return Math.max(a, b) + (margin > 0 ? overlap ** 2 / (4 * margin) : 0)
  }
  const drop = softMax(dip, softMax(left.minDrop, right.minDrop) + margin)
  const angles = (t: typeof left) => solve(leg, t.forward, t.down - drop, t.across, t.pitch)
  return {
    left: angles(left), right: angles(right),
    drop, weight, arms, shift, sway, yaw, roll, beat,
    wrist: Math.sin(angle - .58) * weight,
    glance: Math.sin(Math.PI * distance / total) ** 2
  }
}
