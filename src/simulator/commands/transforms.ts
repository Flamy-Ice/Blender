import { Box3, Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { meshes } from '../scene/meshes'
import { bodyHeight, bodyObjectMatrix, meshFaces, vertexId, type Body, type VertexOffset, type View } from '../scene/model'
import { sceneCamera } from '../scene/camera'
import { moveAxes, type MoveAxis, type TransformOrientation, type TransformProperty } from '../scene/types'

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

export function transformBody(body: Body, transform: Matrix4): Body {
  return { ...body, objectTransform: bodyObjectMatrix(body).premultiply(transform).elements, vertexOffsets: transformVertexOffsets(body, transform) }
}

export function rotationTransform(view: View, axis: MoveAxis | null, degrees: number, localBody?: Body) {
  const direction = axis ? new Vector3(...axisDirection(axis, localBody))
    : sceneCamera(view, 1).getWorldDirection(new Vector3()).negate()
  return new Matrix4().makeRotationAxis(direction, (degrees % 360) * Math.PI / 180)
}

export function rotateBody(body: Body, view: View, axis: MoveAxis | null, degrees: number, local = false): Body {
  return transformBody(body, rotationTransform(view, axis, degrees, local ? body : undefined))
}

export function scaleTransform(axis: MoveAxis | null, exclude: boolean, multiplier: number, localBody?: Body) {
  const factor = (candidate: MoveAxis) => !axis || (candidate === axis) !== exclude ? multiplier : 1
  const adjustment = new Matrix4().makeScale(factor('X'), factor('Z'), factor('Y'))
  if (axis && localBody) {
    const matrix = bodyObjectMatrix(localBody)
    adjustment.premultiply(matrix).multiply(matrix.invert())
  }
  return adjustment
}

export function scaleBody(body: Body, axis: MoveAxis | null, exclude: boolean, multiplier: number, local = false): Body {
  const adjustment = scaleTransform(axis, exclude, multiplier, local ? body : undefined)
  return axis ? transformBody(body, adjustment) : {
    ...body, scale: body.scale * multiplier, vertexOffsets: transformVertexOffsets(body, adjustment),
  }
}

export function scaleBodyDimension(body: Body, axis: MoveAxis, multiplier: number): Body {
  return scaleBody(body, axis, false, multiplier, true)
}

export function setBodyTransformValue(body: Body, property: TransformProperty, axis: MoveAxis, value: number): Body {
  const [x, y, z] = [body.x, -body.y, bodyHeight(body)]
  const index = moveAxes.indexOf(axis)
  if (property === 'location') {
    const distance = value - [x, y, z][index]
    return distance ? offsetMeshPoint(body, '', offsetAlongAxis(axis, distance)) : body
  }
  const { scale, rotation } = bodyTransformValues(body)
  if (property === 'scale') return value === scale[index] ? body : scaleBody(body, axis, false, value / scale[index], true)
  if (value === rotation[index]) return body
  rotation[index] = value
  const radians = rotation.map(degrees => degrees * Math.PI / 180)
  const blenderRotation = new Quaternion().setFromEuler(new Euler(radians[0], radians[1], radians[2], 'ZYX'))
  const next = new Quaternion(blenderRotation.x, blenderRotation.z, -blenderRotation.y, blenderRotation.w)
  const previous = new Quaternion()
  bodyObjectMatrix(body).decompose(new Vector3(), previous, new Vector3())
  return transformBody(body, new Matrix4().makeRotationFromQuaternion(next.multiply(previous.invert()).normalize()))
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

export function componentAlong([x, y, z]: VertexOffset, [dx, dy, dz]: VertexOffset) {
  return x * dx + y * dy + z * dz
}
export function offsetInPlane(offset: VertexOffset, direction: VertexOffset): VertexOffset {
  const component = componentAlong(offset, direction)
  return [offset[0] - component * direction[0], offset[1] - component * direction[1], offset[2] - component * direction[2]]
}

export function nextConstraintOrientation(sameAxis: boolean, previous: TransformOrientation | undefined, orientation: TransformOrientation) {
  if (!sameAxis) return orientation
  if ((previous ?? 'Global') === orientation) return orientation === 'Global' ? 'Local' : 'Global'
  return undefined
}
