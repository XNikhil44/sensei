import { describe, expect, it } from 'vitest'
import { GESTURES, gestureFor, parseGesture, weight } from '../src/shared/gestures'
import { synthesize } from '../src/shared/voice'

describe('gestures', () => {
  it('har pose mein valid numbers hain', () => {
    for (const [name, g] of Object.entries(GESTURES))
      for (let t = 0; t <= Math.min(g.seconds, 8); t += 0.1) {
        const p = g.pose(t)
        const all = [...Object.values(p.bones).flat(), p.lift ?? 0, p.turn ?? 0]
        expect(all.every(Number.isFinite), name).toBe(true)
      }
  })
  it('shuru aur ant mein weight zero', () => {
    expect([weight(0, 2), weight(1, 2), weight(2, 2), weight(100, Infinity)]).toEqual([0, 1, 0, 1])
  })
  it('commands aur jawab se gesture chunta hai', () => {
    expect(parseGesture('Shushi, dance karo!')).toBe('dance')
    expect(parseGesture('dance kaise seekhun')).toBeNull()
    expect(gestureFor('Hello! Kaise ho?')).toBe('wave')
    expect(gestureFor('Array ek list hoti hai.')).toBeNull()
  })
})

describe('voice', () => {
  it('voice aur style ke saath audio maangta hai', async () => {
    let sent = ''
    const spy = (async (_u: unknown, init?: RequestInit) => {
      sent = init!.body as string
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { data: 'UklG' } }] } }] }))
    }) as typeof fetch
    await expect(synthesize('hi', 'k', 'Leda', 'cute', spy)).resolves.toBe('UklG')
    const body = JSON.parse(sent)
    expect(body.generationConfig.speechConfig.voiceConfig).toEqual({ voice: 'Leda' })
    expect(body.contents[0].parts[0].speech_metadata).toEqual({ style: 'cute' })
  })
})
