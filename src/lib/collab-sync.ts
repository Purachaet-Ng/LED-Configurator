import { MAX_WALLS, type LedModel, type Wall } from './led.js'
import { readWall } from './share.js'

/** Wall fields that travel between people. `id` and `upload` never do: files stay on the device that added them. */
const FIELDS = ['name', 'environment', 'wallMm', 'modelId', 'cols', 'rows', 'preset', 'content', 'offsetMm', 'targetMm', 'rotated'] as const
type Fields = Record<string, unknown>

export type WallOp =
  | { t: 'add'; wall: Fields; at: number }
  | { t: 'upd'; id: string; f: Fields }
  | { t: 'del'; id: string }

const safeId = (v: unknown) => (typeof v === 'string' && /^[A-Za-z0-9_-]{1,24}$/.test(v) ? v : null)

/** One wall as it goes on the wire. A custom upload shows as the sample for everyone else. */
export function wireWall(w: Wall): Fields {
  const out: Fields = { id: w.id }
  for (const k of FIELDS) {
    const v = w[k]
    if (v !== undefined) out[k] = k === 'content' && v === 'custom' ? 'sample' : v
  }
  return out
}

/** A wall from outside: known fields only, in range, id kept (when it is a safe string). */
export function readWire(raw: unknown, models: LedModel[]): Wall | null {
  const id = safeId((raw as { id?: unknown } | null)?.id)
  if (!id) return null
  const wall = readWall(raw, 0, models)
  return wall ? { ...wall, id } : null
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** What changed from `prev` to `next`, per field, so edits to different walls (or fields) never overwrite each other. */
export function diffWalls(prev: Wall[], next: Wall[]): WallOp[] {
  const ops: WallOp[] = []
  const before = new Map(prev.map((w) => [w.id, w]))
  const ids = new Set(next.map((w) => w.id))
  for (const w of prev) if (!ids.has(w.id)) ops.push({ t: 'del', id: w.id })
  next.forEach((w, at) => {
    const old = before.get(w.id)
    if (!old) return void ops.push({ t: 'add', wall: wireWall(w), at })
    const a = wireWall(old)
    const b = wireWall(w)
    const f: Fields = {}
    for (const k of FIELDS) if (!same(a[k], b[k])) f[k] = b[k] ?? null // null = cleared
    if (Object.keys(f).length) ops.push({ t: 'upd', id: w.id, f })
  })
  return ops
}

/** Apply ops from a peer. Unknown or invalid ops are skipped. Returns the same array when nothing changed. */
export function applyOps(walls: Wall[], raw: unknown, models: LedModel[]): Wall[] {
  if (!Array.isArray(raw)) return walls
  let out = walls
  for (const op of raw.slice(0, 100) as Partial<WallOp>[]) {
    if (op?.t === 'add') {
      const wall = readWire(op.wall, models)
      if (!wall || out.some((w) => w.id === wall.id) || out.length >= MAX_WALLS) continue
      const at = Math.min(Math.max(Math.round(Number(op.at)) || 0, 0), out.length)
      out = [...out.slice(0, at), wall, ...out.slice(at)]
    } else if (op?.t === 'upd' && typeof op.f === 'object' && op.f !== null) {
      const mine = out.find((w) => w.id === op.id)
      if (!mine) continue
      const merged: Fields = wireWall(mine)
      for (const k of FIELDS) {
        if (!(k in op.f)) continue
        if (op.f[k] === null) delete merged[k]
        else merged[k] = op.f[k]
      }
      const next = readWire(merged, models)
      if (!next) continue
      // Keep this person's own upload and what it shows.
      const keep = mine.upload ? { upload: mine.upload, content: mine.content } : {}
      out = out.map((w) => (w.id === mine.id ? { ...next, ...keep } : w))
    } else if (op?.t === 'del') {
      if (out.length > 1) out = out.filter((w) => w.id !== op.id)
    }
  }
  return out
}

/** A full wall list from a peer who answered "hello". Null when nothing usable is in it. */
export function readFull(raw: unknown, models: LedModel[]): Wall[] | null {
  if (!Array.isArray(raw)) return null
  const walls = raw.slice(0, MAX_WALLS).map((w) => readWire(w, models)).filter((w): w is Wall => w !== null)
  return walls.length ? walls : null
}
