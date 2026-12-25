import { describe, expect, it } from 'vitest'
import { encodeWav } from '../src/shared/wav'

describe('wav', () => {
  it('sahi header aur samples likhta hai', () => {
    const wav = encodeWav(new Float32Array([0, 1, -1, 2]), 16000)
    const view = new DataView(wav.buffer)
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe('RIFF')
    expect(view.getUint32(24, true)).toBe(16000)
    expect(view.getUint32(40, true)).toBe(8)
    expect([0, 1, 2, 3].map((i) => view.getInt16(44 + i * 2, true))).toEqual([0, 32767, -32767, 32767])
  })
})
