import { describe, expect, it } from 'vitest'
import models from '@/data/models.json'
import { calcWall, colsRowsForResolution, fitToWall, formatLength, patchWall, type LedModel, type Wall } from './led'

const all = models as LedModel[]
const find = (id: string) => all.find((m) => m.id === id)!
const wide = find('T1-320x160-P2.5')
const square = find('T1-250x250-P2.5')
const wallMm = { w: 5000, h: 3000 }

const wall = (patch: Partial<Wall> = {}): Wall => ({
  id: 'w0', name: 'Wall 1', environment: 'indoor', wallMm, modelId: wide.id, cols: 1, rows: 1, preset: 'none', content: 'sample', ...patch,
})

describe('led', () => {
  it('has only the two module sizes', () => {
    const sizes = new Set(all.map((m) => `${m.cabinetMm.w}x${m.cabinetMm.h}`))
    expect([...sizes].sort()).toEqual(['250x250', '320x160'])
  })

  it('1×1 of 320×160 P2.5', () => {
    const r = calcWall(wide, 1, 1, wallMm)
    expect(r.resolution).toEqual({ w: 128, h: 64 })
    expect(r.areaM2).toBeCloseTo(0.0512, 4)
    expect(r.diagonalInch).toBeCloseTo(14.09, 2)
    expect(r.powerMaxW).toBe(26)
    expect(Math.round(r.heatMaxBtu)).toBe(89)
    expect(r.spareModules).toBe(1)
    expect(r.controllers).toBe(1)
    expect(r.marginMm).toEqual({ x: 2340, y: 1420 })
    expect(r.fitsWall).toBe(true)
  })

  it('FHD preset reaches at least 1920×1080', () => {
    const { cols, rows } = colsRowsForResolution(wide, 'FHD')
    expect([cols, rows]).toEqual([15, 17])
    expect(calcWall(wide, cols, rows, wallMm).resolution).toEqual({ w: 1920, h: 1088 })
    expect(colsRowsForResolution(square, 'UHD')).toEqual({ cols: 39, rows: 22 })
  })

  it('fit to wall stays inside the wall', () => {
    for (const [m, expected] of [[wide, [15, 18]], [square, [20, 12]]] as const) {
      const { cols, rows } = fitToWall(m, wallMm)
      expect([cols, rows]).toEqual(expected)
      expect(calcWall(m, cols, rows, wallMm).fitsWall).toBe(true)
      expect(calcWall(m, cols + 1, rows, wallMm).fitsWall).toBe(false)
    }
  })

  it('formats lengths', () => {
    expect(formatLength(600, 'm')).toBe('0.60 m')
    expect(formatLength(3048, 'ft')).toBe('10.00 ft')
  })
})

describe('patchWall', () => {
  it('switching to outdoor moves to the first outdoor model', () => {
    const next = patchWall(wall(), { environment: 'outdoor' }, all)
    expect(next.modelId).toBe('T1-320x160-P4')
  })

  it('keeps a model that already matches the new setup', () => {
    const next = patchWall(wall({ modelId: 'T1-320x160-P5', environment: 'outdoor' }), { environment: 'outdoor' }, all)
    expect(next.modelId).toBe('T1-320x160-P5')
  })

  it('re-applies the preset when only the model changes', () => {
    const next = patchWall(wall({ preset: 'FHD', cols: 15, rows: 17 }), { modelId: square.id }, all)
    expect([next.cols, next.rows]).toEqual([20, 11])
  })

  it('leaves columns alone with no preset', () => {
    const next = patchWall(wall({ cols: 4, rows: 3 }), { modelId: square.id }, all)
    expect([next.cols, next.rows]).toEqual([4, 3])
  })
})
