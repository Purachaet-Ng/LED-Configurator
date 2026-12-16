import { useEffect, useRef, useState } from 'react'
import { Check, Copy, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PEOPLE_COLORS, ROOM_PREFIX, type Person } from '@/lib/collab'
import { wallLabel, type Wall } from '@/lib/led'

export interface Everyone extends Person { you: boolean }

/** Create a live room, copy its link, see who is in it, leave. */
export function CollabDialog({ open, onOpenChange, room, everyone, walls, onCreate, onJoin, onLeave }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Room id, or null when not in a room. */
  room: string | null
  /** You first, then the others in the room. */
  everyone: Everyone[]
  walls: Wall[]
  onCreate: () => void
  /** Join the room in a pasted link or id; false when it is not one. */
  onJoin: (text: string) => boolean
  onLeave: () => void
}) {
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle')
  const input = useRef<HTMLInputElement>(null)
  const [joinText, setJoinText] = useState('')
  const [joinError, setJoinError] = useState(false)
  const link = room ? `${location.origin}${location.pathname}${ROOM_PREFIX}${room}` : ''

  useEffect(() => {
    if (copy !== 'copied') return
    const t = setTimeout(() => setCopy('idle'), 2000)
    return () => clearTimeout(t)
  }, [copy])

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setCopy('copied')
    } catch {
      input.current?.select() // clipboard blocked: leave the link selected for Ctrl+C
      setCopy('failed')
    }
  }

  const join = () => {
    const ok = onJoin(joinText)
    setJoinError(!ok)
    if (ok) setJoinText('')
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-heading-dialog">{room ? 'Live room' : 'Work together live'}</DialogTitle>
          <DialogDescription>
            {room
              ? 'Send this link to the people you want to work with. Everyone who opens it edits these walls at the same time.'
              : 'Create a room to edit these walls with other people at the same time. You see each other’s changes and pointers as they happen.'}
          </DialogDescription>
        </DialogHeader>

        {room ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="room-link" className="text-label-sm">Room link</Label>
              <div className="flex items-center gap-2">
                <Input id="room-link" ref={input} readOnly value={link} onFocus={(e) => e.currentTarget.select()} className="t1-num" />
                <Button onClick={copyLink} variant={copy === 'copied' ? 'secondary' : 'default'} className="shrink-0">
                  {copy === 'copied' ? <Check className="size-4" /> : <Copy className="size-4" />}
                  {copy === 'copied' ? 'Copied' : 'Copy link'}
                </Button>
              </div>
              <p role="status" className="text-body-sm text-muted-foreground">
                {copy === 'failed' ? 'Could not copy automatically. The link is selected: press Ctrl+C.' : 'Anyone with this link can edit. Uploaded files stay on the device that added them.'}
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-label-sm">In this room ({everyone.length})</span>
              <ul aria-label="People in this room" className="flex flex-col gap-1">
                {everyone.map((p) => {
                  const wall = walls.find((w) => w.id === p.wallId)
                  return (
                    <li key={p.id} className="flex items-center gap-2 text-body-sm">
                      <span className={`size-2 shrink-0 rounded-full ${PEOPLE_COLORS[p.color].dot}`} />
                      <span className="truncate">{p.you ? `${p.name} (you)` : p.name}</span>
                      {wall && <span className="truncate text-muted-foreground">· {wallLabel(wall)}</span>}
                    </li>
                  )
                })}
              </ul>
              {everyone.length === 1 && <p className="text-body-sm text-muted-foreground">Nobody else yet. Waiting for someone to open the link.</p>}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <p className="text-body-sm text-muted-foreground">
              Creating a room gives you a link to send. Nothing is shared until someone opens it, and you can leave at any time.
            </p>
            <div className="flex flex-col gap-2 border-t border-border pt-4">
              <Label htmlFor="join-link" className="text-label-sm">Have a room link?</Label>
              <form
                className="flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  join()
                }}
              >
                <Input id="join-link" value={joinText} placeholder="Paste the link here" aria-invalid={joinError} aria-describedby="join-hint" onChange={(e) => { setJoinText(e.target.value); setJoinError(false) }} />
                <Button type="submit" variant="outline" disabled={!joinText.trim()} className="shrink-0">Join</Button>
              </form>
              <p id="join-hint" role="status" className={joinError ? 'text-body-sm text-destructive' : 'text-body-sm text-muted-foreground'}>
                {joinError ? 'That does not look like a room link. Ask for the link again.' : 'Joining replaces the walls on your screen with the room’s.'}
              </p>
            </div>
          </div>
        )}

        <DialogFooter>
          {room ? (
            <>
              <Button variant="outline" onClick={() => { onLeave(); onOpenChange(false) }}>Leave room</Button>
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button onClick={onCreate}>
                <Users className="size-4" />
                Create room
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
