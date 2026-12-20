import { bodyOf, tenantAPI } from './member-server-api.mjs'
import { fail, mayReadContest, valid } from './space-access.mjs'

async function isJuror(api, id) {
  const seen = new Set()
  let cursor = ''
  do {
    const query = new URLSearchParams({ limit: '100', cursor })
    let page
    try {
      page = await api('jurors/assignments?' + query, {}, true)
    } catch (error) {
      if (error.status === 404) return false
      throw error
    }
    if (!Array.isArray(page.data)) fail(502)
    if (
      page.data.some(
        (row) => row.contest_id === id && row.status === 'confirmed'
      )
    )
      return true
    if (!page.pagination?.has_next) break
    cursor = page.pagination.next_cursor
    if (!cursor || seen.has(cursor)) fail(502)
    seen.add(cursor)
  } while (cursor)
  return false
}

export async function creativeRequest(req, res, base, url, bucket) {
  const send = (status, data = {}) => {
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Cache-Control': 'private, no-store',
    })
    res.end(JSON.stringify(data))
  }
  const route =
    /^\/member\/creative\/([\w-]{1,150})\/(entry|judge)(?:\/([\w-]{1,150}))?$/.exec(
      url.pathname
    )
  if (!route) return send(404)
  if (!req.headers.authorization?.startsWith('Bearer ')) return send(401)
  const [, id, action, entry] = route
  const api = tenantAPI(base, req.headers.authorization)
  try {
    const [contest, me] = await Promise.all([
      api('contests/' + id),
      api('members/me'),
    ])
    if (
      contest?.id !== id ||
      contest.source_type !== 'creative' ||
      !(await mayReadContest(api, contest))
    )
      return send(404)
    const actor = me?.platform_identity_id
    if (!valid(actor)) return send(502)
    const open =
      contest.state === 'started' &&
      Date.parse(contest.timing?.end_at) > Date.now()
    const own = contest.member_participation?.status === 'participated'
    if (action === 'entry' && !entry) {
      if (req.method === 'GET')
        return send(200, {
          actor,
          own,
          open,
          eligible: contest.member_participation?.can_participate === true,
          judging: contest.state === 'judging' && (await isJuror(api, id)),
        })
      if (!open) return send(409)
      if (req.method === 'DELETE') {
        await api('contests/' + id + '/entries', { method: 'DELETE' })
        return send(200)
      }
      if (req.method !== 'POST') return send(405)
      const key = req.headers['idempotency-key']
      if (!valid(key)) return send(400)
      const b = await bodyOf(req)
      if (
        !bucket ||
        !URL.canParse(b.media_url) ||
        !['image', 'video'].includes(b.media_type)
      )
        return send(422)
      const media = new URL(b.media_url)
      if (
        media.origin !== 'https://firebasestorage.googleapis.com' ||
        decodeURIComponent(media.pathname) !==
          '/v0/b/' +
            bucket +
            '/o/contest-entries/' +
            id +
            '/' +
            actor +
            '/' +
            key
      )
        return send(422)
      const payload = { media_url: media.href, media_type: b.media_type }
      const receipt = await api('submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
        body: JSON.stringify({ target: { type: 'contest', id }, payload }),
      })
      if (
        receipt?.target?.type !== 'contest' ||
        receipt.target.id !== id ||
        !['accepted', 'processed'].includes(receipt.status) ||
        !receipt.submission_number
      )
        return send(502)
      return send(201, { number: receipt.submission_number })
    }
    if (action !== 'judge') return send(404)
    if (contest.state !== 'judging' || !(await isJuror(api, id)))
      return send(403)
    if (!entry && req.method === 'GET') {
      const cursor = url.searchParams.get('cursor') || ''
      if (cursor.length > 2048) return send(400)
      const page = await api(
        'contests/' +
          id +
          '/entries?' +
          new URLSearchParams({ limit: '20', cursor }),
        {},
        true
      )
      const rows = page.data
        .filter(
          (r) =>
            r.contest_id === id &&
            valid(r.id) &&
            r.participant_id !== actor &&
            ['image', 'video'].includes(r.media_type) &&
            URL.canParse(r.media_url) &&
            new URL(r.media_url).protocol === 'https:'
        )
        .map((r) => ({ id: r.id, type: r.media_type, url: r.media_url }))
      return send(200, {
        rows,
        next: page.pagination?.has_next ? page.pagination.next_cursor : null,
      })
    }
    if (!entry || req.method !== 'PUT') return send(405)
    const { score } = await bodyOf(req)
    if (!Number.isInteger(score) || score < 1 || score > 5) return send(422)
    await api('contests/' + id + '/entries/' + entry + '/score', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ score }),
    })
    return send(200)
  } catch (e) {
    return send(e.status || 502)
  }
}
