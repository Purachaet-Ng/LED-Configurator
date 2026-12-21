import { MAX_WALLS, type ContentType, type LedModel, type ResolutionPreset, type Size, type Wall } from './led.js'

const toBase64Url = (text: string) => {
  let bin = ''
  for (const b of new TextEncoder().encode(text)) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const fromBase64Url = (text: string) =>
  new TextDecoder().decode(Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))

/** Walls for a share link or the browser's saved copy. Uploaded files are never included. */
export function encodeState(walls: Wall[]) {
  const plain = walls.map(({ upload: _upload, ...w }) => ({ ...w, content: w.content === 'custom' ? 'sample' : w.content }))
  return toBase64Url(JSON.stringify({ walls: plain }))
}

// Share links come from outside: keep only known fields, in range.
const MAX_MM = 100_000
const num = (v: unknown, min: number, max: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : undefined
const size = (v: unknown, min: number): Size | undefined => {
  const o = v as Partial<Size> | null
  const w = num(o?.w, min, MAX_MM)
  const h = num(o?.h, min, MAX_MM)
  return w !== undefined && h !== undefined ? { w, h } : undefined
}

export function readWall(raw: unknown, i: number, models: LedModel[]): Wall | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  const model = models.find((m) => m.id === r.modelId) ?? models[0]
  const wallMm = size(r.wallMm, 100)
  if (!wallMm) return null
  const ox = num((r.offsetMm as Record<string, unknown> | undefined)?.x, -MAX_MM, MAX_MM)
  const oy = num((r.offsetMm as Record<string, unknown> | undefined)?.y, -MAX_MM, MAX_MM)
  return {
    id: `w${i}`,
    name: typeof r.name === 'string' ? r.name.slice(0, 40) : `Wall ${i + 1}`,
    environment: r.environment === 'outdoor' || r.environment === 'indoor' ? r.environment : model.environment,
    wallMm,
    modelId: model.id,
    cols: Math.round(num(r.cols, 1, 500) ?? 1),
    rows: Math.round(num(r.rows, 1, 500) ?? 1),
    preset: (['none', 'FHD', 'UHD'] as ResolutionPreset[]).includes(r.preset as ResolutionPreset) ? (r.preset as ResolutionPreset) : 'none',
    content: (['sample', 'none'] as ContentType[]).includes(r.content as ContentType) ? (r.content as ContentType) : 'sample',
    offsetMm: ox !== undefined && oy !== undefined ? { x: ox, y: oy } : undefined,
    targetMm: size(r.targetMm, 1),
    rotated: r.rotated === true || undefined,
  }
}

/** Parse a share link or saved copy. Returns null when nothing usable is in it. */
export function decodeState(text: string, models: LedModel[]): Wall[] | null {
  try {
    const raw = JSON.parse(fromBase64Url(text)) as { walls?: unknown }
    if (!Array.isArray(raw.walls)) return null
    const walls = raw.walls.slice(0, MAX_WALLS).map((w, i) => readWall(w, i, models)).filter((w): w is Wall => w !== null)
    if (walls.length === 0) return null
    return walls.map((w, i) => ({ ...w, id: `w${i}` }))
  } catch {
    return null
  }
}

/** The plan in a link's hash: `#s=<plan>`, or `#room=<id>&s=<plan>` (a room that opens with this plan). Null when there is none. */
export const planFromHash = (hash: string) => /^#(?:room=[a-z0-9]{6,32}&)?s=([\w-]+)$/.exec(hash)?.[1] ?? null
