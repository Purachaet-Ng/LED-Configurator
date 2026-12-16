/** Board items: what sits on the canvas besides the walls themselves. Pure logic, no browser or Vite code. */

export const MAX_PHOTOS_PER_WALL = 3
export const MAX_PHOTO_CHARS = 200_000 // data-URL length: keeps one realtime message well under the 256 KB limit
export const MAX_ITEMS = 200
const MAX_COORD = 100_000

export interface Msg { id: string; commentId: string; author: string; color: number; text: string }

interface Base { id: string; at: number; del?: boolean }
export interface PosItem extends Base { kind: 'pos'; x: number; y: number } // id `pos:<wallId>`
export interface PhotoItem extends Base { kind: 'photo'; wallId: string; x: number; y: number; name: string; src: string }
export interface CommentItem extends Base { kind: 'comment'; x: number; y: number; resolved: boolean; author: string; color: number }
export interface MsgItem extends Base, Msg { kind: 'msg' }
export type BoardItem = PosItem | PhotoItem | CommentItem | MsgItem
export type Items = Record<string, BoardItem>

export const posId = (wallId: string) => `pos:${wallId}`

const safeId = (v: unknown) => (typeof v === 'string' && /^[A-Za-z0-9_:-]{1,40}$/.test(v) ? v : null)
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
const coord = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(MAX_COORD, Math.max(-MAX_COORD, Math.round(v))) : null)
const color = (v: unknown) => Math.abs(Math.round(Number(v)) || 0) % 5
const IMG = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/

/** One item from outside (a peer or storage): known fields only, in range. Null when unusable. */
export function readItem(raw: unknown): BoardItem | null {
  const r = raw as Record<string, unknown> | null
  if (typeof r !== 'object' || r === null) return null
  const id = safeId(r.id)
  const at = typeof r.at === 'number' && Number.isFinite(r.at) ? r.at : null
  if (!id || at === null) return null
  const base = { id, at }
  if (r.del === true) {
    // A deletion only needs to say what it deletes; the kind is not needed.
    return { ...base, kind: 'pos', x: 0, y: 0, del: true }
  }
  const x = coord(r.x)
  const y = coord(r.y)
  switch (r.kind) {
    case 'pos':
      return x === null || y === null ? null : { ...base, kind: 'pos', x, y }
    case 'photo': {
      const wallId = safeId(r.wallId)
      const src = typeof r.src === 'string' && r.src.length <= MAX_PHOTO_CHARS && IMG.test(r.src) ? r.src : null
      return x === null || y === null || !wallId || !src ? null : { ...base, kind: 'photo', wallId, x, y, name: str(r.name, 40), src }
    }
    case 'comment':
      return x === null || y === null ? null : { ...base, kind: 'comment', x, y, resolved: r.resolved === true, author: str(r.author, 24) || 'Guest', color: color(r.color) }
    case 'msg': {
      const commentId = safeId(r.commentId)
      const text = str(r.text, 500).trim()
      return !commentId || !text ? null : { ...base, kind: 'msg', commentId, text, author: str(r.author, 24) || 'Guest', color: color(r.color) }
    }
    default:
      return null
  }
}

/** Last write wins per item. Returns the same object when nothing changed. */
export function mergeItems(cur: Items, incoming: unknown): Items {
  if (!Array.isArray(incoming)) return cur
  let out = cur
  for (const raw of incoming.slice(0, 50)) {
    const item = readItem(raw)
    if (!item) continue
    const have = out[item.id]
    if (have && have.at >= item.at) continue
    if (!have && Object.keys(out).length >= MAX_ITEMS) continue
    // A deletion keeps the old kind so the item can still be told apart; its payload is dropped.
    out = { ...out, [item.id]: item.del ? { id: item.id, at: item.at, del: true, kind: have?.kind ?? 'pos', x: 0, y: 0 } as BoardItem : item }
  }
  return out
}

/** Items still alive, with the ones that belong to something gone (a deleted comment's messages, a removed wall's photos) dropped. */
export function liveItems(items: Items, wallIds: string[]): BoardItem[] {
  const alive = Object.values(items).filter((i) => !i.del)
  const comments = new Set(alive.filter((i) => i.kind === 'comment').map((i) => i.id))
  const walls = new Set(wallIds)
  return alive.filter((i) => (i.kind === 'msg' ? comments.has(i.commentId) : i.kind === 'photo' ? walls.has(i.wallId) : true))
}

/** Where a wall sits until someone drags it: a grid, three to a row. */
export const defaultWallPos = (index: number) => ({ x: (index % 3) * 520, y: Math.floor(index / 3) * 460 })

/** Where the n-th photo of a wall starts: in a column to the right of it. */
export const defaultPhotoPos = (wall: { x: number; y: number }, n: number) => ({ x: wall.x + 400, y: wall.y + n * 190 })

export const photosOf = (items: BoardItem[], wallId: string) => items.filter((i): i is PhotoItem => i.kind === 'photo' && i.wallId === wallId)
export const messagesOf = (items: BoardItem[], commentId: string) =>
  items.filter((i): i is MsgItem => i.kind === 'msg' && i.commentId === commentId).sort((a, b) => a.at - b.at)
