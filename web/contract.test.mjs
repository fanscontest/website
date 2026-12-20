import assert from 'node:assert/strict'
import test from 'node:test'
import server from './dist/server.cjs'
import { sampleContest, sampleSpace } from './sample.mjs'

const origin = 'https://fanscontest.example'

async function request(path, options = {}) {
  const response = {
    writeHead(status, headers) {
      this.status = status
      this.headers = headers
    },
    end(body) {
      this.body = body
    },
  }
  await server.handler({ origin, ...options })(
    { url: path, method: 'GET' },
    response
  )
  return response
}

test('a guest or crawler gets the host, reward, Space link and share metadata in the first HTML', async () => {
  const result = await request('/contest/afrobeats')
  assert.equal(result.status, 200)
  assert.match(result.body, /Amara Okafor/)
  assert.match(result.body, /Bragging rights/)
  assert.match(result.body, /href="\/channel\/lagos-listening-club"/)
  assert.match(
    result.body,
    /property="og:title" content="Afrobeats Chart Predictions"/
  )
  assert.match(
    result.body,
    /property="og:image" content="https:\/\/fanscontest.example\/assets\/afrobeats.jpg"/
  )
  assert.equal(
    (await request('/assets/afrobeats.jpg')).headers['Content-Type'],
    'image/jpeg'
  )
  assert.equal((await request('/channel/lagos-listening-club')).status, 200)
  assert.equal((await request('/contest/unknown')).status, 404)
})

test('new public records render on request and restricted Spaces stay private', async (t) => {
  const apiBase = 'https://example.test/api/'
  const reads = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    reads.push(url.href)
    assert.deepEqual(options.headers, { accept: 'application/json' })
    if (url.pathname.endsWith('/new'))
      return Response.json({
        data: {
          ...sampleContest,
          id: 'new',
          title: 'New <quiz>',
          state: 'completed',
        },
      })
    return Response.json({
      data: { ...sampleSpace, id: 'private-space', access_type: 'restricted' },
    })
  })
  const contest = await request('/contest/new', { apiBase })
  assert.equal(contest.status, 200)
  assert.match(contest.body, /property="og:title" content="New &lt;quiz&gt;"/)
  assert.match(contest.body, />Ended</)
  assert.equal(
    (await request('/channel/private-space', { apiBase })).status,
    404
  )
  assert.deepEqual(reads, [
    apiBase + 'public/contests/new',
    apiBase + 'public/spaces/private-space',
  ])
})

test('every online entry point advertises the same installable app and correctly sized icons', async () => {
  for (const path of [
    '/',
    '/contest/afrobeats',
    '/channel/lagos-listening-club',
  ]) {
    const page = await request(path)
    assert.equal(page.status, 200)
    assert.match(page.body, /rel="manifest" href="\/manifest.webmanifest"/)
    assert.match(
      page.body,
      /rel="apple-touch-icon" href="\/assets\/apple-touch-icon.png"/
    )
  }
  const response = await request('/manifest.webmanifest')
  assert.equal(response.headers['Content-Type'], 'application/manifest+json')
  const manifest = JSON.parse(response.body)
  assert.deepEqual(
    [
      manifest.name,
      manifest.id,
      manifest.scope,
      manifest.start_url,
      manifest.display,
    ],
    ['Fans Contest', '/', '/', '/home', 'standalone']
  )
  assert.deepEqual(
    manifest.icons.map((icon) => icon.sizes),
    ['192x192', '512x512']
  )
  for (const icon of [
    ...manifest.icons,
    { src: '/assets/apple-touch-icon.png', sizes: '180x180' },
  ]) {
    const result = await request(icon.src)
    assert.equal(result.status, 200)
    assert.equal(result.headers['Content-Type'], 'image/png')
    assert.equal(result.body.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
    assert.equal(
      [result.body.readUInt32BE(16), result.body.readUInt32BE(20)].join('x'),
      icon.sizes
    )
  }
  const file = await server.renderPage(
    '/contest/afrobeats',
    origin,
    undefined,
    { offline: true }
  )
  assert.doesNotMatch(file, /rel="manifest"/)
})

test('the installed launch URL shows only public highlights, including an empty list', async (t) => {
  let highlights = [
    { contest: { ...sampleContest, id: 'fresh', title: 'Fresh prediction' } },
    {
      contest: {
        ...sampleContest,
        space: { ...sampleSpace, access_type: 'private' },
        title: 'Private title',
      },
    },
  ]
  const apiBase = 'https://example.test/api/'
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url.href, apiBase + 'public/home')
    const sections = highlights.length
      ? [{ type: 'programme', items: highlights.map((h) => h.contest) }]
      : [{ type: 'welcome' }, { type: 'inside' }]
    return Response.json({ data: { sections } })
  })
  const home = await request('/', { apiBase })
  assert.equal(home.status, 200)
  assert.match(home.body, /href="\/contest\/fresh"/)
  assert.doesNotMatch(home.body, /Private title|Afrobeats Chart Predictions/i)
  highlights = []
  const empty = await request('/', { apiBase })
  assert.equal(empty.status, 200)
  assert.match(empty.body, /Inside Fans Contest/)
})

test('the sample home links to each contest and Space in the offline preview', async () => {
  const render = (route) =>
    server.renderPage(route, origin, undefined, { offline: true })
  const home = await render('/')
  for (const path of [
    'contest.html',
    'space.html',
    'contest-football.html',
    'channel-naija-sports-fans.html',
  ]) {
    assert.ok(home.includes('href="./' + path + '"'), path)
  }
  assert.match(home, /Community activity/)
  assert.match(home, /src=".\/assets\/football.jpg"/)
  const space = await render('/channel/naija-sports-fans')
  assert.match(space, /href=".\/contest-football.html"/)
  assert.match(space, /href=".\/index.html"/)
})

test('a partial Home response preserves its healthy sections and an outage offers a retry', async (t) => {
  let offline = false
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url.pathname, '/api/public/home')
    if (offline) return new Response(null, { status: 503 })
    return Response.json({
      data: {
        sections: [
          { type: 'welcome' },
          {
            type: 'activity',
            items: [{ id: 'new', title: 'New community update' }],
          },
        ],
        unavailable: ['fixtures'],
      },
    })
  })
  const options = { apiBase: 'https://example.test/api/' }
  const partial = await request('/', options)
  assert.match(partial.body, /New community update/)
  assert.match(partial.body, /Some Home updates are temporarily unavailable/)
  offline = true
  const down = await request('/', options)
  assert.match(down.body, /Try again/)
  assert.doesNotMatch(
    down.body,
    /New community update|Afrobeats Chart Predictions/
  )
})

test('Spaces remain discoverable without highlights and host pages list their contests', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => {
    const path = url.pathname
    if (path.endsWith('/home'))
      return Response.json({
        data: {
          sections: [
            { type: 'spotlight_space', items: [sampleSpace] },
            {
              type: 'spaces',
              items: [
                sampleSpace,
                {
                  ...sampleSpace,
                  access_type: 'private',
                  name: 'Hidden Space',
                },
              ],
            },
          ],
        },
      })
    const data = path.endsWith('/by-region')
      ? [
          sampleSpace,
          { ...sampleSpace, access_type: 'restricted', name: 'Hidden Space' },
        ]
      : path.endsWith('/contests')
        ? [sampleContest]
        : path.endsWith(sampleSpace.id)
          ? sampleSpace
          : []
    return Response.json({ data })
  })
  const apiBase = 'https://example.test/api/'
  const home = await request('/', { apiBase })
  assert.ok(
    home.body.includes('<h1>Lagos Listening Club</h1>'),
    'A public Space leads Home when there are no highlights'
  )
  assert.match(home.body, /href="\/channel\/lagos-listening-club"/)
  assert.doesNotMatch(home.body, /Hidden Space/)
  assert.match(
    (await request('/channel/' + sampleSpace.id, { apiBase })).body,
    /href="\/contest\/afrobeats"/
  )
})

test('current membership, explicit join and reopening use the verified account', async (t) => {
  let status = 'none',
    writes = 0
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.headers.authorization, 'Bearer test-token')
    if (url.pathname === '/members/memberships') {
      assert.equal(url.searchParams.get('cursor'), 'next+row')
      return Response.json({ data: [{ status, space: sampleSpace }] })
    }
    if (url.pathname.endsWith('/memberships')) {
      assert.equal(options.method, 'POST')
      assert.deepEqual(JSON.parse(options.body), {})
      writes++
      status = 'approved'
      return Response.json({ data: { status } })
    }
    assert.equal(url.pathname, '/spaces/' + sampleSpace.id)
    return Response.json({
      data: {
        ...sampleSpace,
        membership: { status },
        access_code: 'private-code',
      },
    })
  })
  const handle = server.handler({ origin, apiBase: 'https://example.test/' })
  const path = '/member/spaces/' + sampleSpace.id
  async function call(method, headers, url = path) {
    const res = {
      writeHead(status, headers) {
        this.status = status
        this.headers = headers
      },
      end(body) {
        this.data = JSON.parse(body)
      },
    }
    await handle({ method, url, headers }, res)
    return res
  }
  const auth = { authorization: 'Bearer test-token' }
  assert.equal((await call('POST', {})).status, 401)
  assert.deepEqual((await call('GET', auth)).data, { status: 'none' })
  assert.equal(writes, 0)
  assert.deepEqual((await call('POST', auth)).data, { status: 'approved' })
  assert.equal((await call('POST', auth)).headers['Cache-Control'], 'no-store')
  assert.equal(writes, 1)
  assert.deepEqual((await call('GET', auth)).data, { status: 'approved' })
  assert.deepEqual(
    (await call('GET', auth, '/member/spaces?cursor=next%2Brow')).data.spaces,
    [{ id: sampleSpace.id, name: sampleSpace.name }]
  )
})

test('a failed hero image leaves a long contest title, host and navigation usable with a quiet feed', async (t) => {
  const { JSDOM, VirtualConsole } = await import('jsdom')
  const { readFile } = await import('node:fs/promises')
  const { setTimeout: delay } = await import('node:timers/promises')
  const title = 'The ' + 'Afrobeats listening party '.repeat(8) + 'quiz'
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      data: {
        sections: [
          {
            type: 'spotlight_contest',
            items: [
              {
                ...sampleContest,
                title,
                header_image_url: 'https://example.test/missing.jpg',
              },
            ],
          },
        ],
      },
    })
  )
  const home = await request('/', { apiBase: 'https://example.test/api/' })
  const log = new VirtualConsole()
  const errors = []
  log.on('jsdomError', (error) => errors.push(error.message))
  const dom = new JSDOM(home.body, {
    url: origin,
    runScripts: 'outside-only',
    pretendToBeVisual: true,
    virtualConsole: log,
  })
  try {
    const doc = dom.window.document
    dom.window.eval(await readFile('../public/assets/client.js', 'utf8'))
    const photo = doc.querySelector('.spotlight-art')
    for (let i = 0; i < 50 && doc.querySelector('.spotlight.with-art'); i++) {
      await delay(10)
      photo.dispatchEvent(new dom.window.Event('error'))
    }
    assert.equal(doc.querySelector('.spotlight.with-art'), null)
    assert.equal(doc.querySelector('h1').textContent, title)
    assert.equal(
      doc.querySelector('.spotlight .button').getAttribute('href'),
      '/contest/afrobeats'
    )
    assert.equal(doc.querySelector('#activity'), null)
    assert.deepEqual(errors, [])
  } finally {
    dom.window.close()
  }
})

test('Space sections follow the mobile screen and honor public visibility across pages', async (t) => {
  const base = '/channel/' + sampleSpace.id
  const opts = { apiBase: 'https://example.test/' }
  let hide = false
  const reads = []
  t.mock.method(globalThis, 'fetch', async (url) => {
    reads.push(url)
    if (url.pathname.endsWith('/memberships'))
      return Response.json({
        data: [
          {
            status: 'approved',
            member: {
              display_name: 'Second fan',
              email: 'test-private@example.test',
            },
          },
          { status: 'pending', member: { display_name: 'Hidden fan' } },
        ],
        pagination: { has_next: true, next_cursor: 'next/row+' },
      })
    if (url.pathname.endsWith('/standings'))
      return Response.json({
        data: {
          leaderboard_visibility: hide ? 'hidden' : 'visible',
          rankings: [
            {
              current: 2,
              points: 12.6,
              member: { display_name: 'Scoring fan' },
            },
          ],
        },
      })
    if (url.pathname.endsWith('/contests'))
      return Response.json({ data: [sampleContest] })
    return Response.json({
      data: { ...sampleSpace, access_code: 'unpublished-secret' },
    })
  })
  const home = (await request(base, opts)).body
  const order = ['>Community<', '>Play<', '>Space information<'].map((label) =>
    home.indexOf(label, home.indexOf('<main'))
  )
  assert.ok(order.every((index) => index >= 0))
  assert.deepEqual(
    order,
    [...order].sort((a, b) => a - b)
  )
  assert.match(home, /LAGOSLISTENS/)
  assert.doesNotMatch(home, /unpublished-secret/)
  const directory = (
    await request(base + '/members?cursor=previous%2Bpage', opts)
  ).body
  assert.match(directory, /Second fan/)
  assert.match(directory, /cursor=next%2Frow%2B/)
  assert.equal(reads.at(-1).searchParams.get('cursor'), 'previous+page')
  assert.doesNotMatch(directory, /Hidden fan|test-private/)
  const board = (await request(base + '/leaderboard/month', opts)).body
  assert.equal(reads.at(-1).searchParams.get('window'), 'month')
  assert.match(board, /Scoring fan/)
  hide = true
  const hidden = (await request(base + '/leaderboard', opts)).body
  assert.doesNotMatch(hidden, /Scoring fan/)
  assert.match(hidden, /hidden the leaderboard/)
  assert.equal((await request(base + '/members/week', opts)).status, 404)
})

test('member actions forward the caller and use their server-resolved membership ID', async (t) => {
  const { Readable } = await import('node:stream')
  const base = '/member/spaces/' + sampleSpace.id
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push([url.pathname, options.method ?? 'GET'])
    if (url.pathname.startsWith('/public/contests/')) {
      assert.equal(options.headers.authorization, undefined)
      const id = url.pathname.split('/').at(-1)
      return Response.json({
        data: {
          ...sampleContest,
          id,
          source_type: id === 'first' ? 'prediction' : 'mc',
        },
      })
    }
    assert.equal(options.headers.authorization, 'Bearer member-token')
    if (url.pathname.endsWith('/standings')) {
      assert.equal(url.searchParams.get('window'), 'week')
      return Response.json({
        data: {
          rankings: [],
          member_rank: {
            member: { id: 'a-viewer', display_name: 'My fan' },
            current: 41,
            points: 2,
            contests_played: 1,
          },
        },
      })
    }
    if (url.pathname.endsWith('/members/me'))
      return Response.json({
        data: {
          platform_identity_id: 'a-viewer',
          email: 'private@example.test',
        },
      })
    if (url.pathname.endsWith('/tournaments'))
      return Response.json({
        data: [
          {
            title: 'Cup',
            id: 'cup',
            rounds: [
              { round_number: 1, contest_id: 'first' },
              { round_number: 2, contest_id: 'quiz' },
            ],
          },
        ],
      })
    if (url.pathname.endsWith('/report')) {
      assert.deepEqual(JSON.parse(options.body), {
        reason: 'Abuse',
        comment: 'Details',
      })
      return new Response(null, { status: 204 })
    }
    if (options.method === 'DELETE') return new Response(null, { status: 204 })
    return Response.json({
      data: {
        ...sampleSpace,
        membership: { status: 'approved', membership_id: 'current-sub' },
      },
    })
  })
  async function call(
    method,
    suffix,
    fields,
    headers = { authorization: 'Bearer member-token' }
  ) {
    const req = Object.assign(
      Readable.from(fields ? [Buffer.from(JSON.stringify(fields))] : []),
      { url: base + suffix, method, headers }
    )
    const res = {
      writeHead(status) {
        this.status = status
      },
      end(body) {
        this.data = JSON.parse(body)
      },
    }
    await server.handler({ origin, apiBase: 'https://example.test/' })(req, res)
    return res
  }
  assert.deepEqual((await call('GET', '/standings?window=week')).data.rows, [
    { name: 'My fan', rank: 41, points: 2, played: 1, personal: true },
  ])
  assert.equal((await call('GET', '/tournaments', null, {})).status, 401)
  assert.deepEqual((await call('GET', '/context')).data, {
    owner: false,
    status: 'approved',
  })
  assert.equal(
    (await call('GET', '/tournaments')).data.rows[0].rounds
      .map((round) => round.contest)
      .join(','),
    'first,quiz'
  )
  assert.equal(
    (await call('POST', '/report', { reason: 'Abuse', comment: 'Details' }))
      .status,
    200
  )
  assert.equal(
    (await call('POST', '/report', { reason: 'invalid', comment: '' })).status,
    400
  )
  assert.deepEqual((await call('DELETE', '')).data, { status: 'none' })
  assert.deepEqual(calls.at(-1), [
    '/spaces/' + sampleSpace.id + '/memberships/current-sub',
    'DELETE',
  ])
})

test('all public formats open, with a reason-first mobile notice in place of play', async (t) => {
  let variant = 'moment'
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url.pathname, '/public/contests/featured')
    return Response.json({
      data: {
        ...sampleContest,
        id: 'featured',
        source_type: ['moment', 'quiz'].includes(variant) ? 'mc' : variant,
        source_variant: variant,
        timing: {
          start_at: '2026-11-28T18:00:00Z',
          end_at: '2026-11-28T19:00:00Z',
        },
        participation_rules: { allowed_regions: [{ name: 'Nigeria' }] },
        additional_info: [
          { title: 'From the host', description: 'One entry per fan.' },
        ],
      },
    })
  })
  for (variant of [
    'moment',
    'quiz',
    'creative',
    'guess',
    'new-format',
    'prediction',
    'checkin',
  ]) {
    const res = await request('/contest/featured', {
      apiBase: 'https://api.example/',
    })
    const { JSDOM } = await import('jsdom')
    const doc = new JSDOM(res.body).window.document
    if (!['prediction', 'checkin', 'creative'].includes(variant)) {
      assert.equal(res.status, 200)
      const notice = doc.querySelector('.mobile-participation')
      assert.ok(notice)
      assert.equal(notice.querySelector('a').getAttribute('href'), 'com.fanscontest://contest/featured')
      assert.equal(notice.querySelector('button, form'),null)
    } else {
      assert.ok(
        doc.querySelector(
          variant === 'prediction' ? '.prediction-entry' : variant === 'creative' ? '.creative-entry' : '.checkin-entry'
        )
      )
      assert.equal(doc.querySelector('.mobile-participation'), null)
    }
    assert.equal(res.status, 200)
    assert.match(res.body, /When it happens/)
    assert.match(res.body, /Open to members in Nigeria/)
    assert.match(res.body, /One entry per fan/)
    assert.match(res.body, /7:00 PM UTC/)
  }
})

test('mixed discovery, Space previews, lists and feeds include every public format', async (t) => {
  const quiz = {
    ...sampleContest,
    id: 'quiz',
    title: 'Excluded quiz',
    source_type: 'mc',
  }
  const moment = {
    ...quiz,
    id: 'moment',
    title: 'Excluded Moment',
    source_variant: 'moment',
  }
  const untyped = {
    ...quiz,
    id: 'unknown',
    title: 'Unclassified contest',
    source_type: undefined,
  }
  const excluded = [quiz, moment, untyped]
  const opts = { apiBase: 'https://example.test/' }
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url) => {
    calls.push(url.href)
    if (url.pathname.endsWith('/home'))
      return Response.json({
        data: {
          sections: [
            { type: 'programme', items: excluded },
            {
              type: 'activity',
              items: [
                'Welcome new fans',
                'Make your picks',
                'Earlier predictions',
                'Excluded quiz activity',
                'Unclassified contest activity',
              ].map((title, i) => ({ id: String(i), title })),
            },
          ],
        },
      })
    if (url.pathname.endsWith('/feed'))
      return Response.json({
        data: [
          { id: 'community', title: 'Welcome new fans', category: 'social' },
          {
            id: 'highlight',
            title: 'Make your picks',
            category: 'contest',
            meta: {
              contest: { contest_id: 'afrobeats', contest_type: 'prediction' },
            },
          },
          {
            id: 'old',
            title: 'Excluded quiz activity',
            category: 'social',
            meta: { contest: { contest_id: 'quiz', contest_type: 'mc' } },
          },
          {
            id: 'missing',
            title: 'Unclassified contest activity',
            category: 'contest',
          },
          {
            id: 'score',
            title: 'Excluded quiz reward',
            meta: { reward: { contest_id: 'quiz' } },
          },
          {
            id: 'prior',
            title: 'Earlier predictions',
            meta: { contest: { contest_id: 'afrobeats' } },
          },
        ],
      })
    if (url.pathname.endsWith('/by-region'))
      return Response.json({ data: [sampleSpace] })
    if (url.pathname.endsWith('/' + sampleSpace.id))
      return Response.json({ data: sampleSpace })
    const highlights = url.pathname.endsWith('/highlights')
    const second = url.searchParams.has('cursor')
    const records = second ? [sampleContest, ...excluded] : excluded
    return Response.json({
      data: highlights ? records.map((contest) => ({ contest })) : records,
      pagination: second ? {} : { has_next: true, next_cursor: 'next/+' },
    })
  })
  for (const path of [
    '/',
    '/channel/' + sampleSpace.id,
    '/channel/' + sampleSpace.id + '/contests',
  ]) {
    const result = await request(path, opts)
    assert.equal(result.status, 200)
    for (const item of excluded)
      assert.ok(
        result.body.includes('href="/contest/' + item.id + '"'),
        path + ' ' + item.id
      )
    if (path === '/') {
      assert.match(result.body, /Welcome new fans/)
      assert.match(result.body, /Make your picks/)
      assert.match(result.body, /Earlier predictions/)
      assert.match(result.body, /Excluded quiz activity/)
      assert.match(result.body, /Unclassified contest activity/)
    }
  }
  assert.equal(
    calls.filter(
      (href) => new URL(href).searchParams.get('cursor') === 'next/+'
    ).length,
    0
  )
})

test('live Prediction entry validates the mobile slip, group and team, submits and reads the member result', async (t) => {
  const { Readable } = await import('node:stream')
  const { handlePrediction } = await import('./prediction-server.mjs')
  let type = 'prediction',
    state = 'started',
    qualified = true,
    status = 'eligible',
    result = null,
    privateSpace = false
  const writes = []
  let upstream = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    upstream.push(url.pathname)
    assert.equal(opts.headers.authorization, 'Bearer app-member')
    if (url.pathname === '/contests/show')
      return Response.json({
        data: {
          id: 'show',
          source_type: type,
          state,
          space: { access_type: privateSpace ? 'private' : 'public' },
          source_id: 'old-slip',
          grouping_type: 'open',
          no_of_groups: 2,
          team_set: {
            id: 'team-set',
            name: 'Fan squads',
            teams: [{ id: 't', name: 'Team T' }],
          },
          member_participation: {
            status,
            can_participate: qualified,
            can_participate_reasons: qualified
              ? []
              : ['tournament_not_advanced'],
          },
        },
      })
    if (url.pathname === '/contest-puzzles/show')
      return new Response(null, { status: 404 })
    if (url.pathname === '/prediction-slips/old-slip')
      return Response.json({
        data: {
          events: [
            {
              id: 'late',
              name: 'Late event',
              start_time: '2026-11-28T18:00:00Z',
              items: [
                {
                  id: 'hidden',
                  label: 'Not selected',
                  configuration: { is_selected: false },
                  options: [],
                },
              ],
            },
            {
              id: 'event',
              name: 'Awards',
              start_time: '2026-11-28T16:00:00Z',
              items: [
                {
                  id: 'item',
                  label: 'Winner?',
                  configuration: { is_selected: true, double_up: true },
                  correct_answer: { option: 'private solution' },
                  options: [
                    { option_text: 'A', points: 1 },
                    { option: 'B', points: 2 },
                  ],
                },
              ],
            },
          ],
        },
      })
    if (url.pathname === '/team-preference/team-set') {
      assert.equal(opts.method, 'PUT')
      writes.push(JSON.parse(opts.body))
      return new Response(null, { status: 204 })
    }
    if (url.pathname === '/submissions') {
      assert.equal(opts.headers['Idempotency-Key'], 'retry-key')
      writes.push(JSON.parse(opts.body))
      return Response.json({
        data: {
          target: { type: 'contest', id: 'show' },
          submission_number: 17,
          accepted_at: '2026-11-27T18:01:00Z',
          status: 'accepted',
        },
      })
    }
    if (url.pathname === '/participation/contest/show')
      return result
        ? Response.json({ data: result })
        : new Response(null, { status: 404 })
    assert.fail(url.href)
  })
  async function call(action, fields, token = true) {
    const req = Object.assign(
      Readable.from(fields ? [Buffer.from(JSON.stringify(fields))] : []),
      {
        method: action === 'submit' ? 'POST' : 'GET',
        headers: {
          ...(token && { authorization: 'Bearer app-member' }),
          'idempotency-key': 'retry-key',
        },
      }
    )
    const res = {
      writeHead(status) {
        this.status = status
      },
      end(body) {
        this.body = JSON.parse(body)
      },
    }
    await handlePrediction(req, res, 'https://example.test', 'show', action)
    return res
  }
  assert.equal((await call('slip', null, false)).status, 401)
  assert.equal(upstream.length, 0)
  for (type of ['mc', 'creative', 'checkin', undefined]) {
    upstream = []
    for (const action of ['slip', 'submit', 'result'])
      assert.equal((await call(action, {})).status, 404)
    assert.ok(upstream.every((path) => path === '/contests/show'))
  }
  type = 'prediction'
  privateSpace = true
  assert.equal((await call('slip')).status, 404)
  privateSpace = false
  qualified = false
  assert.equal((await call('slip')).body.reason, 'not_advanced')
  assert.equal((await call('submit', {})).status, 409)
  assert.equal(writes.length, 0)
  qualified = true
  const slip = (await call('slip')).body
  assert.deepEqual(slip.groups, ['A', 'B'])
  assert.equal(slip.items.length, 1)
  assert.doesNotMatch(JSON.stringify(slip), /private solution|Not selected/)
  const pick = { itemId: 'item', index: 1, text: 'B', doubleUp: true }
  const entry = { group: 'A', team: 't', picks: [pick] }
  for (const invalid of [
    { ...entry, picks: [] },
    { ...entry, group: 'X' },
    { ...entry, team: 'other' },
    { ...entry, picks: [{ ...pick, index: 0 }] },
  ])
    assert.equal((await call('submit', invalid)).status, 422)
  assert.equal(writes.length, 0)
  assert.equal((await call('submit', entry)).body.number, 17)
  assert.deepEqual(writes, [
    { team_id: 't' },
    {
      target: { type: 'contest', id: 'show' },
      payload: {
        solutions: [
          {
            event_id: 'event',
            item_id: 'item',
            event_name: 'Awards',
            item_label: 'Winner?',
            option_index: 1,
            solution: 'B',
            metadata: { double_up: true },
          },
        ],
        contest_group_name: 'A',
        metadata: { client_version: 'fanscontest-web', events: [] },
      },
    },
  ])
  status = 'participated'
  assert.equal((await call('slip')).body.reason, 'submitted')
  assert.equal((await call('submit', entry)).status, 409)
  assert.equal((await call('result')).body.number, null)
  result = {
    submission_number: 17,
    result: {
      score_pct: 0,
      score: 0,
      global_rank: 7,
      graded_sheet: {
        events: [
          {
            id: 'event',
            name: 'Awards',
            items: [
              {
                id: 'item',
                label: 'Winner?',
                participant_answer: { option_text: 'B' },
                correct_answer: { option_text: 'A' },
                points_earned: 0,
              },
            ],
          },
        ],
      },
    },
  }
  assert.equal((await call('result')).body.score, null)
  assert.deepEqual((await call('result')).body.events, [])
  state = 'completed'
  assert.deepEqual((await call('result')).body, {
    number: 17,
    score: 0,
    rank: 7,
    events: [
      {
        id: 'event',
        name: 'Awards',
        items: [
          { id: 'item', label: 'Winner?', pick: 'B', outcome: 'A', points: 0 },
        ],
      },
    ],
  })
})

test('the Afrobeats preview lets a fan complete a practice prediction', async () => {
  const { JSDOM } = await import('jsdom')
  const { readFile } = await import('node:fs/promises')
  const { setTimeout: delay } = await import('node:timers/promises')
  const html = await server.renderPage(
    '/contest/afrobeats',
    origin,
    undefined,
    { offline: true }
  )
  const dom = new JSDOM(html, {
    url: origin,
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  })
  try {
    const doc = dom.window.document
    dom.window.eval(await readFile('../public/assets/client.js', 'utf8'))
    await delay(25)
    const submit = doc.querySelector('.prediction-entry button')
    assert.equal(submit.disabled, true)
    doc.querySelector('.prediction-entry input[type=radio]').click()
    await delay(10)
    assert.equal(submit.disabled, false)
    doc.querySelector('.prediction-entry input[type=checkbox]').click()
    await delay(10)
    assert.match(
      doc.querySelector('.prediction-entry').textContent,
      /4 possible points/
    )
    submit.click()
    await delay(10)
    assert.match(
      doc.querySelector('.prediction-entry').textContent,
      /Practice prediction complete/
    )
  } finally {
    dom.window.close()
  }
})

test('Code Swap verifies the format, member, enrollment window, assigned room and code before writing', async (t) => {
  const { Readable } = await import('node:stream')
  const opts = { origin, apiBase: 'https://tenant.example/' }
  let kind = 'mc',
    access = 'public',
    state = 'created',
    enrollment = 'none',
    checked = false,
    confirmed = false,
    allowed = true
  const writes = [],
    reads = []
  const now = Date.now(),
    timing = { start_at: new Date(now - 15000), end_at: new Date(now + 600000) }
  t.mock.method(globalThis, 'fetch', async (url, req) => {
    assert.equal(req.headers.authorization, 'Bearer member')
    const path = url.pathname,
      method = req.method ?? 'GET'
    reads.push(path)
    if (method !== 'GET')
      writes.push([method, path, req.body && JSON.parse(req.body)])
    if (path === '/contests/day')
      return Response.json({
        data: {
          id: 'day',
          source_type: kind,
          space: { id: 'club', access_type: access },
          sender: { id: 'host' },
          state,
          enrollment_timing: timing,
          timing,
        },
      })
    if (path === '/members/me')
      return Response.json({ data: { platform_identity_id: 'fan' } })
    if (path === '/spaces/club')
      return Response.json({
        data: {
          id: 'club',
          membership: { status: allowed ? 'approved' : 'none' },
        },
      })
    if (path === '/contests/day/assignments')
      return enrollment === 'none'
        ? new Response(null, { status: 404 })
        : Response.json({
            data: { status: enrollment, room_number: 1, key: '017' },
          })
    if (path === '/contests/day/enrollment') {
      enrollment = method === 'POST' ? 'enrolled' : 'none'
      return new Response(null, { status: 204 })
    }
    if (path === '/contests/day/rooms/1')
      return Response.json({
        data: {
          room_number: 1,
          size: 2,
          confirmed,
          members: [
            { platform_identity_id: 'fan', checked_in: checked },
            {
              platform_identity_id: 'other',
              checked_in: false,
              key: 'never-relay',
            },
          ],
        },
      })
    if (path === '/submissions') {
      assert.equal(req.headers['Idempotency-Key'], 'same-request')
      checked = true
      return Response.json({
        data: {
          target: { id: 'day', type: 'contest' },
          status: 'accepted',
          accepted_at: 'now',
          submission_number: 2,
        },
      })
    }
    if (path === '/participation/contest/day')
      return Response.json({
        data: { result: { score_pct: 100, is_contest_winner: true } },
      })
    throw Error(path)
  })
  async function call(action, method = 'GET', body, user = true) {
    const req = Object.assign(
      Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []),
      {
        url: '/member/checkins/day/' + action,
        method,
        headers: {
          ...(user && { authorization: 'Bearer member' }),
          'idempotency-key': 'same-request',
        },
      }
    )
    const res = {
      writeHead(status, headers) {
        this.status = status
        this.headers = headers
      },
      end(text) {
        this.data = text?.startsWith('{') ? JSON.parse(text) : text
      },
    }
    await server.handler(opts)(req, res)
    return res
  }
  assert.equal((await call('status', 'GET', null, false)).status, 401)
  assert.equal((await call('submit', 'POST', { key: '111' })).status, 404)
  assert.deepEqual(reads, ['/contests/day'])
  kind = 'checkin'
  access = 'restricted'
  assert.equal((await call('status')).status, 404)
  access = 'public'
  allowed = false
  assert.equal((await call('enrollment', 'POST')).status, 403)
  allowed = true
  assert.equal((await call('enrollment', 'POST')).status, 200)
  assert.equal((await call('status')).data.status, 'enrolled')
  assert.equal((await call('enrollment', 'DELETE')).status, 200)
  state = 'started'
  assert.equal((await call('enrollment', 'POST')).status, 409)
  enrollment = 'assigned'
  const room = await call('status')
  assert.equal(room.headers['Cache-Control'], 'no-store')
  assert.equal(room.data.key, '017')
  assert.equal(room.data.canSubmit, true)
  assert.doesNotMatch(JSON.stringify(room.data), /never-relay/)
  assert.equal((await call('submit', 'POST', { key: '017' })).status, 422)
  assert.equal(
    (await call('submit', 'POST', { key: '030', room: 22 })).data.number,
    2
  )
  assert.deepEqual(writes.at(-1), [
    'POST',
    '/submissions',
    { target: { id: 'day', type: 'contest' }, payload: { key: '030' } },
  ])
  assert.equal((await call('status')).data.canSubmit, false)
  assert.equal((await call('submit', 'POST', { key: '030' })).status, 409)
  state = 'completed'
  confirmed = true
  assert.equal((await call('status')).data.won, true)
  assert.equal(writes.length, 3)
})

test('sample Code Swap supports a local code exchange and the sample Moment explains mobile play', async () => {
  const { JSDOM } = await import('jsdom')
  const { readFile } = await import('node:fs/promises')
  const { setTimeout: delay } = await import('node:timers/promises')
  const html = await request('/contest/code-swap')
  assert.equal(html.status, 200)
  const dom = new JSDOM(html.body, {
    url: origin,
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  })
  try {
    const doc = dom.window.document
    dom.window.eval(await readFile('../public/assets/client.js', 'utf8'))
    await delay(35)
    const input = doc.querySelector('.checkin-entry input[name=key]')
    assert.ok(input)
    input.value = '302'
    input.form.dispatchEvent(
      new dom.window.Event('submit', { bubbles: true, cancelable: true })
    )
    await delay(15)
    assert.match(
      doc.querySelector('.checkin-entry').textContent,
      /Practice Code Swap complete/
    )
  } finally {
    dom.window.close()
  }
  const moment = await request('/contest/movie-moment')
  assert.equal(moment.status, 200)
  assert.match(moment.body, /(View standings|Play this contest in the Fans Contest app)/)
})

test('site-wide accounts work from the homepage and safely return to contest and Space pages', async () => {
  for (const route of ['/login', '/signup', '/reset-password']) {
    const res = await request(route)
    assert.equal(res.status, 200)
    assert.match(res.body, /<form/)
  }
  for (const route of [
    '/',
    '/channel/lagos-listening-club',
    '/contest/movie-moment',
  ]) {
    const res = await request(route)
    assert.match(res.body, /href="\/login[?"]/)
    assert.match(res.body, /href="\/signup[?"]/)
  }
  for (const [value, expected] of [
    ['/contest/afrobeats', '/contest/afrobeats'],
    ['/explore?view=contests&q=music', '/explore?view=contests&q=music'],
    ['//example.net', '/'],
    ['/login', '/'],
  ]) {
    const res = await request('/signup?next=' + encodeURIComponent(value))
    assert.equal(
      JSON.parse(res.body.match(/id="page-data"[^>]*>(.*?)<\/script>/s)[1])
        .next,
      expected
    )
  }
})

test('account endpoints provision the caller and return only onboarding state', async (t) => {
  const { Readable } = await import('node:stream')
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    calls.push([url.pathname, opts.method, opts.body && JSON.parse(opts.body)])
    assert.equal(opts.headers.authorization, 'Bearer test')
    return Response.json({
      data: {
        id: 'm',
        identity_verified: url.pathname.endsWith('verify-email'),
        email: 'private@example.test',
        credit_amount: 12,
      },
    })
  })
  async function call(action, method, body, bearer = true) {
    const req = Object.assign(
      Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []),
      {
        url: '/member/account/' + action,
        method,
        headers: bearer ? { authorization: 'Bearer test' } : {},
      }
    )
    const res = {
      writeHead(status, headers) {
        this.status = status
        this.headers = headers
      },
      end(body) {
        this.data = JSON.parse(body)
      },
    }
    await server.handler({ origin, apiBase: 'https://tenant.test/api/' })(
      req,
      res
    )
    return res
  }
  const fields = {
    name: ' Ada ',
    country: 'NG',
    consent: true,
    password: 'never-forward',
    email: 'untrusted@example.test',
  }
  assert.equal((await call('register', 'POST', fields, false)).status, 401)
  assert.equal(
    (await call('register', 'POST', { ...fields, consent: false })).status,
    422
  )
  assert.equal((await call('verify', 'GET')).status, 405)
  assert.equal(calls.length, 0)
  for (const [action, method, body] of [
    ['status', 'GET'],
    ['register', 'POST', fields],
    ['resend', 'POST'],
    ['verify', 'POST', { code: 'abc012' }],
    ['region', 'POST', {country:'NG', language:'en'}],
    ['disclaimer', 'POST', {}],
  ]) {
    const res = await call(action, method, body)
    assert.equal(res.status, 200)
    assert.equal(res.headers['Cache-Control'], 'no-store')
    assert.deepEqual(res.data, { verified: action === 'verify', countryConfirmed:false, disclaimerAccepted:false })
  }
  assert.deepEqual(
    calls.map((x) => x[0]),
    [
      '/api/members/me',
      '/api/members',
      '/api/resend-verification-code',
      '/api/members/verify-email',
      '/api/members/region',
      '/api/members/accept-company-disclaimer',
    ]
  )
  assert.deepEqual(calls[1][2], {
    display_name: 'Ada',
    country_code: 'NG',
    provider: 'email',
    language_code: 'en',
  })
  assert.deepEqual(calls[3][2], { code: 'ABC012' })
  assert.deepEqual(calls[4].slice(1), ['PUT',{country_code:'NG',language_code:'en'}])
})

test('Explore opens from home and searches the public directory beyond its highlights', async (t) => {
  const options = { apiBase: 'https://tenant.invalid/' }
  const reads = []
  t.mock.method(globalThis, 'fetch', async (url) => {
    reads.push(url)
    if (url.pathname.endsWith('/countries'))
      return Response.json({ data: [{ code: 'NG', name: 'Nigeria' }] })
    if (url.pathname.endsWith('/spaces/searchKeyword/Listening'))
      return Response.json({
        data: [
          { ...sampleSpace, id: 'new-club', name: 'Another Listening Club' },
          {
            ...sampleSpace,
            id: 'private-club',
            name: 'Private Club',
            access_type: 'restricted',
          },
        ],
        pagination: { has_next: true, next_cursor: 'page/2+' },
      })
    if (url.pathname.endsWith('/contests/by-region'))
      return Response.json({ data: [sampleContest] })
    if (url.pathname.endsWith('/contests/daily'))
      return Response.json({ data: [] })
    return new Response(null, { status: 503 })
  })
  assert.match((await request('/')).body, /href="\/explore#search"/)
  const results = await request('/explore?view=spaces&q=Listening', options)
  assert.equal(results.status, 200)
  assert.match(results.body, /href="\/channel\/new-club"/)
  assert.doesNotMatch(results.body, /Private Club|private-club/)
  assert.match(results.body, /cursor=page%2F2%2B/)
  await request('/explore?view=spaces&q=Listening&cursor=page%2F2%2B', options)
  assert.equal(
    reads
      .findLast((url) => url.pathname.includes('searchKeyword'))
      .searchParams.get('cursor'),
    'page/2+'
  )
  assert.match(
    (await request('/explore?view=contests&region=NG', options)).body,
    /href="\/contest\/afrobeats"/
  )
  assert.equal(
    reads
      .find((url) => url.pathname.endsWith('/contests/by-region'))
      .searchParams.get('region'),
    'NG'
  )
  assert.match(
    (await request('/explore?view=daily&region=NG', options)).body,
    /No daily contests/
  )
  assert.match(
    (await request('/explore?view=contests&q=music', options)).body,
    /temporarily unavailable/
  )
})

test('directory keeps mobile-only contests visible and community updates lead to public details', async (t) => {
  const opts = { apiBase: 'https://tenant.invalid/' }
  const daily = {
    ...sampleContest,
    source_type: 'mc',
    source_variant: 'moment',
    id: 'daily-moment',
    title: 'Daily Moment',
    header_image_url: undefined,
    space: { ...sampleSpace, header_image_url: undefined },
  }
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.pathname.endsWith('/countries')) return Response.json({ data: [] })
    if (url.pathname.endsWith('/contests/daily'))
      return Response.json({
        data: [
          daily,
          {
            ...daily,
            id: 'hidden',
            space: { ...daily.space, access_type: 'restricted' },
          },
        ],
      })
    if (url.pathname.endsWith('/feed'))
      return Response.json({
        data: [
          {
            id: 'post',
            title: 'Music news',
            description: 'Meet the new members',
            meta: { space: { space_id: 'music' } },
          },
          {
            id: 'private-post',
            title: 'Hidden news',
            meta: { space: { access_type: 'private' } },
          },
        ],
        pagination: { has_next: true, next_cursor: 'more' },
      })
    return Response.json({ data: [] })
  })
  const today = await request('/explore?view=daily&region=NG', opts)
  assert.match(today.body, /href="\/contest\/daily-moment"/)
  assert.match(today.body, /Play this contest in the Fans Contest app/)
  assert.doesNotMatch(today.body, /\/contest\/hidden/)
  const feed = await request('/explore?view=activity', opts)
  assert.match(feed.body, /href="\/channel\/music">Music news/)
  assert.match(feed.body, /Meet the new members/)
  assert.doesNotMatch(feed.body, /Hidden news/)
  assert.match(feed.body, /cursor=more/)
  const empty = await request('/explore?view=contests&q=Missing', opts)
  assert.match(empty.body, /No contests match your search/)
  assert.doesNotMatch(empty.body, /temporarily unavailable/)
})

test('exported Explore uses the file URL to restore the search and links to the matching local detail', async () => {
  const { JSDOM } = await import('jsdom')
  const { readFile } = await import('node:fs/promises')
  const html = await server.renderPage('/explore', origin, undefined, {
    offline: true,
  })
  const dom = new JSDOM(html, {
    url: 'file:///tmp/preview/explore.html?view=contests&q=Moment',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  })
  try {
    dom.window.eval(
      await readFile(
        new URL('./../public/assets/client.js', import.meta.url),
        'utf8'
      )
    )
    const doc = dom.window.document
    for (
      let i = 0;
      i < 100 && !doc.querySelector('a[href="./contest-movie-moment.html"]');
      i++
    )
      await new Promise((resolve) => setTimeout(resolve, 10))
    assert.equal(doc.querySelector('input[type=search]').value, 'Moment')
    assert.equal(
      doc.querySelector('form[role=search]').getAttribute('action'),
      './explore.html'
    )
    assert.equal(doc.querySelectorAll('.schedule li').length, 1)
    assert.match(
      doc.querySelector('.schedule li a').textContent,
      /Nollywood Moment/
    )
  } finally {
    dom.window.close()
  }
})

test('guests can sign in from a shared Activity URL and return to the selected view', async () => {
  const path = '/activity?view=history'
  assert.doesNotMatch((await request('/')).body, /href="\/activity"/)
  const response = await request(path)
  assert.equal(response.status, 200)
  assert.ok(response.body.includes('/login?next=' + encodeURIComponent(path)))
  const login = await request('/login?next=' + encodeURIComponent(path))
  assert.equal(
    JSON.parse(login.body.match(/id="page-data"[^>]*>(.*?)<\/script>/s)[1])
      .next,
    path
  )
})

test('Activity reads use the current member, preserve pagination, and keep pending and zero scores distinct', async (t) => {
  const { memberActivity } = await import('./activity-server.mjs')
  const base = 'https://tenant.invalid/'
  const contest = { ...sampleContest, state: 'completed' }
  const fan = {
    id: 'fan',
    display_name: 'A fan',
    email: 'private@example.invalid',
  }
  const result = {
    score: 0,
    score_pct: '0',
    global_rank: 2,
    group_rank: 1,
    graded_sheet: {
      events: [
        {
          id: 'game',
          name: 'Game',
          items: [
            {
              id: 'a',
              label: 'First pick',
              participant_answer: { option_text: 'Home' },
              correct_answer: { option_text: 'Away' },
              points_earned: 0,
            },
            {
              id: 'b',
              label: 'Second pick',
              participant_answer: { option_text: 'Home' },
              points_earned: 0,
            },
          ],
        },
      ],
    },
  }
  const earned = {
    awarded_to: 'group_positions',
    name: 'Runner-up bonus',
    reward_type: 'money',
    currency: 'NGN',
    value: '250',
    redemption_condition: 'Claim by Sunday',
  }
  const participation = {
    id: 'entry',
    participant: fan,
    contest,
    status: 'participated',
    submission_number: 9,
    result,
    earned_rewards: [earned],
    private_field: 'secret',
  }
  const board = {
    contest,
    member_participation: participation,
    scores_by_group: { A: [{ member: fan, result }] },
    team_results: {
      teams: [
        {
          team: { name: 'Reds' },
          winners: 1,
          winner_share_pct: 100,
          leading: true,
        },
      ],
    },
  }
  let livePending = false,
    restricted = false
  const reads = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    reads.push(url)
    assert.equal(opts.headers.authorization, 'Bearer fixture-token')
    const path = url.pathname
    if (path === '/members/schedule') return Response.json({ data: [contest] })
    if (path === '/members/participation')
      return Response.json({
        data: [
          participation,
          {
            ...participation,
            id: 'later',
            contest: { ...contest, state: 'started' },
          },
        ],
        pagination: { has_next: true, next_cursor: 'a/+' },
      })
    if (path.endsWith('/grouped-scoreboard') || path.endsWith('/live-ranking'))
      return livePending
        ? new Response(null, { status: 404 })
        : Response.json({ data: board })
    if (path.endsWith('/submission-feed'))
      return Response.json({
        data: [
          {
            contest_id: contest.id,
            member: fan,
            submission_number: 9,
            private_field: 'secret',
          },
        ],
      })
    if (path.startsWith('/contests/'))
      return Response.json({
        data: {
          ...contest,
          space: {
            ...contest.space,
            access_type: restricted ? 'restricted' : 'public',
          },
        },
      })
    if (path.startsWith('/spaces/'))
      return Response.json({
        data: { id: contest.space.id, membership: { status: 'denied' } },
      })
    if (path === '/members/me')
      return Response.json({ data: { platform_identity_id: 'unrelated' } })
    throw Error('Unexpected ' + path)
  })
  async function read(action, id, cursor, token = 'Bearer fixture-token') {
    const response = {
      writeHead(status, headers) {
        this.status = status
        assert.match(headers['Cache-Control'], /no-store/)
      },
      end(body) {
        this.body = JSON.parse(body)
      },
    }
    await memberActivity(
      { method: 'GET', headers: { authorization: token } },
      response,
      base,
      action,
      id,
      cursor
    )
    return response
  }
  assert.equal((await read('history', null, null, '')).status, 401)
  assert.equal(reads.length, 0)
  assert.equal((await read('schedule')).body.rows[0].public, true)
  const history = await read('history', null, 'prev/+')
  assert.equal(
    reads.at(-1).searchParams.get('status'),
    'participated,timed_out'
  )
  assert.equal(reads.at(-1).searchParams.get('cursor'), 'prev/+')
  assert.deepEqual(
    history.body.rows.map((x) => x.score),
    [0, null]
  )
  assert.equal(history.body.next, 'a/+')
  const final = await read('results', contest.id)
  assert.equal(final.body.mine.shareId, 'fan')
  assert.equal(final.body.mine.rewards[0].condition, 'Claim by Sunday')
  assert.equal(final.body.teams[0].winners, 1)
  assert.equal(final.body.groups[0].rows[0].score, 0)
  const feed = await read('submissions', contest.id)
  assert.equal(feed.body.rows[0].number, 9)
  assert.doesNotMatch(
    JSON.stringify([final.body, history.body, feed.body]),
    /private@example.invalid|secret/
  )
  contest.state = 'started'
  const live = await read('results', contest.id)
  assert.equal(live.body.final, false)
  assert.equal(live.body.mine.events[0].items[1].outcome, undefined)
  assert.deepEqual(live.body.mine.rewards, [])
  livePending = true
  assert.equal((await read('results', contest.id)).body.pending, true)
  restricted = true
  const count = reads.filter((x) =>
    x.pathname.endsWith('/submission-feed')
  ).length
  assert.equal((await read('submissions', contest.id)).status, 404)
  assert.equal(
    reads.filter((x) => x.pathname.endsWith('/submission-feed')).length,
    count
  )
})

test('shared result projects one completed public ranking and never embeds private participation or rewards', async (t) => {
  const contest = { ...sampleContest, state: 'completed' },
    opts = { apiBase: 'https://tenant.invalid/' }
  const score = { score: 0, score_pct: '0', global_rank: 4 }
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push(url.pathname)
    assert.equal(options.headers.authorization, undefined)
    if (url.pathname.endsWith('grouped-scoreboard'))
      return Response.json({
        data: {
          contest,
          member_participation: { private: 'private-value' },
          scores_by_group: {
            A: [
              {
                member: {
                  id: 'fan',
                  display_name: 'A fan',
                  email: 'secret-fan-email',
                },
                result: score,
                earned_rewards: [{ redemption_condition: 'secret-condition' }],
              },
              {
                member: { id: 'another', display_name: 'Unrelated member' },
                result: score,
              },
            ],
          },
        },
      })
    return Response.json({ data: contest })
  })
  const url = '/result/' + contest.id + '/fan'
  const shared = await request(url, opts)
  assert.equal(shared.status, 200)
  assert.match(shared.body.replaceAll('<!-- -->', ''), /0 points/)
  assert.doesNotMatch(shared.body, /secret-|private-value|Unrelated member/)
  assert.equal(
    (await request('/result/' + contest.id + '/absent', opts)).status,
    404
  )
  contest.state = 'started'
  assert.equal((await request(url, opts)).status, 404)
  contest.state = 'completed'
  contest.space = { ...contest.space, access_type: 'restricted' }
  const before = calls.length
  assert.equal((await request(url, opts)).status, 404)
  assert.equal(calls.length, before + 1)
})

test('calendar downloads retain UTC times and escape the contest title', async () => {
  const { calendarHref } = await import('./activity-path.mjs')
  assert.equal(calendarHref({ id: 'x', title: 'Later' }), null)
  const href = calendarHref({
    id: 'x',
    title: 'Match, A; B\nRound 2',
    start: '2026-11-29T17:00:00+01:00',
    end: '2026-11-29T18:30:00+01:00',
  })
  const value = decodeURIComponent(href.slice(href.indexOf(',') + 1))
  assert.ok(value.includes('DTSTART:20261129T160000Z\r\n'))
  assert.ok(value.includes('DTEND:20261129T173000Z\r\n'))
  assert.ok(value.includes('SUMMARY:Match\\, A\\; B\\nRound 2\r\n'))
})

test('settings, the notification inbox and public help have independent web routes', async () => {
  for (const path of [
    '/settings/rewards',
    '/settings/profile',
    '/settings/region',
    '/settings/delete',
    '/settings/notifications',
    '/notifications',
    '/help',
    '/help/guide',
    '/help/rules',
    '/help/support',
    '/help/privacy',
    '/help/terms',
  ]) {
    assert.equal((await request(path)).status, 200, path)
  }
  assert.match((await request('/')).body, /href="\/help"/)
})

test('private settings preserve profile fields, enforce deletion consent and scope inbox details to the caller', async (t) => {
  const { Readable } = await import('node:stream')
  const calls = []
  const profile = {
    id: 'fan',
    fan_id: '012345',
    header_image_url: 'current-header',
    display_name: 'Fan',
    first_name: '',
    last_name: '',
    phone: '',
    company: '',
    profile_pic: 'current-photo',
    country_code: 'NG',
    language_code: 'de',
  }
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (options.headers.authorization !== 'Bearer fixture')
      return new Response(null, { status: 401 })
    const path = url.pathname
    const fields = options.body && JSON.parse(options.body)
    calls.push({ path, fields })
    if (path === '/members/me') return Response.json({ data: profile })
    if (path === '/members/profile')
      return Response.json({ data: { ...profile, ...fields } })
    if (path === '/members/delete') return new Response(null, { status: 204 })
    if (path === '/notifications/inbox')
      return Response.json({
        data: [
          {
            id: 'allowed',
            read: false,
            title: 'Results',
            payload: { type: 'channel-participation-result', id: 'cup' },
          },
          {
            id: 'campaign',
            title: 'Update',
            payload: { type: 'campaign', url: 'javascript:alert(0)' },
          },
        ],
      })
    throw Error('Unexpected tenant route')
  })
  async function call(view, method = 'GET', fields, token = 'fixture') {
    const req = Object.assign(
      Readable.from(fields ? [Buffer.from(JSON.stringify(fields))] : []),
      {
        method,
        url: '/member/settings/' + view,
        headers: token ? { authorization: 'Bearer ' + token } : {},
      }
    )
    const res = {
      writeHead(status, headers) {
        this.status = status
        this.headers = headers
      },
      end(body) {
        this.data = JSON.parse(body)
      },
    }
    await server.handler({
      origin,
      apiBase: 'https://tenant.test/',
      firebase: { storageBucket: 'fixture' },
    })(req, res)
    assert.match(res.headers['Cache-Control'], /no-store/)
    return res
  }
  assert.equal((await call('navigation', 'GET', null, '')).status, 401)
  assert.deepEqual((await call('navigation')).data, {
    name: 'Fan',
    photo: '',
    unread: true,
  })
  assert.equal((await call('profile', 'GET', null, '')).status, 401)
  assert.equal((await call('profile', 'GET', null, 'expired')).status, 401)
  assert.equal((await call('profile')).data.fan_id, '012345')
  assert.equal((await call('profile')).data.header_image_url, 'current-header')
  const photo =
    'https://firebasestorage.googleapis.com/v0/b/fixture/o/profile-image%2Fuser%2Ffan?alt=media'
  assert.equal(
    (await call('image', 'PUT', { kind: 'profile_pic', url: photo })).status,
    200
  )
  assert.equal(calls.at(-1).fields.header_image_url, undefined)
  assert.equal(calls.at(-1).fields.profile_pic, photo)
  assert.equal(
    (await call('image', 'PUT', { kind: 'header_image_url', url: photo }))
      .status,
    400
  )
  const header = photo.replace('profile-image', 'header-image')
  const updated = await call('image', 'PUT', {
    kind: 'header_image_url',
    url: header,
  })
  assert.equal(updated.data.header_image_url, header)
  assert.equal(updated.data.profile_pic, 'current-photo')
  assert.equal(calls.at(-1).fields.profile_pic, undefined)
  assert.equal(
    (
      await call('image', 'PUT', {
        kind: 'profile_pic',
        url: photo.replace('fixture', 'another-bucket'),
      })
    ).status,
    400
  )
  assert.equal(
    (
      await call('image', 'PUT', {
        kind: 'profile_pic',
        url: photo.replace('2Ffan?', '2Fother?'),
      })
    ).status,
    400
  )
  const edit = {
    display_name: 'New name',
    first_name: 'Ada',
    last_name: '',
    phone: '',
    company: '',
  }
  assert.deepEqual(
    (
      await call('profile', 'PUT', {
        ...edit,
        country_code: 'US',
        profile_pic: 'override',
      })
    ).data,
    {
      ...edit,
      id: profile.id,
      fan_id: profile.fan_id,
      profile_pic: profile.profile_pic,
      header_image_url: profile.header_image_url,
    }
  )
  assert.deepEqual(calls.at(-1).fields, {
    ...edit,
    country_code: 'NG',
    language_code: 'de',
    profile_pic: 'current-photo',
  })
  assert.equal((await call('message/unknown')).status, 404)
  assert.equal(
    (await call('message/allowed')).data.href,
    '/activity?view=results&contest=cup'
  )
  assert.equal((await call('message/campaign')).data.href, null)
  const count = calls.length
  assert.equal((await call('delete', 'GET')).status, 405)
  assert.equal((await call('delete', 'POST', { consent: false })).status, 400)
  assert.equal(calls.length, count)
  assert.equal(
    (await call('delete', 'POST', { consent: true, id: 'other' })).status,
    200
  )
  assert.deepEqual(calls.at(-1), {
    path: '/members/delete',
    fields: { consent_given: true },
  })
})

test('Space invites, owner tools and safety pages open without exposing private records in HTML', async () => {
  for (const route of [
    '/spaces/new',
    '/spaces/owned',
    '/spaces/room',
    '/settings/blocked',
  ]) {
    assert.equal((await request(route)).status, 200, route)
  }
  const invite = await request('/channel/room?accessCode=Family123')
  assert.equal(invite.status, 303)
  assert.equal(invite.headers.Location, '/spaces/room#accessCode=Family123')
  assert.match(invite.headers['Cache-Control'], /no-store/)
  assert.doesNotMatch(String(invite.body), /Family123/)
})

test('a restricted Space reveals its details only to approved members and its invite only to its owner', async (t) => {
  const { Readable } = await import('node:stream')
  let status = 'none',
    identity = 'fan'
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    calls.push(url.pathname)
    assert.equal(opts.headers.authorization, 'Bearer fixture')
    if (url.pathname === '/members/me')
      return Response.json({ data: { platform_identity_id: identity } })
    if (url.pathname === '/spaces/room')
      return Response.json({
        data: {
          id: 'room',
          name: 'Family circle',
          owner: { id: 'host' },
          access_type: 'restricted',
          access_code: 'Family123',
          membership: {
            status,
            membership_id: status === 'approved' ? 'row' : null,
          },
        },
      })
    if (url.pathname === '/spaces/room/memberships' && opts.method === 'POST') {
      if (JSON.parse(opts.body).access_code !== 'Family123')
        return new Response(null, { status: 403 })
      status = 'approved'
      return Response.json({ data: { status } })
    }
    throw Error('Unexpected tenant route')
  })
  async function call(action, method = 'GET', input, signed = true) {
    const req = Object.assign(
      Readable.from(input ? [Buffer.from(JSON.stringify(input))] : []),
      {
        url: '/member/community/space/room/' + action,
        method,
        headers: signed ? { authorization: 'Bearer fixture' } : {},
      }
    )
    const res = {
      writeHead(status, headers) {
        this.status = status
        this.headers = headers
      },
      end(body) {
        this.body = body
      },
    }
    await server.handler({ origin, apiBase: 'https://tenant.test/' })(req, res)
    return res
  }
  assert.equal((await call('detail', 'GET', null, false)).status, 401)
  const guest = await call('detail')
  assert.equal(guest.status, 200)
  assert.doesNotMatch(guest.body, /Family123|Family circle/)
  assert.equal(
    (await call('join', 'POST', { access_code: 'Wrong1' })).status,
    403
  )
  assert.equal(
    (await call('join', 'POST', { access_code: 'Family123' })).status,
    200
  )
  assert.match((await call('detail')).body, /Family circle/)
  assert.doesNotMatch((await call('detail')).body, /Family123/)
  assert.equal((await call('edit', 'PUT', { name: 'Other' })).status, 403)
  assert.equal((await call('teams', 'POST', {})).status, 403)
  assert.equal((await call('block', 'POST', {})).status, 403)
  assert.equal((await call('delete', 'DELETE', {})).status, 403)
  status = 'denied'
  assert.doesNotMatch((await call('detail')).body, /Family123|Family circle/)
  assert.equal((await call('members')).status, 403)
  identity = 'host'
  assert.match((await call('detail')).body, /Family123/)
  assert.equal(calls.includes('/members/block'), false)
})

test('guest hosting invitations open signup and private hosting URLs retain the sign-in destination', async () => {
  assert.match(
    (await request('/play')).body,
    /href="\/signup\?next=%2Fhost%2Fnew%2Fprediction"/
  )
  for (const path of [
    '/host',
    '/host/new/prediction',
    '/host/new/code-swap',
    '/host/contests/match',
    '/host/slips',
  ]) {
    const res = await request(path)
    assert.equal(res.status, 200, path)
    assert.ok(
      res.body.includes('/login?next=' + encodeURIComponent(path)),
      path
    )
  }
})

test('publishing resolves Space ownership and sends the same tenant idempotency key on retry', async (t) => {
  const { Readable } = await import('node:stream')
  const start = new Date(Date.now() + 7200000).toISOString(),
    end = new Date(Date.now() + 10800000).toISOString()
  let identity = 'host'
  const writes = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(opts.headers.authorization, 'Bearer fixture')
    if (url.pathname === '/members/me')
      return Response.json({ data: { platform_identity_id: identity } })
    if (url.pathname === '/spaces/club')
      return Response.json({
        data: {
          id: 'club',
          owner: { id: 'host' },
          access_type: 'public',
          regions: [],
        },
      })
    if (url.pathname === '/contests/match')
      return Response.json({
        data: {
          id: 'match',
          sender: { id: 'host' },
          source_type: 'checkin',
          state: 'created',
          timing: { start_at: start, end_at: end },
        },
      })
    if (url.pathname === '/contests' && opts.method === 'POST') {
      writes.push([opts.headers['Idempotency-Key'], JSON.parse(opts.body)])
      return Response.json({ data: { id: 'match' } })
    }
    throw Error('Unexpected tenant route')
  })
  async function call(path, method, body, signed = true) {
    const req = Object.assign(
      Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []),
      {
        url: '/member/host/' + path,
        method,
        headers: {
          ...(signed && { authorization: 'Bearer fixture' }),
          'idempotency-key': 'fixture-key',
        },
      }
    )
    const res = {
      writeHead(status, headers) {
        this.status = status
        this.headers = headers
      },
      end(value) {
        this.value = value
      },
    }
    await server.handler({ origin, apiBase: 'https://tenant.test/' })(req, res)
    return res
  }
  const fields = {
    source_type: 'checkin',
    space_id: 'club',
    title: 'Family swap',
    description: 'Meet the club',
    room_size: 3,
    winning_rooms: 2,
    room_visibility: 'hidden',
    timing: { start_at: start, end_at: end },
    rule_preset: 'everyone',
    rewards: [
      {
        awarded_to: 'contest_winners',
        reward_type: 'other',
        value: 'Bragging rights',
        currency: '',
        redemption_condition: '',
      },
    ],
  }
  assert.equal((await call('contests', 'POST', fields, false)).status, 401)
  identity = 'fan'
  assert.equal((await call('contests', 'POST', fields)).status, 403)
  assert.equal((await call('contests/match/rooms', 'GET')).status, 403)
  assert.equal(
    (await call('contests/match', 'DELETE', { confirm: true })).status,
    403
  )
  identity = 'host'
  assert.equal(
    (await call('contests', 'POST', { ...fields, room_size: 1 })).status,
    422
  )
  for (let i = 0; i < 2; i++)
    assert.equal((await call('contests', 'POST', fields)).status, 201)
  assert.deepEqual(writes[0], writes[1])
  assert.equal(writes[0][0], 'fixture-key')
  assert.equal(writes[0][1].winners_per_group, 6)
  assert.equal(writes[0][1].grouping_type, 'system')
})

test('a host can copy a public curated slip only when the catalog is enabled', async (t) => {
  const { Readable } = await import('node:stream')
  const writes = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(opts.headers.authorization, 'Bearer fixture')
    if (url.pathname === '/prediction-slips') return Response.json({ data: [] })
    if (url.pathname === '/curated-slips') {
      assert.equal(url.searchParams.get('is_public'), 'true')
      if (!url.searchParams.has('cursor'))
        return Response.json({
          data: [],
          pagination: { has_next: true, next_cursor: 'next' },
        })
      return Response.json({
        data: [{ id: 'public', events: [], locked: true }],
      })
    }
    if (url.pathname === '/prediction-slips/public/clone') {
      writes.push(opts.method)
      return Response.json({ data: { id: 'copy' } })
    }
    throw Error('Unexpected upstream request')
  })
  async function clone(id, catalog, enabled) {
    const req = Object.assign(Readable.from([]), {
      url:
        '/member/host/slips/' +
        id +
        '/clone' +
        (catalog ? '?catalog=curated' : ''),
      method: 'POST',
      headers: { authorization: 'Bearer fixture' },
    })
    const res = {
      writeHead(status) {
        this.status = status
      },
      end() {},
    }
    await server.handler({
      origin,
      apiBase: 'https://tenant.test/',
      curated: enabled,
    })(req, res)
    return res.status
  }
  assert.equal(await clone('public', true, false), 404)
  assert.equal(await clone('public', false, true), 404)
  assert.equal(await clone('private', true, true), 404)
  assert.equal(await clone('public', true, true), 201)
  assert.deepEqual(writes, ['POST'])
})

test('host operations have signed-in destinations for events, approvals, analytics and winners', async () => {
  for (const path of [
    '/host/events',
    '/host/events/new',
    '/host/events/final',
    '/host/approvals',
    '/host/approvals/final',
    '/host/overview',
    '/host/contests/match/winners',
  ]) {
    const page = await request(path)
    assert.equal(page.status, 200, path)
    assert.ok(page.body.includes('/login?next=' + encodeURIComponent(path)))
  }
})

test('event results require owner or pending-review access and winners require contest ownership', async (t) => {
  const { Readable } = await import('node:stream')
  const event = {
    id: 'final',
    provider: 'fanscontest',
    owner_id: 'owner',
    name: 'Club final',
    status: 'finished',
    items: [
      {
        id: 'match',
        label: 'Winner?',
        options: [{ option: 'Red' }, { option: 'Blue' }],
      },
    ],
  }
  let actor = 'fan',
    approved = false
  let result = null
  const writes = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(opts.headers.authorization, 'Bearer ' + actor)
    const path = url.pathname
    const data = (v) => Response.json({ data: v })
    if (path === '/members/me') return data({ platform_identity_id: actor })
    if (path === '/events/pending-approval') return data([])
    if (path === '/user-events/final')
      return data({ ...event, result, result_approved: approved })
    if (path === '/user-events/final/status')
      return data({ status: event.status })
    if (path === '/events/final/result') {
      result = JSON.parse(opts.body).result
      writes.push(path)
      return data(event)
    }
    if (path === '/events/final/approve') {
      approved = true
      writes.push(path)
      return data(event)
    }
    if (path === '/contests/match')
      return data({
        id: 'match',
        sender: { id: 'owner' },
        title: 'Cup',
        state: 'completed',
      })
    if (path === '/contests/match/winners-payment-details')
      return data({
        A: [
          {
            member: { display_name: 'Fan' },
            rank: 1,
            phone: 'secret-phone',
            earned_rewards: [],
          },
        ],
      })
    throw Error('Unexpected tenant endpoint ' + path)
  })
  async function call(path, method = 'GET', body, enabled = true) {
    const req = Object.assign(
      Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []),
      {
        url: '/member/host/' + path,
        method,
        headers: { authorization: 'Bearer ' + actor },
      }
    )
    const res = {
      writeHead(status, h) {
        this.status = status
        this.headers = h
      },
      end(body) {
        this.body = body
      },
    }
    await server.handler({
      origin,
      apiBase: 'https://tenant.test/',
      userEvents: enabled,
    })(req, res)
    return res
  }
  const entry = { picks: [{ id: 'match', index: 1 }] }
  assert.equal((await call('my-events/final', 'GET', null, false)).status, 404)
  assert.equal(
    (await call('my-events/final/result', 'PATCH', entry)).status,
    403
  )
  assert.equal((await call('approvals/final')).status, 404)
  assert.equal((await call('winners/match?delivery=1')).status, 403)
  assert.deepEqual(writes, [])
  actor = 'owner'
  event.status = 'scheduled'
  event.start_time = new Date(Date.now() - 60000).toISOString()
  event.end_time = new Date(Date.now() + 60000).toISOString()
  assert.equal(
    (await call('my-events/final/result', 'PATCH', entry)).status,
    409
  )
  delete event.end_time
  assert.equal(JSON.parse((await call('my-events/final')).body).editable, true)
  assert.equal(
    (await call('my-events/final/result', 'PATCH', { picks: [] })).status,
    422
  )
  assert.equal((await call('my-events/final/approve', 'POST', {})).status, 409)
  assert.equal(
    (await call('my-events/final/result', 'PATCH', entry)).status,
    200
  )
  assert.deepEqual(result, {
    status: 'ok',
    items: [{ item_id: 'match', correct_option: { option_index: 1 } }],
  })
  assert.equal(
    (await call('my-events/final/approve', 'POST', entry)).status,
    200
  )
  assert.equal(
    (await call('my-events/final/result', 'PATCH', entry)).status,
    409
  )
  const masked = await call('winners/match')
  assert.equal(masked.status, 200)
  assert.doesNotMatch(masked.body, /secret-phone/)
  const revealed = await call('winners/match?delivery=1')
  assert.match(revealed.body, /secret-phone/)
  assert.match(revealed.headers['Cache-Control'], /no-store/)
})

test('template events use mobile configuration and system results follow the reviewer queue across pages', async (t) => {
  const { Readable } = await import('node:stream')
  const writes = []
  const record = {
    id: 'system',
    provider: 'sports-feed',
    status: 'result_entered',
    items: [
      {
        id: 'win',
        label: 'Winner',
        options: [{ option: 'Home' }, { option: 'Away' }],
      },
    ],
    result: {
      status: 'ok',
      items: [{ item_id: 'win', correct_option: { option_index: 1 } }],
    },
  }
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    if (url.pathname === '/event-templates')
      return Response.json({
        data: [{ id: 'tpl', name: 'Match', event_type: 'football' }],
      })
    if (
      url.pathname === '/user-events' ||
      url.pathname === '/events/system/approve'
    ) {
      writes.push([url.pathname, JSON.parse(opts.body)])
      return Response.json({ data: { id: 'created' } })
    }
    if (url.pathname === '/events/pending-approval') {
      if (url.searchParams.get('cursor') === 'second')
        return Response.json({ data: [record], pagination: {} })
      return Response.json({
        data: [],
        pagination: { has_next: true, next_cursor: 'second' },
      })
    }
    throw Error('Unexpected route')
  })
  async function call(path, body) {
    const req = Object.assign(
      Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []),
      {
        url: '/member/host/' + path,
        method: body ? 'POST' : 'GET',
        headers: { authorization: 'Bearer reviewer' },
      }
    )
    const res = {
      writeHead(status) {
        this.status = status
      },
      end(body) {
        this.body = body
      },
    }
    await server.handler({
      origin,
      apiBase: 'https://tenant.test/',
      userEvents: true,
    })(req, res)
    return res
  }
  const fields = {
    template_id: 'tpl',
    visibility: 'public',
    start_time: new Date(Date.now() + 86400000).toISOString(),
    configuration: { home_team: 'Reds' },
  }
  assert.equal((await call('my-events', fields)).status, 422)
  fields.configuration.away_team = 'Blues'
  assert.equal(
    (await call('my-events', { ...fields, owner_id: 'other' })).status,
    201
  )
  assert.deepEqual(writes[0], ['/user-events', fields])
  assert.equal((await call('approvals/system')).status, 200)
  assert.equal(
    (
      await call('approvals/system/approve', {
        picks: [{ id: 'win', index: 0 }],
      })
    ).status,
    409
  )
  assert.equal(
    (
      await call('approvals/system/approve', {
        picks: [{ id: 'win', index: 1 }],
      })
    ).status,
    200
  )
  assert.deepEqual(writes[1], ['/events/system/approve', {}])
})

test('Buddy Boards are hidden from guest discovery and preserve a private board URL through login', async () => {
  assert.doesNotMatch((await request('/play')).body, /href="\/buddy-boards"/)
  for (const path of [
    '/buddy-boards',
    '/buddy-boards/invites',
    '/buddy-boards/contest/round',
    '/buddy-boards/contest/round/b1',
  ]) {
    const r = await request(path)
    assert.equal(r.status, 200)
    assert.ok(r.body.includes('/login?next=' + encodeURIComponent(path)))
  }
})
test('only eligible fans create boards and only accepted members or the owner read standings', async (t) => {
  const { Readable } = await import('node:stream')
  let actor = 'stranger',
    status = 'pending'
  const writes = []
  const board = {
    id: 'b1',
    contest_id: 'round',
    owner_id: 'host',
    title: 'Club',
    no_of_winners: 1,
    reward: { reward_type: 'other', value: 'Cup' },
  }
  const contest = {
    id: 'round',
    title: 'Final',
    sender: { id: 'host' },
    space: { id: 'space', access_type: 'public' },
    member_participation: { status: 'none' },
  }
  t.mock.method(globalThis, 'fetch', async (url, o) => {
    const send = (data) => Response.json({ data })
    assert.equal(o.headers.authorization, 'Bearer ' + actor)
    const p = url.pathname
    if (p === '/members/me') return send({ platform_identity_id: actor })
    if (p === '/contests/round') return send(contest)
    if (p === '/participation/contest/round')
      return new Response(null, { status: 404 })
    if (p === '/contests/round/buddy-boards/b1' && o.method === 'GET')
      return send({
        buddy_board: board,
        contest,
        scores: [
          {
            member: { id: 'guest', display_name: 'Club fan' },
            result: { score: 0, global_rank: 1 },
          },
        ],
        winners: [],
      })
    if (p === '/members/buddy-board-invites')
      return send(
        actor === 'guest'
          ? [
              {
                contest_id: 'round',
                board_id: 'b1',
                member: { id: 'guest' },
                status,
              },
            ]
          : []
      )
    if (p === '/contests/round/buddy-boards/b1/invites/accept') {
      status = 'accepted'
      writes.push(p)
      return send({})
    }
    if (p === '/members/fan/123456')
      return send({ id: 'guest', display_name: 'Club fan', fan_id: 123456 })
    if (p.endsWith('/members') && o.method === 'POST') {
      writes.push(JSON.parse(o.body))
      return send({})
    }
    if (p === '/contests/round/buddy-boards' && o.method === 'POST') {
      writes.push(JSON.parse(o.body))
      return send(board)
    }
    throw Error('Unexpected tenant route ' + p)
  })
  async function call(path, method = 'GET', body) {
    const req = Object.assign(
      Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []),
      {
        url: '/member/boards/' + path,
        method,
        headers: { authorization: 'Bearer ' + actor },
      }
    )
    const res = {
      writeHead(status, h) {
        this.status = status
        this.headers = h
      },
      end(body) {
        this.body = body
      },
    }
    await server.handler({ origin, apiBase: 'https://tenant.test/' })(req, res)
    return res
  }
  const fields = { title: 'Club', no_of_winners: 1, reward: board.reward }
  assert.equal((await call('contest/round', 'POST', fields)).status, 403)
  assert.equal((await call('contest/round/b1')).status, 403)
  actor = 'guest'
  assert.equal((await call('contest/round/b1')).status, 403)
  assert.equal((await call('contest/round/b1/accept', 'POST', {})).status, 200)
  const standing = await call('contest/round/b1')
  assert.match(standing.body, /"score":0/)
  assert.match(standing.headers['Cache-Control'], /no-store/)
  assert.equal(
    (await call('contest/round/b1/invite', 'POST', { fanId: '123456' })).status,
    403
  )
  actor = 'host'
  assert.equal((await call('contest/round', 'POST', fields)).status, 201)
  assert.equal(
    (
      await call('contest/round/b1/invite', 'POST', {
        fanId: '123456',
        member: 'forged',
      })
    ).status,
    200
  )
  assert.deepEqual(writes.at(-1), { platform_identity_ids: ['guest'] })
})

test('tournament creation uses Space eligibility and round publication follows the bracket', async (t) => {
  const { Readable } = await import('node:stream')
  let owner = true,
    count = 31,
    access = 'public'
  const rounds = [2, 1].map((advance_per_group, i) => ({
    id: 'r' + (i + 1),
    round_number: i + 1,
    state: 'pending',
    advance_per_group,
    no_of_groups: 1,
  }))
  const cup = {
    id: 'cup',
    creator: { id: 'host' },
    space_id: 'club',
    title: 'Cup',
    state: 'created',
    rounds,
  }
  const writes = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    const send = (data) => Response.json({ data })
    if (url.pathname === '/members/me')
      return send({ platform_identity_id: owner ? 'host' : 'fan' })
    if (url.pathname === '/spaces/club')
      return send({ id: 'club', owner: { id: 'host' }, access_type: access })
    if (url.pathname.endsWith('/tournament-configuration'))
      return send({
        space_id: 'club',
        can_create_tournament: true,
        member_count: count,
        min_participants_per_group: 2,
        templates: [],
      })
    if (url.pathname === '/tournaments/cup') return send(cup)
    if (url.pathname === '/tournaments' && opts.method === 'POST') {
      writes.push(JSON.parse(opts.body))
      return send(cup)
    }
    throw Error('Unexpected tenant call ' + url.pathname)
  })
  async function call(path, body) {
    const req = Object.assign(
      Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []),
      {
        url: '/member/host/tournaments' + path,
        method: body ? 'POST' : 'GET',
        headers: { authorization: 'Bearer qa', 'idempotency-key': 'test-key' },
      }
    )
    const res = {
      writeHead(status) {
        this.status = status
      },
      end(text) {
        this.data = JSON.parse(text)
      },
    }
    await server.handler({ origin, apiBase: 'https://tenant.test/' })(req, res)
    return res
  }
  const draft = { space_id: 'club', title: 'Cup', rounds }
  assert.equal((await call('', draft)).status, 403)
  count = 32
  assert.equal((await call('', { ...draft, rounds: [rounds[0]] })).status, 422)
  assert.equal((await call('', draft)).status, 201)
  assert.deepEqual(writes[0].rounds, [
    { no_of_groups: 1, advance_per_group: 2 },
    { no_of_groups: 1, advance_per_group: 1 },
  ])
  assert.equal((await call('/cup')).data.nextRound, 'r1')
  assert.equal((await call('/cup/rounds/r2', {})).status, 409)
  rounds[0].contest_id = 'first'
  rounds[0].state = 'active'
  assert.equal((await call('/cup')).data.nextRound, null)
  rounds[0].state = 'completed'
  assert.equal((await call('/cup')).data.nextRound, 'r2')
  owner = false
  assert.equal((await call('/cup')).data.nextRound, null)
  assert.equal((await call('/cup/rounds/r2', {})).status, 403)
  access = 'restricted'
  assert.equal((await call('/cup')).status, 403)
})

test('tournament directory, creation and bracket links survive login', async () => {
  const { returnPath } = await import('./account-routes.mjs')
  for (const path of [
    '/tournaments',
    '/tournaments/new?space=club',
    '/tournaments/space/club',
    '/tournaments/cup',
  ]) {
    assert.equal(returnPath(path), path)
    assert.equal((await request(path)).status, 200)
  }
})

test('contest discovery and details credit only the named sponsor', async (t) => {
  const { JSDOM } = await import('jsdom')
  const sponsored = {
    ...sampleContest,
    sponsor: { name: '  Club Radio  ', url: 'https://private-sponsor.invalid' },
  }
  const ordinary = {
    ...sampleContest,
    id: 'ordinary',
    sponsor: { name: ' ' },
    package_id: 'draft',
  }
  const rows = [sponsored, ordinary]
  t.mock.method(globalThis, 'fetch', async (url) => {
    const path = url.pathname
    if (path.endsWith('/home'))
      return Response.json({
        data: { sections: [{ type: 'programme', items: rows }] },
      })
    const data = path.endsWith('/highlights')
      ? rows.map((contest) => ({ contest }))
      : path.endsWith('/afrobeats')
        ? sponsored
        : path.endsWith('/ordinary')
          ? ordinary
          : path.endsWith('/' + sampleSpace.id)
            ? sampleSpace
            : path.endsWith('/contests') || path.endsWith('/by-region')
              ? rows
              : []
    return Response.json({ data })
  })
  for (const path of [
    '/contest/afrobeats',
    '/',
    '/explore?view=contests',
    '/channel/' + sampleSpace.id,
    '/channel/' + sampleSpace.id + '/contests',
    '/contest/ordinary',
  ]) {
    const res = await request(path, { apiBase: 'https://tenant.test/' })
    assert.equal(res.status, 200)
    const main = new JSDOM(res.body).window.document.querySelector(
      'main'
    ).textContent
    assert.equal(
      (main.match(/Sponsored by Club Radio/g) || []).length,
      path.endsWith('/ordinary') ? 0 : 1,
      path
    )
    assert.equal(
      (main.match(/Sponsored by/g) || []).length,
      path.endsWith('/ordinary') ? 0 : 1,
      path
    )
    assert.doesNotMatch(res.body, /private-sponsor\.invalid/)
  }
})

test('the member feed forwards the signed-in identity and its own cursor', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url.pathname, '/members/feed')
    assert.equal(url.searchParams.get('cursor'), 'member-next')
    assert.equal(init.headers.authorization, 'Bearer fan')
    return Response.json({
      data: [
        {
          id: 'notice',
          title: 'Club news',
          meta: { space: { id: 'club', access_type: 'restricted' } },
        },
      ],
      pagination: { has_next: true, next_cursor: 'more' },
    })
  })
  const res = {
    writeHead(status, headers) {
      this.status = status
      this.headers = headers
    },
    end(body) {
      this.body = body
    },
  }
  const handler = server.handler({ origin, apiBase: 'https://tenant.test' })
  const req = {
    url: '/member/feed?cursor=member-next',
    method: 'GET',
    headers: {},
  }
  await handler(req, res)
  assert.equal(res.status, 401)
  req.headers.authorization = 'Bearer fan'
  await handler(req, res)
  assert.equal(res.status, 200)
  assert.match(res.headers['Cache-Control'], /no-store/)
  const { rows, next } = JSON.parse(res.body)
  assert.equal(rows[0].path, '/channel/club')
  assert.equal(next, 'more')
})

test('selected locale reaches contest, host, and Buddy Board HTML', async () => {
  for (const path of ['/contest/afrobeats', '/host', '/buddy-boards']) {
    const html = await server.renderPage(path, origin, undefined, {
      locale: 'ar',
    })
    assert.match(html, /<html lang="ar" dir="rtl"/)
    assert.match(
      html.split('<script type="application\/json"')[0],
      /[\u0600-\u06ff]/
    )
    if (path.startsWith('/contest'))
      assert.ok(html.includes('Afrobeats Chart Predictions'))
  }
})

test('saved language takes priority across routes and authored titles keep their original text', async (t) => {
  const handler = server.handler({ origin })
  async function read(path, headers) {
    const res = {
      writeHead() {},
      end(body) {
        this.body = body
      },
    }
    await handler({ url: path, method: 'GET', headers }, res)
    return res.body
  }
  const preferences = { 'accept-language': 'nl, de;q=0.5, fr;q=0.9' }
  assert.match(await read('/host', preferences), /<html lang="fr"/)
  for (const path of ['/', '/contest/afrobeats', '/host', '/buddy-boards']) {
    const html = await read(path, { ...preferences, cookie: 'fc_locale=ar' })
    assert.match(html, /<html lang="ar" dir="rtl"/)
  }
  t.mock.method(globalThis, 'fetch', async (url) =>
    Response.json({
      data: url.pathname.includes('/contests/')
        ? { ...sampleContest, id: 'named', title: 'Log in' }
        : sampleSpace,
    })
  )
  const html = await server.renderPage(
    '/contest/named',
    origin,
    'https://tenant.invalid',
    { locale: 'fr' }
  )
  assert.match(html, /<h1>Log in<\/h1>/)
  assert.doesNotMatch(
    html.split('<script type="application\/json"')[0],
    />Contest details<\//
  )
})

test('all supported web languages provide member controls and preserve score and invitation placeholders', async () => {
  const settings = await server.renderPage('/settings/region', origin)
  const pageData = (html) =>
    JSON.parse(
      html.match(
        /<script type="application\/json" id="page-data">([^<]*)<\/script>/
      )[1]
    )
  const languages = pageData(settings).languages
  assert.ok(languages.length > 1)
  for (const { code } of languages.filter((l) => l.code !== 'en')) {
    const page = pageData(
      await server.renderPage('/host', origin, undefined, { locale: code })
    )
    assert.equal(page.locale, code)
    const { messages } = page.language
    for (const label of [
      'Copy Fan ID',
      'Header image',
      'Profile photo',
      'Community activity',
      'Contest details',
      'Host a contest',
      'Friend standings',
    ]) {
      assert.ok(messages[label]?.trim(), code + ' ' + label)
    }
    assert.match(messages['Invite {name}'], /\{name\}/)
    assert.match(messages['You scored {count} points'], /\{count\}/)
    assert.equal(page.rtl, code === 'ar')
  }
})

test('guest navigation shows public sections and a phone login on every route', async () => {
  for (const [path, section] of [
    ['/', 'home'],
    ['/play', 'play'],
    ['/contest/afrobeats', 'play'],
    ['/spaces', 'spaces'],
    ['/spaces/owned', 'spaces'],
    ['/activity', null],
    ['/settings', null],
    ['/buddy-boards', 'play'],
    ['/signup', null],
    ['/login', 'login'],
    ['/result/encore/amara', 'play'],
  ]) {
    const { status, body } = await request(path)
    assert.equal(status, 200, path)
    assert.equal((body.match(/<header\b/g) || []).length, 1, path)
    assert.ok(body.includes('class="fc-header"'), path)
    assert.match(
      body,
      /<a class="fc-brand"[^>]*>[^<]*<img[^>]*><span>Fans Contest<\/span><\/a>/,
      path
    )
    assert.ok(body.includes('Join the family'), path)
    const phone =
      body.match(/<nav class="fc-tabs"[^>]*>([\s\S]*?)<\/nav>/)?.[1] || ''
    assert.deepEqual(
      [...phone.matchAll(/data-section="(.*?)"/g)].map((m) => m[1]),
      ['home', 'spaces', 'play', 'login'],
      path
    )
    assert.doesNotMatch(
      body,
      /href="\/(?:activity|host|tournaments|buddy-boards|settings|notifications|spaces\/new)(?:[?#/][^"]*)?"/,
      path
    )
    if (!section) continue
    assert.match(
      phone,
      new RegExp(
        'data-section="' + section + '"[^>]*aria-current="(?:page|location)"'
      ),
      path
    )
  }
})

test('Spaces searches the selected region across pages and exposes public matches only', async (t) => {
  const options = { apiBase: 'https://tenant.test/' }
  const requests = []
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.pathname.endsWith('/countries'))
      return Response.json({ data: [{ code: 'GH', name: 'Ghana' }] })
    assert.equal(url.pathname, '/public/spaces/by-region')
    assert.equal(url.searchParams.get('region'), 'GH')
    requests.push(url.searchParams.get('cursor'))
    if (!url.searchParams.has('cursor'))
      return Response.json({
        data: [
          {
            ...sampleSpace,
            name: 'Hidden Record Circle',
            access_type: 'restricted',
          },
        ],
        pagination: { has_next: true, next_cursor: 'after/1' },
      })
    return Response.json({
      data: [
        { ...sampleSpace, name: 'Accra Record Circle' },
        { ...sampleSpace, id: 'other', name: 'Accra Cinema' },
      ],
    })
  })
  const result = await request(
    '/spaces?region=GH&interest=Music&q=accra',
    options
  )
  assert.equal(result.status, 200)
  assert.deepEqual(requests, [null, 'after/1'])
  assert.match(result.body, /Accra Record Circle/)
  assert.doesNotMatch(result.body, /Hidden Record Circle|Accra Cinema/)
})

test('member board requires approved membership or ownership and never returns an access code', async (t) => {
  const options = { apiBase: 'https://tenant.test/' }
  let approved = false
  t.mock.method(globalThis, 'fetch', async (url) => {
    const rows = url.pathname.endsWith('/contests')
      ? [
          { id: 'show', title: 'Listening party', space: { id: 'club' } },
          { id: 'other', title: 'Other club', space: { id: 'elsewhere' } },
        ]
      : url.pathname.endsWith('/me')
        ? { platform_identity_id: 'fan' }
        : {
            id: 'club',
            name: 'Family circle',
            access_type: 'restricted',
            access_code: 'private-invitation',
            owner: { id: 'host' },
            membership: { status: approved ? 'approved' : 'pending' },
          }
    return Response.json({ data: rows })
  })
  async function board(auth) {
    let status, body
    await server.handler({ origin, ...options })(
      {
        url: '/member/community/space/club/board',
        method: 'GET',
        headers: auth ? { authorization: 'Bearer fan' } : {},
      },
      {
        writeHead(s) {
          status = s
        },
        end(b) {
          body = b
        },
      }
    )
    return { status, body }
  }
  assert.equal((await board(false)).status, 401)
  assert.equal((await board(true)).status, 403)
  approved = true
  const result = await board(true)
  assert.equal(result.status, 200)
  assert.match(result.body, /Listening party/)
  assert.doesNotMatch(result.body, /private-invitation|Other club/)
})

test('Play can feature a public highlight when the regional directory is empty and projects only slip totals', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => {
    const path = url.pathname
    if (path.endsWith('/highlights'))
      return Response.json({
        data: [
          {
            contest: {
              ...sampleContest,
              id: 'private',
              space: { ...sampleSpace, access_type: 'restricted' },
            },
          },
          { contest: sampleContest },
        ],
      })
    if (path.endsWith('/contest-puzzles/afrobeats'))
      return Response.json({
        data: {
          events: [
            {
              name: 'First fixture',
              items: [
                {
                  configuration: { is_selected: true },
                  options: [{ text: 'Private option' }],
                },
              ],
            },
            {
              name: 'Unused fixture',
              items: [{ configuration: { is_selected: false }, options: [{}] }],
            },
          ],
        },
      })
    return Response.json({ data: [] })
  })
  const response = await request('/play', {
    apiBase: 'https://example.test/api/',
  })
  assert.match(response.body, /First fixture/)
  assert.match(response.body, /1 pick/)
  assert.doesNotMatch(response.body, /href="\/contest\/afrobeats\?view=entry"/)
  assert.doesNotMatch(
    response.body,
    /Unused fixture|Private option|contest\/private/
  )
  assert.doesNotMatch(
    (await request('/play?region=US', { apiBase: 'https://example.test/api/' }))
      .body,
    /First fixture/
  )
})

test('the site footer follows the browsing or task layout', async () => {
  for (const [path, type] of [
    ['/', 'md-footer'],
    ['/play', 'fc-compact'],
    ['/spaces', 'fc-compact'],
    ['/channel/naija-sports-fans', 'fc-compact'],
    ['/contest/afrobeats', 'fc-compact'],
    ['/result/encore/amara', 'fc-compact'],
    ['/contest/afrobeats?view=entry', null],
    ['/host/new/code-swap', null],
    ['/login', null],
    ['/settings', null],
  ]) {
    const { body } = await request(path)
    assert.deepEqual(
      [...body.matchAll(/<footer class="(md-footer|fc-compact)"/g)].map(
        (m) => m[1]
      ),
      type ? [type] : [],
      path
    )
  }
})

test('released Creative works and later gallery pages render from the public API', async (t) => {
  const apiBase = 'https://example.test/api/'
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.pathname.endsWith('/gallery')) {
      assert.equal(url.searchParams.get('cursor'), 'second')
      return Response.json({
        data: [
          { id: 'work', url: 'https://media.example/film.mp4', type: 'video' },
        ],
        pagination: { has_next: true, next_cursor: 'third' },
      })
    }
    return Response.json({
      data: {
        ...sampleContest,
        id: 'art',
        source_type: 'creative',
        state: 'judging',
      },
    })
  })
  const { body } = await request('/contest/art?galleryCursor=second', {
    apiBase,
  })
  assert.match(body, /<video src="https:\/\/media.example\/film.mp4"/)
  assert.match(body, /galleryCursor=third#showcase/)
})
