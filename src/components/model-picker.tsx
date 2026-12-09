import { useState } from 'react'
import { T1Icon } from '@rdthunderthailand/thunderone-theme/icons'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatNumber, type Environment, type LedModel } from '@/lib/led'

const PITCH_RANGES = {
  all: { label: 'All pixel pitches', test: () => true },
  fine: { label: 'Below 2 mm', test: (p: number) => p < 2 },
  mid: { label: '2–3.99 mm', test: (p: number) => p >= 2 && p < 4 },
  coarse: { label: '4 mm and above', test: (p: number) => p >= 4 },
} as const
type PitchRange = keyof typeof PITCH_RANGES

export function ModelPicker({ open, onOpenChange, models, environment, value, onChoose }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  models: LedModel[]
  environment: Environment
  value: string
  onChoose: (id: string) => void
}) {
  const [env, setEnv] = useState<Environment | 'all'>(environment)
  const [pitch, setPitch] = useState<PitchRange>('all')
  const [query, setQuery] = useState('')
  const [pending, setPending] = useState(value)

  const rows = models.filter(
    (m) =>
      (env === 'all' || m.environment === env) &&
      PITCH_RANGES[pitch].test(m.pitchMm) &&
      `${m.id} ${m.series}`.toLowerCase().includes(query.trim().toLowerCase()),
  )

  return (
    // Mounted only while open, so filters and selection start fresh each time.
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="text-heading-dialog">Select model</DialogTitle>
          <DialogDescription>iMore module-based LEDs, two module sizes (320 × 160 and 250 × 250 mm). A dash means the datasheet value is not available yet.</DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-2">
          {new Set(models.map((m) => m.environment)).size > 1 && (
            <Select value={env} onValueChange={(v) => setEnv(v as Environment | 'all')}>
              <SelectTrigger aria-label="Environment" className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All environments</SelectItem>
                <SelectItem value="indoor">Indoor</SelectItem>
                <SelectItem value="outdoor">Outdoor</SelectItem>
              </SelectContent>
            </Select>
          )}
          <Select value={pitch} onValueChange={(v) => setPitch(v as PitchRange)}>
            <SelectTrigger aria-label="Pixel pitch" className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              {Object.entries(PITCH_RANGES).map(([k, r]) => (
                <SelectItem key={k} value={k}>{r.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="relative min-w-48 flex-1">
            <T1Icon.search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search model" aria-label="Search model" className="pl-9" />
          </div>
        </div>

        <div className="t1-scroll-quiet max-h-96 overflow-y-auto rounded-lg border border-border">
          {rows.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-10 text-muted-foreground">
              <T1Icon.empty className="size-6" />
              <p className="text-body-sm">No model matches these filters.</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10"><span className="sr-only">Selected</span></TableHead>
                  <TableHead>Model</TableHead>
                  <TableHead>Pitch (mm)</TableHead>
                  <TableHead>Brightness (nits)</TableHead>
                  <TableHead>Module (mm)</TableHead>
                  <TableHead>Refresh rate (Hz)</TableHead>
                </TableRow>
              </TableHeader>
              <RadioGroup asChild value={pending} onValueChange={setPending} aria-label="Model" className="table-row-group gap-0">
                <TableBody>
                  {rows.map((m) => (
                    <TableRow
                      key={m.id}
                      data-state={pending === m.id ? 'selected' : undefined}
                      onClick={() => setPending(m.id)}
                      onDoubleClick={() => onChoose(m.id)}
                      className="cursor-pointer"
                    >
                      <TableCell><RadioGroupItem value={m.id} aria-label={m.id} /></TableCell>
                      <TableCell>
                        <div className="text-label-sm">{m.id}</div>
                        <div className="text-body-sm text-muted-foreground">{m.series}</div>
                      </TableCell>
                      <TableCell className="t1-num">{m.pitchMm}</TableCell>
                      <TableCell className="t1-num">{formatNumber(m.brightnessNits)}</TableCell>
                      <TableCell className="t1-num">{`${m.cabinetMm.w} × ${m.cabinetMm.h}`}</TableCell>
                      <TableCell className="t1-num">{formatNumber(m.refreshHz)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </RadioGroup>
            </Table>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={!rows.some((m) => m.id === pending)} onClick={() => onChoose(pending)}>Choose model</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
