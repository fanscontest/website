import { notFound } from 'next/navigation'
import { getPublicContest, publicRequest } from '@/lib/public-community'

type Row = {
  contest_id: string
  member?: { display_name?: string }
  team?: { name?: string }
  result?: { group_rank?: number; score?: number; score_pct?: string; is_contest_winner?: boolean }
}

type Board = {
  contest?: { id: string; state: string; space?: { access_type?: string; id?: string } }
  scores_by_group: Record<string, Row[]>
  team_results?: { teams?: { team: { name: string }; winners: number }[] }
}

export async function readStandings(contest: Awaited<ReturnType<typeof getPublicContest>>) {
  if (contest.state === 'created' || contest.state === 'cancelled') return null
  const final = contest.state === 'completed'
  const response = await publicRequest('contests/' + contest.id + (final ? '/grouped-scoreboard' : '/live-ranking'))
  if (response.status === 409 || (!final && response.status === 404)) return null
  if (response.status === 403 || response.status === 404) notFound()
  if (!response.ok) throw new Error('Public scoreboard unavailable')

  const { data }: { data?: Board } = await response.json()
  if (data?.contest?.id !== contest.id) throw new Error('Unexpected public scoreboard')
  if (data.contest.space?.access_type !== 'public' || data.contest.space.id !== contest.spaceId) notFound()
  if (data.contest.state !== contest.state) return null
  const groups = Object.entries(data.scores_by_group).map(([name, entries]) => ({
    name, rows: entries.filter(row => row.contest_id === contest.id).map(row => ({
      name: row.member?.display_name?.trim() || 'Deleted member',
      team: row.team?.name, place: row.result?.group_rank || null,
      points: row.result?.score_pct && Number.isFinite(row.result.score) ? row.result.score : null,
      winner: final && row.result?.is_contest_winner === true,
    })).sort((a, b) => (a.place ?? Infinity) - (b.place ?? Infinity)),
  })).filter(group => group.rows.length).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }))

  const teams = final ? (data.team_results?.teams ?? []).map(row => ({ name: row.team.name, winners: row.winners })) : []
  return { groups, teams }
}
