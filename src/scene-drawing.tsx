import { useLayoutEffect, useRef, type PointerEventHandler } from 'react'
import { Box3, Euler, Matrix4, OrthographicCamera, PerspectiveCamera, Plane, Quaternion, Ray, Sphere, Triangle, Vector3, type Matrix4Tuple } from 'three'
import { meshes, type Shape } from './scene-meshes'
import type { MeshSelectionMode, MoveAxis, OriginCommand, SnapTarget, TransformProperty } from './questions'
import { rasterizeFace, screenTriangles, triangleDepth, type ScreenPoint, type ScreenTriangle } from './scene-depth'

export { shapes, type Shape } from './scene-meshes'
export type VertexOffset = [number, number, number]
export type SnapHit = {
  point: VertexOffset; bodyId?: number
  surface?: { normal: VertexOffset; vertices: VertexOffset[] }
  contactNormals?: VertexOffset[]
}
export type Body = {
  id: number; shape: Shape; name: string; x: number; y: number; height?: number; scale: number; selected: boolean
  vertexOffsets?: Record<string, VertexOffset>
  mesh?: VertexOffset[][]
  meshOffset?: VertexOffset
  objectTransform?: Matrix4Tuple
  sourceId?: number
}
export const bodyHeight = (body: Body) => body.height ?? (body.shape === 'Plane' ? 0 : 1)
export type View = { azimuth: number; elevation: number; distance: number; x: number; y: number; z: number; ortho: boolean }

export function bodyTransformValues(body: Body) {
  const scale = new Vector3(body.scale, body.scale, body.scale)
  if (!body.objectTransform) return { scale: scale.toArray(), rotation: [0, 0, 0] }
  const rotation = new Quaternion()
  new Matrix4().fromArray(body.objectTransform).decompose(new Vector3(), rotation, scale)
  const blenderRotation = new Quaternion(rotation.x, -rotation.z, rotation.y, rotation.w)
  const { x, y, z } = new Euler().setFromQuaternion(blenderRotation, 'ZYX')
  return {
    scale: [scale.x, scale.z, scale.y].map(value => value * body.scale),
    rotation: [x, y, z].map(value => value * 180 / Math.PI),
  }
}

export function bodyDimensions(body: Body, scale = bodyTransformValues(body).scale) {
  let size = meshes[body.shape].size
  if (body.mesh || body.vertexOffsets) {
    const inverse = bodyObjectMatrix(body).invert()
    const bounds = new Box3()
    for (const point of meshFaces(body).flat()) {
      const offset = body.vertexOffsets?.[vertexId(point)]
      bounds.expandByPoint(offset ? point.clone().addScaledVector(new Vector3(...offset).applyMatrix4(inverse), 1 / body.scale) : point)
    }
    size = bounds.getSize(new Vector3())
  }
  return [size.x, size.z, size.y].map((value, index) => value * scale[index])
}

export const defaultView: View = { azimuth: 0.64, elevation: 0.42, distance: 10, x: 0, y: 0.7, z: 0, ortho: false }
export function viewportGridSpacing(view: View) {
  return 10 ** Math.max(0, Math.ceil(Math.log10(Math.max(24, view.distance * 2) / 80)))
}
type Hit = { id: number; triangle: ScreenTriangle }
type VertexState = { xRay: boolean; selected: readonly string[]; bodyId?: number }
type AxisGuide = { axis: MoveAxis; origin: VertexOffset; exclude?: boolean; localBody?: Body }
const guideColors: Record<MoveAxis, string> = { X: '#ff899d', Y: '#b7e579', Z: '#8cc4ff' }
const originCursor: [number, number] = [0, 0]
const perspectiveAngle = 43

function sceneCamera(view: View, aspect: number) {
  const span = view.distance * 0.37
  const far = Math.max(180, view.distance * 4)
  const camera = view.ortho
    ? new OrthographicCamera(-span * aspect, span * aspect, span, -span, 0.05, far)
    : new PerspectiveCamera(perspectiveAngle, aspect, 0.05, far)
  const center = new Vector3(view.x, view.y, view.z)
  camera.position.copy(center).add(new Vector3(
    Math.sin(view.azimuth) * Math.cos(view.elevation),
    Math.sin(view.elevation),
    Math.cos(view.azimuth) * Math.cos(view.elevation),
  ).multiplyScalar(view.distance))
  camera.lookAt(center)
  camera.updateMatrixWorld()
  return camera
}

export function bodyScreenPosition(body: Body, view: View, width: number, height: number) {
  const point = new Vector3(body.x, bodyHeight(body), body.y).project(sceneCamera(view, width / height))
  return { x: (point.x + 1) * width / 2, y: (1 - point.y) * height / 2 }
}

function faceNormal([a, b, c]: Vector3[]) {
  return b.clone().sub(a).cross(c.clone().sub(a)).normalize()
}

function vertexId(point: Vector3) {
  return point.toArray().join(',')
}
function meshFaces(body: Body) {
  return body.mesh?.map(face => face.map(point => new Vector3(...point))) ?? meshes[body.shape].faces
}

export function meshVertexIds(body: Body) {
  return [...new Set(meshFaces(body).flat().map(vertexId))]
}

export function addMeshPrimitive(body: Body, shape: Shape, [x, z]: [number, number]): Body {
  const origin = new Vector3(x - body.x, -bodyHeight(body), z - body.y)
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

export function scaleMeshVertices(body: Body, selected: readonly string[], factor: number): Body {
  const origin = new Vector3(body.x, bodyHeight(body), body.y)
  const points = new Map(meshFaces(body).flat().filter(point => selected.includes(vertexId(point)))
    .map(point => [vertexId(point), worldVertex(body, point, origin)]))
  if (!points.size) return body
  const center = new Vector3()
  for (const point of points.values()) center.add(point)
  center.divideScalar(points.size)
  let next = body
  for (const [id, point] of points) {
    next = offsetMeshPoint(next, id, point.clone().sub(center).multiplyScalar(factor - 1).toArray())
  }
  return next
}

function worldVertex(body: Body, point: Vector3, origin: Vector3) {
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

function offsetBodyGeometry(body: Body, offset: Vector3): Body {
  const local = offset.clone().applyMatrix4(bodyObjectMatrix(body).invert()).divideScalar(body.scale)
  if (body.meshOffset) local.add(new Vector3(...body.meshOffset))
  return { ...body, meshOffset: local.toArray() }
}

export function moveBodyOrigin(body: Body, target: VertexOffset): Body {
  const offset = new Vector3(...target).sub(new Vector3(body.x, bodyHeight(body), body.y))
  return offsetBodyGeometry({ ...body, x: target[0], height: target[1], y: target[2] }, offset.negate())
}

export function changeBodyOrigin(body: Body, command: OriginCommand, cursor: [number, number]): Body {
  if (command === 'origin-to-cursor') return moveBodyOrigin(body, [cursor[0], 0, cursor[1]])
  const origin = new Vector3(body.x, bodyHeight(body), body.y)
  const points = new Map<string, Vector3>()
  for (const point of meshFaces(body).flat()) points.set(vertexId(point), point)
  if (!points.size) return body
  const center = new Vector3()
  for (const point of points.values()) center.add(worldVertex(body, point, origin))
  center.divideScalar(points.size)
  return command === 'origin-to-geometry' ? moveBodyOrigin(body, center.toArray()) : offsetBodyGeometry(body, origin.sub(center))
}

export function frameBodies(view: View, bodies: readonly Body[], aspect: number): View {
  if (!bodies.length) return view
  const box = new Box3()
  for (const body of bodies) {
    const origin = new Vector3(body.x, bodyHeight(body), body.y)
    for (const face of meshFaces(body)) {
      for (const vertex of face) box.expandByPoint(worldVertex(body, vertex, origin))
    }
  }
  if (box.isEmpty()) return view
  const { center, radius } = box.getBoundingSphere(new Sphere())
  const angle = Math.atan(Math.min(1, aspect) * Math.tan(perspectiveAngle * Math.PI / 360))
  const span = view.ortho ? 0.37 * Math.min(1, aspect) : Math.sin(angle)
  return { ...view, x: center.x, y: center.y, z: center.z, distance: Math.max(2.5, 1.15 * radius / span) }
}

export function offsetMeshPoint(body: Body, vertex: string, [dx, dy, dz]: VertexOffset): Body {
  if (!vertex) return { ...body, x: body.x + dx, y: body.y + dz, height: bodyHeight(body) + dy }
  const [x, y, z] = body.vertexOffsets?.[vertex] ?? [0, 0, 0]
  return { ...body, vertexOffsets: { ...body.vertexOffsets, [vertex]: [x + dx, y + dy, z + dz] } }
}

export function offsetAlongAxis(axis: MoveAxis, distance: number): VertexOffset {
  // The renderer uses Y up, so Blender's Y points along negative Z.
  if (axis === 'X') return [distance, 0, 0]
  if (axis === 'Y') return [0, 0, -distance]
  return [0, distance, 0]
}

function bodyObjectMatrix(body: Body) {
  const matrix = new Matrix4()
  return body.objectTransform ? matrix.fromArray(body.objectTransform) : matrix
}

export function axisDirection(axis: MoveAxis, localBody?: Body): VertexOffset {
  const direction = offsetAlongAxis(axis, 1)
  if (!localBody?.objectTransform) return direction
  const rotation = new Quaternion()
  bodyObjectMatrix(localBody).decompose(new Vector3(), rotation, new Vector3())
  return new Vector3(...direction).applyQuaternion(rotation.normalize()).toArray()
}

function transformVertexOffsets(body: Body, transform: Matrix4) {
  return body.vertexOffsets && Object.fromEntries(Object.entries(body.vertexOffsets)
    .map(([key, offset]) => [key, new Vector3(...offset).applyMatrix4(transform).toArray()]))
}

function transformBody(body: Body, transform: Matrix4): Body {
  return { ...body, objectTransform: bodyObjectMatrix(body).premultiply(transform).elements, vertexOffsets: transformVertexOffsets(body, transform) }
}

export function rotateBody(body: Body, view: View, axis: MoveAxis | null, degrees: number, local = false): Body {
  const direction = axis ? new Vector3(...axisDirection(axis, local ? body : undefined))
    : sceneCamera(view, 1).getWorldDirection(new Vector3()).negate()
  return transformBody(body, new Matrix4().makeRotationAxis(direction, (degrees % 360) * Math.PI / 180))
}

export function scaleBody(body: Body, axis: MoveAxis | null, exclude: boolean, multiplier: number, local = false): Body {
  const factor = (candidate: MoveAxis) => !axis || (candidate === axis) !== exclude ? multiplier : 1
  const adjustment = new Matrix4().makeScale(factor('X'), factor('Z'), factor('Y'))
  if (axis && local) {
    const matrix = bodyObjectMatrix(body)
    adjustment.premultiply(matrix).multiply(matrix.invert())
  }
  return transformBody(body, adjustment)
}

export function scaleBodyDimension(body: Body, axis: MoveAxis, multiplier: number): Body {
  return scaleBody(body, axis, false, multiplier, true)
}

export function clearBodyTransform(body: Body, property: TransformProperty): Body {
  if (property === 'location') return { ...body, x: 0, y: 0, height: 0 }
  const matrix = bodyObjectMatrix(body)
  const rotation = new Quaternion()
  const scale = new Vector3()
  matrix.decompose(new Vector3(), rotation, scale)
  const next = property === 'rotation' ? new Matrix4().makeScale(scale.x, scale.y, scale.z)
    : new Matrix4().makeRotationFromQuaternion(rotation.normalize())
  const previous = matrix.scale(new Vector3(body.scale, body.scale, body.scale))
  const remainingScale = property === 'scale' ? 1 : body.scale
  const correction = next.clone().scale(new Vector3(remainingScale, remainingScale, remainingScale)).multiply(previous.invert())
  return {
    ...body, scale: remainingScale, objectTransform: next.elements, vertexOffsets: transformVertexOffsets(body, correction),
  }
}

export function moveMeshPoint(body: Body, vertex: string, axis: MoveAxis, distance: number, local = false): Body {
  const [x, y, z] = axisDirection(axis, local ? body : undefined)
  return offsetMeshPoint(body, vertex, [x * distance, y * distance, z * distance])
}

export function meshPointViewOffset(body: Body, vertex: string, view: View, width: number, height: number,
  dx: number, dy: number, excludedAxis?: MoveAxis, local = false): VertexOffset {
  const base = vertex ? meshFaces(body).flat().find(point => vertexId(point) === vertex) : new Vector3()
  if (!base || width <= 0 || height <= 0 || (dx === 0 && dy === 0)) return [0, 0, 0]
  const camera = sceneCamera(view, width / height)
  const origin = new Vector3(body.x, bodyHeight(body), body.y)
  const world = vertex ? worldVertex(body, base, origin) : origin
  const point = world.clone().project(camera)
  point.x += 2 * dx / width
  point.y -= 2 * dy / height
  const offset = point.unproject(camera).sub(world)
  if (excludedAxis) constrainOffsetToPlane(offset, world, camera, axisDirection(excludedAxis, local ? body : undefined))
  return offset.toArray()
}

function constrainOffsetToPlane(offset: Vector3, world: Vector3, camera: OrthographicCamera | PerspectiveCamera, direction: VertexOffset) {
  const normal = new Vector3(...direction)
  const forward = camera.getWorldDirection(new Vector3())
  const cameraToPoint = world.clone().sub(camera.position)
  const depth = cameraToPoint.dot(forward)
  if (depth <= camera.near) {
    offset.set(0, 0, 0)
    return
  }

  const perspective = camera instanceof PerspectiveCamera
  const ray = perspective ? cameraToPoint.divideScalar(depth) : forward.clone()
  const startAlignment = ray.dot(normal)
  if (perspective) ray.addScaledVector(offset, 1 / depth)
  const targetAlignment = ray.dot(normal)

  // Follow the target ray to the plane through the grabbed point. Near the horizon,
  // limit the correction so a nearly parallel ray cannot send the object to infinity.
  const minimumAlignment = 0.18
  const side = startAlignment < 0 ? -1 : 1
  const correctionWeight = Math.min(1, Math.abs(startAlignment) / minimumAlignment)
  const alignment = side * Math.max(minimumAlignment, side * targetAlignment)
  const normalOffset = offset.dot(normal)
  const planarRay = ray.addScaledVector(normal, -targetAlignment)
  offset.addScaledVector(normal, -normalOffset)
  offset.addScaledVector(planarRay, -normalOffset * correctionWeight / alignment)

  const depthChange = offset.dot(forward)
  const closestDepth = Math.max(camera.near, depth * 0.12)
  if (depth + depthChange < closestDepth) offset.multiplyScalar((depth - closestDepth) / -depthChange)
}

export function meshPointAxisDistance(body: Body, vertex: string, axis: MoveAxis, view: View,
  width: number, height: number, dx: number, dy: number, local = false) {
  const base = vertex ? meshFaces(body).flat().find(point => vertexId(point) === vertex) : new Vector3()
  if (!base || width <= 0 || height <= 0) return 0
  const camera = sceneCamera(view, width / height)
  const origin = new Vector3(body.x, bodyHeight(body), body.y)
  const world = vertex ? worldVertex(body, base, origin) : origin
  const shiftedBody = moveMeshPoint(body, vertex, axis, 1, local)
  const shifted = vertex ? worldVertex(shiftedBody, base, origin) : new Vector3(shiftedBody.x, bodyHeight(shiftedBody), shiftedBody.y)
  const start = world.clone().project(camera), end = shifted.clone().project(camera)
  const x = (end.x - start.x) * width / 2, y = (start.y - end.y) * height / 2
  const squared = x * x + y * y
  const depth = -world.applyMatrix4(camera.matrixWorldInverse).z
  const units = viewUnitsPerPixel(view, view.ortho ? view.distance : Math.max(camera.near, depth), height)
  // An almost end-on axis has too little screen length for a stable inverse.
  const weight = Number.isFinite(squared) ? Math.max(0, Math.min(1, (Math.sqrt(squared) * units - 0.12) / 0.18)) : 0
  const fallback = dx * units
  const fraction = weight ? (dx * x + dy * y) / squared : 0
  const nextDepth = -shifted.applyMatrix4(camera.matrixWorldInverse).z
  const divisor = nextDepth - fraction * (nextDepth - depth)
  const projected = view.ortho || nextDepth <= camera.near ? fraction
    : fraction * depth / Math.max(nextDepth / 2, divisor)
  const distance = (1 - weight) * fallback + weight * projected
  const depthPerUnit = nextDepth - depth
  // Keep the vertex in front of the camera during a mouse drag. Typed distances remain exact.
  const closestDepth = Math.max(camera.near * 2, depth * 0.12)
  if (depth + distance * depthPerUnit >= closestDepth || depthPerUnit === 0) return distance
  return (closestDepth - depth) / depthPerUnit
}

function viewUnitsPerPixel(view: View, distance: number, height: number) {
  const span = view.ortho ? 0.37 : Math.tan(perspectiveAngle * Math.PI / 360)
  return 2 * distance * span / height
}

export function panView(view: View, dx: number, dy: number, height: number): View {
  if (height <= 0) return view
  const unit = viewUnitsPerPixel(view, view.distance, height)
  const right = new Vector3(Math.cos(view.azimuth), 0, -Math.sin(view.azimuth))
  const up = new Vector3(-Math.sin(view.azimuth) * Math.sin(view.elevation), Math.cos(view.elevation),
    -Math.cos(view.azimuth) * Math.sin(view.elevation))
  const offset = right.multiplyScalar(-dx * unit).addScaledVector(up, dy * unit)
  return { ...view, x: view.x + offset.x, y: view.y + offset.y, z: view.z + offset.z }
}

function faceTriangles(size: number) {
  return Array.from({ length: size - 2 }, (_, index) => [0, index + 1, index + 2] as const)
}

export function meshScreenVertices(body: Body, view: View, width: number, height: number) {
  const camera = sceneCamera(view, width / height)
  const origin = new Vector3(body.x, bodyHeight(body), body.y)
  const towardCamera = camera.getWorldDirection(new Vector3()).negate()
  const vertices = new Map<string, { id: string; x: number; y: number; depth: number; visible: boolean }>()
  const faces = meshFaces(body)
  const worldFaces = faces.map(face => face.map(point => worldVertex(body, point, origin)))
  const triangles = body.vertexOffsets || body.mesh ? worldFaces.flatMap(face => faceTriangles(face.length).map(([a, b, c]) =>
    [face[a], face[b], face[c]] as const)) : null
  const ray = new Ray()
  const hit = new Vector3()
  for (const [faceIndex, face] of faces.entries()) {
    const world = worldFaces[faceIndex]
    const front = body.shape === 'Plane' || faceNormal(world).dot(view.ortho ? towardCamera : camera.position.clone().sub(world[0])) > 0
    for (const [index, point] of world.entries()) {
      const id = vertexId(face[index])
      const existing = vertices.get(id)
      if (existing) {
        if (!triangles) existing.visible ||= front
        continue
      }
      const projected = point.clone().project(camera)
      if (projected.z < -1 || projected.z > 1) continue
      let visible = front
      if (triangles) {
        const near = new Vector3(projected.x, projected.y, -1).unproject(camera)
        const toPoint = point.clone().sub(near)
        const limit = toPoint.length() - 0.0001
        ray.set(near, toPoint.normalize())
        visible = !triangles.some(([a, b, c]) =>
          ray.intersectTriangle(a, b, c, false, hit) && hit.distanceTo(near) < limit)
      }
      vertices.set(id, { id, x: (projected.x + 1) * width / 2, y: (1 - projected.y) * height / 2, depth: projected.z, visible })
    }
  }
  return [...vertices.values()]
}

export function pickMeshElement(body: Body, view: View, width: number, height: number,
  x: number, y: number, mode: MeshSelectionMode, xRay: boolean) {
  const vertices = meshScreenVertices(body, view, width, height)
  const allowed = vertices.filter(point => xRay || point.visible)
  if (mode === 'vertex') {
    const nearest = allowed.map(point => ({ id: point.id, distance: Math.hypot(x - point.x, y - point.y) }))
      .sort((a, b) => a.distance - b.distance)[0]
    return nearest && nearest.distance <= 12 ? [nearest.id] : []
  }
  const byId = new Map(allowed.map(point => [point.id, point]))
  const faces = meshFaces(body).map(face => {
    const points = face.map(point => byId.get(vertexId(point)))
    return points
  })
  if (mode === 'edge') {
    const nearest = faces.flatMap(face => face.flatMap((a, index) => {
      const b = face[(index + 1) % face.length]
      if (!a || !b) return []
      const dx = b.x - a.x, dy = b.y - a.y
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)))
      return [{ ids: [a.id, b.id], distance: Math.hypot(x - a.x - t * dx, y - a.y - t * dy) }]
    })).sort((a, b) => a.distance - b.distance)[0]
    return nearest && nearest.distance <= 12 ? nearest.ids : []
  }
  const hit = faces.filter(face => face.every(point => point !== undefined)).filter(face => face.reduce((inside, a, index) => {
    const b = face[(index + 1) % face.length]
    return (a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x ? !inside : inside
  }, false)).sort((a, b) => a.reduce((depth, point) => depth + point.depth / a.length, 0)
    - b.reduce((depth, point) => depth + point.depth / b.length, 0))[0]
  return hit?.map(point => point.id) ?? []
}

export function snapPointAtPointer(bodies: readonly Body[], target: Exclude<SnapTarget, 'Increment'>, view: View,
  width: number, height: number, x: number, y: number): SnapHit | undefined {
  if (width <= 0 || height <= 0) return
  const camera = sceneCamera(view, width / height)
  const start = new Vector3(2 * x / width - 1, 1 - 2 * y / height, -1)
  const end = start.clone().setZ(1).unproject(camera)
  start.unproject(camera)
  const ray = new Ray(start, end.sub(start).normalize())
  if (target === 'Grid') {
    const point = ray.intersectPlane(new Plane(new Vector3(0, 1, 0), 0), new Vector3())
    if (!point || point.distanceTo(ray.origin) > camera.far) return
    const step = viewportGridSpacing(view)
    return { point: [Math.round(point.x / step) * step, 0, Math.round(point.z / step) * step] }
  }

  const surfaces = bodies.flatMap(body => {
    const origin = new Vector3(body.x, bodyHeight(body), body.y)
    return meshFaces(body).map(face => ({
      bodyId: body.id, vertices: face.map(point => worldVertex(body, point, origin)),
    }))
  })
  const intersection = new Vector3()
  if (target === 'Face') {
    let nearest: SnapHit | undefined, depth = camera.far
    for (const { bodyId, vertices } of surfaces) {
      for (const [a, b, c] of faceTriangles(vertices.length)) {
        if (!ray.intersectTriangle(vertices[a], vertices[b], vertices[c], false, intersection)) continue
        const distance = intersection.distanceTo(ray.origin)
        if (distance < depth) {
          depth = distance
          const normal = faceNormal([vertices[a], vertices[b], vertices[c]])
          if (normal.dot(ray.direction) > 0) normal.negate()
          nearest = {
            point: intersection.toArray(), bodyId,
            surface: { normal: normal.toArray(), vertices: vertices.map(point => point.toArray()) },
          }
        }
      }
    }
    return nearest
  }

  const candidates = new Map<string, { point: Vector3; bodyId: number; normals: Vector3[] }>()
  for (const { bodyId, vertices } of surfaces) {
    const normal = faceNormal(vertices)
    for (const [index, a] of vertices.entries()) {
      const b = vertices[(index + 1) % vertices.length]
      const key = target === 'Vertex' ? vertexId(a) : [vertexId(a), vertexId(b)].sort().join('|')
      const id = `${bodyId}:${key}`
      const existing = candidates.get(id)
      if (existing) {
        if (!existing.normals.some(direction => normal.distanceToSquared(direction) < 1e-14)) existing.normals.push(normal)
      } else {
        const point = a.clone()
        if (target === 'Edge') ray.distanceSqToSegment(a, b, undefined, point)
        candidates.set(id, { point, bodyId, normals: [normal] })
      }
    }
  }
  const occlusionRay = new Ray()
  const towardCamera = camera.getWorldDirection(new Vector3()).negate()
  let nearest: SnapHit | undefined, distance = Infinity, depth = Infinity
  for (const { point, bodyId, normals } of candidates.values()) {
    const projected = point.clone().project(camera)
    if (projected.z < -1 || projected.z > 1) continue
    const fromPointer = Math.hypot((projected.x + 1) * width / 2 - x, (1 - projected.y) * height / 2 - y)
    if (fromPointer > 12 || fromPointer > distance + 1e-8 ||
      (Math.abs(fromPointer - distance) <= 1e-8 && projected.z >= depth)) continue
    const near = projected.clone().setZ(-1).unproject(camera)
    const direction = point.clone().sub(near)
    const limit = direction.length() - 1e-7
    occlusionRay.set(near, direction.normalize())
    if (surfaces.some(({ vertices }) => faceTriangles(vertices.length).some(([a, b, c]) =>
      occlusionRay.intersectTriangle(vertices[a], vertices[b], vertices[c], false, intersection) &&
      intersection.distanceTo(near) < limit))) continue
    const facing = view.ortho ? towardCamera : direction.negate()
    const contactNormals = normals.map(normal => ({ normal, facing: normal.dot(facing) }))
      .filter(face => face.facing >= -1e-8).sort((a, b) => b.facing - a.facing)
      .map(({ normal }) => normal.toArray())
    distance = fromPointer
    depth = projected.z
    nearest = { point: point.toArray(), bodyId, contactNormals }
  }
  return nearest
}

export function closestMeshPoint(body: Body, target: VertexOffset, normal?: VertexOffset): VertexOffset {
  const origin = new Vector3(body.x, bodyHeight(body), body.y)
  const destination = new Vector3(...target)
  const direction = normal ? new Vector3(...normal) : null
  let nearest = origin, distance = Infinity, extent = Infinity
  for (const point of meshFaces(body).flat()) {
    const world = worldVertex(body, point, origin)
    // The supporting point keeps the moved mesh outside the target's contact plane.
    const projection = direction ? world.dot(direction) : 0
    const fromTarget = world.distanceToSquared(destination)
    if (projection < extent - 1e-8 || (Math.abs(projection - extent) <= 1e-8 && fromTarget < distance)) {
      distance = fromTarget
      extent = projection
      nearest = world
    }
  }
  return nearest.toArray()
}

export function snapPointContactsHit(point: VertexOffset, hit: SnapHit) {
  const contact = new Vector3(...point)
  if (!hit.surface) return contact.distanceToSquared(new Vector3(...hit.point)) < 1e-14
  const vertices = hit.surface.vertices.map(vertex => new Vector3(...vertex))
  const closest = new Vector3()
  return faceTriangles(vertices.length).some(([a, b, c]) =>
    new Triangle(vertices[a], vertices[b], vertices[c]).closestPointToPoint(contact, closest).distanceToSquared(contact) < 1e-14)
}

function intersectDepth(a: Vector3, b: Vector3, z: number) {
  return a.clone().lerp(b, (z - a.z) / (b.z - a.z))
}

function clipPolygon(points: Vector3[], plane: number, inside: (z: number) => boolean) {
  return points.flatMap((point, index) => {
    const previous = points[(index + points.length - 1) % points.length]
    const containsPoint = inside(point.z)
    if (containsPoint === inside(previous.z)) return containsPoint ? [point] : []
    const crossing = intersectDepth(previous, point, plane)
    return containsPoint ? [crossing, point] : [crossing]
  })
}

function draw(canvas: HTMLCanvasElement, bodies: Body[], view: View, grid: boolean, cursor: [number, number],
  editMode: boolean, selectionMode: MeshSelectionMode, depthBuffer: { current: Float64Array | undefined },
  vertexState?: VertexState, axisGuide?: AxisGuide, snapPoint?: VertexOffset) {
  const context = canvas.getContext('2d', { willReadFrequently: grid })
  if (!context) return []
  const { width, height } = canvas
  const camera = sceneCamera(view, width / height)
  const center = new Vector3(view.x, view.y, view.z)
  const near = -camera.near, far = -camera.far
  const toCamera = (point: Vector3) => point.clone().applyMatrix4(camera.matrixWorldInverse)
  const project = (point: Vector3): ScreenPoint => {
    const projected = point.clone().applyMatrix4(camera.projectionMatrix)
    return { x: (projected.x + 1) * width / 2, y: (1 - projected.y) * height / 2, z: projected.z }
  }
  // Clip before projection so the visible part survives when an endpoint crosses behind the camera.
  const clipSegment = (a: Vector3, b: Vector3) => {
    if ((a.z > near && b.z > near) || (a.z < far && b.z < far)) return
    const clip = (point: Vector3, other: Vector3) => {
      if (point.z > near) return intersectDepth(point, other, near)
      if (point.z < far) return intersectDepth(point, other, far)
      return point
    }
    return [project(clip(a, b)), project(clip(b, a))] as const
  }
  const segment = (path: Path2D, a: Vector3, b: Vector3) => {
    const clipped = clipSegment(a, b)
    if (!clipped) return
    const [start, end] = clipped
    path.moveTo(start.x, start.y)
    path.lineTo(end.x, end.y)
  }
  context.clearRect(0, 0, width, height)
  context.lineWidth = Math.max(1, width / canvas.clientWidth)
  if (grid) {
    const span = Math.max(24, view.distance * 2)
    const spacing = viewportGridSpacing(view)
    const extent = Math.ceil(span / spacing)
    const x = Math.round(view.x / spacing), z = Math.round(view.z / spacing)
    const minor = new Path2D(), major = new Path2D(), red = new Path2D(), green = new Path2D()
    for (let offset = -extent; offset <= extent; offset++) {
      const xx = (x + offset) * spacing, zz = (z + offset) * spacing
      segment(xx === 0 ? green : (x + offset) % 5 === 0 ? major : minor,
        toCamera(new Vector3(xx, 0, (z - extent) * spacing)), toCamera(new Vector3(xx, 0, (z + extent) * spacing)))
      segment(zz === 0 ? red : (z + offset) % 5 === 0 ? major : minor,
        toCamera(new Vector3((x - extent) * spacing, 0, zz)), toCamera(new Vector3((x + extent) * spacing, 0, zz)))
    }
    for (const [path, color] of [[minor, '#b0b0b03d'], [major, '#b8b8b866'], [red, '#ad6262'], [green, '#688659']] as const) {
      context.strokeStyle = color
      context.stroke(path)
    }
    const cursorPosition = toCamera(new Vector3(cursor[0], 0, cursor[1]))
    if (cursorPosition.z <= near && cursorPosition.z >= far) {
      const point = project(cursorPosition)
      context.save()
      context.strokeStyle = '#dadada'
      context.beginPath()
      context.moveTo(point.x - 12, point.y)
      context.lineTo(point.x + 12, point.y)
      context.moveTo(point.x, point.y - 12)
      context.lineTo(point.x, point.y + 12)
      context.stroke()
      context.beginPath()
      context.arc(point.x, point.y, 7, 0, Math.PI * 2)
      context.stroke()
      context.strokeStyle = '#ed5c61'
      context.setLineDash([4, 4])
      context.stroke()
      context.restore()
    }
  }
  const light = new Vector3(0.35, 1, 0.5).normalize()
  const towardCamera = camera.position.clone().sub(center)
  const faces = bodies.flatMap(body => {
    const origin = new Vector3(body.x, bodyHeight(body), body.y)
    return meshFaces(body).flatMap(face => {
      const world = face.map(point => worldVertex(body, point, origin))
      const indices = face.map((_, index) => index)
      const deformed = Boolean(body.vertexOffsets || body.mesh)
      const selectedFace = editMode && selectionMode === 'face' && body.id === vertexState?.bodyId &&
        face.every(point => vertexState.selected.includes(vertexId(point)))
      const shadeNormal = new Vector3()
      if (deformed) for (const [a, b, c] of faceTriangles(face.length)) {
        shadeNormal.add(world[b].clone().sub(world[a]).cross(world[c].clone().sub(world[a])))
      }
      shadeNormal.normalize()
      // Vertices can pull a quad out of plane. Draw the same triangles used for occlusion.
      return (deformed ? faceTriangles(face.length) : [indices]).flatMap(piece => {
        const points3d = piece.map(index => world[index])
        const normal = faceNormal(points3d)
        const front = normal.dot(view.ortho ? towardCamera : camera.position.clone().sub(points3d[0])) > 0
        if (body.shape !== 'Plane' && !front && !deformed && !vertexState?.xRay) return []
        const local = points3d.map(toCamera)
        const clipped = clipPolygon(clipPolygon(local, near, z => z <= near), far, z => z >= far)
        if (clipped.length < 3) return []
        const points = clipped.map(project)
        const path = new Path2D()
        path.moveTo(points[0].x, points[0].y)
        for (const point of points.slice(1)) path.lineTo(point.x, point.y)
        path.closePath()
        const edges = grid && !body.selected ? [] : piece.flatMap((index, i) => {
          const next = (i + 1) % piece.length
          const following = piece[next]
          if (following !== (index + 1) % face.length) return []
          const key = [vertexId(face[index]), vertexId(face[following])].sort().join('|')
          return [{ point: local[i], next: local[next], key }]
        })
        const lightAmount = deformed ? Math.abs(shadeNormal.dot(light)) : Math.max(0, normal.dot(light))
        const triangles = screenTriangles(points)
        return [{ body, path, edges, triangles, front, selectedFace, depth: clipped.reduce((sum, point) => sum + point.z, 0) / clipped.length, light: lightAmount }]
      })
    })
  }).sort((a, b) => a.depth - b.depth)
  const visibleEdges = new Map<string, number>()
  if (grid) {
    for (const face of faces) {
      if (!face.body.selected) continue
      for (const edge of face.edges) {
        const key = `${face.body.id}:${edge.key}`
        visibleEdges.set(key, (visibleEdges.get(key) ?? 0) + 1)
      }
    }
  }
  const depthTest = grid && !vertexState?.xRay && (bodies.length > 1 || bodies.some(body => body.vertexOffsets || body.mesh))
  const hits = faces.flatMap(face => face.triangles.map(triangle => ({ id: face.body.id, triangle })))
  if (depthTest) {
    if (depthBuffer.current?.length !== width * height) depthBuffer.current = new Float64Array(width * height)
    const depth = depthBuffer.current.fill(Infinity)
    const image = context.getImageData(0, 0, width, height)
    for (const face of faces) {
      const gray = Math.round((0.44 + 0.29 * face.light) * 255)
      rasterizeFace(face.triangles, depth, image, face.selectedFace ? [208, 133, 73] : [gray, gray, gray])
    }
    context.putImageData(image, 0, 0)
  }
  function drawVisibleEdge(path: Path2D, a: Vector3, b: Vector3) {
    const clipped = clipSegment(a, b)
    if (!clipped) return
    const [start, end] = clipped
    const triangles = hits.map(hit => hit.triangle).filter(triangle =>
      triangle.left <= Math.max(start.x, end.x) && triangle.right >= Math.min(start.x, end.x) &&
      triangle.top <= Math.max(start.y, end.y) && triangle.bottom >= Math.min(start.y, end.y))
    const count = Math.min(width + height, Math.max(1, Math.ceil(Math.hypot(end.x - start.x, end.y - start.y))))
    let drawing = false
    let lastX = 0, lastY = 0
    for (let i = 0; i <= count; i++) {
      const t = i / count
      const x = start.x + t * (end.x - start.x), y = start.y + t * (end.y - start.y)
      const z = start.z + t * (end.z - start.z)
      if (!triangles.some(triangle => triangleDepth(triangle, x, y) < z - 1e-8)) {
        if (!drawing) path.moveTo(x, y)
        lastX = x
        lastY = y
        drawing = true
      } else if (drawing) {
        path.lineTo(lastX, lastY)
        drawing = false
      }
    }
    if (drawing) path.lineTo(lastX, lastY)
  }
  for (const face of faces) {
    const hue = face.body.selected ? 31 : (198 + face.body.id * 24) % 360
    const fill = !grid || face.selectedFace
      ? `hsl(${hue} 47% ${34 + 32 * face.light}%)`
      : `hsl(0 0% ${44 + 29 * face.light}%)`
    if (vertexState?.xRay) context.globalAlpha = 0.22
    context.fillStyle = fill
    if (!depthTest) context.fill(face.path)
    if (vertexState?.xRay) context.globalAlpha = 1
    if (grid) {
      if (!vertexState?.xRay && !depthTest) {
        context.strokeStyle = fill
        context.stroke(face.path)
      }
      if (!face.body.selected) continue
    }
    const outline = new Path2D()
    for (const edge of face.edges) {
      if (editMode || vertexState?.xRay || !grid || visibleEdges.get(`${face.body.id}:${edge.key}`) === 1) {
        if (depthTest) drawVisibleEdge(outline, edge.point, edge.next)
        else segment(outline, edge.point, edge.next)
      }
    }
    context.strokeStyle = vertexState && editMode ? (face.front ? '#bcbcc2' : '#85858d')
      : grid ? '#ff9b45' : '#cbe5ff64'
    context.stroke(outline)
    if (editMode && vertexState && selectionMode === 'edge' && face.body.id === vertexState.bodyId) {
      const selectedEdges = new Path2D()
      for (const edge of face.edges.filter(edge => edge.key.split('|').every(id => vertexState.selected.includes(id)))) {
        if (depthTest) drawVisibleEdge(selectedEdges, edge.point, edge.next)
        else segment(selectedEdges, edge.point, edge.next)
      }
      context.strokeStyle = '#ff9b45'
      context.stroke(selectedEdges)
    }
    if (editMode && selectionMode === 'vertex' && !vertexState) {
      context.fillStyle = '#ffb46f'
      for (const { point } of face.edges) {
        if (point.z > near || point.z < far) continue
        const { x, y } = project(point)
        context.beginPath()
        context.arc(x, y, 3.2, 0, Math.PI * 2)
        context.fill()
      }
    }
  }
  if (axisGuide) {
    const origin = new Vector3(...axisGuide.origin)
    const extent = 2 * Math.max(camera.far, camera.position.distanceTo(origin))
    const axes = axisGuide.exclude ? (['X', 'Y', 'Z'] as const).filter(axis => axis !== axisGuide.axis) : [axisGuide.axis]
    context.save()
    context.lineWidth = 1.5 * width / canvas.clientWidth
    for (const axis of axes) {
      const direction = new Vector3(...axisDirection(axis, axisGuide.localBody)).multiplyScalar(extent)
      const path = new Path2D()
      segment(path, toCamera(origin.clone().sub(direction)), toCamera(origin.clone().add(direction)))
      context.strokeStyle = guideColors[axis]
      context.stroke(path)
    }
    context.restore()
  }
  if (editMode && vertexState && selectionMode === 'vertex') {
    for (const body of bodies.filter(body => body.id === vertexState.bodyId || (vertexState.bodyId === undefined && body.selected))) {
      for (const vertex of meshScreenVertices(body, view, width, height)) {
        if (!vertex.visible && !vertexState.xRay) continue
        if (depthTest && hits.some(({ triangle }) => triangleDepth(triangle, vertex.x, vertex.y) < vertex.depth - 1e-8)) continue
        const selected = vertexState.selected.includes(vertex.id)
        context.beginPath()
        context.arc(vertex.x, vertex.y, (selected ? 4.5 : 3.6) * width / canvas.clientWidth, 0, Math.PI * 2)
        context.fillStyle = selected ? '#ff9b45' : vertex.visible ? '#e2e2e7' : '#a9a9b5'
        context.fill()
        context.strokeStyle = '#24242a'
        context.stroke()
      }
    }
  }
  if (grid && !editMode) {
    for (const body of bodies.filter(body => body.selected)) {
      const origin = toCamera(new Vector3(body.x, bodyHeight(body), body.y))
      if (origin.z > near || origin.z < far) continue
      const point = project(origin)
      if (depthTest && hits.some(({ id, triangle }) =>
        id !== body.id && triangleDepth(triangle, point.x, point.y) < point.z - 1e-8)) continue
      context.beginPath()
      context.arc(point.x, point.y, 3.2, 0, Math.PI * 2)
      context.fillStyle = '#ffa452'
      context.fill()
    }
  }
  if (snapPoint) {
    const point = toCamera(new Vector3(...snapPoint))
    if (point.z >= far && point.z <= near) {
      const screen = project(point)
      const radius = 5 * width / canvas.clientWidth
      context.save()
      context.strokeStyle = '#fff08a'
      context.lineWidth = 2 * width / canvas.clientWidth
      context.beginPath()
      context.arc(screen.x, screen.y, radius, 0, 2 * Math.PI)
      context.stroke()
      context.restore()
    }
  }
  return hits
}

export function SceneDrawing({ bodies, view = defaultView, grid = false, cursor = originCursor, editMode = false,
  selectionMode = 'vertex', vertexState, axisGuide, snapPoint, label, className,
  onPick, onPointerDown, onPointerMove, onPointerUp, onWheel, onContextMenu }: {
  bodies: Body[]; view?: View; grid?: boolean; cursor?: [number, number]; editMode?: boolean; label: string; className?: string
  selectionMode?: MeshSelectionMode
  vertexState?: VertexState
  axisGuide?: AxisGuide
  snapPoint?: VertexOffset
  onPick?: (id: number | null) => void; onPointerDown?: PointerEventHandler<HTMLCanvasElement>
  onPointerMove?: PointerEventHandler<HTMLCanvasElement>; onPointerUp?: PointerEventHandler<HTMLCanvasElement>
  onWheel?: (event: WheelEvent) => void; onContextMenu?: React.MouseEventHandler<HTMLCanvasElement>
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const hits = useRef<Hit[]>([])
  const depthBuffer = useRef<Float64Array>(undefined)
  const scene = useRef({ bodies, view, grid, cursor, editMode, selectionMode, vertexState, axisGuide, snapPoint })
  const wheel = useRef(onWheel)
  const frame = useRef<number | null>(null)
  const requestPaint = useRef<(() => void) | null>(null)
  const flushPaint = useRef<(() => void) | null>(null)
  useLayoutEffect(() => { wheel.current = onWheel }, [onWheel])
  useLayoutEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    function paint() {
      frame.current = null
      if (!canvas) return
      const width = canvas.clientWidth, height = canvas.clientHeight
      if (!width || !height) return
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2, Math.max(1, Math.sqrt(1_500_000 / (width * height))))
      const bufferWidth = Math.round(width * pixelRatio), bufferHeight = Math.round(height * pixelRatio)
      if (canvas.width !== bufferWidth) canvas.width = bufferWidth
      if (canvas.height !== bufferHeight) canvas.height = bufferHeight
      const latest = scene.current
      hits.current = draw(canvas, latest.bodies, latest.view, latest.grid, latest.cursor, latest.editMode,
        latest.selectionMode, depthBuffer, latest.vertexState, latest.axisGuide, latest.snapPoint)
    }
    function schedule() {
      if (frame.current === null) frame.current = requestAnimationFrame(paint)
    }
    requestPaint.current = schedule
    flushPaint.current = () => {
      if (frame.current === null) return
      cancelAnimationFrame(frame.current)
      paint()
    }
    const handleWheel = (event: WheelEvent) => wheel.current?.(event)
    canvas.addEventListener('wheel', handleWheel, { passive: false })
    const resize = new ResizeObserver(schedule)
    resize.observe(canvas)
    return () => {
      resize.disconnect()
      canvas.removeEventListener('wheel', handleWheel)
      if (frame.current !== null) cancelAnimationFrame(frame.current)
      frame.current = null
      requestPaint.current = null
      flushPaint.current = null
    }
  }, [])
  useLayoutEffect(() => {
    scene.current = { bodies, view, grid, cursor, editMode, selectionMode, vertexState, axisGuide, snapPoint }
    requestPaint.current?.()
  }, [bodies, view, grid, cursor, editMode, selectionMode, vertexState, axisGuide, snapPoint])
  return <canvas ref={ref} className={className} role="img" aria-label={label}
    onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
    onLostPointerCapture={onPointerUp} onContextMenu={onContextMenu}
    onClick={event => {
      if (!onPick) return
      const canvas = event.currentTarget
      flushPaint.current?.()
      const rect = canvas.getBoundingClientRect()
      const x = (event.clientX - rect.left) * canvas.width / rect.width
      const y = (event.clientY - rect.top) * canvas.height / rect.height
      let id: number | null = null, depth = Infinity
      for (const hit of hits.current) {
        const z = triangleDepth(hit.triangle, x, y)
        if (z >= depth) continue
        depth = z
        id = hit.id
      }
      onPick(id)
    }} />
}
