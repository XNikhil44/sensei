// Shushi kab kya bole aur kaunsa gesture kare.
import type { GestureName } from './gestures'

export type Event = 'pickup' | 'softLand' | 'hardLand' | 'headPat' | 'poke' | 'annoyed' | 'idle'

export const REACTIONS: Record<Event, { lines: string[]; gestures: GestureName[] }> = {
  pickup: { gestures: [], lines: [
    'Aye! Neeche utaaro mujhe!', 'Kya kar rahe ho! Chhodo na!', 'Hmph! Main koi teddy bear nahi hoon!',
    'Arre arre, gir jaungi!', 'Baka! Bina pooche kyun uthaya?', 'Mere pair zameen par chahiye, abhi!',
    'Uff, phir se? Tum nahi sudhroge!', 'Dheere! Mujhe chakkar aate hain!'] },
  softLand: { gestures: ['pout', 'hips'], lines: [
    'Hmph. Ab theek hai.', 'Zameen! Meri pyaari zameen!', 'Agli baar pooch kar uthana.', 'Bach gayi... thank you.'] },
  hardLand: { gestures: ['dizzy'], lines: [
    'Aaoo! Itni zor se kaun phenkta hai?', 'Sab kuch gol gol ghoom raha hai...', 'Ouch! Main gussa hoon!'] },
  headPat: { gestures: ['shy', 'nyan', 'heart', 'blush'], lines: [
    'Ehehe... aur karo na.', 'Nyaa~ accha lagta hai.', 'T-tumhare liye nahi sharma rahi!', 'Headpat! Aaj ka din ban gaya.'] },
  poke: { gestures: ['giggle', 'wave', 'peace', 'twirl', 'wink', 'chu'], lines: [
    'Hehe, gudgudi hoti hai!', 'Haan? Bulaya?', 'Peace!', 'Dekho, gol gol!', 'Padhai ho rahi hai na?'] },
  annoyed: { gestures: ['stomp', 'pout'], lines: [
    'Bas bhi karo!', 'Ungli mat karo, warna baat nahi karungi!', 'Hmph! Main naraaz hoon.'] },
  idle: { gestures: ['yawn', 'peace', 'twirl', 'heart', 'nyan', 'hips', 'giggle'], lines: [
    'Paani piya? Jao, piyo.', 'Thoda stretch kar lo.', 'Main yahin hoon, kaam karte raho.',
    'Hmm... mujhe neend aa rahi hai.', 'Aaj kuch naya seekha?', 'Aankhon ko thoda aaram do.'] }
}

const choose = <T>(list: T[], rand: () => number) => list[Math.floor(rand() * list.length)]

/** pichhli line turant repeat nahi hoti */
export function react(event: Event, last = '', rand: () => number = Math.random) {
  const { lines, gestures } = REACTIONS[event]
  const rest = lines.filter((l) => l !== last)
  return { line: choose(rest, rand), gesture: gestures.length ? choose(gestures, rand) : null }
}

/** 5 second mein 4 se zyada poke = naraaz */
export function pokeEvent(times: number[], now: number, part: 'head' | 'body'): { times: number[]; event: Event } {
  const recent = [...times.filter((t) => now - t < 5000), now]
  return { times: recent, event: recent.length > 4 ? 'annoyed' : part === 'head' ? 'headPat' : 'poke' }
}
