import {readFileSync, readdirSync} from 'node:fs'
import {describe, expect, it} from 'vitest'
import {languageName, pickName, toGrampsLanguage} from '../src/languages.js'
import {distance, getCoordinates, rankResults} from '../src/search.js'
import {
  getBranch,
  isGrampsType,
  isSettlement,
  toGrampsType,
  typeLabel,
} from '../src/types.js'

const typed = (...ids) => ({type: ids.map(value => ({value}))})

describe('types', () => {
  it('falls back from the language to English, German and the number', () => {
    expect(typeLabel('55', 'pl')).toBe('wieś')
    expect(typeLabel('55', 'pt_BR')).toBe('village')
    expect(typeLabel('2', 'en')).toBe('Amtsbezirk')
    expect(typeLabel('99999', 'de')).toBe('99999')
  })

  it('maps to Gramps types only where they match', () => {
    expect(toGrampsType('55', 'de')).toBe('Village')
    expect(toGrampsType('150', 'de')).toBe('City')
    expect(toGrampsType('2', 'de')).toBe('Amtsbezirk')
  })

  it('recognizes the types GetGOV stores', () => {
    expect(isGrampsType('55', 'Dorf')).toBe(true)
    expect(isGrampsType('55', 'Village')).toBe(true)
    expect(isGrampsType('55', 'Town')).toBe(false)
    expect(isGrampsType('2', '')).toBe(false)
  })

  it('sorts objects into branches', () => {
    expect(getBranch(typed('18'))).toBe('civil')
    expect(getBranch(typed('55'))).toBe('civil')
    expect(getBranch(typed('29'))).toBe('church')
    expect(getBranch(typed('3'))).toBe('court')
    expect(getBranch(typed('103'))).toBe('other')
    expect(getBranch({})).toBe('other')
  })

  it('tells settlements from parishes and offices', () => {
    expect(['18', '55', '53'].every(id => isSettlement(typed(id)))).toBe(true)
    expect(['26', '103', '3', '36'].some(id => isSettlement(typed(id)))).toBe(
      false
    )
  })
})

describe('languages', () => {
  it('converts terminological and bibliographic codes', () => {
    expect(
      ['deu', 'dut', 'fre', 'slo', 'cze', 'csb', undefined].map(
        toGrampsLanguage
      )
    ).toEqual(['de', 'nl', 'fr', 'sk', 'cs', '', ''])
    expect(languageName('dut', 'de')).toBe('Niederländisch')
  })

  it('picks a name in the language, then a German one', () => {
    const names = [
      {lang: 'pol', value: 'Wrocław'},
      {lang: 'deu', value: 'Breslau'},
    ]
    expect(pickName(names, 'pl').value).toBe('Wrocław')
    expect(pickName(names, 'en').value).toBe('Breslau')
    expect(pickName([names[0]], 'en').value).toBe('Wrocław')
  })
})

describe('search results', () => {
  const at = (id, name, lat) => ({
    id,
    name: [{value: name}],
    ...typed('55'),
    ...(lat ? {position: {lat, lon: 15}} : {}),
  })
  const objects = [
    at('none', 'Schönberg'),
    at('far', 'Schönberg', 53),
    at('near', 'Neuschönberg', 51.1),
    {id: 'parish', name: [{value: 'Schönberg'}], ...typed('29')},
  ]
  const ids = options =>
    rankResults(objects, {query: 'schönberg', ...options}).map(
      ({object}) => object.id
    )

  it('come nearest first, without a position last', () => {
    expect(
      ids({position: {lat: 51, lon: 15}, settlementsOnly: true})
    ).toEqual(['near', 'far', 'none'])
  })

  it('come by name for places without coordinates', () => {
    expect(ids({position: null, settlementsOnly: true})).toEqual([
      'far',
      'none',
      'near',
    ])
    expect(ids({position: null, settlementsOnly: false})).toContain('parish')
  })

  it('measures distances', () => {
    expect(distance({lat: 51, lon: 15}, {lat: 52, lon: 15})).toBeCloseTo(111.2, 1)
    expect(distance(null, {lat: 52, lon: 15})).toBeNull()
    expect(getCoordinates({lat: '', long: '', profile: {lat: 0, long: 0}})).toBe(
      null
    )
    expect(
      getCoordinates({lat: '51N', long: '0', profile: {lat: 51, long: 0}})
    ).toEqual({lat: 51, lon: 0})
  })
})

describe('translations', () => {
  const source = readdirSync('src')
    .filter(file => file.endsWith('.js'))
    .map(file => readFileSync(`src/${file}`, 'utf8'))
    .join('\n')
  const german = JSON.parse(readFileSync('translations/de.json', 'utf8'))
  const literals = [
    ...source.matchAll(/(?:\b_|this\._)\(\s*'([^']+)'/g),
    ...source.matchAll(/^ {2}(?:civil|church|court|other): '([^']+)'/gm),
    ...source.matchAll(/title: '([^']+)'/g),
  ].map(match => match[1])

  it('cover every string, and nothing else', () => {
    expect([...new Set(literals)].sort()).toEqual(Object.keys(german).sort())
  })

  it('keep the placeholders', () => {
    const count = text => text.split('%s').length
    for (const [text, translation] of Object.entries(german)) {
      expect(count(translation), text).toBe(count(text))
    }
  })
})
