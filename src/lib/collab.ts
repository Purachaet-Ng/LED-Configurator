import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { createClient, type RealtimeChannel } from '@supabase/supabase-js'
import type { LedModel, Point, Wall } from './led'
import { applyOps, diffWalls, readFull, wireWall, type WallOp } from './collab-sync'
import { loadRoom, saveRoom } from './room-store'

const URL = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
export const COLLAB_AVAILABLE = Boolean(URL && KEY)

export const ROOM_PREFIX = '#room='
// Realtime drops broadcasts above `eventsPerSecond` (default 10); a drag plus cursors goes over that.
const supabase = COLLAB_AVAILABLE ? createClient(URL!, KEY!, { realtime: { params: { eventsPerSecond: 40 } } }) : null

export const newRoomId = () => crypto.randomUUID().replace(/-/g, '').slice(0, 10)
/** Room id from `#room=<id>`; a plan may follow as `#room=<id>&s=<plan>` (see `planFromHash`). */
export const roomFromHash = (hash: string) => /^#room=([a-z0-9]{6,32})(?:&s=[\w-]*)?$/.exec(hash)?.[1] ?? null

/** A room id from a pasted link (`…#room=abc123`) or the bare id; null when it is neither. */
export function parseRoom(text: string): string | null {
  const t = text.trim()
  const id = /#room=([A-Za-z0-9]{6,32})(?:&s=[\w-]*)?\s*$/.exec(t)?.[1] ?? (/^[A-Za-z0-9]{6,32}$/.test(t) ? t : null)
  return id ? id.toLowerCase() : null
}

/** One theme chart color per person. Full class names so Tailwind keeps them. */
export const PEOPLE_COLORS = [
  { dot: 'bg-chart-1', ring: 'ring-chart-1', fill: 'fill-chart-1', text: 'text-chart-1' },
  { dot: 'bg-chart-2', ring: 'ring-chart-2', fill: 'fill-chart-2', text: 'text-chart-2' },
  { dot: 'bg-chart-3', ring: 'ring-chart-3', fill: 'fill-chart-3', text: 'text-chart-3' },
  { dot: 'bg-chart-4', ring: 'ring-chart-4', fill: 'fill-chart-4', text: 'text-chart-4' },
  { dot: 'bg-chart-5', ring: 'ring-chart-5', fill: 'fill-chart-5', text: 'text-chart-5' },
] as const

export interface Person { id: string; name: string; color: number; wallId: string | null }
export interface Cursor { id: string; wallId: string; x: number; y: number; at: number }

const NAME_KEY = 'led-collab-name'
const CURSOR_MS = 50 // at most 20 cursor updates a second
const OPS_MS = 70 // at most ~14 edit messages a second; a drag sends its latest position, not every pixel
const CURSOR_STALE_MS = 5000
const SAVE_MS = 1500 // a room is saved at most this often while people edit

function me() {
  let name = ''
  try {
    name = localStorage.getItem(NAME_KEY) ?? ''
    if (!name) localStorage.setItem(NAME_KEY, (name = `Guest ${100 + Math.floor(Math.random() * 900)}`))
  } catch {
    name = `Guest ${100 + Math.floor(Math.random() * 900)}`
  }
  return { id: crypto.randomUUID(), name, color: Math.floor(Math.random() * PEOPLE_COLORS.length) }
}

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')

/**
 * Live co-editing of the walls through Supabase Realtime (Broadcast + Presence). The latest walls are also saved (see room-store.ts), so a room opens as it was left.
 * Edits travel as per-field changes, so people editing different walls or fields never overwrite each other;
 * the same field edited at once goes to whoever's change arrives last. Uploaded files stay on the device that added them.
 */
export function useCollab(walls: Wall[], setWalls: Dispatch<SetStateAction<Wall[]>>, models: LedModel[], selectedId: string) {
  const [room, setRoom] = useState<string | null>(() => roomFromHash(location.hash))
  const [people, setPeople] = useState<Person[]>([])
  const [cursors, setCursors] = useState<Record<string, Cursor>>({})
  const [self] = useState(me)
  const channel = useRef<RealtimeChannel | null>(null)
  const synced = useRef(false)
  const [syncedRoom, setSyncedRoom] = useState<string | null>(null) // `synced`, as state so the send effect runs once it flips
  const wallsRef = useRef(walls)
  useEffect(() => {
    wallsRef.current = walls
  }, [walls])
  const shared = useRef(walls) // what everyone else knows: local edits are diffed against this
  const selectedRef = useRef(selectedId)
  const lastCursor = useRef(0)

  useEffect(() => {
    selectedRef.current = selectedId
    const ch = channel.current
    if (ch) void ch.track({ ...self, wallId: selectedId })
  }, [selectedId, self])

  useEffect(() => {
    if (!supabase || !room) return
    const { id } = self
    synced.current = false
    let cancelled = false
    shared.current = wallsRef.current
    const markSynced = () => {
      synced.current = true
      setSyncedRoom(room)
    }
    const ch = supabase.channel(`led:${room}`, { config: { broadcast: { self: false }, presence: { key: id } } })
    channel.current = ch
    ch.on('broadcast', { event: 'ops' }, ({ payload }) => {
      const ops = (payload as { ops?: unknown })?.ops
      shared.current = applyOps(shared.current, ops, models)
      wallsRef.current = applyOps(wallsRef.current, ops, models) // so a pending send never diffs against a state older than `shared`
      setWalls((cur) => applyOps(cur, ops, models))
    })
      .on('broadcast', { event: 'full' }, ({ payload }) => {
        if (synced.current) return // already joined: only ops from now on
        const next = readFull((payload as { walls?: unknown })?.walls, models)
        if (!next) return
        markSynced()
        shared.current = next
        setWalls(next)
      })
      .on('broadcast', { event: 'hello' }, () => {
        if (synced.current) void ch.send({ type: 'broadcast', event: 'full', payload: { walls: shared.current.map(wireWall) } })
      })
      .on('broadcast', { event: 'cursor' }, ({ payload }) => {
        const p = payload as { id?: unknown; wallId?: unknown; x?: unknown; y?: unknown }
        const cid = text(p?.id, 40)
        if (!cid || cid === id) return
        if (typeof p.x !== 'number' || typeof p.y !== 'number' || !Number.isFinite(p.x) || !Number.isFinite(p.y)) {
          return setCursors((c) => (cid in c ? Object.fromEntries(Object.entries(c).filter(([k]) => k !== cid)) : c))
        }
        setCursors((c) => ({ ...c, [cid]: { id: cid, wallId: text(p.wallId, 24), x: p.x as number, y: p.y as number, at: Date.now() } }))
      })
      .on('presence', { event: 'sync' }, () => {
        const state = ch.presenceState<Partial<Person>>()
        const list: Person[] = []
        for (const [key, metas] of Object.entries(state)) {
          const m = metas.at(-1)
          if (key === id || !m) continue
          list.push({
            id: key,
            name: text(m.name, 24) || 'Guest',
            color: Math.abs(Math.round(Number(m.color)) || 0) % PEOPLE_COLORS.length,
            wallId: typeof m.wallId === 'string' ? m.wallId.slice(0, 24) : null,
          })
        }
        setPeople(list)
        setCursors((c) => Object.fromEntries(Object.entries(c).filter(([k]) => list.some((p) => p.id === k))))
      })
      .subscribe(async (status) => {
        if (status !== 'SUBSCRIBED') return
        await ch.track({ ...self, wallId: selectedRef.current })
        void ch.send({ type: 'broadcast', event: 'hello', payload: {} })
        // Nobody answered: restore the saved room, or start it with what this tab has.
        setTimeout(async () => {
          if (synced.current) return
          const saved = await loadRoom(supabase, room, models)
          if (synced.current || cancelled) return
          markSynced()
          if (saved) {
            shared.current = saved
            wallsRef.current = saved
            setWalls(saved)
          } else void saveRoom(supabase, room, shared.current)
        }, 1500)
      })
    const sweep = setInterval(() => {
      const cutoff = Date.now() - CURSOR_STALE_MS
      setCursors((c) => (Object.values(c).some((x) => x.at < cutoff) ? Object.fromEntries(Object.entries(c).filter(([, x]) => x.at >= cutoff)) : c))
    }, 2000)
    return () => {
      cancelled = true
      clearInterval(sweep)
      channel.current = null
      void supabase.removeChannel(ch)
      setPeople([])
      setCursors({})
    }
    // `walls` only seeds `shared` when joining; later changes go through the diff below.
  }, [room, models, setWalls, self])

  // Send what changed since the last shared state. A state that just arrived from a peer is already in `shared`.
  // Sends are spaced OPS_MS apart; the diff is taken when one goes out, so edits in between merge into one message.
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const saveSoon = () => {
    if (!supabase || !room || saveTimer.current) return
    saveTimer.current = setTimeout(() => {
      saveTimer.current = null
      void saveRoom(supabase, room, shared.current)
    }, SAVE_MS)
  }
  const lastSend = useRef(0)
  const sendTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    if (!room || !synced.current || !channel.current) {
      if (!room) shared.current = walls
      return
    }
    const flush = () => {
      sendTimer.current = null
      const ch = channel.current
      if (!ch || !synced.current) return
      const ops: WallOp[] = diffWalls(shared.current, wallsRef.current)
      if (!ops.length) return
      shared.current = applyOps(shared.current, ops, models)
      lastSend.current = performance.now()
      void ch.send({ type: 'broadcast', event: 'ops', payload: { ops } })
      saveSoon()
    }
    const wait = OPS_MS - (performance.now() - lastSend.current)
    if (wait <= 0) flush()
    else if (!sendTimer.current) sendTimer.current = setTimeout(flush, wait)
  }, [walls, room, models, syncedRoom])
  useEffect(
    () => () => {
      if (sendTimer.current) clearTimeout(sendTimer.current)
      sendTimer.current = null
      if (saveTimer.current && supabase && room) void saveRoom(supabase, room, shared.current) // leaving: save the pending edit now
      if (saveTimer.current) clearTimeout(saveTimer.current)
      saveTimer.current = null
    },
    [room],
  )

  /** Tell others where the pointer is on the wall, in mm from its top-left corner; null when it leaves. */
  const sendCursor = useCallback((p: Point | null) => {
    const ch = channel.current
    if (!ch) return
    const now = performance.now()
    if (p && now - lastCursor.current < CURSOR_MS) return
    lastCursor.current = now
    void ch.send({
      type: 'broadcast',
      event: 'cursor',
      payload: { id: self.id, wallId: selectedRef.current, x: p ? Math.round(p.x) : null, y: p ? Math.round(p.y) : null },
    })
  }, [self.id])

  const start = useCallback(() => {
    const id = roomFromHash(location.hash) ?? newRoomId()
    history.replaceState(null, '', `${location.pathname}${location.search}${ROOM_PREFIX}${id}`)
    setRoom(id)
  }, [])

  /** Join the room in a pasted link or id. False when the text is not one. */
  const join = useCallback((text: string) => {
    const id = parseRoom(text)
    if (!id) return false
    history.replaceState(null, '', `${location.pathname}${location.search}${ROOM_PREFIX}${id}`)
    setRoom(id)
    return true
  }, [])

  const leave = useCallback(() => {
    history.replaceState(null, '', location.pathname + location.search)
    setRoom(null)
  }, [])

  return { room, peers: people.length, people, cursors, me: self, sendCursor, start, join, leave }
}
