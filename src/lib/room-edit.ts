import { calcWall, MAX_WALLS, orient, type LedModel, type Size, type Wall } from './led.js'
import { planWall } from './screen-plan.js'

/** Where the screen sits on one axis: mm from the wall's left/top edge, or a named spot. */
export type Spot = number | 'start' | 'center' | 'end'
export interface Position {
  x?: Spot
  y?: Spot
}

/**
 * The wall with its screen moved. An axis not given keeps where the screen is now (centered stays centered).
 * Positions are clamped so the screen stays inside the wall.
 */
export function placeScreen(wall: Wall, pos: Position, models: LedModel[]): Wall {
  if (pos.x === undefined && pos.y === undefined) return wall
  const model = orient(models.find((m) => m.id === wall.modelId) ?? models[0], wall.rotated)
  const { screenMm, marginMm } = calcWall(model, wall.cols, wall.rows, wall.wallMm, wall.offsetMm)
  const axis = (spot: Spot | undefined, cur: number, room: number) => {
    if (spot === undefined) return cur
    const free = Math.max(room, 0)
    const v = spot === 'start' ? 0 : spot === 'center' ? free / 2 : spot === 'end' ? free : spot
    return Math.round(Math.min(Math.max(v, 0), free))
  }
  return {
    ...wall,
    offsetMm: {
      x: axis(pos.x, marginMm.x, wall.wallMm.w - screenMm.w),
      y: axis(pos.y, marginMm.y, wall.wallMm.h - screenMm.h),
    },
  }
}

export interface RoomEdit {
  /** Wall to change: its id or name. Default: the first wall. */
  wall?: string
  /** Add a new wall instead of changing one. */
  addWall?: boolean
  wallMm?: Partial<Size>
  screenMm?: Partial<Size>
  environment?: Wall['environment']
  modelId?: string
  name?: string
  /** Move the screen on the wall. */
  position?: Position
}

/** A room id from a room link (`…#room=abc123…`) or the bare id; null when it is neither. */
export function roomIdFrom(text: string): string | null {
  const t = text.trim()
  const id = /#room=([A-Za-z0-9]{6,32})(?:&s=[\w-]*)?$/.exec(t)?.[1] ?? (/^[A-Za-z0-9]{6,32}$/.test(t) ? t : null)
  return id ? id.toLowerCase() : null
}

const screenOf = (w: Wall, models: LedModel[]): Size => {
  if (w.targetMm) return w.targetMm
  const m = models.find((x) => x.id === w.modelId) ?? models[0]
  const c = w.rotated ? { w: m.cabinetMm.h, h: m.cabinetMm.w } : m.cabinetMm
  return { w: w.cols * c.w, h: w.rows * c.h }
}

/** The walls after an AI edit: sizes not given keep the wall's current ones. Throws when the edit cannot be made. */
export function editRoomWalls(current: Wall[], edit: RoomEdit, models: LedModel[]): { walls: Wall[]; wallId: string; warnings: string[] } {
  const old = edit.wall
    ? current.find((w) => w.id === edit.wall || w.name.toLowerCase() === edit.wall!.toLowerCase())
    : current[0]
  if (!old) throw new Error(`No wall "${edit.wall}" in this room. Walls: ${current.map((w) => w.name).join(', ')}.`)
  if (edit.addWall && current.length >= MAX_WALLS) throw new Error(`A room holds at most ${MAX_WALLS} walls.`)
  const wallMm = { w: edit.wallMm?.w ?? old.wallMm.w, h: edit.wallMm?.h ?? old.wallMm.h }
  const cur = screenOf(old, models)
  const screenMm = { w: edit.screenMm?.w ?? cur.w, h: edit.screenMm?.h ?? cur.h }
  const { wall: planned, warnings } = planWall(
    { wallMm, screenMm, environment: edit.environment ?? old.environment, modelId: edit.modelId, likeModelId: old.modelId, name: edit.name },
    models,
  )
  // A new plan resets the position; keep where the screen was unless this edit moves it.
  const keep = edit.addWall ? undefined : old.offsetMm
  const placed = placeScreen({ ...planned, offsetMm: keep }, edit.position ?? {}, models)
  if (edit.addWall) {
    const used = new Set(current.map((w) => w.name))
    let n = 1
    while (used.has(`Wall ${n}`)) n++
    const id = `w${Math.random().toString(36).slice(2, 8)}`
    const added: Wall = { ...placed, id, name: edit.name?.trim() ? planned.name : `Wall ${n}` }
    return { walls: [...current, added], wallId: id, warnings }
  }
  const next: Wall = { ...placed, id: old.id, name: edit.name?.trim() ? planned.name : old.name, content: old.content, upload: old.upload }
  return { walls: current.map((w) => (w.id === old.id ? next : w)), wallId: old.id, warnings }
}
