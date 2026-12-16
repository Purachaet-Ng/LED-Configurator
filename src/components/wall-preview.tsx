import { useRef, useState } from 'react'
import { T1Icon } from '@rdthunderthailand/thunderone-theme/icons'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { PEOPLE_COLORS, type Cursor, type Person } from '@/lib/collab'
import { deviation, formatDelta, formatLength, lockAxis, PERSON_MM, snapPosition, wallLabel, type LedModel, type Point, type Wall, type WallResult } from '@/lib/led'

export type View = 'blueprint' | 'render'

export interface WallItem { wall: Wall; model: LedModel; result: WallResult }

function Content({ wall, resolution }: { wall: Wall; resolution: string }) {
  const { content, upload } = wall
  if (content === 'none') return null
  if (content === 'custom') {
    if (!upload) return <div className="flex size-full items-center justify-center bg-muted text-body-sm text-muted-foreground">Upload a file</div>
    return upload.kind === 'video'
      ? <video src={upload.url} autoPlay muted loop playsInline className="size-full object-cover" />
      : <img src={upload.url} alt={upload.name} className="size-full object-cover" />
  }
  return (
    <div className="flex size-full items-center justify-center bg-linear-to-br from-primary via-chart-2 to-chart-4 text-title-page text-primary-foreground">
      {resolution}
    </div>
  )
}

export function WallPreview({ item, view, onViewChange, showFigure, onShowFigure, showGuide, onShowGuide, showCenterDims, onShowCenterDims, onGrid, onMove, cursors, people, onCursor, onExport, onShare, copied }: {
  item: WallItem
  view: View
  onViewChange: (v: View) => void
  showFigure: boolean
  onShowFigure: (show: boolean) => void
  showGuide: boolean
  onShowGuide: (show: boolean) => void
  showCenterDims: boolean
  onShowCenterDims: (show: boolean) => void
  onGrid: (patch: { cols?: number; rows?: number; offsetMm?: Point }) => void
  onMove: (offsetMm: Point) => void
  /** Other people's pointers (wall mm) and who they are. */
  cursors: Record<string, Cursor>
  people: Person[]
  /** This pointer over the wall, in mm from its top-left; null when it leaves. */
  onCursor: (p: Point | null) => void
  onExport: () => void
  onShare: () => void
  copied: boolean
}) {
  const { wall, model, result } = item
  const { cols, rows, wallMm } = wall
  const { screenMm, marginMm } = result
  const W = wallMm.w
  const H = wallMm.h
  const big = Math.max(W, H, screenMm.w, screenMm.h, PERSON_MM)
  const pad = big * 0.14
  const font = big * 0.028
  const sx = marginMm.x
  const sy = marginMm.y
  const svgRef = useRef<SVGSVGElement>(null)
  const grab = useRef<Point | null>(null) // pointer offset inside the screen while dragging
  const origin = useRef<Point>({ x: 0, y: 0 }) // screen position when the drag began
  const [snapped, setSnapped] = useState<{ x: number | null; y: number | null }>({ x: null, y: null })
  const endDrag = () => {
    grab.current = null
    setSnapped({ x: null, y: null })
  }
  const atPointer = (e: React.PointerEvent) =>
    new DOMPoint(e.clientX, e.clientY).matrixTransform(svgRef.current!.getScreenCTM()!.inverse())
  const personW = PERSON_MM * 0.3
  // − sits left / above the screen, + sits right / below it (the side the grid grows on).
  // The viewBox must not depend on where the screen sits, or the wall shifts while you drag:
  // only a screen larger than the wall (always centered) widens it.
  const r = font * 0.85
  const rowCx = sx + screenMm.w / 2
  const right = Math.max(W, sx + screenMm.w)
  const personX = right + pad * 0.6
  const minX = Math.min(0, sx) - pad - font * 3 // room for left labels
  const minY = Math.min(0, sy) - pad
  const maxX = (showFigure ? personX + personW : right) + pad * 0.5
  const maxY = Math.max(H, sy + screenMm.h) + pad * 0.6
  const dimTop = Math.min(0, sy) - pad * 0.45
  const dimLeft = Math.min(0, sx) - pad * 0.45
  const len = formatLength
  const resolutionText = `${result.resolution.w} × ${result.resolution.h}`
  const target = wall.targetMm
  const off = target && deviation(screenMm, target)
  const label = wallLabel(wall)

  const hSeg = (x1: number, x2: number, strong = false) =>
    x2 - x1 < 1 ? null : (
      <g key={`h${x1}`}>
        <line x1={x1} x2={x2} y1={dimTop} y2={dimTop} className={strong ? 'stroke-primary' : 'stroke-muted-foreground'} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        <line x1={x1} x2={x1} y1={dimTop - font * 0.4} y2={dimTop + font * 0.4} className="stroke-muted-foreground" vectorEffect="non-scaling-stroke" />
        <line x1={x2} x2={x2} y1={dimTop - font * 0.4} y2={dimTop + font * 0.4} className="stroke-muted-foreground" vectorEffect="non-scaling-stroke" />
        <text x={(x1 + x2) / 2} y={dimTop - font * 0.7} fontSize={font} textAnchor="middle" className={strong ? 'fill-primary font-semibold' : 'fill-muted-foreground'}>{len(x2 - x1)}</text>
      </g>
    )
  const vSeg = (y1: number, y2: number, strong = false) =>
    y2 - y1 < 1 ? null : (
      <g key={`v${y1}`}>
        <line x1={dimLeft} x2={dimLeft} y1={y1} y2={y2} className={strong ? 'stroke-primary' : 'stroke-muted-foreground'} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        <line x1={dimLeft - font * 0.4} x2={dimLeft + font * 0.4} y1={y1} y2={y1} className="stroke-muted-foreground" vectorEffect="non-scaling-stroke" />
        <line x1={dimLeft - font * 0.4} x2={dimLeft + font * 0.4} y1={y2} y2={y2} className="stroke-muted-foreground" vectorEffect="non-scaling-stroke" />
        <text x={dimLeft - font * 0.7} y={(y1 + y2) / 2} fontSize={font} textAnchor="end" dominantBaseline="middle" className={strong ? 'fill-primary font-semibold' : 'fill-muted-foreground'}>{len(y2 - y1)}</text>
      </g>
    )

  // Dimension from the LED center out to a wall edge: a line on the axis `at`, labelled with its length.
  // The label slides along the line and flips sides until it clears the resize handle in the bottom-right corner.
  const handles: Point[] = [{ x: sx + screenMm.w, y: sy + screenMm.h }]
  const hitsHandle = (b: { x1: number; x2: number; y1: number; y2: number }) =>
    handles.some((c) => {
      const dx = Math.max(b.x1 - c.x, 0, c.x - b.x2)
      const dy = Math.max(b.y1 - c.y, 0, c.y - b.y2)
      return dx * dx + dy * dy < (r + font * 0.2) ** 2
    })
  const centerDim = (from: number, to: number, at: number, dir: 'h' | 'v') => {
    const horizontal = dir === 'h'
    const t = font * 0.4
    const text = len(to - from)
    const w = text.length * font * 0.65
    const p = (a: number, b: number) => (horizontal ? { x: a, y: b } : { x: b, y: a })
    const [a, b] = [p(from, at), p(to, at)]
    const tick = (c: Point) => (
      <line x1={horizontal ? c.x : c.x - t} x2={horizontal ? c.x : c.x + t} y1={horizontal ? c.y - t : c.y} y2={horizontal ? c.y + t : c.y} className="stroke-chart-1" vectorEffect="non-scaling-stroke" />
    )
    // Candidate labels, nearest the line first: slide along it, flip sides, then lift off the line, last above or beside the handles.
    const clear = (horizontal ? screenMm.h : screenMm.w) / 2 + 2 * r - font * 0.3 // lift that clears the handle on the cross axis
    const spots = [0, font * 0.8, clear].flatMap((lift) =>
      [0.5, 0.3, 0.7, 0.15, 0.85, 0.97, ...(from === 0 ? [-0.3, -0.6] : [1.3, 1.6])].flatMap((f) => { // last two sit just past the wall edge
        const c = from + f * (to - from)
        return [-1, 1].map((side) => {
          const off = font * 0.6 + lift
          if (horizontal) {
            const base = side < 0 ? at - off : at + off + font // text baseline
            return { x: c, y: base, anchor: 'middle' as const, box: { x1: c - w / 2, x2: c + w / 2, y1: base - font, y2: base + font * 0.35 } }
          }
          const edge = at + side * off
          const end = at + side * (off + w)
          return { x: edge, y: c, anchor: side < 0 ? ('end' as const) : ('start' as const), box: { x1: Math.min(edge, end), x2: Math.max(edge, end), y1: c - font / 2, y2: c + font / 2 } }
        })
      }),
    )
    const spot = spots.find((s) => !hitsHandle(s.box)) ?? spots[0]
    return (
      <g key={`cd${dir}${from}`}>
        <line x1={a.x} x2={b.x} y1={a.y} y2={b.y} className="stroke-chart-1" strokeWidth={1.5} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
        {tick(a)}
        {tick(b)}
        <text
          x={spot.x}
          y={spot.y}
          fontSize={font}
          textAnchor={spot.anchor}
          dominantBaseline={horizontal ? 'auto' : 'middle'}
          paintOrder="stroke"
          strokeWidth={font * 0.35}
          className="fill-chart-1 stroke-card font-semibold"
        >
          {text}
        </text>
      </g>
    )
  }

  // Corner handle: drag to resize the screen in whole modules. The top-left corner stays put.
  const resize = useRef<{ grab: Point; origin: Point } | null>(null)
  const [resizing, setResizing] = useState(false)
  const colY = sy + screenMm.h / 2
  const cornerX = sx + screenMm.w
  const cornerY = sy + screenMm.h
  const gridAt = (corner: Point, origin: Point) => ({
    cols: Math.min(500, Math.max(1, Math.round((corner.x - origin.x) / model.cabinetMm.w))),
    rows: Math.min(500, Math.max(1, Math.round((corner.y - origin.y) / model.cabinetMm.h))),
  })
  // A screen that fits the wall stops at the wall's right and bottom edges; one already too big is not capped.
  const setGrid = (g: { cols: number; rows: number }, origin: Point) => {
    const maxCols = result.fitsWall ? Math.max(1, Math.floor((W - origin.x + 0.5) / model.cabinetMm.w)) : 500
    const maxRows = result.fitsWall ? Math.max(1, Math.floor((H - origin.y + 0.5) / model.cabinetMm.h)) : 500
    const next = { cols: Math.min(g.cols, maxCols), rows: Math.min(g.rows, maxRows) }
    if (next.cols !== cols || next.rows !== rows) onGrid({ ...next, offsetMm: { x: Math.round(origin.x), y: Math.round(origin.y) } })
  }
  const grip = font * 0.5
  const endResize = () => {
    resize.current = null
    setResizing(false)
  }

  return (
    <Card className="gap-4 py-4">
      <CardHeader className="flex flex-wrap items-center justify-between gap-2 px-4">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <h2 className="truncate text-title-card">{label}</h2>
          <Tabs value={view} onValueChange={(v) => onViewChange(v as View)} className="print:hidden">
            <TabsList>
              <TabsTrigger value="blueprint">Blueprint</TabsTrigger>
              <TabsTrigger value="render">Render</TabsTrigger>
            </TabsList>
          </Tabs>
          <div className="flex items-center gap-2 print:hidden">
            <Switch id="scale-figure" size="sm" checked={showFigure} onCheckedChange={onShowFigure} />
            <Label htmlFor="scale-figure" className="text-body-sm text-muted-foreground">Scale figure</Label>
          </div>
          <div className="flex items-center gap-2 print:hidden">
            <Switch id="align-guide" size="sm" checked={showGuide} onCheckedChange={onShowGuide} />
            <Label htmlFor="align-guide" className="text-body-sm text-muted-foreground">Alignment guide</Label>
          </div>
          <div className="flex items-center gap-2 print:hidden">
            <Switch id="center-dims" size="sm" checked={showCenterDims} onCheckedChange={onShowCenterDims} />
            <Label htmlFor="center-dims" className="text-body-sm text-muted-foreground">Center distances</Label>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {!result.fitsWall && <Badge variant="warning"><T1Icon.warning />Screen is larger than the wall</Badge>}
          <Button variant="outline" size="sm" onClick={onShare} className="print:hidden">
            {copied ? <T1Icon.check className="size-4" /> : <T1Icon.externalLink className="size-4" />}
            {copied ? 'Link copied' : 'Copy share link'}
          </Button>
          <Button variant="outline" size="sm" onClick={onExport} className="print:hidden">
            <T1Icon.download className="size-4" />
            Export to PDF
          </Button>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 px-4">
        <div className="rounded-lg bg-muted p-4">
          <svg
            ref={svgRef}
            viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`}
            role="img"
            aria-label={`${label}: ${model.id}, ${cols} × ${rows} modules, ${len(screenMm.w)} × ${len(screenMm.h)}, on a ${len(W)} × ${len(H)} wall`}
            className="w-full select-none"
            onPointerMove={(e) => {
              const p = atPointer(e)
              onCursor({ x: p.x, y: p.y })
            }}
            onPointerLeave={() => onCursor(null)}
          >
            <rect x={0} y={0} width={W} height={H} className="fill-card stroke-border" vectorEffect="non-scaling-stroke" />

            <g
              className="cursor-move touch-none print:cursor-default"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                const p = atPointer(e)
                grab.current = { x: p.x - sx, y: p.y - sy }
                origin.current = { x: sx, y: sy }
              }}
              onPointerMove={(e) => {
                if (!grab.current) return
                const p = atPointer(e)
                let raw = { x: p.x - grab.current.x, y: p.y - grab.current.y }
                if (e.shiftKey) raw = lockAxis(raw, origin.current)
                if (!showGuide) return onMove({ x: Math.round(raw.x), y: Math.round(raw.y) })
                const s = snapPosition(raw, target ?? screenMm, wallMm, big * 0.012) // snap the requested size when there is one: that is the box being placed
                setSnapped(s.guide)
                onMove({ x: Math.round(s.pos.x), y: Math.round(s.pos.y) })
              }}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
            >
            <rect x={sx} y={sy} width={screenMm.w} height={screenMm.h} className={view === 'blueprint' ? 'fill-primary-soft' : 'fill-foreground'} />
            {view === 'render' && (
              <foreignObject x={sx} y={sy} width={screenMm.w} height={screenMm.h}>
                <Content wall={wall} resolution={resolutionText} />
              </foreignObject>
            )}
            {view === 'blueprint' && (
              <g className="stroke-primary/40">
                {Array.from({ length: cols - 1 }, (_, i) => {
                  const x = sx + (i + 1) * model.cabinetMm.w
                  return <line key={`c${i}`} x1={x} x2={x} y1={sy} y2={sy + screenMm.h} vectorEffect="non-scaling-stroke" />
                })}
                {Array.from({ length: rows - 1 }, (_, i) => {
                  const y = sy + (i + 1) * model.cabinetMm.h
                  return <line key={`r${i}`} x1={sx} x2={sx + screenMm.w} y1={y} y2={y} vectorEffect="non-scaling-stroke" />
                })}
              </g>
            )}
            <rect x={sx} y={sy} width={screenMm.w} height={screenMm.h} className="fill-none stroke-primary" strokeWidth={2} vectorEffect="non-scaling-stroke" />
            </g>

            {view === 'blueprint' && (
              <g className="print:hidden">
                <g
                  role="button"
                  tabIndex={0}
                  aria-label={`Resize screen: ${cols} × ${rows} modules. Drag, or use the arrow keys.`}
                  className="cursor-nwse-resize touch-none outline-none [&:focus-visible>rect]:stroke-ring"
                  onPointerDown={(e) => {
                    e.stopPropagation()
                    e.currentTarget.setPointerCapture(e.pointerId)
                    const p = atPointer(e)
                    resize.current = { grab: { x: p.x - cornerX, y: p.y - cornerY }, origin: { x: sx, y: sy } }
                    setResizing(true)
                  }}
                  onPointerMove={(e) => {
                    const drag = resize.current
                    if (!drag) return
                    const p = atPointer(e)
                    setGrid(gridAt({ x: p.x - drag.grab.x, y: p.y - drag.grab.y }, drag.origin), drag.origin)
                  }}
                  onPointerUp={endResize}
                  onPointerCancel={endResize}
                  onKeyDown={(e) => {
                    const d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key]
                    if (!d) return
                    e.preventDefault()
                    setGrid({ cols: Math.max(1, cols + d[0]), rows: Math.max(1, rows + d[1]) }, { x: sx, y: sy })
                  }}
                >
                  <rect x={cornerX - grip} y={cornerY - grip} width={grip * 2} height={grip * 2} rx={grip * 0.3} strokeWidth={1.5} vectorEffect="non-scaling-stroke" className="fill-card stroke-primary hover:fill-primary-soft" />
                  <path
                    d={`M${cornerX - grip * 0.45} ${cornerY + grip * 0.45} L${cornerX + grip * 0.45} ${cornerY - grip * 0.45} M${cornerX - grip * 0.1} ${cornerY + grip * 0.45} L${cornerX + grip * 0.45} ${cornerY - grip * 0.1}`}
                    className="pointer-events-none stroke-primary"
                    strokeWidth={1.5}
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
                {resizing && (
                  <text x={cornerX + grip * 1.4} y={cornerY + grip * 2.4} fontSize={font} paintOrder="stroke" strokeWidth={font * 0.35} className="pointer-events-none fill-primary stroke-card font-semibold" aria-hidden>
                    {cols} × {rows}
                  </text>
                )}
              </g>
            )}

            {target && (
              // Requested size, from the screen's top-left corner: it stays put while the bottom-right handle
              // resizes the screen, so the handle can be dragged to meet the dashed corner.
              <rect
                x={sx}
                y={sy}
                width={target.w}
                height={target.h}
                className="pointer-events-none fill-none stroke-chart-3"
                strokeWidth={1.5}
                strokeDasharray="8 4"
                vectorEffect="non-scaling-stroke"
                aria-hidden
              />
            )}

            {showGuide && (
              <g className="pointer-events-none stroke-info print:hidden" strokeDasharray="6 6" vectorEffect="non-scaling-stroke" aria-hidden>
                {/* Wall center, always shown; the line the screen snaps to is drawn solid while dragging. */}
                <line x1={W / 2} x2={W / 2} y1={Math.min(0, sy) - font} y2={Math.max(H, sy + screenMm.h) + font} strokeWidth={1} opacity={0.5} vectorEffect="non-scaling-stroke" />
                <line y1={H / 2} y2={H / 2} x1={Math.min(0, sx) - font} x2={Math.max(W, sx + screenMm.w) + font} strokeWidth={1} opacity={0.5} vectorEffect="non-scaling-stroke" />
                {snapped.x != null && <line x1={snapped.x} x2={snapped.x} y1={Math.min(0, sy) - font} y2={Math.max(H, sy + screenMm.h) + font} strokeDasharray="none" strokeWidth={2} vectorEffect="non-scaling-stroke" />}
                {snapped.y != null && <line y1={snapped.y} y2={snapped.y} x1={Math.min(0, sx) - font} x2={Math.max(W, sx + screenMm.w) + font} strokeDasharray="none" strokeWidth={2} vectorEffect="non-scaling-stroke" />}
              </g>
            )}
            {showCenterDims && (
              <g className="pointer-events-none">
                {/* LED center to each wall edge. */}
                {centerDim(0, rowCx, colY, 'h')}
                {centerDim(rowCx, W, colY, 'h')}
                {centerDim(0, colY, rowCx, 'v')}
                {centerDim(colY, H, rowCx, 'v')}
              </g>
            )}

            {hSeg(0, marginMm.x)}
            {hSeg(marginMm.x, marginMm.x + screenMm.w, true)}
            {hSeg(marginMm.x + screenMm.w, W)}
            {vSeg(0, marginMm.y)}
            {vSeg(marginMm.y, marginMm.y + screenMm.h, true)}
            {vSeg(marginMm.y + screenMm.h, H)}

            {/* Other people's pointers on this wall. */}
            {people.map((p) => {
              const c = cursors[p.id]
              if (!c || c.wallId !== wall.id) return null
              const k = PEOPLE_COLORS[p.color]
              return (
                <g key={p.id} transform={`translate(${c.x} ${c.y})`} className="pointer-events-none print:hidden" aria-hidden>
                  <path d="M0 0 L0 1 L0.28 0.78 L0.45 1.2 L0.6 1.13 L0.43 0.72 L0.8 0.7 Z" transform={`scale(${font * 1.8})`} className={cn(k.fill, 'stroke-card')} strokeWidth={0.06} />
                  <text x={font * 1.6} y={font * 2.4} fontSize={font} className={cn(k.fill)}>{p.name}</text>
                </g>
              )
            })}

            {/* Scale figure, PERSON_MM tall, standing on the wall's bottom edge. */}
            {showFigure && (
              <>
            <g className="fill-muted-foreground" aria-hidden>
              <circle cx={personX + personW / 2} cy={H - PERSON_MM + PERSON_MM * 0.07} r={PERSON_MM * 0.07} />
              <rect x={personX} y={H - PERSON_MM * 0.84} width={personW} height={PERSON_MM * 0.4} rx={personW * 0.3} />
              <rect x={personX + personW * 0.14} y={H - PERSON_MM * 0.46} width={personW * 0.32} height={PERSON_MM * 0.46} rx={personW * 0.1} />
              <rect x={personX + personW * 0.54} y={H - PERSON_MM * 0.46} width={personW * 0.32} height={PERSON_MM * 0.46} rx={personW * 0.1} />
            </g>
            <text x={personX + personW / 2} y={H + font * 1.4} fontSize={font} textAnchor="middle" className="fill-muted-foreground">{len(PERSON_MM)}</text>
              </>
            )}
          </svg>
        </div>
        <p className="t1-num text-body-sm text-muted-foreground">
          {cols} {cols === 1 ? 'column' : 'columns'} × {rows} {rows === 1 ? 'row' : 'rows'} · Resolution: {resolutionText}
          {target && off && (
            <> · Requested {len(target.w)} × {len(target.h)} (dashed) · Width {formatDelta(off.w)}, height {formatDelta(off.h)}</>
          )}
        </p>
      </CardContent>
    </Card>
  )
}
