import { describe, expect, it } from 'vitest'
import { apply, context, emptyMemory, parseCommand, tick, type Memory } from '../src/shared/companion'

const say = (mem: Memory, text: string, now = 0) => apply(mem, parseCommand(text)!, now)

describe('commands', () => {
  it('focus ke alag tareeke samajhta hai', () => {
    for (const s of ['40 minute focus karte hain.', "Let's focus for 40 minutes", 'focus 40', 'Shushi, 40 min ka focus shuru karo'])
      expect(parseCommand(s), s).toEqual({ type: 'focus', minutes: 40 })
  })
  it('normal baat ko command nahi samajhta', () => {
    for (const s of ['focus kaise karun?', 'mere goals kya hone chahiye', 'remember', '500 minute focus', 'mujhe 40 minute focus karne mein dikkat hai'])
      expect(parseCommand(s), s).toBeNull()
  })
})

describe('memory', () => {
  it('timer poora hone par ek baar batata hai', () => {
    const { memory } = say(emptyMemory(), 'focus 1', 1000)
    expect(tick(memory, 60_000)).toBeNull()
    const done = tick(memory, 61_000)!
    expect(done.message).toContain('1 minute')
    expect(tick(done.memory, 99_000)).toBeNull()
  })
  it('goals add aur complete', () => {
    let m = say(emptyMemory(), 'goal add karo graphs revise').memory
    m = say(m, "add 'DBMS notes' to my goals").memory
    m = say(m, '1 ho gaya').memory
    expect(say(m, 'mere goals').reply).toBe('1. [ho gaya] graphs revise\n2. DBMS notes')
    expect(say(m, '5 done').reply).toContain('nahi mila')
  })
  it('yaad rakhta aur bhool jaata hai', () => {
    const m = say(emptyMemory(), 'yaad rakho ki mera exam Monday ko hai').memory
    expect(context(m)).toContain('mera exam Monday ko hai')
    expect(context(say(m, 'sab bhool jao').memory)).toBe('')
  })
})
