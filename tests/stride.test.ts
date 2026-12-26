import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { createPet, step, stroll, walkCommand, WALK_SPEED, type Area } from '../src/shared/pet'
import { shyTiming, stride, WALK_YAW } from '../src/shared/stride'

const area: Area = { minX: 0, maxX: 1500, floorY: 700 }
const leg = { thigh: .353, shin: .415, thighRest: .021, shinRest: .06, ankleHeight: .1, socket: { x: .077, y: -.04, z: -.004 } }
const pixels = 210
const stepLength = 45
const sample = (distance: number, total = 360) => stride({ distance, total }, leg, pixels)

// Forward kinematics independent of the solver. Include the moving pelvis.
const X = new Vector3(1, 0, 0)
const Y = new Vector3(0, 1, 0)
const Z = new Vector3(0, 0, 1)
function ankle(distance: number, side: 'left' | 'right') {
  const pose = sample(distance)
  const { upper, lower, lean, pitch } = pose[side]
  const socket = new Vector3(side === 'left' ? leg.socket.x : -leg.socket.x, leg.socket.y, leg.socket.z)
  socket.applyAxisAngle(Z, pose.roll).applyAxisAngle(Y, pose.yaw)
  const thigh = new Vector3(0, -leg.thigh, 0).applyAxisAngle(X, leg.thighRest + upper)
  const shin = new Vector3(0, -leg.shin, 0).applyAxisAngle(X, leg.shinRest + upper + lower)
  const foot = socket.add(thigh.add(shin).applyAxisAngle(Z, lean))
  foot.x += pose.sway
  foot.y -= pose.drop
  return { x: distance + foot.applyAxisAngle(Y, WALK_YAW).x * pixels, height: foot.y * pixels, pitch }
}

describe('distance-driven walk', () => {
  it('plants the stance foot through hip roll, twist and weight transfer', () => {
    for (let i = 0; i <= 8; i++) {
      const side = i % 2 ? 'left' : 'right'
      const contact = ankle(i * stepLength, side)
      for (let d = Math.max(0, (i - .5) * stepLength); d < Math.min(360, (i + .5) * stepLength); d++) {
        const foot = ankle(d, side)
        expect(foot.x).toBeCloseTo(contact.x, 4)
        expect(foot.height).toBeCloseTo(contact.height, 4)
        expect(foot.pitch).toBeCloseTo(0, 4)
      }
    }
  })

  it('lifts the trailing heel, clears the ground and presents the heel before landing', () => {
    for (const [d, side] of [[stepLength, 'right'], [2 * stepLength, 'left']] as const) {
      expect(ankle(d - stepLength / 4, side).pitch).toBeGreaterThan(.12)
      const clearance = ankle(d, side).height - ankle(0, side).height
      expect(clearance).toBeGreaterThan(6)
      expect(clearance).toBeLessThan(10)
      expect(ankle(d + stepLength / 4, side).pitch).toBeLessThan(-.045)
    }
  })

  it('delays the wrists relative to the torso and alternates weight transfer', () => {
    expect(sample(.5 * stepLength).arms).toBeCloseTo(1)
    expect(sample(1.5 * stepLength).arms).toBeCloseTo(-1)
    expect(sample(stepLength).wrist).toBeGreaterThan(.4)
    expect(sample(stepLength).sway).toBeGreaterThan(0)
    expect(sample(2 * stepLength).sway).toBeLessThan(0)
  })

  it('looks up with the eyes first, then looks down with a delayed blush', () => {
    expect(shyTiming(.32).eyes).toBeGreaterThan(shyTiming(.32).glance)
    expect(shyTiming(.42)).toMatchObject({ eyes: 1, glance: 1, bashful: 0 })
    expect(shyTiming(.62)).toMatchObject({ eyes: 0, glance: 0, bashful: 1 })
    for (const t of [0, 1]) {
      expect(shyTiming(t)).toEqual({ eyes: 0, glance: 0, bashful: 0, hesitation: 0 })
    }
  })

  it('passes through each foot exchange without jumping between poses', () => {
    for (let d = stepLength / 2; d < 360; d += stepLength) {
      const a = sample(d - .001)
      const b = sample(d + .001)
      for (const side of ['left', 'right'] as const) {
        for (const key of ['upper', 'lower', 'lean', 'pitch'] as const) {
          expect(a[side][key]).toBeCloseTo(b[side][key], 3)
        }
      }
    }
  })

  it('keeps both knees unlocked during weight transfer on short and long routes', () => {
    for (const total of [145, 160, 210, 245, 360, 440, 480]) {
      for (let d = 0; d < total; d += 2) {
        const pose = sample(d, total)
        if (pose.weight < 1) continue
        for (const foot of [pose.left, pose.right]) {
          const bend = foot.lower + leg.shinRest - leg.thighRest
          expect(bend).toBeGreaterThan(.1)
          expect(bend).toBeLessThan(1)
        }
      }
    }
  })

  it('starts and finishes at rest regardless of route length', () => {
    for (const total of [140, 181, 265, 388, 480]) {
      for (const d of [0, total]) {
        const pose = sample(d, total)
        expect(pose.drop).toBeCloseTo(0)
        for (const foot of [pose.left, pose.right]) {
          expect(foot.upper).toBeCloseTo(0)
          expect(foot.lower).toBeCloseTo(0)
          expect(foot.pitch).toBeCloseTo(0)
          expect(foot.lean).toBeCloseTo(0)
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
      let duringGlance = 0
      let afterGlance = 0
      for (let i = 0; i < hz * 8 && p.mode === 'walk'; i++) {
        const previous = p.x
        p = advance()
        expect((p.x - previous) * direction).toBeGreaterThanOrEqual(0)
        if (p.vx) speeds.push(p.vx * direction)
        const progress = Math.abs(p.x - 750) / 480
        if (progress > .38 && progress < .44) duringGlance = Math.max(duringGlance, Math.abs(p.vx))
        if (progress > .58 && progress < .72) afterGlance = Math.max(afterGlance, Math.abs(p.vx))
      }
      expect(duringGlance).toBeGreaterThan(0)
      expect(duringGlance).toBeLessThan(afterGlance * .8)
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
