import { describe, expect, it } from 'vitest'
import { armPose, emptyTracker, fingerCurl, handSign, mirrorCommand, toMirror, track, twoHandHeart, type Point } from '../src/shared/mirror'

/** seedha khada haath: kalai (x, y) par, ungliyan upar; bent = kaun si mudi hai */
function hand(x = 0.5, y = 0.6, bent: boolean[] = [false, false, false, false, false]): Point[] {
  const h: Point[] = [[x, y]]
  const thumb: Point[] = bent[0] ? [[-0.03, -0.02], [-0.03, -0.05], [0, -0.06], [0.02, -0.07]] : [[-0.04, -0.02], [-0.07, -0.05], [-0.09, -0.07], [-0.11, -0.09]]
  h.push(...thumb.map(([a, b]): Point => [x + a, y + b]))
  ;[-0.03, -0.01, 0.01, 0.03].forEach((dx, i) => {
    const ys = bent[i + 1] ? [-0.09, -0.12, -0.09, -0.07] : [-0.09, -0.13, -0.16, -0.19]
    h.push(...ys.map((dy): Point => [x + dx, y + dy]))
  })
  return h
}
const face = { x: 0.5, y: 0.3, w: 0.2, roll: 0 }

describe('mirror', () => {
  it('ungli ka mudna', () => {
    expect(fingerCurl(hand()).every((c) => c < 0.3)).toBe(true)
    expect(fingerCurl(hand(0.5, 0.6, [true, true, true, true, true])).every((c) => c > 0.6)).toBe(true)
  })
  it('peace aur mutthi', () => {
    expect(handSign(hand(0.5, 0.6, [true, false, false, true, true]))).toBe('peace')
    expect(handSign(hand(0.5, 0.6, [true, true, true, true, true]))).toBeNull()
  })
  it('khule haath dil nahi', () => expect(twoHandHeart(hand(0.3), hand(0.7))).toBe(false))
  it('aaina: tasveer ke baayen wala haath Shushi ka baayan', () => {
    const m = toMirror({ hands: [hand(0.15)], face })
    expect(m.left).not.toBeNull()
    expect(m.right).toBeNull()
    expect(toMirror({ hands: [hand(0.8), hand(0.2)], face }).right!.out).toBeGreaterThan(1)
  })
  it('neeche haath = baah neeche, bagal mein utha = upar', () => {
    const curl = fingerCurl(hand())
    expect(armPose({ up: -5, out: 1, curl }, 'right')[0][2]).toBeCloseTo(1.25)
    expect(armPose({ up: 0, out: 2, curl }, 'right')[0][2]).toBeLessThan(0)
    expect(armPose({ up: 0, out: 2, curl }, 'left')[0][2]).toBeGreaterThan(0)
  })
  it('wave hilane par ek baar pakadta hai', () => {
    let t = emptyTracker()
    const signs: string[] = []
    ;[0.2, 0.3, 0.2, 0.3, 0.2, 0.3, 0.2].forEach((x, i) => {
      const r = track(t, { hands: [hand(x)], face }, 1000 + i * 150)
      t = r.tracker
      if (r.sign) signs.push(r.sign)
    })
    expect(signs).toEqual(['wave'])
  })
  it('ruka hua khula haath wave nahi', () => {
    let t = emptyTracker()
    for (let i = 0; i < 8; i++) {
      const r = track(t, { hands: [hand(0.2)], face }, i * 150)
      t = r.tracker
      expect(r.sign).toBeNull()
    }
  })
  it('commands', () => {
    expect(mirrorCommand('mirror mode')).toBe('on')
    expect(mirrorCommand('meri copy karo')).toBe('on')
    expect(mirrorCommand('mirror off')).toBe('off')
    expect(mirrorCommand('mirror kya hota hai')).toBeNull()
  })
})
