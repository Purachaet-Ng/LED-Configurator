import { T1Icon } from '@rdthunderthailand/thunderone-theme/icons'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { formatLength, PERSON_MM, wallLabel, type LedModel, type Unit, type Wall, type WallResult } from '@/lib/led'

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

export function WallPreview({ item, unit, view, onViewChange, showFigure, onShowFigure, onGrid, onExport }: {
  item: WallItem
  unit: Unit
  view: View
  onViewChange: (v: View) => void
  showFigure: boolean
  onShowFigure: (show: boolean) => void
  onGrid: (patch: { cols?: number; rows?: number }) => void
  onExport: () => void
}) {
  const { wall, model, result } = item
  const { cols, rows, wallMm } = wall
  const { screenMm, marginMm } = result
  const W = wallMm.w
  const H = wallMm.h
  const big = Math.max(W, H, screenMm.w, screenMm.h, PERSON_MM)
  const pad = big * 0.14
  const font = big * 0.028
  const sx = (W - screenMm.w) / 2
  const sy = (H - screenMm.h) / 2
  const personW = PERSON_MM * 0.3
  // − sits left / above the screen, + sits right / below it (the side the grid grows on); keep room for them.
  const r = font * 0.85
  const gap = font * 0.4
  const rowCx = sx + screenMm.w / 2
  const right = Math.max(W, sx + screenMm.w + font * 3)
  const personX = right + pad * 0.6
  const minX = Math.min(0, sx - font * 3) - pad - font * 3 // room for left labels
  const minY = Math.min(0, sy - font * 3) - pad
  const maxX = (showFigure ? personX + personW : right) + pad * 0.4
  const maxY = Math.max(H, sy + screenMm.h + font * 3) + pad * 0.6
  const dimTop = Math.min(0, sy) - pad * 0.45
  const dimLeft = Math.min(0, sx) - pad * 0.45
  const len = (mm: number) => formatLength(mm, unit)
  const resolutionText = `${result.resolution.w} × ${result.resolution.h}`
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

  const handle = (cx: number, cy: number, glyph: string, label: string, disabled: boolean, onClick: () => void) => (
    <g
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-disabled={disabled}
      onClick={() => !disabled && onClick()}
      onKeyDown={(e) => !disabled && (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onClick())}
      className={cn('outline-none [&:focus-visible>circle]:stroke-ring', disabled ? 'cursor-not-allowed opacity-40' : 'cursor-pointer')}
    >
      <circle cx={cx} cy={cy} r={r} strokeWidth={1.5} vectorEffect="non-scaling-stroke" className={cn('fill-card stroke-border', !disabled && 'hover:fill-muted')} />
      <text x={cx} y={cy} fontSize={font * 1.1} textAnchor="middle" dominantBaseline="central" className="pointer-events-none fill-foreground select-none">{glyph}</text>
    </g>
  )
  const colY = sy + screenMm.h / 2
  const colMinus = sx - gap - r
  const colPlus = sx + screenMm.w + gap + r
  const rowMinus = sy - gap - r
  const rowPlus = sy + screenMm.h + gap + r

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
        </div>
        <div className="flex items-center gap-2">
          {!result.fitsWall && <Badge variant="warning"><T1Icon.warning />Screen is larger than the wall</Badge>}
          <Button variant="outline" size="sm" onClick={onExport} className="print:hidden">
            <T1Icon.download className="size-4" />
            Export to PDF
          </Button>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 px-4">
        <div className="rounded-lg bg-muted p-4">
          <svg
            viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`}
            role="img"
            aria-label={`${label}: ${model.id}, ${cols} × ${rows} modules, ${len(screenMm.w)} × ${len(screenMm.h)}, on a ${len(W)} × ${len(H)} wall`}
            className="w-full"
          >
            <rect x={0} y={0} width={W} height={H} className="fill-card stroke-border" vectorEffect="non-scaling-stroke" />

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

            {view === 'blueprint' && (
              <g className="print:hidden">
                {handle(colMinus, colY, '−', 'Remove column', cols <= 1, () => onGrid({ cols: cols - 1 }))}
                {handle(colPlus, colY, '+', 'Add column', false, () => onGrid({ cols: cols + 1 }))}
                {handle(rowCx, rowMinus, '−', 'Remove row', rows <= 1, () => onGrid({ rows: rows - 1 }))}
                {handle(rowCx, rowPlus, '+', 'Add row', false, () => onGrid({ rows: rows + 1 }))}
              </g>
            )}

            {hSeg(0, marginMm.x)}
            {hSeg(marginMm.x, marginMm.x + screenMm.w, true)}
            {hSeg(marginMm.x + screenMm.w, W)}
            {vSeg(0, marginMm.y)}
            {vSeg(marginMm.y, marginMm.y + screenMm.h, true)}
            {vSeg(marginMm.y + screenMm.h, H)}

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
        </p>
      </CardContent>
    </Card>
  )
}
