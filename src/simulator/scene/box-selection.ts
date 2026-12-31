import { Vector3 } from 'three'
import { sceneCamera } from './camera'
import { bodyHeight, meshFaces, worldVertex, type Body, type View } from './model'

type Point = { x: number; y: number }
type Bounds = { left: number; right: number; top: number; bottom: number }

export function selectionBounds(start: Point, end: Point): Bounds {
  return {
    left: Math.min(start.x, end.x), right: Math.max(start.x, end.x),
    top: Math.min(start.y, end.y), bottom: Math.max(start.y, end.y),
  }
}

function clipAtEdge(points: Point[], axis: keyof Point, edge: number, sign: 1 | -1) {
  const clipped: Point[] = []
  for (const [index, point] of points.entries()) {
    const previous = points[(index + points.length - 1) % points.length]
    const inside = (point[axis] - edge) * sign >= 0
    const previousInside = (previous[axis] - edge) * sign >= 0
    if (inside !== previousInside) {
      const fraction = (edge - previous[axis]) / (point[axis] - previous[axis])
      clipped.push({ x: previous.x + fraction * (point.x - previous.x), y: previous.y + fraction * (point.y - previous.y) })
    }
    if (inside) clipped.push(point)
  }
  return clipped
}

function overlaps(points: Point[], bounds: Bounds) {
  let visible = clipAtEdge(points, 'x', bounds.left, 1)
  visible = clipAtEdge(visible, 'x', bounds.right, -1)
  visible = clipAtEdge(visible, 'y', bounds.top, 1)
  visible = clipAtEdge(visible, 'y', bounds.bottom, -1)
  return visible.length > 0
}

export function objectsInBox(bodies: readonly Body[], view: View, width: number, height: number, bounds: Bounds) {
  const camera = sceneCamera(view, width / height)
  return new Set(bodies.filter(body => {
    const origin = new Vector3(body.x, bodyHeight(body), body.y)
    return meshFaces(body).some(face => {
      const projected = face.map(point => worldVertex(body, point, origin).project(camera))
      return projected.some(point => Math.abs(point.z) <= 1) && overlaps(
        projected.map(point => ({ x: (point.x + 1) * width / 2, y: (1 - point.y) * height / 2 })), bounds)
    })
  }).map(body => body.id))
}
