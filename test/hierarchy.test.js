import {describe, expect, it, vi} from 'vitest'
import {
  appliesIn,
  identifyingParents,
  includesObject,
  loadAncestors,
  loadDirectParents,
} from '../src/hierarchy.js'

// Reduced from Schönberg / Piaseczna, SCHERGJO71NH
const objects = Object.fromEntries(
  [
    ['place', '18', [
      {ref: 'gmina'},
      {ref: 'amtsbezirk', year: 1885},
      {ref: 'goerlitz', endYear: 1945},
      {ref: 'registry', year: 1885},
    ]],
    ['gmina', '162', [{ref: 'powiat', beginYear: 1999}]],
    ['powiat', '36', []],
    ['amtsbezirk', '2', [{ref: 'goerlitz'}]],
    ['registry', '103', [{ref: 'goerlitz', year: 1883}]],
    ['goerlitz', '36', [{ref: 'liegnitz', endYear: 1945}, {ref: 'parish'}]],
    ['parish', '92', []],
    ['liegnitz', '46', [
      {ref: 'lower', beginYear: 1919, endYear: 1938},
      {ref: 'lower', beginYear: 1941, endYear: 1945},
      {ref: 'silesia', beginYear: 1809, endYear: 1919},
      {ref: 'silesia', beginYear: 1938, endYear: 1941},
    ]],
    ['silesia', '45', [{ref: 'prussia'}]],
    ['lower', '45', [{ref: 'prussia'}]],
    ['prussia', '31', [{ref: 'union'}]],
    ['union', '71', []],
    ['a', '18', [{ref: 'b'}]],
    ['b', '36', [{ref: 'a'}]],
  ].map(([id, type, partOf]) => [id, {id, type: [{value: type}], partOf}])
)

const getObject = async id => {
  if (!objects[id]) throw new Error(id)
  return objects[id]
}
const outline = nodes =>
  nodes.map(({object, parents}) =>
    parents.length > 0 ? [object.id, ...outline(parents)] : object.id
  )
const ancestors = async (id, year, branch = 'civil') =>
  outline(await loadAncestors(objects[id], {year, branch, getObject}))

describe('hierarchy by year', () => {
  it('follows the relations that hold', async () => {
    expect(await ancestors('place', 1900)).toEqual([
      ['goerlitz', ['liegnitz', ['silesia', 'prussia']]],
    ])
    expect(await ancestors('place', 1925)).toEqual([
      ['goerlitz', ['liegnitz', ['lower', 'prussia']]],
    ])
  })

  it('uses undated relations only if no dated one holds', async () => {
    expect(await ancestors('place', 2020)).toEqual([['gmina', 'powiat']])
    expect(await ancestors('place', 1960)).toEqual(['gmina'])
  })

  it('shows both parents in a year of change', async () => {
    // Prussia is expanded once only
    expect(await ancestors('liegnitz', 1938)).toEqual([
      ['lower', 'prussia'],
      ['silesia', 'prussia'],
    ])
  })

  it('leaves out other branches and confederations', async () => {
    expect(await ancestors('goerlitz', 1900)).toEqual([
      ['liegnitz', ['silesia', 'prussia']],
    ])
    expect(await ancestors('goerlitz', 1900, 'church')).toEqual(['parish'])
  })

  it('finds an object among the levels', async () => {
    const options = {year: 1885, branch: 'civil', getObject}
    const nodes = await loadAncestors(objects.amtsbezirk, options)
    expect(includesObject(nodes, 'goerlitz')).toBe(true)
    expect(includesObject(nodes, 'prussia')).toBe(true)
    expect(includesObject(nodes, 'gmina')).toBe(false)
  })

  it('stops at cycles', async () => {
    expect(await ancestors('a', 2000)).toEqual(['b'])
  })

  it('limits the depth', async () => {
    const chain = async id => ({
      id,
      type: [{value: '18'}],
      partOf: [{ref: `${Number(id) + 1}`}],
    })
    const get = vi.fn(chain)
    await loadAncestors(await chain('0'), {
      year: 2000,
      branch: 'civil',
      getObject: get,
    })
    expect(get).toHaveBeenCalledTimes(10)
  })

  it('leaves out a parent that cannot be loaded, but not all', async () => {
    const some = {id: 'x', partOf: [{ref: 'missing'}, {ref: 'powiat'}]}
    const none = {id: 'x', partOf: [{ref: 'missing'}]}
    expect(await loadDirectParents(some, getObject)).toHaveLength(1)
    await expect(loadDirectParents(none, getObject)).rejects.toThrow()
  })
})

describe('direct parents', () => {
  it('groups relations and says which apply', async () => {
    const parents = await loadDirectParents(objects.liegnitz, getObject)
    expect(parents.map(p => [p.object.id, p.relations.length])).toEqual([
      ['lower', 2],
      ['silesia', 2],
    ])
    expect(appliesIn(parents, 1900).map(({ref}) => ref)).toEqual(['silesia'])
    expect(appliesIn(parents, 1960)).toEqual([])
  })

  it('identifies a place by its present and its last former parent', async () => {
    const parents = await loadDirectParents(objects.place, getObject)
    expect(
      identifyingParents(parents, 2026).map(({object}) => object.id)
    ).toEqual(['gmina', 'goerlitz'])
  })
})
