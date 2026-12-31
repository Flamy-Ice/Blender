import { OrthographicCamera, PerspectiveCamera, Plane, Vector3 } from 'three'
import type { MoveAxis } from './types'
import { sceneCamera, viewUnitsPerPixel } from './camera'
import { bodyHeight, meshFaces, vertexId, worldVertex, type Body, type VertexOffset, type View } from './model'
import { axisDirection, moveMeshPoint } from '../commands/transforms'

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
