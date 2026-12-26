import * as THREE from 'three'
import { Avatar } from './avatar'
import type { Bridge, Frame } from '../shared/ipc'

declare global {
  interface Window { sensei: Bridge }
}

const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true })
renderer.setPixelRatio(window.devicePixelRatio)
renderer.setSize(innerWidth, innerHeight)
document.body.appendChild(renderer.domElement)

const scene = new THREE.Scene()
scene.add(new THREE.AmbientLight(0xffffff, 1.1))
const sun = new THREE.DirectionalLight(0xffffff, 1.6)
sun.position.set(0.5, 1, 1)
scene.add(sun)

const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20)
const avatar = new Avatar()
let frame: Frame = { mode: 'idle', facing: 0, cursorX: 0, cursorY: 0 }
window.sensei.onFrame((f) => { frame = f })
window.sensei.onSay((text) => {
  if (/poore!|Shabash/.test(text)) avatar.cheer()
  speechSynthesis.cancel()
  const speech = new SpeechSynthesisUtterance(text)
  const voice = speechSynthesis.getVoices().find((v) => /(en|hi)[-_]IN/i.test(v.lang))
  if (voice) speech.voice = voice
  speech.pitch = 1.3
  speech.onstart = () => { avatar.talking = true }
  speech.onend = speech.onerror = () => { avatar.talking = false }
  speechSynthesis.speak(speech)
})
addEventListener('dblclick', () => window.sensei.openChat())
speechSynthesis.getVoices() // voices pehle se load kar lo

/** pair window ke bottom par, sir ke upar thodi jagah */
function fitCamera() {
  const viewHeight = avatar.height * 1.18
  const half = (viewHeight * (innerWidth / innerHeight)) / 2
  camera.left = -half
  camera.right = half
  camera.top = viewHeight - 0.02
  camera.bottom = -0.02
  camera.position.set(0, 0, 5)
  camera.updateProjectionMatrix()
}

// Khali jagah par click neeche wali app tak jaye: cursor ke pixel ka alpha dekho
const pixel = new Uint8Array(4)
let clickThrough: boolean | null = null
let pressedAt: number | null = null

function updateClickThrough() {
  const gl = renderer.getContext()
  const ratio = renderer.getPixelRatio()
  const { cursorX: x, cursorY: y } = frame
  let solid = pressedAt !== null
  if (!solid && x >= 0 && y >= 0 && x < innerWidth && y < innerHeight) {
    gl.readPixels(Math.floor(x * ratio), Math.floor((innerHeight - y) * ratio), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    solid = pixel[3] > 20
  }
  if (clickThrough !== !solid) {
    clickThrough = !solid
    window.sensei.setClickThrough(clickThrough)
  }
}

addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return
  pressedAt = performance.now()
  document.body.setPointerCapture(e.pointerId)
  window.sensei.dragStart()
})
function endPress() {
  if (pressedAt === null) return
  if (performance.now() - pressedAt < 220) avatar.cheer()
  pressedAt = null
  window.sensei.dragEnd()
}
addEventListener('pointerup', endPress)
addEventListener('pointercancel', endPress)
addEventListener('blur', endPress)

async function start() {
  await avatar.load(await window.sensei.loadModel())
  scene.add(avatar.root)
  fitCamera()
  let last = performance.now()
  renderer.setAnimationLoop((now) => {
    const dt = (now - last) / 1000
    // idle mein 30 fps, CPU bachane ke liye
    if (frame.mode === 'idle' && !avatar.talking && dt < 1 / 31) return
    last = now
    avatar.update(Math.min(dt, 0.05), frame, innerWidth, innerHeight)
    renderer.render(scene, camera)
    updateClickThrough()
  })
}

start().catch((err: Error) => {
  const box = document.getElementById('error')!
  box.style.display = 'block'
  box.textContent = `Model load nahi hua: ${err.message}`
})
