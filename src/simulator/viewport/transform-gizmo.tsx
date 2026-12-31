import { Vector3 } from 'three'
import type { PointerEvent } from 'react'
import { sceneCamera } from '../scene/camera'
import { axisDirection } from '../commands/transforms'
import type { Body, VertexOffset, View } from '../scene/model'
import { moveAxes, type MoveAxis } from '../scene/types'

export function TransformGizmo({ tool, point, view, width, height, localBody, begin, move, finish }: {
  tool: 'move' | 'rotate' | 'scale'; point: VertexOffset; view: View; width: number; height: number; localBody?: Body
  begin: (axis: MoveAxis, event?: PointerEvent<HTMLButtonElement>) => boolean
  move: (event: PointerEvent<HTMLButtonElement>) => void
  finish: (confirmed: boolean) => void
}) {
  if (!width || !height) return null
  const camera = sceneCamera(view, width / height)
  const origin = new Vector3(...point)
  const screen = (value: Vector3) => {
    const projected = value.project(camera)
    return { x: (projected.x + 1) * width / 2, y: (1 - projected.y) * height / 2, depth: projected.z }
  }
  const center = screen(origin.clone())
  if (center.depth < -1 || center.depth > 1) return null
  return <div className={`viewport-transform-gizmo viewport-transform-${tool}`} style={{ left: center.x, top: center.y }}>
    {moveAxes.map(axis => {
      const direction = new Vector3(...axisDirection(axis, localBody))
      const along = screen(origin.clone().addScaledVector(direction, view.distance * 0.06))
      const x = along.x - center.x, y = along.y - center.y
      const length = Math.min(52, Math.hypot(x, y))
      if (length < 8 && tool !== 'rotate') return null
      const angle = Math.atan2(y, x)
      const label = `${tool[0].toUpperCase()}${tool.slice(1)} ${axis}`
      return <button type="button" className="viewport-transform-handle" key={axis} data-axis={axis}
        title={label} aria-label={label} style={{ rotate: `${angle}rad`, width: tool === 'rotate' ? 77 : length,
          scale: tool === 'rotate' ? `1 ${Math.max(0.25, 1 - length / 58)}` : undefined }}
        onClick={event => { if (!event.detail) begin(axis) }}
        onPointerDown={event => {
          if (event.button !== 0 || !event.isPrimary || !begin(axis, event)) return
          event.preventDefault()
          event.currentTarget.setPointerCapture(event.pointerId)
        }} onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) move(event) }}
        onPointerUp={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) finish(true) }}
        onPointerCancel={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) finish(false) }}
      />
    })}
  </div>
}
