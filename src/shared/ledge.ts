// Kahan baith sakti hai: kisi app window ka upari kinara ya taskbar. Pure logic.

export interface Win {
  id: number
  left: number
  top: number
  right: number
  bottom: number
  /** false = sirf dhakne wali cheez (popup, maximized window), baithne layak nahi */
  ledge: boolean
}

export interface Ledge {
  /** null = taskbar */
  id: number | null
  top: number
}

/** kinare ke itne paas chhodo to chipak jaaye (pixel) */
const SNAP = 60
const TASKBAR_SNAP = 90
/** kinare se itna andar, taaki hawa mein na latke */
const EDGE = 20

/** `windows` upar wali pehle. Kya index wali window ka kinara x par dikh raha hai? */
function visibleAt(windows: Win[], index: number, x: number) {
  const y = windows[index].top + 2
  return !windows.slice(0, index).some((w) => x >= w.left && x < w.right && y >= w.top && y < w.bottom)
}

function fits(windows: Win[], index: number, x: number, minTop: number) {
  const w = windows[index]
  return w.ledge && w.top >= minTop && x >= w.left + EDGE && x <= w.right - EDGE && visibleAt(windows, index, x)
}

/** (x, y) = chhodte waqt kulhe ki jagah */
export function findLedge(windows: Win[], x: number, y: number, floor: number, minTop: number): Ledge | null {
  let best: Ledge | null = y >= floor - TASKBAR_SNAP ? { id: null, top: floor } : null
  let gap = best ? Math.abs(y - floor) : Infinity
  windows.forEach((w, i) => {
    const d = Math.abs(y - w.top)
    if (d <= SNAP && d < gap && w.top < floor && fits(windows, i, x, minTop)) {
      best = { id: w.id, top: w.top }
      gap = d
    }
  })
  return best
}

/** Jis window par baithi hai wo abhi bhi sahi hai? Haan to uski nayi jagah. */
export function followLedge(windows: Win[], id: number, offset: number, minTop: number): { x: number; top: number } | null {
  const i = windows.findIndex((w) => w.id === id)
  if (i < 0) return null
  const w = windows[i]
  const x = w.left + Math.min(Math.max(offset, EDGE), w.right - w.left - EDGE)
  return fits(windows, i, x, minTop) ? { x, top: w.top } : null
}
