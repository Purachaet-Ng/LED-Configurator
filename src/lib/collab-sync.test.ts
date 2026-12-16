import { describe, expect, it } from 'vitest'
import catalog from '@/data/models.json'
import type { LedModel, Wall } from './led'
import { applyOps, diffWalls, readFull, wireWall } from './collab-sync'

const models = catalog as LedModel[]
const wall = (id: string, p: Partial<Wall> = {}): Wall => ({
  id, name: id, environment: models[0].environment, wallMm: { w: 5000, h: 3000 }, modelId: models[0].id,
  cols: 1, rows: 1, preset: 'none', content: 'sample', ...p,
})
const round = (ops: ReturnType<typeof diffWalls>) => JSON.parse(JSON.stringify(ops))

describe('collab sync', () => {
  it('sends only the fields that changed', () => {
    const a = [wall('a'), wall('b')]
    const b = [a[0], { ...a[1], cols: 4, name: 'Lobby' }]
    expect(diffWalls(a, b)).toEqual([{ t: 'upd', id: 'b', f: { cols: 4, name: 'Lobby' } }])
  })

  it('merges edits to different walls and different fields without losing either', () => {
    const base = [wall('a'), wall('b')]
    const mine = [{ ...base[0], cols: 3 }, base[1]]
    const theirs = [base[0], { ...base[1], rows: 2 }]
    const merged = applyOps(mine, round(diffWalls(base, theirs)), models)
    expect(merged.map((w) => [w.cols, w.rows])).toEqual([[3, 1], [1, 2]])
    const back = applyOps(theirs, round(diffWalls(base, mine)), models)
    expect(back).toEqual(merged)
  })

  it('same field: the later edit wins, and clearing a field works', () => {
    const base = [wall('a', { targetMm: { w: 1000, h: 500 } })]
    const cleared = applyOps(base, round(diffWalls(base, [{ ...base[0], targetMm: undefined }])), models)
    expect(cleared[0].targetMm).toBeUndefined()
  })

  it('adds and removes walls, keeping at least one', () => {
    const base = [wall('a')]
    const added = applyOps(base, round(diffWalls(base, [...base, wall('b', { name: 'Two' })])), models)
    expect(added.map((w) => w.id)).toEqual(['a', 'b'])
    expect(applyOps(added, [{ t: 'del', id: 'b' }], models).map((w) => w.id)).toEqual(['a'])
    expect(applyOps(base, [{ t: 'del', id: 'a' }], models)).toHaveLength(1)
  })

  it('keeps a local upload and ignores uploads from the wire', () => {
    const upload = { url: 'blob:x', kind: 'image' as const, name: 'x.png' }
    const mine = [wall('a', { content: 'custom', upload })]
    expect(wireWall(mine[0])).not.toHaveProperty('upload')
    expect(wireWall(mine[0]).content).toBe('sample')
    const out = applyOps(mine, [{ t: 'upd', id: 'a', f: { cols: 5 } }], models)
    expect(out[0]).toMatchObject({ cols: 5, upload, content: 'custom' })
    expect(diffWalls(mine, [{ ...mine[0], content: 'sample' }])).toEqual([])
  })

  it('rejects bad input', () => {
    const base = [wall('a')]
    expect(applyOps(base, 'nope', models)).toBe(base)
    expect(applyOps(base, [{ t: 'add', wall: { id: '../x', wallMm: { w: 1000, h: 1000 } }, at: 0 }], models)).toEqual(base)
    expect(applyOps(base, [{ t: 'upd', id: 'a', f: { wallMm: { w: 'x' } } }], models)).toEqual(base)
    const big = applyOps(base, [{ t: 'upd', id: 'a', f: { cols: 9999 } }], models)
    expect(big[0].cols).toBe(500)
    expect(readFull([{ id: 'a', wallMm: { w: 2000, h: 2000 } }], models)?.[0].id).toBe('a')
    expect(readFull([], models)).toBeNull()
  })
})
