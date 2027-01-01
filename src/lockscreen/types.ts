export type LockStyle = 'discs' | 'hills' | 'zen'
export type LockSeason = 'spring' | 'summer' | 'autumn' | 'winter'

/** What can be chosen in the settings; `random` picks anew each time the diary locks */
export type LockStyleChoice = LockStyle | 'random'
export type LockSeasonChoice = LockSeason | 'auto' | 'random'

export const LOCK_STYLES: LockStyle[] = ['discs', 'hills', 'zen']
export const LOCK_SEASONS: LockSeason[] = ['spring', 'summer', 'autumn', 'winter']

export const pickRandom = <T>(options: readonly T[]): T =>
  options[Math.floor(Math.random() * options.length)]
