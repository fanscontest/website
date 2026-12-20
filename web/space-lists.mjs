const idPattern = /^[a-zA-Z0-9_-]{1,150}$/
export const periods = {
  week: 'This week',
  month: 'This month',
  lifetime: 'All time',
}
export const listTitles = {
  members: 'Members',
  leaderboard: 'Leaderboard',
  contests: 'Contests',
  hosts: 'Host’s Spaces',
}

function isSpaceContest(item, id) {
  return (
    typeof item?.id === 'string' &&
    idPattern.test(item.id) &&
    typeof item.title === 'string' &&
    item.title.trim() &&
    (!item.space ||
      (item.space.id === id && item.space.access_type === 'public'))
  )
}

export function contestSponsorName(contest) {
  const name = contest?.sponsor?.name
  return typeof name === 'string' ? name.trim() || undefined : undefined
}

export function contestRows(rows, id) {
  return rows
    .filter((item) => isSpaceContest(item, id))
    .map((item) => ({
      id: item.id,
      title: item.title,
      sponsorName: contestSponsorName(item),
      sourceType: item.source_type,
      sourceVariant: item.source_variant,
    }))
}

function rankRow(row) {
  if (
    !row?.member?.display_name ||
    !Number.isFinite(row.current) ||
    !Number.isFinite(row.points)
  )
    return null
  return {
    name: row.member.display_name,
    rank: row.current,
    points: Math.round(row.points),
    played: row.contests_played,
  }
}

export function projectStandings(data, viewer = false, owner = false) {
  if (!owner && data.leaderboard_visibility === 'hidden')
    return { hidden: true, rows: [] }
  const rows = data.rankings.map(rankRow).filter(Boolean)
  const mine = viewer && data.member_rank
  if (
    mine?.member?.id &&
    !data.rankings.some((rank) => rank?.member?.id === mine.member.id)
  ) {
    const row = rankRow(mine)
    if (row) rows.push({ ...row, personal: true })
  }
  return { hidden: false, rows }
}

export async function loadSpaceList({
  view,
  period,
  cursor,
  space,
  read,
  samples,
}) {
  const page = { view, period, rows: [], title: listTitles[view] }
  if (view === 'leaderboard' && space.hiddenBoard)
    return { ...page, hidden: true }
  try {
    let source
    if (samples) {
      if (view === 'members')
        source = {
          data: (space.id === 'lagos-listening-club'
            ? ['Amara Okafor', 'Tolu Aina', 'Ada Eze']
            : [space.owner]
          ).map((display_name) => ({ member: { display_name } })),
        }
      if (view === 'leaderboard')
        source = {
          data: {
            rankings:
              space.id === 'lagos-listening-club' && period !== 'week'
                ? [
                    {
                      member: { display_name: 'Tolu Aina' },
                      current: 1,
                      points: 8,
                      contests_played: 1,
                    },
                  ]
                : [],
          },
        }
      if (view === 'hosts')
        source = {
          data: samples
            .filter((item) => item.space.owner.id === space.ownerId)
            .map((item) => item.space),
        }
      if (view === 'contests')
        source = { data: samples.filter((item) => item.space.id === space.id) }
    } else if (view === 'leaderboard') {
      source = await read(
        'spaces/' + space.id + '/standings?actor=member&window=' + period
      )
    } else {
      const path =
        view === 'hosts'
          ? 'members/' + space.ownerId + '/spaces'
          : 'spaces/' +
            space.id +
            '/' +
            (view === 'members' ? 'memberships' : 'contests')
      const query = new URLSearchParams({ limit: '20' })
      if (cursor) query.set('cursor', cursor)
      source = await read(path + '?' + query)
    }
    const { data, pagination } = source
    if (view === 'leaderboard') {
      Object.assign(page, projectStandings(data))
    } else {
      if (!Array.isArray(data)) throw Error('Expected list')
      if (view === 'contests') page.rows = contestRows(data, space.id)
      if (view === 'members')
        page.rows = data
          .filter(
            (row) =>
              row?.member?.display_name &&
              (!row.status || row.status === 'approved')
          )
          .map(({ member }) => ({ name: member.display_name }))
      if (view === 'hosts')
        page.rows = data
          .filter(
            (item) =>
              item?.access_type === 'public' &&
              idPattern.test(item.id ?? '') &&
              item.name &&
              (!item.owner?.id || item.owner.id === space.ownerId)
          )
          .map(({ id, name }) => ({ id, name }))
      if (pagination?.has_next && typeof pagination.next_cursor === 'string')
        page.next = pagination.next_cursor
    }
    return page
  } catch {
    return { ...page, unavailable: true }
  }
}
