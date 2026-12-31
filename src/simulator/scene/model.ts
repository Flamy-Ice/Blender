import { Matrix4, Vector3, type Matrix4Tuple } from 'three'
import { meshes, type Shape } from './meshes'

export type VertexOffset = [number, number, number]
export type CursorPosition = VertexOffset | [number, number]

export function cursorWorld(cursor: CursorPosition): VertexOffset {
  return cursor.length === 2 ? [cursor[0], 0, cursor[1]] : cursor
}
export type SnapHit = {
  point: VertexOffset; bodyId?: number
  surface?: { normal: VertexOffset; vertices: VertexOffset[] }
  contactNormals?: VertexOffset[]
}
export type Body = {
  id: number; shape: Shape; name: string; x: number; y: number; height?: number; scale: number; selected: boolean
  hidden?: boolean
  vertexOffsets?: Record<string, VertexOffset>
  mesh?: VertexOffset[][]
  meshOffset?: VertexOffset
  objectTransform?: Matrix4Tuple
  sourceId?: number
}
export const bodyHeight = (body: Body) => body.height ?? (body.shape === 'Plane' ? 0 : 1)
export type View = { azimuth: number; elevation: number; distance: number; x: number; y: number; z: number; ortho: boolean }

export function faceNormal([a, b, c]: Vector3[]) {
  return b.clone().sub(a).cross(c.clone().sub(a)).normalize()
}

export function vertexId(point: Vector3) {
  return point.toArray().join(',')
}
export function meshFaces(body: Body) {
  return body.mesh?.map(face => face.map(point => new Vector3(...point))) ?? meshes[body.shape].faces
}

export function meshVertexIds(body: Body) {
  return [...new Set(meshFaces(body).flat().map(vertexId))]
}

export function worldVertex(body: Body, point: Vector3, origin: Vector3) {
  const world = point.clone()
  if (body.meshOffset) world.add(new Vector3(...body.meshOffset))
  world.multiplyScalar(body.scale)
  if (body.objectTransform) world.applyMatrix4(new Matrix4().fromArray(body.objectTransform))
  world.add(origin)
  const offset = body.vertexOffsets?.[vertexId(point)]
  if (offset) world.add(new Vector3(...offset))
  return world
}

export function meshPointPosition(body: Body, vertex: string): VertexOffset {
  const origin = new Vector3(body.x, bodyHeight(body), body.y)
  const point = vertex && meshFaces(body).flat().find(point => vertexId(point) === vertex)
  return (point ? worldVertex(body, point, origin) : origin).toArray()
}

export function bodyObjectMatrix(body: Body) {
  const matrix = new Matrix4()
  return body.objectTransform ? matrix.fromArray(body.objectTransform) : matrix
}

export function faceTriangles(size: number) {
  return Array.from({ length: size - 2 }, (_, index) => [0, index + 1, index + 2] as const)
}
