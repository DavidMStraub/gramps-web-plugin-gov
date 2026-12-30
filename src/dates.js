/*
Dates of GOV properties and relations. They come as a `timespan` of Julian
days with a precision, or as `year`, `beginYear` and `endYear`; many have none.
*/

const UNIX_EPOCH_JD = 2440588
const MS_PER_DAY = 86400000

// GOV's precisions; days are 2
const PRECISION_YEAR = 0
const PRECISION_MONTH = 1

// Gramps' date modifiers
const MOD_NONE = 0
const MOD_SPAN = 5
const MOD_FROM = 7
const MOD_TO = 8

// {year, month, day}, where unknown months and days are 0 as in Gramps
function fromJulianDay({jd, precision}) {
  const date = new Date((jd - UNIX_EPOCH_JD) * MS_PER_DAY)
  return {
    year: date.getUTCFullYear(),
    month: precision === PRECISION_YEAR ? 0 : date.getUTCMonth() + 1,
    day:
      precision === PRECISION_YEAR || precision === PRECISION_MONTH
        ? 0
        : date.getUTCDate(),
  }
}

const fromYear = year => ({year, month: 0, day: 0})

// {begin, end}, each null if unknown
export function getSpan(item) {
  const {timespan, year, beginYear, endYear} = item
  if (timespan?.begin || timespan?.end) {
    return {
      begin: timespan.begin ? fromJulianDay(timespan.begin) : null,
      end: timespan.end ? fromJulianDay(timespan.end) : null,
    }
  }
  if (year != null) {
    return {begin: fromYear(year), end: fromYear(year)}
  }
  return {
    begin: beginYear != null ? fromYear(beginYear) : null,
    end: endYear != null ? fromYear(endYear) : null,
  }
}

export function isDated(item) {
  const {begin, end} = getSpan(item)
  return begin !== null || end !== null
}

// Whether something held at some point in the year. Undated things do.
export function holdsIn(item, year) {
  const {begin, end} = getSpan(item)
  return (!begin || begin.year <= year) && (!end || year <= end.year)
}

// The year closest to `year` in which a dated item held
export function closestYear(item, year) {
  const {begin, end} = getSpan(item)
  if (begin && year < begin.year) return begin.year
  if (end && year > end.year) return end.year
  return year
}

// The period in years, translated with `_`; '' if undated
export function formatPeriod(item, _) {
  const {begin, end} = getSpan(item)
  if (!begin && !end) return ''
  if (!end) return _('since %s', begin.year)
  if (!begin) return _('until %s', end.year)
  return begin.year === end.year
    ? `${begin.year}`
    : `${begin.year}–${end.year}`
}

const dateval = ({day, month, year}) => [day, month, year, false]

// The date as Gramps stores it, or null if undated
export function toGrampsDate(item) {
  const {begin, end} = getSpan(item)
  if (!begin && !end) return null
  const date = {
    _class: 'Date',
    calendar: 0,
    modifier: MOD_NONE,
    quality: 0,
    dateval: dateval(begin ?? end),
    sortval: 0,
  }
  if (!end) return {...date, modifier: MOD_FROM}
  if (!begin) return {...date, modifier: MOD_TO}
  const isSame = `${dateval(begin)}` === `${dateval(end)}`
  return isSame
    ? date
    : {
        ...date,
        modifier: MOD_SPAN,
        dateval: [...dateval(begin), ...dateval(end)],
      }
}
