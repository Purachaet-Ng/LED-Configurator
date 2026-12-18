import { describe, expect, it } from 'vitest'
import catalog from '@/data/models.json'
import type { LedModel } from './led'
import { wallFromParams } from './url-params'

const models = catalog as LedModel[]

describe('wallFromParams', () => {
  it('builds a wall and a screen near the requested size', () => {
    const { walls } = wallFromParams('?wall=5x5&screen=2x3', models)
    const w = walls![0]
    expect(w.wallMm).toEqual({ w: 5000, h: 5000 })
    expect(w.targetMm).toEqual({ w: 2000, h: 3000 })
    const m = models.find((x) => x.id === w.modelId)!
    const cab = w.rotated ? { w: m.cabinetMm.h, h: m.cabinetMm.w } : m.cabinetMm
    expect(Math.abs(w.cols * cab.w - 2000)).toBeLessThan(cab.w)
    expect(Math.abs(w.rows * cab.h - 3000)).toBeLessThan(cab.h)
  })
  it('returns null without a usable wall', () => {
    expect(wallFromParams('', models).walls).toBeNull()
    expect(wallFromParams('?wall=abc', models).walls).toBeNull()
    expect(wallFromParams('?wall=0x5', models).walls).toBeNull()
    expect(wallFromParams('?wall=500x5', models).walls).toBeNull()
  })
  it('ignores a bad screen but keeps the wall', () => {
    const r = wallFromParams('?wall=4x3&screen=oops', models)
    expect(r.walls![0].wallMm).toEqual({ w: 4000, h: 3000 })
    expect(r.walls![0].targetMm).toBeUndefined()
    expect(r.warnings.length).toBeGreaterThan(0)
  })
  it('accepts cm units, × separator and unknown models', () => {
    const r = wallFromParams('?wall=500×300&unit=cm&model=nope', models)
    expect(r.walls![0].wallMm).toEqual({ w: 5000, h: 3000 })
  })
  it('honours env', () => {
    const outdoor = models.find((m) => m.environment === 'outdoor')
    if (!outdoor) return
    expect(wallFromParams('?wall=5x5&env=outdoor', models).walls![0].environment).toBe('outdoor')
  })
})
