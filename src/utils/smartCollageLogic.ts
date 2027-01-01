/**
 * SmartCollage Logic
 * Shared logic for determining the best collage layout and slot assignments.
 */

export type ImgParams = {
  w?: number // Natural width
  h?: number // Natural height
  /** Gets the biggest slot */
  main?: boolean
}

export type Slot = {
  area: string
  /** Shares of the whole collage, matching the grid in SmartCollage.vue */
  width: number
  height: number
}

export type Template = {
  id: string
  className: string
  /** The biggest one first */
  slots: Slot[]
}

export const TEMPLATES: Template[] = [
  // 1 picture
  {
    id: '1-full',
    className: 'collage-1-full',
    slots: [
      { area: 'A', width: 1, height: 1 },
    ],
  },
  // 2 pictures
  {
    id: '2-even',
    className: 'collage-2-even',
    slots: [
      { area: 'A', width: 1 / 2, height: 1 },
      { area: 'B', width: 1 / 2, height: 1 },
    ],
  },
  {
    id: '2-hero-left',
    className: 'collage-2-hero-left',
    slots: [
      { area: 'A', width: 2 / 3, height: 1 },
      { area: 'B', width: 1 / 3, height: 1 },
    ],
  },
  // 3 pictures
  {
    id: '3-hero-stack',
    className: 'collage-3-hero-stack',
    slots: [
      { area: 'A', width: 2 / 3, height: 1 },
      { area: 'B', width: 1 / 3, height: 1 / 2 },
      { area: 'C', width: 1 / 3, height: 1 / 2 },
    ],
  },
  {
    id: '3-triptych',
    className: 'collage-3-triptych',
    slots: [
      { area: 'A', width: 1 / 3, height: 1 },
      { area: 'B', width: 1 / 3, height: 1 },
      { area: 'C', width: 1 / 3, height: 1 },
    ],
  },
  {
    id: '3-top-banner',
    className: 'collage-3-top-banner',
    slots: [
      { area: 'A', width: 1, height: 2 / 3 },
      { area: 'B', width: 1 / 3, height: 1 / 3 },
      { area: 'C', width: 2 / 3, height: 1 / 3 },
    ],
  },
  // 4 pictures
  {
    id: '4-grid',
    className: 'collage-4-grid',
    slots: [
      { area: 'A', width: 1 / 2, height: 1 / 2 },
      { area: 'B', width: 1 / 2, height: 1 / 2 },
      { area: 'C', width: 1 / 2, height: 1 / 2 },
      { area: 'D', width: 1 / 2, height: 1 / 2 },
    ],
  },
  {
    id: '4-hero-three-col',
    className: 'collage-4-hero-three-col',
    slots: [
      { area: 'A', width: 1, height: 1 / 2 },
      { area: 'B', width: 1 / 3, height: 1 / 2 },
      { area: 'C', width: 1 / 3, height: 1 / 2 },
      { area: 'D', width: 1 / 3, height: 1 / 2 },
    ],
  },
  {
    id: '4-hero-stack',
    className: 'collage-4-hero-stack',
    slots: [
      { area: 'A', width: 2 / 3, height: 1 },
      { area: 'B', width: 1 / 3, height: 1 / 3 },
      { area: 'C', width: 1 / 3, height: 1 / 3 },
      { area: 'D', width: 1 / 3, height: 1 / 3 },
    ],
  },
]

/** Widths of the whole collage to choose from, in heights. The usual one is 3:2. */
const SHAPES = [1, 1.15, 1.3, 1.5, 1.7, 1.9, 2.1, 2.4]
const USUAL_SHAPE = 1.5

/** The share of a picture that is cut off */
function cropCost(imageAspect: number, slotAspect: number) {
  return imageAspect > slotAspect
    ? 1 - slotAspect / imageAspect // wider than slot => crop horizontally
    : 1 - imageAspect / slotAspect // taller than slot => crop vertically
}

function* permutations<T>(arr: T[]): Generator<T[]> {
  const a = arr.slice()
  const c = Array(a.length).fill(0)
  yield a.slice()
  let i = 1
  while (i < a.length) {
    if (c[i] < i) {
      const k = i % 2 ? c[i] : 0
      ;[a[i], a[k]] = [a[k], a[i]]
      c[i]++
      i = 1
      yield a.slice()
    } else {
      c[i] = 0
      i++
    }
  }
}

export type ScoredChoice = {
  template: Template
  /** Width of the whole collage divided by its height */
  shape: number
  order: number[] // mapping from slot index -> image index
  cost: number
}

function scoreTemplate(tpl: Template, imgs: ImgParams[], shape: number): ScoredChoice {
  let best: ScoredChoice | null = null
  const main = imgs.findIndex((img) => img.main)

  for (const order of permutations(imgs.map((_, i) => i))) {
    if (main >= 0 && order[0] !== main) continue
    let cost = 0
    tpl.slots.forEach((slot, i) => {
      const { w, h } = imgs[order[i]]
      const aspect = w && h ? w / h : 1
      cost += cropCost(aspect, (shape * slot.width) / slot.height)
    })
    if (!best || cost < best.cost) best = { template: tpl, shape, order, cost }
  }
  return best!
}

export function findBestLayout(images: ImgParams[]): ScoredChoice {
  const workingSet = images.slice(0, 4)
  const candidates = TEMPLATES.filter((t) => t.slots.length === workingSet.length)
  const hasMain = workingSet.some((img) => img.main)

  let best: ScoredChoice | null = null
  for (const template of candidates) {
    const isHero = template.slots.length > 1 && template.slots[0].width > template.slots[1].width
    for (const shape of SHAPES) {
      const choice = scoreTemplate(template, workingSet, shape)
      // A main picture should stand out, otherwise equal sizes are a bit better
      if (hasMain ? !isHero : isHero) choice.cost += hasMain ? 0.15 : 0.02
      // Only leave the usual shape where it helps
      choice.cost += 0.1 * Math.abs(Math.log(shape / USUAL_SHAPE))
      if (!best || choice.cost < best.cost) best = choice
    }
  }
  return best!
}
