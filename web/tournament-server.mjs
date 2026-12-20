import { spaceAccess, valid, fail } from './space-access.mjs'

const positive = (n) => Number.isSafeInteger(n) && n > 0
const label = (text) => (typeof text === 'string' ? text.trim() : '')

async function configuration(api, id) {
  const ctx = await spaceAccess(api, id)
  if (!ctx.owner) fail(403)
  const data = await api('spaces/' + id + '/tournament-configuration')
  if (data?.space_id !== id || !Number.isInteger(data.member_count)) fail(502)
  return {
    eligible: data.can_create_tournament === true && data.member_count >= 32,
    members: data.member_count,
    minimumGroup: data.min_participants_per_group || 2,
    templates: (data.templates || []).map(({ type, rounds }) => ({
      type,
      rounds: rounds.map(({ no_of_groups, advance_per_group, label }) => ({
        no_of_groups,
        advance_per_group,
        label,
      })),
    })),
  }
}

function bracket(draft, cfg) {
  if (
    !Array.isArray(draft.rounds) ||
    draft.rounds.length < 2 ||
    !label(draft.title)
  )
    fail(422)
  let field = cfg.members
  return draft.rounds.map((r) => {
    if (
      !r ||
      !positive(r.no_of_groups) ||
      !positive(r.advance_per_group) ||
      field < cfg.minimumGroup * r.no_of_groups
    )
      fail(422)
    field = r.no_of_groups * r.advance_per_group
    return {
      no_of_groups: r.no_of_groups,
      advance_per_group: r.advance_per_group,
      ...(label(r.label) && { label: label(r.label) }),
    }
  })
}

async function detail(api, id) {
  const cup = await api('tournaments/' + id)
  if (cup?.id !== id) fail(404)
  const space = cup.space_id || cup.space?.id
  const ctx = await spaceAccess(api, space)
  if (!ctx.allowed) fail(403)
  const owner = ctx.owner && cup.creator?.id === ctx.space.owner.id
  const rounds = (cup.rounds || [])
    .map((r) => ({
      id: r.id,
      number: r.round_number,
      label: r.label,
      groups: r.no_of_groups,
      advance: r.advance_per_group,
      state: r.state,
      contest: valid(r.contest_id) ? r.contest_id : null,
    }))
    .sort((a, b) => a.number - b.number)
  const next = rounds.findIndex((r) => r.state !== 'completed')
  const candidate = rounds[next]
  const ready =
    owner &&
    ['created', 'in_progress'].includes(cup.state) &&
    candidate?.state === 'pending' &&
    !candidate.contest &&
    (candidate.number === 1 ||
      (rounds[next - 1]?.number === candidate.number - 1 &&
        rounds[next - 1].contest))
  return {
    id,
    title: cup.title,
    description: cup.description,
    state: cup.state,
    space,
    spaceName: ctx.space.name,
    owner,
    rounds,
    nextRound: ready ? candidate.id : null,
  }
}

export async function tournamentRequest({
  path,
  method,
  api,
  params,
  reply,
  body,
  write,
  config,
  key,
}) {
  const match =
    /^tournaments(?:\/(space|configuration)\/([\w-]{1,150})|\/([\w-]{1,150})(?:\/rounds\/([\w-]{1,150}))?)?$/.exec(
      path
    )
  if (!match) return reply(404)
  const [, section, space, id, roundId] = match
  if (section === 'configuration' && method === 'GET')
    return reply(200, await configuration(api, space))
  if (
    (section === 'space' && method === 'GET') ||
    (path === 'tournaments' && method === 'GET')
  ) {
    let route = 'tournaments',
      owner
    if (space) {
      const ctx = await spaceAccess(api, space)
      if (!ctx.allowed) fail(403)
      route = 'spaces/' + space + '/tournaments'
      owner = ctx.owner
    }
    const data = await api(route + '?' + params, {}, true)
    if (!Array.isArray(data?.data)) fail(502)
    const rows = data.data
      .filter(
        (c) => valid(c?.id) && (!space || (c.space_id || c.space?.id) === space)
      )
      .map(({ id, title, state }) => ({ id, title, state }))
    return reply(200, {
      rows,
      owner,
      next: data.pagination?.has_next ? data.pagination.next_cursor : null,
    })
  }
  if (path === 'tournaments' && method === 'POST') {
    const draft = await body()
    const cfg = await configuration(api, draft.space_id)
    if (!cfg.eligible) fail(403)
    const rounds = bracket(draft, cfg)
    const saved = await write('tournaments', {
      title: label(draft.title),
      description: label(draft.description),
      space_id: draft.space_id,
      rounds,
    })
    if (!valid(saved?.id)) fail(502)
    return reply(201, { id: saved.id })
  }
  if (id && !roundId && method === 'GET')
    return reply(200, await detail(api, id))
  if (roundId && method === 'POST') {
    const cup = await detail(api, id)
    if (!cup.owner) fail(403)
    if (cup.nextRound !== roundId) fail(409)
    if (!valid(key)) fail(422)
    const draft = await body()
    if (draft.source_type !== 'prediction') fail(422)
    const round = cup.rounds.find((r) => r.id === roundId)
    const fields = await config(api, {
      ...draft,
      space_id: cup.space,
      no_of_groups: round.groups,
      winners_per_group: round.advance,
      grouping_type: 'system',
    })
    const created = await write('tournaments/' + id + '/contest', fields, key)
    if (!valid(created?.id)) fail(502)
    return reply(201, { id: created.id })
  }
  return reply(405)
}
