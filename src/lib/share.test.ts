import { describe, expect, it } from 'vitest'
import models from '@/data/models.json'
import type { LedModel, Wall } from './led'
import { decodeState, encodeState } from './share'

const all = models as LedModel[]
const wall: Wall = {
  id: 'w7', name: 'ทางเข้าหลัก', environment: 'indoor', wallMm: { w: 9000, h: 4000 }, modelId: 'TD-LED-IN-IMO3216-P1.86',
  cols: 24, rows: 18, preset: 'none', content: 'custom', upload: { url: 'blob:x', kind: 'image', name: 'a.png' },
  offsetMm: { x: 100, y: 200 }, targetMm: { w: 7750, h: 2850 },
}
const enc = (o: unknown) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

describe('share link', () => {
  it('round-trips walls, drops the upload, renumbers ids', () => {
    const back = decodeState(encodeState([wall]), all)!
    expect(back).toEqual([{ ...wall, id: 'w0', content: 'sample', upload: undefined }])
  })

  it('rejects junk and clamps hostile values', () => {
    expect(decodeState('not-base64!!', all)).toBeNull()
    expect(decodeState(enc({ walls: [] }), all)).toBeNull()
    const back = decodeState(enc({ walls: [{ name: 5, wallMm: { w: 1e12, h: 3000 }, modelId: 'nope', cols: -3, rows: 'a', preset: 'XL', content: '<script>' }] }), all)!
    expect(back[0]).toMatchObject({ name: 'Wall 1', wallMm: { w: 100_000, h: 3000 }, modelId: all[0].id, cols: 1, rows: 1, preset: 'none', content: 'sample' })
  })
})
