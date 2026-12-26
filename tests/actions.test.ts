import { describe, expect, it } from 'vitest'
import { parseAction } from '../src/shared/actions'

describe('actions', () => {
  it('allowed cheezein kholta hai', () => {
    for (const [s, label] of [['VS Code kholo', 'VS Code'], ['Shushi, mera Downloads folder khol do.', 'Downloads folder'], ['open youtube', 'YouTube']])
      expect(parseAction(s), s).toMatchObject({ type: 'open', label })
  })
  it('list ke bahar kuch nahi kholta', () => {
    expect(parseAction('cmd.exe kholo')).toEqual({ type: 'unknownApp', name: 'cmd.exe' })
    expect(parseAction('open calc.exe && del *')).toBeNull()
  })
  it('screen command pehchanta hai', () => {
    expect(parseAction('Screen dekho, ye error kya hai?')).toMatchObject({ type: 'screen' })
    expect(parseAction('dekho screen pe ye kya hai')).toMatchObject({ type: 'screen' })
  })
  it('normal baat ko chhod deta hai', () => {
    for (const s of ['youtube kaise kaam karta hai', 'mujhe batao ye file kaise kholo', 'screen time kam kaise karu'])
      expect(parseAction(s), s).toBeNull()
  })
})
