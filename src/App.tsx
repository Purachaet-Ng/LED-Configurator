import { useEffect, useMemo, useState } from 'react'
import catalog from '@/data/models.json'
import { Users } from 'lucide-react'
import { T1Icon } from '@rdthunderthailand/thunderone-theme/icons'
import { AppShell } from '@/components/app-shell'
import { CollabDialog, type Everyone } from '@/components/collab-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ConfigPanel } from '@/components/config-panel'
import { SpecSummary, WallsOverview } from '@/components/spec-summary'
import { WallPreview, type View, type WallItem } from '@/components/wall-preview'
import {
  calcWall, colsRowsForResolution, fitToWall, MAX_WALLS, orient, patchWall, sizeOptions, wallLabel,
  type LedModel, type ResolutionPreset, type Wall,
} from '@/lib/led'
import { decodeState, encodeState } from '@/lib/share'
import { URL_PARAM_KEYS, wallFromParams } from '@/lib/url-params'
import { COLLAB_AVAILABLE, PEOPLE_COLORS, useCollab } from '@/lib/collab'

const models = catalog as LedModel[]
const byId = (id: string) => models.find((m) => m.id === id) ?? models[0]

const FIRST_WALL: Wall = {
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

const STORE_KEY = 'led-configurator'
const SHARE_PREFIX = '#s='

/** A share link wins, then the copy this browser saved last time, then a fresh wall (`fresh`: first visit). */
function loadInitial(): { walls: Wall[]; fresh: boolean } {
  const fromLink = location.hash.startsWith(SHARE_PREFIX) ? decodeState(location.hash.slice(SHARE_PREFIX.length), models) : null
  let fromStore: Wall[] | null = null
  try {
    fromStore = decodeState(localStorage.getItem(STORE_KEY) ?? '', models)
  } catch {
    // storage blocked: start fresh
  }
  // A link built from query parameters (?wall=5x5&screen=2x3) beats this browser's saved copy.
  const { walls: fromParams, warnings } = fromLink ? { walls: null, warnings: [] } : wallFromParams(location.search, models)
  if (warnings.length) console.warn('LED configurator link:', warnings.join('; '))
  const walls = fromLink ?? fromParams ?? fromStore
  return walls ? { walls, fresh: false } : { walls: [FIRST_WALL], fresh: true }
}

export default function App() {
  const [{ walls: start, fresh }] = useState(loadInitial)
  const [walls, setWalls] = useState<Wall[]>(start)
  const [selectedId, setSelectedId] = useState(start[0].id)
  const [showIntro, setShowIntro] = useState(fresh)
  const [copied, setCopied] = useState(false)
  const [view, setView] = useState<View>('blueprint')
  const [showFigure, setShowFigure] = useState(true)
  const [showGuide, setShowGuide] = useState(true)
  const [showCenterDims, setShowCenterDims] = useState(false)

  // Keep the browser's copy current. Drop a loaded share link from the address bar so a reload
  // shows the latest edits, not the link's original state.
  useEffect(() => {
    try {
      localStorage.setItem(STORE_KEY, encodeState(walls))
    } catch {
      // storage full or blocked: the share link still works
    }
  }, [walls])
  useEffect(() => {
    const q = new URLSearchParams(location.search)
    const hadParams = URL_PARAM_KEYS.some((k) => q.has(k))
    URL_PARAM_KEYS.forEach((k) => q.delete(k))
    const search = q.size ? `?${q}` : ''
    if (location.hash.startsWith(SHARE_PREFIX) || hadParams) {
      history.replaceState(null, '', location.pathname + search + (location.hash.startsWith(SHARE_PREFIX) ? '' : location.hash))
    }
  }, [])

  const collab = useCollab(walls, setWalls, models, selectedId)
  const [showCollab, setShowCollab] = useState(false)
  const everyone: Everyone[] = [{ ...collab.me, wallId: selectedId, you: true }, ...collab.people.map((p) => ({ ...p, you: false }))]

  const share = async () => {
    const url = `${location.origin}${location.pathname}${SHARE_PREFIX}${encodeState(walls)}`
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Copy this link', url)
    }
  }

  const items: WallItem[] = useMemo(
    () =>
      walls.map((wall) => {
        const model = orient(byId(wall.modelId), wall.rotated)
        return { wall, model, result: calcWall(model, wall.cols, wall.rows, wall.wallMm, wall.offsetMm) }
      }),
    [walls],
  )
  const selected = items.find((i) => i.wall.id === selectedId) ?? items[0]
  const selId = selected.wall.id

  const patch = (id: string, p: Partial<Wall>) =>
    setWalls((all) => all.map((w) => (w.id === id ? patchWall(w, p, models) : w)))

  // New wall starts as a copy of the selected one, so same-size walls take one click.
  const addWall = () => {
    if (walls.length >= MAX_WALLS) return
    const id = `w${Math.random().toString(36).slice(2, 8)}`
    const used = new Set(walls.map((w) => w.name))
    let n = 1
    while (used.has(`Wall ${n}`)) n++
    const { wall } = selected
    setWalls([...walls, { ...wall, id, name: `Wall ${n}`, upload: undefined, content: wall.content === 'custom' ? 'sample' : wall.content }])
    setSelectedId(id)
  }

  const removeWall = (id: string) => {
    if (walls.length < 2) return
    const gone = walls.find((w) => w.id === id)
    if (gone?.upload) URL.revokeObjectURL(gone.upload.url)
    const rest = walls.filter((w) => w.id !== id)
    setWalls(rest)
    if (id === selId) setSelectedId(rest[0].id)
  }

  const setPreset = (preset: ResolutionPreset) =>
    patch(selId, preset === 'none' ? { preset } : { preset, ...colsRowsForResolution(selected.model, preset) })

  const upload = (file: File) => {
    if (selected.wall.upload) URL.revokeObjectURL(selected.wall.upload.url)
    patch(selId, { upload: { url: URL.createObjectURL(file), kind: file.type.startsWith('video') ? 'video' : 'image', name: file.name } })
    setView('render')
  }

  return (
    <AppShell
      subtitle="Size LED video walls: dimensions, resolution, power and heat"
      actions={
        <>
          {collab.room && (
            <ul aria-label="People online" className="flex items-center gap-1">
              {everyone.map((p) => {
                const wall = walls.find((w) => w.id === p.wallId)
                return (
                  <li key={p.id} className="flex items-center gap-1.5 rounded-full bg-muted px-2 py-1 text-caption-2xs" title={wall ? `${p.name} is on ${wallLabel(wall)}` : p.name}>
                    <span className={`size-2 rounded-full ${PEOPLE_COLORS[p.color].dot}`} />
                    <span className="max-w-24 truncate">{p.you ? `${p.name} (you)` : p.name}</span>
                  </li>
                )
              })}
            </ul>
          )}
          {COLLAB_AVAILABLE && (
            <Button variant={collab.room ? 'secondary' : 'ghost'} size="sm" onClick={() => setShowCollab(true)}>
              <Users className="size-4" />
              {collab.room ? `Live · ${everyone.length} online` : 'Collaborate'}
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={() => setShowIntro(true)}>
            <T1Icon.help className="size-4" />
            How it works
          </Button>
        </>
      }
      status={
        <>
          <span>Catalog: iMore modules ({models.length} models)</span>
          <span>Walls: {walls.length}</span>
        </>
      }
    >
      <CollabDialog open={showCollab} onOpenChange={setShowCollab} room={collab.room} everyone={everyone} walls={walls} onCreate={collab.start} onJoin={collab.join} onLeave={collab.leave} />
      <Dialog open={showIntro} onOpenChange={setShowIntro}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-heading-dialog">How it works</DialogTitle>
            <DialogDescription>Plan your LED screen in three steps, then send it to us.</DialogDescription>
          </DialogHeader>
          <ol className="flex list-decimal flex-col gap-3 pl-5 text-body-sm">
            <li><span className="text-label-sm">Wall size:</span> enter the width and height of the wall the screen goes on.</li>
            <li><span className="text-label-sm">Requested size:</span> click Add, enter the screen size you want, then pick a closest fit.</li>
            <li><span className="text-label-sm">Share:</span> click Copy share link above the drawing and send us the link.</li>
          </ol>
          <p className="text-body-sm text-muted-foreground">
            Optional: drag the screen on the drawing to place it, or change the module and pitch under Display.
          </p>
          <DialogFooter>
            <Button onClick={() => setShowIntro(false)}>Get started</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="print:hidden">
          <ConfigPanel
            walls={walls}
            selectedId={selId}
            model={selected.model}
            models={models}
            showSetup={new Set(models.map((m) => m.environment)).size > 1}
            marginMm={selected.result.marginMm}
            screenMm={selected.result.screenMm}
            people={collab.people}
            onSelect={setSelectedId}
            onAdd={addWall}
            onRemove={removeWall}
            onWall={(p) => patch(selId, p)}
            onFit={() => patch(selId, { preset: 'none', offsetMm: undefined, ...fitToWall(selected.model, selected.wall.wallMm) })}
            onPreset={setPreset}
            onUpload={upload}
            options={selected.wall.targetMm ? sizeOptions(models, selected.model, selected.wall.targetMm) : []}
            onUseOption={(o) => patch(selId, { modelId: o.model.id, rotated: o.rotated, cols: o.cols, rows: o.rows, preset: 'none', offsetMm: undefined })}
          />
        </div>
        <div className="flex flex-col gap-4 xl:col-span-2 print:col-span-3">
          <WallPreview
            item={selected}
            view={view}
            onViewChange={setView}
            showFigure={showFigure}
            onShowFigure={setShowFigure}
            showGuide={showGuide}
            onShowGuide={setShowGuide}
            showCenterDims={showCenterDims}
            onShowCenterDims={setShowCenterDims}
            onGrid={(p) => patch(selId, { ...p, preset: 'none' })}
            onMove={(offsetMm) => patch(selId, { offsetMm })}
            cursors={collab.cursors}
            people={collab.people}
            onCursor={collab.sendCursor}
            onExport={() => window.print()}
            onShare={share}
            copied={copied}
          />
          <SpecSummary item={selected} />
          <WallsOverview items={items} />
        </div>
      </div>

    </AppShell>
  )
}
