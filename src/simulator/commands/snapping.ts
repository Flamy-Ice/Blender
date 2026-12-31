import { Plane, Ray, Sphere, Triangle, Vector3 } from 'three'
import { pointerRay, sceneCamera, viewportGridSpacing } from '../scene/camera'
import { bodyHeight, faceNormal, faceTriangles, meshFaces, vertexId, worldVertex, type Body, type SnapHit, type VertexOffset, type View } from '../scene/model'
import type { SnapTarget } from '../scene/types'
import { componentAlong, offsetInPlane } from './transforms'

export function snapPointAtPointer(bodies: readonly Body[], target: Exclude<SnapTarget, 'Increment'>, view: View,
  width: number, height: number, x: number, y: number): SnapHit | undefined {
  if (width <= 0 || height <= 0) return
  const camera = sceneCamera(view, width / height)
  const ray = pointerRay(camera, width, height, x, y)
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

export function snapTranslation(base: VertexOffset, hit: SnapHit, axis: VertexOffset | null, excludedAxis: VertexOffset | null) {
  const desired: VertexOffset = [hit.point[0] - base[0], hit.point[1] - base[1], hit.point[2] - base[2]]
  if (!axis && !excludedAxis) return desired

  function project(offset: VertexOffset): VertexOffset {
    if (excludedAxis) return offsetInPlane(offset, excludedAxis)
    if (!axis) return offset
    const amount = componentAlong(offset, axis)
    return [axis[0] * amount, axis[1] * amount, axis[2] * amount]
  }

  const offset = project(desired)
  if (!hit.surface) {
    if (hit.bodyId === undefined || snapPointContactsHit([base[0] + offset[0], base[1] + offset[1], base[2] + offset[2]], hit)) return offset
    return
  }

  const { normal } = hit.surface
  const correction = componentAlong(desired, normal) - componentAlong(offset, normal)
  const projectedNormal = project(normal)
  const alignment = componentAlong(projectedNormal, normal)
  if (alignment <= 1e-6 && Math.abs(correction) > 1e-8) return
  const scale = alignment > 1e-6 ? correction / alignment : 0
  const translated: VertexOffset = [offset[0] + projectedNormal[0] * scale, offset[1] + projectedNormal[1] * scale, offset[2] + projectedNormal[2] * scale]
  if (snapPointContactsHit([base[0] + translated[0], base[1] + translated[1], base[2] + translated[2]], hit)) return translated
}
export function snapDistance(distance: number, step: number, origin = 0) {
  return Math.round((origin + distance) / step) * step - origin
}
