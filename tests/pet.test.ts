import { describe, expect, it } from 'vitest'
import { createPet, release, step, type Area, type Pet, sitSpot } from '../src/shared/pet'

const area: Area = { minX: 0, maxX: 1000, floorY: 600 }
const run = (p: Pet, seconds: number, rand = () => 0.5) => {
  for (let i = 0; i < seconds * 60; i++) p = step(p, 1 / 60, area, rand)
  return p
}

describe('pet', () => {
  it('floor par idle se shuru hoti hai', () => {
    expect(createPet(area)).toMatchObject({ mode: 'idle', y: 600 })
  })
  it('idle ke baad chalti hai aur target par rukti hai', () => {
    let p = run(createPet(area), 3.5, () => 0.5)
    expect(p.mode).toBe('walk')
    expect(p.facing).toBe(-1) // daayein jagah nahi, to baayein
    const target = p.targetX
    p = run(p, 12)
    expect(p.mode).toBe('idle')
    expect(p.x).toBeCloseTo(target, 0)
    expect(p.timer).toBeGreaterThan(20) // baar baar nahi chalti
  })
  it('phenkne par girti hai aur floor par ruk jaati hai', () => {
    const p = run(release({ ...createPet(area), mode: 'drag', y: 100, vx: 5000, vy: 0 }), 5, () => 1)
    expect(p.mode).toBe('idle')
    expect(p.y).toBe(600)
    expect(p.x).toBeGreaterThanOrEqual(0)
    expect(p.x).toBeLessThanOrEqual(1000)
  })
  it('drag ke dauran khud nahi hilti', () => {
    const p: Pet = { ...createPet(area), mode: 'drag', x: 10, y: 20 }
    expect(run(p, 2)).toEqual(p)
  })
})

describe('kahin bhi baithna', () => {
  const area = { minX: 0, maxX: 1500, floorY: 620 } // window 420, taskbar ka kinara 1040
  const held = { ...createPet(area), x: 300, y: 200, vx: 0, vy: 0, mode: 'drag' as const }

  it('dheere chhodne par kulhe wahin rehte hain', () => {
    const spot = sitSpot(held, 200, 420, area, 0)!
    expect(spot.y).toBe(200) // window wahin rehti hai
    expect(spot.x).toBe(300)
    expect(spot.mode).toBe('idle')
  })

  it('phenkne ya floor ke paas chhodne par girti hai', () => {
    expect(sitSpot({ ...held, vx: 1200 }, 200, 420, area, 0)).toBeNull()
    expect(sitSpot({ ...held, y: 800 }, 200, 420, area, 0)).toBeNull()
  })

  it('bahut upar chhodne par sar screen ke andar rehta hai', () => {
    expect(sitSpot({ ...held, y: -300 }, 200, 420, area, 0)!.y + 225).toBe(230)
  })
})
