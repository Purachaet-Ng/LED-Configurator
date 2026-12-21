import { MAX_WALLS, type LedModel, type Size, type Wall } from './led.js'
import { planWall } from './screen-plan.js'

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
  if (edit.addWall) {
    const used = new Set(current.map((w) => w.name))
    let n = 1
    while (used.has(`Wall ${n}`)) n++
    const id = `w${Math.random().toString(36).slice(2, 8)}`
    const added: Wall = { ...planned, id, name: edit.name?.trim() ? planned.name : `Wall ${n}` }
    return { walls: [...current, added], wallId: id, warnings }
  }
  const next: Wall = { ...planned, id: old.id, name: edit.name?.trim() ? planned.name : old.name, content: old.content, upload: old.upload }
  return { walls: current.map((w) => (w.id === old.id ? next : w)), wallId: old.id, warnings }
}
