import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { deviation, formatDelta, formatLength, formatNumber, wallLabel, withUnit } from '@/lib/led'
import type { WallItem } from './wall-preview'

export function SpecSummary({ item }: { item: WallItem }) {
  const { wall, model, result } = item
  const len = formatLength
  const area = `${formatNumber(result.areaM2, 2)} m²`
  const groups: [string, [string, string][]][] = [
    ['Display requirements', [
      ['Screen configuration (W × H)', `${wall.cols} × ${wall.rows}`],
      ['No. of modules', formatNumber(result.cabinets)],
      ['No. of spare modules', formatNumber(result.spareModules)],
      ['No. of controllers', formatNumber(result.controllers)],
    ]],
    ['Dimensions', [
      ['Wall size (W × H)', `${len(wall.wallMm.w)} × ${len(wall.wallMm.h)}`],
      ['Wall setup', wall.environment === 'indoor' ? 'Indoor' : 'Outdoor'],
      ['Screen size (W × H)', `${len(result.screenMm.w)} × ${len(result.screenMm.h)}`],
      ...(wall.targetMm
        ? ([
            ['Requested size (W × H)', `${len(wall.targetMm.w)} × ${len(wall.targetMm.h)}`],
            ['Difference (W, H)', (({ w, h }) => `${formatDelta(w)}, ${formatDelta(h)}`)(deviation(result.screenMm, wall.targetMm))],
          ] as [string, string][])
        : []),
      ['Screen position (from left, top)', `${len(result.marginMm.x)}, ${len(result.marginMm.y)}`],
      ['Module size (W × H)', `${len(model.cabinetMm.w)} × ${len(model.cabinetMm.h)}`],
      ['Display area', area],
      ['Diagonal', `${formatNumber(result.diagonalInch, 2)} inch`],
      ['Weight', withUnit(result.weightKg, 'kg', 1)],
    ]],
    ['Optical', [
      ['Resolution', `${result.resolution.w} × ${result.resolution.h}`],
      ['Pixel pitch', `${model.pitchMm} mm`],
      ['Brightness', withUnit(model.brightnessNits, 'nits')],
      ['Refresh rate', withUnit(model.refreshHz, 'Hz')],
    ]],
    ['Power and heat', [
      ['Power consumption, max', withUnit(result.powerMaxW, 'W')],
      ['Power consumption, average', withUnit(result.powerAvgW, 'W')],
      ['Heat dissipation, max', withUnit(result.heatMaxBtu, 'BTU/h')],
      ['Heat dissipation, average', withUnit(result.heatAvgBtu, 'BTU/h')],
    ]],
  ]

  return (
    <Card className="gap-4 py-4 print:break-inside-avoid">
      <CardHeader className="px-4">
        <CardTitle className="text-title-card">Wall specification · {wallLabel(wall)} · {model.id}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4 px-4 md:grid-cols-2">
        {groups.map(([title, rows]) => (
          <section key={title}>
            <h3 className="mb-1 text-label-section uppercase text-muted-foreground">{title}</h3>
            <dl>
              {rows.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 border-b border-border-subtle py-2 last:border-b-0">
                  <dt className="text-body-sm text-muted-foreground">{k}</dt>
                  <dd className="t1-num text-label-sm">{v}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </CardContent>
    </Card>
  )
}

/** All walls side by side with totals. Shown only when there is more than one. */
export function WallsOverview({ items }: { items: WallItem[] }) {
  if (items.length < 2) return null
  const len = formatLength
  const sum = (f: (i: WallItem) => number | null) =>
    items.reduce<number | null>((n, i) => (n == null || f(i) == null ? null : n + f(i)!), 0)
  return (
    <Card className="gap-4 py-4 print:break-inside-avoid">
      <CardHeader className="px-4">
        <CardTitle className="text-title-card">All walls · {items.length}</CardTitle>
      </CardHeader>
      <CardContent className="px-4">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Wall</TableHead>
              <TableHead>Wall size</TableHead>
              <TableHead>Model</TableHead>
              <TableHead className="text-right">Modules</TableHead>
              <TableHead>Screen size</TableHead>
              <TableHead>Resolution</TableHead>
              <TableHead className="text-right">Power max</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map(({ wall, model, result }) => (
              <TableRow key={wall.id}>
                <TableCell className="text-label-sm">{wallLabel(wall)}</TableCell>
                <TableCell className="t1-num">{len(wall.wallMm.w)} × {len(wall.wallMm.h)}</TableCell>
                <TableCell className="t1-num">{model.id}</TableCell>
                <TableCell className="t1-num text-right">{formatNumber(result.cabinets)}</TableCell>
                <TableCell className="t1-num">{len(result.screenMm.w)} × {len(result.screenMm.h)}</TableCell>
                <TableCell className="t1-num">{result.resolution.w} × {result.resolution.h}</TableCell>
                <TableCell className="t1-num text-right">{withUnit(result.powerMaxW, 'W')}</TableCell>
              </TableRow>
            ))}
            <TableRow className="bg-muted/50 hover:bg-muted/50">
              <TableCell className="text-label-sm" colSpan={3}>Total</TableCell>
              <TableCell className="t1-num text-right text-label-sm">{formatNumber(sum((i) => i.result.cabinets))}</TableCell>
              <TableCell />
              <TableCell />
              <TableCell className="t1-num text-right text-label-sm">{withUnit(sum((i) => i.result.powerMaxW), 'W')}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
