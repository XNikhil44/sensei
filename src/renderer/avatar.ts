import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { VRM, VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm'
import type { Frame } from '../shared/ipc'
import { GESTURES, IDLE_GESTURES, weight, type Bone, type Face, type GestureName, type Pose, type V3 } from '../shared/gestures'

const SLEEP_AFTER = 180 // itne second cursor na hile to so jaati hai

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
  private idleIn = 10
  private still = 0
  private cursor = ''
  private lastMode: Frame['mode'] = 'idle'
  private current = new Map<Bone, THREE.Euler>()
  private lift = 0
  private look = new THREE.Object3D()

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
    this.root.add(this.vrm.scene)
    this.height = new THREE.Box3().setFromObject(this.vrm.scene).max.y
    if (this.vrm.lookAt) this.vrm.lookAt.target = this.look
  }

  play(name: GestureName) {
    this.gesture = { name, t: 0 }
    this.still = 0
  }

  /** Base pose: saans, chalna, latakna */
  private base(f: Frame): Record<Bone, V3> {
    const t = this.time
    const walking = f.mode === 'walk'
    const hanging = f.mode === 'drag' || f.mode === 'fall'
    const gait = Math.sin(t * 6)
    const breath = Math.sin(t * 1.8)
    const sway = Math.sin(t * 0.7)
    const talk = this.mouth === null ? 0 : Math.sin(t * 3.1)

    const armDown = hanging ? 0.35 : 1.25
    const swing = walking ? gait * 0.4 : 0
    const kick = hanging ? Math.sin(t * 7) * 0.35 : 0
    const legs = walking ? gait * 0.45 : kick
    const calm = f.mode === 'idle'

    return {
      spine: [breath * 0.015 + (walking ? 0.05 : 0), walking ? gait * 0.06 : 0, calm ? sway * 0.02 : 0],
      chest: [breath * 0.025, 0, 0],
      neck: [0, 0, 0],
      head: [talk * 0.04, 0, calm ? Math.sin(t * 0.5) * 0.05 : 0],
      // bolte waqt haath halke se hilte hain
      leftUpperArm: [swing, 0, -armDown - breath * 0.02],
      rightUpperArm: [-swing - Math.abs(talk) * 0.18, 0, armDown + breath * 0.02],
      leftLowerArm: [0, walking ? -0.3 : -0.08, -0.08],
      rightLowerArm: [0, walking ? 0.3 : 0.08 + Math.abs(talk) * 0.9, 0.08],
      leftHand: [0, 0, 0],
      rightHand: [0, 0, talk * 0.2],
      leftUpperLeg: [-legs, 0, calm ? -sway * 0.015 : 0],
      rightUpperLeg: [legs, 0, calm ? -sway * 0.015 : 0],
      leftLowerLeg: [walking ? Math.max(0, Math.cos(t * 6)) * 0.8 : hanging ? 0.3 + Math.max(0, kick) : 0, 0, 0],
      rightLowerLeg: [walking ? Math.max(0, -Math.cos(t * 6)) * 0.8 : hanging ? 0.3 + Math.max(0, -kick) : 0, 0, 0]
    }
  }

  private schedule(dt: number, f: Frame) {
    const cursor = `${Math.round(f.cursorX + f.x)},${Math.round(f.cursorY + f.y)}`
    this.still = cursor === this.cursor && f.mode !== 'drag' && this.mouth === null ? this.still + dt : 0
    this.cursor = cursor

    if (this.lastMode === 'fall' && f.mode === 'idle') this.play('land')
    this.lastMode = f.mode
    if (f.mode !== 'idle' && this.gesture) this.gesture = null

    if (this.gesture) {
      this.gesture.t += dt
      const over = this.gesture.t >= GESTURES[this.gesture.name].seconds
      // cursor hilte hi jaag jao
      if (over || (this.gesture.name === 'sleep' && this.gesture.t > 1 && this.still === 0)) this.gesture = null
    } else if (f.mode === 'idle' && this.mouth === null) {
      if (this.still > SLEEP_AFTER) this.gesture = { name: 'sleep', t: 0 }
      else if ((this.idleIn -= dt) < 0) {
        this.idleIn = 12 + Math.random() * 15
        this.play(IDLE_GESTURES[Math.floor(Math.random() * IDLE_GESTURES.length)])
      }
    }
  }

  update(dt: number, f: Frame, viewW: number, viewH: number) {
    this.time += dt
    this.schedule(dt, f)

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

    // chalte waqt us taraf mudo
    const targetYaw = f.facing * Math.PI * 0.42
    this.yaw += (targetYaw - this.yaw) * Math.min(1, dt * 8)
    this.root.rotation.y = this.yaw + (pose?.turn ?? 0)
    const bounce = f.mode === 'walk' ? Math.abs(Math.cos(this.time * 6)) * 0.025 : 0
    this.lift += ((pose?.lift ?? 0) * w + bounce - this.lift) * ease
    this.root.position.y = this.lift

    // aankhein aur sir cursor ko follow karte hain
    const nx = THREE.MathUtils.clamp((f.cursorX - viewW / 2) / viewW, -1.5, 1.5)
    const ny = THREE.MathUtils.clamp((viewH * 0.25 - f.cursorY) / viewH, -1, 1)
    this.look.position.set(nx, this.height * 0.85 + ny, 1.5)
    this.look.updateMatrixWorld()
    if (f.mode === 'idle' && !g) {
      const head = this.vrm.humanoid.getNormalizedBoneNode('neck')
      head?.rotation.set(-ny * 0.12, nx * 0.22, 0)
    }

    this.blinkIn -= dt
    if (this.blinkIn < -0.15) this.blinkIn = 2 + Math.random() * 4
    const face: Record<Face, number> = { happy: 0, relaxed: 0, sad: 0, surprised: 0, blink: this.blinkIn < 0 ? 1 : 0 }
    for (const [k, v] of Object.entries(pose?.face ?? {}) as [Face, number][]) face[k] = Math.max(face[k], v * w)
    if (f.mode === 'drag' || f.mode === 'fall') face.surprised = 0.8
    if (face.happy > 0.5) face.blink = 0 // happy expression aankhein khud band karta hai
    const manager = this.vrm.expressionManager
    for (const [k, v] of Object.entries(face)) manager?.setValue(k, v)
    manager?.setValue('aa', this.mouth ?? 0)

    this.vrm.update(dt)
  }
}
