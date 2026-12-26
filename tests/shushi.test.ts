import { describe, expect, it } from 'vitest'
import { Group } from 'three'
import { MToonMaterial, type VRM } from '@pixiv/three-vrm'
import { styleShushi } from '../src/renderer/shushi'
import { parseGesture } from '../src/shared/gestures'
import { readFileSync } from 'node:fs'

function fixture(name = 'VRM1_Constraint_Twist_Sample') {
  const head = new Group()
  const chest = new Group()
  const face = new MToonMaterial()
  face.name = 'Face_00_SKIN'
  const vrm = {
    meta: { metaVersion: '1', name, authors: ['pixiv Inc.'] },
    humanoid: { getRawBoneNode: (key: string) => key === 'head' ? head : chest },
    materials: [face]
  } as unknown as VRM
  return { vrm, head, chest, face }
}

describe('Shushi visuals', () => {
  it('leaves a different avatar and its materials alone', () => {
    const { vrm, head, chest, face } = fixture('Custom')
    const shader = face.fragmentShader
    expect(styleShushi(vrm)).toBeUndefined()
    expect(head.scale.x).toBe(1)
    expect(head.children).toHaveLength(0)
    expect(chest.children).toHaveLength(0)
    expect(face.fragmentShader).toBe(shader)
  })

  it('blushes on heart and fades back to idle without overriding the pose', () => {
    const { vrm, face, head } = fixture()
    const update = styleShushi(vrm)!
    expect(face.vertexShader).toContain('vRest = position')
    expect(face.fragmentShader).toContain('blush * uBlush')
    const blush = Reflect.get(face.uniforms, 'uBlush')
    head.rotation.z = .3
    const step = (gesture?: string) => {
      for (let i = 0; i < 30; i++) update(i / 30, 1 / 30, gesture, false)
    }
    step('heart')
    expect(blush.value).toBeCloseTo(.82)
    step()
    expect(blush.value).toBeCloseTo(.22)
    expect(head.rotation.z).toBe(.3)
  })

  it('only offers shortcuts resolved locally by the gesture parser', () => {
    const html = readFileSync('src/renderer/chat.html', 'utf8')
    const commands = [...html.matchAll(/data-command="([^"]+)"/g)]
    expect(commands.length).toBeGreaterThan(0)
    for (const [, command] of commands) expect(parseGesture(command)).not.toBeNull()
  })
})
