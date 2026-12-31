import { Ray, Triangle, Vector3 } from 'three'
import { sceneCamera } from './camera'
import { bodyHeight, faceNormal, faceTriangles, meshFaces, vertexId, worldVertex, type Body, type View } from './model'
import type { MeshSelectionMode } from './types'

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
