import { periods, projectStandings } from './space-lists.mjs'

// Current-account Space reads and joins go through the tenant API. Project the
// response so Space access codes and member profiles stay in the tenant API.
export async function handleMembership(
  req,
  res,
  apiBase,
  id,
  cursor,
  action,
  period
) {
  const reply = (status, value) => {
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    })
    res.end(JSON.stringify(value))
  }
  if (!apiBase) return reply(404, {})
  const methods =
    action === 'report'
      ? ['POST']
      : action || !id
        ? ['GET']
        : ['GET', 'POST', 'DELETE']
  if (!methods.includes(req.method)) return reply(405, {})
  const authorization = req.headers?.authorization
  if (!authorization?.startsWith('Bearer ')) return reply(401, {})
  const endpoint = new URL(
    id ? 'spaces/' + id : 'members/memberships',
    apiBase.replace(/\/?$/, '/')
  )
  const options = {
    headers: { authorization, accept: 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  }
  try {
    if (!id) {
      endpoint.searchParams.set('limit', '12')
      if (cursor) endpoint.searchParams.set('cursor', cursor)
    }
    const response = await fetch(endpoint, options)
    if (!response.ok) return reply(response.status, {})
    const { data, pagination } = await response.json()
    if (!id) {
      if (!Array.isArray(data)) return reply(502, {})
      const spaces = data
        .filter(
          (item) =>
            item?.status === 'approved' &&
            ['public', 'restricted'].includes(item.space?.access_type) &&
            typeof item.space.name === 'string' &&
            /^[a-zA-Z0-9_-]{1,150}$/.test(item.space.id ?? '')
        )
        .map(({ space }) => ({
          id: space.id,
          name: space.name,
          ...(space.access_type === 'restricted' && { restricted: true }),
        }))
      return reply(200, {
        spaces,
        next: pagination?.has_next ? pagination.next_cursor : null,
      })
    }
    const space = data
    if (space?.id !== id || space.access_type !== 'public')
      return reply(404, {})
    if (action === 'standings') {
      if (!Object.hasOwn(periods, period)) return reply(400, {})
      endpoint.pathname += '/standings'
      endpoint.search = new URLSearchParams({
        actor: 'member',
        window: period,
      }).toString()
      const board = await fetch(endpoint, options)
      if (!board.ok) return reply(board.status, {})
      const { data } = await board.json()
      let owner = false
      if (
        space.leaderboard_visibility === 'hidden' ||
        data.leaderboard_visibility === 'hidden'
      ) {
        const me = await fetch(
          new URL('members/me', apiBase.replace(/\/?$/, '/')),
          options
        )
        if (!me.ok) return reply(me.status, {})
        const identity = (await me.json()).data?.platform_identity_id
        owner = !!identity && identity === space.owner?.id
        if (!owner) return reply(200, { hidden: true, rows: [] })
      }
      return reply(200, projectStandings(data, true, owner))
    }
    if (action === 'context') {
      const me = await fetch(
        new URL('members/me', apiBase.replace(/\/?$/, '/')),
        options
      )
      if (!me.ok) return reply(me.status, {})
      const identity = (await me.json()).data?.platform_identity_id
      if (!identity) return reply(502, {})
      const status = space.membership?.status ?? 'none'
      if (!['none', 'pending', 'approved', 'denied'].includes(status))
        return reply(502, {})
      return reply(200, { owner: identity === space.owner?.id, status })
    }
    if (action === 'tournaments') {
      endpoint.pathname += '/tournaments'
      endpoint.searchParams.set('limit', '20')
      if (cursor) endpoint.searchParams.set('cursor', cursor)
      const response = await fetch(endpoint, options)
      if (!response.ok) return reply(response.status, {})
      const { data, pagination } = await response.json()
      if (!Array.isArray(data)) return reply(502, {})
      const tournaments = data.filter(
        (item) => item?.title && (!item.space?.id || item.space.id === id)
      )
      const ids = [
        ...new Set(
          tournaments.flatMap((item) =>
            (item.rounds ?? []).map((round) => round.contest_id)
          )
        ),
      ].filter(
        (contestId) =>
          typeof contestId === 'string' &&
          /^[a-zA-Z0-9_-]{1,150}$/.test(contestId)
      )
      const visible = new Map()
      for (let start = 0; start < ids.length; start += 6) {
        await Promise.all(
          ids.slice(start, start + 6).map(async (contestId) => {
            const url = new URL(
              'public/contests/' + contestId,
              apiBase.replace(/\/?$/, '/')
            )
            const response = await fetch(url, {
              ...options,
              headers: { accept: 'application/json' },
            })
            if ([403, 404].includes(response.status)) return
            if (!response.ok) throw Error('Contest unavailable')
            const { data: contest } = await response.json()
            if (
              contest?.id === contestId &&
              contest.space?.id === id &&
              contest.space.access_type === 'public'
            )
              visible.set(contestId, {
                sourceType: contest.source_type,
                sourceVariant: contest.source_variant,
              })
          })
        )
      }
      const rows = tournaments
        .map((item) => ({
          id: item.id,
          title: item.title,
          state: item.state,
          description: item.description,
          rounds: (item.rounds ?? [])
            .filter((round) => visible.has(round.contest_id))
            .map((round) => ({
              number: round.round_number,
              label: round.label,
              state: round.state,
              contest: round.contest_id,
              ...visible.get(round.contest_id),
            })),
        }))
        .filter((item) => item.rounds.length)
      return reply(200, {
        rows,
        next: pagination?.has_next ? pagination.next_cursor : null,
      })
    }
    if (action === 'report') {
      const chunks = []
      let bytes = 0
      for await (const chunk of req) {
        bytes += chunk.length
        if (bytes > 16384) return reply(413, {})
        chunks.push(chunk)
      }
      let fields
      try {
        fields = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      } catch {
        return reply(400, {})
      }
      if (
        !['Reward not sent', 'Abuse', 'Violation of terms'].includes(
          fields?.reason
        ) ||
        typeof fields?.comment !== 'string'
      )
        return reply(400, {})
      endpoint.pathname += '/report'
      const sent = await fetch(endpoint, {
        ...options,
        method: 'POST',
        headers: { ...options.headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: fields.reason,
          comment: fields.comment,
        }),
      })
      return reply(sent.ok ? 200 : sent.status, {})
    }
    let status = space.membership?.status ?? 'none'
    if (req.method === 'DELETE' && status === 'approved') {
      const membershipId = space.membership?.membership_id
      if (!membershipId || !/^[a-zA-Z0-9_-]{1,150}$/.test(membershipId))
        return reply(502, {})
      endpoint.pathname += '/memberships/' + membershipId
      const left = await fetch(endpoint, { ...options, method: 'DELETE' })
      if (!left.ok) return reply(left.status, {})
      status = 'none'
    }
    if (req.method === 'POST' && status === 'none') {
      endpoint.pathname += '/memberships'
      const joined = await fetch(endpoint, {
        ...options,
        method: 'POST',
        headers: { ...options.headers, 'Content-Type': 'application/json' },
        body: '{}',
      })
      if (!joined.ok) return reply(joined.status, {})
      const { data } = await joined.json()
      status = data?.status
    }
    if (!['none', 'pending', 'approved', 'denied'].includes(status))
      return reply(502, {})
    return reply(200, { status })
  } catch {
    return reply(502, {})
  }
}
