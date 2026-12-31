import { Box3, IcosahedronGeometry, Vector3 } from 'three'

export const shapes = ['Plane', 'Cube', 'UV Sphere', 'Cylinder', 'Cone', 'Icosphere'] as const
export type Shape = typeof shapes[number]
type Face = Vector3[]
type Mesh = { faces: Face[]; size: Vector3 }

const segments = 16
function ring(radius: number, height: number, count = segments) {
  return Array.from({ length: count }, (_, index) => {
    const angle = index * Math.PI * 2 / count
    return new Vector3(radius * Math.cos(angle), height, radius * Math.sin(angle))
  })
}

function connectRings(lower: Vector3[], upper: Vector3[]): Face[] {
  return lower.map((point, index) => {
    const next = (index + 1) % lower.length
    return [point, upper[index], upper[next], lower[next]]
  })
}

function cap(points: Vector3[], center: Vector3, top: boolean): Face[] {
  return Array.from({ length: points.length / 2 }, (_, index) => {
    const first = index * 2
    const edge = [points[first], points[first + 1], points[(first + 2) % points.length]]
    return [center, ...(top ? edge.reverse() : edge)]
  })
}

function square(height: number) {
  return [[1, -1], [1, 1], [-1, 1], [-1, -1]].map(([x, z]) => new Vector3(x, height, z))
}

const lowerCube = square(-1)
const upperCube = square(1)
const cylinderBottom = ring(0.85, -1)
const cylinderTop = ring(0.85, 1)
const coneBase = ring(1, -1, 32)
const coneTip = new Vector3(0, 1, 0)
const sphereRings = Array.from({ length: 9 }, (_, index) => {
  const angle = (index + 1) * Math.PI / 10
  return ring(Math.sin(angle), -Math.cos(angle))
})
const ico = new IcosahedronGeometry(1, 0)
const icoVertices = ico.attributes.position

const facesByShape: Record<Shape, Face[]> = {
  Plane: [square(0).reverse()],
  Cube: [lowerCube, ...connectRings(lowerCube, upperCube), [...upperCube].reverse()],
  'UV Sphere': [
    ...cap(sphereRings[0], new Vector3(0, -1, 0), false),
    ...sphereRings.slice(1).flatMap((upper, index) => connectRings(sphereRings[index], upper)),
    ...cap(sphereRings[sphereRings.length - 1], new Vector3(0, 1, 0), true),
  ],
  Cylinder: [
    ...cap(cylinderBottom, new Vector3(0, -1, 0), false),
    ...connectRings(cylinderBottom, cylinderTop),
    ...cap(cylinderTop, new Vector3(0, 1, 0), true),
  ],
  Cone: [
    coneBase,
    ...coneBase.map((point, index) => [point, coneTip, coneBase[(index + 1) % coneBase.length]]),
  ],
  Icosphere: Array.from({ length: icoVertices.count / 3 }, (_, face) =>
    [0, 1, 2].map(vertex => new Vector3().fromBufferAttribute(icoVertices, face * 3 + vertex))),
}
ico.dispose()

export const meshes = Object.fromEntries(shapes.map(shape => {
  const faces = facesByShape[shape]
  return [shape, { faces, size: new Box3().setFromPoints(faces.flat()).getSize(new Vector3()) }]
})) as Record<Shape, Mesh>
