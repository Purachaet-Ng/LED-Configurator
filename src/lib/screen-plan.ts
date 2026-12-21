import { closestFit, orient, sizeOptions, type Environment, type LedModel, type Size, type Wall } from './led.js'

const MIN_MM = 100
const MAX_MM = 100_000

export interface PlanInput {
  wallMm: Size
  /** Screen size asked for. Left out: the wall opens with the default one-module screen. */
  screenMm?: Size
  environment?: Environment
  /** Catalog id. Left out: the best size in the catalog is chosen. */
  modelId?: string
  /** Keep the pitch of this model when the model is not fixed (a size change should not jump to another pitch). */
  likeModelId?: string
  name?: string
}

export interface Plan {
  wall: Wall
  warnings: string[]
}

const valid = (s: Size) => [s.w, s.h].every((v) => Number.isFinite(v) && v >= MIN_MM && v <= MAX_MM)

/**
 * One wall for a requested wall and screen size. The screen is rounded to whole modules: it prefers
 * options that fit inside the wall, then the smallest total miss. Throws on a wall or screen outside 0.1–100 m.
 */
export function planWall(input: PlanInput, models: LedModel[]): Plan {
  const { wallMm, screenMm: targetMm } = input
  if (!valid(wallMm)) throw new Error('Wall size must be between 0.1 and 100 m on each side.')
  if (targetMm && !valid(targetMm)) throw new Error('Screen size must be between 0.1 and 100 m on each side.')
  const warnings: string[] = []

  const pool = input.environment && models.some((m) => m.environment === input.environment)
    ? models.filter((m) => m.environment === input.environment)
    : models
  const wanted = input.modelId ? models.find((m) => m.id === input.modelId) : undefined
  if (input.modelId && !wanted) throw new Error(`Unknown model "${input.modelId}". Use list_models to see valid ids.`)
  const like = input.likeModelId ? pool.find((m) => m.id === input.likeModelId) : undefined
  const base = wanted ?? like ?? pool[0]

  const wall: Wall = {
    id: 'w0',
    name: (input.name ?? '').trim().slice(0, 40) || 'Wall 1',
    environment: base.environment,
    wallMm,
    modelId: base.id,
    cols: 1,
    rows: 1,
    preset: 'none',
    content: 'sample',
  }
  if (!targetMm) return { wall, warnings }

  const options = wanted
    ? [false, true].map((rotated) => {
        const model = orient(wanted, rotated)
        const fit = closestFit(model.cabinetMm, targetMm)
        return { model, rotated, ...fit, screenMm: { w: fit.cols * model.cabinetMm.w, h: fit.rows * model.cabinetMm.h } }
      })
    : sizeOptions(pool, base, targetMm)
  const fits = (s: Size) => s.w <= wallMm.w + 0.5 && s.h <= wallMm.h + 0.5
  const miss = (s: Size) => Math.abs(s.w - targetMm.w) + Math.abs(s.h - targetMm.h)
  const best = [...options].sort((a, b) => Number(!fits(a.screenMm)) - Number(!fits(b.screenMm)) || miss(a.screenMm) - miss(b.screenMm))[0]
  if (!fits(best.screenMm)) warnings.push('The screen is larger than the wall.')
  const model = models.find((m) => m.id === best.model.id) ?? base
  return {
    wall: { ...wall, modelId: model.id, environment: model.environment, cols: best.cols, rows: best.rows, rotated: best.rotated || undefined, targetMm },
    warnings,
  }
}
