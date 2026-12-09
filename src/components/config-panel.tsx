import { useId, type ReactNode } from 'react'
import { Minus, Plus } from 'lucide-react'
import { T1Icon } from '@rdthunderthailand/thunderone-theme/icons'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { cn } from '@/lib/utils'
import { MAX_WALLS, MM_PER, toUnit, wallLabel, type LedModel, type Point, type ResolutionPreset, type Unit, type Wall } from '@/lib/led'

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Card className="gap-4 py-4">
      <CardHeader className="flex items-center justify-between px-4">
        <CardTitle className="text-title-card">{title}</CardTitle>
        {action}
      </CardHeader>
      <CardContent className="flex flex-col gap-4 px-4">{children}</CardContent>
    </Card>
  )
}

function Field({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-3 items-center gap-3">
      <Label htmlFor={htmlFor} className="text-body-sm text-muted-foreground">
        {label}
      </Label>
      <div className="col-span-2">{children}</div>
    </div>
  )
}

function Stepper({ label, value, onChange, step = 1, min = 1, suffix }: {
  label: string; value: number; onChange: (v: number) => void; step?: number; min?: number; suffix?: string
}) {
  const id = useId()
  const set = (v: number) => onChange(Math.max(min, Number.isFinite(v) ? v : min))
  return (
    <Field label={label} htmlFor={id}>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="icon-sm" aria-label={`Decrease ${label.toLowerCase()}`} onClick={() => set(+(value - step).toFixed(2))}>
          <Minus className="size-4" />
        </Button>
        <div className="relative flex-1">
          <Input id={id} type="number" inputMode="decimal" min={min} step={step} value={value} onChange={(e) => set(e.target.valueAsNumber)} className="t1-num text-center" />
          {suffix && <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-body-sm text-muted-foreground">{suffix}</span>}
        </div>
        <Button variant="outline" size="icon-sm" aria-label={`Increase ${label.toLowerCase()}`} onClick={() => set(+(value + step).toFixed(2))}>
          <Plus className="size-4" />
        </Button>
      </div>
    </Field>
  )
}

function Choice<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void
}) {
  const id = useId()
  return (
    <Field label={label}>
      <RadioGroup value={value} onValueChange={(v) => onChange(v as T)} aria-label={label} className="flex flex-wrap gap-4">
        {options.map((o) => (
          <div key={o.value} className="flex items-center gap-2">
            <RadioGroupItem value={o.value} id={`${id}-${o.value}`} />
            <Label htmlFor={`${id}-${o.value}`} className="text-body-sm">{o.label}</Label>
          </div>
        ))}
      </RadioGroup>
    </Field>
  )
}

export function ConfigPanel({
  unit, walls, selectedId, model, showSetup, marginMm,
  onUnit, onSelect, onAdd, onRemove, onWall, onFit, onPreset, onPickModel, onUpload,
}: {
  unit: Unit
  walls: Wall[]
  selectedId: string
  model: LedModel
  /** Show the indoor/outdoor choice; only when the catalog has both. */
  showSetup: boolean
  /** Where the screen sits now: gap from the wall's left and top edges. */
  marginMm: Point
  onUnit: (u: Unit) => void
  onSelect: (id: string) => void
  onAdd: () => void
  onRemove: (id: string) => void
  onWall: (patch: Partial<Wall>) => void
  onFit: () => void
  onPreset: (p: ResolutionPreset) => void
  onPickModel: () => void
  onUpload: (file: File) => void
}) {
  const fileId = useId()
  const nameId = useId()
  const selected = walls.find((w) => w.id === selectedId) ?? walls[0]
  const { wallMm } = selected
  const inUnit = (mm: number) => +toUnit(mm, unit).toFixed(2)
  const setSize = (axis: 'w' | 'h') => (v: number) => onWall({ wallMm: { ...wallMm, [axis]: v * MM_PER[unit] } })
  const setPos = (axis: 'x' | 'y') => (v: number) => onWall({ offsetMm: { ...marginMm, [axis]: Math.round(v * MM_PER[unit]) } })

  return (
    <div className="flex flex-col gap-4">
      <Section title="Unit">
        <Choice label="Unit" value={unit} onChange={onUnit} options={[{ value: 'm', label: 'Meter' }, { value: 'ft', label: 'Feet' }]} />
      </Section>

      <Section
        title="Walls"
        action={
          <Button variant="outline" size="sm" onClick={onAdd} disabled={walls.length >= MAX_WALLS}>
            <T1Icon.create className="size-4" />
            Add wall
          </Button>
        }
      >
        <ul aria-label="Walls" className="flex flex-col gap-1">
          {walls.map((w) => {
            const active = w.id === selected.id
            return (
              <li key={w.id} className="flex items-center gap-1">
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelect(w.id)}
                  className={cn(
                    'flex min-w-0 flex-1 flex-col rounded-lg px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active ? 'bg-primary-soft text-primary' : 'hover:bg-muted',
                  )}
                >
                  <span className="truncate text-label-sm">{wallLabel(w)}</span>
                  <span className="t1-num truncate text-caption-2xs text-muted-foreground">
                    {inUnit(w.wallMm.w)} × {inUnit(w.wallMm.h)} {unit} · {w.modelId} · {w.cols} × {w.rows}
                  </span>
                </button>
                <Button variant="ghost" size="icon-sm" aria-label={`Remove ${wallLabel(w)}`} disabled={walls.length === 1} onClick={() => onRemove(w.id)}>
                  <T1Icon.delete className="size-4" />
                </Button>
              </li>
            )
          })}
        </ul>
        <Field label="Wall name" htmlFor={nameId}>
          <Input id={nameId} value={selected.name} maxLength={40} placeholder="Wall name" onChange={(e) => onWall({ name: e.target.value })} />
        </Field>
        {walls.length >= MAX_WALLS && <p className="text-body-sm text-muted-foreground">Up to {MAX_WALLS} walls.</p>}
      </Section>

      <Section title="Wall size">
        {showSetup && (
          <Choice
            label="Wall setup"
            value={selected.environment}
            onChange={(e) => onWall({ environment: e })}
            options={[{ value: 'indoor', label: 'Indoor' }, { value: 'outdoor', label: 'Outdoor' }]}
          />
        )}
        <Stepper label="Wall width" value={inUnit(wallMm.w)} onChange={setSize('w')} step={0.1} min={0.1} suffix={unit} />
        <Stepper label="Wall height" value={inUnit(wallMm.h)} onChange={setSize('h')} step={0.1} min={0.1} suffix={unit} />
      </Section>

      <Section
        title="Position"
        action={<Button variant="outline" size="sm" onClick={() => onWall({ offsetMm: undefined })} disabled={!selected.offsetMm}>Center</Button>}
      >
        <Stepper label="From left" value={inUnit(marginMm.x)} onChange={setPos('x')} step={0.1} min={0} suffix={unit} />
        <Stepper label="From top" value={inUnit(marginMm.y)} onChange={setPos('y')} step={0.1} min={0} suffix={unit} />
        <p className="text-body-sm text-muted-foreground">Or drag the screen on the blueprint. Hold Shift to move along one axis.</p>
      </Section>

      <Section title="Display" action={<Button variant="outline" size="sm" onClick={onFit}>Fit to wall</Button>}>
        <Field label="Model">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-label-sm">{model.id}</span>
            <Button variant="link" size="sm" className="px-0" onClick={onPickModel}>Select model</Button>
          </div>
        </Field>
        <Stepper label="Columns" value={selected.cols} onChange={(v) => onWall({ cols: Math.round(v), preset: 'none' })} />
        <Stepper label="Rows" value={selected.rows} onChange={(v) => onWall({ rows: Math.round(v), preset: 'none' })} />
        <Choice
          label="Resolution"
          value={selected.preset}
          onChange={onPreset}
          options={[{ value: 'none', label: 'None' }, { value: 'FHD', label: 'FHD' }, { value: 'UHD', label: 'UHD' }]}
        />
      </Section>

      <Section title="Content">
        <Choice
          label="Content type"
          value={selected.content}
          onChange={(c) => onWall({ content: c })}
          options={[{ value: 'sample', label: 'Sample' }, { value: 'none', label: 'No image' }, { value: 'custom', label: 'Custom' }]}
        />
        {selected.content === 'custom' && (
          <Field label="File">
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" asChild>
                <label htmlFor={fileId} className="cursor-pointer">
                  <T1Icon.upload className="size-4" />
                  Upload image or video
                </label>
              </Button>
              <input
                id={fileId}
                type="file"
                accept="image/*,video/*"
                className="sr-only"
                onChange={(e) => e.target.files?.[0] && onUpload(e.target.files[0])}
              />
              {selected.upload && <span className="truncate text-body-sm text-muted-foreground">{selected.upload.name}</span>}
            </div>
          </Field>
        )}
      </Section>
    </div>
  )
}
