import { describe, expect, it } from 'vitest'
import {
  findTag,
  finishedHashtag,
  matchTags,
  mentionedTags,
  openHashtag,
  tagCalled,
  tagMatchers,
  wordingOf,
} from '../tags'

const names = ['Arbeit', 'Anna', 'Rom', 'Rom 2024', 'Susanna', 'Bär']

describe('finding tags', () => {
  it('ignores case but not accents when looking for the same tag', () => {
    expect(findTag('anna', names)).toBe('Anna')
    expect(findTag('Bar', names)).toBeUndefined()
  })

  it('lists the best match first and the most used without a query', () => {
    expect(matchTags('anna', names, 5)).toEqual(['Anna', 'Susanna'])
    expect(matchTags('2024', names, 5)).toEqual(['Rom 2024'])
    expect(matchTags('bar', names, 5)).toEqual(['Bär'])
    expect(matchTags('', names, 2)).toEqual(['Arbeit', 'Anna'])
  })
})

describe('hashtags', () => {
  it.each([
    ['Lunch with #anna ', 'Anna'],
    ['(#Wandern)', 'Wandern'],
    ['#anna-lena,', 'anna-lena'],
    ['#Rom w', 'Rom'],
    ['#rom 2024 ', 'Rom 2024'],
  ])('completes "%s"', (text, tag) => {
    expect(finishedHashtag(text, names)?.tag).toBe(tag)
  })

  it.each([
    '#anna',
    '#Rom ',
    '#Rom 2',
    '#1 ',
    'C# ',
    '# Heading ',
    '## x ',
    'https://a.de/#top ',
    '#anna left',
  ])('leaves "%s" alone', (text) => {
    expect(finishedHashtag(text, names)).toBeNull()
  })

  it('completes one at the end of the text', () => {
    expect(finishedHashtag('a #anna', names, true)).toEqual({ tag: 'Anna', index: 2, length: 5 })
    expect(finishedHashtag('#anna left', names, true)).toBeNull()
  })

  it('allows spaces only while a tag begins like that', () => {
    expect(openHashtag('x #rom 2', names)).toBe('rom 2')
    expect(openHashtag('x #anna w', names)).toBeNull()
    expect(openHashtag('x #', names)).toBe('')
  })
})

describe('tags mentioned in a text', () => {
  const matchers = tagMatchers([
    { name: 'Rom' },
    { name: 'wandern' },
    { name: 'fm', kind: 'person', title: 'Frank Müller' },
    { name: '2024' },
  ])

  it('finds whole words, in the order they appear', () => {
    expect(mentionedTags('Zum Wandern nach Rom.', matchers)).toEqual(['wandern', 'Rom'])
    expect(mentionedTags('Romane, Rom-Reise, Strom, 2024', matchers)).toEqual([])
  })

  it("finds people by first name and with an s, but not a word that isn't a name", () => {
    expect(mentionedTags('Franks Geburtstag', matchers)).toEqual(['fm'])
    expect(mentionedTags("Frank's birthday", matchers)).toEqual(['fm'])
    expect(mentionedTags('to be frank', matchers)).toEqual([])
  })
})

describe('people and journeys by what they are called', () => {
  const dad = { name: 'Hans Meier', kind: 'person', title: 'Dad' }
  const annas = [
    { name: 'Anna Berg', kind: 'person', title: 'Anna' },
    { name: 'Anna Klein', kind: 'person', title: 'Anna' },
  ]
  const trip = { name: 'Albanien 2022-09', kind: 'journey', title: 'Roadtrip' }
  const tags = [{ name: 'Rom' }, dad, ...annas, trip]
  const mentioned = (text: string) => mentionedTags(text, tagMatchers(tags))

  it('finds the tag for a name', () => {
    expect(tagCalled('dad', tags)).toBe('Hans Meier')
    expect(tagCalled('hans meier', tags)).toBe('Hans Meier')
    expect(tagCalled('Anna', tags)).toBeNull()
    expect(tagCalled('Anna', [...tags, { name: 'anna' }])).toBe('anna')
    expect(tagCalled('Roadtrip', tags)).toBeUndefined()
    expect(matchTags('dad', tags, 5)).toEqual(['Hans Meier'])
    expect(matchTags('road', tags, 5)).toEqual(['Albanien 2022-09'])
  })

  it('writes the name instead of the tag', () => {
    expect(wordingOf(dad)).toBe('Dad')
    expect(wordingOf(trip)).toBe('Albanien')
    expect(finishedHashtag('#dad ', tags)).toEqual({
      tag: 'Hans Meier',
      index: 0,
      length: 4,
      text: 'Dad',
    })
  })

  it('leaves a hashtag alone that several people could be', () => {
    expect(finishedHashtag('#Anna, ', tags)).toBeNull()
    expect(finishedHashtag('#Anna,', tags)).toBeNull()
  })

  it('recognizes people by what they are called, not by a first name nobody uses', () => {
    expect(mentioned('Dinner with Dad')).toEqual(['Hans Meier'])
    expect(mentioned('Hans from work')).toEqual([])
    expect(mentioned('Met Anna')).toEqual(['Anna Berg', 'Anna Klein'])
    expect(mentioned('Back in Albanien')).toEqual(['Albanien 2022-09'])
    const uncle = tagMatchers([{ name: 'Peter Klein', kind: 'person', title: 'Uncle Peter' }])
    expect(mentionedTags('My other uncle, Uncle Tom', uncle)).toEqual([])
    expect(mentionedTags('Uncle Peter came', uncle)).toEqual(['Peter Klein'])
  })
})
