import { useLayoutEffect, useRef, type PointerEventHandler } from 'react'
import { Vector3 } from 'three'
import { bodyHeight, cursorWorld, faceNormal, faceTriangles, meshFaces, meshPointPosition, vertexId, worldVertex,
  type Body, type CursorPosition, type VertexOffset, type View } from './model'
import { defaultView, sceneCamera, viewDirection, viewportGridSpacing } from './camera'
import { meshScreenVertices } from './mesh-selection'
import { axisDirection } from '../commands/transforms'
import { rasterizeFace, screenTriangles, triangleDepth, type ScreenPoint, type ScreenTriangle } from './depth'
import type { MeshSelectionMode, MoveAxis } from './types'

type Hit = { id: number; triangle: ScreenTriangle }
type VertexState = { xRay: boolean; selected: readonly string[]; bodyId?: number }
type AxisGuide = { axis: MoveAxis; origin: VertexOffset; exclude?: boolean; localBody?: Body }
const guideColors: Record<MoveAxis, string> = { X: '#ff899d', Y: '#b7e579', Z: '#8cc4ff' }
const originCursor: CursorPosition = [0, 0, 0]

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

function draw(canvas: HTMLCanvasElement, bodies: Body[], view: View, grid: boolean, cursor: CursorPosition,
  editMode: boolean, selectionMode: MeshSelectionMode, depthBuffer: { current: Float64Array | undefined },
  vertexState?: VertexState, axisGuide?: AxisGuide, snapPoint?: VertexOffset,
  overlays = true, wireframe = false, activeId?: number) {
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
  if (grid && overlays) {
    const span = Math.max(24, view.distance * 2)
    const spacing = viewportGridSpacing(view)
    const extent = Math.ceil(span / spacing)
    const direction = viewDirection(view)
    const plane: [number, number] = direction === 'front' || direction === 'back' ? [0, 1]
      : direction === 'right' || direction === 'left' ? [2, 1] : [0, 2]
    const [u, v] = plane
    const uCenter = Math.round(center.getComponent(u) / spacing), vCenter = Math.round(center.getComponent(v) / spacing)
    const minor = new Path2D(), major = new Path2D(), lineU = new Path2D(), lineV = new Path2D()
    const point = (uValue: number, vValue: number) => toCamera(new Vector3()
      .setComponent(u, uValue * spacing).setComponent(v, vValue * spacing))
    for (let offset = -extent; offset <= extent; offset++) {
      const uIndex = uCenter + offset, vIndex = vCenter + offset
      segment(uIndex === 0 ? lineV : uIndex % 10 === 0 ? major : minor,
        point(uIndex, vCenter - extent), point(uIndex, vCenter + extent))
      segment(vIndex === 0 ? lineU : vIndex % 10 === 0 ? major : minor,
        point(uCenter - extent, vIndex), point(uCenter + extent, vIndex))
    }
    const axisColors = ['#9e494b', '#4b78ad', '#67883d']
    for (const [path, color] of [[minor, '#54545480'], [major, '#656565a0'], [lineU, axisColors[u]], [lineV, axisColors[v]]] as const) {
      context.strokeStyle = color
      context.stroke(path)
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
        if (body.shape !== 'Plane' && !front && !deformed && !vertexState?.xRay && !wireframe) return []
        const local = points3d.map(toCamera)
        const clipped = clipPolygon(clipPolygon(local, near, z => z <= near), far, z => z >= far)
        if (clipped.length < 3) return []
        const points = clipped.map(project)
        const path = new Path2D()
        path.moveTo(points[0].x, points[0].y)
        for (const point of points.slice(1)) path.lineTo(point.x, point.y)
        path.closePath()
        const edges = grid && !body.selected && !wireframe ? [] : piece.flatMap((index, i) => {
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
  const depthTest = grid && !wireframe && !vertexState?.xRay && (bodies.length > 1 || bodies.some(body => body.vertexOffsets || body.mesh))
  const hits = faces.flatMap(face => face.triangles.map(triangle => ({ id: face.body.id, triangle })))
  if (depthTest) {
    if (depthBuffer.current?.length !== width * height) depthBuffer.current = new Float64Array(width * height)
    const depth = depthBuffer.current.fill(Infinity)
    const image = context.getImageData(0, 0, width, height)
    for (const face of faces) {
      const gray = Math.round((0.44 + 0.29 * face.light) * 255)
      rasterizeFace(face.triangles, depth, image, overlays && face.selectedFace ? [208, 133, 73] : [gray, gray, gray])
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
    const fill = !grid || overlays && face.selectedFace
      ? `hsl(${hue} 47% ${34 + 32 * face.light}%)`
      : `hsl(0 0% ${44 + 29 * face.light}%)`
    if (vertexState?.xRay) context.globalAlpha = 0.5
    context.fillStyle = fill
    if (!depthTest && !wireframe) context.fill(face.path)
    if (vertexState?.xRay) context.globalAlpha = 1
    if (grid) {
      if (!wireframe && !vertexState?.xRay && !depthTest) {
        context.strokeStyle = fill
        context.stroke(face.path)
      }
      if ((!face.body.selected || !overlays) && !wireframe) continue
    }
    const outline = new Path2D()
    for (const edge of face.edges) {
      if (editMode || wireframe || vertexState?.xRay || !grid || visibleEdges.get(`${face.body.id}:${edge.key}`) === 1) {
        if (depthTest) drawVisibleEdge(outline, edge.point, edge.next)
        else segment(outline, edge.point, edge.next)
      }
    }
    context.strokeStyle = vertexState && editMode ? (face.front ? '#191919' : '#777')
      : grid ? overlays && face.body.selected ? activeId === undefined || activeId === face.body.id ? '#ffa028' : '#ed5700' : '#b3b3b3'
      : '#cbe5ff64'
    context.stroke(outline)
    if (overlays && editMode && vertexState && selectionMode === 'edge' && face.body.id === vertexState.bodyId) {
      const selectedEdges = new Path2D()
      for (const edge of face.edges.filter(edge => edge.key.split('|').every(id => vertexState.selected.includes(id)))) {
        if (depthTest) drawVisibleEdge(selectedEdges, edge.point, edge.next)
        else segment(selectedEdges, edge.point, edge.next)
      }
      context.strokeStyle = '#ff9900'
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
  if (overlays && editMode && vertexState && selectionMode === 'vertex') {
    for (const body of bodies.filter(body => body.id === vertexState.bodyId || (vertexState.bodyId === undefined && body.selected))) {
      for (const vertex of meshScreenVertices(body, view, width, height)) {
        if (!vertex.visible && !vertexState.xRay) continue
        if (depthTest && hits.some(({ triangle }) => triangleDepth(triangle, vertex.x, vertex.y) < vertex.depth - 1e-8)) continue
        const selected = vertexState.selected.includes(vertex.id)
        context.beginPath()
        context.arc(vertex.x, vertex.y, (selected ? 2.4 : 1.8) * width / canvas.clientWidth, 0, Math.PI * 2)
        context.fillStyle = selected ? '#ff7a00' : vertex.visible ? '#090909' : '#777'
        context.fill()
        context.strokeStyle = '#24242a'
        context.stroke()
      }
    }
  }
  if (grid && overlays && !editMode) {
    for (const body of bodies.filter(body => body.selected)) {
      const origin = toCamera(new Vector3(body.x, bodyHeight(body), body.y))
      if (origin.z > near || origin.z < far) continue
      const point = project(origin)
      if (depthTest && hits.some(({ id, triangle }) =>
        id !== body.id && triangleDepth(triangle, point.x, point.y) < point.z - 1e-8)) continue
      context.beginPath()
      context.arc(point.x, point.y, 3.2, 0, Math.PI * 2)
      context.fillStyle = activeId === undefined || activeId === body.id ? '#ffa028' : '#ed5700'
      context.fill()
    }
  }
  if (grid && overlays) {
    const cursorPosition = toCamera(new Vector3(...cursorWorld(cursor)))
    if (cursorPosition.z <= near && cursorPosition.z >= far) {
      const point = project(cursorPosition)
      const dpi = width / canvas.clientWidth
      const arm = 11 * dpi
      context.save()
      context.lineWidth = dpi
      context.strokeStyle = '#e6e6e6'
      context.beginPath()
      context.moveTo(point.x - arm, point.y)
      context.lineTo(point.x + arm, point.y)
      context.moveTo(point.x, point.y - arm)
      context.lineTo(point.x, point.y + arm)
      context.stroke()
      context.beginPath()
      context.arc(point.x, point.y, 7 * dpi, 0, Math.PI * 2)
      context.stroke()
      context.strokeStyle = '#de3d48'
      context.setLineDash([4 * dpi, 4 * dpi])
      context.stroke()
      context.restore()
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
  selectionMode = 'vertex', vertexState, axisGuide, snapPoint, label, className, overlays = true, wireframe = false, activeId,
  onPick, onPointerDown, onPointerMove, onPointerUp, onWheel, onContextMenu }: {
  bodies: Body[]; view?: View; grid?: boolean; cursor?: CursorPosition; editMode?: boolean; label: string; className?: string
  overlays?: boolean; wireframe?: boolean; activeId?: number
  selectionMode?: MeshSelectionMode
  vertexState?: VertexState
  axisGuide?: AxisGuide
  snapPoint?: VertexOffset
  onPick?: (id: number | null, event?: React.MouseEvent<HTMLCanvasElement>) => void; onPointerDown?: PointerEventHandler<HTMLCanvasElement>
  onPointerMove?: PointerEventHandler<HTMLCanvasElement>; onPointerUp?: PointerEventHandler<HTMLCanvasElement>
  onWheel?: (event: WheelEvent) => void; onContextMenu?: React.MouseEventHandler<HTMLCanvasElement>
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const hits = useRef<Hit[]>([])
  const depthBuffer = useRef<Float64Array>(undefined)
  const scene = useRef({ bodies, view, grid, cursor, editMode, selectionMode, vertexState, axisGuide, snapPoint, overlays, wireframe, activeId })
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
        latest.selectionMode, depthBuffer, latest.vertexState, latest.axisGuide, latest.snapPoint, latest.overlays, latest.wireframe, latest.activeId)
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
    scene.current = { bodies, view, grid, cursor, editMode, selectionMode, vertexState, axisGuide, snapPoint, overlays, wireframe, activeId }
    requestPaint.current?.()
  }, [bodies, view, grid, cursor, editMode, selectionMode, vertexState, axisGuide, snapPoint, overlays, wireframe, activeId])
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
      onPick(id, event)
    }} />
}
