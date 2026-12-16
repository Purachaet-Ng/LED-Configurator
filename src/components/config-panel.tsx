import { useId, type ReactNode } from 'react'
import { Minus, Plus } from 'lucide-react'
import { T1Icon } from '@rdthunderthailand/thunderone-theme/icons'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { PEOPLE_COLORS, type Person } from '@/lib/collab'
import {
  formatDelta, formatLength, MAX_WALLS, orient, sizeOptions, toM, wallLabel,
  type LedModel, type Point, type ResolutionPreset, type Size, type Wall,
} from '@/lib/led'

type SizeOption = ReturnType<typeof sizeOptions>[number]

const sizeKey = (m: LedModel) => `${m.cabinetMm.w}x${m.cabinetMm.h}`
/** "P2.5 GOB": pitch plus the variant from the series name, so same-pitch modules stay apart. */
const pitchLabel = (m: LedModel) => `P${m.pitchMm}${m.series.includes('·') ? ` ${m.series.split('·')[1].trim()}` : ''}`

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
  walls, selectedId, people, model, models, showSetup, marginMm, screenMm, options,
  onSelect, onAdd, onRemove, onWall, onFit, onPreset, onUpload, onUseOption,
}: {
  walls: Wall[]
  selectedId: string
  /** Others in the room and the wall each one is on. */
  people: Person[]
  model: LedModel
  models: LedModel[]
  /** Show the indoor/outdoor choice; only when the catalog has both. */
  showSetup: boolean
  /** Where the screen sits now: gap from the wall's left and top edges. */
  marginMm: Point
  screenMm: Size
  /** Closest fit to the requested size for each module size; empty when none is requested. */
  options: SizeOption[]
  onUseOption: (o: SizeOption) => void
  onSelect: (id: string) => void
  onAdd: () => void
  onRemove: (id: string) => void
  onWall: (patch: Partial<Wall>) => void
  onFit: () => void
  onPreset: (p: ResolutionPreset) => void
  onUpload: (file: File) => void
}) {
  const fileId = useId()
  const nameId = useId()
  const selected = walls.find((w) => w.id === selectedId) ?? walls[0]
  const { wallMm } = selected
  const setSize = (axis: 'w' | 'h') => (v: number) => onWall({ wallMm: { ...wallMm, [axis]: v * 1000 } })
  const target = selected.targetMm
  const usable = models.filter((m) => m.environment === selected.environment)
  // One entry per module size, at the pitch nearest the current one, sized to the request (or the current screen).
  const sizes = sizeOptions(usable, model, target ?? screenMm)
  const pitches = usable.filter((m) => sizeKey(orient(m, selected.rotated)) === sizeKey(model))
  const pickSize = (key: string) => {
    const o = sizes.find((s) => sizeKey(s.model) === key)
    if (!o) return
    // An FHD/UHD preset re-sizes itself for the new module; otherwise keep the screen near the same size.
    const module = { modelId: o.model.id, rotated: o.rotated }
    onWall(selected.preset === 'none' ? { ...module, cols: o.cols, rows: o.rows } : module)
  }
  const setTarget = (axis: 'w' | 'h') => (v: number) => target && onWall({ targetMm: { ...target, [axis]: v * 1000 } })
  const setPos = (axis: 'x' | 'y') => (v: number) => onWall({ offsetMm: { ...marginMm, [axis]: Math.round(v * 1000) } })

  return (
    <div className="flex flex-col gap-4">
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
            const here = people.filter((p) => p.wallId === w.id)
            return (
              <li key={w.id} className="flex items-center gap-1">
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelect(w.id)}
                  className={cn(
                    'flex min-w-0 flex-1 flex-col rounded-lg px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active ? 'bg-primary-soft text-primary' : 'hover:bg-muted',
                    here.length > 0 && `ring-2 ${PEOPLE_COLORS[here[0].color].ring}`,
                  )}
                >
                  <span className="flex items-center gap-2">
                    <span className="truncate text-label-sm">{wallLabel(w)}</span>
                    {here.map((p) => (
                      <span key={p.id} className="flex shrink-0 items-center gap-1 text-caption-2xs text-muted-foreground" title={`${p.name} is editing this wall`}>
                        <span className={cn('size-2 rounded-full', PEOPLE_COLORS[p.color].dot)} />
                        {p.name}
                      </span>
                    ))}
                  </span>
                  <span className="t1-num truncate text-caption-2xs text-muted-foreground">
                    {toM(w.wallMm.w)} × {toM(w.wallMm.h)} m · {w.modelId} · {w.cols} × {w.rows}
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
        <Stepper label="Wall width" value={toM(wallMm.w)} onChange={setSize('w')} step={0.1} min={0.1} suffix="m" />
        <Stepper label="Wall height" value={toM(wallMm.h)} onChange={setSize('h')} step={0.1} min={0.1} suffix="m" />
      </Section>

      <Section
        title="Requested size"
        action={
          target
            ? <Button variant="ghost" size="sm" onClick={() => onWall({ targetMm: undefined })}>Clear</Button>
            : <Button variant="outline" size="sm" onClick={() => onWall({ targetMm: screenMm })}>Add</Button>
        }
      >
        {!target ? (
          <p className="text-body-sm text-muted-foreground">
            Enter the screen size you need. Modules come in fixed sizes, so the closest fit can be a little over or under.
          </p>
        ) : (
          <>
            <Stepper label="Width" value={toM(target.w)} onChange={setTarget('w')} step={0.1} min={0.1} suffix="m" />
            <Stepper label="Height" value={toM(target.h)} onChange={setTarget('h')} step={0.1} min={0.1} suffix="m" />
            <p className="text-label-section uppercase text-muted-foreground">Closest fit by module size</p>
            <ul className="flex flex-col gap-2">
              {options.map((o) => {
                const active = o.model.id === model.id && o.rotated === !!selected.rotated && o.cols === selected.cols && o.rows === selected.rows
                return (
                  <li key={sizeKey(o.model)} className={cn('flex items-center justify-between gap-3 rounded-lg border p-3', active ? 'border-primary bg-primary-soft' : 'border-border')}>
                    <div className="min-w-0">
                      <div className="text-label-sm">Module {o.model.cabinetMm.w} × {o.model.cabinetMm.h} mm{o.rotated && ' (rotated)'} · P{o.model.pitchMm}</div>
                      <div className="t1-num text-body-sm text-muted-foreground">
                        {o.cols} × {o.rows} = {formatLength(o.screenMm.w)} × {formatLength(o.screenMm.h)}
                      </div>
                      <div className="t1-num text-body-sm text-muted-foreground">
                        Width {formatDelta(o.deviationMm.w)} · Height {formatDelta(o.deviationMm.h)}
                      </div>
                    </div>
                    <Button variant="outline" size="sm" disabled={active} onClick={() => onUseOption(o)}>{active ? 'In use' : 'Use'}</Button>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </Section>

      <Section title="Display" action={<Button variant="outline" size="sm" onClick={onFit}>Fit to wall</Button>}>
        <Field label="Module">
          <div className="flex gap-2">
            <Select value={sizeKey(model)} onValueChange={pickSize}>
              <SelectTrigger aria-label="Module size" className="min-w-0 flex-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                {sizes.map(({ model: m, rotated }) => (
                  <SelectItem key={sizeKey(m)} value={sizeKey(m)}>{m.cabinetMm.w} × {m.cabinetMm.h} mm{rotated && ' (rotated)'}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={model.id} onValueChange={(id) => onWall({ modelId: id })}>
              <SelectTrigger aria-label="Pixel pitch" className="min-w-0 flex-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                {pitches.map((m) => (
                  <SelectItem key={m.id} value={m.id}>{pitchLabel(m)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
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

      <Section
        title="Position"
        action={<Button variant="outline" size="sm" onClick={() => onWall({ offsetMm: undefined })} disabled={!selected.offsetMm}>Center</Button>}
      >
        <Stepper label="From left" value={toM(marginMm.x)} onChange={setPos('x')} step={0.1} min={0} suffix="m" />
        <Stepper label="From top" value={toM(marginMm.y)} onChange={setPos('y')} step={0.1} min={0} suffix="m" />
        <p className="text-body-sm text-muted-foreground">Or drag the screen on the blueprint. Hold Shift to move along one axis.</p>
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
