import { useMemo, useRef, useState } from 'react'
import catalog from '@/data/models.json'
import { AppShell } from '@/components/app-shell'
import { ConfigPanel } from '@/components/config-panel'
import { ModelPicker } from '@/components/model-picker'
import { SpecSummary, WallsOverview } from '@/components/spec-summary'
import { WallPreview, type View, type WallItem } from '@/components/wall-preview'
import {
  calcWall, colsRowsForResolution, fitToWall, MAX_WALLS, patchWall,
  type LedModel, type ResolutionPreset, type Unit, type Wall,
} from '@/lib/led'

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

export default function App() {
  const [unit, setUnit] = useState<Unit>('m')
  const [walls, setWalls] = useState<Wall[]>([FIRST_WALL])
  const [selectedId, setSelectedId] = useState(FIRST_WALL.id)
  const [view, setView] = useState<View>('blueprint')
  const [showFigure, setShowFigure] = useState(true)
  const [showGuide, setShowGuide] = useState(true)
  const [showCenterDims, setShowCenterDims] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const nextId = useRef(1)

  const items: WallItem[] = useMemo(
    () =>
      walls.map((wall) => {
        const model = byId(wall.modelId)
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
    const id = `w${nextId.current++}`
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
      status={
        <>
          <span>Catalog: iMore modules ({models.length} models)</span>
          <span>Walls: {walls.length}</span>
          <span>Units: {unit === 'm' ? 'meters' : 'feet'}</span>
        </>
      }
    >
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="print:hidden">
          <ConfigPanel
            unit={unit}
            walls={walls}
            selectedId={selId}
            model={selected.model}
            showSetup={new Set(models.map((m) => m.environment)).size > 1}
            marginMm={selected.result.marginMm}
            onUnit={setUnit}
            onSelect={setSelectedId}
            onAdd={addWall}
            onRemove={removeWall}
            onWall={(p) => patch(selId, p)}
            onFit={() => patch(selId, { preset: 'none', offsetMm: undefined, ...fitToWall(selected.model, selected.wall.wallMm) })}
            onPreset={setPreset}
            onPickModel={() => setPickerOpen(true)}
            onUpload={upload}
          />
        </div>
        <div className="flex flex-col gap-4 xl:col-span-2 print:col-span-3">
          <WallPreview
            item={selected}
            unit={unit}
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
            onExport={() => window.print()}
          />
          <SpecSummary item={selected} unit={unit} />
          <WallsOverview items={items} unit={unit} />
        </div>
      </div>

      {pickerOpen && (
        <ModelPicker
          open
          onOpenChange={setPickerOpen}
          models={models}
          environment={selected.wall.environment}
          value={selected.wall.modelId}
          onChoose={(id) => {
            patch(selId, { modelId: id })
            setPickerOpen(false)
          }}
        />
      )}
    </AppShell>
  )
}
