import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { VRM, VRMLoaderPlugin, VRMUtils, type VRMHumanBoneName } from '@pixiv/three-vrm'
import type { Frame } from '../shared/ipc'
import { GESTURES, weight, type Bone, type Effect, type Face, type GestureName, type Hand, type Pose, type V3 } from '../shared/gestures'
import { swing, type Swing } from '../shared/physics'

const FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Little'] as const
/** ek poore kadam-chakkar mein kitne metre */
const STRIDE = 0.62

/** VRM model + saari procedural animation. */
export class Avatar {
  readonly root = new THREE.Group()
  height = 1.6
  /** 0..1, awaaz ki loudness; null = chup */
  mouth: number | null = null
  private vrm!: VRM
  /** VRM 0.x aur 1.0 mein bone axes ulte hote hain */
  private sign = 1
  private time = 0
  private blinkIn = 2
  private yaw = 0
  private gesture: { name: GestureName; t: number } | null = null
  private lastMode: Frame['mode'] = 'idle'
  private step = 0
  private lastX = 0
  private roll = 0
  /** sar ke upar effect aur gaalon ki laali, main.ts padhta hai */
  fx: Effect | null = null
  blush = 0
  private current = new Map<Bone, THREE.Euler>()
  private lift = 0
  private look = new THREE.Object3D()
  /** hip ke around jhoolne ke liye */
  private pivot = new THREE.Group()
  private inner = new THREE.Group()
  private pendulum: Swing = { angle: 0, speed: 0 }
  private lastVx = 0
  private held = 0
  hipHeight = 0.9
  neckHeight = 1.3
  private curl = { left: [0, 0, 0, 0, 0], right: [0, 0, 0, 0, 0] }

  get busy() { return this.gesture !== null }

  async load(bytes: Uint8Array) {
    const loader = new GLTFLoader()
    loader.register((p) => new VRMLoaderPlugin(p))
    const gltf = await loader.parseAsync(new Uint8Array(bytes).buffer, '')
    this.vrm = gltf.userData.vrm as VRM
    if (!this.vrm) throw new Error('Ye valid VRM file nahi hai')
    this.sign = this.vrm.meta.metaVersion === '0' ? -1 : 1
    VRMUtils.rotateVRM0(this.vrm)
    this.vrm.scene.traverse((o) => { o.frustumCulled = false })
    this.height = new THREE.Box3().setFromObject(this.vrm.scene).max.y
    this.vrm.scene.updateMatrixWorld(true)
    const at = (name: 'hips' | 'neck') => this.vrm.humanoid.getRawBoneNode(name)?.getWorldPosition(new THREE.Vector3()).y
    this.hipHeight = at('hips') ?? this.height * 0.55
    this.neckHeight = at('neck') ?? this.height * 0.82
    this.pivot.position.y = this.hipHeight
    this.inner.position.y = -this.hipHeight
    this.inner.add(this.vrm.scene)
    this.pivot.add(this.inner)
    this.root.add(this.pivot)
    if (this.vrm.lookAt) this.vrm.lookAt.target = this.look
  }

  play(name: GestureName) {
    this.gesture = { name, t: 0 }
  }

  /** sar ki jagah aur jhukav (screen par effects ke liye) */
  head(out: THREE.Vector3): { tilt: number; facing: number } {
    const node = this.vrm.humanoid.getRawBoneNode('head')!
    node.getWorldPosition(out)
    const neck = this.vrm.humanoid.getRawBoneNode('neck')!.getWorldPosition(new THREE.Vector3())
    return { tilt: Math.atan2(-(out.x - neck.x), out.y - neck.y), facing: this.root.rotation.y }
  }

  /** Base pose: saans, chalna, latakna */
  private base(f: Frame): Record<Bone, V3> {
    const t = this.time
    const walking = f.mode === 'walk'
    const breath = Math.sin(t * 1.8)
    const sway = Math.sin(t * 0.7)
    const talk = this.mouth === null ? 0 : Math.sin(t * 3.1)

    if (f.mode === 'drag' || f.mode === 'fall') {
      // pehle 3 second haath-pair maarti hai, phir thak kar latak jaati hai
      const fight = f.mode === 'drag' ? Math.max(0.15, 1 - Math.max(0, this.held - 3) / 2) : 0.4
      const kick = Math.sin(t * 13) * 0.55 * fight
      const flail = Math.sin(t * 15) * 0.45 * fight
      const air = THREE.MathUtils.clamp(f.vy / 900, -0.5, 1) // neeche girte waqt haath-pair upar
      const hang = -this.pendulum.angle // pair gravity ki taraf
      return {
        spine: [0.22, 0, hang * 0.25], chest: [0.1, 0, hang * 0.15], neck: [0, 0, 0],
        head: [f.mode === 'drag' ? -0.15 : -0.05, Math.sin(t * 6) * 0.3 * fight, hang * 0.3],
        leftUpperArm: [flail * 0.5, 0, -0.75 + air * 1.6 + flail], rightUpperArm: [-flail * 0.5, 0, 0.75 - air * 1.6 + flail],
        leftLowerArm: [0, -0.5, -0.1 + flail], rightLowerArm: [0, 0.5, 0.1 + flail],
        leftHand: [0, 0, -0.2], rightHand: [0, 0, 0.2],
        leftUpperLeg: [-0.3 + kick - air * 0.3, 0, hang * 0.5 + 0.04], rightUpperLeg: [-0.3 - kick - air * 0.3, 0, hang * 0.5 - 0.04],
        leftLowerLeg: [0.6 + Math.max(0, -kick), 0, 0], rightLowerLeg: [0.6 + Math.max(0, kick), 0, 0]
      }
    }

    if (walking) return this.walk(breath)

    const calm = f.mode === 'idle'
    return {
      hips: [0, 0, calm ? sway * 0.025 : 0], // ek pair par wazan
      spine: [breath * 0.015, 0, calm ? -sway * 0.015 : 0],
      chest: [breath * 0.025, 0, 0],
      neck: [0, 0, 0],
      head: [talk * 0.04, 0, calm ? Math.sin(t * 0.5) * 0.05 : 0],
      // bolte waqt haath halke se hilte hain
      leftUpperArm: [0, 0, -1.25 - breath * 0.02],
      rightUpperArm: [-Math.abs(talk) * 0.18, 0, 1.25 + breath * 0.02],
      leftLowerArm: [0, -0.08, -0.08],
      rightLowerArm: [0, 0.08 + Math.abs(talk) * 0.9, 0.08],
      leftHand: [0, 0, 0],
      rightHand: [0, 0, talk * 0.2],
      leftUpperLeg: [0, 0, calm ? -sway * 0.02 : 0],
      rightUpperLeg: [0, 0, calm ? -sway * 0.02 : 0],
      leftLowerLeg: [0, 0, 0], rightLowerLeg: [0, 0, 0], leftFoot: [0, 0, 0], rightFoot: [0, 0, 0]
    }
  }

  /** asli chaal: pair aage jaate waqt ghutna mudta hai, haath ulte jhoolte hain, kamar ghoomti hai */
  private walk(breath: number): Record<Bone, V3> {
    const p = this.step
    const leg = (q: number) => {
      const hip = -0.4 * Math.cos(q)
      const knee = 0.08 + 0.95 * Math.pow(Math.max(0, -Math.sin(q)), 1.5) + 0.12 * Math.pow(Math.max(0, Math.sin(q)), 2)
      return { hip, knee, foot: -(hip + knee) * 0.55 + 0.18 * Math.max(0, Math.cos(q)) * -1 }
    }
    const left = leg(p)
    const right = leg(p + Math.PI)
    const c = Math.cos(p)
    return {
      hips: [0, 0.11 * c, 0.05 * Math.sin(p)],
      spine: [0.05 + breath * 0.01, -0.13 * c, -0.04 * Math.sin(p)],
      chest: [breath * 0.02, -0.05 * c, 0], neck: [0, 0.04 * c, 0], head: [-0.02, 0.03 * c, 0],
      leftUpperArm: [0.34 * c, 0, -1.3], rightUpperArm: [-0.34 * c, 0, 1.3],
      leftLowerArm: [0, -0.2 - 0.3 * Math.max(0, -c), -0.05], rightLowerArm: [0, 0.2 + 0.3 * Math.max(0, c), 0.05],
      leftHand: [0, 0, 0], rightHand: [0, 0, 0],
      // pair thode andar, ladkiyon wali line mein chaal
      leftUpperLeg: [left.hip, 0, -0.025], rightUpperLeg: [right.hip, 0, 0.025],
      leftLowerLeg: [left.knee, 0, 0], rightLowerLeg: [right.knee, 0, 0],
      leftFoot: [left.foot, 0, 0], rightFoot: [right.foot, 0, 0]
    }
  }

  /** ungliyan: mutthi, V sign ya dheeli */
  private fingers(side: 'left' | 'right', shape: Hand | undefined, ease: number) {
    const dir = (side === 'left' ? -1 : 1) * this.sign
    FINGERS.forEach((finger, i) => {
      const open = shape === 'peace' && (finger === 'Index' || finger === 'Middle')
      const target = !shape ? 0.18 : open ? 0 : finger === 'Thumb' ? 0.6 : 1.45
      const now = (this.curl[side][i] += (target - this.curl[side][i]) * ease)
      const joints = finger === 'Thumb' ? ['Proximal', 'Distal'] : ['Proximal', 'Intermediate', 'Distal']
      for (const joint of joints) {
        const node = this.vrm.humanoid.getNormalizedBoneNode(`${side}${finger}${joint}` as VRMHumanBoneName)
        if (!node) continue
        if (finger === 'Thumb') node.rotation.set(0, -dir * now * 0.7, 0)
        else node.rotation.set(0, open && finger === 'Index' ? dir * 0.12 : 0, dir * now)
      }
    })
  }

  private track(dt: number, f: Frame, pxPerMetre: number) {
    // kadam utne hi jitni doori chali, taaki pair fisle nahi
    const moved = f.mode === 'walk' ? Math.min(20, Math.abs(f.x - this.lastX)) : 0
    this.step += (moved / (STRIDE * pxPerMetre)) * Math.PI * 2
    this.lastX = f.x

    if (this.lastMode === 'fall' && f.mode === 'idle') this.play('land')
    this.lastMode = f.mode
    this.held = f.mode === 'drag' ? this.held + dt : 0
    if (f.mode !== 'idle' && this.gesture) this.gesture = null
    if (this.gesture && (this.gesture.t += dt) >= GESTURES[this.gesture.name].seconds) this.gesture = null
  }

  update(dt: number, f: Frame, viewW: number, viewH: number, pxPerMetre: number) {
    this.time += dt
    this.track(dt, f, pxPerMetre)

    // latakte waqt window ke jhatkon se pendulum
    const ax = dt > 0 ? (f.vx - this.lastVx) / dt : 0
    this.lastVx = f.vx
    if (f.mode === 'drag' || f.mode === 'fall') this.pendulum = swing(this.pendulum, f.mode === 'drag' ? ax : 0, dt)
    else this.pendulum = { angle: this.pendulum.angle * Math.exp(-dt * 12), speed: 0 }
    
    const g = this.gesture
    const pose: Pose | null = g ? GESTURES[g.name].pose(g.t) : null
    const w = g ? weight(g.t, GESTURES[g.name].seconds) : 0
    const base = this.base(f)
    const ease = 1 - Math.exp(-dt * 14) // har bone narmi se target tak

    for (const name of Object.keys(base) as Bone[]) {
      const from = base[name]
      const to = pose?.bones[name] ?? from
      let now = this.current.get(name)
      if (!now) this.current.set(name, (now = new THREE.Euler(...from)))
      now.set(
        now.x + (from[0] + (to[0] - from[0]) * w - now.x) * ease,
        now.y + (from[1] + (to[1] - from[1]) * w - now.y) * ease,
        now.z + (from[2] + (to[2] - from[2]) * w - now.z) * ease
      )
      this.vrm.humanoid.getNormalizedBoneNode(name)?.rotation.set(now.x * this.sign, now.y, now.z * this.sign)
    }

    this.fingers('left', pose?.left, ease)
    this.fingers('right', pose?.right, ease)

    // chalte waqt us taraf mudo
    const targetYaw = f.facing * Math.PI * 0.44
    this.yaw += (targetYaw - this.yaw) * Math.min(1, dt * 8)
    this.root.rotation.y = this.yaw + (pose?.turn ?? 0)
    // chalte waqt har kadam par halka upar-neeche
    const bounce = f.mode === 'walk' ? 0.024 * Math.sin(this.step) ** 2 - 0.012 : 0
    const sit = (pose?.drop ?? 0) * -(this.hipHeight - 0.13)
    this.lift += ((pose?.lift ?? 0) * w + sit * w + bounce - this.lift) * ease
    this.root.position.y = this.lift
    this.roll += ((pose?.roll ?? 0) * w - this.roll) * (1 - Math.exp(-dt * 6))
    this.pivot.rotation.z = this.pendulum.angle + this.roll
    this.fx = pose?.fx && w > 0.5 ? pose.fx : null
    this.blush += ((pose?.blush ?? 0) * w - this.blush) * ease

    // aankhein aur sir cursor ko follow karte hain
    const nx = THREE.MathUtils.clamp((f.cursorX - viewW / 2) / viewW, -1.5, 1.5)
    const ny = THREE.MathUtils.clamp((viewH * 0.25 - f.cursorY) / viewH, -1, 1)
    this.look.position.set(nx, this.height * 0.85 + ny, 1.5)
    this.look.updateMatrixWorld()
    if (f.mode === 'idle' && !g && this.roll < 0.1) {
      const head = this.vrm.humanoid.getNormalizedBoneNode('neck')
      head?.rotation.set(-ny * 0.12, nx * 0.22, 0)
    }

    this.blinkIn -= dt
    if (this.blinkIn < -0.15) this.blinkIn = 2 + Math.random() * 4
    const face: Record<Face, number> = { happy: 0, relaxed: 0, sad: 0, surprised: 0, angry: 0, blinkLeft: 0, blink: this.blinkIn < 0 ? 1 : 0 }
    for (const [k, v] of Object.entries(pose?.face ?? {}) as [Face, number][]) face[k] = Math.max(face[k], v * w)
    if (f.mode === 'drag') {
      // pehle chaunkti hai, phir pyaara sa gussa
      if (this.held < 0.5) face.surprised = 1
      else face.angry = 1
    } else if (f.mode === 'fall') face.surprised = 1
    if (face.happy > 0.5 || face.blinkLeft > 0.5) face.blink = 0 // happy expression aankhein khud band karta hai
    const manager = this.vrm.expressionManager
    for (const [k, v] of Object.entries(face)) manager?.setValue(k, v)
    manager?.setValue('aa', this.mouth ?? 0)

    this.vrm.update(dt)
  }
}
