import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import test from 'node:test'
import next from 'next'

async function listen(server) {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return 'http://127.0.0.1:' + server.address().port
}

test('shared contest pages on the built website', async (t) => {
  const calls = []
  const api = createServer((req, res) => {
    calls.push({ path: req.url, cookie: req.headers.cookie, auth: req.headers.authorization })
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
    const id = req.url.split('/').pop()
    if (['missing', 'forbidden', 'offline'].includes(id)) {
      res.writeHead({ missing: 404, forbidden: 403, offline: 503 }[id]).end()
      return
    }
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({
      data: {
        id, title: 'Weekend forecasts', description: 'Pick this weekend’s results.',
        source_type: 'prediction', no_of_groups: 3, winners_per_group: 2, space: { id: 'music', name: 'Match Club', access_type: id === 'private' ? 'restricted' : 'public', access_code: 'never-render-this-code' },
        timing: { start_at: '2026-12-20T19:00:00Z' },
      },
    }))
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
  assert.match(html, /com\.fanscontest:\/\/contest\/weekend/)
  assert.match(html, /property="og:title" content="Weekend forecasts"/)
  assert.match(html, /rel="canonical" href="https:\/\/fanscontest\.com\/contest\/weekend"/)
  assert.doesNotMatch(html, /never-render-this-code/)
  assert.match(html, /How to play/)
  assert.match(html, /Winning places per group/)
  assert.match(html, /href="\/contest\/another"/)
  assert.doesNotMatch(html, /href="\/contest\/hidden"/)
  assert.deepEqual(calls, ['/public/contests/weekend', '/public/spaces/music/contests?limit=6']
    .map(path => ({ path, cookie: undefined, auth: undefined })))

  assert.match(html, /href="\/space\/music"/)
  const space = await get('/space/music')
  assert.equal(space.status, 200)
  const spaceHtml = await space.text()
  assert.match(spaceHtml, /<h1[^>]*>Match Club<\/h1>/)
  assert.match(spaceHtml, /com\.fanscontest:\/\/space\/music/)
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
  assert.equal((await get('/')).status, 200)
  assert.equal((await get('/help')).status, 200)
  for (const file of ['apple-app-site-association', 'assetlinks.json']) {
    const response = await get('/.well-known/' + file)
    assert.equal(response.status, 200)
    await response.json()
  }
})
