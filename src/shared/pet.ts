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
  targetX: number
}

export interface Area {
  minX: number
  maxX: number
  /** window ka y jab pair taskbar par hon */
  floorY: number
}

export const WALK_SPEED = 70
export const GRAVITY = 1800
const BOUNCE = 0.3
const MAX_THROW = 1500

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export function createPet(area: Area): Pet {
  const x = area.maxX - 40
  return { x, y: area.floorY, vx: 0, vy: 0, mode: 'idle', facing: 0, timer: 3, targetX: x }
}

export function release(p: Pet): Pet {
  return { ...p, mode: 'fall', facing: 0, vx: clamp(p.vx, -MAX_THROW, MAX_THROW), vy: clamp(p.vy, -MAX_THROW, MAX_THROW) }
}

const rest = (p: Pet, rand: () => number): Pet => ({
  ...p, mode: 'idle', facing: 0, vx: 0, vy: 0, timer: 4 + rand() * 8
})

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
    const targetX = area.minX + rand() * (area.maxX - area.minX)
    return { ...p, mode: 'walk', targetX, facing: targetX < p.x ? -1 : 1, timer: 0 }
  }

  // walk
  const dir = p.targetX < p.x ? -1 : 1
  const next = p.x + dir * WALK_SPEED * dt
  const arrived = dir > 0 ? next >= p.targetX : next <= p.targetX
  if (arrived) return rest({ ...p, x: clamp(p.targetX, area.minX, area.maxX) }, rand)
  return { ...p, x: next, facing: dir }
}
