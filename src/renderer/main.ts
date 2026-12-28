import * as THREE from 'three'
import { VIEW_SCALE } from '../shared/stride'
import { Avatar } from './avatar'
import { Speech } from './speech'
import { Effects } from './effects'
import type { Bridge, Frame } from '../shared/ipc'

declare global {
  interface Window { sensei: Bridge }
}

const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' })
// thoda zyada resolution par banao: kinare chikne dikhte hain
renderer.setPixelRatio(Math.min(window.devicePixelRatio * 1.25, 2))
renderer.setSize(innerWidth, innerHeight)
document.body.appendChild(renderer.domElement)

const scene = new THREE.Scene()
scene.add(new THREE.AmbientLight(0xffffff, 1.1))
const sun = new THREE.DirectionalLight(0xffffff, 1.6)
sun.position.set(0.5, 1, 1)
scene.add(sun)

const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20)
const avatar = new Avatar()
let frame: Frame = { mode: 'idle', facing: 0, dip: 0, cursorX: 0, cursorY: 0, x: 0, y: 0, vx: 0, vy: 0 }
window.sensei.onFrame((f) => { frame = f })
const speech = new Speech()
const effects = new Effects()
const headPos = new THREE.Vector3()
window.sensei.onSay((say) => {
  if ('text' in say) return speech.say(say.text)
  if (say.first) speech.stop()
  speech.push(say.pcm)
})
window.sensei.onGesture((name) => avatar.play(name))
let mirrorAt = 0
window.sensei.onMirror((m) => {
  avatar.mirror = m
  mirrorAt = performance.now()
})
addEventListener('dblclick', () => window.sensei.openChat())

/** pair window ke bottom par, sir ke upar thodi jagah */
function fitCamera() {
  const viewHeight = avatar.height * VIEW_SCALE
  const half = (viewHeight * (innerWidth / innerHeight)) / 2
  camera.left = -half
  camera.right = half
  camera.top = viewHeight - 0.004
  camera.bottom = -0.004
  camera.position.set(0, 0, 5)
  camera.updateProjectionMatrix()
}

// Khali jagah par click neeche wali app tak jaye: cursor ke pixel ka alpha dekho
const pixel = new Uint8Array(4)
let clickThrough: boolean | null = null
/** jhaankte waqt neeche ke itne pixel chhupe hain */
let hidden = 0
let pressedAt: number | null = null
let lookedAt = 0
let lookedX = NaN
let lookedY = NaN

function updateClickThrough(now: number) {
  const gl = renderer.getContext()
  const ratio = renderer.getPixelRatio()
  const { cursorX: x, cursorY: y } = frame
  // readPixels GPU ko rokta hai: cursor hile tab, warna second mein 10 baar
  if (pressedAt === null && x === lookedX && y === lookedY && now - lookedAt < 100) return
  lookedAt = now
  lookedX = x
  lookedY = y
  let solid = pressedAt !== null
  if (!solid && x >= 0 && y >= 0 && x < innerWidth && y < innerHeight - hidden) {
    gl.readPixels(Math.floor(x * ratio), gl.drawingBufferHeight - 1 - Math.floor(y * ratio), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    solid = pixel[3] > 20
  }
  if (clickThrough !== !solid) {
    clickThrough = !solid
    window.sensei.setClickThrough(clickThrough)
  }
}

// Halka tap = poke; pakad kar hilaya ya der tak dabaya = uthana
let press: { x: number; y: number; partY: number; timer: number; dragging: boolean } | null = null

/** world height ko window ke pixel mein */
const screenY = (height: number) => ((camera.top - height) / (camera.top - camera.bottom)) * innerHeight

function lift() {
  if (!press || press.dragging) return
  press.dragging = true
  clearTimeout(press.timer)
  window.sensei.dragStart(screenY(avatar.hipHeight))
}

addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return
  pressedAt = performance.now()
  document.body.setPointerCapture(e.pointerId)
  press = { x: e.screenX, y: e.screenY, partY: e.clientY, timer: window.setTimeout(lift, 250), dragging: false }
})
addEventListener('pointermove', (e) => {
  if (press && Math.hypot(e.screenX - press.x, e.screenY - press.y) > 6) lift()
})
function endPress() {
  if (!press) return
  clearTimeout(press.timer)
  if (press.dragging) window.sensei.dragEnd()
  else window.sensei.poke(press.partY < screenY(avatar.neckHeight) ? 'head' : 'body')
  press = null
  pressedAt = null
}
addEventListener('pointerup', endPress)
addEventListener('pointercancel', endPress)
addEventListener('blur', endPress)

const bubble = document.getElementById('bubble')!
let bubbleTimer = 0
window.sensei.onBubble((text) => {
  bubble.textContent = text
  bubble.classList.add('show')
  clearTimeout(bubbleTimer)
  bubbleTimer = window.setTimeout(() => bubble.classList.remove('show'), Math.min(12_000, 1800 + text.length * 70))
})

async function start() {
  await avatar.load(await window.sensei.loadModel())
  window.sensei.animationLengths(await avatar.loadClips(await window.sensei.loadAnimations()))
  scene.add(avatar.root)
  fitCamera()
  let last = performance.now()
  let lastBusy: boolean | null = null
  renderer.setAnimationLoop((now) => {
    const dt = Math.max(0, (now - last) / 1000)
    // harkat mein ~60 fps, aaram mein ~30: CPU/GPU aadha
    const resting = frame.mode === 'idle' && avatar.calm && avatar.mouth === null && !press
    if (dt < (resting ? 1 / 36 : 1 / 75)) return
    avatar.mouth = speech.mouth(now / 1000)
    // camera ruk jaaye to aakhri pose par atki na rahe
    if (avatar.mirror && now - mirrorAt > 1500) avatar.mirror = null
    last = now
    const step = Math.min(dt, 0.05)
    avatar.update(step, frame, innerWidth, innerHeight)
    const busy = avatar.busy || avatar.mouth !== null
    if (busy !== lastBusy) {
      window.sensei.setPoseBusy(busy)
      lastBusy = busy
    }
    renderer.render(scene, camera)
    // taskbar ki oonchai se kaafi zyada neeche hai to wo jhaank rahi hai
    const cut = !frame.sitting && frame.dip > 90 ? frame.dip : 0
    if (cut !== hidden) {
      hidden = cut
      renderer.domElement.style.clipPath = cut ? `inset(0 0 ${cut}px 0)` : ''
    }
    const { tilt, facing } = avatar.head(headPos)
    effects.update(step, {
      x: ((headPos.x - camera.left) / (camera.right - camera.left)) * innerWidth,
      y: screenY(headPos.y + 0.04), tilt, facing
    }, avatar.fx, avatar.paintsBlush ? 0 : avatar.blush)
    updateClickThrough(now)
  })
}

start().catch((err: Error) => {
  const box = document.getElementById('error')!
  box.style.display = 'block'
  box.textContent = `Model load nahi hua: ${err.message}`
})
