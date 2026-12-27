import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { VRM, VRMHumanBoneName } from '@pixiv/three-vrm'
import { createVRMAnimationClip, VRMAnimationLoaderPlugin, type VRMAnimation } from '@pixiv/three-vrm-animation'

interface Track { node: THREE.Object3D; position: boolean; at: THREE.Interpolant }

/**
 * Bani-banayi VRMA animations. Mixer ki jagah khud evaluate karte hain,
 * taaki code wale pose ke upar kisi bhi wazan se narmi se mila sakein.
 */
export class Clips {
  private clips = new Map<string, { seconds: number; tracks: Track[] }>()
  private rest = new Map<THREE.Object3D, THREE.Vector3>()
  private nodes = new Set<THREE.Object3D>()
  private rotation = new THREE.Quaternion()
  private position = new THREE.Vector3()

  async load(vrm: VRM, files: Record<string, Uint8Array>) {
    const loader = new GLTFLoader()
    loader.register((p) => new VRMAnimationLoaderPlugin(p))
    for (const [file, bytes] of Object.entries(files)) {
      const name = file.replace(/\.json$/, '')
      try {
        if (name !== file) {
          this.loadJson(vrm, name, JSON.parse(new TextDecoder().decode(bytes)))
          continue
        }
        const gltf = await loader.parseAsync(new Uint8Array(bytes).buffer, '')
        const animation = (gltf.userData.vrmAnimations as VRMAnimation[] | undefined)?.[0]
        if (!animation) throw new Error('isme koi VRM animation nahi hai')
        const clip = createVRMAnimationClip(animation, vrm)
        const tracks: Track[] = []
        for (const track of clip.tracks) {
          const dot = track.name.lastIndexOf('.')
          const property = track.name.slice(dot + 1)
          const node = vrm.scene.getObjectByName(track.name.slice(0, dot))
          // sirf haddiyan; chehra hamara apna code chalata hai
          if (!node || (property !== 'quaternion' && property !== 'position')) continue
          const position = property === 'position'
          if (position && !this.rest.has(node)) this.rest.set(node, node.position.clone())
          this.nodes.add(node)
          // createInterpolant three.js ke types mein nahi hai
          const at = (track as unknown as { createInterpolant(): THREE.Interpolant }).createInterpolant()
          tracks.push({ node, position, at })
        }
        this.clips.set(name, { seconds: clip.duration, tracks })
      } catch (err) {
        console.warn(`Animation ${name}.vrma load nahi hui:`, err)
      }
    }
  }

  /** scripts/ ki banayi file: VRM1 normalized haddiyon ke quaternion */
  private loadJson(vrm: VRM, name: string, data: { seconds: number; times: number[]; tracks: Record<string, number[]> }) {
    const flip = vrm.meta.metaVersion === '0' ? -1 : 1
    const tracks: Track[] = []
    for (const [bone, values] of Object.entries(data.tracks)) {
      const node = vrm.humanoid.getNormalizedBoneNode(bone as VRMHumanBoneName)
      if (!node) continue
      const turned = values.map((v, i) => (i % 4 === 0 || i % 4 === 2 ? v * flip : v))
      const track = new THREE.QuaternionKeyframeTrack(`${node.name}.quaternion`, data.times, turned)
      this.nodes.add(node)
      tracks.push({ node, position: false, at: (track as unknown as { createInterpolant(): THREE.Interpolant }).createInterpolant() })
    }
    this.clips.set(name, { seconds: data.seconds, tracks })
  }

  seconds(): Record<string, number> {
    return Object.fromEntries([...this.clips].map(([name, clip]) => [name, clip.seconds]))
  }

  has(name: string) { return this.clips.has(name) }

  /** har frame ke shuru mein: pichhle frame ki animation hata do */
  reset() {
    for (const node of this.nodes) node.quaternion.identity()
    for (const [node, p] of this.rest) node.position.copy(p)
  }

  apply(name: string, time: number, weight: number) {
    const clip = this.clips.get(name)
    if (!clip || weight <= 0) return
    for (const { node, position, at } of clip.tracks) {
      const value = at.evaluate(time % clip.seconds) as unknown as number[]
      if (position) node.position.lerp(this.position.fromArray(value), weight)
      else node.quaternion.slerp(this.rotation.fromArray(value), weight)
    }
  }
}
