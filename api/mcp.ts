// Remote MCP server (Streamable HTTP, stateless JSON replies) at /api/mcp.
// Tools: plan_led_screen (builds a configurator link) and list_models.
import type { IncomingMessage, ServerResponse } from 'node:http'
import catalog from '../src/data/models.json' with { type: 'json' }
import { calcWall, orient, type Environment, type LedModel } from '../src/lib/led.js'
import { encodeState } from '../src/lib/share.js'
import { randomBytes } from 'node:crypto'
import { planWall } from '../src/lib/screen-plan.js'
import { editRoomWalls, placeScreen, roomIdFrom, type Position, type Spot } from '../src/lib/room-edit.js'
import { editRoom, RoomEmptyError } from '../src/lib/room-client.js'
import { saveRoom } from '../src/lib/room-store.js'
import { createClient } from '@supabase/supabase-js'

const models = catalog as LedModel[]
const PROTOCOL = '2025-03-26'

const num = { type: 'number', exclusiveMinimum: 0 }
const TOOLS = [
  {
    name: 'plan_led_screen',
    description:
      'Plan an LED video wall screen. Returns `url` (opens the plan in the LED configurator for one person) and `room_url` (a new live collaboration room that opens with the plan: share it so several people edit together; give the user room_url when they want to work with others). Give the wall size and the screen size wanted (meters by default). Optionally place the screen on the wall with position_x / position_y (distance from left/top) or align_x / align_y (left/center/right, top/center/bottom); default: centered. The screen is rounded to whole modules, so the real size can differ slightly: the result says by how much.',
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
        position_x: { type: 'number', minimum: 0, description: 'MOVE THE SCREEN sideways: distance from the wall\'s left edge to the screen\'s left edge, in `unit`. 0 = flush left. Leave out to keep the current place.' },
        position_y: { type: 'number', minimum: 0, description: 'MOVE THE SCREEN up/down: distance from the wall\'s top edge to the screen\'s top edge, in `unit`. 0 = flush top. Leave out to keep the current place.' },
        align_x: { type: 'string', enum: ['left', 'center', 'right'], description: 'MOVE THE SCREEN sideways by name: flush left, centered, or flush right on the wall. Overrides position_x.' },
        align_y: { type: 'string', enum: ['top', 'center', 'bottom'], description: 'MOVE THE SCREEN up/down by name: flush top, centered, or flush bottom on the wall. Overrides position_y.' },
      },
      required: ['wall_width', 'wall_height', 'screen_width', 'screen_height'],
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'update_led_screen',
    description:
      'Change the plan in a live room made by plan_led_screen, so the people in it see the edit right away. Works whether or not anyone has the room open: with nobody in it, the saved room is changed and shows when the link is opened. Give room_id (the room_url or its id) and only what changes: sizes and position not given stay as they are. This tool MOVES THE SCREEN on the wall: use position_x / position_y (distance from the left/top edge) or align_x / align_y (left/center/right, top/center/bottom); moving alone needs no sizes. Set add_wall to add another wall. Returns the new real screen size.',
    inputSchema: {
      type: 'object',
      properties: {
        room_id: { type: 'string', description: 'The room_url from plan_led_screen, or just the id after #room=.' },
        wall: { type: 'string', description: 'Name or id of the wall to change. Default: the first wall.' },
        add_wall: { type: 'boolean', description: 'Add a new wall instead of changing one.' },
        wall_width: num,
        wall_height: num,
        screen_width: num,
        screen_height: num,
        unit: { type: 'string', enum: ['m', 'cm', 'mm'], default: 'm' },
        environment: { type: 'string', enum: ['indoor', 'outdoor'] },
        model_id: { type: 'string' },
        name: { type: 'string', description: 'New wall name.' },
        position_x: { type: 'number', minimum: 0, description: 'MOVE THE SCREEN sideways: distance from the wall\'s left edge to the screen\'s left edge, in `unit`. 0 = flush left. Leave out to keep the current place.' },
        position_y: { type: 'number', minimum: 0, description: 'MOVE THE SCREEN up/down: distance from the wall\'s top edge to the screen\'s top edge, in `unit`. 0 = flush top. Leave out to keep the current place.' },
        align_x: { type: 'string', enum: ['left', 'center', 'right'], description: 'MOVE THE SCREEN sideways by name: flush left, centered, or flush right on the wall. Overrides position_x.' },
        align_y: { type: 'string', enum: ['top', 'center', 'bottom'], description: 'MOVE THE SCREEN up/down by name: flush top, centered, or flush bottom on the wall. Overrides position_y.' },
      },
      required: ['room_id'],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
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

const supa = () => ({ url: process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL, key: process.env.VITE_SUPABASE_ANON_KEY ?? process.env.SUPABASE_ANON_KEY })

function positionFrom(a: Record<string, unknown>, k: number): Position {
  const one = (axis: 'x' | 'y'): Spot | undefined => {
    const name = a[`align_${axis}`]
    const names: Record<string, Spot> = axis === 'x' ? { left: 'start', center: 'center', right: 'end' } : { top: 'start', center: 'center', bottom: 'end' }
    if (name !== undefined) {
      if (typeof name === 'string' && names[name]) return names[name]
      throw new Error(`align_${axis} must be ${axis === 'x' ? 'left, center or right' : 'top, center or bottom'}.`)
    }
    const v = a[`position_${axis}`]
    if (v === undefined) return undefined
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) return v * k
    if (typeof v === 'string' && names[v]) return names[v] // a client that sends the name here still works
    throw new Error(`position_${axis} must be a distance (0 or more) from the ${axis === 'x' ? 'left' : 'top'} edge.`)
  }
  return { x: one('x'), y: one('y') }
}

async function planLedScreen(a: Record<string, unknown>, origin: string) {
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
  const { wall: planned, warnings } = planWall(
    {
      wallMm: { w: n('wall_width'), h: n('wall_height') },
      screenMm: { w: n('screen_width'), h: n('screen_height') },
      environment: env as Environment | undefined,
      modelId: typeof a.model_id === 'string' ? a.model_id : undefined,
      name: typeof a.name === 'string' ? a.name : undefined,
    },
    models,
  )
  const wall = placeScreen(planned, positionFrom(a, k), models)
  const model = orient(models.find((x) => x.id === wall.modelId)!, wall.rotated)
  const r = calcWall(model, wall.cols, wall.rows, wall.wallMm, wall.offsetMm)
  const plan = encodeState([wall])
  const url = `${origin}/#s=${plan}`
  // A room is just an id: people who open the same link edit together live. The link also carries the plan, so the first person in starts the room with it.
  const roomId = randomBytes(5).toString('hex')
  const roomUrl = `${origin}/#room=${roomId}&s=${plan}`
  // Save the room now, so update_led_screen works before anyone opens the link.
  const { url: sUrl, key: sKey } = supa()
  const saved = sUrl && sKey ? await saveRoom(createClient(sUrl, sKey), roomId, [wall]) : false
  const result = {
    url,
    room_url: roomUrl,
    room_saved: saved,
    wall_m: { width: m2(wall.wallMm.w), height: m2(wall.wallMm.h) },
    requested_screen_m: { width: m2(wall.targetMm!.w), height: m2(wall.targetMm!.h) },
    actual_screen_m: { width: m2(r.screenMm.w), height: m2(r.screenMm.h) },
    difference_mm: { width: Math.round(r.screenMm.w - wall.targetMm!.w), height: Math.round(r.screenMm.h - wall.targetMm!.h) },
    screen_position_m: { from_left: m2(r.marginMm.x), from_top: m2(r.marginMm.y) },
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

async function updateLedScreen(a: Record<string, unknown>) {
  const room = roomIdFrom(typeof a.room_id === 'string' ? a.room_id : '')
  if (!room) throw new Error('room_id must be a room link or the id after #room=.')
  const unit = typeof a.unit === 'string' ? a.unit : 'm'
  const k = UNIT_MM[unit]
  if (!k) throw new Error('unit must be m, cm or mm.')
  const opt = (key: string) => {
    const v = a[key]
    if (v === undefined) return undefined
    if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) throw new Error(`${key} must be a positive number.`)
    return v * k
  }
  const env = a.environment
  if (env !== undefined && env !== 'indoor' && env !== 'outdoor') throw new Error('environment must be indoor or outdoor.')
  let warnings: string[] = []
  const { after, changed, live } = await editRoom(room, models, (current) => {
    const r = editRoomWalls(
      current,
      {
        wall: typeof a.wall === 'string' ? a.wall : undefined,
        addWall: a.add_wall === true,
        wallMm: { w: opt('wall_width'), h: opt('wall_height') },
        screenMm: { w: opt('screen_width'), h: opt('screen_height') },
        environment: env as Environment | undefined,
        modelId: typeof a.model_id === 'string' ? a.model_id : undefined,
        name: typeof a.name === 'string' ? a.name : undefined,
        position: positionFrom(a, k),
      },
      models,
    )
    warnings = r.warnings
    return r
  }, supa().url, supa().key)
  const rows = after.map((w) => {
    const model = orient(models.find((x) => x.id === w.modelId)!, w.rotated)
    const r = calcWall(model, w.cols, w.rows, w.wallMm, w.offsetMm)
    return { name: w.name, screen_position_m: { from_left: m2(r.marginMm.x), from_top: m2(r.marginMm.y) }, wall_m: { width: m2(w.wallMm.w), height: m2(w.wallMm.h) }, actual_screen_m: { width: m2(r.screenMm.w), height: m2(r.screenMm.h) }, modules: { columns: w.cols, rows: w.rows }, fits_wall: r.fitsWall }
  })
  const result = { changed, live_room: live, walls: rows, warnings }
  return { content: [{ type: 'text', text: (changed ? (live ? 'Updated the live room and saved it.\n\n' : 'Updated the saved room; people see it when they open the link.\n\n') : 'Nothing changed.\n\n') + JSON.stringify(result, null, 2) }], structuredContent: result }
}

function listModels() {
  const rows = models.map((x) => ({ id: x.id, series: x.series, environment: x.environment, pitch_mm: x.pitchMm, cabinet_mm: x.cabinetMm }))
  return { content: [{ type: 'text', text: JSON.stringify(rows) }], structuredContent: { models: rows } }
}

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> }

async function handle(msg: Rpc, origin: string) {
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
        if (name === 'plan_led_screen') return ok(await planLedScreen(args, origin))
        if (name === 'update_led_screen') return ok(await updateLedScreen(args))
        if (name === 'list_models') return ok(listModels())
        return fail(-32602, `Unknown tool: ${String(name)}`)
      } catch (e) {
        return ok({ isError: true, content: [{ type: 'text', text: e instanceof RoomEmptyError ? `${e.message} Make a new plan with plan_led_screen.` : e instanceof Error ? e.message : 'Invalid input.' }] })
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
  const replies = await Promise.all(msgs.filter((m) => m && m.id !== undefined && m.method).map((m) => handle(m, origin)))
  if (replies.length === 0) return send(202) // notifications only
  return send(200, Array.isArray(body) ? replies : replies[0])
}
