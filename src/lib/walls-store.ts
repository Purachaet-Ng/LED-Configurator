import catalog from '@/data/models.json'
import type { LedModel, Wall } from './led'
import { decodeState } from './share'

export const models = catalog as LedModel[]
export const byId = (id: string) => models.find((m) => m.id === id) ?? models[0]

export const FIRST_WALL: Wall = {
  id: 'w0',
  name: 'Wall 1',
  environment: 'indoor',
  wallMm: { w: 5000, h: 3000 },
  modelId: models[0].id,
  cols: 1,
  rows: 1,
  preset: 'none',
  content: 'sample',
}

export const STORE_KEY = 'led-configurator'
export const SHARE_PREFIX = '#s='

/** A share link wins, then the copy this browser saved last time, then a fresh wall (`fresh`: first visit). */
export function loadInitial(): { walls: Wall[]; fresh: boolean } {
  const fromLink = location.hash.startsWith(SHARE_PREFIX) ? decodeState(location.hash.slice(SHARE_PREFIX.length), models) : null
  let fromStore: Wall[] | null = null
  try {
    fromStore = decodeState(localStorage.getItem(STORE_KEY) ?? '', models)
  } catch {
    // storage blocked: start fresh
  }
  const walls = fromLink ?? fromStore
  return walls ? { walls, fresh: false } : { walls: [FIRST_WALL], fresh: true }
}
