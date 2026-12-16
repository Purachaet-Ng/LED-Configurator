import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Background, Controls, Panel, ReactFlow, ReactFlowProvider, ViewportPortal, useNodesState, useReactFlow,
  type Edge, type Node,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { MessageSquarePlus, MousePointer2, Users } from 'lucide-react'
import { AppShell } from '@/components/app-shell'
import { CollabDialog, type Everyone } from '@/components/collab-dialog'
import { Button } from '@/components/ui/button'
import {
  defaultPhotoPos, defaultWallPos, MAX_PHOTOS_PER_WALL, messagesOf, photosOf, posId,
  type CommentItem, type MsgItem, type PhotoItem, type PosItem,
} from '@/lib/board'
import { COLLAB_AVAILABLE, PEOPLE_COLORS, useCollab } from '@/lib/collab'
import { shrinkImage } from '@/lib/image'
import { calcWall, orient, type Wall } from '@/lib/led'
import { encodeState } from '@/lib/share'
import { useBoard } from '@/lib/use-board'
import { byId, loadInitial, models, STORE_KEY } from '@/lib/walls-store'
import { cn } from '@/lib/utils'
import { nodeTypes, type CommentNodeData, type PhotoNodeData, type WallNodeData } from './nodes'

const rid = (p: string) => `${p}${Math.random().toString(36).slice(2, 9)}`

function Board({ walls, collab }: { walls: Wall[]; collab: ReturnType<typeof useCollab> }) {
  const board = useBoard(collab.room, collab.me)
  const { screenToFlowPosition } = useReactFlow()
  const [placing, setPlacing] = useState(false)
  const [fresh, setFresh] = useState<string | null>(null) // the comment just placed: opens by itself
  const [notice, setNotice] = useState<string | null>(null)
  const { put, remove, sendCursor } = board
  const you = collab.me

  const { visible } = board
  const items = useMemo(() => visible(walls.map((w) => w.id)), [visible, walls])
  const wallPos = useCallback(
    (w: Wall, index: number) => {
      const p = items.find((i): i is PosItem => i.kind === 'pos' && i.id === posId(w.id))
      return p ? { x: p.x, y: p.y } : defaultWallPos(index)
    },
    [items],
  )

  const addPhoto = useCallback(
    async (wall: Wall, index: number, file: File) => {
      const have = photosOf(items, wall.id)
      if (have.length >= MAX_PHOTOS_PER_WALL) return setNotice(`A wall holds up to ${MAX_PHOTOS_PER_WALL} photos.`)
      const src = await shrinkImage(file)
      if (!src) return setNotice('That file could not be used as a picture.')
      setNotice(null)
      const at = defaultPhotoPos(wallPos(wall, index), have.length)
      put({ id: rid('p'), kind: 'photo', wallId: wall.id, name: file.name.replace(/\.[^.]+$/, '').slice(0, 40), src, ...at, at: 0 })
    },
    [items, put, wallPos],
  )

  const derived = useMemo(() => {
    const nodes: Node[] = []
    const edges: Edge[] = []
    walls.forEach((wall, i) => {
      const model = orient(byId(wall.modelId), wall.rotated)
      const data: WallNodeData = {
        wall, model, result: calcWall(model, wall.cols, wall.rows, wall.wallMm, wall.offsetMm), photos: photosOf(items, wall.id).length,
        onPhoto: (f) => void addPhoto(wall, i, f),
      }
      nodes.push({ id: wall.id, type: 'wall', position: wallPos(wall, i), data, draggable: true })
    })
    for (const it of items) {
      if (it.kind === 'photo') {
        const data: PhotoNodeData = { item: it, onRemove: () => remove(it.id) }
        nodes.push({ id: it.id, type: 'photo', position: { x: it.x, y: it.y }, data })
        edges.push({ id: `e-${it.id}`, source: it.wallId, target: it.id, style: { stroke: 'var(--border)', strokeDasharray: '4 4' } })
      } else if (it.kind === 'comment') {
        const data: CommentNodeData = {
          item: it,
          messages: messagesOf(items, it.id),
          autoOpen: it.id === fresh,
          you: you.name,
          onReply: (text) => put({ id: rid('m'), kind: 'msg', commentId: it.id, author: you.name, color: you.color, text, at: 0 }),
          onResolve: () => put({ ...it, resolved: !it.resolved }),
          onDelete: () => remove(it.id, ...messagesOf(items, it.id).map((m) => m.id)),
        }
        nodes.push({ id: it.id, type: 'comment', position: { x: it.x, y: it.y }, data, zIndex: 10 })
      }
    }
    return { nodes, edges }
  }, [walls, items, wallPos, addPhoto, remove, put, you, fresh])

  // Keep the sizes React Flow measured; take everything else from the board.
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(derived.nodes)
  useEffect(() => {
    setNodes((prev) => derived.nodes.map((n) => ({ ...prev.find((p) => p.id === n.id), ...n })))
  }, [derived.nodes, setNodes])

  // A dragged node moves for everyone as it goes.
  const onNodeDrag = useCallback(
    (_: unknown, node: Node) => {
      const x = Math.round(node.position.x)
      const y = Math.round(node.position.y)
      const found = items.find((i) => i.id === node.id)
      if (found && (found.kind === 'photo' || found.kind === 'comment')) put({ ...(found as PhotoItem | CommentItem), x, y })
      else if (walls.some((w) => w.id === node.id)) put({ id: posId(node.id), kind: 'pos', x, y, at: 0 })
    },
    [items, walls, put],
  )

  const onPaneClick = (e: React.MouseEvent) => {
    if (!placing) return
    const p = screenToFlowPosition({ x: e.clientX, y: e.clientY })
    const id = rid('c')
    put({ id, kind: 'comment', x: Math.round(p.x), y: Math.round(p.y), resolved: false, author: you.name, color: you.color, at: 0 })
    setFresh(id)
    setPlacing(false)
  }

  const cursors = Object.values(board.cursors)
  const personOf = (id: string) => board.people.find((p) => p.id === id)
  const count = items.filter((i): i is MsgItem => i.kind === 'msg').length

  return (
    <div className={cn('absolute inset-0', placing && '[&_.react-flow__pane]:cursor-crosshair')}>
      <ReactFlow
        nodes={nodes}
        edges={derived.edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onNodeDrag={onNodeDrag}
        onNodeDragStop={onNodeDrag}
        onPaneClick={onPaneClick}
        onMouseMove={(e) => sendCursor(screenToFlowPosition({ x: e.clientX, y: e.clientY }))}
        onMouseLeave={() => sendCursor(null)}
        fitView
        fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
        minZoom={0.15}
        maxZoom={2}
        deleteKeyCode={null}
        nodesConnectable={false}
        elementsSelectable={false}
        proOptions={{ hideAttribution: true }}
      >
        <Background />
        <Controls showInteractive={false} />
        <Panel position="top-left" className="flex items-center gap-2">
          <Button variant={placing ? 'default' : 'outline'} size="sm" onClick={() => setPlacing((p) => !p)}>
            <MessageSquarePlus className="size-4" />
            {placing ? 'Click the board to place' : 'Add comment'}
          </Button>
          <span className="rounded-md bg-card/90 px-2 py-1 text-caption-2xs text-muted-foreground">
            {walls.length} wall{walls.length === 1 ? '' : 's'} · {items.filter((i) => i.kind === 'photo').length} photos · {count} messages
          </span>
          {notice && <span className="rounded-md bg-danger-soft px-2 py-1 text-caption-2xs text-danger">{notice}</span>}
        </Panel>
        <ViewportPortal>
          {cursors.map((c) => {
            const p = personOf(c.id)
            const color = PEOPLE_COLORS[p?.color ?? 0]
            return (
              <div key={c.id} className="pointer-events-none absolute z-50 flex items-start gap-1" style={{ transform: `translate(${c.x}px, ${c.y}px)` }}>
                <MousePointer2 className={cn('size-5 fill-current', color.text)} />
                <span className={cn('rounded-full px-2 py-0.5 text-caption-2xs text-primary-foreground', color.dot)}>{p?.name ?? 'Guest'}</span>
              </div>
            )
          })}
        </ViewportPortal>
      </ReactFlow>
      <BoardPeople people={board.people} you={you} live={board.live} />
    </div>
  )
}

function BoardPeople({ people, you, live }: { people: { id: string; name: string; color: number }[]; you: { name: string; color: number }; live: boolean }) {
  if (!live) return null
  return (
    <ul aria-label="People online" className="absolute right-3 bottom-3 z-10 flex items-center gap-1">
      {[{ id: 'you', name: `${you.name} (you)`, color: you.color }, ...people].map((p) => (
        <li key={p.id} className="flex items-center gap-1.5 rounded-full bg-card px-2 py-1 text-caption-2xs shadow-sm">
          <span className={cn('size-2 rounded-full', PEOPLE_COLORS[p.color].dot)} />
          <span className="max-w-24 truncate">{p.name}</span>
        </li>
      ))}
    </ul>
  )
}

export default function BoardPage() {
  const [{ walls: start }] = useState(loadInitial)
  const [walls, setWalls] = useState<Wall[]>(start)
  const collab = useCollab(walls, setWalls, models, walls[0].id)
  const [showCollab, setShowCollab] = useState(false)
  const everyone: Everyone[] = [{ ...collab.me, wallId: null, you: true }, ...collab.people.map((p) => ({ ...p, you: false }))]
  const saved = useRef(false)

  // Wall edits that arrive in a room are kept in this browser, same as in the configurator.
  useEffect(() => {
    if (!saved.current) return void (saved.current = true)
    try {
      localStorage.setItem(STORE_KEY, encodeState(walls))
    } catch {
      // storage full or blocked
    }
  }, [walls])

  return (
    <AppShell
      active="board"
      bleed
      subtitle="Every wall, reference photo and comment in one place"
      actions={
        COLLAB_AVAILABLE && (
          <Button variant={collab.room ? 'secondary' : 'ghost'} size="sm" onClick={() => setShowCollab(true)}>
            <Users className="size-4" />
            {collab.room ? 'Live' : 'Collaborate'}
          </Button>
        )
      }
      status={
        <>
          <span>Board: walls come from the configurator</span>
          <span>{collab.room ? `Room ${collab.room}` : 'Not shared'}</span>
        </>
      }
    >
      <CollabDialog open={showCollab} onOpenChange={setShowCollab} room={collab.room} everyone={everyone} walls={walls} onCreate={collab.start} onJoin={collab.join} onLeave={collab.leave} />
      <ReactFlowProvider>
        <Board walls={walls} collab={collab} />
      </ReactFlowProvider>
    </AppShell>
  )
}
