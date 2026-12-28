import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { VRM, VRMLoaderPlugin, VRMUtils, type VRMHumanBoneName } from '@pixiv/three-vrm'
import type { Frame } from '../shared/ipc'
import { GESTURES, gestureSeconds, weight, type Bone, type Effect, type Face, type GestureName, type Hand, type Pose, type V3 } from '../shared/gestures'
import { swing, type Swing } from '../shared/physics'
import { stride, VIEW_SCALE, WALK_YAW, type Leg } from '../shared/stride'
import { styleShushi } from './shushi'
import { Clips } from './clips'
import { armPose, palmTwist, type Curl, type MirrorFrame } from '../shared/mirror'

const IDENTITY = new THREE.Quaternion()
const X_AXIS = new THREE.Vector3(1, 0, 0)
const FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Little'] as const

/** alag-alag raftaar ki chhoti lehrein, taaki harkat machine jaisi na lage */
function alive(bone: Bone, t: number): V3 {
  const breath = Math.sin(t * 1.7)
  const slow = Math.sin(t * 0.43) + 0.5 * Math.sin(t * 0.97 + 1.3)
  switch (bone) {
    case 'chest': return [breath * 0.018, slow * 0.012, 0]
    case 'neck': return [-breath * 0.006, slow * 0.022, 0]
    case 'head': return [Math.sin(t * 0.61 + 2) * 0.018, slow * 0.028, Math.sin(t * 0.37) * 0.022]
    case 'leftUpperArm': return [0, 0, -breath * 0.014]
    case 'rightUpperArm': return [0, 0, breath * 0.014]
    case 'leftHand': return [0, Math.sin(t * 0.83) * 0.05, 0]
    case 'rightHand': return [0, Math.sin(t * 0.71 + 1) * 0.05, 0]
    default: return [0, 0, 0]
  }
}

/** VRM model + saari procedural animation. */
export class Avatar {
  readonly root = new THREE.Group()
  height = 1.6
  /** 0..1, awaaz ki loudness; null = chup */
  mouth: number | null = null
  /** camera se copy ki ja rahi pose */
  mirror: MirrorFrame | null = null
  private vrm!: VRM
  private outfit: ReturnType<typeof styleShushi>
  /** sample outfit gaalon ko khud rangta hai */
  get paintsBlush() { return !!this.outfit }
  /** VRM 0.x aur 1.0 mein bone axes ulte hote hain */
  private sign = 1
  private time = 0
  private blinkIn = 2
  private yaw = 0
  private turnTarget = 0
  private shy = 0
  private shyFacing = 0
  private leg!: Leg
  private gaze = new THREE.Vector2()
  private attention = 0
  private hipInverse = new THREE.Quaternion()
  private legRotation = new THREE.Euler()
  private toeRotation = new THREE.Quaternion()
  private lateral = 0
  private gesture: { name: GestureName; t: number } | null = null
  private lastMode: Frame['mode'] = 'idle'
  private roll = 0
  /** sar ke upar effect aur gaalon ki laali, main.ts padhta hai */
  fx: Effect | null = null
  blush = 0
  private current = new Map<Bone, THREE.Euler>()
  private lift = 0
  private lieTurn = 0
  readonly clips = new Clips()
  private idleBlend = 0
  private clipSeconds: Record<string, number> = {}
  /** lete hue itna aur jhukna ki sir bhi taskbar ko chhuye */
  private tip = 0
  private neckPoint = new THREE.Vector3()
  private point = new THREE.Vector3()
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

  /** khadi, baithi ya soti hui: dheemi saans ke liye 30 fps kaafi hai */
  get calm() {
    const g = this.gesture
    if (this.mirror) return false
    return !g || ((g.name === 'sleep' || g.name === 'airSit') && g.t > 2)
  }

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
    // Measure the actual rig before posing it, including its neutral knee bend.
    const joint = (name: VRMHumanBoneName) => this.vrm.humanoid.getRawBoneNode(name)!.getWorldPosition(new THREE.Vector3())
    const knee = joint('leftLowerLeg')
    const ankle = joint('leftFoot')
    const thigh = joint('leftUpperLeg').sub(knee)
    const shin = knee.clone().sub(ankle)
    this.leg = {
      thigh: Math.hypot(thigh.y, thigh.z), shin: Math.hypot(shin.y, shin.z),
      thighRest: Math.atan2(thigh.z, thigh.y), shinRest: Math.atan2(shin.z, shin.y),
      ankleHeight: Math.max(0, ankle.y),
      socket: joint('leftUpperLeg').sub(joint('hips'))
    }
    this.pivot.position.y = this.hipHeight
    this.inner.position.y = -this.hipHeight
    this.inner.add(this.vrm.scene)
    this.pivot.add(this.inner)
    this.root.add(this.pivot)
    this.outfit = styleShushi(this.vrm)
    if (this.vrm.lookAt) this.vrm.lookAt.target = this.look
  }

  async loadClips(files: Record<string, Uint8Array>) {
    await this.clips.load(this.vrm, files)
    return (this.clipSeconds = this.clips.seconds())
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
  private base(f: Frame, walk: ReturnType<typeof stride> | null): Record<Bone, V3> {
    const t = this.time
    const gait = walk?.arms ?? 0
    const shift = walk?.shift ?? 0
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
        leftLowerLeg: [0.6 + Math.max(0, -kick), 0, 0], rightLowerLeg: [0.6 + Math.max(0, kick), 0, 0],
      hips: [0, 0, 0], leftFoot: [0.4, 0, 0], rightFoot: [0.4, 0, 0]
      }
    }

    const idle = f.mode === 'idle' && !this.gesture
    const glance = idle ? this.gaze.x : 0
    const elevation = idle ? this.gaze.y : 0
    const tilt = idle ? this.attention : 0
    // Fold the forearms in front of the bow. Offset the two wrists so the
    // fingers nest together, then lift them a little after she looks away.
    const s = this.shy
    const beat = walk?.beat ?? 0
    const wrist = walk?.wrist ?? 0
    const peek = walk?.glance ?? 0
    const fluster = walk?.bashful ?? 0
    const facing = this.shyFacing
    const turn = facing * (.35 * s + .43 * peek - .12 * fluster)
    const lift = s * (.038 * breath + .046 * wrist) + .24 * fluster + .08 * peek
    const tuck = s * .18 + .105 * fluster - .19 * peek
    const fidget = .04 * wrist + .04 * s * Math.sin(t * 3.3)
    return {
      spine: [breath * .015 + s * .043, gait * .092 + glance * .04, -shift * .074 + (idle ? sway * .018 : 0)],
      chest: [breath * .015 + tilt * .035 + s * .047, gait * .045 - turn * .25 + glance * .034, shift * .02],
      neck: [-elevation * .13 + tuck * .36, glance * .19 - gait * .048 - turn * .39, shift * .024],
      head: [talk * .04 - elevation * .06 + tuck * .64 + beat * .017, glance * .085 - gait * .015 - turn * .36,
        (idle ? Math.sin(t * .5) * .035 - tilt * .108 : shift * .027) - facing * (.08 * s + .13 * peek - .055 * fluster)],
      leftUpperArm: [-.17 * s - .025 * lift, -.08 * s, -1.25 - breath * .02 * (1 - s) - .135 * s],
      rightUpperArm: [-.2 * s - Math.abs(talk) * .18, .08 * s, 1.25 + breath * .02 * (1 - s) + .135 * s],
      leftLowerArm: [0, -.08 - 1.72 * s - lift, -.08 - .28 * s + .015 * wrist],
      rightLowerArm: [0, .08 + 1.64 * s + lift + Math.abs(talk) * .9, .08 + .285 * s + .015 * wrist],
      leftHand: [.12 * s, -.59 * s + fidget, .26 * s + fidget],
      rightHand: [.15 * s, .55 * s + fidget, talk * .2 - .23 * s + fidget],
      leftUpperLeg: [walk?.left.upper ?? 0, 0, idle ? -sway * .015 : 0],
      rightUpperLeg: [walk?.right.upper ?? 0, 0, idle ? -sway * .015 : 0],
      leftLowerLeg: [walk?.left.lower ?? 0, 0, 0],
      rightLowerLeg: [walk?.right.lower ?? 0, 0, 0],
      hips: [0, 0, idle ? sway * .025 : 0], // ek pair par wazan
      leftFoot: [0, 0, 0], rightFoot: [0, 0, 0]
    }
  }

  /** ungliyan: mutthi, V sign ya dheeli */
  private fingers(side: 'left' | 'right', shape: Hand | undefined, ease: number, walking: number, copy?: Curl) {
    const dir = (side === 'left' ? -1 : 1) * this.sign
    FINGERS.forEach((finger, i) => {
      const open = shape === 'peace' && (finger === 'Index' || finger === 'Middle')
      // camera wali ungli ho to wahi, warna gesture ki
      const target = copy ? copy[i] * (finger === 'Thumb' ? 0.8 : 1.45) : !shape ? .18 + walking * (.32 + i * .066) : open ? 0 : finger === 'Thumb' ? 0.6 : 1.45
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

  /** chaal ke baad isi pose se narmi se aage blend karo */
  private remember(name: Bone, node: THREE.Object3D) {
    const { x, y, z } = node.rotation
    this.current.get(name)?.set(x * this.sign, y, z * this.sign)
  }

  private track(dt: number, f: Frame) {
    if (this.lastMode === 'fall' && f.mode === 'idle') this.play('land')
    this.lastMode = f.mode
    this.held = f.mode === 'drag' ? this.held + dt : 0
    if (f.mode !== 'idle' && this.gesture) this.gesture = null
    if (this.gesture && (this.gesture.t += dt) >= gestureSeconds(this.gesture.name, this.clipSeconds)) this.gesture = null
  }

  update(dt: number, f: Frame, viewW: number, viewH: number) {
    this.time += dt
    this.track(dt, f)

    // latakte waqt window ke jhatkon se pendulum
    const ax = dt > 0 ? (f.vx - this.lastVx) / dt : 0
    this.lastVx = f.vx
    if (f.mode === 'drag' || f.mode === 'fall') this.pendulum = swing(this.pendulum, f.mode === 'drag' ? ax : 0, dt)
    else this.pendulum = { angle: this.pendulum.angle * Math.exp(-dt * 12), speed: 0 }
    
    const g = this.gesture
    const own: Pose | null = g ? GESTURES[g.name].pose(g.t) : null
    // VRMA ho to haddiyan wahi chalati hai; chehra, effects aur taskbar par tikna hamara
    const pose: Pose | null = own && g && this.clips.has(g.name)
      ? { bones: {}, face: own.face, fx: own.fx, blush: own.blush, drop: own.drop, sink: own.sink }
      : own
    const w = g ? weight(g.t, gestureSeconds(g.name, this.clipSeconds), pose?.drop ? 1.3 : 0.45) : 0
    this.clips.reset()
    const walk = f.mode === 'walk' && f.travel ? stride(f.travel, this.leg, viewH / (this.height * VIEW_SCALE)) : null
    if (walk) this.shyFacing = f.facing
    // Gather the hands during the initial turn and let them linger briefly
    // after arrival. A tap or pickup can still interrupt the pose immediately.
    const shyRate = walk ? 9 : g || f.mode !== 'idle' ? 20 : 5
    this.shy += ((walk ? 1 : 0) - this.shy) * (1 - Math.exp(-dt * shyRate))
    const nx = (f.cursorX - viewW / 2) / viewW
    const ny = .25 - f.cursorY / viewH
    const near = Math.hypot(nx * viewW, ny * viewH) < viewW * .4
    this.attention += ((near ? 1 : 0) - this.attention) * (1 - Math.exp(-dt * 6))
    const follow = 1 - Math.exp(-dt * 23)
    const eyes = walk ? -f.facing * (.42 * this.shy + .92 * walk.eyes - .42 * walk.bashful) : 1.35 * Math.tanh(nx)
    this.gaze.x += (eyes - this.gaze.x) * follow
    const gazeHeight = walk ? -.52 * this.shy + .65 * walk.eyes - .27 * walk.bashful : Math.tanh(ny * 1.6)
    this.gaze.y += (gazeHeight - this.gaze.y) * follow
    const base = this.base(f, walk)
    // khadi ya baithi ho tabhi copy karti hai; chalte, latakte ya apne gesture mein nahi
    const copy = f.mode === 'idle' && (!g || g.name === 'airSit') ? this.mirror : null
    if (copy) {
      for (const side of ['left', 'right'] as const) {
        const arm = copy[side]
        if (!arm) continue
        const [upper, lower] = armPose(arm, side)
        base[`${side}UpperArm`] = upper
        base[`${side}LowerArm`] = lower
        base[`${side}Hand`] = [palmTwist(arm), 0, 0]
      }
      base.head = [base.head[0], base.head[1], base.head[2] + copy.tilt]
      base.spine = [base.spine[0], base.spine[1], base.spine[2] + copy.lean]
    }
    // airSit ki apni baahein copy ko na dabaayein
    const posed = (name: Bone) => (copy && /Arm|Hand|head|spine/.test(name) ? undefined : pose?.bones[name])
    const kneel = pose?.roll ? Math.sin(Math.PI * w) : 0
    const tipping = pose?.roll ? THREE.MathUtils.smoothstep(w, 0.35, 1) : 0
    const ease = 1 - Math.exp(-dt * 10) // har bone narmi se target tak

    for (const name of Object.keys(base) as Bone[]) {
      const from = base[name]
      const to = posed(name) ?? from
      let goal = from[0] + (to[0] - from[0]) * w
      if (kneel && name.endsWith('UpperLeg')) goal += (-1.1 - goal) * kneel
      if (kneel && name.endsWith('LowerLeg')) goal += (2.1 - goal) * kneel
      let now = this.current.get(name)
      if (!now) this.current.set(name, (now = new THREE.Euler(...from)))
      // Filtering the support leg would make a planted foot slide.
      const blend = walk && name.endsWith('Leg') ? 1 : ease
      now.set(
        now.x + (goal - now.x) * blend,
        now.y + (from[1] + (to[1] - from[1]) * w - now.y) * blend,
        now.z + (from[2] + (to[2] - from[2]) * w - now.z) * blend
      )
      const [ax, ay, az] = walk ? [0, 0, 0] : alive(name, this.time)
      this.vrm.humanoid.getNormalizedBoneNode(name)?.rotation.set((now.x + ax) * this.sign, now.y + ay, (now.z + az) * this.sign)
    }

    // Cancel pelvic rotation at the thighs so the planted shoe stays flat.
    const hips = this.vrm.humanoid.getNormalizedBoneNode('hips')!
    if (walk) {
      hips.rotation.set(0, walk.yaw, walk.roll * this.sign, 'YXZ')
      this.hipInverse.copy(hips.quaternion).invert()
      this.remember('hips', hips)
    }
    for (const side of ['left', 'right'] as const) {
      const foot = this.vrm.humanoid.getNormalizedBoneNode(`${side}Foot`)!
      if (walk) {
        const { upper, lower, lean, pitch } = walk[side]
        const thigh = this.vrm.humanoid.getNormalizedBoneNode(`${side}UpperLeg`)!
        thigh.quaternion.setFromEuler(this.legRotation.set(upper * this.sign, 0, lean * this.sign, 'ZXY'))
          .premultiply(this.hipInverse)
        this.toeRotation.setFromAxisAngle(X_AXIS, pitch * this.sign)
        foot.quaternion.setFromEuler(this.legRotation.set((upper + lower) * this.sign, 0, lean * this.sign, 'ZXY'))
          .invert().multiply(this.toeRotation)
        this.remember(`${side}Foot`, foot)
      }
      this.fingers(side, pose?.[side], ease, this.shy, copy?.[side]?.curl)
    }

    this.idleBlend += ((f.mode === 'idle' && !g ? 1 : 0) - this.idleBlend) * (1 - Math.exp(-dt * 5))
    if (!walk && !copy) this.clips.apply('idle', this.time, this.idleBlend)
    if (g) this.clips.apply(g.name, g.t, w)

    // chalte waqt us taraf mudo
    const turn = 1 - Math.exp(-dt * (walk ? 14 : 10))
    this.turnTarget += (f.facing * WALK_YAW - this.turnTarget) * turn
    this.yaw += (this.turnTarget - this.yaw) * turn
    // lete hue ghumav pivot ke andar lagta hai, taaki body screen ke samaantar hi jhuke
    const lying = !!pose?.roll || Math.abs(this.roll) > 0.05
    this.root.rotation.y = this.yaw + (lying ? 0 : (pose?.turn ?? 0) * (pose?.drop ? w : 1))
    this.lieTurn += ((pose?.roll ? (pose.turn ?? 0) : 0) * w - this.lieTurn) * (1 - Math.exp(-dt * 6))
    // baithte/lette waqt lift neeche ground() tay karta hai
    if (walk) this.lift = -walk.drop
    else if (!pose?.drop) this.lift += ((pose?.lift ?? 0) * w - this.lift) * ease
    this.root.position.y = this.lift
    this.lateral = walk ? walk.sway : this.lateral * (1 - ease)
    this.inner.position.x = this.lateral
    this.roll += ((pose?.roll ?? 0) * tipping - this.roll) * (1 - Math.exp(-dt * 6))
    this.pivot.rotation.set(0, this.lieTurn, this.pendulum.angle + this.roll + this.tip, 'ZYX')
    this.fx = copy?.love ? 'hearts' : pose?.fx && w > 0.5 ? pose.fx : null
    this.blush += (Math.max((pose?.blush ?? 0) * w, copy?.love ? 0.8 : 0) - this.blush) * ease

    // During a walk look along the route, not at the camera over one shoulder.
    this.look.position.set(1.5 * Math.sin(this.yaw) + this.gaze.x * Math.cos(this.yaw),
      this.height * .89 + this.gaze.y, 1.5 * Math.cos(this.yaw) - this.gaze.x * Math.sin(this.yaw))
    if (pose?.roll) this.look.position.set(this.vrm.humanoid.getRawBoneNode('head')!.getWorldPosition(this.point).x, this.point.y + 0.05, 2)
    this.look.updateMatrixWorld()

    this.blinkIn -= dt
    if (this.blinkIn < -0.15) this.blinkIn = 2 + Math.random() * 4
    const blink = this.blinkIn < 0 ? Math.sin(-this.blinkIn * Math.PI / .15) : 0
    const smile = walk ? this.shy * .08 + walk.glance * .08 + walk.bashful * .24 : !g && f.mode === 'idle' && this.mouth === null ? this.attention * .16 : 0
    const face: Record<Face, number> = { happy: smile, relaxed: 0, sad: 0, surprised: 0, angry: 0, blinkLeft: 0, blink }
    for (const [k, v] of Object.entries(pose?.face ?? {}) as [Face, number][]) face[k] = Math.max(face[k], v * w)
    if (copy?.face) face[copy.face] = 1
    if (f.mode === 'drag') {
      // pehle chaunkti hai, phir pyaara sa gussa
      if (this.held < 0.5) face.surprised = 1
      else face.angry = 1
    } else if (f.mode === 'fall') face.surprised = 1
    if (face.happy > 0.5 || face.blinkLeft > 0.5) face.blink = 0 // happy expression aankhein khud band karta hai
    const manager = this.vrm.expressionManager
    for (const [k, v] of Object.entries(face)) manager?.setValue(k, v)
    manager?.setValue('aa', this.mouth ?? 0)

    this.outfit?.(this.time, dt, this.gesture?.name, f.mode === 'drag', walk?.beat, walk?.wrist, Math.max(this.blush, .32 * this.shy + .58 * (walk?.bashful ?? 0)))
    this.vrm.update(dt)
    if (!pose?.roll && !(g?.name === 'sleep' && this.clips.has('sleep'))) this.tip *= Math.exp(-dt * 8)
    if (pose?.drop || f.sitting) {
      const floor = f.dip * (this.height * VIEW_SCALE) / viewH // taskbar ka upari kinara
      // poore transition mein body taskbar par tiki rahe, hawa mein na tairey
      // hawa mein baithi ho to kamar pehle frame se wahin tiki rahe jahan chhoda tha
      const seat = f.sitting ? 1 : pose?.seat && f.dip > 20 ? w : 0
      // recorded sone wali animation: bistar par dhad tikti hai, haath-pair par nahi
      const bed = g?.name === 'sleep' && this.clips.has('sleep')
      if (bed) this.flatten(w, ease)
      this.ground(1, floor, seat, tipping < 0.5 || pose?.rest === undefined, bed ? w : 0)
      if (pose?.rest !== undefined) this.level(pose.rest, tipping * ease)
    }
  }

  /** kamar taskbar par aur gardan us se `height` oonchi: dhad lagbhag seedha lete */
  private level(height: number, k: number) {
    this.root.updateMatrixWorld(true)
    const at = (name: VRMHumanBoneName, out: THREE.Vector3) => this.vrm.humanoid.getRawBoneNode(name)!.getWorldPosition(out)
    const front = at('neck', this.point)
    const hips = at('hips', this.neckPoint)
    const gap = front.y - hips.y - height
    this.tip = THREE.MathUtils.clamp(this.tip + Math.atan2(gap, Math.abs(front.x - hips.x)) * k, -0.3, 0.45)
  }

  /** dhad ko screen par seedha letao: kamar aur seena ek oonchai par */
  private flatten(weight: number, k: number) {
    this.root.updateMatrixWorld(true)
    const at = (name: VRMHumanBoneName, out: THREE.Vector3) => this.vrm.humanoid.getRawBoneNode(name)!.getWorldPosition(out)
    const chest = at('neck', this.point)
    const hips = at('hips', this.neckPoint)
    const dx = chest.x - hips.x
    // dhad camera ki taraf ho to screen par seedha karne ko kuch nahi
    if (Math.abs(dx) < 0.1) return
    const slope = Math.atan((chest.y - hips.y) / dx)
    this.tip = THREE.MathUtils.clamp(this.tip - slope * weight * k, -0.7, 0.7)
  }

  /** head bone khopdi ke neeche hota hai; ye uska beech deta hai */
  private skull(out: THREE.Vector3) {
    const head = this.vrm.humanoid.getRawBoneNode('head')!.getWorldPosition(out)
    const neck = this.vrm.humanoid.getRawBoneNode('neck')!.getWorldPosition(new THREE.Vector3())
    return head.addScaledVector(neck.sub(head).normalize(), -0.07)
  }

  /**
   * Body ko taskbar ke kinare (floor) par tikao, kisi bhi model mein.
   * seat 0 = sabse neecha hissa tike; 1 = sirf kamar (aur kohni), pair neeche latkein.
   */
  private ground(k: number, floor: number, seat: number, arms: boolean, bed = 0) {
    this.root.updateMatrixWorld(true)
    const radius: [VRMHumanBoneName, number][] = [
      ['head', floor > 0 ? 0.11 : 0.19], ['chest', 0.12], ['hips', 0.11],
      ['leftLowerArm', 0.04], ['rightLowerArm', 0.04],
      ['leftLowerLeg', 0.05], ['rightLowerLeg', 0.05], ['leftHand', 0.02], ['rightHand', 0.02],
      ['leftFoot', this.leg.ankleHeight], ['rightFoot', this.leg.ankleHeight], ['leftToes', 0.015], ['rightToes', 0.015]
    ]
    let low = Infinity
    let seatLow = Infinity
    let torso = Infinity
    for (const [name, r] of radius) {
      const node = this.vrm.humanoid.getRawBoneNode(name)
      // lete hue baahein taskbar ke aage ja sakti hain; dhad neeche tikni chahiye
      if (!node || (!arms && /Arm|Hand/.test(name))) continue
      if (name === 'head') this.skull(this.point)
      else node.getWorldPosition(this.point)
      low = Math.min(low, this.point.y - r)
      if (name === 'hips' || name === 'chest' || name === 'head') torso = Math.min(torso, this.point.y - r)
      if (name === 'hips') seatLow = this.point.y - 0.1
    }
    low = THREE.MathUtils.lerp(THREE.MathUtils.lerp(low, seatLow, seat), torso, bed)
    this.lift -= (low - floor) * k
    this.root.position.y = this.lift
  }
}
