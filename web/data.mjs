import {contestMechanics} from './contest-mechanics.ts'
import { fixturePreview, openOnWeb } from './play-model.mjs'
import { matchweekSheet } from './sample-matchweek.mjs'
import { predictionItems } from './prediction.mjs'
import { webEntryType } from './contest-availability.mjs'
import {
  directoryOptions,
  matchingSpace,
  sampleDirectory,
} from './spaces-directory.mjs'
import { buddyPage } from './buddy-routes.mjs'
import { hostPage } from './host-routes.mjs'
import { settingsRoutes, messageId } from './settings-routes.mjs'
import { settingsCopy, localeFor } from './settings-copy.mjs'
import { directoryPath, exploreOptions, sampleResults } from './explore.mjs'
import { accountTitles, returnPath } from './account-routes.mjs'
import {
  contestSponsorName,
  contestRows,
  loadSpaceList,
} from './space-lists.mjs'
import {
  sampleContests,
  sampleSpaces,
  sampleFeed,
  sampleHome,
  sampleHomeResult,
} from './sample.mjs'

export class PageError extends Error {
  constructor(status) {
    super(String(status))
    this.status = status
  }
}

function imageUrl(raw) {
  if (
    [
      '/assets/afrobeats.jpg',
      '/assets/football.jpg',
      '/assets/matchday.jpg',
      '/assets/terrace.jpg',
      '/assets/shortlist.jpg',
      '/assets/listening-club.jpg',
      '/assets/nollywood.jpg',
    ].includes(raw)
  )
    return raw
  try {
    const url = new URL(raw)
    return url.protocol === 'https:' ? url.href : undefined
  } catch {
    return undefined
  }
}

async function fetchEnvelope(apiBase, path) {
  const url = new URL('public/' + path, apiBase.replace(/\/?$/, '/'))
  const response = await fetch(url, {
    headers: { accept: 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  })
  if (response.status === 403 || response.status === 404)
    throw new PageError(404)
  if (!response.ok) throw new PageError(502)
  return response.json()
}

async function fetchPublicData(apiBase, path) {
  return (await fetchEnvelope(apiBase, path)).data
}

async function publicRead(resource, id, apiBase) {
  if (!apiBase) {
    const records = resource === 'contests' ? sampleContests : sampleSpaces
    const item = records.find((record) => record.id === id)
    if (!item) throw new PageError(404)
    return item
  }
  const data = await fetchPublicData(
    apiBase,
    resource + '/' + encodeURIComponent(id)
  )
  if (!data || data.id !== id) throw new PageError(502)
  return data
}

function publicSpace(space) {
  if (space?.access_type !== 'public') throw new PageError(404)
  if (
    !validId(space.id) ||
    typeof space.name !== 'string' ||
    !space.name.trim()
  )
    throw new PageError(502)
  return {
    id: space.id,
    name: space.name,
    owner: space.owner?.display_name,
    ownerId: validId(space.owner?.id) ? space.owner.id : undefined,
    ownerCompany: space.owner?.company,
    ownerOfficial: space.owner?.is_official === true,
    ownerPhoto: imageUrl(space.owner?.profile_pic),
    code: typeof space.code === 'string' ? space.code : undefined,
    regionCodes: Array.isArray(space.regions)
      ? space.regions
          .map((r) => r?.code)
          .filter((code) => typeof code === 'string')
      : [],
    regions: Array.isArray(space.regions)
      ? space.regions
          .map((region) => region?.name || region?.code)
          .filter((name) => typeof name === 'string' && name)
      : undefined,
    fanSpace: space.is_fan_space === true,
    hiddenBoard: space.leaderboard_visibility === 'hidden',
    members: space.stats?.members_count,
    contests: space.stats?.contests_count,
    image: imageUrl(space.header_image_url),
  }
}

function validId(value) {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{1,150}$/.test(value)
}

async function readHomeList(apiBase, path, samples) {
  if (!apiBase) return samples
  try {
    const entries = await fetchPublicData(apiBase, path)
    return Array.isArray(entries) ? entries : null
  } catch {
    return null
  }
}

function discoverySpace(item) {
  if (
    item?.access_type !== 'public' ||
    !validId(item.id) ||
    typeof item.name !== 'string' ||
    !item.name.trim()
  )
    return null
  return publicSpace(item)
}

function discoveryContest(item) {
  if (
    !validId(item?.id) ||
    typeof item.title !== 'string' ||
    !item.title.trim()
  )
    return null
  const space = discoverySpace(item.space)
  if (!space) return null
  return {
    id: item.id,
    title: item.title,
    description:
      typeof item.description === 'string' ? item.description : undefined,
    publicShowcase:
      item.source_type === 'creative' &&
      ['judging', 'closed', 'completed'].includes(item.state)
        ? 'gallery'
        : item.source_variant === 'moment' && item.state === 'completed'
          ? 'moment'
          : undefined,
    sponsorName: contestSponsorName(item),
    state: item.state,
    space,
    image: imageUrl(item.header_image_url) ?? space.image,
    webEntry: item.web_entry === true,
    sourceType: item.source_type,
    sourceVariant: item.source_variant,
    jurorSelectionMode: item.juror_selection_mode,
    starts: item.timing?.start_at,
    ends: item.timing?.end_at,
  }
}

export function activityRows(entries, member = false) {
  return entries
    .filter((item) => {
      if (
        !validId(item?.id) ||
        typeof item.title !== 'string' ||
        !item.title.trim()
      )
        return false
      const meta = item.meta ?? {}
      return (
        member ||
        [meta.space, meta.channel, meta.contest?.space].every(
          (space) => !space?.access_type || space.access_type === 'public'
        )
      )
    })
    .map(({ id, title, description, created_at, meta = {} }) => {
      const contestId = [
        meta?.contest,
        meta?.achievement,
        meta?.streak,
        meta?.reward,
        meta?.leaderboard,
      ]
        .map((record) => record?.contest_id)
        .find(validId)
      const spaceId =
        meta?.space?.space_id ?? meta?.channel?.channel_id ?? meta?.space?.id
      return {
        id,
        title,
        date: created_at,
        description: typeof description === 'string' ? description : undefined,
        image: imageUrl(meta?.media?.thumbnail_url || meta?.image_url),
        path: contestId
          ? '/contest/' + contestId
          : validId(spaceId)
            ? '/channel/' + spaceId
            : undefined,
      }
    })
}

async function loadCountries(apiBase) {
  return ((await readHomeList(apiBase, 'countries', [])) || [])
    .filter((x) => typeof x?.name === 'string' && /^[A-Z]{2}$/.test(x.code))
    .map(({ code, name }) => ({ code, name }))
}

// Browse by region for both search and interests. The upstream keyword route
// can substitute the public viewer's country for the visitor's selected one.
async function loadSpaces(params, apiBase, offline, memberPreview) {
  const options = directoryOptions(params)
  const page = {
    kind: 'explore',
    path: '/spaces',
    title: 'Spaces',
    description: 'Find public Spaces, contests and community activity.',
    options,
  }
  const project = (row) => {
    const space = discoverySpace(row)
    if (!space) return null
    return {
      ...space,
      topics: Array.isArray(row.topics)
        ? row.topics.filter((t) => typeof t === 'string')
        : [],
      invitation:
        typeof row.description === 'string' ? row.description : undefined,
    }
  }
  if (!apiBase) {
    const spaces = sampleSpaces.map(project)
    return {
      ...page,
      countries: [
        { code: 'NG', name: 'Nigeria' },
        { code: 'GH', name: 'Ghana' },
        { code: 'US', name: 'United States' },
      ],
      rows: options.problem ? [] : sampleDirectory(spaces, options),
      sampleDirectory: offline ? spaces : undefined,
      demo:
        memberPreview || params.get('preview') === 'member'
          ? {
              joined: spaces.slice(0, 3),
              hosted: spaces.slice(0, 1),
              boards: Object.fromEntries(
                spaces.map((s) => [
                  s.id,
                  sampleContests
                    .filter((c) => c.space.id === s.id)
                    .map((c) => ({
                      id: c.id,
                      name: c.title,
                      sourceType: c.source_type,
                      sourceVariant: c.source_variant,
                      state: c.state,
                      start: c.timing?.start_at,
                    })),
                ])
              ),
            }
          : undefined,
    }
  }
  async function browse() {
    if (options.problem) return { rows: [] }
    let cursor = options.cursor
    for (let count = 0; count < 4; count++) {
      const query = new URLSearchParams({ limit: '24' })
      if (options.region !== 'WORLD') query.set('region', options.region)
      if (cursor) query.set('cursor', cursor)
      const { data, pagination } = await fetchEnvelope(
        apiBase,
        'spaces/by-region?' + query
      )
      if (!Array.isArray(data)) throw new Error('Invalid directory')
      const rows = data
        .map(project)
        .filter((s) => s && matchingSpace(s, options))
      const next =
        pagination?.has_next &&
        typeof pagination.next_cursor === 'string' &&
        pagination.next_cursor !== cursor
          ? pagination.next_cursor
          : undefined
      if (rows.length || !next || count === 3) return { rows, next }
      cursor = next
    }
  }
  const [countries, result] = await Promise.all([
    loadCountries(apiBase),
    browse().catch(() => ({ rows: [], unavailable: true })),
  ])
  return { ...page, ...result, countries }
}

async function loadExplore(params, apiBase, offline, path) {
  const options = exploreOptions(params, path)
  const page = {
    kind: 'explore',
    path,
    title: path === '/play' ? 'Play' : 'Explore',
    description: 'Find public Spaces, contests and community activity.',
    options,
  }
  if (!apiBase) {
    const catalog = {
      spaces: sampleSpaces.map(discoverySpace),
      contests: sampleContests.map(discoveryContest),
      daily: [],
      activity: activityRows(sampleFeed),
    }
    const countries = [
      { code: 'NG', name: 'Nigeria' },
      { code: 'US', name: 'United States' },
    ]
    return {
      ...page,
      countries,
      ...sampleResults(catalog, options),
      catalog: offline ? catalog : undefined,
    }
  }
  const { view, q } = options
  const [countries, envelope] = await Promise.all([
    view === 'activity' || q ? [] : loadCountries(apiBase),
    options.problem
      ? null
      : fetchEnvelope(apiBase, directoryPath(options)).catch(() => null),
  ])
  if (!Array.isArray(envelope?.data))
    return { ...page, countries, rows: [], unavailable: !options.problem }
  const rows =
    view === 'activity'
      ? activityRows(envelope.data)
      : envelope.data
          .map(view === 'spaces' ? discoverySpace : discoveryContest)
          .filter(Boolean)
  const next = envelope.pagination?.next_cursor
  return {
    ...page,
    countries,
    rows,
    next:
      view !== 'daily' &&
      envelope.pagination?.has_next &&
      typeof next === 'string' &&
      next !== options.cursor
        ? next
        : undefined,
  }
}

function homeItem(type, item) {
  if (!item) return null
  switch (type) {
    case 'spotlight_contest':
    case 'programme':
    case 'creative':
    case 'agenda':
      return discoveryContest(item)
    case 'spaces':
    case 'spotlight_space':
      return discoverySpace(item)
    case 'fixtures': {
      if (!validId(item.id) || (!item.name && !item.metadata?.home_team?.name))
        return null
      const team = (t) =>
        typeof t?.name === 'string'
          ? { name: t.name, logo: imageUrl(t.logo_url) }
          : null
      return {
        id: item.id,
        name: item.name,
        start: item.start_time,
        home: team(item.metadata?.home_team),
        away: team(item.metadata?.away_team),
        league: team(item.metadata?.competition)?.name,
      }
    }
    case 'results': {
      const contest = discoveryContest(item.contest)
      return contest?.state === 'completed' &&
        validId(item.member_id) &&
        typeof item.name === 'string' &&
        Number.isFinite(item.score)
        ? {
            id: contest.id,
            contest,
            name: item.name,
            score: item.score,
            memberId: item.member_id,
          }
        : null
    }
    case 'activity':
    case 'reward':
      return validId(item.id) && typeof item.title === 'string'
        ? {
            id: item.id,
            title: item.title,
            date: item.date,
            path: /^\/(channel|contest)\/[\w-]{1,150}$/.test(item.path)
              ? item.path
              : undefined,
          }
        : null
    default:
      return null
  }
}

async function loadHome(apiBase, region) {
  const page = {
    kind: 'home',
    title: 'Fans Contest',
    description:
      'Explore fan Spaces, upcoming contests and community activity.',
  }
  try {
    const data = apiBase ? await fetchPublicData(apiBase, 'home' + (/^[A-Z]{2}$/.test(region) ? '?region=' + region : '')) : sampleHome
    if (!Array.isArray(data?.sections) || !data.sections.length)
      throw new Error('Missing Home sections')
    const sections = data.sections.flatMap(({ type, items }) => {
      if (type === 'welcome' || type === 'inside') return [{ type }]
      const rows = Array.isArray(items)
        ? items.map((item) => homeItem(type, item)).filter(Boolean)
        : []
      return rows.length ? [{ type, items: rows }] : []
    })
    if (!sections.length) throw new Error('No supported Home sections')
    return { ...page, sections, unavailable: !!data.unavailable?.length }
  } catch {
    return { ...page, sections: [{ type: 'welcome' }], unavailable: true }
  }
}

function formattedTime(raw, locale = 'en') {
  const time = Date.parse(raw)
  if (!Number.isFinite(time)) return ''
  return (
    new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'UTC',
    }).format(time) + ' UTC'
  )
}

function entryDetails(data, locale) {
  const regions = data.participation_rules?.allowed_regions
  const info = data.additional_info
  return {
    ...contestMechanics(data),
    ends: formattedTime(data.timing?.end_at, locale),
    regions: Array.isArray(regions)
      ? regions
          .map((region) => region?.name || region?.code)
          .filter((name) => typeof name === 'string' && name.trim())
      : [],
    info: Array.isArray(info)
      ? info
          .filter(
            (item) =>
              typeof item?.title === 'string' &&
              typeof item.description === 'string'
          )
          .map(({ title, description }) => ({ title, description }))
      : [],
  }
}

export async function loadPage(
  location,
  apiBase,
  offline = false,
  locale = 'en',
  memberPreview = false,
  region
) {
  const { pathname, searchParams } = new URL(location, 'https://web.invalid')
  const explicitRegion = searchParams.has('region')
  if (/^[A-Z]{2}$/.test(region) && !explicitRegion && ['/explore','/spaces','/play'].includes(pathname))
    searchParams.set('region', region)
  const share = /^\/(submission|participation)\/([\w-]{1,150})$/.exec(pathname)
  if (share) return {kind:'sharedEntry', shareKind:share[1],id:share[2],title:share[1] === 'submission' ? 'Shared submission' : 'Your participation',description:'Contest entry'}
  if (pathname === '/spaces')
    return loadSpaces(searchParams, apiBase, offline, memberPreview)
  const buddy = buddyPage(pathname)
  if (buddy) return buddy
  const hosting = hostPage(pathname)
  if (hosting) {
    if (pathname.startsWith('/host/new/')) {
      const countries = await readHomeList(apiBase, 'countries', [])
      hosting.regions = (countries || [])
        .filter((c) => c?.code && c?.name)
        .map((c) => ({
          code: c.code,
          name: c.name,
          continent: c.continent_code,
          continentName: c.continent_name,
        }))
    }
    return hosting
  }
  const workspace = /^\/spaces\/([\w-]{1,150})$/.exec(pathname)?.[1]
  if (workspace || pathname === '/settings/blocked')
    return {
      kind: 'community',
      section:
        workspace === 'new'
          ? 'create'
          : workspace === 'owned'
            ? 'owned'
            : workspace
              ? 'space'
              : 'blocks',
      id: workspace,
      title:
        workspace === 'new'
          ? 'Create a Space'
          : workspace === 'owned'
            ? 'Spaces you host'
            : workspace
              ? 'Space'
              : 'Blocked accounts',
      description: 'FansContest Spaces',
    }
  const inboxId = messageId(pathname)
  const section = settingsRoutes.get(pathname) || (inboxId && 'message')
  if (section) {
    const copy = settingsCopy(
      section,
      localeFor(searchParams.get('lang') || locale)
    )
    const countries = ['region', 'rewards'].includes(section)
      ? ((await readHomeList(apiBase, 'countries', [])) ?? [])
      : []
    return {
      kind: 'settings',
      path: pathname,
      section,
      id: inboxId,
      ...copy,
      ...(section === 'guide' && {guide:copy.article.find(entry=>entry.slug === searchParams.get('game'))?.slug}),
      description: copy.title,
      countries: countries
        .filter(
          (c) => c && /^[A-Z]{2}$/.test(c.code) && typeof c.name === 'string'
        )
        .map((c) => ({
          code: c.code,
          name: c.name,
          continent: c.continent_code,
        })),
    }
  }
  if (pathname === '/activity') {
    const view = searchParams.get('view') || 'schedule'
    const contestId = searchParams.get('contest')
    if (
      !['schedule', 'history', 'results', 'submissions'].includes(view) ||
      (['results', 'submissions'].includes(view) && !validId(contestId))
    )
      throw new PageError(404)
    return {
      kind: 'activity',
      title: 'Your Activity',
      description: 'Your schedule, contest entries and rewards.',
      view,
      contestId: ['results', 'submissions'].includes(view)
        ? contestId
        : undefined,
      cursor: searchParams.get('cursor') || '',
    }
  }
  const shared = /^\/result\/([\w-]{1,150})\/([\w-]{1,150})$/.exec(pathname)
  if (shared) {
    const [, id, memberId] = shared
    if (!apiBase) {
      const r = sampleHomeResult
      if (id !== r.contest.id || memberId !== r.member_id)
        throw new PageError(404)
      return {
        kind: 'sharedResult',
        title: r.contest.title,
        description: r.name,
        contestId: id,
        shared: { name: r.name, score: r.score, rank: 1, winner: true },
      }
    }
    const contest = await publicRead('contests', id, apiBase)
    publicSpace(contest.space)
    if (contest.state !== 'completed') throw new PageError(404)
    const board = await fetchPublicData(
      apiBase,
      'contests/' + id + '/grouped-scoreboard'
    )
    if (
      board?.contest?.id !== id ||
      board.contest.state !== 'completed' ||
      board.contest.space?.access_type !== 'public'
    )
      throw new PageError(404)
    const row = Object.values(board.scores_by_group ?? {})
      .flat()
      .find((r) => r?.member?.id === memberId)
    if (
      !row?.member?.display_name ||
      row.result?.score_pct == null ||
      row.result.score_pct === '' ||
      !Number.isFinite(row.result.score)
    )
      throw new PageError(404)
    return {
      kind: 'sharedResult',
      title: contest.title,
      description: 'Contest result for ' + row.member.display_name,
      contestId: id,
      shared: {
        name: row.member.display_name,
        score: row.result.score,
        rank: row.result.global_rank,
        group: row.group,
        winner: row.result.is_contest_winner === true,
        team: row.team?.name,
      },
    }
  }
  if (['/explore', '/play'].includes(pathname)) {
    const page = await loadExplore(searchParams, apiBase, offline, pathname)
    if (pathname !== '/play') return page
    page.sampleMode = !apiBase
    page.asOf = Date.now()
    if (
      page.options.view !== 'contests' ||
      page.options.q ||
      page.options.cursor
    )
      return page
    // The default regional directory can be empty even when Spaces have public highlights.
    // Use those for the feature shelf and keep the country directory and paging independent.
    if (
      apiBase &&
      !page.rows.length &&
      !explicitRegion &&
      !page.options.problem
    ) {
      const records = await readHomeList(apiBase, 'contests/highlights', [])
      page.highlights = (records || [])
        .map((row) => discoveryContest(row?.contest))
        .filter(Boolean)
    }
    const candidates = page.rows.length ? page.rows : page.highlights || []
    const eligible = candidates.filter(
      (c) => c.sourceType === 'prediction' && openOnWeb(c, page.asOf)
    )
    const feature =
      (!apiBase && eligible.find((c) => c.id === 'weekend-forecast')) ||
      eligible[0] ||
      candidates.find((c) => openOnWeb(c, page.asOf)) ||
      candidates.find((c) => c.state === 'started' || c.state === 'created') ||
      candidates[0]
    if (feature) page.featureId = feature.id
    if (feature?.sourceType === 'prediction' && openOnWeb(feature, page.asOf)) {
      const sheet = apiBase
        ? await fetchPublicData(
            apiBase,
            'contest-puzzles/' + encodeURIComponent(feature.id)
          ).catch(() => null)
        : feature.id === 'weekend-forecast'
          ? matchweekSheet
          : null
      page.fixtures = fixturePreview(sheet?.events ? sheet : sheet?.data)
    }
    return page
  }
  if (accountTitles.has(pathname))
    return {
      kind: 'account',
      region: /^[A-Z]{2}$/.test(region) ? region : undefined,
      path: pathname,
      next: returnPath(searchParams.get('next')),
      title: accountTitles.get(pathname),
      description: 'Your FansContest account',
      countries:
        pathname === '/reset-password' ? [] : await loadCountries(apiBase),
    }
  if (pathname === '/' || pathname === '/home') return loadHome(apiBase, region)
  const match =
    /^\/(contest|channel)\/([a-zA-Z0-9_-]{1,150})(?:\/(members|contests|leaderboard|hosts)(?:\/(week|month))?)?\/?$/.exec(
      pathname
    )
  if (!match) throw new PageError(404)
  const [, kind, id, view, window] = match
  if ((view && kind !== 'channel') || (window && view !== 'leaderboard'))
    throw new PageError(404)
  if (kind === 'channel') {
    const space = publicSpace(await publicRead('spaces', id, apiBase))
    if (view) {
      if (view === 'hosts' && !space.ownerId) throw new PageError(404)
      const list = await loadSpaceList({
        view,
        period: window || 'lifetime',
        cursor: searchParams.get('cursor'),
        space,
        read: (path) => fetchEnvelope(apiBase, path),
        samples: apiBase ? undefined : sampleContests,
      })
      return {
        kind: 'spaceList',
        space,
        list,
        title: list.title,
        description: list.title + ' · ' + space.name,
      }
    }
    const entries = await readHomeList(
      apiBase,
      'spaces/' + id + '/contests?limit=6',
      sampleContests.filter((item) => item.space.id === id)
    )
    return {
      kind,
      space,
      title: space.name,
      description: 'Explore ' + space.name + ' on Fans Contest.',
      image: space.image,
      contestsUnavailable: entries === null,
      spaceContests: contestRows(entries ?? [], id),
    }
  }
  const data = await publicRead('contests', id, apiBase)
  const space = publicSpace(data.space)
  const page = contestPageData(data, space, !apiBase, locale)
  page.focusedEntry =
    searchParams.get('view') === 'entry' &&
    Boolean(webEntryType(data.source_type))
  if (!apiBase && id === 'weekend-forecast')
    page.practiceSlip = { groups: [], items: predictionItems(matchweekSheet) }
  if (
    apiBase &&
    data.source_type === 'creative' &&
    ['judging', 'closed', 'completed'].includes(data.state)
  ) {
    const cursor = searchParams.get('galleryCursor') || ''
    if (cursor.length > 2048) throw new PageError(400)
    const response = await fetchEnvelope(
      apiBase,
      'contests/' +
        id +
        '/gallery' +
        (cursor ? '?cursor=' + encodeURIComponent(cursor) : '')
    ).catch(() => null)
    page.galleryUnavailable = !Array.isArray(response?.data)
    page.gallery = (Array.isArray(response?.data) ? response.data : []).flatMap(
      (item) => {
        const url = imageUrl(item?.url)
        return validId(item?.id) &&
          url &&
          ['image', 'video'].includes(item.type)
          ? [{ id: item.id, url, type: item.type }]
          : []
      }
    )
    const next = response?.pagination?.next_cursor
    if (
      response?.pagination?.has_next &&
      typeof next === 'string' &&
      next !== cursor &&
      next.length <= 2048
    )
      page.galleryNext = next
  }
  if (!apiBase && id === 'one-frame')
    page.gallery = [
      { title: 'At the bus stop', position: 0 },
      { title: 'The bandstand', position: 50 },
      { title: 'On the shore', position: 100 },
    ]
  if (
    data.source_type === 'mc' &&
    data.source_variant === 'moment' &&
    data.state === 'completed'
  ) {
    const sheet = apiBase
      ? await fetchPublicData(apiBase, 'contest-puzzles/' + id).catch(
          () => null
        )
      : null
    const puzzles = apiBase
      ? sheet?.puzzles
      : id === 'frame-reveal'
        ? [
            {
              media: { type: 'image', url: '/assets/nollywood.jpg' },
              options: { a: 'Last Night in Lagos' },
              solution: 'a',
            },
          ]
        : []
    page.reveals = (Array.isArray(puzzles) ? puzzles : []).flatMap((p) => {
      const image = p?.media?.type === 'image' && imageUrl(p.media.url)
      const answer =
        typeof p?.solution === 'string' &&
        Object.hasOwn(p.options || {}, p.solution) &&
        p.options[p.solution]
      return image && typeof answer === 'string' ? [{ image, answer }] : []
    })
  }
  return page
}

export function contestPageData(data, space, sample, locale) {
  if (!data.title || !data.sender?.display_name) throw new PageError(502)
  const reward = data.rewards?.find(
    (item) => item.awarded_to === 'contest_winners'
  )
  const contest = {
    id: data.id,
    title: data.title,
    sponsorName: contestSponsorName(data),
    description: data.description,
    state: data.state,
    sourceType: data.source_type,
    sourceVariant: data.source_variant,
    jurorSelectionMode: data.juror_selection_mode,
    sender: {
      displayName: data.sender.display_name,
      profilePic: imageUrl(data.sender.profile_pic),
      company: data.sender.company,
      isOfficial: data.sender.is_official === true,
    },
    reward: reward && {
      type: reward.reward_type,
      value: reward.value,
      currency: reward.currency,
    },
  }
  return {
    kind: 'contest',
    title: data.title,
    description: data.description || space.name,
    image: imageUrl(data.header_image_url) || space.image,
    space,
    contest,
    startTime: formattedTime(data.timing?.start_at, locale),
    entryDetails: entryDetails(data, locale),
    contestId: data.id,
    sample,
  }
}
