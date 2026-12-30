import {describe, expect, it} from 'vitest'
import {getLinkedId, parseGovId} from '../src/gov.js'
import {
  ChangedError,
  addLink,
  addName,
  getPlaceType,
  hasName,
  removeLink,
  setCoordinates,
  setType,
} from '../src/place.js'

const ID = 'SCHERGJO71NH'
const place = () => ({
  handle: 'h1',
  gramps_id: 'P0001',
  name: {_class: 'PlaceName', value: 'Schönberg'},
  alt_names: [],
  place_type: 'Village',
  lat: '51.33',
  long: '15.161',
  urls: [{_class: 'Url', path: 'https://example.org', type: 'Web Home'}],
  note_list: ['n1'],
  profile: {name: 'Schönberg'},
  extended: {notes: []},
  backlinks: {},
  type: 'stray',
})

describe('links to GOV', () => {
  it.each([
    [`https://gov.genealogy.net/item/show/${ID}`, ID],
    [`http://gov.genealogy.net/item/show/${ID}/`, ID],
    [`https://gov.genealogy.net/${ID}`, ID],
    ['https://gov.genealogy.net/item/show/adm_131057?lang=de', 'adm_131057'],
    ['https://gov.genealogy.net/search/index', ''],
    ['https://example.org/item/show/adm_131057', ''],
    ['https://gov.genealogy.net/item/show/%E0', ''],
  ])('reads %s', (path, id) => {
    expect(getLinkedId({urls: [{path}]})).toBe(id)
  })

  it('reads what the user types', () => {
    expect(parseGovId(` ${ID} `)).toBe(ID)
    expect(parseGovId('KLEERG_O8251')).toBe('KLEERG_O8251')
    expect(parseGovId(`https://gov.genealogy.net/item/show/${ID}`)).toBe(ID)
    expect(parseGovId('Schönberg')).toBe('')
    expect(parseGovId('Bad Schönborn 2')).toBe('')
    expect(parseGovId('Reichenbach')).toBe('')
  })

  it('is written as GetGOV does, and only once', () => {
    const linked = addLink(place(), ID)
    expect(linked.urls).toHaveLength(2)
    expect(linked.urls[1].path).toBe(
      `https://gov.genealogy.net/item/show/${ID}`
    )
    expect(linked.gramps_id).toBe('P0001')
    expect(addLink(linked, ID).urls).toHaveLength(2)
    expect(() => addLink(linked, 'adm_131057')).toThrow(ChangedError)
  })

  it('is removed without touching other URLs', () => {
    expect(removeLink(addLink(place(), ID), ID).urls).toEqual(place().urls)
  })
})

describe('changing a place', () => {
  it('sends the place without computed fields', () => {
    const result = addLink(place(), ID)
    expect(result._class).toBe('Place')
    expect(result.note_list).toEqual(['n1'])
    for (const key of ['profile', 'extended', 'backlinks', 'type']) {
      expect(result).not.toHaveProperty(key)
    }
  })

  it('does not change its input', () => {
    const before = place()
    addLink(before, ID)
    addName(before, {value: 'Piaseczna'})
    setType(before, 'Town', 'Village')
    expect(before).toEqual(place())
  })

  it('adds a name as an alternative one', () => {
    const result = addName(place(), {
      value: 'Piaseczna',
      lang: 'pol',
      beginYear: 1945,
    })
    expect(result.name.value).toBe('Schönberg')
    expect(result.alt_names).toEqual([
      expect.objectContaining({
        _class: 'PlaceName',
        value: 'Piaseczna',
        lang: 'pl',
        date: expect.objectContaining({
          modifier: 7,
          dateval: [0, 0, 1945, false],
        }),
      }),
    ])
    expect(hasName(result, 'Piaseczna')).toBe(true)
    expect(addName(result, {value: 'Piaseczna'}).alt_names).toHaveLength(1)
  })

  it('replaces only the type the user saw', () => {
    expect(setType(place(), 'Town', 'Village').place_type).toBe('Town')
    expect(() => setType(place(), 'Town', 'City')).toThrow(ChangedError)
    expect(() => setType(place(), 'Town', '')).toThrow(ChangedError)
  })

  it('takes an unknown type for none', () => {
    expect(getPlaceType({place_type: 'Unknown'})).toBe('')
    expect(getPlaceType({place_type: {string: 'City'}})).toBe('City')
    expect(getPlaceType({})).toBe('')
  })

  it('replaces only the coordinates the user saw', () => {
    const position = {lat: 51.3294, lon: 15.1605}
    const seen = {lat: '51.33', long: '15.161'}
    expect(setCoordinates(place(), position, seen)).toMatchObject({
      lat: '51.3294',
      long: '15.1605',
    })
    expect(() =>
      setCoordinates(place(), position, {lat: '', long: ''})
    ).toThrow(ChangedError)
  })
})
