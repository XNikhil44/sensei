// Camera ki readings se tay karna ki kab bolna hai. Pure logic.

export type Emotion = 'angry' | 'disgust' | 'fearful' | 'happy' | 'neutral' | 'sad' | 'surprised'
export type Reading = Emotion | 'noface'
export type MoodEvent = Exclude<Emotion, 'neutral' | 'disgust'> | 'back'

export interface Mood {
  recent: Reading[]
  /** pakka mood; ek-do frame se nahi badalta */
  current: Emotion | null
  lastSpoke: number
  awaySince: number | null
}

export const emptyMood = (): Mood => ({ recent: [], current: null, lastSpoke: -Infinity, awaySince: null })

const WINDOW = 8 // ~3 second
const AGREE = 5
const COOLDOWN = 45_000
const AWAY = 60_000

export function observe(mood: Mood, reading: Reading, now: number): { mood: Mood; event: MoodEvent | null } {
  const recent = [...mood.recent, reading].slice(-WINDOW)
  if (reading === 'noface') {
    return { mood: { ...mood, recent, awaySince: mood.awaySince ?? now }, event: null }
  }
  if (mood.awaySince !== null && now - mood.awaySince >= AWAY) {
    return { mood: { ...mood, recent: [reading], current: null, awaySince: null, lastSpoke: now }, event: 'back' }
  }
  const next = { ...mood, recent, awaySince: null }
  if (recent.filter((r) => r === reading).length < AGREE || reading === mood.current) return { mood: next, event: null }
  next.current = reading
  if (reading === 'neutral' || reading === 'disgust' || now - mood.lastSpoke < COOLDOWN) return { mood: next, event: null }
  return { mood: { ...next, lastSpoke: now }, event: reading }
}

export const MOOD_LINES: Record<MoodEvent, string[]> = {
  happy: ['Aap muskura rahe ho! Mujhe bhi accha lag raha hai.', 'Wah, aaj to mood accha hai!'],
  sad: ['Thode udaas lag rahe ho. Baat karni hai?', 'Kya hua? Main yahin hoon.'],
  angry: ['Lagta hai kuch pareshan kar raha hai. Ek gehri saans lete hain?', 'Gussa aa raha hai? Do minute ka break le lo.'],
  surprised: ['Arre! Kya dekh liya?', 'Itne hairaan? Mujhe bhi batao!'],
  fearful: ['Sab theek hai? Aap ghabraye hue lag rahe ho.'],
  back: ['Aap wapas aa gaye!', 'Welcome back! Chalo kaam par.']
}

const NAMES: Record<Emotion, string> = {
  happy: 'khush', sad: 'udaas', angry: 'gusse mein', surprised: 'hairaan', fearful: 'ghabraye hue', disgust: 'chidhe hue', neutral: 'normal'
}

export function describeMood(mood: Mood): string {
  if (mood.awaySince !== null) return 'Mujhe abhi aapka chehra dikh nahi raha.'
  // pakka mood na bana ho to haal ki readings mein jo sabse zyada dikha
  const faces = mood.recent.filter((r): r is Emotion => r !== 'noface')
  const count = (e: Emotion) => faces.filter((f) => f === e).length
  const likely = mood.current ?? [...faces].sort((a, b) => count(b) - count(a))[0]
  return likely ? `Haan, chehra dikh raha hai. Mujhe aap ${NAMES[likely]} lag rahe ho.` : 'Camera se abhi tasveer nahi aayi, ek second.'
}

/** focus ke dauran har mood kitni der dikha (sirf ginti, koi tasveer nahi) */
export interface Tally {
  ms: Partial<Record<Reading, number>>
  last: number | null
}

export const emptyTally = (): Tally => ({ ms: {}, last: null })

export function record(tally: Tally, reading: Reading, now: number): Tally {
  // camera beech mein band raha ho to wo waqt nahi ginte
  const passed = tally.last === null ? 0 : Math.min(now - tally.last, 1000)
  return { ms: { ...tally.ms, [reading]: (tally.ms[reading] ?? 0) + passed }, last: now }
}

const LABELS: Record<Reading, string> = {
  neutral: 'Normal', happy: 'Khush', sad: 'Udaas', angry: 'Gussa', surprised: 'Hairaan',
  fearful: 'Ghabraaya', disgust: 'Chidha hua', noface: 'Saamne nahi'
}

/** 10 second se kam dekha ho to report ka matlab nahi */
export function focusReport(tally: Tally): string | null {
  const entries = Object.entries(tally.ms) as [Reading, number][]
  const total = entries.reduce((sum, [, ms]) => sum + ms, 0)
  if (total < 10_000) return null
  // bache hue percent sabse bade remainder walon ko, taaki jod 100 rahe
  const parts = entries.map(([reading, ms]) => ({ reading, percent: Math.floor((ms * 100) / total), rest: (ms * 100) % total }))
  const spare = 100 - parts.reduce((sum, p) => sum + p.percent, 0)
  ;[...parts].sort((a, b) => b.rest - a.rest).slice(0, spare).forEach((p) => p.percent++)
  const list = parts.filter((p) => p.percent > 0).sort((a, b) => b.percent - a.percent)
    .map((p) => `${LABELS[p.reading]} ${p.percent}%`).join(', ')
  const watched = total < 59_000 ? `${Math.round(total / 1000)} second` : `${Math.round(total / 60_000)} minute`
  return `Focus mood report (camera ne ${watched} dekha): ${list}`
}

export function cameraCommand(text: string): 'on' | 'off' | 'ask' | 'report' | null {
  const s = text.trim().replace(/^shushi[, ]+/i, '').replace(/[.!?।]+$/, '')
  if (/^(?:(?:mera )?(?:focus|mood) report(?: dikhao| batao| do)?)$/i.test(s)) return 'report'
  if (/^(?:camera|mood detection) (?:on|chalu|start|kholo|khol do)(?: karo| kar do)?$/i.test(s)) return 'on'
  if (/^(?:open|start|turn on) (?:the |my )?camera$/i.test(s)) return 'on'
  // sawaal se camera khud chalu nahi hota, sirf haal batati hai
  if (/^(?:can (?:you|u) see (?:me|my face)|are (?:you|u) seeing me)$/i.test(s)) return 'ask'
  if (/^(?:camera|mood detection) (?:off|band|stop)(?: karo| kar do)?$/i.test(s)) return 'off'
  if (/^(?:mera mood (?:kya hai|batao|kaisa hai)|what(?:'s| is) my mood)$/i.test(s)) return 'ask'
  if (/^(?:(?:mera )?(?:chehra|face) dikh (?:raha|rahi)(?: hai)?(?: ya nahi| nahi(?: raha)?)?|(?:kya )?(?:tum )?mujhe dekh (?:sakti|rahi) ho(?: kya)?|camera chalu hai(?: kya)?)$/i.test(s)) return 'ask'
  if (/^chehra dikh nahi raha$/i.test(s)) return 'ask'
  return null
}
