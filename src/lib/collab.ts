import { useCallback, useEffect, useRef, useState } from 'react'
import { createClient, type RealtimeChannel } from '@supabase/supabase-js'
import type { LedModel, Wall } from './led'
import { decodeState, encodeState } from './share'

const URL = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
export const COLLAB_AVAILABLE = Boolean(URL && KEY)

export const ROOM_PREFIX = '#room='
const supabase = COLLAB_AVAILABLE ? createClient(URL!, KEY!) : null

export const newRoomId = () => crypto.randomUUID().replace(/-/g, '').slice(0, 10)
export const roomFromHash = (hash: string) => (hash.startsWith(ROOM_PREFIX) && /^[a-z0-9]{6,32}$/.test(hash.slice(ROOM_PREFIX.length)) ? hash.slice(ROOM_PREFIX.length) : null)

/**
 * Live co-editing of the walls through Supabase Realtime (Broadcast + Presence, no database tables).
 * Last write wins on the whole wall list. Uploaded files stay on the device that added them.
 */
export function useCollab(walls: Wall[], setWalls: (w: Wall[]) => void, models: LedModel[]) {
  const [room, setRoom] = useState<string | null>(() => roomFromHash(location.hash))
  const [peers, setPeers] = useState(0)
  const wallsRef = useRef(walls)
  useEffect(() => {
    wallsRef.current = walls
  }, [walls])
  const channel = useRef<RealtimeChannel | null>(null)
  const synced = useRef(false)
  const lastWire = useRef('')

  useEffect(() => {
    if (!supabase || !room) return
    const self = crypto.randomUUID()
    synced.current = false
    const ch = supabase.channel(`led:${room}`, { config: { broadcast: { self: false }, presence: { key: self } } })
    channel.current = ch
    const apply = (wire: string) => {
      const next = decodeState(wire, models)
      if (!next) return
      lastWire.current = wire
      synced.current = true
      const mine = new Map(wallsRef.current.map((w) => [w.id, w.upload]))
      setWalls(next.map((w) => ({ ...w, upload: mine.get(w.id), content: mine.get(w.id) ? 'custom' : w.content })))
    }
    ch.on('broadcast', { event: 'walls' }, ({ payload }) => typeof payload?.wire === 'string' && apply(payload.wire))
      .on('broadcast', { event: 'hello' }, () => {
        if (synced.current) ch.send({ type: 'broadcast', event: 'walls', payload: { wire: encodeState(wallsRef.current) } })
      })
      .on('presence', { event: 'sync' }, () => setPeers(Math.max(0, Object.keys(ch.presenceState()).length - 1)))
      .subscribe(async (status) => {
        if (status !== 'SUBSCRIBED') return
        await ch.track({ at: Date.now() })
        ch.send({ type: 'broadcast', event: 'hello', payload: {} })
        // Nobody answered: this tab starts the room with what it has.
        setTimeout(() => { synced.current = true }, 1500)
      })
    return () => {
      channel.current = null
      void supabase.removeChannel(ch)
      setPeers(0)
    }
  }, [room, models, setWalls])

  // Send local edits. A state that just arrived from a peer is not sent back.
  useEffect(() => {
    if (!room || !synced.current || !channel.current) return
    const wire = encodeState(walls)
    if (wire === lastWire.current) return
    lastWire.current = wire
    void channel.current.send({ type: 'broadcast', event: 'walls', payload: { wire } })
  }, [walls, room])

  const start = useCallback(() => {
    const id = roomFromHash(location.hash) ?? newRoomId()
    history.replaceState(null, '', `${location.pathname}${location.search}${ROOM_PREFIX}${id}`)
    synced.current = true
    setRoom(id)
    return `${location.origin}${location.pathname}${ROOM_PREFIX}${id}`
  }, [])

  const leave = useCallback(() => {
    history.replaceState(null, '', location.pathname + location.search)
    setRoom(null)
  }, [])

  return { room, peers, start, leave }
}
