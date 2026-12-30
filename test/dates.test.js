import {describe, expect, it} from 'vitest'
import {
  closestYear,
  formatPeriod,
  getSpan,
  holdsIn,
  isDated,
  toGrampsDate,
} from '../src/dates.js'

const _ = (text, ...args) => args.reduce((t, a) => t.replace('%s', a), text)
const day = (jd, precision = 2) => ({jd, precision})

describe('reading GOV dates', () => {
  it('converts Julian days', () => {
    // the census of 13 September 1950, and the change of postal codes
    expect(getSpan({timespan: {begin: day(2433538)}}).begin).toEqual({
      year: 1950,
      month: 9,
      day: 13,
    })
    expect(getSpan({timespan: {begin: day(2449170)}}).begin).toEqual({
      year: 1993,
      month: 7,
      day: 1,
    })
  })

  it('keeps only what the precision covers', () => {
    expect(getSpan({timespan: {begin: day(2433538, 1)}}).begin).toEqual({
      year: 1950,
      month: 9,
      day: 0,
    })
    expect(getSpan({timespan: {begin: day(2433538, 0)}}).begin).toEqual({
      year: 1950,
      month: 0,
      day: 0,
    })
  })

  it('tells dated from undated', () => {
    expect(isDated({})).toBe(false)
    expect(isDated({timespan: {}})).toBe(false)
    expect(isDated({year: 1885})).toBe(true)
    expect(isDated({endYear: 1945})).toBe(true)
  })

  it('includes both ends of a period', () => {
    const item = {beginYear: 1919, endYear: 1938}
    expect([1918, 1919, 1938, 1939].map(y => holdsIn(item, y))).toEqual([
      false,
      true,
      true,
      false,
    ])
    expect(holdsIn({}, 1500)).toBe(true)
    expect(holdsIn({year: 1885}, 1886)).toBe(false)
    expect(closestYear(item, 1900)).toBe(1919)
    expect(closestYear(item, 2000)).toBe(1938)
    expect(closestYear({beginYear: 1945}, 2000)).toBe(2000)
  })

  it('formats periods', () => {
    expect(formatPeriod({}, _)).toBe('')
    expect(formatPeriod({year: 1885}, _)).toBe('1885')
    expect(formatPeriod({beginYear: 1945}, _)).toBe('since 1945')
    expect(formatPeriod({endYear: 1945}, _)).toBe('until 1945')
    expect(formatPeriod({beginYear: 1919, endYear: 1938}, _)).toBe('1919–1938')
  })
})

describe('Gramps dates', () => {
  it.each([
    [{year: 1885}, 0, [0, 0, 1885, false]],
    [{beginYear: 1945}, 7, [0, 0, 1945, false]],
    [{endYear: 1945}, 8, [0, 0, 1945, false]],
    [
      {beginYear: 1919, endYear: 1938},
      5,
      [0, 0, 1919, false, 0, 0, 1938, false],
    ],
    [
      {timespan: {begin: day(2433538), end: day(2433538)}},
      0,
      [13, 9, 1950, false],
    ],
  ])('converts %j', (item, modifier, dateval) => {
    expect(toGrampsDate(item)).toMatchObject({modifier, dateval})
  })

  it('has none for undated items', () => {
    expect(toGrampsDate({})).toBeNull()
  })
})
