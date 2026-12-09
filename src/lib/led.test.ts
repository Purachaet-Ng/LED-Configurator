import { describe, expect, it } from 'vitest'
import models from '@/data/models.json'
import { calcWall, colsRowsForResolution, fitToWall, formatLength, patchWall, lockAxis, snapPosition, type LedModel, type Wall } from './led'

const all = models as LedModel[]
const find = (id: string) => all.find((m) => m.id === id)!
const wide = find('TD-LED-IN-IMO3216-P2.5-GOB')
const square = find('TD-LED-IN-IMO250-P1.9')
const wallMm = { w: 5000, h: 3000 }

const wall = (patch: Partial<Wall> = {}): Wall => ({
  id: 'w0', name: 'Wall 1', environment: 'indoor', wallMm, modelId: wide.id, cols: 1, rows: 1, preset: 'none', content: 'sample', ...patch,
})

describe('led', () => {
  it('has only the two module sizes', () => {
    const sizes = new Set(all.map((m) => `${m.cabinetMm.w}x${m.cabinetMm.h}`))
    expect([...sizes].sort()).toEqual(['250x250', '320x160'])
  })

  it('1×1 of 320×160 P2.5 GOB', () => {
    const r = calcWall(wide, 1, 1, wallMm)
    expect(r.resolution).toEqual({ w: 128, h: 64 })
    expect(r.areaM2).toBeCloseTo(0.0512, 4)
    expect(r.diagonalInch).toBeCloseTo(14.09, 2)
    expect(r.powerMaxW).toBeNull() // no datasheet yet
    expect(r.heatMaxBtu).toBeNull()
    expect(r.weightKg).toBeNull()
    expect(r.spareModules).toBe(1)
    expect(r.controllers).toBe(1)
    expect(r.marginMm).toEqual({ x: 2340, y: 1420 })
    expect(r.fitsWall).toBe(true)
  })

  it('FHD preset reaches at least 1920×1080', () => {
    const { cols, rows } = colsRowsForResolution(wide, 'FHD')
    expect([cols, rows]).toEqual([15, 17])
    expect(calcWall(wide, cols, rows, wallMm).resolution).toEqual({ w: 1920, h: 1088 })
    expect(colsRowsForResolution(square, 'UHD')).toEqual({ cols: 30, rows: 17 })
  })

  it('fit to wall stays inside the wall', () => {
    for (const [m, expected] of [[wide, [15, 18]], [square, [20, 12]]] as const) {
      const { cols, rows } = fitToWall(m, wallMm)
      expect([cols, rows]).toEqual(expected)
      expect(calcWall(m, cols, rows, wallMm).fitsWall).toBe(true)
      expect(calcWall(m, cols + 1, rows, wallMm).fitsWall).toBe(false)
    }
  })

  it('power, heat and weight scale with module count once the model has them', () => {
    const r = calcWall({ ...wide, powerMaxW: 26, powerAvgW: 9, weightKg: 0.4 }, 2, 3, wallMm)
    expect([r.powerMaxW, r.powerAvgW]).toEqual([156, 54])
    expect(r.weightKg).toBeCloseTo(2.4, 5)
    expect(Math.round(r.heatMaxBtu!)).toBe(532)
  })

  it('places the screen: centered by default, offset kept inside the wall', () => {
    expect(calcWall(wide, 1, 1, wallMm).marginMm).toEqual({ x: 2340, y: 1420 })
    expect(calcWall(wide, 1, 1, wallMm, { x: 100, y: 200 }).marginMm).toEqual({ x: 100, y: 200 })
    expect(calcWall(wide, 1, 1, wallMm, { x: -50, y: 9999 }).marginMm).toEqual({ x: 0, y: 2840 })
    expect(calcWall(wide, 20, 1, wallMm, { x: 100, y: 0 }).marginMm.x).toBe(-700) // wider than the wall: stays centered
  })

  it('snaps to wall edges and center within the threshold only', () => {
    const screen = { w: 320, h: 160 }
    const snap = (x: number, y: number) => snapPosition({ x, y }, screen, wallMm, 20)
    expect(snap(10, 1430)).toEqual({ pos: { x: 0, y: 1420 }, guide: { x: 0, y: 1500 } })
    expect(snap(2350, 2850)).toEqual({ pos: { x: 2340, y: 2840 }, guide: { x: 2500, y: 3000 } })
    expect(snap(1000, 1000).guide).toEqual({ x: null, y: null })
    expect(snapPosition({ x: 5, y: 5 }, { w: 6000, h: 160 }, wallMm, 20).guide.x).toBeNull() // wider than wall
  })

  it('shift-drag keeps only the larger move', () => {
    const start = { x: 100, y: 200 }
    expect(lockAxis({ x: 400, y: 260 }, start)).toEqual({ x: 400, y: 200 })
    expect(lockAxis({ x: 130, y: 600 }, start)).toEqual({ x: 100, y: 600 })
  })

  it('formats lengths', () => {
    expect(formatLength(600, 'm')).toBe('0.60 m')
    expect(formatLength(3048, 'ft')).toBe('10.00 ft')
  })
})

describe('patchWall', () => {
  const out = (id: string): LedModel => ({ ...wide, id, environment: 'outdoor' })
  const mixed = [...all, out('OUT-A'), out('OUT-B')]

  it('switching to outdoor moves to the first outdoor model', () => {
    expect(patchWall(wall(), { environment: 'outdoor' }, mixed).modelId).toBe('OUT-A')
  })

  it('keeps a model that already matches the new setup', () => {
    const next = patchWall(wall({ modelId: 'OUT-B', environment: 'outdoor' }), { environment: 'outdoor' }, mixed)
    expect(next.modelId).toBe('OUT-B')
  })

  it('re-applies the preset when only the model changes', () => {
    const next = patchWall(wall({ preset: 'FHD', cols: 15, rows: 17 }), { modelId: square.id }, all)
    expect([next.cols, next.rows]).toEqual([15, 9])
  })

  it('leaves columns alone with no preset', () => {
    const next = patchWall(wall({ cols: 4, rows: 3 }), { modelId: square.id }, all)
    expect([next.cols, next.rows]).toEqual([4, 3])
  })
})
