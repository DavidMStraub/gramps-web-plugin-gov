/*
The objects a GOV object belongs to. They form a graph with civil, church and
court branches, in which most relations hold for some years only.
*/

import {holdsIn, isDated, getSpan} from './dates.js'
import {getBranch, isConfederation} from './types.js'

const MAX_DEPTH = 10

// The relations to use for a year: the dated ones that hold, or the undated
// ones if there are none, since those may be from any time
export function relationsIn(relations, year) {
  const dated = relations.filter(
    relation => isDated(relation) && holdsIn(relation, year)
  )
  return dated.length > 0
    ? dated
    : relations.filter(relation => !isDated(relation))
}

// Court and other objects are part of civil ones further up
const staysIn = (branch, object) => {
  const other = getBranch(object)
  return (
    other === branch ||
    (other === 'civil' && (branch === 'court' || branch === 'other'))
  )
}

// The parents that could be loaded, as [{relation, object}]. One that fails is
// left out, but if all do, GOV is unreachable.
async function loadParents(relations, getObject) {
  const results = await Promise.allSettled(
    relations.map(({ref}) => getObject(ref))
  )
  if (results.length > 0 && results.every(r => r.status === 'rejected')) {
    throw results[0].reason
  }
  return results.flatMap(({status, value}, i) =>
    status === 'fulfilled' && !isConfederation(value)
      ? [{relation: relations[i], object: value}]
      : []
  )
}

/*
The levels above an object in a year, as a list of {object, relation, parents}.
An object is expanded only the first time it occurs. `path` has the IDs below
the level, which are left out in case of cycles.
*/
export async function loadAncestors(
  object,
  {year, branch, getObject},
  path = [],
  seen = new Set()
) {
  if (path.length >= MAX_DEPTH) return []
  const below = [...path, object.id]
  // Relations are chosen after leaving out those of other branches, so that
  // e.g. a dated church does not hide an undated district
  const loaded = await loadParents(object.partOf ?? [], getObject)
  const inBranch = loaded.filter(
    parent =>
      staysIn(branch, parent.object) && !below.includes(parent.object.id)
  )
  const used = relationsIn(
    inBranch.map(({relation}) => relation),
    year
  )
  const nodes = []
  for (const {relation, object: parent} of inBranch) {
    if (
      used.includes(relation) &&
      !nodes.some(node => node.object.id === parent.id)
    ) {
      const isNew = !seen.has(parent.id)
      seen.add(parent.id)
      nodes.push({
        object: parent,
        relation,
        parents: isNew
          ? // eslint-disable-next-line no-await-in-loop
            await loadAncestors(
              parent,
              {year, branch, getObject},
              below,
              seen
            )
          : [],
      })
    }
  }
  return nodes
}

// Whether an object is among the levels above
export const includesObject = (nodes, id) =>
  nodes.some(
    ({object, parents}) => object.id === id || includesObject(parents, id)
  )

// The direct parents, as [{object, branch, relations}], one entry per parent
export async function loadDirectParents(object, getObject) {
  const parents = new Map()
  const loaded = await loadParents(object.partOf ?? [], getObject)
  loaded.forEach(({relation, object: parent}) => {
    if (!parents.has(parent.id)) {
      parents.set(parent.id, {
        object: parent,
        branch: getBranch(parent),
        relations: [],
      })
    }
    parents.get(parent.id).relations.push(relation)
  })
  return [...parents.values()]
}

// The relations of the parents that apply in a year
export const appliesIn = (parents, year) =>
  relationsIn(
    parents.flatMap(({relations}) => relations),
    year
  )

const lastYear = ({relation}) => getSpan(relation).end?.year ?? Infinity

/*
Up to two civil parents that tell search results of the same name apart: the
present one, and the last one before. Objects without a civil parent, such as
parishes, get one of their own branch.
*/
export function identifyingParents(parents, thisYear) {
  const civil = parents.filter(({branch}) => branch === 'civil')
  const flat = (civil.length > 0 ? civil : parents).flatMap(
    ({object, relations}) => relations.map(relation => ({object, relation}))
  )
  const present =
    flat.find(
      ({relation}) => isDated(relation) && holdsIn(relation, thisYear)
    ) ?? flat.find(({relation}) => !isDated(relation))
  // A single year only says that someone found it in a source of that year
  const isPeriod = ({relation}) => {
    const {begin, end} = getSpan(relation)
    return end !== null && begin?.year !== end.year
  }
  const past = flat.filter(
    item => isDated(item.relation) && !holdsIn(item.relation, thisYear)
  )
  const candidates = past.some(isPeriod) ? past.filter(isPeriod) : past
  const [former] = candidates.sort((a, b) => lastYear(b) - lastYear(a))
  return [present, former]
    .filter(Boolean)
    .filter(
      ({object}, i, list) =>
        list.findIndex(item => item.object.id === object.id) === i
    )
}
