import { sponsorRequest, sponsorshipEnabled } from './sponsorship-server.mjs'
import { libraryRequest } from './library-server.mjs'
import { tournamentRequest } from './tournament-server.mjs'
import { eventStart } from './event-rules.mjs'
import { operationsRequest, ownedEvents } from './host-operations-server.mjs'
import { tenantAPI, bodyOf } from './member-server-api.mjs'
import { spaceAccess, valid, fail } from './space-access.mjs'
import {
  hostFormat,
  creativeCategories,
  isWordBoardId,
} from './hosting-formats.mjs'
import { predictionItems } from './prediction.mjs'

const requireValue = (v) => {
  if (!v) fail(422)
}
const positive = (v) => Number.isSafeInteger(v) && v > 0
const string = (v) => typeof v === 'string' && v.trim()
const date = (v) => typeof v === 'string' && Number.isFinite(Date.parse(v))
const allowedRules = [
  'everyone',
  'yet_to_win',
  'non_current_winners',
  'first_time_participants',
  'winners_only',
]
function pageOf(result, project) {
  const rows = Array.isArray(result) ? result : result?.data
  if (!Array.isArray(rows)) fail(502)
  return {
    rows: rows.map(project).filter(Boolean),
    next: result.pagination?.has_next ? result.pagination.next_cursor : null,
  }
}
function eventView(e) {
  if (!e || !string(e.es_event_id || e.provider_id) || !string(e.name))
    return null
  return {
    id: e.es_event_id || e.provider_id,
    name: e.name,
    start: eventStart(e.start_time),
    status: e.status,
    items: (e.items || [])
      .filter((i) => string(i.event_template_item_id || i.id))
      .map((i) => ({
        id: i.event_template_item_id || i.id,
        template: !!i.event_template_item_id,
        selectable: i.type === 'select' && i.options?.length >= 2,
        name: i.label || i.question || i.item_kind,
        selected: i.configuration?.is_selected === true,
        double: i.configuration?.double_up === true,
      })),
  }
}
function slipView(s) {
  if (!valid(s?.id)) return null
  return {
    id: s.id,
    name: s.name || s.events?.[0]?.name || 'Prediction slip',
    locked: s.locked === true,
    events: (s.events || []).map(eventView).filter(Boolean),
  }
}
// The tenant detail endpoint is tenant-wide. Resolve each requested slip through
// the caller's library (or the enabled curated catalog) before reading it.
async function librarySlip(api, id, curated = false) {
  const path = curated ? 'curated-slips?is_public=true' : 'prediction-slips?'
  let cursor = null
  const seen = new Set()
  do {
    const q = new URLSearchParams({ limit: '100' })
    if (cursor) q.set('cursor', cursor)
    const list = await api(path + (curated ? '&' : '') + q, {}, true)
    if (!Array.isArray(list.data)) fail(502)
    const slip = list.data.find((s) => s.id === id)
    if (slip) return slip
    cursor = list.pagination?.has_next && list.pagination.next_cursor
    if (cursor && seen.has(cursor)) fail(502)
    seen.add(cursor)
  } while (cursor)
  fail(404)
}
function rewardRows(rows, format) {
  requireValue(
    Array.isArray(rows) &&
      rows.length &&
      rows[0]?.awarded_to === 'contest_winners' &&
      (['prediction', 'guess', 'mc', 'creative'].includes(format) ||
        rows.length === 1)
  )
  return rows.map((r, i) => {
    requireValue(
      ['airtime', 'data', 'money', 'other'].includes(r.reward_type) &&
        string(r.value)
    )
    const row = {
      awarded_to: i ? 'group_positions' : 'contest_winners',
      reward_type: r.reward_type,
      value: r.value.trim(),
      currency: r.currency || '',
      redemption_condition: r.redemption_condition || '',
    }
    if (r.id) row.id = r.id
    if (i) {
      requireValue(
        r.awarded_to === 'group_positions' &&
          string(r.name) &&
          Array.isArray(r.positions) &&
          r.positions.length &&
          r.positions.every(positive) &&
          new Set(r.positions).size === r.positions.length
      )
      Object.assign(row, { name: r.name, positions: r.positions })
    }
    return row
  })
}
async function config(api, b, original) {
  const format = original?.source_type || b.source_type
  requireValue(
    hostFormat(format, original?.source_variant || b.source_variant) &&
      string(b.title) &&
      string(b.description)
  )
  let ctx
  if (!original) {
    requireValue(valid(b.space_id))
    ctx = await spaceAccess(api, b.space_id)
    if (!ctx.owner) fail(403)
  }
  const out = {
    title: b.title.trim(),
    description: b.description.trim(),
    rewards: rewardRows(b.rewards, format),
  }
  const start = b.timing?.start_at
  let end = b.timing?.end_at
  requireValue(date(start))
  if (!original) {
    requireValue(allowedRules.includes(b.rule_preset))
    Object.assign(out, {
      space_id: b.space_id,
      source_type: format,
      source_id: '',
      for_npo: false,
      rule_preset: b.rule_preset,
    })
    if (b.sponsorship_package_id) {
      requireValue(valid(b.sponsorship_package_id))
      if (!(await sponsorshipEnabled(api))) fail(403)
      out.sponsorship_package_id = b.sponsorship_package_id
    }
    if (b.allowed_regions?.length) {
      requireValue(
        !ctx.space.regions?.length && Array.isArray(b.allowed_regions)
      )
      out.allowed_regions = b.allowed_regions.map(({ type, code }) => {
        requireValue(
          ['country', 'continent'].includes(type) && /^[A-Z]{2}$/.test(code)
        )
        return { type, code }
      })
    }
  }
  if (format === 'prediction') {
    if (!original) {
      requireValue(valid(b.source_id))
      const slip = await librarySlip(api, b.source_id)
      requireValue(
        slip.events?.length &&
          slip.events.every((e) => eventStart(e.start_time))
      )
      try {
        predictionItems(slip)
      } catch {
        fail(422)
      }
      end = new Date(
        Math.min(
          ...slip.events.map((e) => Date.parse(eventStart(e.start_time)))
        )
      ).toISOString()
      Object.assign(out, {
        source_id: slip.id,
        no_of_puzzles: slip.events.length,
      })
      if (b.team_set_id) {
        requireValue(valid(b.team_set_id))
        const sets = await Promise.all([
          api('spaces/' + b.space_id + '/team-sets'),
          api('team-sets/system'),
        ])
        requireValue(sets.flat().some((t) => t?.id === b.team_set_id))
        out.team_set_id = b.team_set_id
      }
    } else if (original.source_id) {
      const slip = await api(
        'prediction-slips/' + encodeURIComponent(original.source_id)
      )
      requireValue(
        slip.events?.length &&
          slip.events.every((e) => eventStart(e.start_time)) &&
          Date.parse(end) <=
            Math.min(
              ...slip.events.map((e) => Date.parse(eventStart(e.start_time)))
            )
      )
    }
  }
  if (format !== 'checkin') {
    if (!original && format === 'mc') {
      requireValue(valid(b.source_id))
      const [sheet, me] = await Promise.all([
        api('puzzle-sheets/' + b.source_id),
        api('members/me'),
      ])
      requireValue(
        valid(me?.platform_identity_id) &&
          sheet?.owner_id === me.platform_identity_id &&
          sheet.id === b.source_id &&
          (sheet.format || 'quiz') === (b.source_variant || 'quiz') &&
          sheet.puzzles?.length
      )
      out.source_id = sheet.id
      out.no_of_puzzles = sheet.puzzles.length
      if (b.zone_advantage !== undefined) {
        requireValue(
          Number.isInteger(b.zone_advantage) &&
            b.zone_advantage >= 0 &&
            b.zone_advantage <= 3
        )
        out.zone_advantage = b.zone_advantage
      }
      if (b.source_variant) out.source_variant = b.source_variant
    }
    if (!original && format === 'guess') {
      requireValue(
        isWordBoardId(b.board_id, b.source_variant) &&
          ['word_chain', 'word_reveal'].includes(b.source_variant)
      )
      Object.assign(out, {
        board_id: b.board_id,
        source_variant: b.source_variant,
        no_of_puzzles: b.no_of_puzzles,
        submission_policy: 'final_board',
        matching_rule:
          b.source_variant === 'word_reveal' ? 'any_order' : 'by_position',
        clue_strategy: 'initial_random',
      })
    }
    if (!original && format === 'creative') {
      requireValue(creativeCategories.includes(b.category))
      const mode = b.juror_selection_mode || 'random'
      requireValue(['random', 'invited', 'hybrid'].includes(mode))
      Object.assign(out, { category: b.category, juror_selection_mode: mode })
    }
    if (!original && b.team_set_id && format !== 'prediction') {
      requireValue(valid(b.team_set_id))
      out.team_set_id = b.team_set_id
    }
    requireValue(
      positive(b.no_of_groups) &&
        positive(b.winners_per_group) &&
        ['system', 'open'].includes(b.grouping_type)
    )
    Object.assign(out, {
      no_of_groups: b.no_of_groups,
      winners_per_group: b.winners_per_group,
      grouping_type: b.no_of_groups === 1 ? 'system' : b.grouping_type,
    })
  } else {
    requireValue(Date.parse(start) > Date.now() + (original ? 0 : 15 * 60000))
    const size = original ? original.room_size : b.room_size
    const winners =
      original && !size ? original.winners_per_group : size * b.winning_rooms
    requireValue(
      positive(winners) &&
        ((original && !size) ||
          (positive(size) && size >= 2 && positive(b.winning_rooms)))
    )
    Object.assign(out, {
      no_of_groups: 1,
      winners_per_group: winners,
      grouping_type: 'system',
    })
    if (!original) {
      requireValue(['visible', 'hidden'].includes(b.room_visibility))
      Object.assign(out, {
        room_size: size,
        room_visibility: b.room_visibility,
      })
      if (b.enrollment_timing) {
        const { start_at, end_at } = b.enrollment_timing
        requireValue(
          date(start_at) &&
            date(end_at) &&
            Date.parse(start_at) < Date.parse(end_at) &&
            Date.parse(end_at) <= Date.parse(start) &&
            Date.parse(end_at) > Date.now()
        )
        out.enrollment_timing = { start_at, end_at }
      }
    }
  }
  requireValue(
    date(end) && Date.parse(end) > Math.max(Date.parse(start), Date.now())
  )
  out.timing = { start_at: start, end_at: end }
  return out
}

function summary(c) {
  return {
    id: c.id,
    title: c.title,
    state: c.state,
    source_type: c.source_type,
    source_variant: c.source_variant,
    space: c.space?.name,
  }
}
async function ownedContest(api, id) {
  const [c, me] = await Promise.all([api('contests/' + id), api('members/me')])
  if (c?.id !== id || !hostFormat(c.source_type, c.source_variant)) fail(404)
  if (
    !valid(me?.platform_identity_id) ||
    me.platform_identity_id !== c.sender?.id
  )
    fail(403)
  return c
}
export async function hostRequest(req, res, base, url, curated, userEvents) {
  const reply = (status, data = {}) => {
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Cache-Control': 'private, no-store',
    })
    res.end(JSON.stringify(data))
  }
  if (!req.headers?.authorization?.startsWith('Bearer ')) return reply(401)
  if (!base) return reply(503)
  const path = url.pathname.slice('/member/host/'.length)
  const match =
    /^(contests|slips)\/([\w-]{1,150})(?:\/(rooms|clone|invite-juror|force-proceed))?$/.exec(
      path
    )
  const api = tenantAPI(base, req.headers.authorization)
  const method = req.method
  const params = new URLSearchParams({ limit: '24' })
  const cursor = url.searchParams.get('cursor')
  if (cursor) params.set('cursor', cursor)
  const write = (route, b, key) =>
    api(route, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(key && { 'Idempotency-Key': key }),
      },
      body: b && JSON.stringify(b),
    })
  try {
    if (path.startsWith('sponsoring/'))
      return reply(
        200,
        await sponsorRequest(req, api, path.slice('sponsoring/'.length), url)
      )
    if (/^tournaments(?:\/|$)/.test(path))
      return await tournamentRequest({
        path,
        method,
        api,
        params,
        reply,
        body: () => bodyOf(req),
        write,
        config,
        key: req.headers['idempotency-key'],
      })
    if (
      /^(overview|templates|my-events|approvals|winners)(?:\/|$)/.test(path)
    ) {
      return await operationsRequest({
        path,
        url,
        method,
        api,
        reply,
        body: () => bodyOf(req),
        write,
        userEvents,
        params,
      })
    }
    if (path.startsWith('jury/')) {
      const action =
        /^jury\/invitations\/([\w-]{1,150})\/(accept|decline)$/.exec(path)
      if (action && method === 'POST') {
        await write('jurors/invitations/' + action[1] + '/' + action[2], {})
        return reply(200, {})
      }
      if (path === 'jury/opt-in' && method === 'POST') {
        const { categories } = await bodyOf(req)
        requireValue(
          Array.isArray(categories) &&
            categories.length &&
            categories.every((c) => creativeCategories.includes(c))
        )
        await write('jurors/opt-in', { categories })
        return reply(200, {})
      }
      if (
        method !== 'GET' ||
        !['jury/invitations', 'jury/assignments'].includes(path)
      )
        return reply(404)
      let page
      try {
        page = await api(
          path.replace('jury/', 'jurors/') + '?' + params,
          {},
          true
        )
      } catch (e) {
        if (e.status === 404 && path === 'jury/assignments')
          return reply(200, { rows: [], next: null })
        throw e
      }
      return reply(
        200,
        pageOf(
          page,
          (row) =>
            valid(row.id) &&
            valid(row.contest_id) && {
              id: row.id,
              contest: row.contest_id,
              status: row.status,
            }
        )
      )
    }
    if (path.startsWith('library/'))
      return reply(200, await libraryRequest(req, api, path))
    if (path === 'suggest-board' && method === 'POST') {
      const { brief, kind } = await bodyOf(req)
      return reply(
        200,
        await api('answer-boards/suggestions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          timeoutMs: 100000,
          body: JSON.stringify({ brief, kind }),
        })
      )
    }
    if (path === 'board-review' && method === 'GET') {
      const kind = url.searchParams.get('kind') || 'word_chain',
        status = url.searchParams.get('status') || 'pending_review'
      requireValue(
        ['word_chain', 'word_reveal'].includes(kind) &&
          ['pending_review', 'approved', 'rejected'].includes(status)
      )
      const probe = url.searchParams.get('access') === '1'
      const query = new URLSearchParams({
        kind,
        status,
        limit: probe ? '1' : '20',
      })
      if (cursor) query.set('after', cursor)
      const rows = await api('admin/answer-boards?' + query)
      if (!Array.isArray(rows)) fail(502)
      if (probe) return reply(200, { access: true })
      return reply(200, {
        rows: rows.map((b) => ({
          id: b.id,
          title: b.prompt,
          answers: b.answers?.map((a) => a.text),
          status: b.review_status,
          language: b.language,
          difficulty: b.difficulty,
          topics: b.topics,
        })),
        next: rows.length === 20 ? rows.at(-1).id : null,
      })
    }
    if (path.startsWith('board-review/') && method === 'PUT') {
      const id = path.slice('board-review/'.length),
        { status } = await bodyOf(req)
      requireValue(
        isWordBoardId(id) && ['approved', 'rejected'].includes(status)
      )
      await write('admin/answer-boards/' + encodeURIComponent(id) + '/review', {
        status,
      })
      return reply(200, {})
    }
    if (path === 'topics' && method === 'GET') {
      const format = url.searchParams.get('format'),
        topic = (url.searchParams.get('q') || '').trim()
      requireValue(['quiz', 'moment'].includes(format) && topic.length <= 120)
      const query = new URLSearchParams({ format, topic })
      const rows = await api(
        (topic ? 'puzzles/search-puzzle-bank?' : 'puzzles/categories?') + query
      )
      if (!Array.isArray(rows)) fail(502)
      const topics = new Map()
      for (const row of rows) {
        const keyword = topic ? row.category?.[0] : row.keyword
        if (string(keyword))
          topics.set(keyword, {
            keyword,
            title: topic ? keyword : row.topic || keyword,
          })
      }
      return reply(200, { rows: [...topics.values()] })
    }
    if (path === 'topic-size' && method === 'GET') {
      const format = url.searchParams.get('format'),
        topic = url.searchParams.get('topic')
      requireValue(
        ['quiz', 'moment'].includes(format) &&
          string(topic) &&
          topic.length <= 120
      )
      const result = await api(
        'puzzles/get-topic-configuration?' +
          new URLSearchParams({ topic, format })
      )
      const max =
        result?.difficulty_settings?.find((s) => s.difficulty === 'average')
          ?.max_no_of_questions ??
        result?.difficulty_settings?.[0]?.max_no_of_questions
      return reply(200, { count: positive(max) ? max : 0 })
    }
    if (path === 'prepare-sheet' && method === 'POST') {
      const { format, topic, count, sheet } = await bodyOf(req)
      requireValue(
        ['quiz', 'moment'].includes(format) &&
          positive(count) &&
          count <= 200 &&
          (sheet
            ? valid(sheet) && !topic
            : string(topic) && topic.length <= 120)
      )
      const prepared = sheet
        ? await write('puzzle-sheets/adhoc-user-sheet', {
            puzzle_sheet_id: sheet,
            no_of_questions: count,
          })
        : await write('puzzle-sheets/adhoc-community-sheet', {
            topic,
            format,
            no_of_questions: count,
            difficulty: 'average',
          })
      if (!valid(prepared?.id)) fail(502)
      // Core returns only the new sheet header on creation.
      const saved = await api('puzzle-sheets/' + prepared.id)
      if (saved?.id !== prepared.id || !positive(saved.puzzles?.length))
        fail(502)
      return reply(200, {
        id: saved.id,
        title: saved.name || topic,
        count: saved.puzzles.length,
      })
    }
    if (path === 'sources' && method === 'GET') {
      const format = url.searchParams.get('format'),
        library = url.searchParams.get('library')
      const cursor = url.searchParams.get('cursor') || ''
      requireValue(cursor.length <= 2048)
      if (['quiz', 'moment'].includes(format)) {
        const q = new URLSearchParams({ format, cursor, limit: '30' })
        const me = await api('members/me')
        return reply(
          200,
          pageOf(
            await api('puzzle-sheets?' + q, {}, true),
            (s) =>
              valid(s.id) &&
              valid(me?.platform_identity_id) &&
              s.owner_id === me.platform_identity_id && {
                id: s.id,
                title: s.name,
                count: s.puzzles?.length,
              }
          )
        )
      }
      requireValue(
        ['word_chain', 'word_reveal'].includes(format) &&
          ['mine', 'community'].includes(library)
      )
      const q = new URLSearchParams({ kind: format, limit: '30' })
      if (cursor) q.set('after', cursor)
      const list = await api(
        'answer-boards' +
          (library === 'community' ? '/community' : '') +
          '?' +
          q
      )
      if (!Array.isArray(list)) fail(502)
      const rows = list
        .filter((b) => isWordBoardId(b.id, format) && b.kind === format)
        .map((b) => ({
          id: b.id,
          title: b.prompt,
          count: b.answer_count || b.answers?.length,
        }))
      return reply(200, {
        rows,
        next: list.length === 30 ? list.at(-1)?.id : null,
      })
    }
    if (path === 'own-slip-events' && method === 'GET') {
      if (!userEvents) return reply(404)
      const rows = (await ownedEvents(api)).flatMap((e) => {
        const event = eventView(e)
        return event ? [{ ...event, record: e.id }] : []
      })
      return reply(200, { rows })
    }
    if (match?.[1] === 'contests') {
      const c = await ownedContest(api, match[2])
      if (
        match[3] === 'rooms' &&
        method === 'GET' &&
        c.source_type === 'checkin'
      ) {
        const after = Number(url.searchParams.get('after') || 0)
        requireValue(Number.isSafeInteger(after) && after >= 0)
        const raw = await api(path + '?after=' + after + '&limit=24', {}, true)
        const result = Array.isArray(raw.data) ? raw : raw.data
        if (!Array.isArray(result?.data)) fail(502)
        const rows = result.data.map((r) => ({
          number: r.room_number,
          confirmed: r.confirmed,
          members: (r.members || []).map((m) => ({
            name: m.display_name,
            checked: m.checked_in === true,
          })),
        }))
        return reply(200, {
          rows,
          next:
            rows.length === 24 && result.pagination?.after > after
              ? result.pagination.after
              : null,
        })
      }
      const canInviteJurors =
        c.source_type === 'creative' &&
        ['created', 'started', 'awaiting_approval'].includes(c.state) &&
        ['invited', 'hybrid'].includes(c.juror_selection_mode)
      if (match[3] === 'invite-juror' && method === 'POST') {
        if (!canInviteJurors) return reply(409)
        const { fan } = await bodyOf(req)
        requireValue(typeof fan === 'string' && /^\d{6}$/.test(fan))
        await write('contests/' + c.id + '/jurors/invite/' + fan, {})
        return reply(200, {})
      }
      if (match[3] === 'force-proceed' && method === 'POST') {
        if (c.source_type !== 'creative' || c.state !== 'paused')
          return reply(409)
        await write('contests/' + c.id + '/force-proceed', {})
        return reply(200, {})
      }
      if (match[3]) return reply(404)
      const editable =
        c.state === 'created' && Date.parse(c.timing?.start_at) > Date.now()
      if (method === 'GET')
        return reply(200, {
          ...summary(c),
          canInviteJurors,
          editable,
          description: c.description,
          timing: c.timing,
          enrollment: c.enrollment_timing,
          room_size: c.room_size,
          room_visibility: c.room_visibility,
          no_of_groups: c.no_of_groups,
          winners_per_group: c.winners_per_group,
          grouping_type: c.grouping_type,
          rewards: (c.rewards || []).map(
            ({
              id,
              name,
              awarded_to,
              positions,
              reward_type,
              value,
              currency,
              redemption_condition,
            }) => ({
              id,
              name,
              awarded_to,
              positions,
              reward_type,
              value,
              currency,
              redemption_condition,
            })
          ),
        })
      if (!['PATCH', 'DELETE'].includes(method)) return reply(405)
      if (!editable) return reply(409)
      const b = await bodyOf(req)
      if (method === 'DELETE') {
        requireValue(b.confirm === true)
        await write(path)
        return reply(200)
      }
      await write(path, await config(api, b, c))
      return reply(200, { id: c.id })
    }
    if (path === 'contests' && method === 'POST') {
      const key = req.headers['idempotency-key']
      requireValue(valid(key))
      const b = await bodyOf(req)
      const created = await write(path, await config(api, b), key)
      if (!valid(created?.id)) fail(502)
      return reply(201, { id: created.id })
    }
    if (path === 'contests' && method === 'GET') {
      const me = await api('members/me')
      if (!valid(me?.platform_identity_id)) fail(502)
      return reply(
        200,
        pageOf(
          await api('contests?' + params, {}, true),
          (c) =>
            c.sender?.id === me.platform_identity_id &&
            valid(c.id) &&
            summary(c)
        )
      )
    }
    if (path === 'teams' && method === 'GET') {
      const id = url.searchParams.get('space')
      const ctx = await spaceAccess(api, id)
      if (!ctx.owner) fail(403)
      const lists =
        url.searchParams.get('format') === 'checkin'
          ? []
          : await Promise.all([
              api('spaces/' + id + '/team-sets'),
              api('team-sets/system'),
            ])
      return reply(200, {
        rows: lists
          .flat()
          .filter((t) => valid(t?.id))
          .map((t) => ({ id: t.id, name: t.name })),
        spaceName: ctx.space.name,
        worldwide: !ctx.space.regions?.length,
      })
    }
    if (path === 'events' && method === 'GET') {
      params.set('size', '50')
      params.set('date_from', new Date().toISOString().slice(0, 10))
      for (const field of ['q', 'date_from', 'date_to'])
        if (url.searchParams.get(field))
          params.set(field, url.searchParams.get(field))
      return reply(
        200,
        pageOf(await api('events/search?' + params, {}, true), eventView)
      )
    }
    if (path === 'highlights' && method === 'GET') {
      const data = await api('event-highlights')
      return reply(200, {
        rows: (data?.items || [])
          .filter((i) => i.target?.kind === 'prediction_event')
          .map((i) => eventView(i.event))
          .filter(Boolean),
      })
    }
    if (path === 'curated' && !curated) return reply(404)
    if (['slips', 'curated'].includes(path) && method === 'GET') {
      const src =
        path === 'slips' ? 'prediction-slips?' : 'curated-slips?is_public=true&'
      return reply(200, pageOf(await api(src + params, {}, true), slipView))
    }
    if (match?.[1] === 'slips') {
      const fromCurated = url.searchParams.get('catalog') === 'curated'
      if (fromCurated && !curated) return reply(404)
      const s = await librarySlip(api, match[2], fromCurated)
      if (method === 'GET' && !match[3]) return reply(200, slipView(s))
      if (method === 'POST' && match[3] === 'clone') {
        const cloned = await write('prediction-slips/' + s.id + '/clone', {})
        if (!valid(cloned?.id)) fail(502)
        return reply(201, slipView(cloned))
      }
      if (method !== 'PUT' || match[3]) return reply(405)
      if (s.locked || fromCurated) return reply(403)
    }
    if (
      (method === 'POST' && path === 'slips') ||
      (method === 'PUT' && match?.[1] === 'slips')
    ) {
      const b = await bodyOf(req)
      requireValue(string(b.name) && Array.isArray(b.events) && b.events.length)
      const events = b.events.map((e) => {
        requireValue(
          string(e.es_event_id) && Array.isArray(e.items) && e.items.length
        )
        return {
          es_event_id: e.es_event_id,
          items: e.items.map((i) => {
            const field = i.event_template_item_id
              ? 'event_template_item_id'
              : 'item_id'
            requireValue(string(i[field]))
            return {
              [field]: i[field],
              configuration: { double_up: i.configuration?.double_up === true },
            }
          }),
        }
      })
      const saved = await write(
        'prediction-slips' + (match ? '/' + match[2] : ''),
        { events, name: b.name.trim() }
      )
      if (!valid(saved?.id)) fail(502)
      return reply(method === 'POST' ? 201 : 200, slipView(saved))
    }
    return reply(405)
  } catch (err) {
    return reply(err.status || 502)
  }
}
