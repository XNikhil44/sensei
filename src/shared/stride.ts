// Pixel distances are logical desktop pixels, never scaled by devicePixelRatio.
export interface Travel { distance: number; total: number }
export interface Leg {
  thigh: number
  shin: number
  // Sagittal angles measured from the downward vertical in the rest pose.
  thighRest: number
  shinRest: number
  ankleHeight: number
}

export const VIEW_SCALE = 1.24
export const WALK_YAW = Math.PI * .445
const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
const smooth = (x: number) => clamp01(x) ** 2 * (3 - 2 * clamp01(x))

/** Solve hip, knee and ankle together. Positive pitch points the toes down. */
function solve(leg: Leg, forward: number, up: number, pitch: number) {
  const { thigh: a, shin: b, thighRest, shinRest } = leg
  const down = a * Math.cos(thighRest) + b * Math.cos(shinRest) - up
  const z = forward - a * Math.sin(thighRest) - b * Math.sin(shinRest)
  const cosKnee = (down * down + z * z - a * a - b * b) / (2 * a * b)
  const knee = Math.acos(Math.max(-1, Math.min(1, cosKnee)))
  const hip = -Math.atan2(z, down) - Math.atan2(b * Math.sin(knee), a + b * Math.cos(knee))
  const upper = hip - thighRest
  const lower = knee - shinRest + thighRest
  return { upper, lower, foot: pitch - upper - lower }
}

/**
 * Each stance foot stays at a fixed desktop landmark until the other ankle
 * passes it. Start and finish with both feet together, using half steps.
 */
export function stride(travel: Travel, leg: Leg, pixelsPerUnit: number) {
  const total = Math.max(1, travel.total)
  const distance = Math.min(total, Math.max(0, travel.distance))
  const size = leg.thigh + leg.shin
  const idealStep = Math.min(74, size * pixelsPerUnit * .46)
  const count = Math.max(1, Math.round(total / idealStep))
  const u = distance / total * count
  const i = Math.floor(u + .5)
  const first = i === 0
  const last = i === count
  const start = first ? 0 : i - .5
  const phase = (u - start) * (first || last ? 2 : 1)
  const length = total / count / (pixelsPerUnit * Math.sin(WALK_YAW))
  const side = i % 2 === 0 ? 1 : -1
  const swing = clamp01((phase - .08) / .84)
  const arc = Math.sin(Math.PI * swing)
  const from = Math.max(0, i - 1)
  const to = Math.min(count, i + 1)
  const planted = (i - u) * length
  const moving = (from + (to - from) * smooth(swing) - u) * length
  const weight = smooth(Math.min(u, count - u) * 2)
  // Deeper weight transfer for longer than average steps.
  const reach = length / size
  const drop = weight * size * (.012 + .13 * reach * reach * Math.cos(Math.PI * phase) ** 2)
  const pitch = arc * (.12 + .36 * Math.cos(Math.PI * swing))
  const clearance = arc * size * (first || last ? .059 : .084)
  const support = solve(leg, planted, drop, 0)
  const free = solve(leg, moving, drop + clearance + Math.max(0, pitch) * leg.ankleHeight, pitch)
  return {
    left: side === 1 ? free : support,
    right: side === 1 ? support : free,
    drop, weight,
    // Left arm goes back as the left foot reaches forward.
    arms: Math.sin(Math.PI * u) * weight,
    shift: -side * Math.sin(Math.PI * phase) * weight
  }
}
