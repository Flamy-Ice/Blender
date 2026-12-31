import { Vector3 } from 'three'
import { meshPointPosition, type Body, type SnapHit, type VertexOffset, type View } from '../scene/model'
import type { MoveAxis, TransformOrientation } from '../scene/types'
import { axisDirection, offsetMeshPoint, rotateBody, rotationTransform, scaleBody, scaleTransform, transformBody } from './transforms'
import { transformMeshIslands, transformMeshVertices } from './mesh'

export type Point = { x: number; y: number }
export type MoveModifiers = { ctrlKey?: boolean; shiftKey?: boolean }
export type VertexMove = {
  vertex: string; axis: MoveAxis | null; anchor: Point | null; input: string; distance: number; offset?: VertexOffset
  baseDistance?: number; baseOffset?: VertexOffset; vertices?: string[]; excludedAxis?: MoveAxis
  constraintOrientation?: TransformOrientation
  copies?: Body[]; fineControl?: boolean; snapped?: boolean; snapHit?: SnapHit
}
export type ObjectAdjustment = {
  operation: 'rotate' | 'scale'; axis: MoveAxis | null; exclude: boolean; input: string; constraintOrientation?: TransformOrientation
  pointerValue?: number; vertices?: string[]
}

export function adjustmentValue({ input, operation, pointerValue }: ObjectAdjustment) {
  const value = input ? Number(input.replace(',', '.')) : pointerValue ?? (operation === 'rotate' ? 0 : 1)
  return Number.isFinite(value) && (operation === 'rotate' || (value > 0 && value <= 8)) ? value : null
}

export function adjustBody(body: Body, view: View, { operation, axis, exclude, constraintOrientation, vertices }: ObjectAdjustment, value: number) {
  const local = constraintOrientation === 'Local'
  if (vertices) {
    const localBody = local ? body : undefined
    const transform = operation === 'rotate' ? rotationTransform(view, axis, value, localBody) : scaleTransform(axis, exclude, value, localBody)
    return transformMeshVertices(body, vertices, transform)
  }
  return operation === 'rotate' ? rotateBody(body, view, axis, value, local) : scaleBody(body, axis, exclude, value, local)
}

export function adjustSelection(bodies: Body[], selected: Body | undefined, view: View,
  adjustment: ObjectAdjustment, value: number, pivot?: VertexOffset, individualOrigins = false): Body[] {
  if (!selected) return bodies
  const { operation, axis, exclude, constraintOrientation, vertices } = adjustment
  const localBody = constraintOrientation === 'Local' ? selected : undefined
  const transform = operation === 'rotate' ? rotationTransform(view, axis, value, localBody) : scaleTransform(axis, exclude, value, localBody)
  return bodies.map(body => {
    if (vertices) {
      if (body.id !== selected.id) return body
      return individualOrigins ? transformMeshIslands(body, vertices, transform) : transformMeshVertices(body, vertices, transform, pivot)
    }
    if (!body.selected) return body
    if (!pivot) return adjustBody(body, view, adjustment, value)
    const changed = operation === 'scale' && !axis ? scaleBody(body, null, false, value) : transformBody(body, transform)
    const origin = new Vector3(...meshPointPosition(body, ''))
    const center = new Vector3(...pivot)
    const offset = origin.clone().sub(center).applyMatrix4(transform).add(center).sub(origin)
    return offsetMeshPoint(changed, '', offset.toArray())
  })
}

export type AdjustmentGesture = { center: Point; anchor: Point; base: number }

export function pointerAdjustment(operation: ObjectAdjustment['operation'], { center, anchor, base }: AdjustmentGesture,
  position: Point, fine: boolean) {
  if (operation === 'rotate') {
    const angle = (point: Point) => Math.atan2(point.y - center.y, point.x - center.x)
    const radians = angle(anchor) - angle(position)
    const degrees = Math.atan2(Math.sin(radians), Math.cos(radians)) * 180 / Math.PI
    return base + degrees * (fine ? 0.1 : 1)
  }
  const start = Math.hypot(anchor.x - center.x, anchor.y - center.y)
  const distance = Math.hypot(position.x - center.x, position.y - center.y)
  const delta = (distance - start) / (start >= 24 ? start : 90) * (fine ? 0.1 : 1)
  return Math.max(0.05, Math.min(8, base * (1 + delta)))
}
export function applyMove(body: Body, move: VertexMove, offset: VertexOffset) {
  return (move.vertices ?? [move.vertex]).reduce((next, vertex) => offsetMeshPoint(next, vertex, offset), body)
}

export function resolveVertexMove(move: VertexMove, body: Body | undefined) {
  const typed = move.input ? Number(move.input.replace(',', '.')) : move.distance
  const valid = !move.axis || Math.abs(typed) <= Number.MAX_SAFE_INTEGER
  const distance = valid ? typed : move.distance
  let offset = move.offset ?? [0, 0, 0] as VertexOffset
  if (move.axis) {
    const [x, y, z] = axisDirection(move.axis, move.constraintOrientation === 'Local' ? body : undefined)
    offset = [x * distance, y * distance, z * distance]
  }
  return { valid, distance, offset }
}
