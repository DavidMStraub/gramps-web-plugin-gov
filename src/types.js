/*
Types of GOV objects
*/

import types from './types.json'
import {toLocale} from './languages.js'

// Groups of types in GOV's ontology
const ADMINISTRATIVE = 1
const CHURCH = 3
const COURT = 6
const SETTLEMENT = 8
// Municipalities and the levels just above and below
const MUNICIPAL = [30, 31, 32]

// Cities that are districts of their own
const CITY_DISTRICTS = ['53', '95', '171']

// Confederations, such as the United Nations and the European Union
const CONFEDERATION = '71'

export const BRANCHES = ['civil', 'church', 'court', 'other']

// The Gramps type of the GOV types that clearly match one
const GRAMPS_TYPES = {
  Country: [50, 56, 72],
  State: [7, 34, 130],
  Province: [45],
  Region: [133, 137],
  Department: [10],
  County: [32, 36],
  District: [5, 170],
  City: [51, 53, 95, 150, 218, 258, 275],
  Borough: [52, 234],
  Neighborhood: [280],
  Municipality: [18, 85, 136, 140, 143, 162, 163, 169, 257],
  Village: [55, 65, 66],
  Hamlet: [69],
  Locality: [39],
  Farm: [24],
  Building: [17],
  Parish: [29, 42, 92],
}

const grampsTypeById = new Map(
  Object.entries(GRAMPS_TYPES).flatMap(([type, ids]) =>
    ids.map(id => [`${id}`, type])
  )
)

const typeIds = object => (object.type ?? []).map(({value}) => value)

function hasGroup(object, ...groups) {
  return typeIds(object).some(id =>
    types[id]?.groups.some(group => groups.includes(group))
  )
}

// The label in the user's language, English or German, else the number
export function typeLabel(id, lang) {
  const labels = types[id]?.labels ?? {}
  return labels[toLocale(lang).split('-')[0]] || labels.en || labels.de || id
}

// The type for the Gramps place: a built-in one, or the label
export const toGrampsType = (id, lang) =>
  grampsTypeById.get(id) ?? typeLabel(id, lang)

// Whether a Gramps place has a GOV type. The GetGOV Gramplet stores the label,
// in any language.
export const isGrampsType = (id, type) =>
  type === grampsTypeById.get(id) ||
  Object.values(types[id]?.labels ?? {}).includes(type)

export function getBranch(object) {
  if (hasGroup(object, CHURCH)) return 'church'
  if (hasGroup(object, ADMINISTRATIVE, SETTLEMENT)) return 'civil'
  if (hasGroup(object, COURT)) return 'court'
  return 'other'
}

export const isConfederation = object => typeIds(object).includes(CONFEDERATION)

// Whether an object is a place people live in, not a parish or an office
export const isSettlement = object =>
  hasGroup(object, SETTLEMENT, ...MUNICIPAL) ||
  typeIds(object).some(id => CITY_DISTRICTS.includes(id))
