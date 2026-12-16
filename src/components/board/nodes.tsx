import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react'
import { Check, ImagePlus, MessageSquare, Trash2, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MAX_PHOTOS_PER_WALL, type CommentItem, type MsgItem, type PhotoItem } from '@/lib/board'
import { PEOPLE_COLORS } from '@/lib/collab'
import { formatLength, formatNumber, wallLabel, type LedModel, type Wall, type WallResult } from '@/lib/led'
import { cn } from '@/lib/utils'

export type WallNodeData = { wall: Wall; model: LedModel; result: WallResult; photos: number; onPhoto: (file: File) => void }
export type PhotoNodeData = { item: PhotoItem; onRemove: () => void }
export type CommentNodeData = { item: CommentItem; messages: MsgItem[]; autoOpen: boolean; you: string; onReply: (text: string) => void; onResolve: () => void; onDelete: () => void }

export type WallNode = Node<WallNodeData, 'wall'>
export type PhotoNode = Node<PhotoNodeData, 'photo'>
export type CommentNode = Node<CommentNodeData, 'comment'>

/** A wall on the board: a drawing to scale (wall, screen inside it), its numbers, and a button for reference photos. */
export function WallCard({ data }: NodeProps<WallNode>) {
  const { wall, model, result, photos, onPhoto } = data
  const file = useRef<HTMLInputElement>(null)
  const { wallMm: W } = wall
  const { screenMm, marginMm } = result
  const pct = (v: number, of: number) => `${(v / of) * 100}%`
  return (
    <div className="w-80 rounded-xl border border-border bg-card p-3 shadow-sm">
      <Handle type="source" position={Position.Right} className="opacity-0" />
      <div className="flex items-center justify-between gap-2">
        <h3 className="truncate text-title-card">{wallLabel(wall)}</h3>
        <Badge variant={result.fitsWall ? 'secondary' : 'destructive'}>{result.fitsWall ? wall.environment : 'too big'}</Badge>
      </div>
      <div className="relative mt-2 w-full rounded-md border border-border bg-muted" style={{ aspectRatio: `${W.w} / ${W.h}` }}>
        <div
          className="absolute bg-linear-to-br from-primary via-chart-2 to-chart-4"
          style={{ left: pct(marginMm.x, W.w), top: pct(marginMm.y, W.h), width: pct(screenMm.w, W.w), height: pct(screenMm.h, W.h) }}
        />
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-0.5 text-body-sm">
        <dt className="text-muted-foreground">Wall</dt>
        <dd>{formatLength(W.w)} × {formatLength(W.h)}</dd>
        <dt className="text-muted-foreground">Screen</dt>
        <dd>{formatLength(screenMm.w)} × {formatLength(screenMm.h)}</dd>
        <dt className="text-muted-foreground">Resolution</dt>
        <dd>{formatNumber(result.resolution.w)} × {formatNumber(result.resolution.h)} px</dd>
        <dt className="text-muted-foreground">Module</dt>
        <dd className="truncate" title={model.id}>{model.series} P{model.pitchMm} · {result.cabinets}×</dd>
      </dl>
      <div className="nodrag mt-2 flex items-center justify-between gap-2">
        <span className="text-caption-2xs text-muted-foreground">Photos {photos}/{MAX_PHOTOS_PER_WALL}</span>
        <Button variant="outline" size="sm" disabled={photos >= MAX_PHOTOS_PER_WALL} onClick={() => file.current?.click()}>
          <ImagePlus className="size-4" />
          Add photo
        </Button>
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) onPhoto(f)
            e.target.value = ''
          }}
        />
      </div>
    </div>
  )
}

/** A reference photo (idea or real site) tied to a wall. */
export function PhotoCard({ data }: NodeProps<PhotoNode>) {
  const { item, onRemove } = data
  return (
    <div className="group w-56 overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <Handle type="target" position={Position.Left} className="opacity-0" />
      <img src={item.src} alt={item.name} draggable={false} className="block w-full" />
      <div className="flex items-center justify-between gap-2 px-2 py-1">
        <span className="truncate text-caption-2xs text-muted-foreground">{item.name || 'Photo'}</span>
        <Button variant="ghost" size="icon-sm" aria-label="Remove photo" className="nodrag" onClick={onRemove}>
          <Trash2 className="size-4" />
        </Button>
      </div>
    </div>
  )
}

/** A pinned comment: a round pin that opens into its thread. */
export function CommentPin({ data }: NodeProps<CommentNode>) {
  const { item, messages, autoOpen, you, onReply, onResolve, onDelete } = data
  const [open, setOpen] = useState(autoOpen)
  const [text, setText] = useState('')
  const input = useRef<HTMLInputElement>(null)
  // A new node is hidden until React Flow has measured it, so focus a moment after it opens.
  useEffect(() => {
    if (!open) return
    const t = setTimeout(() => input.current?.focus(), 100)
    return () => clearTimeout(t)
  }, [open])
  const dot = PEOPLE_COLORS[item.color].dot
  const send = () => {
    if (!text.trim()) return
    onReply(text.trim())
    setText('')
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      send()
    }
  }
  return (
    <div className="relative">
      <button
        type="button"
        aria-label={`Comment by ${item.author}, ${messages.length} message${messages.length === 1 ? '' : 's'}`}
        onClick={() => setOpen((o) => !o)}
        className={cn('flex size-8 items-center justify-center rounded-full rounded-bl-none border-2 border-card text-primary-foreground shadow-md', dot, item.resolved && 'opacity-50')}
      >
        {item.resolved ? <Check className="size-4" /> : <MessageSquare className="size-4" />}
      </button>
      {open && (
        <div className="nodrag nowheel absolute top-10 left-0 z-10 flex w-64 cursor-default flex-col gap-2 rounded-xl border border-border bg-card p-3 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="text-label-sm">{item.resolved ? 'Resolved' : 'Comment'}</span>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon-sm" aria-label={item.resolved ? 'Reopen' : 'Resolve'} onClick={onResolve}>
                <Check className="size-4" />
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label="Delete comment" onClick={onDelete}>
                <Trash2 className="size-4" />
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={() => setOpen(false)}>
                <X className="size-4" />
              </Button>
            </div>
          </div>
          <ul className="flex max-h-48 flex-col gap-2 overflow-y-auto">
            {messages.map((m) => (
              <li key={m.id} className="flex flex-col">
                <span className="flex items-center gap-1.5 text-caption-2xs text-muted-foreground">
                  <span className={cn('size-2 rounded-full', PEOPLE_COLORS[m.color].dot)} />
                  {m.author === you ? `${m.author} (you)` : m.author}
                </span>
                <span className="text-body-sm break-words whitespace-pre-wrap">{m.text}</span>
              </li>
            ))}
            {messages.length === 0 && <li className="text-body-sm text-muted-foreground">No messages yet.</li>}
          </ul>
          <Input ref={input} value={text} maxLength={500} placeholder="Write a comment…" onChange={(e) => setText(e.target.value)} onKeyDown={onKey} />
        </div>
      )}
    </div>
  )
}

export const nodeTypes = { wall: WallCard, photo: PhotoCard, comment: CommentPin }
