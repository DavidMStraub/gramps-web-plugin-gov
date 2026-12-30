// Reduces GOV's list of types to src/types.json:
// {<number>: {groups: [<group>], labels: {<language>: <label>}}}
// Run `npm run types` to update it.
import {writeFileSync} from 'node:fs'

const URL = 'https://gov.genealogy.net/types.owl'

const response = await fetch(URL)
if (!response.ok) {
  throw new Error(`Could not load ${URL} (${response.status})`)
}
const xml = await response.text()

const ENTITIES = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'"}
const decode = text =>
  text.replace(/&(amp|lt|gt|quot|apos);/g, (_, name) => ENTITIES[name])

const types = {}
const elements =
  /<([\w.:]+) rdf:about="http:\/\/gov\.genealogy\.net\/types\.owl#(\d+)">([\s\S]*?)<\/\1>/g
for (const [, tag, id, body] of xml.matchAll(elements)) {
  const groups = [`${tag} ${body}`]
    .flatMap(text => [...text.matchAll(/group_(\d+)/g)])
    .map(match => Number(match[1]))
  const labels = {}
  for (const [, lang, label] of body.matchAll(
    /<rdfs:label xml:lang="(\w+)">([^<]*)</g
  )) {
    labels[lang] = decode(label).trim()
  }
  types[id] = {groups: [...new Set(groups)].sort((a, b) => a - b), labels}
}

writeFileSync('src/types.json', `${JSON.stringify(types, null, 1)}\n`)
console.log(`${Object.keys(types).length} types`)
