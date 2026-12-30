/*
Changes to Gramps places. Each function takes a place as the Web API returns it
and gives the object to send back.
*/

import {getGovUrl, getLinkedId, isLinkTo} from './gov.js'
import {toGrampsDate} from './dates.js'
import {toGrampsLanguage} from './languages.js'

// Thrown if a value the user agreed to replace is no longer there
export class ChangedError extends Error {}

const UNKNOWN_TYPE = 'Unknown'

// The type as a string, '' if unknown
export function getPlaceType(place) {
  const type = place?.place_type?.string ?? place?.place_type
  return typeof type === 'string' && type !== UNKNOWN_TYPE ? type : ''
}

export function hasName(place, value) {
  return [place?.name, ...(place?.alt_names ?? [])].some(
    name => name?.value?.trim() === value?.trim()
  )
}

// Without what the Web API adds. Older versions stored a stray `type`, which
// the API now rejects.
function toWritable(place) {
  const {extended, profile, backlinks, formatted, type, ...writable} = place
  return {_class: 'Place', ...writable}
}

export function addLink(place, id) {
  const linked = getLinkedId(place)
  if (linked && linked !== id) throw new ChangedError()
  const urls = place.urls ?? []
  return {
    ...toWritable(place),
    urls: linked
      ? urls
      : [
          ...urls,
          {
            _class: 'Url',
            path: getGovUrl(id),
            desc: 'GOV',
            type: 'Web Home',
            private: false,
          },
        ],
  }
}

export const removeLink = (place, id) => ({
  ...toWritable(place),
  urls: (place.urls ?? []).filter(url => !isLinkTo(url, id)),
})

// Adds a GOV name as an alternative name, unless the place has it
export function addName(place, govName) {
  const names = place.alt_names ?? []
  if (hasName(place, govName.value)) return toWritable(place)
  const date = toGrampsDate(govName)
  return {
    ...toWritable(place),
    alt_names: [
      ...names,
      {
        _class: 'PlaceName',
        value: govName.value,
        lang: toGrampsLanguage(govName.lang),
        ...(date ? {date} : {}),
      },
    ],
  }
}

// `expected` is the type the user saw and agreed to replace
export function setType(place, type, expected) {
  if (getPlaceType(place) !== expected) throw new ChangedError()
  return {...toWritable(place), place_type: type}
}

// `expected` has the `lat` and `long` the user saw and agreed to replace
export function setCoordinates(place, {lat, lon}, expected) {
  if (
    (place.lat ?? '') !== (expected.lat ?? '') ||
    (place.long ?? '') !== (expected.long ?? '')
  ) {
    throw new ChangedError()
  }
  return {...toWritable(place), lat: `${lat}`, long: `${lon}`}
}
