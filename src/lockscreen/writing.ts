import partsUrl from '@/assets/images/logo-parts.svg'

// The Zen style: the feather of the logo writes the circle of the logo. Lengths and positions here
// are in the 1024 units of the logo, angles in degrees, clockwise from the right as on a canvas.

const UNITS = 1024

const CENTRE = { x: 510, y: 474 }
const RADIUS = 286
// The stroke begins at the top and runs counter-clockwise until the brush is dry
const STROKE_START = -70
const STROKE_LENGTH = 324
/** Where the tip of the feather rests in the logo */
const REST = { x: 353, y: 892 }

/** Width of the gap around the feather */
const GAP = 11

const WRITE_AT = 1
const LIFT_AT = 8
const REST_AT = 10.4
const FADE_AT = 74
const CYCLE = 80
const RIPPLE_EVERY = 13
// The feather leaves after the fifth
const LAST_RIPPLE_ENDS = REST_AT + 5 * RIPPLE_EVERY

/** A moment at which the logo is complete, for a still picture. */
export const FINISHED = 14

export interface Writing {
  /** Where the tip of the feather is */
  tip: { x: number; y: number }
  /** How far the feather leans from its place in the logo */
  lean: number
  featherAlpha: number
  /** Degrees of the stroke that are written */
  written: number
  inkAlpha: number
  dropsAlpha: number
  /** Seconds since the last drop touched the water, or null */
  ripple: number | null
}

const ease = (from: number, to: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - from) / (to - from)))
  return k * k * (3 - 2 * k)
}
const onStroke = (degrees: number) => {
  const a = ((STROKE_START - degrees) * Math.PI) / 180
  return { x: CENTRE.x + RADIUS * Math.cos(a), y: CENTRE.y + RADIUS * Math.sin(a) }
}
/** From one point to another in a light arc, k from 0 to 1. */
const glide = (
  a: { x: number; y: number },
  b: { x: number; y: number },
  k: number,
  lift: number,
) => ({
  x: a.x + (b.x - a.x) * k,
  y: a.y + (b.y - a.y) * k - Math.sin(Math.PI * k) * lift,
})

/** What the feather is doing at a second of the animation. It writes anew every 80 seconds. */
export function writingAt(seconds: number): Writing {
  const t = seconds % CYCLE
  const sway = 1.6 * Math.sin(seconds * 0.5) + 0.7 * Math.sin(seconds * 0.83 + 1)
  const written = STROKE_LENGTH * ease(WRITE_AT, LIFT_AT, t)
  const begin = onStroke(0)
  const end = onStroke(STROKE_LENGTH)

  let tip = onStroke(written)
  if (t > LIFT_AT) tip = glide(end, REST, ease(LIFT_AT, REST_AT, t), 60)
  if (t > FADE_AT) tip = glide(REST, begin, ease(FADE_AT + 1, CYCLE, t), 40)

  // The hand leans into the stroke, and lets go of it at the end
  const stroke = ease(WRITE_AT, WRITE_AT + 1, t) * (1 - ease(LIFT_AT, REST_AT, t))
  const lean = sway + stroke * 7 * Math.sin((written * Math.PI) / 180)

  const touched = t - REST_AT
  return {
    tip,
    lean,
    featherAlpha: seconds < CYCLE ? ease(0, WRITE_AT, t) : 1,
    written,
    inkAlpha: 1 - ease(FADE_AT, CYCLE - 1, t),
    dropsAlpha: ease(REST_AT - 0.1, REST_AT + 0.4, t) * (1 - ease(FADE_AT, CYCLE - 1, t)),
    ripple: touched >= 0 && t < LAST_RIPPLE_ENDS ? touched % RIPPLE_EVERY : null,
  }
}

/** Where the drops fall, as a fraction of the logo's side. */
export const DROP_POINT = { x: REST.x / UNITS, y: REST.y / UNITS }

/** The shapes of logo-parts.svg */
interface Parts {
  circle: Path2D
  feather: Path2D
  drops: Path2D
}

let parts: Promise<Parts> | undefined
const loadParts = () =>
  (parts ??= fetchParts().catch((e: unknown) => {
    parts = undefined
    throw e
  }))

async function fetchParts(): Promise<Parts> {
  const response = await fetch(partsUrl)
  if (!response.ok) throw new Error(`${response.status} for ${partsUrl}`)
  const svg = new DOMParser().parseFromString(await response.text(), 'image/svg+xml')
  const shape = (id: keyof Parts) => {
    const d = svg.getElementById(id)?.getAttribute('d')
    if (!d) throw new Error(`No shape "${id}" in ${partsUrl}`)
    return new Path2D(d)
  }
  return { circle: shape('circle'), feather: shape('feather'), drops: shape('drops') }
}

/** Draws the feather and its circle in one colour of ink. */
export class LogoWriter {
  private parts?: Parts

  constructor(onReady: () => void) {
    loadParts().then(
      (parts) => {
        this.parts = parts
        onReady()
      },
      () => console.warn('Lock screen: the parts of the logo could not be loaded'),
    )
  }

  /** `box` is the square in which the logo stands. */
  draw(
    g: CanvasRenderingContext2D,
    box: { x: number; y: number; size: number },
    writing: Writing,
    ink: string,
  ): void {
    if (!this.parts) return
    const { circle, feather, drops } = this.parts
    g.save()
    g.translate(box.x, box.y)
    g.scale(box.size / UNITS, box.size / UNITS)
    g.fillStyle = ink

    if (writing.written > 0 && writing.inkAlpha > 0) {
      g.save()
      g.clip(strokePath(writing.written))
      g.globalAlpha = writing.inkAlpha
      g.fill(circle, 'evenodd')
      g.restore()
    }
    if (writing.dropsAlpha > 0) {
      g.globalAlpha = writing.dropsAlpha
      g.fill(drops, 'evenodd')
    }

    g.translate(writing.tip.x, writing.tip.y)
    g.rotate((writing.lean * Math.PI) / 180)
    g.translate(-REST.x, -REST.y)
    // As in the logo, a thin gap keeps the feather apart from the circle behind it
    g.globalAlpha = writing.featherAlpha
    g.globalCompositeOperation = 'destination-out'
    g.lineJoin = 'round'
    g.lineWidth = 2 * GAP
    g.stroke(feather)
    g.fill(feather)
    g.globalCompositeOperation = 'source-over'
    g.fill(feather, 'evenodd')
    g.restore()
  }
}

/** The written part of the circle: a bundle of bristles, some a little behind the others. */
function strokePath(written: number): Path2D {
  const path = new Path2D()
  const bristles = 16
  const inner = 205
  const width = 135 / bristles
  const from = ((STROKE_START + 8) * Math.PI) / 180
  const done = written >= STROKE_LENGTH
  for (let i = 0; i < bristles; i++) {
    const behind = done ? -8 : 1.5 + 5 * Math.abs(Math.sin(i * 12.9 + 1))
    const to = ((STROKE_START - Math.max(0, written - behind)) * Math.PI) / 180
    const near = inner + i * width
    // overlapping a little, so that no seams show between them
    const far = near + width + 1
    path.moveTo(CENTRE.x + near * Math.cos(from), CENTRE.y + near * Math.sin(from))
    path.arc(CENTRE.x, CENTRE.y, near, from, to, true)
    path.arc(CENTRE.x, CENTRE.y, far, to, from, false)
    path.closePath()
  }
  return path
}
