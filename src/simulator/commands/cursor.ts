import { Plane, Vector3 } from 'three'
import { pointerRay, sceneCamera } from '../scene/camera'
import { cursorWorld, type Body, type CursorPosition, type View } from '../scene/model'
import { snapPointAtPointer } from './snapping'

export function cursorAtPointer(bodies: readonly Body[], cursor: CursorPosition, view: View,
  width: number, height: number, x: number, y: number): CursorPosition {
  if (width <= 0 || height <= 0) return cursor
  const surface = snapPointAtPointer(bodies, 'Face', view, width, height, x, y)
  if (surface) return surface.point
  const camera = sceneCamera(view, width / height)
  const plane = new Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new Vector3()), new Vector3(...cursorWorld(cursor)))
  return pointerRay(camera, width, height, x, y).intersectPlane(plane, new Vector3())?.toArray() ?? cursor
}
