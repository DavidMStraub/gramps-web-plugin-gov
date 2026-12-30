/*
The section of a place page: a search for places that are not linked to GOV,
and the GOV data of those that are
*/

import {LitElement, html, nothing} from 'lit'
import {mdiCheck} from '@mdi/js'
import {GrampsjsPluginMixin, fireEvent} from '@gramps-web/plugin-sdk'
// eslint-disable-next-line import/no-unresolved
import translations from 'virtual:translations'

import {
  closestYear,
  formatPeriod,
  getSpan,
  holdsIn,
  isDated,
} from './dates.js'
import {
  NotFoundError,
  getGovUrl,
  getLinkedId,
  getObject,
  parseGovId,
  searchByName,
} from './gov.js'
import {
  appliesIn,
  identifyingParents,
  includesObject,
  loadAncestors,
  loadDirectParents,
} from './hierarchy.js'
import {languageName, pickName, toLocale} from './languages.js'
import {
  ChangedError,
  addLink,
  addName,
  getPlaceType,
  hasName,
  removeLink,
  setCoordinates,
  setType,
} from './place.js'
import {distance, getCoordinates, rankResults} from './search.js'
import {styles} from './styles.js'
import {
  BRANCHES,
  isGrampsType,
  isSettlement,
  toGrampsType,
  typeLabel,
} from './types.js'

const PAGE_SIZE = 8
// Coordinates closer than this, in kilometres, count as the same
const SAME_POSITION_KM = 0.005

const BRANCH_LABELS = {
  civil: 'Administration',
  church: 'Church',
  court: 'Court',
  other: 'Other',
}

const EMPTY_SEARCH = {
  _results: null,
  _query: '',
  _searchError: null,
  _searching: false,
  _settlementsOnly: true,
  _limit: PAGE_SIZE,
}

// The licence of GOV's data, see https://docs.genealogy.net/gov/
const licenseUrl = lang =>
  `https://creativecommons.org/licenses/by-sa/4.0/deed.${
    lang.startsWith('de') ? 'de' : 'en'
  }`

const thisYear = () => new Date().getFullYear()

export class GovPlace extends GrampsjsPluginMixin(LitElement) {
  static get properties() {
    return {
      objectType: {type: String},
      data: {type: Object},
      _year: {state: true},
      _branch: {state: true},
      _object: {state: true},
      _parents: {state: true},
      _parentsFailed: {state: true},
      _levels: {state: true},
      _error: {state: true},
      _showAllPopulation: {state: true},
      _query: {state: true},
      _results: {state: true},
      _searchError: {state: true},
      _searching: {state: true},
      _settlementsOnly: {state: true},
      _limit: {state: true},
      _resultParents: {state: true},
      _saving: {state: true},
      _dialog: {state: true},
      _dialogOpen: {state: true},
    }
  }

  static get styles() {
    return styles
  }

  static get translations() {
    return translations
  }

  constructor() {
    super()
    this.data = {}
    this._year = thisYear()
    this._branch = 'civil'
    this._linkedId = ''
    this._clearObject()
    Object.assign(this, EMPTY_SEARCH)
    this._resultParents = new Map()
    this._saving = false
    this._dialog = null
    this._dialogOpen = false
    this._visible = false
    this._searchId = 0
  }

  get _canEdit() {
    return Boolean(this.appState?.permissions?.canEdit)
  }

  get _lang() {
    return this.appState?.i18n?.lang ?? 'en'
  }

  willUpdate(changed) {
    if (changed.has('data')) {
      const id = getLinkedId(this.data)
      if (id !== this._linkedId) {
        this._linkedId = id
        this._clearObject()
        this._searchId += 1
        Object.assign(this, EMPTY_SEARCH)
        if (id) this._load()
      }
    }
  }

  updated() {
    const visible = Boolean(this._linkedId) || this._canEdit
    if (visible !== this._visible) {
      this._visible = visible
      fireEvent(this, 'section:toggle', {visible})
    }
  }

  // Loading

  _clearObject() {
    this._object = null
    this._parents = null
    this._parentsFailed = false
    this._levels = null
    this._error = null
    this._branch = 'civil'
    this._showAllPopulation = false
  }

  async _load() {
    const id = this._linkedId
    this._error = null
    try {
      const object = await getObject(id)
      if (id !== this._linkedId) return
      this._object = object
    } catch (error) {
      if (id === this._linkedId) this._error = error
      return
    }
    await this._loadParents()
  }

  async _loadParents() {
    const object = this._object
    this._parentsFailed = false
    try {
      const parents = await loadDirectParents(object, getObject)
      if (object !== this._object) return
      this._parents = parents
      if (!this._branches.includes(this._branch)) {
        ;[this._branch] = this._branches
      }
    } catch {
      if (object === this._object) this._parentsFailed = true
      return
    }
    await this._loadLevels()
  }

  // The levels above the direct parents that apply in the selected year
  async _loadLevels() {
    const object = this._object
    const year = this._year
    const branch = this._branch
    const isCurrent = () =>
      object === this._object && year === this._year && branch === this._branch
    this._levels = null
    this._parentsFailed = false
    try {
      const parents = this._branchParents
      const applying = appliesIn(parents, year)
      const levels = new Map()
      const used = parents.filter(({relations}) =>
        relations.some(relation => applying.includes(relation))
      )
      await Promise.all(
        used.map(async ({object: parent}) => {
          levels.set(
            parent.id,
            await loadAncestors(parent, {year, branch, getObject}, [
              object.id,
            ])
          )
        })
      )
      if (isCurrent()) this._levels = levels
    } catch {
      if (isCurrent()) this._parentsFailed = true
    }
  }

  get _branches() {
    const present = BRANCHES.filter(branch =>
      this._parents?.some(parent => parent.branch === branch)
    )
    return present.length > 0 ? present : ['civil']
  }

  get _branchParents() {
    return (this._parents ?? []).filter(({branch}) => branch === this._branch)
  }

  _setYear(year) {
    this._year = year
    if (this._parents) this._loadLevels()
  }

  _setBranch(branch) {
    this._branch = branch
    this._loadLevels()
  }

  // Search

  async _search() {
    const query = this.renderRoot.querySelector('#query').value.trim()
    if (!query) return
    this._searchId += 1
    const searchId = this._searchId
    Object.assign(this, {...EMPTY_SEARCH, _query: query, _searching: true})
    const id = parseGovId(query)
    try {
      const results = id ? [await getObject(id)] : await searchByName(query)
      if (searchId !== this._searchId) return
      this._results = results
      // Better a parish than nothing
      this._settlementsOnly = results.some(isSettlement)
      if (id) this._settlementsOnly = false
      this._loadResultParents()
    } catch (error) {
      if (searchId === this._searchId) this._searchError = error
    } finally {
      if (searchId === this._searchId) this._searching = false
    }
  }

  get _ranked() {
    return rankResults(this._results ?? [], {
      query: this._query,
      position: getCoordinates(this.data),
      settlementsOnly: this._settlementsOnly,
    })
  }

  // Parents of the visible results only, since each takes requests
  _loadResultParents() {
    this._ranked.slice(0, this._limit).forEach(async ({object}) => {
      if (this._resultParents.has(object.id)) return
      try {
        const parents = await this._describeParents(object)
        this._resultParents = new Map(this._resultParents).set(
          object.id,
          parents
        )
      } catch {
        // the result is shown without parents
      }
    })
  }

  // [{names, relation}]: the names of a parent and, if it is called the same
  // as the object, of the level above it
  async _describeParents(object) {
    const year = thisYear()
    const parents = identifyingParents(
      await loadDirectParents(object, getObject),
      year
    )
    const ownNames = (object.name ?? []).map(({value}) => value)
    return Promise.all(
      parents.map(async ({object: parent, relation}) => {
        const at = closestYear(relation, year)
        const objects = [parent]
        if (ownNames.includes(this._name(parent, at))) {
          const above = await loadDirectParents(parent, getObject)
          const [next] = identifyingParents(above, at)
          if (next) objects.push(next.object)
        }
        return {objects, relation, year: at}
      })
    )
  }

  _filterResults(settlementsOnly) {
    this._settlementsOnly = settlementsOnly
    this._limit = PAGE_SIZE
    this._loadResultParents()
  }

  _showMore() {
    this._limit += PAGE_SIZE
    this._loadResultParents()
  }

  // Saving

  // Applies `change` to the current state of the place, not to `data`, which
  // may be out of date
  async _save(change) {
    if (this._saving) return
    this._saving = true
    const url = `/api/places/${this.data.handle}`
    try {
      const current = await this.appState.apiGet(url)
      if ('error' in current) throw new Error(current.error)
      const result = await this.appState.apiPut(url, change(current.data))
      if ('error' in result) throw new Error(result.error)
      fireEvent(this, 'section:reload')
    } catch (error) {
      if (error instanceof ChangedError) {
        fireEvent(this, 'grampsjs:error', {
          message: this._(
            'The place was changed in the meantime. Please check it and try again.'
          ),
        })
        fireEvent(this, 'section:reload')
      } else {
        fireEvent(this, 'grampsjs:error', {message: error.message})
      }
    } finally {
      this._saving = false
    }
  }

  _confirm(headline, text, action, run) {
    this._dialog = {headline, text, action, run}
    this._dialogOpen = true
  }

  _handleDialogClosed(e) {
    this._dialogOpen = false
    if (e.target.returnValue === 'ok') this._dialog?.run()
    e.target.returnValue = ''
  }

  _handleType(govType) {
    const type = toGrampsType(govType, this._lang)
    const current = getPlaceType(this.data)
    const save = () => this._save(place => setType(place, type, current))
    if (!current) {
      save()
      return
    }
    this._confirm(
      this._('Replace the place type?'),
      this._(
        'The type changes from “%s” to “%s”.',
        this._(current),
        this._(type)
      ),
      this._('Replace'),
      save
    )
  }

  _handlePosition(position) {
    const {lat, long} = this.data
    const save = () =>
      this._save(place => setCoordinates(place, position, {lat, long}))
    if (!lat && !long) {
      save()
      return
    }
    this._confirm(
      this._('Replace the coordinates?'),
      this._(
        'The coordinates change from %s to %s.',
        `${lat}, ${long}`,
        `${position.lat}, ${position.lon}`
      ),
      this._('Replace'),
      save
    )
  }

  _handleUnlink() {
    const id = this._linkedId
    this._confirm(
      this._('Remove the link to GOV?'),
      this._(
        'Only the link is removed. Names, type and coordinates of the place stay as they are.'
      ),
      this._('Remove link'),
      () => this._save(place => removeLink(place, id))
    )
  }

  // Formatting

  // The name of a GOV object in a year
  _name(object, year) {
    const names = object.name ?? []
    const valid = names.filter(name => holdsIn(name, year))
    const dated = valid.filter(isDated)
    return (
      pickName(dated, this._lang) ??
      pickName(valid, this._lang) ??
      pickName(names, this._lang) ?? {value: object.id}
    ).value
  }

  // The labels of the types of a GOV object in a year
  _types(object, year) {
    const all = object.type ?? []
    const valid = all.filter(type => holdsIn(type, year))
    const labels = (valid.length > 0 ? valid : all).map(({value}) =>
      typeLabel(value, this._lang)
    )
    return [...new Set(labels)].join(', ')
  }

  _number(value, digits = 0) {
    return new Intl.NumberFormat(toLocale(this._lang), {
      maximumFractionDigits: digits,
    }).format(value)
  }

  _period(item) {
    return formatPeriod(item, (...args) => this._(...args))
  }

  // Rendering

  render() {
    if (!this._visible && !this._linkedId && !this._canEdit) return nothing
    return html`${this._linkedId
      ? this._renderLinked()
      : this._renderSearch()}${this._renderDialog()}`
  }

  _renderDialog() {
    const {headline, text, action} = this._dialog ?? {}
    return html`
      <md-dialog
        .open=${this._dialogOpen}
        @closed=${this._handleDialogClosed}
        @cancel=${e => {
          e.target.returnValue = ''
        }}
      >
        <div slot="headline">${headline}</div>
        <form slot="content" id="confirm" method="dialog">${text}</form>
        <div slot="actions">
          <md-text-button form="confirm" value="cancel"
            >${this._('Cancel')}</md-text-button
          >
          <md-text-button form="confirm" value="ok">${action}</md-text-button>
        </div>
      </md-dialog>
    `
  }

  _renderErrorText(error) {
    return error instanceof NotFoundError
      ? this._('GOV has no entry with this ID.')
      : this._('GOV cannot be reached at the moment.')
  }

  _renderProgress() {
    return html`<md-circular-progress
      indeterminate
      aria-label=${this._('Loading data from GOV')}
    ></md-circular-progress>`
  }

  _renderGovLink(id, label) {
    return html`<a href=${getGovUrl(id)} target="_blank" rel="noopener"
      >${label}</a
    >`
  }

  // Unlinked places

  _renderSearch() {
    return html`
      <p>
        ${this._(
          'Link this place to its GOV entry to see its historical names and administrative divisions.'
        )}
      </p>
      <form
        @submit=${e => {
          e.preventDefault()
          this._search()
        }}
      >
        <div class="query">
          <label for="query" class="secondary"
            >${this._('Name, GOV ID or GOV link')}</label
          >
          <input
            id="query"
            autocomplete="off"
            .defaultValue=${this.data?.name?.value ?? ''}
            aria-describedby="privacy"
            @keydown=${e => {
              if (e.key === 'Enter' && !e.isComposing) {
                e.preventDefault()
                this._search()
              }
            }}
          />
        </div>
        <div class="query-button">
          <md-filled-button
            type="button"
            ?disabled=${this._searching}
            @click=${this._search}
            >${this._('Search GOV')}</md-filled-button
          >
        </div>
      </form>
      <p class="secondary hint" id="privacy">
        ${this._('The search sends this text to gov.genealogy.net.')}
      </p>
      <div aria-live="polite">
        ${this._searching ? this._renderProgress() : ''}
        ${this._searchError
          ? html`<p class="error">
              ${this._renderErrorText(this._searchError)}
            </p>`
          : ''}
        ${this._results ? this._renderResults() : ''}
      </div>
      ${this._renderCredit()}
    `
  }

  _renderResults() {
    const total = this._results.length
    if (total === 0) {
      return html`<p>${this._('GOV has no entry with this name.')}</p>`
    }
    const ranked = this._ranked
    const settlements = this._results.filter(isSettlement).length
    return html`
      ${settlements > 0 && settlements < total
        ? html`<div class="chips">
            ${this._renderChip(
              this._('Places (%s)', this._number(settlements)),
              this._settlementsOnly,
              () => this._filterResults(true)
            )}
            ${this._renderChip(
              this._('All types (%s)', this._number(total)),
              !this._settlementsOnly,
              () => this._filterResults(false)
            )}
          </div>`
        : ''}
      <ul>
        ${ranked
          .slice(0, this._limit)
          .map(result => html`<li>${this._renderResult(result)}</li>`)}
      </ul>
      ${ranked.length > this._limit
        ? html`<md-text-button @click=${this._showMore}
            >${this._('Show more')}</md-text-button
          >`
        : ''}
    `
  }

  _renderChip(label, isSelected, onClick) {
    return html`<button
      type="button"
      class="chip"
      aria-pressed=${isSelected ? 'true' : 'false'}
      @click=${onClick}
    >
      ${label}
    </button>`
  }

  _renderResult({object, distance: km}) {
    const names = [...new Set((object.name ?? []).map(({value}) => value))]
    // the name searched for first, which may be a former one
    const wanted = this._query.toLowerCase()
    names.sort(
      (a, b) =>
        Number(b.toLowerCase() === wanted) - Number(a.toLowerCase() === wanted)
    )
    const parents = (this._resultParents.get(object.id) ?? []).map(
      ({objects, relation, year}) => {
        const name = objects.map(parent => this._name(parent, year)).join(', ')
        return isDated(relation) && !holdsIn(relation, thisYear())
          ? `${name} (${this._period(relation)})`
          : name
      }
    )
    let where = ''
    if (!object.position) {
      where = this._('No position in GOV')
    } else if (km !== null) {
      where = this._formatDistance(km)
    }
    const details = [
      this._types(object, thisYear()),
      parents.join('; '),
      where,
    ]
    return html`
      <div class="row result">
        <div class="main">
          <div class="value">${names.slice(0, 3).join(' / ') || object.id}</div>
          <div class="secondary">${details.filter(Boolean).join(' · ')}</div>
        </div>
        <div class="end">
          ${this._renderGovLink(object.id, this._('Open in GOV'))}
          <md-outlined-button
            ?disabled=${this._saving}
            @click=${() => this._save(place => addLink(place, object.id))}
            >${this._('Link')}</md-outlined-button
          >
        </div>
      </div>
    `
  }

  _formatDistance(km) {
    return km < 1
      ? this._('%s m away', this._number(km * 1000))
      : this._('%s km away', this._number(km, km < 10 ? 1 : 0))
  }

  // Linked places

  _renderLinked() {
    const id = this._linkedId
    const object = this._object
    return html`
      <div class="row">
        <div class="main">
          ${object
            ? html`<div class="value">${this._name(object, this._year)}</div>`
            : ''}
          <div class="secondary">${id}</div>
        </div>
        <div class="end">
          ${this._renderGovLink(id, this._('Open in GOV'))}
        </div>
      </div>
      ${object ? this._renderObject(object) : this._renderNoObject()}
      ${this._renderCredit(
        this._canEdit
          ? html`<md-text-button
              ?disabled=${this._saving}
              @click=${this._handleUnlink}
              >${this._('Remove link')}</md-text-button
            >`
          : ''
      )}
    `
  }

  _renderNoObject() {
    if (!this._error) return this._renderProgress()
    return html`
      <p class="error hint" role="alert">
        ${this._renderErrorText(this._error)}
      </p>
      <md-outlined-button @click=${this._load}
        >${this._('Try again')}</md-outlined-button
      >
    `
  }

  _renderCredit(action = '') {
    return html`
      <footer>
        <span class="secondary"
          >${this._(
            'Data: GOV, Verein für Computergenealogie (CompGen)'
          )}
          ·
          <a href=${licenseUrl(this._lang)} target="_blank" rel="noopener"
            >CC BY-SA 4.0</a
          ></span
        >
        ${action}
      </footer>
    `
  }

  _renderObject(object) {
    return html`
      <div class="year">
        <label for="year">${this._('Year')}</label>
        <input
          id="year"
          type="number"
          min="1"
          max="9999"
          .value=${`${this._year}`}
          @change=${this._handleYear}
        />
      </div>
      <h4>${this._('Belongs to')}</h4>
      ${this._renderParents()}
      <h4>${this._('Names')}</h4>
      ${this._renderNames(object)}
      <h4>${this._('Type')}</h4>
      ${this._renderTypes(object)}
      ${object.position
        ? html`<h4>${this._('Coordinates')}</h4>
            ${this._renderPosition(object.position)}`
        : ''}
      ${object.population?.length > 0
        ? html`<h4>${this._('Population')}</h4>
            ${this._renderPopulation(object.population)}`
        : ''}
    `
  }

  _handleYear(e) {
    const year = Number(e.target.value)
    if (Number.isInteger(year) && year >= 1 && year <= 9999) {
      this._setYear(year)
    } else {
      e.target.value = `${this._year}`
    }
  }

  _renderParents() {
    if (!this._parents) {
      return this._parentsFailed
        ? this._renderRetry(this._loadParents)
        : this._renderProgress()
    }
    const parents = this._branchParents
    const branches = this._branches
    const applying = appliesIn(parents, this._year)
    const rows = parents
      .map(parent => {
        const used = parent.relations.filter(r => applying.includes(r))
        // The relation closest to the year names the period to jump to
        const [relation] =
          used.length > 0
            ? used
            : [...parent.relations].sort(
                (a, b) =>
                  Math.abs(closestYear(a, this._year) - this._year) -
                  Math.abs(closestYear(b, this._year) - this._year)
              )
        return {...parent, applies: used.length > 0, relation}
      })
      .sort(
        (a, b) =>
          Number(b.applies) - Number(a.applies) ||
          (getSpan(b.relation).end?.year ?? 0) -
            (getSpan(a.relation).end?.year ?? 0)
      )
    return html`
      ${branches.length > 1
        ? html`<div class="chips">
            ${branches.map(branch =>
              this._renderChip(
                this._(BRANCH_LABELS[branch]),
                branch === this._branch,
                () => this._setBranch(branch)
              )
            )}
          </div>`
        : ''}
      ${applying.length === 0
        ? html`<p class="secondary">
            ${this._('GOV has no information for the year %s.', this._year)}
          </p>`
        : ''}
      <ul>
        ${rows.map(row => html`<li>${this._renderParent(row)}</li>`)}
      </ul>
      ${this._parentsFailed ? this._renderRetry(this._loadLevels) : ''}
    `
  }

  _renderRetry(retry) {
    return html`
      <p class="error">${this._('Some data from GOV could not be loaded.')}</p>
      <md-outlined-button @click=${() => retry.call(this)}
        >${this._('Try again')}</md-outlined-button
      >
    `
  }

  _renderParent({object, relations, relation, applies}) {
    const year = closestYear(relation, this._year)
    const periods = relations
      .map(item => this._period(item) || this._('undated'))
      .join(', ')
    const canJump = !applies && isDated(relation)
    return html`
      <div class="row ${applies ? '' : 'muted'}">
        <div class="main">
          <div class="value">${this._name(object, year)}</div>
          <div class="secondary">
            ${[this._types(object, year), periods].filter(Boolean).join(' · ')}
          </div>
          ${applies ? this._renderLevels(this._levelsAbove(object.id)) : ''}
        </div>
        ${canJump
          ? html`<div class="end">
              <md-text-button @click=${() => this._setYear(year)}
                >${this._('Show %s', year)}</md-text-button
              >
            </div>`
          : ''}
      </div>
    `
  }

  // The levels above a direct parent, unless another direct parent already
  // leads to it, as a district does that contains the municipality
  _levelsAbove(id) {
    const isShown = [...(this._levels ?? [])].some(
      ([other, nodes]) => other !== id && includesObject(nodes, id)
    )
    return isShown ? [] : this._levels?.get(id)
  }

  _renderLevels(nodes) {
    if (!nodes?.length) return ''
    return html`
      <ul class="levels">
        ${nodes.map(
          ({object, relation, parents}) => html`
            <li>
              ${this._name(object, this._year)}
              <span class="secondary"
                >${[
                  this._types(object, this._year),
                  isDated(relation) ? '' : this._('undated'),
                ]
                  .filter(Boolean)
                  .join(' · ')}</span
              >
              ${this._renderLevels(parents)}
            </li>
          `
        )}
      </ul>
    `
  }

  // The end of a row for editors: a mark if Gramps has the value, or a button
  _renderTransfer(isPresent, label, onClick) {
    if (!this._canEdit) return ''
    return html`<div class="end">
      ${isPresent
        ? html`<span class="secondary present"
            ><grampsjs-icon
              path=${mdiCheck}
              color="currentColor"
              height="18"
              width="18"
            ></grampsjs-icon
            >${this._('In Gramps')}</span
          >`
        : html`<md-outlined-button ?disabled=${this._saving} @click=${onClick}
            >${label}</md-outlined-button
          >`}
    </div>`
  }

  _renderNames(object) {
    const names = (object.name ?? []).filter(({value}) => value?.trim())
    const sorted = [...names].sort(
      (a, b) =>
        Number(holdsIn(b, this._year)) - Number(holdsIn(a, this._year))
    )
    return html`<ul>
      ${sorted.map(
        name => html`
          <li>
            <div class="row ${holdsIn(name, this._year) ? '' : 'muted'}">
              <div class="main">
                <div class="value">${name.value}</div>
                <div class="secondary">
                  ${[languageName(name.lang, this._lang), this._period(name)]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              </div>
              ${this._renderTransfer(
                hasName(this.data, name.value),
                this._('Add'),
                () => this._save(place => addName(place, name))
              )}
            </div>
          </li>
        `
      )}
    </ul>`
  }

  _renderTypes(object) {
    // GOV sometimes lists a type twice, or once per period
    const byValue = new Map()
    ;(object.type ?? []).forEach(type => {
      byValue.set(type.value, [...(byValue.get(type.value) ?? []), type])
    })
    const current = getPlaceType(this.data)
    const rows = [...byValue].map(([value, items]) => ({
      value,
      holds: items.some(item => holdsIn(item, this._year)),
      periods: [...new Set(items.map(item => this._period(item)))]
        .filter(Boolean)
        .join(', '),
    }))
    rows.sort((a, b) => Number(b.holds) - Number(a.holds))
    return html`<ul>
      ${rows.map(({value, holds, periods}) => {
        const label = typeLabel(value, this._lang)
        const type = toGrampsType(value, this._lang)
        const isPresent = type === current || isGrampsType(value, current)
        const details = [periods]
        if (this._canEdit) {
          if (this._(type).toLowerCase() !== label.toLowerCase()) {
            details.push(this._('“%s” in Gramps', this._(type)))
          }
          if (!isPresent && current) {
            details.push(this._('Currently “%s”', this._(current)))
          }
        }
        return html`
          <li>
            <div class="row ${holds ? '' : 'muted'}">
              <div class="main">
                <div class="value">${label}</div>
                <div class="secondary">
                  ${details.filter(Boolean).join(' · ')}
                </div>
              </div>
              ${this._renderTransfer(
                isPresent,
                current ? this._('Replace') : this._('Add'),
                () => this._handleType(value)
              )}
            </div>
          </li>
        `
      })}
    </ul>`
  }

  _renderPosition(position) {
    const hasPosition = Boolean(this.data?.lat || this.data?.long)
    const km = distance(getCoordinates(this.data), position)
    const isPresent = km !== null && km < SAME_POSITION_KM
    let detail = ''
    if (!hasPosition) {
      detail = this._('No coordinates in Gramps yet')
    } else if (km !== null && !isPresent) {
      detail =
        km < 1
          ? this._(
              '%s m from the coordinates in Gramps',
              this._number(km * 1000)
            )
          : this._(
              '%s km from the coordinates in Gramps',
              this._number(km, km < 10 ? 1 : 0)
            )
    }
    return html`
      <div class="row">
        <div class="main">
          <div class="value">${position.lat}, ${position.lon}</div>
          ${this._canEdit ? html`<div class="secondary">${detail}</div>` : ''}
        </div>
        ${this._renderTransfer(
          isPresent,
          hasPosition ? this._('Replace') : this._('Add'),
          () => this._handlePosition(position)
        )}
      </div>
    `
  }

  // The figure closest to the year, or all of them in order
  _renderPopulation(population) {
    const figures = new Map()
    population.forEach(item => {
      const period = this._period(item)
      figures.set(`${period}|${item.value}`, {item, period})
    })
    const all = [...figures.values()]
    const gap = ({item}) =>
      isDated(item)
        ? Math.abs(closestYear(item, this._year) - this._year)
        : Infinity
    const start = ({item}) => {
      const {begin, end} = getSpan(item)
      return (begin ?? end)?.year ?? Infinity
    }
    const closest = all.reduce((a, b) => (gap(b) < gap(a) ? b : a))
    const shown = this._showAllPopulation
      ? [...all].sort((a, b) => start(a) - start(b) || 0)
      : [closest]
    return html`
      <ul>
        ${shown.map(
          ({item, period}) => html`<li>
            ${Number.isFinite(Number(item.value))
              ? this._number(Number(item.value))
              : item.value}
            <span class="secondary">${period}</span>
          </li>`
        )}
      </ul>
      ${all.length > 1 && !this._showAllPopulation
        ? html`<md-text-button
            @click=${() => {
              this._showAllPopulation = true
            }}
            >${this._(
              'Show all %s figures',
              this._number(all.length)
            )}</md-text-button
          >`
        : ''}
    `
  }
}
