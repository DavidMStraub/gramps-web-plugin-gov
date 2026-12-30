/*
GOV plugin for Gramps Web: a section on place pages that links places to GOV
and shows and transfers its data
*/

// eslint-disable-next-line import/no-unresolved
import translations from 'virtual:translations'
import {GovPlace} from './section.js'

export async function register(host) {
  window.customElements.define('gov-place', GovPlace)
  await host.ready()
  host.registerTranslations(translations)
  host.registerObjectSection({
    name: 'place',
    tag: 'gov-place',
    title: 'Historical gazetteer (GOV)',
    objectTypes: ['place'],
    // The section shows itself: users who cannot edit see linked places only
    initiallyHidden: true,
  })
}
