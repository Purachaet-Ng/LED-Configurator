import { describe, expect, it } from 'vitest'
import catalog from '@/data/models.json'
import { calcWall, orient, type LedModel } from './led'
import { planWall } from './screen-plan'
import { editRoomWalls, roomIdFrom } from './room-edit'

const models = catalog as LedModel[]
const start = () => [planWall({ wallMm: { w: 5000, h: 5000 }, screenMm: { w: 2000, h: 3000 }, name: 'Lobby' }, models).wall]

describe('editRoomWalls', () => {
  it('changes only the sizes given and keeps id, name and pitch', () => {
    const [old] = start()
    const { walls, wallId } = editRoomWalls([old], { screenMm: { w: 3000 } }, models)
    const w = walls[0]
    expect(wallId).toBe(old.id)
    expect(w.name).toBe('Lobby')
    expect(w.wallMm).toEqual(old.wallMm)
    expect(w.targetMm).toEqual({ w: 3000, h: 3000 })
    const model = orient(models.find((m) => m.id === w.modelId)!, w.rotated)
    expect(models.find((m) => m.id === old.modelId)!.pitchMm).toBe(model.pitchMm)
    expect(calcWall(model, w.cols, w.rows, w.wallMm).fitsWall).toBe(true)
  })
  it('adds a wall, finds walls by name, rejects unknown walls', () => {
    const cur = start()
    const added = editRoomWalls(cur, { addWall: true, wallMm: { w: 4000, h: 3000 }, screenMm: { w: 2000, h: 1000 } }, models)
    expect(added.walls).toHaveLength(2)
    expect(added.walls[1].name).toBe('Wall 1')
    expect(editRoomWalls(cur, { wall: 'lobby', wallMm: { w: 6000 } }, models).walls[0].wallMm.w).toBe(6000)
    expect(() => editRoomWalls(cur, { wall: 'nope' }, models)).toThrow()
  })
})

describe('roomIdFrom', () => {
  it('takes a room link, with or without a plan, or the id', () => {
    expect(roomIdFrom('https://x.app/#room=ab12cd34ef&s=eyJ3')).toBe('ab12cd34ef')
    expect(roomIdFrom('AB12CD34EF')).toBe('ab12cd34ef')
    expect(roomIdFrom('nope!')).toBeNull()
  })
})
