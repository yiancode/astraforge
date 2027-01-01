import { drawFlight } from './flight'

type Pen = CanvasRenderingContext2D
const smooth = (x: number) => {
  const n = Math.max(0, Math.min(1, x))
  return n * n * (3 - 2 * n)
}

// Start part-way through a traverse. Leave stretches of empty sky between
// passes; the return journey is further away and banks in the other direction.
export function sky() {
  let origin = 0
  let called = -30
  const length = 14.8,
    interval = 21.5
  return {
    call(t: number) {
      const progress = ((t - origin + length * 0.38) % interval) / length
      if (progress > 0.88 || progress < 0.12) origin = t + length * 0.38 - 1.96
      called = t
    },
    render(c: Pen, t: number, phone: boolean) {
      const seconds = t - origin + length * 0.38
      const u = (seconds % interval) / length
      if (u >= 1) return
      const back = Math.floor(seconds / interval) % 2 === 1
      const direction = back ? -1 : 1
      const elapsed = t - called
      const response = elapsed >= 0 ? Math.sin(Math.min(1, elapsed / 4.1) * Math.PI) ** 2 : 0
      const openness = smooth(u / 0.2) * smooth((1 - u) / 0.24)
      const veil = 0.8 + 0.18 * Math.cos((u - 0.38) * 24) + 0.06 * Math.sin(49 * u)
      const x = (phone ? 497 : 907) + (0.38 - u) * (phone ? 525 : 565) * direction
      const y =
        (phone ? 353 : 222) -
        30 +
        30 * Math.cos(6.8 * (u - 0.38)) +
        5 * Math.sin(8 * u - 3.04) -
        (back ? 34 : 0) -
        response * 23
      const scale = (phone ? 1.27 : 1) * (back ? 0.82 : 1) * (0.79 + 0.21 * openness + response * 0.24)
      c.save()
      c.translate(x, y)
      c.scale(scale * direction, scale)
      c.globalAlpha = Math.min(0.82, (0.54 + response * 0.23) * openness * veil)
      drawFlight(c, t + 0.38 * response, u)
      c.restore()
    },
  }
}
