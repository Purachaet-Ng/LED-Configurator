import { describe, expect, it } from 'vitest'
import { liveItems, mergeItems, MAX_PHOTO_CHARS, photosOf, readItem, type Items } from './board'

const jpg = 'data:image/jpeg;base64,AAAA'
const put = (cur: Items, ...items: unknown[]) => mergeItems(cur, items)

describe('board items', () => {
  it('keeps the newer write of the same item', () => {
    let s = put({}, { id: 'pos:a', kind: 'pos', x: 1, y: 1, at: 10 })
    s = put(s, { id: 'pos:a', kind: 'pos', x: 5, y: 5, at: 5 })
    expect(s['pos:a']).toMatchObject({ x: 1 })
    s = put(s, { id: 'pos:a', kind: 'pos', x: 9, y: 9, at: 20 })
    expect(s['pos:a']).toMatchObject({ x: 9 })
  })

  it('keeps edits to different items from two people', () => {
    let s = put({}, { id: 'pos:a', kind: 'pos', x: 1, y: 1, at: 1 }, { id: 'pos:b', kind: 'pos', x: 2, y: 2, at: 1 })
    s = put(s, { id: 'pos:a', kind: 'pos', x: 7, y: 7, at: 2 })
    s = put(s, { id: 'pos:b', kind: 'pos', x: 8, y: 8, at: 2 })
    expect([s['pos:a'], s['pos:b']]).toMatchObject([{ x: 7 }, { x: 8 }])
  })

  it('a deletion beats an older write and is not undone by it', () => {
    let s = put({}, { id: 'c1', kind: 'comment', x: 0, y: 0, at: 1 })
    s = put(s, { id: 'c1', del: true, at: 3 })
    s = put(s, { id: 'c1', kind: 'comment', x: 4, y: 4, at: 2 })
    expect(s.c1.del).toBe(true)
    expect(liveItems(s, [])).toEqual([])
  })

  it('drops unusable input', () => {
    expect(readItem({ id: 'p', kind: 'photo', wallId: 'w', x: 0, y: 0, at: 1, src: 'https://evil/x.png' })).toBeNull()
    expect(readItem({ id: 'p', kind: 'photo', wallId: 'w', x: 0, y: 0, at: 1, src: 'data:image/jpeg;base64,' + 'A'.repeat(MAX_PHOTO_CHARS) })).toBeNull()
    expect(readItem({ id: 'bad id!', kind: 'pos', x: 0, y: 0, at: 1 })).toBeNull()
    expect(readItem({ id: 'm', kind: 'msg', commentId: 'c', text: '   ', at: 1 })).toBeNull()
    expect(readItem({ id: 'x', kind: 'pos', x: Infinity, y: 0, at: 1 })).toBeNull()
    expect(mergeItems({}, 'nope')).toEqual({})
  })

  it('hides messages of a deleted comment and photos of a removed wall', () => {
    let s = put({}, { id: 'c1', kind: 'comment', x: 0, y: 0, at: 1 }, { id: 'm1', kind: 'msg', commentId: 'c1', text: 'hi', at: 2 })
    s = put(s, { id: 'p1', kind: 'photo', wallId: 'w1', x: 0, y: 0, at: 1, src: jpg })
    expect(liveItems(s, ['w1'])).toHaveLength(3)
    expect(liveItems(s, [])).toHaveLength(2)
    expect(photosOf(liveItems(s, ['w1']), 'w1')).toHaveLength(1)
    s = put(s, { id: 'c1', del: true, at: 5 })
    expect(liveItems(s, ['w1']).map((i) => i.id)).toEqual(['p1'])
  })
})
