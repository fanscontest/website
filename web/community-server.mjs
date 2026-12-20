import { browserLocale } from './settings-copy.mjs'
import { tenantAPI } from './member-server-api.mjs'
import { contestSponsorName, projectStandings } from './space-lists.mjs'
import { contestPageData } from './data.mjs'

import { spaceAccess, valid, fail } from './space-access.mjs'
const text = (value) => typeof value === 'string' && value.trim()
const methods = {
  detail: ['GET'],
  board: ['GET'],
  create: ['POST'],
  defaults: ['GET'],
  owned: ['GET'],
  blocks: ['GET', 'DELETE'],
  join: ['POST'],
  leave: ['DELETE'],
  edit: ['PUT'],
  delete: ['DELETE'],
  members: ['GET'],
  contests: ['GET'],
  standings: ['GET'],
  teams: ['GET', 'POST', 'PUT'],
  block: ['POST'],
  contest: ['GET'],
}

async function input(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += Buffer.byteLength(chunk)
    if (size > 65536) fail(413)
    chunks.push(Buffer.from(chunk))
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString())
    if (data && typeof data === 'object' && !Array.isArray(data)) return data
  } catch {}
  fail(400)
}

function detail({ space, owner, status, allowed }) {
  if (!allowed)
    return {
      locked: true,
      status: ['none', 'pending', 'denied'].includes(status)
        ? status
        : 'denied',
    }
  return {
    name: space.name,
    owner,
    status,
    access: space.access_type,
    host: space.owner.display_name,
    header:
      typeof space.header_image_url === 'string' &&
      space.header_image_url.startsWith('https://')
        ? space.header_image_url
        : undefined,
    worldwide: !space.regions?.length,
    regions: (space.regions || []).map((r) => r.name || r.code),
    fan: space.is_fan_space === true,
    size: space.size,
    visibility: space.leaderboard_visibility || 'visible',
    ...(owner &&
      space.access_type === 'restricted' && { invite: space.access_code }),
  }
}

function list(envelope, project) {
  if (!Array.isArray(envelope?.data)) fail(502)
  return {
    rows: envelope.data.map(project).filter(Boolean),
    next: envelope.pagination?.has_next
      ? envelope.pagination.next_cursor
      : null,
  }
}

function teamSet(row) {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    tags: row.tags,
    teams: (row.teams || []).map((team) => ({
      name: team.name,
      icon_url: team.icon_url,
    })),
  }
}

export async function communityRequest(req, res, base, action, id, url) {
  const reply = (status, data = {}) => {
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Cache-Control': 'private, no-store',
    })
    res.end(JSON.stringify(data))
  }
  if (!methods[action]?.includes(req.method)) return reply(405)
  if (!req.headers?.authorization?.startsWith('Bearer ')) return reply(401)
  if (!base) return reply(503)
  const api = tenantAPI(base, req.headers.authorization)
  const write = (path, data, key) =>
    api(path, {
      method: req.method,
      headers: {
        'Content-Type': 'application/json',
        ...(key && { 'Idempotency-Key': key }),
      },
      body: data && JSON.stringify(data),
    })
  const params = new URLSearchParams({ limit: '30' })
  if (url.searchParams.get('cursor'))
    params.set('cursor', url.searchParams.get('cursor'))
  try {
    if (action === 'blocks') {
      if (req.method === 'DELETE') {
        const target = url.searchParams.get('target')
        if (!valid(target)) fail(400)
        await write('members/block/' + target)
        return reply(200)
      }
      return reply(
        200,
        list(
          await api('members/block?' + params, {}, true),
          (r) =>
            valid(r.blocked?.id) && {
              id: r.blocked.id,
              name: r.blocked.display_name,
              space: r.space?.name,
            }
        )
      )
    }
    if (action === 'owned') {
      const me = await api('members/me')
      if (!valid(me?.platform_identity_id)) fail(502)
      return reply(
        200,
        list(
          await api('spaces?' + params, {}, true),
          (r) =>
            valid(r.id) &&
            r.owner?.id === me.platform_identity_id &&
            ['public', 'restricted'].includes(r.access_type) && {
              id: r.id,
              name: r.name,
            }
        )
      )
    }
    if (['defaults', 'create'].includes(action)) {
      const me = await api('members/me')
      if (!valid(me?.platform_identity_id)) fail(502)
      if (action === 'defaults') return reply(200, { country: me.country_code })
      const body = await input(req)
      const key = req.headers['idempotency-key']
      if (
        !valid(key) ||
        !text(body.name) ||
        !text(body.access_code) ||
        !Number.isInteger(body.size) ||
        body.size < 2 ||
        body.size > 1000 ||
        typeof body.fan !== 'boolean' ||
        typeof body.worldwide !== 'boolean' ||
        (!body.worldwide && !/^[A-Z]{2}$/.test(me.country_code))
      )
        fail(400)
      const created = await write(
        'spaces',
        {
          name: body.name.trim(),
          size: body.size,
          access_type: 'restricted',
          access_code: body.access_code,
          is_fan_space: body.fan,
          header_image_url: me.header_image_url || '',
          regions: body.worldwide
            ? []
            : [{ code: me.country_code, type: 'country' }],
        },
        key
      )
      if (!valid(created?.id)) fail(502)
      return reply(201, { id: created.id })
    }
    if (action === 'contest') {
      const contest = await api('contests/' + id)
      if (contest?.id !== id || contest.space?.access_type !== 'restricted')
        fail(404)
      const ctx = await spaceAccess(api, contest.space.id)
      if (ctx.space.access_type !== 'restricted') fail(404)
      if (!ctx.allowed)
        return reply(200, {
          locked: true,
          spaceId: ctx.space.id,
          status: detail(ctx).status,
        })
      return reply(
        200,
        contestPageData(
          contest,
          { id: ctx.space.id, name: ctx.space.name },
          false,
          browserLocale(req.headers)
        )
      )
    }
    const ctx = await spaceAccess(api, id)
    const { space, owner, status, allowed } = ctx
    const path = 'spaces/' + id
    if (action === 'board') {
      if (!owner && status !== 'approved') fail(403)
      const feed = await api(path + '/contests?limit=4', {}, true)
      const contests = list(
        feed,
        (c) =>
          valid(c.id) &&
          text(c.title) &&
          (!c.space || c.space.id === id) && {
            id: c.id,
            name: c.title,
            sourceType: c.source_type,
            sourceVariant: c.source_variant,
            state: c.state,
            start: c.timing?.start_at,
          }
      ).rows
      return reply(200, {
        space: {
          id,
          name: space.name,
          owner: space.owner.display_name,
          restricted: space.access_type === 'restricted',
          image:
            typeof space.header_image_url === 'string' &&
            space.header_image_url.startsWith('https://')
              ? space.header_image_url
              : undefined,
          regions: (space.regions || [])
            .map((r) => r.name || r.code)
            .filter(Boolean),
          hosting: owner,
        },
        contests,
      })
    }
    if (action === 'detail') return reply(200, detail(ctx))
    if (action === 'join') {
      if (owner || status === 'approved')
        return reply(200, { status: 'approved' })
      if (status !== 'none') fail(403)
      const body = await input(req)
      if (space.access_type === 'restricted' && !text(body.access_code))
        fail(400)
      const joined = await write(
        path + '/memberships',
        space.access_type === 'restricted'
          ? { access_code: body.access_code }
          : {}
      )
      if (!['approved', 'pending', 'denied'].includes(joined?.status)) fail(502)
      return reply(200, { status: joined.status })
    }
    if (!allowed) fail(403)
    if (action === 'leave') {
      if (
        owner ||
        status !== 'approved' ||
        !valid(space.membership?.membership_id)
      )
        fail(403)
      await write(path + '/memberships/' + space.membership.membership_id)
      return reply(200)
    }
    if (action === 'members' || action === 'contests') {
      const members = action === 'members'
      const result = await api(
        path + '/' + (members ? 'memberships' : 'contests') + '?' + params,
        {},
        true
      )
      return reply(
        200,
        list(result, (r) =>
          members
            ? valid(r.member?.id) &&
              (!r.status || r.status === 'approved') && {
                id: r.member.id,
                name: r.member.display_name,
                host: r.member.id === space.owner.id,
              }
            : valid(r.id) &&
              (!r.space || r.space.id === id) && {
                id: r.id,
                name: r.title,
                sponsorName: contestSponsorName(r),
              }
        )
      )
    }
    if (action === 'standings') {
      const period = url.searchParams.get('window') || 'lifetime'
      if (!['week', 'month', 'lifetime'].includes(period)) fail(400)
      if (!owner && space.leaderboard_visibility === 'hidden')
        return reply(200, { hidden: true, rows: [] })
      return reply(
        200,
        projectStandings(
          await api(path + '/standings?actor=member&window=' + period),
          true,
          owner
        )
      )
    }
    if (action === 'teams' && !owner) fail(403)
    if (action === 'teams' && req.method === 'GET') {
      const rows = await api(path + '/team-sets')
      if (!Array.isArray(rows)) fail(502)
      return reply(200, {
        rows: rows
          .filter((r) => valid(r.id) && (!r.space_id || r.space_id === id))
          .map(teamSet),
      })
    }
    if (!owner) fail(403)
    const body = await input(req)
    if (action === 'edit') {
      if (
        !text(body.name) ||
        typeof body.fan !== 'boolean' ||
        typeof body.worldwide !== 'boolean' ||
        !['hidden', 'visible'].includes(body.visibility) ||
        (!body.worldwide && !space.regions?.length)
      )
        fail(400)
      if (body.header !== undefined) {
        let uploaded
        try {
          uploaded = new URL(body.header)
        } catch {
          fail(400)
        }
        if (
          uploaded.origin !== 'https://firebasestorage.googleapis.com' ||
          !uploaded.pathname.endsWith(
            '/o/' + encodeURIComponent('header-image/channel/' + id)
          )
        )
          fail(400)
      }
      await write(path, {
        name: body.name.trim(),
        size: space.size,
        access_type: space.access_type,
        is_fan_space: body.fan,
        leaderboard_visibility: body.visibility,
        header_image_url: body.header ?? space.header_image_url ?? '',
        ...(body.worldwide && { regions: [] }),
        ...(space.expires_at && { expires_at: space.expires_at }),
      })
    } else if (action === 'delete') {
      if (body.confirm !== true) fail(400)
      await write(path)
    } else if (action === 'block') {
      if (
        !valid(body.target) ||
        body.target === space.owner.id ||
        !['space', 'all'].includes(body.scope)
      )
        fail(400)
      await write('members/block', {
        platform_identity_id: body.target,
        ...(body.scope === 'space' && { space_id: id }),
      })
    } else if (action === 'teams') {
      if (
        !text(body.name) ||
        !Array.isArray(body.teams) ||
        !body.teams.length ||
        body.teams.some((t) => !text(t?.name))
      )
        fail(400)
      const editing = req.method === 'PUT'
      if (editing && !valid(body.id)) fail(400)
      await write(path + '/team-sets' + (editing ? '/' + body.id : ''), {
        name: body.name.trim(),
        category: body.category,
        tags: body.tags,
        teams: body.teams.map((t) => ({
          name: t.name.trim(),
          icon_url: t.icon_url,
        })),
      })
    }
    return reply(200)
  } catch (err) {
    return reply(err.status || 502)
  }
}
