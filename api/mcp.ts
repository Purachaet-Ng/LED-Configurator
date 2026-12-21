// Remote MCP server (Streamable HTTP, stateless JSON replies) at /api/mcp.
// Tools: plan_led_screen (builds a configurator link) and list_models.
import type { IncomingMessage, ServerResponse } from 'node:http'
import catalog from '../src/data/models.json' with { type: 'json' }
import { calcWall, orient, type Environment, type LedModel } from '../src/lib/led.js'
import { encodeState } from '../src/lib/share.js'
import { randomBytes } from 'node:crypto'
import { planWall } from '../src/lib/screen-plan.js'

const models = catalog as LedModel[]
const PROTOCOL = '2025-03-26'

const num = { type: 'number', exclusiveMinimum: 0 }
const TOOLS = [
  {
    name: 'plan_led_screen',
    description:
      'Plan an LED video wall screen. Returns `url` (opens the plan in the LED configurator for one person) and `room_url` (a new live collaboration room that opens with the plan: share it so several people edit together; give the user room_url when they want to work with others). Give the wall size and the screen size wanted (meters by default). The screen is rounded to whole modules, so the real size can differ slightly: the result says by how much.',
    inputSchema: {
      type: 'object',
      properties: {
        wall_width: { ...num, description: 'Wall width.' },
        wall_height: { ...num, description: 'Wall height.' },
        screen_width: { ...num, description: 'Screen width wanted.' },
        screen_height: { ...num, description: 'Screen height wanted.' },
        unit: { type: 'string', enum: ['m', 'cm', 'mm'], default: 'm', description: 'Unit for all four sizes.' },
        environment: { type: 'string', enum: ['indoor', 'outdoor'] },
        model_id: { type: 'string', description: 'Optional catalog id from list_models. Default: best fit.' },
        name: { type: 'string', description: 'Optional wall name, up to 40 characters.' },
      },
      required: ['wall_width', 'wall_height', 'screen_width', 'screen_height'],
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'list_models',
    description: 'List the LED modules in the catalog (id, series, pitch, size, indoor/outdoor).',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
]

const UNIT_MM: Record<string, number> = { m: 1000, cm: 10, mm: 1 }
const m2 = (mm: number) => +(mm / 1000).toFixed(2)

function planLedScreen(a: Record<string, unknown>, origin: string) {
  const unit = typeof a.unit === 'string' ? a.unit : 'm'
  const k = UNIT_MM[unit]
  if (!k) throw new Error('unit must be m, cm or mm.')
  const n = (key: string) => {
    const v = a[key]
    if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) throw new Error(`${key} must be a positive number.`)
    return v * k
  }
  const env = a.environment
  if (env !== undefined && env !== 'indoor' && env !== 'outdoor') throw new Error('environment must be indoor or outdoor.')
  const { wall, warnings } = planWall(
    {
      wallMm: { w: n('wall_width'), h: n('wall_height') },
      screenMm: { w: n('screen_width'), h: n('screen_height') },
      environment: env as Environment | undefined,
      modelId: typeof a.model_id === 'string' ? a.model_id : undefined,
      name: typeof a.name === 'string' ? a.name : undefined,
    },
    models,
  )
  const model = orient(models.find((x) => x.id === wall.modelId)!, wall.rotated)
  const r = calcWall(model, wall.cols, wall.rows, wall.wallMm)
  const plan = encodeState([wall])
  const url = `${origin}/#s=${plan}`
  // A room is just an id: people who open the same link edit together live. The link also carries the plan, so the first person in starts the room with it.
  const roomId = randomBytes(5).toString('hex')
  const roomUrl = `${origin}/#room=${roomId}&s=${plan}`
  const result = {
    url,
    room_url: roomUrl,
    wall_m: { width: m2(wall.wallMm.w), height: m2(wall.wallMm.h) },
    requested_screen_m: { width: m2(wall.targetMm!.w), height: m2(wall.targetMm!.h) },
    actual_screen_m: { width: m2(r.screenMm.w), height: m2(r.screenMm.h) },
    difference_mm: { width: Math.round(r.screenMm.w - wall.targetMm!.w), height: Math.round(r.screenMm.h - wall.targetMm!.h) },
    fits_wall: r.fitsWall,
    module: { id: model.id, series: model.series, pitch_mm: model.pitchMm, environment: model.environment, turned_90deg: !!wall.rotated },
    modules: { columns: wall.cols, rows: wall.rows, total: r.cabinets },
    resolution_px: r.resolution,
    area_m2: +r.areaM2.toFixed(2),
    warnings,
  }
  const text = `Plan (private copy): ${url}\nLive room (everyone with this link edits together): ${roomUrl}\n\n${JSON.stringify(result, null, 2)}`
  return { content: [{ type: 'text', text }], structuredContent: result }
}

function listModels() {
  const rows = models.map((x) => ({ id: x.id, series: x.series, environment: x.environment, pitch_mm: x.pitchMm, cabinet_mm: x.cabinetMm }))
  return { content: [{ type: 'text', text: JSON.stringify(rows) }], structuredContent: { models: rows } }
}

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> }

function handle(msg: Rpc, origin: string) {
  const ok = (result: unknown) => ({ jsonrpc: '2.0', id: msg.id, result })
  const fail = (code: number, message: string) => ({ jsonrpc: '2.0', id: msg.id ?? null, error: { code, message } })
  switch (msg.method) {
    case 'initialize':
      return ok({
        protocolVersion: PROTOCOL,
        capabilities: { tools: {} },
        serverInfo: { name: 'led-configurator', version: '1.0.0' },
        instructions: 'Use plan_led_screen to turn a wall size and a wanted screen size into a link that opens the plan in the LED configurator.',
      })
    case 'ping':
      return ok({})
    case 'tools/list':
      return ok({ tools: TOOLS })
    case 'tools/call': {
      const name = msg.params?.name
      const args = (msg.params?.arguments ?? {}) as Record<string, unknown>
      try {
        if (name === 'plan_led_screen') return ok(planLedScreen(args, origin))
        if (name === 'list_models') return ok(listModels())
        return fail(-32602, `Unknown tool: ${String(name)}`)
      } catch (e) {
        return ok({ isError: true, content: [{ type: 'text', text: e instanceof Error ? e.message : 'Invalid input.' }] })
      }
    }
    default:
      return fail(-32601, `Method not found: ${String(msg.method)}`)
  }
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const c of req) {
    size += (c as Buffer).length
    if (size > 100_000) throw new Error('too large')
    chunks.push(c as Buffer)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const send = (status: number, body?: unknown) => {
    res.statusCode = status
    res.setHeader('access-control-allow-origin', '*')
    res.setHeader('access-control-allow-headers', 'content-type, accept, mcp-session-id, mcp-protocol-version')
    res.setHeader('access-control-allow-methods', 'POST, OPTIONS')
    if (body === undefined) return res.end()
    res.setHeader('content-type', 'application/json')
    res.end(JSON.stringify(body))
  }
  if (req.method === 'OPTIONS') return send(204)
  if (req.method !== 'POST') {
    res.setHeader('allow', 'POST, OPTIONS')
    return send(405, { jsonrpc: '2.0', id: null, error: { code: -32000, message: 'Use POST.' } })
  }
  let body: unknown
  try {
    body = await readBody(req)
  } catch {
    return send(400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })
  }
  const host = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? 'led-configurator.vercel.app')
  const origin = `https://${host}`
  const msgs = (Array.isArray(body) ? body : [body]) as Rpc[]
  const replies = msgs.filter((m) => m && m.id !== undefined && m.method).map((m) => handle(m, origin))
  if (replies.length === 0) return send(202) // notifications only
  return send(200, Array.isArray(body) ? replies : replies[0])
}
