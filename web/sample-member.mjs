import { sampleContests, sampleHomeResult } from './sample.mjs'
import { contestRow } from './activity-server.mjs'

const { contest: finished, name, score, member_id: shareId } = sampleHomeResult
const standings = [
  { rank: 1, name, score, winner: true },
  { rank: 2, name: 'Tobi Adeleke', score: 8 },
  { rank: 3, name: 'Ada Eze', score: 6 },
]

function sampleActivity({ view, contestId }) {
  const contests = sampleContests.map(contestRow)
  const completed = contests.find((contest) => contest.id === finished.id)
  const date = '2026-11-27T19:30:00Z'
  if (view === 'schedule')
    return {
      rows: contests.filter((contest) =>
        ['football', 'nollywood'].includes(contest.id)
      ),
    }
  if (view === 'history')
    return {
      rows: [
        {
          id: 'encore-entry',
          contest: completed,
          date,
          status: 'participated',
          number: 1,
          score,
        },
      ],
    }

  const contest = contests.find((item) => item.id === contestId)
  if (view === 'submissions')
    return {
      contest,
      rows:
        contestId === completed.id
          ? standings.map((row) => ({ name: row.name, number: row.rank, date }))
          : [],
    }
  if (contestId !== completed.id)
    return { contest, pending: true, final: contest?.state === 'completed' }
  return {
    contest,
    final: true,
    mine: {
      score,
      rank: 1,
      winner: true,
      shareId,
      events: [],
      rewards: [{ type: 'none' }],
    },
    groups: [{ name: '', rows: standings }],
    teams: [],
    conditions: [],
  }
}

export function sampleMemberPage(page) {
  return {
    previewMember: { name },
    ...(page.kind === 'activity' && { previewActivity: sampleActivity(page) }),
  }
}
