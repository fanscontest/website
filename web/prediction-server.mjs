import { mayReadContest } from './space-access.mjs'
import { webEntryType } from './contest-availability.mjs'
import { tenantAPI } from './member-server-api.mjs'
import {
  gradedPredictions,
  predictionItems,
  predictionPayload,
} from './prediction.mjs'

export async function handlePrediction(req, res, apiBase, id, action) {
  const reply = (status, data) => {
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    })
    res.end(JSON.stringify(data))
  }
  if (!apiBase) return reply(404, {})
  const method = action === 'submit' ? 'POST' : 'GET'
  if (req.method !== method) return reply(405, {})
  if (!req.headers?.authorization?.startsWith('Bearer ')) return reply(401, {})
  const api = tenantAPI(apiBase, req.headers.authorization)
  try {
    const contest = await api('contests/' + id)
    if (
      contest?.id !== id ||
      webEntryType(contest.source_type) !== 'prediction' ||
      !(await mayReadContest(api, contest))
    )
      return reply(404, {})
    if (action === 'result') {
      let participation
      try {
        participation = await api('participation/contest/' + id)
      } catch (err) {
        if (err.status !== 404) throw err
      }
      const result =
        contest.state === 'completed' ? participation?.result : null
      return reply(200, {
        number: participation?.submission_number || null,
        events: gradedPredictions(result),
        score: result?.score_pct != null ? result.score : null,
        rank: result?.score_pct != null ? (result.global_rank ?? null) : null,
      })
    }
    const member = contest.member_participation
    const open =
      contest.state === 'started' &&
      !(Date.parse(contest.timing?.end_at) <= Date.now())
    let reason
    if (member?.status === 'participated') reason = 'submitted'
    else if (
      ['created', 'started'].includes(contest.state) &&
      member?.can_participate === false &&
      member.can_participate_reasons?.includes('tournament_not_advanced')
    )
      reason = 'not_advanced'
    else if (!open) reason = 'closed'
    else if (member?.can_participate !== true) reason = 'ineligible'
    else if (contest.sender?.id) {
      const me = await api('members/me')
      if (!me?.platform_identity_id) return reply(502, {})
      if (me.platform_identity_id === contest.sender.id) reason = 'host'
    }
    if (reason) return reply(action === 'submit' ? 409 : 200, { reason })
    let sheet
    try {
      sheet = await api('contest-puzzles/' + id)
    } catch (err) {
      if (err.status !== 404 || !contest.source_id) throw err
      sheet = await api(
        'prediction-slips/' + encodeURIComponent(contest.source_id)
      )
    }
    const items = predictionItems(sheet?.events ? sheet : sheet?.data)
    const groups =
      contest.grouping_type === 'open' && contest.no_of_groups > 1
        ? Array.from({ length: contest.no_of_groups }, (_, i) =>
            String.fromCharCode(65 + i)
          )
        : []
    const teamSet = contest.team_set?.id
      ? {
          name: contest.team_set.name,
          teams: (contest.team_set.teams || []).map(({ id, name }) => ({
            id,
            name,
          })),
        }
      : null
    if (action === 'slip') return reply(200, { items, groups, teamSet })
    const key = req.headers['idempotency-key']
    if (!key || !/^[\w-]{1,128}$/.test(key)) return reply(400, {})
    const chunks = []
    let bytes = 0
    for await (const chunk of req) {
      bytes += chunk.length
      if (bytes > 262144) return reply(413, {})
      chunks.push(chunk)
    }
    let input
    try {
      input = JSON.parse(Buffer.concat(chunks).toString())
    } catch {
      return reply(400, {})
    }
    const payload = predictionPayload(items, groups, input)
    if (!payload) return reply(422, {})
    if (teamSet) {
      if (
        input.team !== null &&
        !teamSet.teams.some((team) => team.id === input.team)
      )
        return reply(422, {})
      await api('team-preference/' + encodeURIComponent(contest.team_set.id), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ team_id: input.team }),
      })
    }
    const receipt = await api('submissions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
      body: JSON.stringify({ target: { type: 'contest', id }, payload }),
    })
    if (
      receipt?.target?.id !== id ||
      receipt.target.type !== 'contest' ||
      !receipt.submission_number ||
      !receipt.accepted_at ||
      !['accepted', 'processed'].includes(receipt.status)
    )
      return reply(502, {})
    return reply(200, {
      number: receipt.submission_number,
      accepted: receipt.accepted_at,
    })
  } catch (err) {
    return reply(err.status || 502, {})
  }
}
