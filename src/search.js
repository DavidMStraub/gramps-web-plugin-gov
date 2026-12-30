/*
Ranking of search results
*/

import {isSettlement} from './types.js'

const EARTH_RADIUS_KM = 6371

// Coordinates of a Gramps place as numbers, or null
export function getCoordinates(place) {
  // The profile has the coordinates as numbers, whatever their format
  if (!place?.lat || !place?.long) return null
  const {lat, long} = place.profile ?? {}
  if ([lat, long].some(v => v === null || v === undefined || v === '')) {
    return null
  }
  const position = {lat: Number(lat), lon: Number(long)}
  return Number.isFinite(position.lat) && Number.isFinite(position.lon)
    ? position
    : null
}

const radians = degrees => (degrees * Math.PI) / 180

// In kilometres, or null if a position is unknown
export function distance(a, b) {
  if (!a || !b) return null
  const h =
    Math.sin(radians(b.lat - a.lat) / 2) ** 2 +
    Math.cos(radians(a.lat)) *
      Math.cos(radians(b.lat)) *
      Math.sin(radians(b.lon - a.lon) / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

function nameRank(object, query) {
  const wanted = query.trim().toLowerCase()
  const names = (object.name ?? []).map(({value}) =>
    `${value ?? ''}`.toLowerCase()
  )
  if (names.includes(wanted)) return 0
  return names.some(name => name.startsWith(wanted)) ? 1 : 2
}

/*
The results as [{object, distance}]: the nearest first if the Gramps place has
coordinates, otherwise and among those without a position by name.
*/
export function rankResults(objects, {query, position, settlementsOnly}) {
  return objects
    .filter(object => !settlementsOnly || isSettlement(object))
    .map(object => ({
      object,
      distance: distance(position, object.position),
      rank: nameRank(object, query),
    }))
    .sort(
      (a, b) =>
        (a.distance ?? Infinity) - (b.distance ?? Infinity) ||
        a.rank - b.rank ||
        Number(!a.object.position) - Number(!b.object.position)
    )
    .map(({object, distance: km}) => ({object, distance: km}))
}
