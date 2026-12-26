import * as THREE from 'three'
import type { MToonMaterial, VRM } from '@pixiv/three-vrm'
import { patterns } from './wardrobe'

// Keep the original textures, lighting, expressions, alpha cutouts and outlines.
// Fall back to the original appearance if the MToon shader layout changes.
function dress(vrm: VRM, blush: THREE.Uniform<number>) {
  const entry = 'void main() {'
  const shade = 'material.shadingShift = shadingShiftFactor;'
  for (const material of vrm.materials ?? []) {
    const m = material as MToonMaterial
    const pattern = patterns[m.name]
    if (!pattern || !m.isMToonMaterial || m.isOutline ||
        !m.vertexShader.includes(entry) || !m.fragmentShader.includes(shade)) continue
    Object.assign(m.uniforms, { uBlush: blush })
    m.vertexShader = 'varying vec3 vRest;\n' + m.vertexShader.replace(entry, entry + '\n vRest = position;')
    m.fragmentShader = 'varying vec3 vRest; uniform float uBlush;\n' + m.fragmentShader.replace(shade, `
      {
        vec3 p = vRest;
        vec3 base = material.diffuseColor;
        vec3 fabric = base;
        ${pattern}
        material.diffuseColor = fabric;
        material.shadeColor = fabric * shadeColorFactor;
      }
      ${shade}`)
  }
}

const plum = 0x623c63
const pink = 0xff709b
const gold = 0xffcd69

function ornament(parent: THREE.Object3D, geo: THREE.BufferGeometry, color: number,
  x: number, y: number, z: number) {
  const piece = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: .16 }))
  piece.position.set(x, y, z)
  parent.add(piece)
  return piece
}

function enamel(path: THREE.Shape, depth = .006) {
  return new THREE.ExtrudeGeometry(path, { depth, bevelThickness: .003, bevelSize: .003, bevelSegments: 3, curveSegments: 8 })
}

function heartShape() {
  const s = new THREE.Shape()
  s.moveTo(0, -.019)
  s.bezierCurveTo(.043, .008, .015, .031, 0, .012)
  s.bezierCurveTo(-.015, .031, -.043, .008, 0, -.019)
  return enamel(s)
}

function starShape() {
  const star = new THREE.Shape()
  star.moveTo(0, .025)
  star.quadraticCurveTo(.003, .004, .019, 0)
  star.quadraticCurveTo(.003, -.004, 0, -.025)
  star.quadraticCurveTo(-.003, -.004, -.019, 0)
  star.quadraticCurveTo(-.003, .004, 0, .025)
  return enamel(star, .003)
}

function catEar(head: THREE.Group, side: number) {
  const ear = new THREE.Group()
  ear.position.set(.078 * side, 1.559, -.018)
  head.add(ear)
  const shape = new THREE.Shape()
  shape.moveTo(-.064, 0)
  shape.quadraticCurveTo(-.023, .084, .027, .102)
  shape.quadraticCurveTo(.05, .108, .051, -.02)
  shape.lineTo(-.064, 0)
  const shell = enamel(shape, .023)
  ornament(ear, shell, plum, 0, 0, 0).scale.x = side
  ornament(ear, shell, 0xff9aae, side * .006, .01, .024).scale.set(.65 * side, .72, .35)
  return ear
}

function ribbon(chest: THREE.Group) {
  const bow = new THREE.Group()
  bow.position.set(0, 1.226, .11)
  chest.add(bow)
  const loop = new THREE.Shape()
  loop.moveTo(0, 0)
  loop.quadraticCurveTo(.089, .078, .072, -.025)
  loop.quadraticCurveTo(.066, -.048, 0, 0)
  const tail = new THREE.Shape()
  tail.moveTo(0, 0)
  tail.lineTo(.027, 0)
  tail.lineTo(.06, -.084)
  tail.lineTo(.038, -.078)
  tail.lineTo(.026, -.097)
  tail.lineTo(0, 0)
  const wing = enamel(loop, .014)
  const end = enamel(tail)
  for (const side of [-1, 1]) {
    ornament(bow, wing, pink, 0, 0, .012).scale.x = side
    ornament(bow, end, 0xe3477d, 0, 0, .006).scale.x = side
  }
  ornament(bow, heartShape(), gold, 0, 0, .034)
  return bow
}

/** Accessories follow the raw skeleton, independently of pose scheduling. */
export function styleShushi(vrm: VRM) {
  if (vrm.meta.metaVersion !== '1' || vrm.meta.name !== 'VRM1_Constraint_Twist_Sample' ||
      vrm.meta.authors[0] !== 'pixiv Inc.') return
  const skull = vrm.humanoid.getRawBoneNode('head')
  const torso = vrm.humanoid.getRawBoneNode('upperChest')
  if (!skull || !torso) return

  const blush = new THREE.Uniform(.22)
  dress(vrm, blush)
  // attach() converts the rests above to the sample's local bone axes once.
  const head = new THREE.Group()
  const chest = new THREE.Group()
  skull.attach(head)
  torso.attach(chest)
  skull.scale.multiplyScalar(1.2)
  const left = catEar(head, -1)
  const right = catEar(head, 1)
  // Back the hairpins with clasps so an oblique view cannot see a gap.
  const clasp = new THREE.SphereGeometry(.011, 10, 6)
  for (const side of [-1, 1]) {
    const mount = ornament(head, clasp, plum, side * .076, side > 0 ? 1.523 : 1.516, .057)
    mount.scale.set(1, .75, 1.9)
    mount.rotation.y = side * .65
  }
  const clip = ornament(head, heartShape(), pink, .087, 1.523, .068)
  clip.rotation.set(-.2, .58, -.28)
  const star = starShape()
  const pin = ornament(head, star, gold, -.087, 1.516, .072)
  pin.rotation.set(-.15, -.56, .25)
  pin.scale.setScalar(.8)
  // Small accents sit beside the face, leaving space above for dialogue.
  const accents = [-1, 1].map(side => ({
    side,
    heart: ornament(head, heartShape(), pink, 0, 0, .05),
    sparkle: ornament(head, star, gold, 0, 0, .05)
  }))
  const bow = ribbon(chest)
  let energy = 0
  let hearts = false

  return (t: number, dt: number, gesture: string | undefined, held: boolean, beat = 0, wrist = 0, shy = 0) => {
    const warm = /^(shy|heart|giggle|chu|blush|nyan|wink)$/.test(gesture ?? '')
    const sleepy = /sleep|nap|yawn/i.test(gesture ?? '')
    const excited = /^(nyan|dance|idol|cheer|wave|peace)$/.test(gesture ?? '')
    const ease = 1 - Math.exp(-dt * 10)
    blush.value += ((warm ? .82 : held ? .55 : .22 + shy * .59) - blush.value) * ease
    const annoyed = gesture === 'pout' || gesture === 'stomp'
    const tilt = sleepy ? .88 : held || annoyed ? .56 : warm ? .32 : .04 + .37 * shy
    const twitch = excited ? .19 * Math.sin(10 * t) : .18 * Math.pow(Math.max(0, Math.cos(1.6 * t)), 18)
    left.rotation.z += (tilt + twitch + beat * .09 - left.rotation.z) * ease
    right.rotation.z += (-tilt - twitch * .55 - beat * .078 - right.rotation.z) * ease
    clip.scale.setScalar(1 + (blush.value - .22) * (.45 + .16 * Math.sin(9 * t)))
    energy += ((warm || excited ? 1 : 0) - energy) * ease
    if (warm || excited) hearts = warm
    for (const { side, heart, sparkle } of accents) {
      const phase = (t * 1.15 + side * .18) % 1
      const size = Math.sin(phase * Math.PI) * energy
      const icon = hearts ? heart : sparkle
      heart.visible = hearts && size > .05
      sparkle.visible = !hearts && size > .05
      icon.position.set(side * (.14 + phase * .04), 1.41 + phase * .136, .06)
      icon.rotation.z = side * (.3 - phase * .66)
      icon.scale.setScalar(size)
    }
    bow.rotation.x = .08 * beat
    bow.rotation.z = wrist * .095 + Math.sin(t * (excited ? 10 : 2)) * (excited ? .13 : .035)
  }
}
