// Saved rooms: the latest walls of a room live in Supabase (table `led_rooms`, reached only through two functions), so a room survives when everyone leaves.
import type { SupabaseClient } from '@supabase/supabase-js'
import type { LedModel, Wall } from './led.js'
import { readFull, wireWall } from './collab-sync.js'

/** The saved walls of a room, or null when it was never saved (or cannot be reached). */
export async function loadRoom(client: SupabaseClient, room: string, models: LedModel[]): Promise<Wall[] | null> {
  try {
    const { data, error } = await client.rpc('get_led_room', { p_id: room })
    return error ? null : readFull(data, models)
  } catch {
    return null
  }
}

/** Save the room's walls. Best effort: a failed save never blocks editing. */
export async function saveRoom(client: SupabaseClient, room: string, walls: Wall[]): Promise<boolean> {
  try {
    const { error } = await client.rpc('save_led_room', { p_id: room, p_walls: walls.map(wireWall) })
    return !error
  } catch {
    return false
  }
}
