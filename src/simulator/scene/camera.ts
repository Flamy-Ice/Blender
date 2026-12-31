import { Box3, OrthographicCamera, PerspectiveCamera, Ray, Sphere, Vector3 } from 'three'
import { bodyHeight, meshFaces, worldVertex, type Body, type VertexOffset, type View } from './model'

export const defaultView: View = { azimuth: 0.64, elevation: 0.42, distance: 10, x: 0, y: 0.7, z: 0, ortho: false }
export const viewpoints = {
  front: [0, 0], back: [Math.PI, 0], right: [Math.PI / 2, 0], left: [-Math.PI / 2, 0],
  top: [0, Math.PI / 2 - 0.001], bottom: [Math.PI, -Math.PI / 2 + 0.001],
} as const
export type Viewpoint = keyof typeof viewpoints

export function setViewpoint(view: View, direction: Viewpoint): View {
  const [azimuth, elevation] = viewpoints[direction]
  return { ...view, azimuth, elevation, ortho: true }
}

export function viewDirection(view: View): Viewpoint | undefined {
  if (!view.ortho) return
  return (Object.keys(viewpoints) as Viewpoint[]).find(direction => {
    const [azimuth, elevation] = viewpoints[direction]
    return Math.abs(Math.sin((azimuth - view.azimuth) / 2)) < 1e-6 && Math.abs(elevation - view.elevation) < 1e-6
  })
}

export function orbitView(view: View, azimuth: number, elevation: number): View {
  const limit = Math.PI / 2 - 0.001
  return { ...view, azimuth: view.azimuth + azimuth, elevation: Math.max(-limit, Math.min(limit, view.elevation + elevation)),
    ortho: view.ortho && !viewDirection(view) }
}

export function zoomView(view: View, factor: number): View {
  return { ...view, distance: Math.max(0.25, Math.min(Math.max(1000, view.distance), view.distance * factor)) }
}
export function viewportGridSpacing(view: View) {
  return 10 ** Math.max(0, Math.ceil(Math.log10(Math.max(24, view.distance * 2) / 80)))
}

const perspectiveAngle = 43

export function sceneCamera(view: View, aspect: number) {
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

export function pointerRay(camera: OrthographicCamera | PerspectiveCamera, width: number, height: number, x: number, y: number) {
  const start = new Vector3(2 * x / width - 1, 1 - 2 * y / height, -1)
  const end = start.clone().setZ(1).unproject(camera)
  start.unproject(camera)
  return new Ray(start, end.sub(start).normalize())
}

export function bodyScreenPosition(body: Body, view: View, width: number, height: number) {
  return worldScreenPosition([body.x, bodyHeight(body), body.y], view, width, height)
}

export function worldScreenPosition(world: VertexOffset, view: View, width: number, height: number) {
  const point = new Vector3(...world).project(sceneCamera(view, width / height))
  return { x: (point.x + 1) * width / 2, y: (1 - point.y) * height / 2 }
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
  return frameBounds(view, box, aspect)
}

export function framePoints(view: View, points: readonly VertexOffset[], aspect: number): View {
  return frameBounds(view, new Box3().setFromPoints(points.map(point => new Vector3(...point))), aspect)
}

function frameBounds(view: View, bounds: Box3, aspect: number): View {
  if (bounds.isEmpty()) return view
  const { center, radius } = bounds.getBoundingSphere(new Sphere())
  const angle = Math.atan(Math.min(1, aspect) * Math.tan(perspectiveAngle * Math.PI / 360))
  const span = view.ortho ? 0.37 * Math.min(1, aspect) : Math.sin(angle)
  return { ...view, x: center.x, y: center.y, z: center.z, distance: Math.max(2.5, 1.15 * radius / span) }
}

export function viewUnitsPerPixel(view: View, distance: number, height: number) {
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
