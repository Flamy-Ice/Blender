import { Matrix4, Vector3 } from 'three'
import { meshes, type Shape } from '../scene/meshes'
import { bodyHeight, bodyObjectMatrix, cursorWorld, meshFaces, meshPointPosition, vertexId, worldVertex, type Body, type CursorPosition, type VertexOffset } from '../scene/model'
import { moveAxes, type MeshSelectionMode, type MoveAxis } from '../scene/types'
import { offsetAlongAxis, offsetMeshPoint } from './transforms'

export function addMeshPrimitive(body: Body, shape: Shape, cursor: CursorPosition): Body {
  const [x, y, z] = cursorWorld(cursor)
  const origin = new Vector3(x - body.x, y - bodyHeight(body), z - body.y)
  const inverse = body.objectTransform ? new Matrix4().fromArray(body.objectTransform).invert() : null
  if (inverse) origin.applyMatrix4(inverse)
  origin.divideScalar(body.scale)
  if (body.meshOffset) origin.sub(new Vector3(...body.meshOffset))
  const mesh = meshes[shape].faces.map(face => face.map(vertex => {
    const point = vertex.clone()
    if (inverse) point.applyMatrix4(inverse)
    return point.add(origin).toArray()
  }))
  return { ...body, mesh: [...meshFaces(body).map(face => face.map(vertex => vertex.toArray())), ...mesh] }
}

export function deleteMeshElements(body: Body, selected: readonly string[], mode: MeshSelectionMode): Body {
  const kept = meshFaces(body).filter(face => {
    const marked = face.map(vertex => selected.includes(vertexId(vertex)))
    if (mode === 'face') return !marked.every(Boolean)
    if (mode === 'edge') return !marked.some((value, index) => value && marked[(index + 1) % marked.length])
    return !marked.some(Boolean)
  })
  return { ...body, mesh: kept.map(face => face.map(vertex => vertex.toArray())) }
}

export function meshSelectionPosition(body: Body, selected: readonly string[], local: boolean): VertexOffset {
  const center = new Vector3()
  for (const id of selected) center.add(new Vector3(...meshPointPosition(body, id)))
  if (selected.length) center.divideScalar(selected.length)
  if (local) {
    center.sub(new Vector3(body.x, bodyHeight(body), body.y))
      .applyMatrix4(bodyObjectMatrix(body).invert()).divideScalar(body.scale)
  }
  return [center.x, -center.z, center.y]
}

export function setMeshSelectionPosition(body: Body, selected: readonly string[], axis: MoveAxis, value: number, local: boolean) {
  const distance = value - meshSelectionPosition(body, selected, local)[moveAxes.indexOf(axis)]
  if (!distance) return body
  const offset = new Vector3(...offsetAlongAxis(axis, distance))
  if (local) offset.multiplyScalar(body.scale).applyMatrix4(bodyObjectMatrix(body))
  return selected.reduce((next, id) => offsetMeshPoint(next, id, offset.toArray()), body)
}

export function transformMeshVertices(body: Body, selected: readonly string[], transform: Matrix4, pivot?: VertexOffset): Body {
  const origin = new Vector3(body.x, bodyHeight(body), body.y)
  const points = new Map(meshFaces(body).flat().filter(point => selected.includes(vertexId(point)))
    .map(point => [vertexId(point), worldVertex(body, point, origin)]))
  if (!points.size) return body
  const center = pivot ? new Vector3(...pivot) : new Vector3()
  if (!pivot) {
    for (const point of points.values()) center.add(point)
    center.divideScalar(points.size)
  }
  let next = body
  for (const [id, point] of points) {
    const delta = point.clone().sub(center).applyMatrix4(transform).add(center).sub(point)
    next = offsetMeshPoint(next, id, delta.toArray())
  }
  return next
}

export function transformMeshIslands(body: Body, selected: readonly string[], transform: Matrix4): Body {
  const pending = new Set(selected)
  const neighbors = new Map(selected.map(id => [id, new Set<string>()]))
  for (const face of meshFaces(body)) {
    const ids = face.map(vertexId)
    for (const [index, id] of ids.entries()) {
      const next = ids[(index + 1) % ids.length]
      if (pending.has(id) && pending.has(next)) {
        neighbors.get(id)?.add(next)
        neighbors.get(next)?.add(id)
      }
    }
  }
  let result = body
  for (const start of pending) {
    const island = [start]
    pending.delete(start)
    for (const id of island) for (const neighbor of neighbors.get(id) ?? []) {
      if (pending.delete(neighbor)) island.push(neighbor)
    }
    if (island.length > 1) result = transformMeshVertices(result, island, transform)
  }
  return result
}
