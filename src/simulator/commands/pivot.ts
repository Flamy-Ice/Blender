import { Box3, Vector3 } from 'three'
import { cursorWorld, meshPointPosition, type Body, type CursorPosition, type VertexOffset } from '../scene/model'
import type { PivotPoint } from '../scene/types'

export function transformPivot(pivot: PivotPoint, bodies: readonly Body[], active: Body, cursor: CursorPosition,
  vertices?: readonly string[]): VertexOffset | undefined {
  if (pivot === '3D Cursor') return cursorWorld(cursor)
  if (pivot === 'Active Element') return meshPointPosition(active, vertices?.at(-1) ?? '')
  if (!vertices && pivot === 'Individual Origins') return
  const points = vertices?.map(id => new Vector3(...meshPointPosition(active, id))) ??
    bodies.filter(body => body.selected).map(body => new Vector3(...meshPointPosition(body, '')))
  if (pivot === 'Bounding Box Center') return new Box3().setFromPoints(points).getCenter(new Vector3()).toArray()
  if (points.length <= 1) return
  return points.reduce((center, point) => center.add(point), new Vector3()).divideScalar(points.length).toArray()
}
