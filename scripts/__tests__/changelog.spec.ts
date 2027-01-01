import { expect, it } from 'vitest'
import { newestChanges } from '../changelog'

it('takes every file of the newest dates', () => {
  const all = newestChanges(Infinity)
  const last = all.map((part) => part.date).sort().at(-1)
  const newest = newestChanges(1)
  expect(newest).toEqual(all.filter((part) => part.date === last))
  expect(newest.length).toBeGreaterThan(0)
})
