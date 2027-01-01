import type { LockSeason, LockStyle } from './types'

const hex = (list: string): number[] =>
  list.split(' ').flatMap((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255))

/** Colours by day and by night. What each one is for is noted in shaders.ts. */
const PALETTES: Record<LockStyle, Record<LockSeason, [string, string]>> = {
  discs: {
    spring: [
      '#f3d3cf #fbeee2 #a9c79a #e3ecc4 #e79aa0 #fbdccb #f4b98a #fdeed0 #a8606a #fffaf0',
      '#0d1420 #1d2f3a #22423c #6f9a7c #1a2136 #4a3c5c #5a3350 #d98d9c #04060c #f3c9c9',
    ],
    summer: [
      '#f0a43a #f8c566 #ee9a35 #fbd58c #e8590c #f8bd6c #f07f2a #fbd9a0 #b5500c #fff0d0',
      '#030716 #10303f #16404c #5d6f62 #0b2230 #174250 #c4794a #17414f #010309 #f0b68a',
    ],
    autumn: [
      '#d98a4e #eec08a #b9623c #e3965a #b8552a #e9ad68 #b35a48 #dd9468 #6a2a18 #ffe3bd',
      '#0f0a10 #33202a #4a2a22 #a3603a #1d1420 #4c2a34 #8a3a22 #dd9450 #050205 #f2b97c',
    ],
    winter: [
      '#bccbd8 #e9eff2 #8fa9bf #dfe9ef #7f9ab4 #e3ebf0 #d9b8ae #f6e9e2 #4a637c #ffffff',
      '#050a16 #14263d #1d3a55 #6d8fa8 #0b1628 #234261 #2f4a68 #8ea4ba #01030a #dbe8f4',
    ],
  },
  hills: {
    spring: [
      '#f0cfcf #fbeadf #fdf3ec #b7b7b5 #4c6458 #f08f86 #fbc4b8',
      '#141a30 #38405e #4c5474 #2c3a52 #0c1520 #f6e4dc #9a8aa8',
    ],
    summer: [
      '#a9cfd0 #f6ecc8 #fbf6e2 #8fb3a8 #1f5248 #fff6d2 #ffe08a',
      '#0a1a30 #23495a #3a6470 #1c4250 #06161c #fbeec4 #7fa6a0',
    ],
    autumn: [
      '#e9b878 #f8e0b8 #fbecd2 #c98f68 #5f2f24 #d9482a #f2a05e',
      '#1c1424 #55343c #6e4a4c #43283a #150b12 #f6c98a #b0704e',
    ],
    winter: [
      '#b9c7d4 #e6ecef #f6f8f9 #a5b4c1 #3d5063 #fdfdfb #ffffff',
      '#0a1224 #26384f #41566e #223850 #080f1a #eef3f8 #7f9ab8',
    ],
  },
  zen: {
    spring: [
      '#f8f1ee #f3e4e1 #e3b9bb #c3cdb6 #b98d92 #ffffff',
      '#14141f #1f1e2e #4a3144 #2c3f40 #06060c #a08aa6',
    ],
    summer: [
      '#f3f4ec #e6ecdf #a9c6b6 #d9d3a2 #7fa194 #ffffff',
      '#0b171b #12252a #1d4a4a #3a4a34 #03090b #7fb0aa',
    ],
    autumn: [
      '#f8f0e4 #f1e0ca #dfae7c #c99a86 #b07c50 #ffffff',
      '#181113 #271a1b #5a3423 #452733 #080405 #c79a78',
    ],
    winter: [
      '#f3f5f7 #e4e9ee #aebfce #c9cbd8 #8398ab #ffffff',
      '#0c111b #161f2d #2a4058 #33344f #03060b #8fa9c2',
    ],
  },
}

const SLOTS = 12

/** The shader's colours for a season, mixed from day (night = 0) to night (1). */
export function sceneColours(style: LockStyle, season: LockSeason, night: number): number[] {
  const [day, dark] = PALETTES[style][season].map(hex)
  const colours = day.map((v, i) => v + (dark[i] - v) * night)
  // Sun and moon keep their own colours whatever the time
  if (style === 'hills') colours.push(...day.slice(15, 21), ...dark.slice(15, 21))
  while (colours.length < SLOTS * 3) colours.push(0)
  return colours
}

/** The same background as a plain gradient, for devices without WebGL. */
export function fallbackGradient(style: LockStyle, season: LockSeason, night: number): string {
  const c = sceneColours(style, season, night)
  const rgb = (slot: number) =>
    `rgb(${c
      .slice(slot * 3, slot * 3 + 3)
      .map((v) => Math.round(v * 255))
      .join(' ')})`
  return `linear-gradient(${rgb(0)}, ${rgb(1)})`
}
