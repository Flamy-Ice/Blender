import { useRef, type PointerEvent, type ReactNode } from 'react'
import { Hand, Minus, Plus, ScanLine } from 'lucide-react'
import type { View } from '../scene/model'
import type { Viewpoint } from '../scene/camera'

type NavigationMode = 'orbit' | 'pan' | 'zoom'

function DragHandle({ label, className, children, onDrag, onClick, onEnd }: {
  label: string; className?: string; children: ReactNode
  onDrag: (x: number, y: number) => void; onClick?: () => void; onEnd: () => void
}) {
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null)
  function move(event: PointerEvent<HTMLButtonElement>) {
    const active = drag.current
    if (!active || active.id !== event.pointerId) return
    const x = event.clientX - active.x, y = event.clientY - active.y
    if (!active.moved && Math.hypot(x, y) < 3) return
    drag.current = { id: active.id, x: event.clientX, y: event.clientY, moved: true }
    onDrag(x, y)
  }
  function release(event: PointerEvent<HTMLButtonElement>, commit: boolean) {
    const active = drag.current
    if (!active || active.id !== event.pointerId) return
    drag.current = null
    if (commit && active.moved) onEnd()
    else if (commit) onClick?.()
  }
  return <button type="button" className={className} title={label} aria-label={label}
    onClick={event => { if (!event.detail) onClick?.() }}
    onPointerDown={event => {
      if (event.button !== 0 || !event.isPrimary) return
      drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false }
      event.currentTarget.setPointerCapture(event.pointerId)
    }} onPointerMove={move} onPointerUp={event => release(event, true)}
    onPointerCancel={event => release(event, false)}>{children}</button>
}

export function NavigationGizmo({ view, select, drag, finish, projection, zoom }: {
  view: View; select: (direction: Viewpoint) => void
  drag: (mode: NavigationMode, x: number, y: number) => void; finish: (mode: NavigationMode) => void
  projection: () => void; zoom: () => void
}) {
  const { azimuth, elevation } = view
  const axes = [
    { name: 'X', x: Math.cos(azimuth), y: Math.sin(azimuth) * Math.sin(elevation),
      depth: Math.sin(azimuth) * Math.cos(elevation), views: ['right', 'left'] as const },
    { name: 'Y', x: Math.sin(azimuth), y: -Math.cos(azimuth) * Math.sin(elevation),
      depth: -Math.cos(azimuth) * Math.cos(elevation), views: ['back', 'front'] as const },
    { name: 'Z', x: 0, y: -Math.cos(elevation), depth: Math.sin(elevation), views: ['top', 'bottom'] as const },
  ]
  const points = axes.flatMap(({ name, x, y, depth, views }) => [
    { name, x, y, depth, direction: views[0], positive: true },
    { name, x: -x, y: -y, depth: -depth, direction: views[1], positive: false },
  ]).sort((a, b) => a.depth - b.depth)
  const axisDrag = (x: number, y: number) => drag('orbit', x, y)
  const endOrbit = () => finish('orbit')
  return <div className="viewport-navigation" aria-label="View Navigation">
    <div className="viewport-axes">
      <DragHandle label="Orbit View" className="viewport-orbit-disc" onDrag={axisDrag} onEnd={endOrbit}>{null}</DragHandle>
      {points.map(({ name, x, y, direction, positive, depth }) => {
        const extent = Math.hypot(x, y) * 23
        if (extent < 1 && depth < 0) return null
        return <div key={direction} data-axis={name} data-negative={!positive || undefined}>
          {positive && <i style={{ width: extent, rotate: `${Math.atan2(y, x)}rad` }} />}
          <div className="viewport-axis-point" style={{ left: 32 + x * 23, top: 32 + y * 23 }}>
            <DragHandle label={`View ${direction}`} onDrag={axisDrag} onEnd={endOrbit} onClick={() => select(direction)}>
              {positive ? name : null}
            </DragHandle>
          </div>
        </div>
      })}
    </div>
    <div className="viewport-navigation-tools">
      <DragHandle label="Zoom View" onDrag={(x, y) => drag('zoom', x, y)} onClick={zoom} onEnd={() => finish('zoom')}>
        <Plus size={14} aria-hidden="true" />
      </DragHandle>
      <DragHandle label="Pan View" onDrag={(x, y) => drag('pan', x, y)} onEnd={() => finish('pan')}>
        <Hand size={13} aria-hidden="true" />
      </DragHandle>
      <button type="button" title="Perspective/Orthographic" aria-label="Perspective/Orthographic" aria-pressed={view.ortho} onClick={projection}>
        {view.ortho ? <Minus size={14} aria-hidden="true" /> : <ScanLine size={14} aria-hidden="true" />}
      </button>
    </div>
  </div>
}
