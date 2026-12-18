import { describe, expect, it } from 'vitest'
import catalog from '@/data/models.json'
import { calcWall, orient, type LedModel } from './led'
import { planWall } from './screen-plan'

const models = catalog as LedModel[]

describe('planWall', () => {
  it('rounds a 2x3 m screen on a 5x5 m wall to whole modules inside the wall', () => {
    const { wall, warnings } = planWall({ wallMm: { w: 5000, h: 5000 }, screenMm: { w: 2000, h: 3000 } }, models)
    const model = orient(models.find((m) => m.id === wall.modelId)!, wall.rotated)
    const r = calcWall(model, wall.cols, wall.rows, wall.wallMm)
    expect(r.fitsWall).toBe(true)
    expect(Math.abs(r.screenMm.w - 2000)).toBeLessThan(model.cabinetMm.w)
    expect(Math.abs(r.screenMm.h - 3000)).toBeLessThan(model.cabinetMm.h)
    expect(warnings).toEqual([])
  })
  it('warns when the screen is bigger than the wall', () => {
    expect(planWall({ wallMm: { w: 2000, h: 2000 }, screenMm: { w: 4000, h: 3000 } }, models).warnings).toHaveLength(1)
  })
  it('opens with the default screen when none is asked for', () => {
    expect(planWall({ wallMm: { w: 4000, h: 3000 } }, models).wall).toMatchObject({ cols: 1, rows: 1 })
  })
  it('rejects sizes out of range and unknown models', () => {
    expect(() => planWall({ wallMm: { w: 50, h: 3000 } }, models)).toThrow()
    expect(() => planWall({ wallMm: { w: 4000, h: 3000 }, screenMm: { w: 0, h: 1000 } }, models)).toThrow()
    expect(() => planWall({ wallMm: { w: 4000, h: 3000 }, modelId: 'nope' }, models)).toThrow()
  })
})
