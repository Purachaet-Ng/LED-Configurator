import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { mergeItems, liveItems, type BoardItem, type Items } from './board'
import { PEOPLE_COLORS, supabase, type Person } from './collab'

const SEND_MS = 80 // batch edits (a drag makes many) into at most ~12 messages a second
const CURSOR_MS = 50
const CURSOR_STALE_MS = 5000
const storeKey = (room: string | null) => `led-board:${room ?? 'solo'}`

export interface BoardCursor { id: string; x: number; y: number; at: number }
export interface Self { id: string; name: string; color: number }

const load = (room: string | null): Items => {
  try {
    return mergeItems({}, Object.values(JSON.parse(localStorage.getItem(storeKey(room)) ?? '{}')))
  } catch {
    return {}
  }
}

/**
 * The board's own items (wall positions, photos, comments) plus who is here and where their pointers are.
 * Without a room they live in this browser only. In a room, every change goes to everyone through Supabase
 * Realtime Broadcast (last write wins per item); a newcomer asks "hello" and the others send what they have.
 */
export function useBoard(room: string | null, self: Self) {
  const [state, setState] = useState<{ room: string | null; items: Items }>(() => ({ room, items: load(room) }))
  // Switching rooms swaps the board for the one saved for that room (during render, so no flash of the old one).
  if (state.room !== room) setState({ room, items: load(room) })
  const items = state.room === room ? state.items : load(room)
  const itemsRef = useRef(items)
  useEffect(() => {
    itemsRef.current = items
  }, [items])

  const [people, setPeople] = useState<Person[]>([])
  const [cursors, setCursors] = useState<Record<string, BoardCursor>>({})
  const channel = useRef<RealtimeChannel | null>(null)
  const queue = useRef<Map<string, BoardItem>>(new Map())
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastCursor = useRef(0)

  useEffect(() => {
    try {
      localStorage.setItem(storeKey(room), JSON.stringify(items))
    } catch {
      // storage full or blocked: the room still has it
    }
  }, [items, room])

  useEffect(() => {
    const sb = supabase
    if (!sb || !room) return
    const ch = sb.channel(`ledboard:${room}`, { config: { broadcast: { self: false }, presence: { key: self.id } } })
    channel.current = ch
    ch.on('broadcast', { event: 'items' }, ({ payload }) => {
      const incoming = (payload as { items?: unknown })?.items
      setState((s) => ({ ...s, items: mergeItems(s.items, incoming) }))
    })
      .on('broadcast', { event: 'hello' }, () => {
        // One item per message: a photo alone can be 200 KB.
        for (const item of Object.values(itemsRef.current)) void ch.send({ type: 'broadcast', event: 'items', payload: { items: [item] } })
      })
      .on('broadcast', { event: 'cursor' }, ({ payload }) => {
        const p = payload as { id?: unknown; x?: unknown; y?: unknown }
        const id = typeof p?.id === 'string' ? p.id.slice(0, 40) : ''
        if (!id || id === self.id) return
        if (typeof p.x !== 'number' || typeof p.y !== 'number' || !Number.isFinite(p.x) || !Number.isFinite(p.y)) {
          return setCursors((c) => Object.fromEntries(Object.entries(c).filter(([k]) => k !== id)))
        }
        setCursors((c) => ({ ...c, [id]: { id, x: p.x as number, y: p.y as number, at: Date.now() } }))
      })
      .on('presence', { event: 'sync' }, () => {
        const list: Person[] = []
        for (const [key, metas] of Object.entries(ch.presenceState<Partial<Person>>())) {
          const m = metas.at(-1)
          if (key === self.id || !m) continue
          list.push({
            id: key,
            name: (typeof m.name === 'string' ? m.name.slice(0, 24) : '') || 'Guest',
            color: Math.abs(Math.round(Number(m.color)) || 0) % PEOPLE_COLORS.length,
            wallId: null,
          })
        }
        setPeople(list)
        setCursors((c) => Object.fromEntries(Object.entries(c).filter(([k]) => list.some((p) => p.id === k))))
      })
      .subscribe(async (status) => {
        if (status !== 'SUBSCRIBED') return
        await ch.track({ ...self, wallId: null })
        void ch.send({ type: 'broadcast', event: 'hello', payload: {} })
      })
    const sweep = setInterval(() => {
      const cutoff = Date.now() - CURSOR_STALE_MS
      setCursors((c) => (Object.values(c).some((x) => x.at < cutoff) ? Object.fromEntries(Object.entries(c).filter(([, x]) => x.at >= cutoff)) : c))
    }, 2000)
    return () => {
      clearInterval(sweep)
      if (timer.current) clearTimeout(timer.current)
      timer.current = null
      queue.current.clear()
      channel.current = null
      void sb.removeChannel(ch)
      setPeople([])
      setCursors({})
    }
  }, [room, self])

  const flush = useCallback(() => {
    timer.current = null
    const batch = [...queue.current.values()]
    queue.current.clear()
    const ch = channel.current
    // Photos go one per message; everything else is small and travels together.
    if (ch) for (const item of batch) void ch.send({ type: 'broadcast', event: 'items', payload: { items: [item] } })
  }, [])

  /** Add or change items here and for everyone in the room. */
  const put = useCallback((...next: BoardItem[]) => {
    const stamped = next.map((i) => ({ ...i, at: Math.max(Date.now(), (itemsRef.current[i.id]?.at ?? 0) + 1) }))
    setState((s) => ({ ...s, items: mergeItems(s.items, stamped) }))
    for (const i of stamped) queue.current.set(i.id, i)
    if (channel.current && !timer.current) timer.current = setTimeout(flush, SEND_MS)
  }, [flush])

  /** Remove an item here and for everyone in the room. */
  const remove = useCallback((...ids: string[]) => {
    const gone = ids.map((id) => ({ id, at: Math.max(Date.now(), (itemsRef.current[id]?.at ?? 0) + 1), del: true, kind: 'pos', x: 0, y: 0 }) as BoardItem)
    setState((s) => ({ ...s, items: mergeItems(s.items, gone) }))
    for (const i of gone) queue.current.set(i.id, i)
    if (channel.current && !timer.current) timer.current = setTimeout(flush, SEND_MS)
  }, [flush])

  /** Tell others where the pointer is, in canvas coordinates; null when it leaves. */
  const sendCursor = useCallback((p: { x: number; y: number } | null) => {
    const ch = channel.current
    if (!ch) return
    const now = performance.now()
    if (p && now - lastCursor.current < CURSOR_MS) return
    lastCursor.current = now
    void ch.send({ type: 'broadcast', event: 'cursor', payload: { id: self.id, x: p ? Math.round(p.x) : null, y: p ? Math.round(p.y) : null } })
  }, [self.id])

  const visible = useMemo(() => (wallIds: string[]) => liveItems(items, wallIds), [items])
  return { items, visible, people, cursors, put, remove, sendCursor, live: Boolean(supabase && room) }
}
