import { describe, expect, it } from 'vitest'
import { MAX_SWING, swing, type Swing } from '../src/shared/physics'
import { pokeEvent, react, REACTIONS } from '../src/shared/reactions'

describe('swing', () => {
  const run = (s: Swing, ax: number, seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) s = swing(s, ax, 1 / 60)
    return s
  }
  it('jhatke ke ulti taraf jhoolta hai aur ruk jaata hai', () => {
    const pushed = run({ angle: 0, speed: 0 }, 3000, 0.15)
    expect(pushed.angle).toBeLessThan(0)
    expect(Math.abs(run(pushed, 0, 6).angle)).toBeLessThan(0.01)
  })
  it('limit se bahar nahi jaata', () => {
    expect(Math.abs(run({ angle: 0, speed: 0 }, 1e9, 2).angle)).toBeLessThanOrEqual(MAX_SWING)
  })
})

describe('reactions', () => {
  it('same line dobara nahi', () => {
    const first = react('pickup', '', () => 0).line
    expect(react('pickup', first, () => 0).line).not.toBe(first)
    expect(REACTIONS.pickup.lines).toContain(first)
  })
  it('baar baar poke se naraaz', () => {
    let times: number[] = []
    let event = ''
    for (let i = 0; i < 5; i++) ({ times, event } = pokeEvent(times, i * 100, 'body'))
    expect(event).toBe('annoyed')
    expect(pokeEvent(times, 60_000, 'head').event).toBe('headPat')
  })
})
