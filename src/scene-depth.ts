export type ScreenPoint = { x: number; y: number; z: number }

export function screenTriangles(points: readonly ScreenPoint[]) {
  return points.slice(1, -1).flatMap((b, index) => {
    const a = points[0], c = points[index + 2]
    const area = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y)
    if (!Number.isFinite(area) || Math.abs(area) < 1e-8) return []
    return [{
      a, b, c, area,
      left: Math.min(a.x, b.x, c.x), right: Math.max(a.x, b.x, c.x),
      top: Math.min(a.y, b.y, c.y), bottom: Math.max(a.y, b.y, c.y),
    }]
  })
}

export type ScreenTriangle = ReturnType<typeof screenTriangles>[number]

export function triangleDepth({ a, b, c, area }: ScreenTriangle, x: number, y: number) {
  const px = x - c.x, py = y - c.y
  const u = ((b.y - c.y) * px + (c.x - b.x) * py) / area
  const v = ((c.y - a.y) * px + (a.x - c.x) * py) / area
  const w = 1 - u - v
  return u >= -1e-8 && v >= -1e-8 && w >= -1e-8 ? a.z * u + b.z * v + c.z * w : Infinity
}

export function rasterizeFace(
  triangles: readonly ScreenTriangle[], depth: Float64Array, image: ImageData, [red, green, blue]: readonly number[],
) {
  const { width, height, data } = image
  for (const triangle of triangles) {
    const left = Math.max(0, Math.ceil(triangle.left - 0.5))
    const right = Math.min(width - 1, Math.floor(triangle.right - 0.5))
    const top = Math.max(0, Math.ceil(triangle.top - 0.5))
    const bottom = Math.min(height - 1, Math.floor(triangle.bottom - 0.5))
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        const z = triangleDepth(triangle, x + 0.5, y + 0.5)
        const pixel = y * width + x
        if (z >= depth[pixel]) continue
        depth[pixel] = z
        const channel = pixel * 4
        data[channel] = red
        data[channel + 1] = green
        data[channel + 2] = blue
        data[channel + 3] = 255
      }
    }
  }
}
