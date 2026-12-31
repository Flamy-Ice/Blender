import { viewportGridSpacing } from '../scene/camera'
import { meshPointPosition, type Body, type VertexOffset, type View } from '../scene/model'
import { meshPointAxisDistance, meshPointViewOffset } from '../scene/movement-projection'
import { moveAxes, type SnapTarget } from '../scene/types'
import { axisDirection, componentAlong, moveMeshPoint, offsetMeshPoint } from './transforms'
import { closestMeshPoint, snapDistance, snapPointAtPointer, snapTranslation } from './snapping'
import type { MoveModifiers, Point, VertexMove } from './modal-transform'

type MovePreviewContext = {
  selected: Body; sceneBodies: readonly Body[]; view: View; width: number; height: number
  previous: Point | null; location: Point; modifiers?: MoveModifiers
  enabled: boolean; snapTarget: SnapTarget; absoluteSnap: boolean
}

export function previewMove(move: VertexMove, context: MovePreviewContext): VertexMove {
  const { selected, sceneBodies, view, width, height, previous, location, modifiers, enabled, snapTarget, absoluteSnap } = context
  const { axis, vertex } = move
  const fineControl = Boolean(modifiers?.shiftKey)
  const rebase = fineControl !== Boolean(move.fineControl)
  const anchor = rebase ? previous ?? move.anchor : move.anchor
  const snapped = enabled !== Boolean(modifiers?.ctrlKey)
  if (!anchor) {
    return { ...move, anchor: location, fineControl, snapped }
  }
  const speed = fineControl ? 0.1 : 1
  const dx = (location.x - anchor.x) * speed, dy = (location.y - anchor.y) * speed
  const local = move.constraintOrientation === 'Local'
  const baseOffset = (rebase ? move.offset : move.baseOffset) ?? [0, 0, 0] as VertexOffset
  const baseDistance = rebase ? move.distance : move.baseDistance ?? 0
  const snapHit = snapped && snapTarget !== 'Increment' ? snapPointAtPointer(sceneBodies.filter(body => !body.selected),
    snapTarget, view, width, height, location.x, location.y) : undefined
  if (snapHit) {
    const localBody = local ? selected : undefined
    const direction = axis ? axisDirection(axis, localBody) : null
    const excludedDirection = move.excludedAxis ? axisDirection(move.excludedAxis, localBody) : null
    const bases = snapTarget === 'Grid' || vertex ? [meshPointPosition(selected, vertex)]
      : (snapHit.contactNormals?.length ? snapHit.contactNormals : [snapHit.surface?.normal])
        .map(normal => closestMeshPoint(selected, snapHit.point, normal))
    const offset = bases.map(base => snapTranslation(base, snapHit, direction, excludedDirection))
      .reduce<VertexOffset | undefined>((best, offset) =>
        offset && (!best || componentAlong(offset, offset) < componentAlong(best, best) - 1e-8) ? offset : best, undefined)
    if (offset) {
      const distance = direction ? componentAlong(offset, direction) : 0
      return { ...move, anchor, baseOffset, baseDistance, distance, offset, fineControl, snapped: true, snapHit }
    }
  }
  const incrementSnap = snapped && snapTarget === 'Increment'
  const step = incrementSnap ? viewportGridSpacing(view) * speed : 0
  const origin: VertexOffset = incrementSnap && absoluteSnap ? meshPointPosition(selected, vertex) : [0, 0, 0]
  if (!axis) {
    const shifted = offsetMeshPoint(selected, vertex, baseOffset)
    const [x, y, z] = meshPointViewOffset(shifted, vertex, view, width, height, dx, dy, move.excludedAxis, local)
    let offset: VertexOffset = [baseOffset[0] + x, baseOffset[1] + y, baseOffset[2] + z]
    if (incrementSnap) {
      const snappedOffset: VertexOffset = [0, 0, 0]
      for (const candidate of moveAxes) {
        if (candidate === move.excludedAxis) continue
        const direction = axisDirection(candidate, local ? selected : undefined)
        const amount = snapDistance(componentAlong(offset, direction), step, componentAlong(origin, direction))
        snappedOffset[0] += amount * direction[0]
        snappedOffset[1] += amount * direction[1]
        snappedOffset[2] += amount * direction[2]
      }
      offset = snappedOffset
    }
    return { ...move, anchor, baseOffset, offset, fineControl, snapped: incrementSnap, snapHit: undefined }
  }
  const shifted = moveMeshPoint(selected, vertex, axis, baseDistance, local)
  const distance = baseDistance + meshPointAxisDistance(shifted, vertex, axis, view, width, height, dx, dy, local)
  const target = incrementSnap ? snapDistance(distance, step, componentAlong(origin, axisDirection(axis, local ? selected : undefined)))
    : dx || dy ? Math.round(distance * (fineControl ? 1000 : 100)) / (fineControl ? 1000 : 100) : baseDistance
  return { ...move, anchor, baseDistance, distance: target, fineControl, snapped: incrementSnap, snapHit: undefined }
}
