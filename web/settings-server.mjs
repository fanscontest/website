import { boardHref } from './buddy-routes.mjs'
import { tenantAPI } from './member-server-api.mjs'
import { activityHref } from './activity-path.mjs'
const profileFields = [
  'display_name',
  'first_name',
  'last_name',
  'company',
  'phone',
]
const rewardFields = [
  'payment_method',
  'payment_bank_name',
  'payment_bank_account_number',
  'payment_other',
  'postal_address',
]
const pick = (record, fields) =>
  Object.fromEntries(
    fields.map((k) => [k, typeof record?.[k] === 'string' ? record[k] : ''])
  )
const validId = (id) => typeof id === 'string' && /^[\w-]{1,150}$/.test(id)
const methods = {
  profile: ['GET', 'PUT'],
  image: ['PUT'],
  region: ['GET', 'PUT'],
  rewards: ['GET', 'PUT'],
  preferences: ['GET', 'PUT'],
  'browser-push': ['POST'],
  navigation: ['GET'],
  inbox: ['GET'],
  message: ['GET'],
  read: ['PUT'],
  delete: ['POST'],
}
const bad = () => Object.assign(Error('Invalid settings'), { status: 400 })
async function fields(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += Buffer.byteLength(chunk)
    if (size > 65536) throw bad()
    chunks.push(Buffer.from(chunk))
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString())
  } catch {
    throw bad()
  }
}
function destination(payload = {}) {
  if (!payload) return null
  const { type, id } = payload
  if (type === 'buddy-board-invite-received') return '/buddy-boards/invites'
  if (
    ['buddy-board-invite-accepted', 'buddy-board-invite-declined'].includes(
      type
    ) &&
    validId(payload.contest_id) &&
    validId(payload.board_id)
  )
    return boardHref(payload.contest_id, payload.board_id)
  if (validId(id)) {
    if (type === 'channel-participation-result')
      return activityHref('results', id)
    if (
      [
        'contest-starting-soon',
        'contest-ending-soon',
        'schedule-reminder',
      ].includes(type)
    )
      return '/contest/' + id
    if (type === 'channel-new-subscription') return '/channel/' + id
  }
  if (
    ['juror-invitation-accepted', 'juror-invitation-declined'].includes(type) &&
    validId(payload.contest_id)
  )
    return '/contest/' + payload.contest_id
  if (type === 'campaign' && typeof payload.url === 'string') {
    try {
      const u = new URL(payload.url)
      if (u.protocol === 'https:' && !u.username && !u.password) return u.href
    } catch {}
  }
  return null
}
function message(row) {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    date: row.date,
    read: row.read === true,
    href: destination(row.payload),
  }
}

export async function settingsRequest(req, res, base, view, id, storageBucket) {
  const reply = (status, data = {}) => {
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Cache-Control': 'private, no-store',
    })
    res.end(JSON.stringify(data))
  }
  if (!Object.hasOwn(methods, view) || !methods[view].includes(req.method))
    return reply(405)
  if (!req.headers?.authorization?.startsWith('Bearer ')) return reply(401)
  if (!base) return reply(503)
  const api = tenantAPI(base, req.headers.authorization)
  const write = (path, method, data) =>
    api(path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
  try {
    if (view === 'navigation') {
      const [profile, inbox] = await Promise.all([
        api('members/me'),
        api('notifications/inbox').catch(() => null),
      ])
      if (!profile?.id) return reply(502)
      return reply(200, {
        name: profile.display_name || '',
        photo:
          typeof profile.profile_pic === 'string' &&
          profile.profile_pic.startsWith('https://')
            ? profile.profile_pic
            : '',
        unread: Array.isArray(inbox) && inbox.some((n) => n.read === false),
      })
    }
    const editing = req.method !== 'GET'
    const input = editing ? await fields(req) : null
    if (view === 'browser-push') {
      if (
        typeof input?.token !== 'string' ||
        !input.token ||
        input.token.length > 4096
      )
        return reply(422)
      await write('members/browser-push-token', 'POST', { token: input.token })
      return reply(200)
    }
    if (view === 'delete') {
      if (input?.consent !== true) return reply(400)
      await write('members/delete', 'POST', { consent_given: true })
      return reply(200)
    }
    if (['profile', 'image', 'region'].includes(view)) {
      let me = await api('members/me')
      if (!me?.id) return reply(502)
      if (view === 'image') {
        const folder = {
          profile_pic: 'profile-image',
          header_image_url: 'header-image',
        }[input?.kind]
        if (!storageBucket) return reply(503)
        if (typeof folder !== 'string' || !validId(me.id)) throw bad()
        const url = URL.parse(input.url)
        const object = encodeURIComponent(folder + '/user/' + me.id)
        if (
          !url ||
          url.origin !== 'https://firebasestorage.googleapis.com' ||
          url.username ||
          url.password ||
          url.pathname !== '/v0/b/' + storageBucket + '/o/' + object
        )
          throw bad()
        // The platform preserves an omitted image field. This lets independent
        // avatar and cover uploads finish in either order.
        me = await write('members/profile', 'PUT', {
          ...pick(me, [...profileFields, 'country_code', 'language_code']),
          [input.kind]: url.href,
        })
        if (me?.[input.kind] !== url.href) return reply(502)
      } else if (editing && view === 'profile') {
        if (
          !profileFields.every((k) => typeof input?.[k] === 'string') ||
          !input.display_name.trim()
        )
          throw bad()
        me = await write('members/profile', 'PUT', {
          ...pick(input, profileFields),
          profile_pic: me.profile_pic ?? '',
          country_code: me.country_code,
          language_code: me.language_code,
        })
      } else if (editing) {
        if (
          !/^[A-Z]{2}$/.test(input?.country_code ?? '') ||
          !/^[a-z]{2}$/.test(input?.language_code ?? '')
        )
          throw bad()
        me = await write('members/region', 'PUT', {
          country_code: input.country_code,
          language_code: input.language_code,
        })
      }
      if (!me?.id) return reply(502)
      return reply(
        200,
        view === 'region'
          ? pick(me, ['country_code', 'language_code'])
          : {
              ...pick(me, [
                ...profileFields,
                'profile_pic',
                'header_image_url',
              ]),
              id: me.id,
              fan_id: /^\d{6}$/.test(String(me.fan_id))
                ? String(me.fan_id)
                : '',
            }
      )
    }
    if (view === 'rewards') {
      if (editing) {
        if (
          !rewardFields.every((k) => typeof input?.[k] === 'string') ||
          !['bank', 'other'].includes(input.payment_method)
        )
          throw bad()
        const data = pick(input, rewardFields)
        if (data.payment_method === 'bank') data.payment_other = ''
        else {
          data.payment_bank_name = ''
          data.payment_bank_account_number = ''
        }
        await write('members/reward-payment-details', 'POST', data)
        return reply(200, data)
      }
      const [saved, member] = await Promise.all([
        api('members/reward-payment-details'),
        api('members/me'),
      ])
      if (!saved || !member?.id) return reply(502)
      return reply(200, {
        ...pick(saved, rewardFields),
        country_code: member.country_code,
        display_name: member.display_name,
      })
    }
    if (view === 'preferences') {
      if (editing && !Array.isArray(input)) throw bad()
      const rows = editing
        ? await write('notifications/preferences', 'PUT', input)
        : await api('notifications/preferences')
      if (!Array.isArray(rows)) return reply(502)
      return reply(
        200,
        rows.map(({ notification_type, channel, enabled, options }) => ({
          notification_type,
          channel,
          enabled,
          options,
        }))
      )
    }
    if (view === 'read') {
      if (!validId(input?.id)) throw bad()
      await write('notifications/inbox/read', 'PUT', {
        notification_ids: [input.id],
      })
      return reply(200)
    }
    const rows = await api('notifications/inbox')
    if (!Array.isArray(rows)) return reply(502)
    if (view === 'message') {
      const row = rows.find((r) => r.id === id)
      return row ? reply(200, message(row)) : reply(404)
    }
    return reply(200, rows.filter((row) => validId(row?.id)).map(message))
  } catch (error) {
    return reply(error.status || 502)
  }
}
