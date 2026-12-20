import { mayReadContest } from './space-access.mjs'
import { tenantAPI } from './member-server-api.mjs'
import { webEntryType } from './contest-availability.mjs'

async function optionalRead(api, path) {
  try {
    return await api(path)
  } catch (error) {
    if (error.status === 404) return null
    throw error
  }
}

async function statusFor(api, contest, identity) {
  const path = 'contests/' + contest.id
  const window = contest.enrollment_timing
  const now = Date.now()
  const status = {
    state: contest.state,
    opens: window?.start_at,
    closes: window?.end_at,
    enrollmentOpen:
      contest.state === 'created' &&
      Date.parse(window?.start_at) <= now &&
      now < Date.parse(window?.end_at),
  }
  if (identity === contest.sender?.id) return { ...status, status: 'host' }
  const assignment = await optionalRead(api, path + '/assignments')
  if (!assignment) {
    const space = status.enrollmentOpen
      ? await api('spaces/' + encodeURIComponent(contest.space.id))
      : null
    return {
      ...status,
      status: 'not_enrolled',
      eligible:
        space?.id === contest.space.id &&
        space?.membership?.status === 'approved',
    }
  }
  if (assignment.status === 'enrolled') return { ...status, status: 'enrolled' }
  if (
    assignment.status !== 'assigned' ||
    !Number.isSafeInteger(assignment.room_number) ||
    assignment.room_number < 1
  )
    throw Error('Invalid assignment')
  const room = await api(path + '/rooms/' + assignment.room_number)
  if (
    room?.room_number !== assignment.room_number ||
    !Array.isArray(room.members)
  )
    throw Error('Invalid room')
  const members = room.members.map((member) => ({
    name: member.display_name,
    own: member.platform_identity_id === identity,
    checkedIn: member.checked_in === true,
  }))
  const own = members.find((member) => member.own)
  if (!own) throw Object.assign(Error('Not assigned to room'), { status: 403 })
  const confirmed = room.confirmed === true
  const playing =
    contest.state === 'started' && !(Date.parse(contest.timing?.end_at) <= now)
  const showKey = !confirmed && ['created', 'started'].includes(contest.state)
  if (showKey && !/^\d+$/.test(assignment.key ?? ''))
    throw Error('Invalid assignment key')
  let won = null
  if (confirmed && contest.state === 'completed') {
    const participation = await optionalRead(
      api,
      'participation/contest/' + contest.id
    )
    if (
      participation?.result?.score_pct != null &&
      typeof participation.result.is_contest_winner === 'boolean'
    )
      won = participation.result.is_contest_winner
  }
  return {
    ...status,
    status: 'assigned',
    number: room.room_number,
    confirmed,
    members,
    won,
    key: showKey ? assignment.key : undefined,
    canSubmit:
      playing &&
      !confirmed &&
      !own.checkedIn &&
      contest.member_participation?.status !== 'participated',
  }
}

async function readCode(req) {
  const chunks = []
  let bytes = 0
  for await (const chunk of req) {
    bytes += chunk.length
    if (bytes > 1024)
      throw Object.assign(Error('Request too large'), { status: 413 })
    chunks.push(chunk)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString()).key
  } catch {
    throw Object.assign(Error('Invalid JSON'), { status: 400 })
  }
}

export async function handleCheckIn(req, res, base, id, action) {
  function reply(status, value = {}) {
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    })
    res.end(JSON.stringify(value))
  }
  if (!base) return reply(404)
  const methods = {
    status: ['GET'],
    enrollment: ['POST', 'DELETE'],
    submit: ['POST'],
  }
  if (!methods[action]?.includes(req.method)) return reply(405)
  if (!req.headers?.authorization?.startsWith('Bearer ')) return reply(401)
  const api = tenantAPI(base, req.headers.authorization)
  try {
    const contest = await api('contests/' + id)
    if (
      contest?.id !== id ||
      webEntryType(contest.source_type) !== 'checkin' ||
      !(await mayReadContest(api, contest))
    )
      return reply(404)
    const me = await api('members/me')
    if (!me?.platform_identity_id) return reply(403)
    const status = await statusFor(api, contest, me.platform_identity_id)
    if (action === 'status') return reply(200, status)
    if (status.status === 'host') return reply(403)
    if (action === 'enrollment') {
      if (!status.enrollmentOpen) return reply(409)
      if (
        req.method === 'POST' &&
        status.status === 'not_enrolled' &&
        !status.eligible
      )
        return reply(403)
      if (status.status === 'assigned') return reply(409)
      // Reopening or retrying an enrollment action should leave the desired state.
      const desired = req.method === 'POST' ? 'enrolled' : 'not_enrolled'
      if (status.status !== desired)
        await api('contests/' + id + '/enrollment', { method: req.method })
      return reply(200, { status: desired })
    }
    if (!status.canSubmit) return reply(409)
    const token = req.headers['idempotency-key']
    if (typeof token !== 'string' || !/^[\w-]{1,128}$/.test(token))
      return reply(400)
    const key = await readCode(req)
    if (
      typeof key !== 'string' ||
      !/^\d+$/.test(key) ||
      key.length !== status.key.length ||
      key === status.key
    )
      return reply(422)
    const receipt = await api('submissions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': token },
      body: JSON.stringify({
        target: { type: 'contest', id },
        payload: { key },
      }),
    })
    if (
      receipt?.target?.id !== id ||
      receipt.target.type !== 'contest' ||
      !['accepted', 'processed'].includes(receipt.status) ||
      !receipt.submission_number ||
      !receipt.accepted_at
    )
      return reply(502)
    return reply(200, { number: receipt.submission_number })
  } catch (error) {
    return reply(error.status || 502)
  }
}
