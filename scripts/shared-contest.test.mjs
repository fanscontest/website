import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import test from 'node:test'
import next from 'next'
import { websiteEnvironment } from '../lib/website-environment.mjs'

test('public and member traffic use the selected deployment environment', () => {
  const stage = 'https://api-v2.fanscontest.dev'
  const prod = 'https://api-v2.fanscontest.com'
  assert.equal(websiteEnvironment({ NODE_ENV: 'production' }).apiBase, stage)
  assert.equal(websiteEnvironment({ FC_APP_ENV: 'production' }).apiBase, prod)
  assert.equal(websiteEnvironment({ VERCEL_ENV: 'production' }).apiBase, prod)
  assert.equal(websiteEnvironment({ FC_APP_ENV: 'staging', VERCEL_ENV: 'production' }).apiBase, stage)
  assert.deepEqual(websiteEnvironment({ VERCEL_ENV: 'preview', VERCEL_URL: 'preview.example' }), {
    apiBase: stage, origin: 'https://preview.example',
  })
  assert.throws(() => websiteEnvironment({ FC_APP_ENV: 'prodution' }), /FC_APP_ENV/)
})

async function listen(server) {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return 'http://127.0.0.1:' + server.address().port
}

test('shared contest pages on the built website', async (t) => {
  const calls = []
  const api = createServer((req, res) => {
    calls.push({ path: req.url, cookie: req.headers.cookie, auth: req.headers.authorization })
    if (req.url === '/public/countries') {
      return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ data: [] }))
    }
    if (req.url === '/public/spaces/music' || req.url === '/public/spaces/restricted') {
      const id = req.url.split('/').pop()
      return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({
        data: { id, name: id === 'music' ? 'Match Club' : 'Invisible Club', code: 'MATCH',
          access_type: id === 'music' ? 'public' : 'restricted', access_code: 'secret-space-code',
          owner: { display_name: 'Amara' }, stats: { members_count: 21 }, regions: [{ name: 'Nigeria' }] },
      }))
    }
    if (req.url === '/public/spaces/music/contests?limit=6&cursor=next') {
      return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ data: [] }))
    }
    if (req.url === '/public/spaces/music/contests?limit=6') {
      const row = { id: 'another', title: 'Sunday picks', space: { id: 'music', access_type: 'public' }, source_type: 'prediction' }
      return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({
        pagination: { next_cursor: 'next', has_next: true },
        data: [row, { ...row, id: 'weekend' }, { ...row, id: 'hidden', space: { id: 'music', access_type: 'restricted' } }],
      }))
    }
    if (req.url.startsWith('/public/contests/weekend/submission-feed?')) {
      return res.writeHead(200, { 'content-type': 'application/json' }).end(
        JSON.stringify({
          data: [
            {
              contest_id: 'weekend',
              member: { display_name: 'Ada' },
              submission_number: 7,
              group: 'B',
              submitted_at: '2026-12-20T19:00:00Z',
              answer: 'private-entry-text',
            },
            {
              contest_id: 'other',
              member: { display_name: 'Wrong contest' },
              submission_number: 8,
            },
          ],
        })
      )
    }
    const boardPath = /^\/public\/contests\/([\w-]+)\/(grouped-scoreboard|live-ranking)$/.exec(req.url)
    if (boardPath) {
      const [, id, endpoint] = boardPath
      if (id === 'pending') return res.writeHead(404).end()
      const final = id === 'graded'
      if (endpoint !== (final ? 'grouped-scoreboard' : 'live-ranking')) return res.writeHead(500).end()
      const row = (name, rank, score) => ({
        member: { display_name: name }, contest_id: id,
        result: { group_rank: rank, score, score_pct: '0', is_contest_winner: true, graded_sheet: 'do-not-share-answers' },
      })
      return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({
        data: {
          contest: { id, state: final ? 'completed' : 'started', space: { access_type: 'public', id: 'music' } },
          member_participation: { private_info: 'do-not-share-this' },
          scores_by_group: { A: [row('Bola', 2, 0), row('Ada', 1, 10)], B: [row('Kay', 1, 6)] },
        },
      }))
    }
    const id = req.url.split('/').pop()
    if (['missing', 'forbidden', 'offline'].includes(id)) {
      res.writeHead({ missing: 404, forbidden: 403, offline: 503 }[id]).end()
      return
    }
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(
      JSON.stringify({
        data: {
          id,
          state:
            id === 'graded'
              ? 'completed'
              : id === 'upcoming'
                ? 'created'
                : 'started',
          title: 'Weekend forecasts',
          description: 'Pick this weekend’s results.',
          source_type: id.startsWith('quiz-') ? 'mc' : 'prediction',
          no_of_groups: 3,
          winners_per_group: 2,
          space: {
            id: 'music',
            name: 'Match Club',
            access_type: id === 'private' ? 'restricted' : 'public',
            access_code: 'never-render-this-code',
          },
          rewards: [
            {
              awarded_to: 'contest_winners',
              reward_type: 'money',
              value: '500',
              currency: 'NGN',
            },
            {
              awarded_to: 'group_positions',
              name: 'Lucky tenth',
              reward_type: 'other',
              value: 'Lunch',
              positions: [10],
            },
          ],
          submission_zone_configuration: {
            green_zone: {
              title: 'Green Zone',
              zone_pct_description: 'first 25% to submit',
              deduction_pct: 0,
            },
            red_zone: {
              title: 'Red Zone',
              zone_pct_description: 'last 25% to submit',
              deduction_pct: 20,
            },
          },
          timing: {
            start_at: '2026-12-20T19:00:00Z',
            ...(id === 'quiz-ended' && { end_at: '2000-01-01T10:00:00Z' }),
          },
        },
      })
    )
  })
  process.env.FC_PUBLIC_API_URL = await listen(api)
  t.after(() => api.close())
  const app = next({ dev: false })
  await app.prepare()
  t.after(() => app.close())
  const server = createServer(app.getRequestHandler())
  const site = await listen(server)
  t.after(() => server.close())
  const get = path => fetch(site + path, { headers: { 'User-Agent': 'facebookexternalhit/1.1', cookie: 'local=test' } })

  const publicPage = await get('/contest/weekend')
  assert.equal(publicPage.status, 200)
  const html = await publicPage.text()
  assert.match(html, /<h1[^>]*>Weekend forecasts<\/h1>/)
  assert.match(html, /Match Club/)
  assert.match(html, /href="\/contest\/weekend\?view=entry"/)
  assert.match(html, /property="og:title" content="Weekend forecasts"/)
  assert.match(html, /rel="canonical" href="https:\/\/fanscontest\.com\/contest\/weekend"/)
  assert.doesNotMatch(html, /never-render-this-code/)
  assert.match(html, /Lucky tenth/)
  assert.match(html, /NGN 500/)
  assert.match(html, /Red Zone/)
  assert.match(html, /How to play/)
  assert.match(html, /Winning places per group/)
  assert.match(html, /href="\/contest\/another"/)
  assert.doesNotMatch(html, /href="\/contest\/hidden"/)
  assert.deepEqual(calls, ['/public/contests/weekend', '/public/spaces/music/contests?limit=6']
    .map(path => ({ path, cookie: undefined, auth: undefined })))

  assert.match(html, /href="\/space\/music"/)
  const submissions = await get('/contest/weekend/submissions')
  assert.equal(submissions.status, 200)
  const feed = await submissions.text()
  assert.match(feed, /Ada/)
  assert.doesNotMatch(feed, /private-entry-text|Wrong contest/)
  assert.equal((await get('/contest/private/submissions')).status, 404)
  assert.ok(calls.every(call=>!call.path.startsWith('/public/contests/private/submission-feed')))
  const space = await get('/space/music')
  assert.equal(space.status, 200)
  const spaceHtml = await space.text()
  assert.match(spaceHtml, /<h1[^>]*>Match Club<\/h1>/)
  assert.match(spaceHtml, /href="\/spaces\/music"/)
  assert.match(spaceHtml, /href="\/contest\/another"/)
  assert.match(spaceHtml, /href="\/space\/music\?cursor=next#contests"/)
  assert.doesNotMatch(spaceHtml, /secret-space-code|href="\/contest\/hidden"/)
  const nextPage = await get('/space/music?cursor=next')
  assert.equal(nextPage.status, 200)
  assert.match(await nextPage.text(), /No more public contests/)
  const restricted = await get('/space/restricted')
  assert.equal(restricted.status, 404)
  assert.doesNotMatch(await restricted.text(), /Invisible Club|secret-space-code/)
  assert.ok(calls.every(call => !call.path.startsWith('/public/spaces/restricted/contests')))

  for (const id of ['private', 'forbidden', 'missing']) {
    const response = await get('/contest/' + id)
    assert.equal(response.status, 404, id)
    assert.doesNotMatch(await response.text(), /Weekend forecasts|never-render-this-code/)
  }
  assert.equal((await get('/contest/offline')).status, 500)
  for (const [id, label] of [['graded', 'Final standings'], ['running', 'Provisional standings']]) {
    const response = await get('/scoreboard/' + id)
    assert.equal(response.status, 200)
    const board = await response.text()
    assert.ok(board.includes(label))
    assert.ok(board.indexOf('Ada') < board.indexOf('Bola'))
    assert.match(board, />0<\/td>/)
    assert.match(board, /B standings/)
    assert.equal(board.includes('>Winner</small>'), id === 'graded')
    assert.doesNotMatch(board, /do-not-share/)
  }
  assert.match(await (await get('/scoreboard/upcoming')).text(), /hasn’t started/)
  assert.match(await (await get('/scoreboard/pending')).text(), /haven’t been published/)
  assert.equal((await get('/scoreboard/private')).status, 404)
  assert.ok(calls.every(call => !/^\/public\/contests\/(upcoming|private)\/(grouped-scoreboard|live-ranking)/.test(call.path)))
  assert.match(await (await get('/contest/graded')).text(), /href="\/scoreboard\/graded"/)
  const appOnly = await (await get('/contest/quiz-open')).text()
  assert.match(appOnly, /com\.fanscontest:\/\/contest\/quiz-open/)
  assert.doesNotMatch(appOnly, /href="\/contest\/quiz-open\?view=entry"/)
  const ended = await (await get('/contest/quiz-ended')).text()
  assert.doesNotMatch(ended, /com\.fanscontest:\/\/contest\/quiz-ended/)
  assert.match(ended, /href="\/scoreboard\/quiz-ended"/)
  const login = await get('/login?next=%2Fchannel%2Fmusic')
  assert.equal(login.status, 200)
  const loginHtml = await login.text()
  const pageData = JSON.parse(loginHtml.match(/<script[^>]*id="page-data"[^>]*>(.*?)<\/script>/s)[1])
  assert.equal(pageData.next, '/channel/music')
  assert.equal(pageData.firebase.projectId, 'fans-contest')
  assert.ok(pageData.firebase.apiKey && pageData.firebase.appId && pageData.firebase.authDomain)
  assert.doesNotMatch(loginHtml.split('<script')[0], /This preview uses sample data/i)

  assert.equal((await get('/')).status, 200)
  assert.equal((await get('/help')).status, 200)
  for (const file of ['apple-app-site-association', 'assetlinks.json']) {
    const response = await get('/.well-known/' + file)
    assert.equal(response.status, 200)
    await response.json()
  }
})
