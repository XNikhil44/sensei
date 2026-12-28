import { describe, expect, it } from 'vitest'
import { cameraCommand, describeMood, emptyMood, emptyTally, focusReport, observe, record, type Mood, type Reading } from '../src/shared/mood'

function feed(mood: Mood, reading: Reading, times: number, now: number) {
  const events: string[] = []
  for (let i = 0; i < times; i++) {
    const out = observe(mood, reading, now + i * 350)
    mood = out.mood
    if (out.event) events.push(out.event)
  }
  return { mood, events }
}

describe('mood', () => {
  it('ek-do frame par nahi, tikne par ek hi baar bolta hai', () => {
    expect(feed(emptyMood(), 'happy', 3, 0).events).toEqual([])
    expect(feed(emptyMood(), 'happy', 20, 0).events).toEqual(['happy'])
  })

  it('jaldi jaldi nahi bolta, par mood yaad rakhta hai', () => {
    const first = feed(emptyMood(), 'happy', 8, 0)
    const soon = feed(first.mood, 'sad', 8, 10_000)
    expect(soon.events).toEqual([])
    expect(describeMood(soon.mood)).toContain('udaas')
    expect(feed(soon.mood, 'angry', 8, 60_000).events).toEqual(['angry'])
  })

  it('der baad wapas aane par welcome', () => {
    const away = feed(emptyMood(), 'noface', 3, 0)
    expect(feed(away.mood, 'neutral', 1, 90_000).events).toEqual(['back'])
    expect(feed(away.mood, 'neutral', 1, 5_000).events).toEqual([])
  })

  it('pehli reading se hi bata deti hai ki chehra dikh raha hai', () => {
    expect(describeMood(feed(emptyMood(), 'happy', 1, 0).mood)).toContain('khush')
    expect(describeMood(emptyMood())).toContain('nahi aayi')
  })

  it('commands', () => {
    expect(cameraCommand('camera on karo')).toBe('on')
    expect(cameraCommand('camera band')).toBe('off')
    expect(cameraCommand('camera kholo')).toBe('on')
    expect(cameraCommand('open camera')).toBe('on')
    expect(cameraCommand('can u see my face?')).toBe('ask')
    expect(cameraCommand('mera mood kya hai?')).toBe('ask')
    for (const q of ['Chehra dikh nahi raha?', 'mera chehra dikh raha hai?', 'tum mujhe dekh sakti ho?', 'camera chalu hai kya']) {
      expect(cameraCommand(q)).toBe('ask')
    }
    expect(cameraCommand('camera kaise kaam karta hai')).toBeNull()
  })
})

describe('focus report', () => {
  const run = (readings: [Reading, number][]) => {
    let tally = emptyTally()
    let now = 0
    for (const [reading, seconds] of readings) {
      for (let i = 0; i < seconds * 2; i++) tally = record(tally, reading, (now += 500))
    }
    return focusReport(tally)
  }

  it('percentage banata hai jinka jod 100 hai', () => {
    const report = run([['neutral', 42], ['happy', 12], ['noface', 6]])!
    expect(report).toContain('1 minute')
    expect([...report.matchAll(/(\d+)%/g)].reduce((sum, m) => sum + Number(m[1]), 0)).toBe(100)
    expect(report.indexOf('Normal')).toBeLessThan(report.indexOf('Khush'))
  })

  it('bahut kam dekha ho to report nahi, aur camera band ka waqt nahi ginta', () => {
    expect(run([['neutral', 5]])).toBeNull()
    let tally = record(emptyTally(), 'happy', 0)
    tally = record(tally, 'happy', 600_000)
    expect(tally.ms.happy).toBe(1000)
  })

  it('command', () => {
    expect(cameraCommand('focus report dikhao')).toBe('report')
    expect(cameraCommand('mood report')).toBe('report')
  })
})
