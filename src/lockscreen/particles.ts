import type { LockSeason } from './types'

// Petals, dandelion seeds, leaves, snow and fireflies in front of the hills. Every position is a
// function of time, so nothing has to be kept or cleaned up between frames.

type Canvas = CanvasRenderingContext2D

interface Air {
  /** How many on a phone; larger screens get up to 1.8 times as many */
  count: number
  fall: number
  wind: number
  size: [number, number]
  day: string[]
  night: string[]
}

const AIR: Record<LockSeason, Air> = {
  spring: {
    count: 20,
    fall: 17,
    wind: 15,
    size: [5, 10],
    day: ['#f2a7ae', '#f7c3c3', '#fbdcd6'],
    night: ['#d99aae', '#b98aa6', '#e8bcc6'],
  },
  summer: { count: 13, fall: -7, wind: 11, size: [7, 12], day: ['#ffffff', '#fffdf0'], night: [] },
  autumn: {
    count: 15,
    fall: 21,
    wind: 19,
    size: [7, 13],
    day: ['#b5431f', '#d9822b', '#8c3a2a', '#e0a63c'],
    night: ['#c4622f', '#a34a2c', '#d99a4a'],
  },
  winter: { count: 70, fall: 20, wind: 7, size: [1.1, 3.4], day: ['#ffffff'], night: ['#e8f0fa'] },
}

const SHAPES: Record<LockSeason, (g: Canvas, s: number) => void> = {
  // a petal with a small notch
  spring(g, s) {
    g.beginPath()
    g.moveTo(0, s)
    g.bezierCurveTo(s * 0.95, s * 0.3, s * 0.7, -s * 0.8, s * 0.16, -s * 0.9)
    g.lineTo(0, -s * 0.68)
    g.lineTo(-s * 0.16, -s * 0.9)
    g.bezierCurveTo(-s * 0.7, -s * 0.8, -s * 0.95, s * 0.3, 0, s)
    g.fill()
  },
  // a dandelion seed
  summer(g, s) {
    g.lineWidth = 0.8
    g.beginPath()
    g.moveTo(0, s * 1.1)
    g.lineTo(0, 0)
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI * (0.08 + 0.105 * i)
      g.moveTo(0, 0)
      g.lineTo(Math.cos(a) * s * 0.75, Math.sin(a) * s * 0.75)
    }
    g.stroke()
    g.beginPath()
    g.ellipse(0, s * 1.15, 0.9, 2.2, 0, 0, Math.PI * 2)
    g.fill()
  },
  // a leaf with its stem
  autumn(g, s) {
    g.beginPath()
    g.moveTo(0, -s)
    g.bezierCurveTo(s * 0.75, -s * 0.45, s * 0.6, s * 0.5, 0, s * 0.8)
    g.bezierCurveTo(-s * 0.6, s * 0.5, -s * 0.75, -s * 0.45, 0, -s)
    g.fill()
    g.lineWidth = 0.9
    g.beginPath()
    g.moveTo(0, -s * 0.6)
    g.quadraticCurveTo(s * 0.08, s * 0.6, s * 0.16, s * 1.25)
    g.stroke()
  },
  winter(g, s) {
    g.beginPath()
    g.arc(0, 0, s, 0, Math.PI * 2)
    g.fill()
  },
}

const wrap = (v: number, size: number) => ((v % size) + size) % size

/** The same number between 0 and 1 for the same two inputs. */
function random(i: number, k: number): number {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453
  return x - Math.floor(x)
}

function drawFirefly(g: Canvas, x: number, y: number, alpha: number) {
  const radius = 13
  const glow = g.createRadialGradient(x, y, 0, x, y, radius)
  glow.addColorStop(0, '#fff6b8')
  glow.addColorStop(0.14, '#ffe27acc')
  glow.addColorStop(1, '#ffe27a00')
  g.globalAlpha = alpha
  g.fillStyle = glow
  g.fillRect(x - radius, y - radius, radius * 2, radius * 2)
}

export function drawParticles(
  g: Canvas,
  width: number,
  height: number,
  time: number,
  season: LockSeason,
  atNight: boolean,
  alpha: number,
): void {
  const air = AIR[season]
  const colours = atNight ? air.night : air.day
  const count = Math.round(air.count * Math.min(1.8, Math.max(1, (width * height) / 420000)))
  const margin = 40

  for (let i = 1; i <= count; i++) {
    const r = (k: number) => random(i, k)
    if (season === 'summer' && atNight) {
      const x =
        r(4) * width + 40 * Math.sin(time * 0.17 + r(2) * 6) + 18 * Math.sin(time * 0.43 + r(3) * 6)
      const y = height * (0.6 + 0.36 * r(5)) + 22 * Math.sin(time * 0.23 + r(6) * 6)
      const pulse = Math.max(0, Math.sin(time * (0.5 + 0.4 * r(8)) + r(9) * 6)) ** 2
      drawFirefly(g, wrap(x, width), y, alpha * pulse)
      continue
    }

    const depth = 0.45 + 0.55 * r(1)
    const gust = 26 * Math.sin(time * 0.13 + r(2) * 2) + 12 * Math.sin(time * 0.41 + r(3) * 6)
    const across = width + margin * 2
    const down = height + margin * 2
    const x = wrap(r(4) * across + (time * air.wind + gust) * depth, across) - margin
    const y =
      wrap(r(5) * down + time * air.fall * depth + 9 * Math.sin(time * 0.6 + r(6) * 6), down) -
      margin
    const size = air.size[0] + (air.size[1] - air.size[0]) * r(7) * depth
    const nearEdge = Math.min(1, Math.max(0, Math.min(y + margin, height + margin - y) / 90))

    g.save()
    g.globalAlpha =
      alpha * nearEdge * (season === 'winter' ? 0.35 + 0.55 * depth : 0.45 + 0.45 * depth)
    g.fillStyle = g.strokeStyle = colours[Math.floor(r(10) * colours.length)]
    g.translate(x, y)
    if (season === 'summer') {
      g.rotate(0.35 * Math.sin(time * 0.5 + r(8) * 6))
    } else if (season !== 'winter') {
      g.rotate(r(8) * 6.28 + 0.9 * Math.sin(time * 0.45 + r(9) * 6) + time * 0.12)
      // turning over in the air
      g.scale(1, 0.3 + 0.7 * Math.abs(Math.cos(time * (0.35 + 0.3 * r(11)) + r(12) * 6)))
    }
    SHAPES[season](g, size)
    g.restore()
  }
}
