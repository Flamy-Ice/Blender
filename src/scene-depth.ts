export type ScreenPoint = { x: number; y: number; z: number }

export function rasterizeFace(
  points: readonly ScreenPoint[], depth: Float32Array, image: ImageData, [red, green, blue]: readonly number[],
) {
  const { width, height, data } = image
  for (let index = 1; index < points.length - 1; index++) {
    const [a, b, c] = [points[0], points[index], points[index + 1]]
    const area = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y)
    if (!Number.isFinite(area) || Math.abs(area) < 1e-8) continue
    const left = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)))
    const right = Math.min(width - 1, Math.ceil(Math.max(a.x, b.x, c.x)))
    const top = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)))
    const bottom = Math.min(height - 1, Math.ceil(Math.max(a.y, b.y, c.y)))
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        const px = x + 0.5 - c.x, py = y + 0.5 - c.y
        const u = ((b.y - c.y) * px + (c.x - b.x) * py) / area
        const v = ((c.y - a.y) * px + (a.x - c.x) * py) / area
        const w = 1 - u - v
        if (u < -1e-8 || v < -1e-8 || w < -1e-8) continue
        const z = a.z * u + b.z * v + c.z * w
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
