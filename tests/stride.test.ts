import { describe, expect, it } from 'vitest'
import { createPet, step, stroll, walkCommand, WALK_SPEED, type Area } from '../src/shared/pet'
import { stride, WALK_YAW } from '../src/shared/stride'

const area: Area = { minX: 0, maxX: 1500, floorY: 700 }
const leg = { thigh: .353, shin: .415, thighRest: .021, shinRest: .06, ankleHeight: .1 }
const pixels = 210
const sample = (distance: number, total = 444) => stride({ distance, total }, leg, pixels)

// Reconstruct the ankle in screen space from the actual joint rotations.
function ankle(distance: number, side: 'left' | 'right') {
  const pose = sample(distance)
  const { upper, lower, foot } = pose[side]
  const a = upper + leg.thighRest
  const b = upper + lower + leg.shinRest
  const z = leg.thigh * (Math.sin(leg.thighRest) - Math.sin(a)) + leg.shin * (Math.sin(leg.shinRest) - Math.sin(b))
  const y = leg.thigh * (Math.cos(leg.thighRest) - Math.cos(a)) + leg.shin * (Math.cos(leg.shinRest) - Math.cos(b))
  return { x: distance + z * pixels * Math.sin(WALK_YAW), height: (y - pose.drop) * pixels, pitch: upper + lower + foot }
}

describe('distance-driven walk', () => {
  it('plants each support foot at a fixed screen point with a level sole', () => {
    for (let d = 37; d < 407; d += 2) {
      const index = Math.floor(d / 74 + .5)
      const foot = ankle(d, index % 2 ? 'left' : 'right')
      expect(foot.x).toBeCloseTo(index * 74, 4)
      expect(foot.height).toBeCloseTo(0, 4)
      expect(foot.pitch).toBeCloseTo(0, 4)
    }
  })

  it('alternates clearance and moves the corresponding arm back', () => {
    expect(ankle(74, 'right').height).toBeGreaterThan(10)
    expect(ankle(148, 'left').height).toBeGreaterThan(10)
    expect(sample(37).arms).toBeCloseTo(1)
    expect(sample(111).arms).toBeCloseTo(-1)
  })

  it('starts and finishes at rest regardless of route length', () => {
    for (const total of [140, 181, 265, 388, 480]) {
      for (const d of [0, total]) {
        const pose = sample(d, total)
        expect(pose.drop).toBeCloseTo(0)
        for (const foot of [pose.left, pose.right]) {
          expect(foot.upper).toBeCloseTo(0)
          expect(foot.lower).toBeCloseTo(0)
          expect(foot.foot).toBeCloseTo(0)
        }
      }
    }
  })

  it.each([30, 60, 120])('turns, accelerates, brakes and rests at %i Hz in both directions', (hz) => {
    for (const direction of [-1, 1]) {
      let p = { ...createPet(area), x: 750, timer: 0 }
      const advance = () => step(p, 1 / hz, area, () => direction > 0 ? 1 : 0)
      p = advance()
      expect(p).toMatchObject({ mode: 'walk', facing: direction, vx: 0, x: 750 })
      const speeds = []
      for (let i = 0; i < hz * 6 && p.mode === 'walk'; i++) {
        const previous = p.x
        p = advance()
        expect((p.x - previous) * direction).toBeGreaterThanOrEqual(0)
        if (p.vx) speeds.push(p.vx * direction)
      }
      expect(speeds[0]).toBeLessThan(20)
      expect(Math.max(...speeds)).toBe(WALK_SPEED)
      expect(speeds.at(-1)).toBeLessThan(35)
      expect(p).toMatchObject({ mode: 'idle', x: 750 + 480 * direction, vx: 0 })
      expect(p.timer).toBeGreaterThanOrEqual(22)
    }
  })

  it('skips a tiny shuffle and stays within a narrow work area', () => {
    const small = { ...area, minX: 10, maxX: 30 }
    const p = step({ ...createPet(small), timer: 0 }, .016, small, () => 1)
    expect(p.mode).toBe('idle')
    expect(p.x).toBe(10)
  })
})


describe('on-demand movement', () => {
  it('accepts standalone movement commands without intercepting ordinary chat', () => {
    expect(walkCommand('Shushi, walk karo!')).toBe('walk')
    expect(walkCommand('thoda chalo')).toBe('walk')
    expect(walkCommand('ruk jao')).toBe('stop')
    expect(walkCommand('stop walking')).toBe('stop')
    expect(walkCommand('walk me through this code')).toBeNull()
  })

  it('walks away from either edge and never interrupts a pickup or fall', () => {
    const p = createPet(area)
    expect(stroll(p, area)).toMatchObject({ mode: 'walk', facing: -1, targetX: p.x - 360 })
    expect(stroll({ ...p, x: 1 }, area)).toMatchObject({ mode: 'walk', facing: 1, targetX: 361 })
    for (const mode of ['walk', 'drag', 'fall'] as const) {
      const active = { ...p, mode }
      expect(stroll(active, area)).toBe(active)
    }
  })
})
