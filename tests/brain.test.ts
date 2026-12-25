import { describe, expect, it } from 'vitest'
import { askGemini, buildRequest, MAX_TURNS, type Turn } from '../src/shared/brain'

const reply = (status: number, body: unknown) =>
  (async () => new Response(JSON.stringify(body), { status })) as typeof fetch
const hi: Turn[] = [{ role: 'user', text: 'hi' }]

describe('brain', () => {
  it('history ko chhota rakhta hai aur user turn se shuru karta hai', () => {
    const long: Turn[] = Array.from({ length: 101 }, (_, i) => ({ role: i % 2 ? 'model' : 'user', text: `${i}` }))
    const { contents } = buildRequest(long)
    expect(contents).toHaveLength(MAX_TURNS * 2 - 1)
    expect(contents[0].role).toBe('user')
    expect(contents.at(-1)!.parts[0].text).toBe('100')
  })
  it('thought parts chhod kar jawab deta hai', async () => {
    const body = { candidates: [{ content: { parts: [{ text: 'soch', thought: true }, { text: 'Namaste!' }] } }] }
    await expect(askGemini(hi, 'k', 'm', reply(200, body))).resolves.toBe('Namaste!')
  })
  it('timeout par saaf message deta hai', async () => {
    const hang = (async () => { throw new DOMException('aborted', 'TimeoutError') }) as typeof fetch
    await expect(askGemini(hi, 'k', 'm', hang)).rejects.toThrow('timeout')
  })
  it('429 par saaf message deta hai', async () => {
    await expect(askGemini(hi, 'k', 'm', reply(429, {}))).rejects.toThrow('limit')
  })
})
