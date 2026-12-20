import { valid, fail } from './space-access.mjs'
import {
  eventStart,
  categories,
  requiredFields,
  templateFields,
} from './event-rules.mjs'

const check = (condition, status = 422) => {
  if (!condition) fail(status)
}
const text = (v) => (typeof v === 'string' ? v.trim() : '')
const unwrap = (v) => v?.data ?? v
const list = (v) => {
  check(Array.isArray(v), 502)
  return v
}
const statesForResult = ['finished', 'result_pending', 'result_entered']
function eventSummary(e) {
  return {
    id: e.id,
    name: e.name,
    status: e.status,
    start: eventStart(e.start_time),
    approved: e.result_approved === true,
  }
}
function eventDetail(e, review) {
  const items = list(e.items).map((i) => ({
    id: i.id,
    label: i.label,
    options: (i.options || []).map((o) => o.option_text || o.option),
  }))
  const picks = (e.result?.items || []).map((i) => ({
    id: i.item_id,
    index: i.correct_option?.option_index,
  }))
  // Custom events can stay scheduled after picks close, without a provider to finish them.
  const elapsed =
    e.provider === 'fanscontest' &&
    ['scheduled', 'live'].includes(e.status) &&
    Date.parse(eventStart(e.end_time || e.start_time)) <= Date.now()
  const locked =
    e.result_approved === true ||
    ['grading_pending', 'graded', 'cancelled'].includes(e.status)
  return {
    ...eventSummary(e),
    items,
    picks,
    saved: !!e.result,
    resultStatus: e.result?.status,
    editable:
      !locked && (review || statesForResult.includes(e.status) || elapsed),
    canApprove: !!e.result && !locked,
  }
}
async function approvals(api, params) {
  const envelope = await api('events/pending-approval?' + params, {}, true)
  const page = Array.isArray(envelope.data) ? envelope : envelope.data
  return {
    rows: list(page?.data),
    next:
      page.pagination?.has_next || page.pagination?.has_more
        ? page.pagination.next_cursor || page.pagination.cursor
        : null,
  }
}
async function authorizedEvent(api, id, review) {
  if (review) {
    // Only this caller-scoped queue includes the system events the caller can review.
    const params = new URLSearchParams({ limit: '100' }),
      seen = new Set()
    for (;;) {
      const { rows, next } = await approvals(api, params)
      const event = rows.find((e) => e.id === id)
      if (event) return event
      if (!next) fail(404)
      if (seen.has(next)) fail(502)
      seen.add(next)
      params.set('cursor', next)
    }
  }
  const [e, me] = await Promise.all([
    api('user-events/' + id).then(unwrap),
    api('members/me'),
  ])
  check(e?.id === id, 404)
  check(
    valid(me?.platform_identity_id) &&
      e.provider === 'fanscontest' &&
      e.owner_id === me.platform_identity_id,
    403
  )
  return e
}
export async function ownedEvents(api) {
  const [rows, me] = await Promise.all([
    api('user-events').then(unwrap),
    api('members/me'),
  ])
  check(valid(me?.platform_identity_id), 403)
  return list(rows).filter(
    (e) =>
      e.owner_id === me.platform_identity_id && e.provider === 'fanscontest'
  )
}
async function templates(api) {
  return list(unwrap(await api('event-templates')))
    .filter((t) => valid(t.id))
    .map((t) => ({ id: t.id, name: t.name, type: t.event_type }))
}
async function createPayload(api, b) {
  check(
    typeof b.start_time === 'string' &&
      Number.isFinite(Date.parse(b.start_time))
  )
  const start_time = new Date(b.start_time).toISOString()
  if (b.template_id) {
    const t = (await templates(api)).find((t) => t.id === b.template_id)
    check(t && ['private', 'public'].includes(b.visibility))
    const configuration = {}
    for (const key of templateFields[t.type] || []) {
      const value = text(b.configuration?.[key])
      if (requiredFields.has(key)) check(value)
      if (value) configuration[key] = value
    }
    return {
      template_id: t.id,
      visibility: b.visibility,
      start_time,
      configuration,
    }
  }
  check(
    text(b.name) &&
      categories.includes(b.category) &&
      Array.isArray(b.items) &&
      b.items.length
  )
  const items = b.items.map((i, order) => {
    check(
      text(i?.question) && Array.isArray(i.options) && i.options.length >= 2
    )
    const options = i.options.map((o) => {
      check(text(o?.option) && Number.isFinite(o.points) && o.points > 0)
      return { option: o.option.trim(), points: o.points }
    })
    check(new Set(options.map((o) => o.option)).size === options.length)
    return { question: i.question.trim(), order, item_kind: 'generic', options }
  })
  return {
    name: b.name.trim(),
    category: b.category,
    description: text(b.description),
    visibility: 'private',
    start_time,
    items,
  }
}
function validatedResult(e, input) {
  check(
    Array.isArray(input.picks) &&
      input.picks.length === e.items.length &&
      e.items.length > 0
  )
  const picks = new Map(input.picks.map((i) => [i?.id, i?.index]))
  return {
    status: 'ok',
    items: e.items.map((i) => {
      const index = picks.get(i.id)
      check(
        Number.isSafeInteger(index) && index >= 0 && index < i.options.length
      )
      return { item_id: i.id, correct_option: { option_index: index } }
    }),
  }
}
function ranked(rows) {
  return (rows || []).map((r) => ({
    name: r.profile?.display_name,
    count: r.count,
  }))
}
function winners(data, reveal) {
  return Object.entries(data || {}).map(([group, rows]) => ({
    group,
    rows: list(rows).map((w) => ({
      name: w.member?.display_name,
      rank: w.rank,
      rewards: (w.earned_rewards || []).map((r) => ({
        name: r.name,
        type: r.reward_type,
        value: r.value,
        currency: r.currency,
        recipient: r.awarded_to,
      })),
      ...(reveal && {
        delivery: {
          method: w.payment_method,
          bank: w.payment_bank_name,
          account: w.payment_bank_account_number,
          phone: w.phone,
          address: w.postal_address,
          other: w.payment_other,
        },
      }),
    })),
  }))
}

export async function operationsRequest({
  path,
  url,
  method,
  api,
  reply,
  body,
  write,
  userEvents,
  params,
}) {
  const [section, id, action, extra] = path.split('/')
  if (extra !== undefined || (id !== undefined && !valid(id))) return reply(404)
  if (section === 'overview' && !id && method === 'GET') {
    const a = unwrap(await api('analytics/overview'))
    return reply(200, {
      spaces: a.channels,
      contests: a.contests,
      participants: ranked(a.top_contest_participants),
      ranked: ranked(a.top_ranked_participants),
    })
  }
  if (section === 'winners' && id && method === 'GET') {
    const [c, me] = await Promise.all([
      api('contests/' + id),
      api('members/me'),
    ])
    check(c?.id === id, 404)
    check(
      valid(me?.platform_identity_id) &&
        me.platform_identity_id === c.sender?.id,
      403
    )
    if (action === 'fee') {
      const f = await api('contests/' + id + '/payout-service-fee')
      const p = f.payment_details || {}
      return reply(200, {
        header: f.header_message,
        rows: list(f.breakdown).map((r) => ({
          label: r.label,
          amount: r.amount,
        })),
        instructions: f.instruction_text,
        additional: f.additional_text,
        bank: p.bank_name,
        account: p.account_number,
        name: p.account_name,
        reference: p.transaction_reference,
      })
    }
    if (action) return reply(404)
    const data = await api('contests/' + id + '/winners-payment-details')
    return reply(200, {
      title: c.title,
      money: c.rewards?.some(
        (r) => r.awarded_to === 'contest_winners' && r.reward_type === 'money'
      ),
      groups: winners(data, url.searchParams.get('delivery') === '1'),
    })
  }
  if (section === 'templates' && !id && method === 'GET') {
    if (!userEvents) return reply(404)
    return reply(200, { rows: await templates(api) })
  }
  const review = section === 'approvals'
  if (!review && (section !== 'my-events' || !userEvents)) return reply(404)
  if (!id) {
    if (method === 'GET') {
      if (review) {
        const p = await approvals(api, params)
        return reply(200, { ...p, rows: p.rows.map(eventSummary) })
      }
      const mine = await ownedEvents(api)
      return reply(200, { rows: mine.map(eventSummary) })
    }
    if (!review && method === 'POST') {
      const payload = await createPayload(api, await body())
      const created = unwrap(await write('user-events', payload))
      check(valid(created?.id), 502)
      return reply(201, { id: created.id })
    }
    return reply(405)
  }
  const e = await authorizedEvent(api, id, review)
  const detail = eventDetail(e, review)
  if (!action && method === 'GET') return reply(200, detail)
  if (action === 'result' && method === 'PATCH') {
    check(detail.editable, 409)
    const result = validatedResult(e, await body())
    await write('events/' + id + '/result', { result })
    return reply(200)
  }
  if (action === 'approve' && method === 'POST') {
    const expected = await body()
    check(detail.canApprove, 409)
    // Reject stale selections when the reviewer saw an older version of the saved result.
    check(
      expected.resultStatus === undefined ||
        expected.resultStatus === detail.resultStatus,
      409
    )
    check(
      Array.isArray(expected.picks) &&
        expected.picks.length === detail.picks.length &&
        detail.picks.every((p) =>
          expected.picks.some((i) => i?.id === p.id && i.index === p.index)
        ),
      409
    )
    await write('events/' + id + '/approve', {})
    return reply(200)
  }
  return reply(405)
}
