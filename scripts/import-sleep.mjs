// Mate-Engine (https://github.com/shinyflvre/Mate-Engine, © Shiny) ki sleep animation ko
// apne VRM ke liye badalta hai. Animation uski hai: sirf non-commercial use, naam ke saath,
// aur isse alag se baantna mana hai. Isliye banayi hui file GitHub par nahi jaati.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import * as THREE from 'three'

const SOURCE = 'https://raw.githubusercontent.com/shinyflvre/Mate-Engine/25caed4d5f275b5d6f859ebb885927424c793c51/' +
  'Assets/MATE%20ENGINE%20-%20Animations/PET_SLEEPING/PET_SLEEPING.anim'
const FPS = 20

let text
if (process.argv[2]) text = readFileSync(process.argv[2], 'utf8')
else {
  const response = await fetch(SOURCE)
  if (!response.ok) throw new Error(`Download nahi hui: ${response.status}`)
  text = await response.text()
}

// --- Unity .anim padhna ---
const curves = {}
for (const block of text.split('m_FloatCurves:')[1].split('m_PPtrCurves:')[0].split(/\r?\n {2}- serializedVersion: 2\r?\n/)) {
  const name = block.match(/attribute: (.+)/)?.[1].trim()
  if (!name) continue
  curves[name] = [...block.matchAll(/time: (\S+)\r?\n\s+value: (\S+)/g)].map((m) => [Number(m[1]), Number(m[2])])
}
const seconds = Number(text.match(/m_StopTime: (\S+)/)[1])

function at(name, t) {
  const keys = curves[name]
  if (!keys?.length) return 0
  let hi = keys.findIndex((k) => k[0] >= t)
  if (hi < 0) return keys.at(-1)[1]
  if (hi === 0) return keys[0][1]
  const [t0, v0] = keys[hi - 1], [t1, v1] = keys[hi]
  return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0 || 1)
}

// --- Unity muscle (-1..1) se haddi ka ghumav (T-pose se) ---
const DEG = Math.PI / 180
/** Unity ki default muscle range mein angle */
const muscle = (v, min, max) => v * (v >= 0 ? max : -min) * DEG
const euler = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'ZYX'))
const axis = (x, y, z, angle) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(x, y, z), angle)
/** swing (ek saath do disha) phir haddi ki lambai par twist */
function swingTwist(y, z, twistAxis, twist) {
  const swing = new THREE.Vector3(0, y, z)
  const angle = swing.length()
  const q = angle > 1e-6 ? new THREE.Quaternion().setFromAxisAngle(swing.divideScalar(angle), angle) : new THREE.Quaternion()
  return q.multiply(axis(...twistAxis, twist))
}
const torso = (t, part, front, side, turn) => euler(
  -muscle(at(`${part} ${front}`, t), -40, 40), -muscle(at(`${part} ${turn}`, t), -40, 40), muscle(at(`${part} ${side}`, t), -40, 40))

function pose(t) {
  const bones = {}
  for (const [bone, part] of [['spine', 'Spine'], ['chest', 'Chest'], ['upperChest', 'UpperChest']]) {
    bones[bone] = torso(t, part, 'Front-Back', 'Left-Right', 'Twist Left-Right')
  }
  for (const [bone, part] of [['neck', 'Neck'], ['head', 'Head']]) {
    bones[bone] = torso(t, part, 'Nod Down-Up', 'Tilt Left-Right', 'Turn Left-Right')
  }
  // Unity left-handed hai; RootQ dhad ka beech hai, kamar usse aadhi reedh peeche
  const root = new THREE.Quaternion(at('RootQ.x', t), -at('RootQ.y', t), -at('RootQ.z', t), at('RootQ.w', t)).normalize()
  const spine = bones.spine.clone().multiply(bones.chest).multiply(bones.upperChest)
  bones.hips = root.multiply(new THREE.Quaternion().slerp(spine, 0.5).invert())

  for (const [side, Side, s] of [['left', 'Left', 1], ['right', 'Right', -1]]) {
    const m = (part, min, max) => muscle(at(`${Side} ${part}`, t), min, max)
    // pair: T-pose mein Front-Back = 0.6, Stretch = 1
    bones[`${side}UpperLeg`] = euler(
      m('Upper Leg Front-Back', -90, 50) - 30 * DEG,
      s * m('Upper Leg Twist In-Out', -60, 60),
      s * m('Upper Leg In-Out', -60, 60))
    bones[`${side}LowerLeg`] = euler(80 * DEG - m('Lower Leg Stretch', -80, 80), s * m('Lower Leg Twist In-Out', -90, 90), 0)
    bones[`${side}Foot`] = euler(m('Foot Up-Down', -50, 50), 0, s * m('Foot Twist In-Out', -30, 30))
    bones[`${side}Shoulder`] = euler(0, s * m('Shoulder Front-Back', -15, 15), s * m('Shoulder Down-Up', -15, 30))
    // baahein: T-pose mein Down-Up = 0.4, Front-Back = 0.3, Stretch = 1
    bones[`${side}UpperArm`] = swingTwist(
      s * (m('Arm Front-Back', -100, 100) - 30 * DEG),
      s * (m('Arm Down-Up', -60, 100) - 40 * DEG),
      [s, 0, 0], m('Arm Twist In-Out', -90, 90))
    bones[`${side}LowerArm`] = swingTwist(
      -s * (80 * DEG - m('Forearm Stretch', -80, 80)), 0,
      [s, 0, 0], m('Forearm Twist In-Out', -90, 90))
    bones[`${side}Hand`] = euler(0, s * m('Hand In-Out', -40, 40), s * m('Hand Down-Up', -80, 80))
    for (const [finger, parts] of [['Index', 1], ['Middle', 1], ['Ring', 1], ['Little', 1]].map(([f]) => [f, ['Proximal', 'Intermediate', 'Distal']])) {
      parts.forEach((part, i) => {
        const stretched = at(`${Side}Hand.${finger}.${i + 1} Stretched`, t)
        bones[`${side}${finger}${part}`] = euler(0, 0, -s * Math.max(-0.1, (0.7 - stretched) * 35 * DEG))
      })
    }
  }
  return bones
}

const times = []
const tracks = {}
for (let i = 0; i <= Math.floor(seconds * FPS); i++) {
  const t = i / FPS
  times.push(t)
  for (const [bone, q] of Object.entries(pose(t))) (tracks[bone] ??= []).push(...q.toArray().map((n) => Math.round(n * 1e4) / 1e4))
}
mkdirSync('assets/animations', { recursive: true })
writeFileSync('assets/animations/sleep.json', JSON.stringify({ seconds: times.at(-1), times, tracks }))
console.log(`assets/animations/sleep.json ban gayi (${times.at(-1).toFixed(1)} s). App dobara chalao aur chat mein "so jao" likho.`)
