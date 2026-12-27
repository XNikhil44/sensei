import { shyTiming } from './stride'

// Shushi ki movement ka pure logic (Electron se alag, isliye test ho sakta hai).
export type Mode = 'idle' | 'walk' | 'drag' | 'fall'

export interface Pet {
  x: number
  y: number
  vx: number
  vy: number
  mode: Mode
  /** -1 left, 0 saamne, 1 right */
  facing: -1 | 0 | 1
  /** current mode mein bacha hua time (seconds) */
  timer: number
  startX: number
  targetX: number
}

export interface Area {
  minX: number
  maxX: number
  /** window ka y jab pair taskbar par hon */
  floorY: number
}

export const WALK_SPEED = 92
const ACCELERATION = 260
const TURN_TIME = .34
export const GRAVITY = 1800
const BOUNCE = 0.3
const MAX_THROW = 1500

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export function createPet(area: Area): Pet {
  const x = Math.max(area.minX, area.maxX - 40)
  return { x, y: area.floorY, vx: 0, vy: 0, mode: 'idle', facing: 0, timer: 3, startX: x, targetX: x }
}

/** baithte waqt kulhe kamar ke joint se itne pixel neeche */
export const SIT_DROP = 25

/**
 * Chhodne par baithe ya gire? Dheere se floor ke upar chhoda to wahin baithti hai,
 * zor se phenka ya floor ke paas chhoda to girti hai. `hipY` window ke andar kamar ki jagah hai,
 * isliye window hilti hi nahi aur koi jhatka nahi lagta.
 */
export function sitSpot(p: Pet, hipY: number, height: number, area: Area, top: number): Pet | null {
  const floor = area.floorY + height
  const seat = p.y + hipY + SIT_DROP
  if (Math.hypot(p.vx, p.vy) > 900 || seat > floor - 60) return null
  // sar screen ke bahar na jaaye
  const y = Math.max(seat, top + 230) - hipY - SIT_DROP
  return { ...p, x: clamp(p.x, area.minX, area.maxX), y, vx: 0, vy: 0, mode: 'idle', facing: 0, timer: 3600 }
}

export function release(p: Pet): Pet {
  return { ...p, mode: 'fall', facing: 0, vx: clamp(p.vx, -MAX_THROW, MAX_THROW), vy: clamp(p.vy, -MAX_THROW, MAX_THROW) }
}

const rest = (p: Pet, rand: () => number): Pet => ({
  ...p, mode: 'idle', facing: 0, vx: 0, vy: 0, timer: 25 + rand() * 45
})

function startWalk(p: Pet, targetX: number): Pet {
  return { ...p, mode: 'walk', startX: p.x, targetX, facing: targetX < p.x ? -1 : 1, timer: TURN_TIME }
}

export function walkCommand(text: string) {
  const words = text.trim().replace(/^shushi[, ]+/i, '').replace(/[.!?।]+$/, '')
  if (/^(?:walk(?: karo)?|thoda chalo)$/i.test(words)) return 'walk'
  if (/^(?:stop walking|ruk jao|walk band karo)$/i.test(words)) return 'stop'
  return null
}

/** An explicit stroll heads towards the side with more room. */
export function stroll(p: Pet, area: Area): Pet {
  if (p.mode !== 'idle') return p
  const left = p.x - area.minX
  const right = area.maxX - p.x
  if (Math.max(left, right) < 140) return p
  const dx = right > left ? Math.min(right, 360) : -Math.min(left, 360)
  return startWalk(p, p.x + dx)
}

/** Ek time step aage. Drag ke dauran position main process set karta hai. */
export function step(p: Pet, dt: number, area: Area, rand: () => number = Math.random): Pet {
  if (p.mode === 'drag') return p

  if (p.mode === 'fall') {
    let { x, y, vx, vy } = p
    vy += GRAVITY * dt
    x += vx * dt
    y += vy * dt
    if (x < area.minX || x > area.maxX) {
      x = clamp(x, area.minX, area.maxX)
      vx = -vx * BOUNCE
    }
    if (y >= area.floorY) {
      y = area.floorY
      if (vy < 250) return rest({ ...p, x, y }, rand)
      vy = -vy * BOUNCE
      vx *= 0.6
    }
    return { ...p, x, y, vx, vy }
  }

  if (p.mode === 'idle') {
    const timer = p.timer - dt
    if (timer > 0) return { ...p, timer }
    // Short strolls, not repeated trips across the entire monitor.
    const goal = area.minX + rand() * (area.maxX - area.minX)
    const targetX = clamp(goal, p.x - 480, p.x + 480)
    if (Math.abs(targetX - p.x) < 140) return rest(p, rand)
    return startWalk(p, targetX)
  }

  // Turn before pushing off. Brake within the distance needed to stop.
  const targetX = clamp(p.targetX, area.minX, area.maxX)
  const remaining = (targetX - p.x) * p.facing
  if (remaining <= 0) return rest({ ...p, x: targetX }, rand)
  if (p.timer > 0) return { ...p, timer: Math.max(0, p.timer - dt), targetX }
  const v = Math.abs(p.vx)
  // Allow for travel *during* this frame as well as the stopping distance
  // after it. Otherwise a 30 Hz update can still be moving fast at arrival.
  const dv = ACCELERATION * dt
  const brake = Math.sqrt(Math.max(0, 2 * ACCELERATION * remaining - v * dv + dv * dv / 4)) - dv / 2
  // Let a pair of short steps gather pace after the shy glance. Vary the
  // window speed itself, keeping foot placement tied to real travel.
  const distance = Math.abs(p.x - p.startX)
  const progress = distance / Math.max(1, Math.abs(targetX - p.startX))
  const { hesitation, bashful } = shyTiming(progress)
  const cadence = .91 + .06 * Math.cos(distance * Math.PI / 45) - .29 * hesitation + .09 * bashful
  const desired = WALK_SPEED * Math.min(1, cadence)
  const speed = Math.min(Math.max(v - dv, desired), v + dv, Math.max(0, brake))
  const advance = (v + speed) * .5 * dt
  if (advance + 1e-5 >= remaining) return rest({ ...p, x: targetX }, rand)
  return { ...p, x: p.x + p.facing * advance, vx: p.facing * speed, targetX }
}
