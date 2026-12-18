import { closestFit, orient, sizeOptions, type Environment, type LedModel, type Size, type Wall } from './led'

/** Query keys a link can set; stripped from the address bar after load. */
export const URL_PARAM_KEYS = ['wall', 'screen', 'unit', 'env', 'model', 'name'] as const

const MIN_MM = 100
const MAX_MM = 100_000
const UNIT_MM: Record<string, number> = { m: 1000, cm: 10, mm: 1 }

/** "5x5", "5 x 3.5", "5×3" or "5,3" → [5, 3]; null when it is not two positive numbers. */
function pair(text: string | null): [number, number] | null {
  const m = /^\s*(\d+(?:\.\d+)?)\s*(?:x|×|\*|,)\s*(\d+(?:\.\d+)?)\s*$/i.exec(text ?? '')
  if (!m) return null
  const a = Number(m[1])
  const b = Number(m[2])
  return a > 0 && b > 0 ? [a, b] : null
}

const toSize = (p: [number, number], mmPerUnit: number): Size => ({ w: p[0] * mmPerUnit, h: p[1] * mmPerUnit })
const inRange = (s: Size) => s.w >= MIN_MM && s.w <= MAX_MM && s.h >= MIN_MM && s.h <= MAX_MM

export interface UrlParamsResult {
  walls: Wall[] | null
  /** Short notes on values that were ignored or adjusted, for the console. */
  warnings: string[]
}

/**
 * Build one wall from a link such as `?wall=5x5&screen=2x3` (meters, width × height).
 * Optional: `unit=m|cm|mm`, `env=indoor|outdoor`, `model=<catalog id>`, `name=<text>`.
 * Without a valid `wall` nothing is built. A bad `screen` is ignored and the wall opens with the default screen.
 */
export function wallFromParams(search: string, models: LedModel[]): UrlParamsResult {
  const q = new URLSearchParams(search)
  const warnings: string[] = []
  if (!q.has('wall') && !q.has('screen')) return { walls: null, warnings }

  const unit = q.get('unit')?.toLowerCase() ?? 'm'
  const mmPerUnit = UNIT_MM[unit]
  if (!mmPerUnit) warnings.push(`unit "${unit}" ignored (use m, cm or mm)`)
  const k = mmPerUnit ?? 1000

  const wallPair = pair(q.get('wall'))
  const wallMm = wallPair ? toSize(wallPair, k) : null
  if (!wallMm || !inRange(wallMm)) return { walls: null, warnings: [...warnings, 'wall missing or out of range (0.1–100 m)'] }

  const envRaw = q.get('env')?.toLowerCase()
  const env: Environment | undefined = envRaw === 'indoor' || envRaw === 'outdoor' ? envRaw : undefined
  if (envRaw && !env) warnings.push(`env "${envRaw}" ignored`)
  const pool = env && models.some((m) => m.environment === env) ? models.filter((m) => m.environment === env) : models
  const wanted = pool.find((m) => m.id === q.get('model'))
  if (q.get('model') && !wanted) warnings.push(`model "${q.get('model')}" not in catalog`)
  const base = wanted ?? pool[0]

  const wall: Wall = {
    id: 'w0',
    name: (q.get('name') ?? '').trim().slice(0, 40) || 'Wall 1',
    environment: base.environment,
    wallMm,
    modelId: base.id,
    cols: 1,
    rows: 1,
    preset: 'none',
    content: 'sample',
  }

  const screenPair = pair(q.get('screen'))
  const targetMm = screenPair ? toSize(screenPair, k) : null
  if (q.has('screen') && (!targetMm || !inRange(targetMm))) {
    warnings.push('screen missing or out of range, using the default screen')
  } else if (targetMm) {
    // With a fixed model keep it (landscape or turned, whichever is closer); otherwise pick the best size in the pool.
    const options = wanted
      ? [false, true].map((rotated) => {
          const model = orient(wanted, rotated)
          const fit = closestFit(model.cabinetMm, targetMm)
          const screenMm = { w: fit.cols * model.cabinetMm.w, h: fit.rows * model.cabinetMm.h }
          return { model: wanted, rotated, ...fit, screenMm }
        })
      : sizeOptions(pool, base, targetMm)
    const miss = (o: { screenMm: Size }) => Math.abs(o.screenMm.w - targetMm.w) + Math.abs(o.screenMm.h - targetMm.h)
    const fits = (o: { screenMm: Size }) => o.screenMm.w <= wallMm.w + 0.5 && o.screenMm.h <= wallMm.h + 0.5
    const best = [...options].sort((a, b) => Number(!fits(a)) - Number(!fits(b)) || miss(a) - miss(b))[0]
    if (!fits(best)) warnings.push('screen is larger than the wall')
    Object.assign(wall, {
      modelId: ('id' in best.model ? best.model.id : base.id),
      environment: best.model.environment,
      cols: best.cols,
      rows: best.rows,
      rotated: best.rotated || undefined,
      targetMm,
    })
  }
  return { walls: [wall], warnings }
}
