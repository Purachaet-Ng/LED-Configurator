import { describe, expect, it } from 'vitest'
import { parseRoom } from './collab'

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
