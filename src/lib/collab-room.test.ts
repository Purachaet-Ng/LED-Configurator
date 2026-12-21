import { describe, expect, it } from 'vitest'
import { parseRoom, roomFromHash } from './collab'
import { planFromHash } from './share'

describe('parseRoom', () => {
  it('takes a pasted link or the bare id', () => {
    expect(parseRoom('https://led-configurator-alpha.vercel.app/#room=45a12df6c5')).toBe('45a12df6c5')
    expect(parseRoom('  45A12DF6C5 ')).toBe('45a12df6c5')
  })
  it('rejects anything else', () => {
    expect(parseRoom('')).toBeNull()
    expect(parseRoom('hello world')).toBeNull()
    expect(parseRoom('https://example.com/#room=../x')).toBeNull()
    expect(parseRoom('abc')).toBeNull()
  })
})

describe('room links that carry a plan', () => {
  it('reads the room id and the plan', () => {
    expect(roomFromHash('#room=45a12df6c5&s=eyJ3')).toBe('45a12df6c5')
    expect(roomFromHash('#room=45a12df6c5')).toBe('45a12df6c5')
    expect(roomFromHash('#room=45a12df6c5&x=1')).toBeNull()
    expect(planFromHash('#room=45a12df6c5&s=eyJ3_-')).toBe('eyJ3_-')
    expect(planFromHash('#s=eyJ3')).toBe('eyJ3')
    expect(planFromHash('#room=45a12df6c5')).toBeNull()
    expect(parseRoom('https://x.app/#room=45a12df6c5&s=eyJ3')).toBe('45a12df6c5')
  })
})
