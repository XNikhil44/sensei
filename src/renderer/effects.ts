import type { Effect } from '../shared/gestures'

const LOOK: Record<Effect, { marks: string[]; color: string; every: number }> = {
  hearts: { marks: ['♥', '❤', '♡'], color: '#ff4f8b', every: 0.3 },
  sparkle: { marks: ['✦', '✧', '✨'], color: '#ffc400', every: 0.3 },
  notes: { marks: ['♪', '♫'], color: '#7a5cff', every: 0.45 },
  zzz: { marks: ['z', 'Z'], color: '#4a90d9', every: 0.9 },
  anger: { marks: ['💢'], color: '#e5243b', every: 0.7 },
  sweat: { marks: ['💧'], color: '#3aa0ff', every: 0.8 },
  question: { marks: ['?'], color: '#ff8a00', every: 1.1 },
  stars: { marks: ['★', '✶'], color: '#ffb300', every: 0.25 }
}

/** Sar ke upar udte hearts waghera aur gaalon ki laali (DOM overlay). */
export class Effects {
  private wait = 0
  private cheeks = [...document.querySelectorAll<HTMLElement>('.blush')]

  update(dt: number, head: { x: number; y: number; tilt: number; facing: number }, fx: Effect | null, blush: number) {
    // chehra saamne ho tabhi gaal dikhte hain
    const visible = Math.abs(head.facing) < 0.5 && Math.abs(head.tilt) < 0.6 ? blush : 0
    this.cheeks.forEach((cheek, i) => {
      const dx = (i ? 1 : -1) * 10 + head.facing * 9
      cheek.style.left = `${head.x + dx * Math.cos(head.tilt) - 6}px`
      cheek.style.top = `${head.y - dx * Math.sin(head.tilt) - 3}px`
      cheek.style.opacity = String(visible * 0.55)
    })

    this.wait -= dt
    if (!fx || this.wait > 0) return
    const { marks, color, every } = LOOK[fx]
    this.wait = every
    const el = document.createElement('span')
    el.className = 'fx'
    el.textContent = marks[Math.floor(Math.random() * marks.length)]
    el.style.color = color
    el.style.left = `${head.x + (Math.random() - 0.5) * 56}px`
    el.style.top = `${Math.max(2, head.y - 46 - Math.random() * 14)}px`
    el.style.setProperty('--drift', `${(Math.random() - 0.5) * 30}px`)
    el.addEventListener('animationend', () => el.remove())
    document.body.appendChild(el)
  }
}
