import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { VRM, VRMLoaderPlugin, VRMUtils, type VRMHumanBoneName } from '@pixiv/three-vrm'
import type { Frame } from '../shared/ipc'

/** VRM model + saari procedural animation. */
export class Avatar {
  readonly root = new THREE.Group()
  height = 1.6
  private vrm!: VRM
  /** VRM 0.x aur 1.0 mein bone axes ulte hote hain */
  private sign = 1
  private time = 0
  private blinkIn = 2
  private happy = 0
  talking = false
  private yaw = 0
  private look = new THREE.Object3D()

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

  cheer() { this.happy = 2 }

  private bone(name: VRMHumanBoneName, x = 0, y = 0, z = 0) {
    this.vrm.humanoid.getNormalizedBoneNode(name)?.rotation.set(x * this.sign, y, z * this.sign)
  }

  update(dt: number, f: Frame, viewW: number, viewH: number) {
    this.time += dt
    const t = this.time
    const walking = f.mode === 'walk'
    const hanging = f.mode === 'drag' || f.mode === 'fall'
    const gait = Math.sin(t * 6)
    const breath = Math.sin(t * 1.8)

    // chalte waqt us taraf mudo
    const targetYaw = f.facing * Math.PI * 0.42
    this.yaw += (targetYaw - this.yaw) * Math.min(1, dt * 8)
    this.root.rotation.y = this.yaw
    this.root.position.y = walking ? Math.abs(Math.cos(t * 6)) * 0.02 : 0

    this.bone('spine', breath * 0.015)
    this.bone('chest', breath * 0.02)

    const armDown = hanging ? 0.35 : 1.25
    const swing = walking ? gait * 0.35 : 0
    const wave = this.happy > 0 ? 1 : 0
    this.bone('leftUpperArm', swing, 0, -armDown - breath * 0.02)
    this.bone('rightUpperArm', -swing, 0, wave ? -0.35 : armDown + breath * 0.02)
    this.bone('leftLowerArm', 0, 0, -0.1)
    this.bone('rightLowerArm', 0, 0, wave ? -1.6 + Math.sin(t * 12) * 0.35 : 0.1)

    const legs = walking ? gait * 0.45 : hanging ? Math.sin(t * 3) * 0.12 : 0
    this.bone('leftUpperLeg', -legs)
    this.bone('rightUpperLeg', legs)
    this.bone('leftLowerLeg', walking ? Math.max(0, Math.cos(t * 6)) * 0.7 : hanging ? 0.3 : 0)
    this.bone('rightLowerLeg', walking ? Math.max(0, -Math.cos(t * 6)) * 0.7 : hanging ? 0.3 : 0)

    // aankhein cursor ko follow karti hain
    const nx = THREE.MathUtils.clamp((f.cursorX - viewW / 2) / viewW, -1.5, 1.5)
    const ny = THREE.MathUtils.clamp((viewH * 0.25 - f.cursorY) / viewH, -1, 1)
    this.look.position.set(nx, this.height * 0.85 + ny, 1.5)
    this.look.updateMatrixWorld()
    const calm = f.mode === 'idle'
    this.bone('head', calm ? -ny * 0.12 * this.sign : 0, calm ? nx * 0.2 : 0, calm ? Math.sin(t * 0.5) * 0.04 : 0)

    this.blinkIn -= dt
    if (this.blinkIn < -0.15) this.blinkIn = 2 + Math.random() * 4
    this.happy = Math.max(0, this.happy - dt)
    const face = this.vrm.expressionManager
    face?.setValue('blink', this.blinkIn < 0 && this.happy === 0 ? 1 : 0)
    face?.setValue('happy', Math.min(1, this.happy * 2))
    face?.setValue('surprised', hanging ? 0.8 : 0)
    // bolte waqt honth hilao
    face?.setValue('aa', this.talking ? Math.abs(Math.sin(t * 11) * Math.sin(t * 4.3)) * 0.8 : 0)

    this.vrm.update(dt)
  }
}
