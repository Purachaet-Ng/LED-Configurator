// Server side only: joins a collaboration room over Supabase Realtime like a browser tab, reads the live walls, sends the edit.
import { createClient } from '@supabase/supabase-js'
import { applyOps, diffWalls, readFull } from './collab-sync.js'
import type { LedModel, Wall } from './led.js'

const WAIT_MS = 3000

export class RoomEmptyError extends Error {}

export async function editRoom(
  room: string,
  models: LedModel[],
  edit: (current: Wall[]) => { walls: Wall[]; wallId: string },
  url: string | undefined,
  key: string | undefined,
) {
  if (!url || !key) throw new Error('Live rooms are not set up on this server (Supabase variables missing).')
  const client = createClient(url, key)
  const id = `ai-${Math.random().toString(36).slice(2, 10)}`
  const ch = client.channel(`led:${room}`, { config: { broadcast: { self: false, ack: true }, presence: { key: id } } })
  let current: Wall[] | null = null
  ch.on('broadcast', { event: 'full' }, ({ payload }) => {
    current ??= readFull((payload as { walls?: unknown })?.walls, models)
  })
  try {
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Could not reach the room.')), 6000)
      ch.subscribe((status) => {
        if (status === 'SUBSCRIBED') (clearTimeout(t), resolve())
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') (clearTimeout(t), reject(new Error('Could not reach the room.')))
      })
    })
    await ch.send({ type: 'broadcast', event: 'hello', payload: {} })
    for (let waited = 0; !current && waited < WAIT_MS; waited += 100) await new Promise((r) => setTimeout(r, 100))
    if (!current) throw new RoomEmptyError('Nobody is in this room right now, so there is no live plan to change.')
    const before: Wall[] = current
    const { walls, wallId } = edit(before)
    const ops = diffWalls(before, walls)
    if (ops.length) {
      await ch.track({ id, name: 'AI assistant', color: 0, wallId })
      const res = await ch.send({ type: 'broadcast', event: 'ops', payload: { ops } })
      if (res !== 'ok') throw new Error('The room did not accept the change.')
    }
    return { before, after: applyOps(before, ops, models), changed: ops.length > 0 }
  } finally {
    await client.removeChannel(ch)
  }
}
