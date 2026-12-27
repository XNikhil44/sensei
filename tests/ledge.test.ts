import { describe, expect, it } from 'vitest'
import { findLedge, followLedge, type Win } from '../src/shared/ledge'
import { createPet, sitOn } from '../src/shared/pet'

const app: Win = { id: 1, left: 100, top: 400, right: 900, bottom: 900, ledge: true }
const popup: Win = { id: 2, left: 300, top: 300, right: 500, bottom: 500, ledge: false }

describe('baithne ki jagah', () => {
  it('window ke upari kinare ke paas chhodne par wahin', () => {
    expect(findLedge([app], 600, 430, 1040, 170)).toEqual({ id: 1, top: 400 })
  })

  it('beech hawa ya window ke andar chhodne par nahi', () => {
    expect(findLedge([app], 600, 250, 1040, 170)).toBeNull()
    expect(findLedge([app], 600, 650, 1040, 170)).toBeNull()
    expect(findLedge([app], 950, 400, 1040, 170)).toBeNull()
  })

  it('dhake hue kinare par nahi', () => {
    expect(findLedge([popup, app], 400, 400, 1040, 170)).toBeNull()
    expect(findLedge([popup, app], 700, 400, 1040, 170)?.id).toBe(1)
  })

  it('taskbar ke paas chhodne par taskbar', () => {
    expect(findLedge([], 600, 1000, 1040, 170)).toEqual({ id: null, top: 1040 })
  })

  it('screen ke bilkul upar wale kinare par nahi', () => {
    expect(findLedge([{ ...app, top: 40 }], 600, 40, 1040, 170)).toBeNull()
  })

  it('window ke saath chalti hai, chali jaaye to utarti hai', () => {
    expect(followLedge([{ ...app, left: 200, right: 1000, top: 500 }], 1, 300, 170)).toEqual({ x: 500, top: 500 })
    expect(followLedge([], 1, 300, 170)).toBeNull()
    expect(followLedge([popup, app], 1, 300, 170)).toBeNull()
  })

  it('kulhe theek kinare par aate hain', () => {
    const p = sitOn(createPet({ minX: 0, maxX: 1500, floorY: 620 }), 600, 400, 200, 420)
    expect(p.x + 210).toBe(600)
    expect(p.y + 225).toBe(400)
  })
})
