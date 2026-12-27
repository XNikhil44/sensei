import { describe, expect, it } from 'vitest'
import { CHARM_GESTURES, GESTURES, gestureFor, gestureSeconds, IDLE_GESTURES, pickIdle, REST_GESTURES, parseGesture, weight } from '../src/shared/gestures'
import { streamSpeech } from '../src/shared/voice'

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

describe('vrma lambaai', () => {
  it('chhote gesture clip tak, baithne/sone wale apne waqt tak', () => {
    expect(gestureSeconds('wave', { wave: 7 })).toBe(7)
    expect(gestureSeconds('wave', {})).toBe(GESTURES.wave.seconds)
    expect(gestureSeconds('perch', { perch: 3 })).toBe(GESTURES.perch.seconds)
    expect(gestureSeconds('sleep', { sleep: 3 })).toBe(Infinity)
  })
})

describe('idle', () => {
  it('teeno tarah ke gesture chunta hai', () => {
    const pick = (a: number) => pickIdle(() => a)
    expect(IDLE_GESTURES).toContain(pick(0.1))
    expect(CHARM_GESTURES).toContain(pick(0.6))
    expect(REST_GESTURES).toContain(pick(0.9))
  })
})

describe('voice', () => {
  it('stream ke tukde jodkar poore samples deta hai', async () => {
    let sent = ''
    let url = ''
    const event = (bytes: number[]) =>
      `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { data: Buffer.from(bytes).toString('base64') } }] } }] })}\r\n\r\n`
    const all = event([1, 2, 3]) + event([4, 5, 6])
    const spy = (async (u: unknown, init?: RequestInit) => {
      url = String(u)
      sent = init!.body as string
      return new Response(new ReadableStream({
        start(c) {
          // line beech se kati hui aaye tab bhi chale
          for (const piece of [all.slice(0, 17), all.slice(17)]) c.enqueue(new TextEncoder().encode(piece))
          c.close()
        }
      }))
    }) as typeof fetch
    const got: number[][] = []
    await streamSpeech('hi', 'k', (p) => got.push([...p]), 'Leda', 'cute', spy)
    expect(got).toEqual([[1, 2], [3, 4, 5, 6]])
    expect(url).toContain(':streamGenerateContent?alt=sse')
    expect(JSON.parse(sent).generationConfig.speechConfig.voiceConfig).toEqual({ voice: 'Leda' })
  })
})
