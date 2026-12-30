/*
GOV has three-letter language codes, sometimes bibliographic ones such as
"dut" and "fre". Intl knows the two-letter codes of both kinds.
*/

export function toGrampsLanguage(code) {
  if (!code) return ''
  try {
    const [canonical] = Intl.getCanonicalLocales(code)
    return canonical.length === 2 ? canonical : ''
  } catch {
    return ''
  }
}

// The app's language as a language tag, e.g. pt-BR for pt_BR
export const toLocale = lang => (lang || 'en').replaceAll('_', '-')

export function languageName(code, lang) {
  if (!code) return ''
  try {
    return (
      new Intl.DisplayNames([toLocale(lang)], {type: 'language'}).of(code) ??
      code
    )
  } catch {
    return code
  }
}

// The best of several GOV names for a user: in their language, then in
// German, the main language of GOV, then the first one
export function pickName(names, lang) {
  const wanted = toLocale(lang).split('-')[0]
  return (
    names.find(name => toGrampsLanguage(name.lang) === wanted) ??
    names.find(name => toGrampsLanguage(name.lang) === 'de') ??
    names[0]
  )
}
