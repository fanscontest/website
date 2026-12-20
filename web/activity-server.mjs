import { tenantAPI } from './member-server-api.mjs'
import { gradedPredictions } from './prediction.mjs'

const validActivityId = (value) =>
  typeof value === 'string' && /^[\w-]{1,150}$/.test(value)
const list = (value) => (Array.isArray(value) ? value : [])
const text = (value) => (typeof value === 'string' ? value : '')
const rank = (value) => (Number.isInteger(value) && value > 0 ? value : null)

export function contestRow(c) {
  if (!validActivityId(c?.id) || !text(c.title)) return null
  return {
    id: c.id,
    title: c.title,
    state: c.state,
    sourceType: c.source_type,
    sourceVariant: c.source_variant,
    space: text(c.space?.name),
    public: c.space?.access_type === 'public',
    start: c.timing?.start_at,
    end: c.timing?.end_at,
  }
}

function scoreOf(result) {
  if (
    result?.score_pct == null ||
    result.score_pct === '' ||
    !Number.isFinite(result.score)
  )
    return null
  return result.score
}

function historyRow(p) {
  const contest = contestRow(p?.contest)
  if (!contest || !['participated', 'timed_out'].includes(p.status)) return null
  return {
    contest,
    id: p.id,
    date: p.time,
    status: p.status,
    number: rank(p.submission_number),
    score: contest.state === 'completed' ? scoreOf(p.result) : null,
  }
}

function rewardRow(r) {
  return {
    name: text(r.name),
    type: text(r.reward_type),
    amount: String(r.value ?? ''),
    currency: text(r.currency),
    bonus: r.awarded_to === 'group_positions',
    condition: text(r.redemption_condition),
  }
}

function gradedAnswers(result, type) {
  const sheet = result?.graded_sheet
  if (type === 'guess')
    return list(sheet?.answers).map((row) => ({
      question: 'Word ' + row.position,
      submitted: text(row.submitted),
      correct: text(row.expected),
      points: row.points,
    }))
  if (type !== 'mc') return []
  return list(sheet?.puzzles).map((row) => {
    const label = (answer) =>
      text(row.options?.[answer?.option]) ||
      text(answer?.option_text) ||
      text(answer?.option)
    return {
      question: text(row.question),
      submitted: label(row.participant_answer),
      correct: label(row.correct_answer) || text(row.options?.[row.solution]),
      points: row.points_earned,
      explanation: text(row.correct_answer?.explanation),
    }
  })
}

function boardView(board, contest) {
  if (board?.contest?.id !== contest.id) throw Error('Unexpected scoreboard')
  const final = contest.state === 'completed'
  const mine = board.member_participation?.participant?.id
    ? board.member_participation
    : null
  const result = mine?.result
  return {
    contest,
    final,
    conditions: list(
      board.contest.conditional_rewards ?? board.contest.conditionalRewards
    ).map((item) => ({
      title: text(item.title),
      description: text(item.text),
      reward: rewardRow(item.reward ?? {}),
    })),
    mine: mine
      ? {
          score: scoreOf(result),
          rank: rank(result?.global_rank),
          groupRank: rank(result?.group_rank),
          winner: final && result?.is_contest_winner === true,
          events: gradedPredictions(result),
          ...(final && {
            answers: gradedAnswers(result, contest.sourceType),
            submissionZone: text(result?.submission_zone),
            zoneDeduction: text(result?.zone_deduction),
          }),
          rewards: final ? list(mine.earned_rewards).map(rewardRow) : [],
          shareId:
            final &&
            contest.public &&
            validActivityId(mine.participant.id) &&
            Object.values(board.scores_by_group ?? {}).some((entries) =>
              list(entries).some(
                (row) =>
                  row.member?.id === mine.participant.id &&
                  scoreOf(row.result) !== null
              )
            )
              ? mine.participant.id
              : null,
        }
      : null,
    groups: Object.entries(board.scores_by_group ?? {}).map(
      ([name, entries]) => ({
        name,
        rows: list(entries).map((row) => ({
          name: text(row.member?.display_name),
          score: scoreOf(row.result),
          rank: rank(row.result?.group_rank),
          team: text(row.team?.name),
          winner: final && row.result?.is_contest_winner === true,
        })),
      })
    ),
    teams: list(board.team_results?.teams).map((row) => ({
      name: text(row.team?.name),
      winners: row.winners,
      share: row.winner_share_pct,
      leading: row.leading === true,
    })),
  }
}

async function activityList(api, path, cursor, project, params = {}) {
  const query = new URLSearchParams({ limit: '20', ...params })
  if (cursor) query.set('cursor', cursor)
  const response = await api(path + '?' + query, {}, true)
  if (!Array.isArray(response?.data)) throw Error('Expected paginated activity')
  const next = response.pagination?.next_cursor
  return {
    rows: response.data.map(project).filter(Boolean),
    next:
      response.pagination?.has_next &&
      typeof next === 'string' &&
      next !== cursor
        ? next
        : null,
  }
}

export async function memberActivity(req, res, base, action, id, cursor) {
  function reply(status, data = {}) {
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Cache-Control': 'private, no-store',
    })
    res.end(JSON.stringify(data))
  }
  if (req.method !== 'GET') return reply(405)
  if (!req.headers?.authorization?.startsWith('Bearer ')) return reply(401)
  if (!base) return reply(503)
  if (cursor?.length > 2048) return reply(400)
  const api = tenantAPI(base, req.headers.authorization)
  try {
    if (action === 'schedule')
      return reply(
        200,
        await activityList(api, 'members/schedule', cursor, contestRow)
      )
    if (action === 'history')
      return reply(
        200,
        await activityList(api, 'members/participation', cursor, historyRow, {
          status: 'participated,timed_out',
        })
      )
    const raw = await api('contests/' + id)
    const contest = contestRow(raw)
    if (contest?.id !== id || !validActivityId(raw.space?.id)) return reply(404)
    if (!contest.public) {
      const space = await api('spaces/' + raw.space.id)
      if (space?.id !== raw.space.id) return reply(404)
      if (space.membership?.status !== 'approved') {
        const me = await api('members/me')
        if (
          !me?.platform_identity_id ||
          me.platform_identity_id !== space.owner?.id
        )
          return reply(404)
      }
    }
    if (action === 'submissions') {
      const feed = await activityList(
        api,
        'contests/' + id + '/submission-feed',
        cursor,
        (row) =>
          row?.contest_id === id
            ? {
                number: rank(row.submission_number),
                name: text(row.member?.display_name),
                group: text(row.group),
                date: row.submitted_at,
              }
            : null
      )
      return reply(200, { ...feed, contest })
    }
    const final = contest.state === 'completed'
    try {
      const board = await api(
        'contests/' + id + (final ? '/grouped-scoreboard' : '/live-ranking')
      )
      return reply(200, boardView(board, contest))
    } catch (error) {
      if (error.status === 409 || (!final && error.status === 404))
        return reply(200, { contest, pending: true, final })
      throw error
    }
  } catch (error) {
    return reply(error.status ?? 502)
  }
}
