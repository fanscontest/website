import { pageHref } from './links.mjs'

export const views = new Map([
  ['spaces', 'Spaces'],
  ['contests', 'Contests'],
  ['daily', 'Daily contests'],
  ['activity', 'Community activity'],
])

export function exploreOptions(params, path = '/explore') {
  const requested = params.get('view')
  let view = views.has(requested) ? requested : 'spaces'
  if (path === '/spaces') view = 'spaces'
  if (path === '/play') view = requested === 'daily' ? 'daily' : 'contests'
  const searchable = view === 'spaces' || view === 'contests'
  const q = searchable ? (params.get('q') || '').trim() : ''
  const region = (params.get('region') || 'NG').toUpperCase()
  const cursor = view === 'daily' ? '' : params.get('cursor') || ''
  let problem
  // The tenant keyword API takes one URL path segment.
  if (q.length > 120 || /[/\\?#%\u0000-\u001f]/.test(q) || /^\.{1,2}$/.test(q))
    problem = 'Try a shorter name or a few words from the title.'
  else if (!/^[A-Z]{2}$/.test(region) || cursor.length > 2048)
    problem = 'Choose a country and start a new search.'
  return { view, q, region, cursor, problem }
}

export function exploreHref(
  { view, region, q, cursor },
  offline,
  path = '/explore'
) {
  const params = new URLSearchParams({ view })
  if (region) params.set('region', region)
  if (q) params.set('q', q)
  if (cursor) params.set('cursor', cursor)
  return pageHref(path, offline) + '?' + params
}

export function directoryPath({ view, region, q, cursor }) {
  if (view === 'daily') return 'contests/daily?region=' + region
  const params = new URLSearchParams({ limit: '20' })
  if (cursor) params.set('cursor', cursor)
  if (view === 'activity') return 'feed?' + params
  if (q) return view + '/searchKeyword/' + encodeURIComponent(q) + '?' + params
  params.set('region', region)
  return view + '/by-region?' + params
}

// The file preview runs the same navigation over its exported public records.
export function sampleResults(catalog, options) {
  if (options.problem) return { rows: [] }
  const { view, q, region, cursor } = options
  const rows = catalog[view].filter((item) => {
    if (view === 'activity') return true
    const space = item.space ?? item
    if (q)
      return [item.title, space.name, space.code].some((value) =>
        value?.toLocaleLowerCase().includes(q.toLocaleLowerCase())
      )
    return !space.regionCodes.length || space.regionCodes.includes(region)
  })
  const start = Number(cursor)
  const size = 20
  if (!Number.isSafeInteger(start) || start < 0)
    return { rows: [], unavailable: true }
  return {
    rows: rows.slice(start, start + size),
    next: start + size < rows.length ? String(start + size) : undefined,
  }
}
