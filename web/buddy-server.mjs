import { tenantAPI, bodyOf } from './member-server-api.mjs'
import { fail, valid, mayReadContest } from './space-access.mjs'
const statuses = ['pending', 'accepted', 'declined']
const name = (p) =>
  p?.display_name ||
  [p?.first_name, p?.last_name].filter(Boolean).join(' ') ||
  'Fan'
function reward(r) {
  return {
    reward_type: r?.reward_type,
    value: r?.value,
    currency: r?.currency || '',
    redemption_condition: r?.redemption_condition || '',
  }
}
function board(b) {
  if (!valid(b?.id) || !valid(b.contest_id)) fail(502)
  return {
    id: b.id,
    contest: b.contest_id,
    title: b.title || 'Buddy Board',
    winners: b.no_of_winners,
    reward: reward(b.reward),
  }
}
function page(raw) {
  const p = Array.isArray(raw?.data?.data) ? raw.data : raw
  const rows = Array.isArray(p) ? p : p?.data
  if (!Array.isArray(rows)) fail(502)
  return {
    rows,
    next: p.pagination?.has_next ? p.pagination.next_cursor : null,
  }
}
async function myInvite(api, me, contestId, id) {
  let cursor
  const seen = new Set()
  do {
    const q = new URLSearchParams({ limit: '100' })
    if (cursor) q.set('cursor', cursor)
    const p = page(await api('members/buddy-board-invites?' + q, {}, true))
    const invite = p.rows.find(
      (i) =>
        i.board_id === id && i.contest_id === contestId && i.member?.id === me
    )
    if (invite) return invite
    cursor = p.next
    if (cursor && seen.has(cursor)) fail(502)
    seen.add(cursor)
  } while (cursor)
  return null
}
export async function buddyRequest(req, res, base, url) {
  function reply(status, data = {}) {
    res.writeHead(status, {
      'Cache-Control': 'private, no-store',
      'Content-Type': 'application/json',
    })
    res.end(JSON.stringify(data))
  }
  if (!req.headers?.authorization?.startsWith('Bearer ')) return reply(401)
  if (!base) return reply(503)
  const api = tenantAPI(base, req.headers.authorization),
    method = req.method
  const post = (p, data) =>
    api(p, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
  const path = url.pathname.slice('/member/boards/'.length)
  const q = new URLSearchParams({ limit: '24' })
  if (url.searchParams.get('cursor'))
    q.set('cursor', url.searchParams.get('cursor'))
  try {
    const me = (await api('members/me'))?.platform_identity_id
    if (!valid(me)) fail(403)
    if (path === 'owned' && method === 'GET') {
      const p = page(await api('buddy-boards?' + q, {}, true))
      return reply(200, {
        ...p,
        rows: p.rows.filter((b) => b.owner_id === me).map(board),
      })
    }
    if (path === 'invites' && method === 'GET') {
      const status = url.searchParams.get('status') || 'pending'
      if (!statuses.includes(status)) fail(400)
      q.set('status', status)
      const p = page(await api('members/buddy-board-invites?' + q, {}, true))
      return reply(200, {
        ...p,
        rows: p.rows
          .filter(
            (i) =>
              i.member?.id === me &&
              i.status === status &&
              valid(i.board_id) &&
              valid(i.contest_id)
          )
          .map((i) => ({
            id: i.board_id,
            contest: i.contest_id,
            title: i.board_title || 'Buddy Board',
            contestTitle: i.contest_title,
            from: name(i.invited_by),
            status: i.status,
          })),
      })
    }
    const match =
      /^contest\/([\w-]{1,150})(?:\/([\w-]{1,150})(?:\/(members|lookup|invite|accept|decline))?)?$/.exec(
        path
      )
    if (!match) return reply(404)
    const [, cid, id, action] = match
    const upstream = 'contests/' + cid + '/buddy-boards' + (id ? '/' + id : '')
    if (['accept', 'decline'].includes(action) && method === 'POST') {
      const invite = await myInvite(api, me, cid, id),
        desired = action === 'accept' ? 'accepted' : 'declined'
      if (!invite) fail(403)
      if (invite.status !== desired) {
        if (invite.status !== 'pending') fail(409)
        await post(upstream + '/invites/' + action, {})
      }
      return reply(200, { status: desired })
    }
    const contest = await api('contests/' + cid)
    if (contest?.id !== cid || !(await mayReadContest(api, contest))) fail(404)
    if (!id) {
      const eligible =
        contest.sender?.id === me ||
        valid(contest.member_participation?.participation_id) ||
        contest.member_participation?.status === 'participated'
      if (method === 'GET')
        return reply(200, { title: contest.title, eligible })
      if (method !== 'POST') return reply(405)
      if (!eligible) fail(403)
      const fields = await bodyOf(req),
        r = reward(fields.reward)
      if (
        !Number.isSafeInteger(fields.no_of_winners) ||
        fields.no_of_winners < 1 ||
        !['other', 'money', 'data', 'airtime'].includes(r.reward_type) ||
        typeof r.value !== 'string' ||
        !r.value.trim() ||
        typeof r.currency !== 'string' ||
        typeof r.redemption_condition !== 'string'
      )
        fail(422)
      const title = fields.title?.trim()
      const created = await post(upstream, {
        ...(title && { title }),
        no_of_winners: fields.no_of_winners,
        reward: r,
      })
      if (created?.contest_id !== cid || created?.owner_id !== me) fail(502)
      return reply(201, board(created))
    }
    const view = await api(upstream)
    const b = view?.buddy_board
    if (b?.id !== id || b.contest_id !== cid || !valid(b.owner_id)) fail(404)
    const owner = b.owner_id === me
    if (
      !owner &&
      (action === 'lookup' ||
        action === 'invite' ||
        (await myInvite(api, me, cid, id))?.status !== 'accepted')
    )
      fail(403)
    if (!action && method === 'GET') {
      const winners = new Set((view.winners || []).map((s) => s.member?.id))
      return reply(200, {
        ...board(b),
        contestTitle: contest.title,
        owner,
        scores: (view.scores || []).map((s) => ({
          name: name(s.member),
          rank: s.result?.global_rank,
          score: s.result?.score,
          percent: s.result?.score_pct,
          winner: winners.has(s.member?.id),
        })),
      })
    }
    if (action === 'members' && method === 'GET') {
      const p = page(await api(upstream + '/members?' + q, {}, true))
      return reply(200, {
        ...p,
        rows: p.rows.map((p) => ({ id: p.id, name: name(p), fanId: p.fan_id })),
      })
    }
    if (
      (action === 'lookup' && method === 'GET') ||
      (action === 'invite' && method === 'POST')
    ) {
      const body = method === 'POST' ? await bodyOf(req) : {},
        fanId = body.fanId ?? url.searchParams.get('fan')
      if (typeof fanId !== 'string' || !/^\d{6}$/.test(fanId)) fail(422)
      const profile = await api('members/fan/' + fanId)
      if (!valid(profile?.id) || String(profile.fan_id) !== fanId) fail(404)
      if (action === 'lookup') return reply(200, { name: name(profile), fanId })
      await post(upstream + '/members', { platform_identity_ids: [profile.id] })
      return reply(200)
    }
    return reply(405)
  } catch (e) {
    return reply(e.status || 502)
  }
}
