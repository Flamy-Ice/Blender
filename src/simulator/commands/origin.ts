import { Vector3 } from 'three'
import { bodyHeight, bodyObjectMatrix, cursorWorld, meshFaces, vertexId, worldVertex, type Body, type CursorPosition, type VertexOffset } from '../scene/model'
import type { OriginCommand } from '../scene/types'

function offsetBodyGeometry(body: Body, offset: Vector3): Body {
  const local = offset.clone().applyMatrix4(bodyObjectMatrix(body).invert()).divideScalar(body.scale)
  if (body.meshOffset) local.add(new Vector3(...body.meshOffset))
  return { ...body, meshOffset: local.toArray() }
}

export function moveBodyOrigin(body: Body, target: VertexOffset): Body {
  const offset = new Vector3(...target).sub(new Vector3(body.x, bodyHeight(body), body.y))
  return offsetBodyGeometry({ ...body, x: target[0], height: target[1], y: target[2] }, offset.negate())
}

export function changeBodyOrigin(body: Body, command: OriginCommand, cursor: CursorPosition): Body {
  if (command === 'origin-to-cursor') return moveBodyOrigin(body, cursorWorld(cursor))
  const origin = new Vector3(body.x, bodyHeight(body), body.y)
  const points = new Map<string, Vector3>()
  for (const point of meshFaces(body).flat()) points.set(vertexId(point), point)
  if (!points.size) return body
  const center = new Vector3()
  for (const point of points.values()) center.add(worldVertex(body, point, origin))
  center.divideScalar(points.size)
  return command === 'origin-to-geometry' ? moveBodyOrigin(body, center.toArray()) : offsetBodyGeometry(body, origin.sub(center))
}
