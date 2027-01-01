import { describe, it, expect } from 'vitest'
import { ageAtDeath, isBirthday, yearsSinceBirth } from '../birthday'

const on = (text: string) => new Date(`${text}T12:00:00`)

describe('birthday', () => {
  it('compares day and month, with or without a year', () => {
    expect(isBirthday('1985-06-12', on('2026-06-12'))).toBe(true)
    expect(isBirthday('--06-12', on('2026-06-12'))).toBe(true)
    expect(isBirthday('1985-06-12', on('2026-06-13'))).toBe(false)
    expect(isBirthday('1985-06-12', on('2026-07-12'))).toBe(false)
  })

  it('needs a known day', () => {
    for (const born of [undefined, '', '1985', '1985-06', '--06']) {
      expect(isBirthday(born, on('2026-06-01'))).toBe(false)
    }
  })

  it('moves 29 February to the 28th in years without one', () => {
    expect(isBirthday('2000-02-29', on('2026-02-28'))).toBe(true)
    expect(isBirthday('2000-02-29', on('2028-02-28'))).toBe(false)
    expect(isBirthday('2000-02-29', on('2028-02-29'))).toBe(true)
  })

  it('counts the years when the year is known', () => {
    expect(yearsSinceBirth('1985-06-12', on('2026-06-12'))).toBe(41)
    expect(yearsSinceBirth('--06-12', on('2026-06-12'))).toBeNull()
    expect(yearsSinceBirth('2026-06-12', on('2026-06-12'))).toBeNull()
  })

  it('tells the age at death only when it is certain', () => {
    expect(ageAtDeath('1941-03-02', '2020-03-01')).toBe(78)
    expect(ageAtDeath('1941-03-02', '2020-03-02')).toBe(79)
    expect(ageAtDeath('1941-03', '2020-02')).toBe(78)
    expect(ageAtDeath('1941-03', '2020-03-15')).toBeNull()
    expect(ageAtDeath('1941', '2020')).toBeNull()
    expect(ageAtDeath('--03-02', '2020-03-02')).toBeNull()
    expect(ageAtDeath(undefined, '2020-03-02')).toBeNull()
  })
})
