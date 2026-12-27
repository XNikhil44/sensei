// Windows ki khuli windows padhna (sirf jagah aur size; andar ka kuch nahi padhte).
import koffi from 'koffi'
import type { Win } from '../shared/ledge'

const GW_HWNDNEXT = 2
const GWL_EXSTYLE = -20
const WS_EX_TRANSPARENT = 0x20
const WS_EX_TOOLWINDOW = 0x80
const WS_EX_LAYERED = 0x80000
const WS_EX_NOACTIVATE = 0x08000000
const DWMWA_EXTENDED_FRAME_BOUNDS = 9
const DWMWA_CLOAKED = 14
const SKIP = new Set(['Progman', 'WorkerW', 'Shell_TrayWnd', 'Shell_SecondaryTrayWnd'])

/** Returns a function listing visible windows, top-most first, in physical pixels. */
export function windowLister(ownPid: number, user = 'user32.dll', dwm = 'dwmapi.dll'): () => Win[] {
  const u = koffi.load(user)
  const d = koffi.load(dwm)
  const top = u.func('intptr_t __stdcall GetTopWindow(intptr_t h)')
  const next = u.func('intptr_t __stdcall GetWindow(intptr_t h, uint32_t cmd)')
  const visible = u.func('int __stdcall IsWindowVisible(intptr_t h)')
  const iconic = u.func('int __stdcall IsIconic(intptr_t h)')
  const zoomed = u.func('int __stdcall IsZoomed(intptr_t h)')
  const exStyle = u.func('int32_t __stdcall GetWindowLongW(intptr_t h, int index)')
  const owner = u.func('uint32_t __stdcall GetWindowThreadProcessId(intptr_t h, _Out_ uint32_t *pid)')
  const titleLength = u.func('int __stdcall GetWindowTextLengthW(intptr_t h)')
  const className = u.func('int __stdcall GetClassNameW(intptr_t h, _Out_ uint16_t *name, int max)')
  const attribute = d.func('int32_t __stdcall DwmGetWindowAttribute(intptr_t h, uint32_t attr, _Out_ int32_t *value, uint32_t size)')

  const name = new Uint16Array(256)
  const pid = new Uint32Array(1)
  const cloaked = new Int32Array(1)
  const rect = new Int32Array(4)

  return () => {
    const list: Win[] = []
    // 2000 ki seema: list beech mein badle to bhi loop atke nahi
    for (let h = top(0), n = 0; h && n < 2000; h = next(h, GW_HWNDNEXT), n++) {
      if (!visible(h) || iconic(h)) continue
      owner(h, pid)
      if (pid[0] === ownPid) continue
      cloaked[0] = 0
      attribute(h, DWMWA_CLOAKED, cloaked, 4)
      if (cloaked[0]) continue
      const style = exStyle(h, GWL_EXSTYLE)
      // overlays (game bar, screen tools) dikhte nahi, unhe ginna nahi
      if (style & WS_EX_TRANSPARENT) continue
      if (style & WS_EX_LAYERED && style & (WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE)) continue
      if (SKIP.has(String.fromCharCode(...name.subarray(0, className(h, name, name.length))))) continue
      if (attribute(h, DWMWA_EXTENDED_FRAME_BOUNDS, rect, 16) !== 0) continue
      const [left, t, right, bottom] = rect
      const ledge = !zoomed(h) && !(style & WS_EX_TOOLWINDOW) && titleLength(h) > 0 && right - left >= 200 && bottom - t >= 60
      list.push({ id: Number(h), left, top: t, right, bottom, ledge })
    }
    return list
  }
}
