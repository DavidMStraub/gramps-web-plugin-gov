/*
Access to the GOV API and to links to GOV
*/

const HOST = 'https://gov.genealogy.net'
const TIMEOUT = 30000
const MAX_REQUESTS = 6

export class NotFoundError extends Error {}

export const getGovUrl = id => `${HOST}/item/show/${encodeURIComponent(id)}`

// GOV IDs look like SCHERGJO71NH, KLEERG_O8251, adm_131057 or object_1187745
const looksLikeId = text => /^(?=.*\d)[\w-]{8,}$/.test(text)

function idFromUrl(text) {
  const match =
    /^(?:https?:\/\/)?gov\.genealogy\.net\/(item\/show\/|semanticWeb\/about\/)?([^/?#\s]+)\/?(?:[?#].*)?$/i.exec(
      `${text ?? ''}`.trim()
    )
  if (!match) return ''
  let id
  try {
    id = decodeURIComponent(match[2])
  } catch {
    return ''
  }
  return match[1] || looksLikeId(id) ? id : ''
}

// The ID in what the user typed: an ID or a link; '' if it is a name
export function parseGovId(text) {
  const trimmed = text.trim()
  return idFromUrl(trimmed) || (looksLikeId(trimmed) ? trimmed : '')
}

// The GOV ID a Gramps place is linked to, or ''
export function getLinkedId(place) {
  for (const {path} of place?.urls ?? []) {
    const id = idFromUrl(path)
    if (id) return id
  }
  return ''
}

export const isLinkTo = (url, id) => idFromUrl(url.path) === id

let running = 0
const waiting = []

async function limited(task) {
  if (running >= MAX_REQUESTS) {
    await new Promise(resolve => {
      waiting.push(resolve)
    })
  } else {
    running += 1
  }
  try {
    return await task()
  } finally {
    // the place passes on to the next request, if there is one
    const next = waiting.shift()
    if (next) next()
    else running -= 1
  }
}

async function request(path, params) {
  const response = await fetch(
    `${HOST}/api/${path}?${new URLSearchParams(params)}`,
    {signal: AbortSignal.timeout(TIMEOUT)}
  )
  if (response.status === 404) {
    throw new NotFoundError(path)
  }
  if (!response.ok) {
    throw new Error(`GOV: ${response.status}`)
  }
  return response.json()
}

const objects = new Map()

// Objects are kept until the page is reloaded; failed requests are not
export function getObject(id) {
  if (!objects.has(id)) {
    const promise = limited(() => request('getObject', {itemId: id}))
    objects.set(id, promise)
    promise.catch(() => objects.delete(id))
  }
  return objects.get(id)
}

export const searchByName = name =>
  limited(() => request('searchByNameAndType', {placename: name}))
