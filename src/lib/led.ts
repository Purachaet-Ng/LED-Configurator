export type Environment = 'indoor' | 'outdoor'
export type ResolutionPreset = 'none' | 'FHD' | 'UHD'
export type ContentType = 'sample' | 'none' | 'custom'

export interface LedModel {
  id: string
  series: string
  environment: Environment
  pitchMm: number
  cabinetMm: { w: number; h: number }
  cabinetPx: { w: number; h: number }
  modulesPerCabinet: number
  // Optional: leave out until a datasheet confirms them. The UI shows "—" and totals stay empty.
  weightKg?: number
  powerMaxW?: number
  powerAvgW?: number
  brightnessNits?: number
  refreshHz?: number
}

export interface Size { w: number; h: number }
export interface Point { x: number; y: number }
export interface Upload { url: string; kind: 'image' | 'video'; name: string }

/** One separate LED wall: its own room/wall size, setup, model, module grid and content. */
export interface Wall {
  id: string
  name: string
  environment: Environment
  wallMm: Size
  modelId: string
  cols: number
  rows: number
  preset: ResolutionPreset
  content: ContentType
  upload?: Upload
  /** Screen top-left from the wall's top-left corner. Centered when unset. */
  offsetMm?: Point
  /** Screen size the customer asked for. Modules rarely land on it exactly. */
  targetMm?: Size
  /** Modules turned 90° (portrait), e.g. 320 × 160 mounted as 160 × 320. */
  rotated?: boolean
}

// ponytail: fixed planning assumptions; move into each model when real product data needs them.
export const SPARE_RATIO = 0.03 // spare modules as a share of all modules
export const CONTROLLER_PX = 2_300_000 // pixels one sending controller drives
export const W_TO_BTU = 3.412 // W → BTU/h
export const PERSON_MM = 1830 // scale figure height
export const MAX_WALLS = 8
const EPS_MM = 0.5

const PRESET_PX: Record<Exclude<ResolutionPreset, 'none'>, Size> = {
  FHD: { w: 1920, h: 1080 },
  UHD: { w: 3840, h: 2160 },
}

export const wallLabel = (w: Pick<Wall, 'name'>) => w.name.trim() || 'Untitled wall'

/** Screen start along one axis: the offset kept inside the wall, or centered when unset or too big to fit. */
const place = (offset: number | undefined, wall: number, screen: number) =>
  offset == null || screen > wall ? (wall - screen) / 2 : Math.min(Math.max(offset, 0), wall - screen)

/** Keep only the larger move since `start`: the other axis stays where the drag began (Shift-drag). */
export function lockAxis(pos: Point, start: Point): Point {
  return Math.abs(pos.x - start.x) >= Math.abs(pos.y - start.y) ? { x: pos.x, y: start.y } : { x: start.x, y: pos.y }
}

/**
 * Snap a dragged screen position to the wall's left/top edge, center, or right/bottom edge.
 * `guide` is the wall line (mm) the screen snapped to on that axis, or null.
 */
export function snapPosition(pos: Point, screen: Size, wall: Size, threshold: number) {
  const axis = (p: number, s: number, w: number) => {
    if (s <= w) {
      for (const [start, line] of [[0, 0], [(w - s) / 2, w / 2], [w - s, w]] as const) {
        if (Math.abs(p - start) <= threshold) return { p: start, guide: line as number | null }
      }
    }
    return { p, guide: null as number | null }
  }
  const x = axis(pos.x, screen.w, wall.w)
  const y = axis(pos.y, screen.h, wall.h)
  return { pos: { x: x.p, y: y.p }, guide: { x: x.guide, y: y.guide } }
}

/** The module as mounted: turned 90° swaps width and height, in mm and in pixels. */
export const orient = (m: LedModel, rotated?: boolean): LedModel =>
  rotated ? { ...m, cabinetMm: { w: m.cabinetMm.h, h: m.cabinetMm.w }, cabinetPx: { w: m.cabinetPx.h, h: m.cabinetPx.w } } : m

export function calcWall(model: LedModel, cols: number, rows: number, wallMm: Size, offsetMm?: Point) {
  const screenMm = { w: cols * model.cabinetMm.w, h: rows * model.cabinetMm.h }
  const resolution = { w: cols * model.cabinetPx.w, h: rows * model.cabinetPx.h }
  const cabinets = cols * rows
  const per = (n?: number) => (n == null ? null : cabinets * n)
  const powerMaxW = per(model.powerMaxW)
  const powerAvgW = per(model.powerAvgW)
  return {
    screenMm,
    marginMm: { x: place(offsetMm?.x, wallMm.w, screenMm.w), y: place(offsetMm?.y, wallMm.h, screenMm.h) }, // left / top gap
    fitsWall: screenMm.w <= wallMm.w + EPS_MM && screenMm.h <= wallMm.h + EPS_MM,
    areaM2: (screenMm.w * screenMm.h) / 1e6,
    diagonalInch: Math.hypot(screenMm.w, screenMm.h) / 25.4,
    resolution,
    cabinets,
    spareModules: Math.max(1, Math.ceil(cabinets * model.modulesPerCabinet * SPARE_RATIO)),
    controllers: Math.max(1, Math.ceil((resolution.w * resolution.h) / CONTROLLER_PX)),
    powerMaxW,
    powerAvgW,
    heatMaxBtu: powerMaxW == null ? null : powerMaxW * W_TO_BTU,
    heatAvgBtu: powerAvgW == null ? null : powerAvgW * W_TO_BTU,
    weightKg: per(model.weightKg),
  }
}

export type WallResult = ReturnType<typeof calcWall>

/** Most modules that fit inside the wall. */
export function fitToWall(model: LedModel, wallMm: Size) {
  return {
    cols: Math.max(1, Math.floor(wallMm.w / model.cabinetMm.w)),
    rows: Math.max(1, Math.floor(wallMm.h / model.cabinetMm.h)),
  }
}

/** Whole modules along each axis that land nearest the target size (a little over or under). */
export function closestFit(cabinetMm: Size, targetMm: Size) {
  return {
    cols: Math.max(1, Math.round(targetMm.w / cabinetMm.w)),
    rows: Math.max(1, Math.round(targetMm.h / cabinetMm.h)),
  }
}

/** Screen minus target, mm per axis: positive is over, negative is short. */
export const deviation = (screenMm: Size, targetMm: Size): Size => ({ w: screenMm.w - targetMm.w, h: screenMm.h - targetMm.h })

/**
 * Closest fit to the target for each module size in the catalog. Within a size it keeps the
 * pitch nearest the current model, so switching size does not jump to a very different pitch.
 * Non-square modules are offered both ways round (landscape and turned 90°).
 */
export function sizeOptions(models: LedModel[], current: LedModel, targetMm: Size) {
  const bySize = new Map<string, LedModel>()
  for (const m of models) {
    const key = `${m.cabinetMm.w}x${m.cabinetMm.h}`
    const best = bySize.get(key)
    if (!best || Math.abs(m.pitchMm - current.pitchMm) < Math.abs(best.pitchMm - current.pitchMm)) bySize.set(key, m)
  }
  return [...bySize.values()].flatMap((base) =>
    (base.cabinetMm.w === base.cabinetMm.h ? [false] : [false, true]).map((rotated) => {
      const model = orient(base, rotated)
      const fit = closestFit(model.cabinetMm, targetMm)
      const screenMm = { w: fit.cols * model.cabinetMm.w, h: fit.rows * model.cabinetMm.h }
      return { model, rotated, ...fit, screenMm, deviationMm: deviation(screenMm, targetMm) }
    }),
  )
}

/** Signed difference in mm: "+30 mm", "−70 mm". */
export function formatDelta(mm: number) {
  const v = Math.round(mm)
  return v === 0 ? '0 mm' : `${v > 0 ? '+' : '−'}${formatNumber(Math.abs(v))} mm`
}

/** Fewest modules that reach the preset resolution. */
export function colsRowsForResolution(model: LedModel, preset: Exclude<ResolutionPreset, 'none'>) {
  const px = PRESET_PX[preset]
  return { cols: Math.ceil(px.w / model.cabinetPx.w), rows: Math.ceil(px.h / model.cabinetPx.h) }
}

/**
 * Apply a patch to a wall. Switching the wall setup moves it to the first model made for that setup;
 * changing the model under an active FHD/UHD preset keeps the resolution target.
 */
export function patchWall(wall: Wall, patch: Partial<Wall>, models: LedModel[]): Wall {
  const byId = (id: string) => models.find((m) => m.id === id) ?? models[0]
  const next: Wall = { ...wall, ...patch }
  if (patch.environment !== undefined && byId(next.modelId).environment !== next.environment) {
    const first = models.find((m) => m.environment === next.environment)
    if (first) next.modelId = first.id
  }
  const moduleChanged = next.modelId !== wall.modelId || !!next.rotated !== !!wall.rotated
  if (moduleChanged && patch.cols === undefined && patch.rows === undefined && next.preset !== 'none') {
    Object.assign(next, colsRowsForResolution(orient(byId(next.modelId), next.rotated), next.preset))
  }
  return next
}

/** mm → m, rounded to cm, for inputs. */
export const toM = (mm: number) => +(mm / 1000).toFixed(2)

export function formatLength(mm: number) {
  return `${(mm / 1000).toFixed(2)} m`
}

export function formatNumber(n: number | null | undefined, digits = 0) {
  if (n == null) return '—'
  return n.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits })
}

/** Number with a unit; just "—" when the value is unknown. */
export function withUnit(n: number | null | undefined, unit: string, digits = 0) {
  return n == null ? '—' : `${formatNumber(n, digits)} ${unit}`
}
