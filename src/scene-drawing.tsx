import { useLayoutEffect, useRef, type PointerEventHandler } from 'react'
import { Box3, OrthographicCamera, PerspectiveCamera, Ray, Sphere, Vector3 } from 'three'
import { meshes, type Shape } from './scene-meshes'
import type { MeshSelectionMode, MoveAxis } from './questions'
import { rasterizeFace, type ScreenPoint } from './scene-depth'

export { shapes, type Shape } from './scene-meshes'
export type VertexOffset = [number, number, number]
export type Body = {
  id: number; shape: Shape; name: string; x: number; y: number; height?: number; scale: number; selected: boolean
  vertexOffsets?: Record<string, VertexOffset>
  mesh?: VertexOffset[][]
}
export const bodyHeight = (body: Body) => body.height ?? (body.shape === 'Plane' ? 0 : 1)
export type View = { azimuth: number; elevation: number; distance: number; x: number; y: number; z: number; ortho: boolean }

export function bodyDimensions(body: Body) {
  const { x, y, z } = meshes[body.shape].size
  return [x, z, y].map(value => (value * body.scale).toFixed(2))
}

export const defaultView: View = { azimuth: 0.64, elevation: 0.42, distance: 10, x: 0, y: 0.7, z: 0, ortho: false }
type Hit = { id: number; path: Path2D }
type VertexState = { xRay: boolean; selected: readonly string[]; bodyId?: number }
type AxisGuide = { axis: MoveAxis; origin: VertexOffset }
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
  const origin = new Vector3(x - body.x, -bodyHeight(body), z - body.y).divideScalar(body.scale)
  const mesh = meshes[shape].faces.map(face => face.map(vertex => vertex.clone().add(origin).toArray()))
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
  const world = point.clone().multiplyScalar(body.scale).add(origin)
  const offset = body.vertexOffsets?.[vertexId(point)]
  if (offset) world.add(new Vector3(...offset))
  return world
}

export function meshPointPosition(body: Body, vertex: string): VertexOffset {
  const origin = new Vector3(body.x, bodyHeight(body), body.y)
  const point = vertex && meshFaces(body).flat().find(point => vertexId(point) === vertex)
  return (point ? worldVertex(body, point, origin) : origin).toArray()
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

export function moveMeshPoint(body: Body, vertex: string, axis: MoveAxis, distance: number): Body {
  return offsetMeshPoint(body, vertex, offsetAlongAxis(axis, distance))
}

export function meshPointViewOffset(body: Body, vertex: string, view: View, width: number, height: number,
  dx: number, dy: number): VertexOffset {
  const base = vertex ? meshFaces(body).flat().find(point => vertexId(point) === vertex) : new Vector3()
  if (!base || width <= 0 || height <= 0 || (dx === 0 && dy === 0)) return [0, 0, 0]
  const camera = sceneCamera(view, width / height)
  const origin = new Vector3(body.x, bodyHeight(body), body.y)
  const world = vertex ? worldVertex(body, base, origin) : origin
  const point = world.clone().project(camera)
  point.x += 2 * dx / width
  point.y -= 2 * dy / height
  return point.unproject(camera).sub(world).toArray()
}

export function meshPointAxisDistance(body: Body, vertex: string, axis: MoveAxis, view: View,
  width: number, height: number, dx: number, dy: number) {
  const base = vertex ? meshFaces(body).flat().find(point => vertexId(point) === vertex) : new Vector3()
  if (!base || width <= 0 || height <= 0) return 0
  const camera = sceneCamera(view, width / height)
  const origin = new Vector3(body.x, bodyHeight(body), body.y)
  const world = vertex ? worldVertex(body, base, origin) : origin
  const shiftedBody = moveMeshPoint(body, vertex, axis, 1)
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
  editMode: boolean, selectionMode: MeshSelectionMode, vertexState?: VertexState, axisGuide?: AxisGuide) {
  const context = canvas.getContext('2d')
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
  const segment = (path: Path2D, a: Vector3, b: Vector3) => {
    if ((a.z > near && b.z > near) || (a.z < far && b.z < far)) return
    const clip = (point: Vector3, other: Vector3) => {
      if (point.z > near) return intersectDepth(point, other, near)
      if (point.z < far) return intersectDepth(point, other, far)
      return point
    }
    const start = project(clip(a, b)), end = project(clip(b, a))
    path.moveTo(start.x, start.y)
    path.lineTo(end.x, end.y)
  }
  context.clearRect(0, 0, width, height)
  context.lineWidth = Math.max(1, width / canvas.clientWidth)
  if (grid) {
    const span = Math.max(24, view.distance * 2)
    const spacing = 10 ** Math.max(0, Math.ceil(Math.log10(span / 80)))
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
        return [{ body, path, edges, points, front, selectedFace, depth: clipped.reduce((sum, point) => sum + point.z, 0) / clipped.length, light: lightAmount }]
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
  let surfaceDepth: Float32Array | undefined
  if (grid && !vertexState?.xRay && bodies.some(body => body.vertexOffsets) && typeof context.getImageData === 'function') {
    surfaceDepth = new Float32Array(width * height).fill(Infinity)
    const image = context.getImageData(0, 0, width, height)
    for (const face of faces) {
      const gray = Math.round((0.44 + 0.29 * face.light) * 255)
      rasterizeFace(face.points, surfaceDepth, image, face.selectedFace ? [208, 133, 73] : [gray, gray, gray])
    }
    context.putImageData(image, 0, 0)
  }
  function drawVisibleEdge(path: Path2D, a: Vector3, b: Vector3, depth: Float32Array) {
    if (a.z > near || a.z < far || b.z > near || b.z < far) return
    const start = project(a), end = project(b)
    const count = Math.min(width + height, Math.max(1, Math.ceil(Math.hypot(end.x - start.x, end.y - start.y))))
    let drawing = false
    let lastX = 0, lastY = 0
    for (let i = 0; i <= count; i++) {
      const t = i / count
      const x = start.x + t * (end.x - start.x), y = start.y + t * (end.y - start.y)
      const z = start.z + t * (end.z - start.z)
      if (x >= 0 && x < width && y >= 0 && y < height && z <= depth[Math.floor(y) * width + Math.floor(x)] + 0.00015) {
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
    if (!surfaceDepth) context.fill(face.path)
    if (vertexState?.xRay) context.globalAlpha = 1
    if (grid) {
      if (!vertexState?.xRay && !surfaceDepth) {
        context.strokeStyle = fill
        context.stroke(face.path)
      }
      if (!face.body.selected) continue
    }
    const outline = new Path2D()
    for (const edge of face.edges) {
      if (editMode || vertexState?.xRay || !grid || visibleEdges.get(`${face.body.id}:${edge.key}`) === 1) {
        if (surfaceDepth) drawVisibleEdge(outline, edge.point, edge.next, surfaceDepth)
        else segment(outline, edge.point, edge.next)
      }
    }
    context.strokeStyle = vertexState && editMode ? (face.front ? '#bcbcc2' : '#85858d')
      : grid ? '#ff9b45' : '#cbe5ff64'
    context.stroke(outline)
    if (editMode && vertexState && selectionMode === 'edge' && face.body.id === vertexState.bodyId) {
      const selectedEdges = new Path2D()
      for (const edge of face.edges.filter(edge => edge.key.split('|').every(id => vertexState.selected.includes(id)))) {
        if (surfaceDepth) drawVisibleEdge(selectedEdges, edge.point, edge.next, surfaceDepth)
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
    const direction = new Vector3(...offsetAlongAxis(axisGuide.axis, extent))
    const path = new Path2D()
    segment(path, toCamera(origin.clone().sub(direction)), toCamera(origin.clone().add(direction)))
    context.save()
    context.strokeStyle = guideColors[axisGuide.axis]
    context.lineWidth = 1.5 * width / canvas.clientWidth
    context.stroke(path)
    context.restore()
  }
  if (editMode && vertexState && selectionMode === 'vertex') {
    for (const body of bodies.filter(body => body.id === vertexState.bodyId || (vertexState.bodyId === undefined && body.selected))) {
      for (const vertex of meshScreenVertices(body, view, width, height)) {
        if (!vertex.visible && !vertexState.xRay) continue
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
      context.beginPath()
      context.arc(point.x, point.y, 3.2, 0, Math.PI * 2)
      context.fillStyle = '#ffa452'
      context.fill()
    }
  }
  return faces.reverse().map(face => ({ id: face.body.id, path: face.path }))
}

export function SceneDrawing({ bodies, view = defaultView, grid = false, cursor = originCursor, editMode = false,
  selectionMode = 'vertex', vertexState, axisGuide, label, className,
  onPick, onPointerDown, onPointerMove, onPointerUp, onWheel, onContextMenu }: {
  bodies: Body[]; view?: View; grid?: boolean; cursor?: [number, number]; editMode?: boolean; label: string; className?: string
  selectionMode?: MeshSelectionMode
  vertexState?: VertexState
  axisGuide?: AxisGuide
  onPick?: (id: number | null) => void; onPointerDown?: PointerEventHandler<HTMLCanvasElement>
  onPointerMove?: PointerEventHandler<HTMLCanvasElement>; onPointerUp?: PointerEventHandler<HTMLCanvasElement>
  onWheel?: (event: WheelEvent) => void; onContextMenu?: React.MouseEventHandler<HTMLCanvasElement>
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const hits = useRef<Hit[]>([])
  const scene = useRef({ bodies, view, grid, cursor, editMode, selectionMode, vertexState, axisGuide })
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
        latest.selectionMode, latest.vertexState, latest.axisGuide)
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
    scene.current = { bodies, view, grid, cursor, editMode, selectionMode, vertexState, axisGuide }
    requestPaint.current?.()
  }, [bodies, view, grid, cursor, editMode, selectionMode, vertexState, axisGuide])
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
      const context = canvas.getContext('2d')
      onPick(hits.current.find(hit => context?.isPointInPath(hit.path, x, y))?.id ?? null)
    }} />
}
