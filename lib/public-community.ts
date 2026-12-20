import { cache } from 'react'
import { notFound } from 'next/navigation'

import {contestMechanics, type ContestMechanics} from '@/web/contest-mechanics'

type ContestResponse = ContestMechanics & {
  id: string
  title: string
  description?: string
  state?: string
  no_of_groups?: number
  winners_per_group?: number
  participation_rules?: { allowed_regions?: { name?: string }[] | null }
  source_type: string
  source_variant?: string
  header_image_url?: string
  space?: {
    id?: string
    name: string
    access_type: string
    header_image_url?: string
  }
  timing?: { start_at?: string; end_at?: string }
}

function coverUrl(raw?: string) {
  if (!raw || !URL.canParse(raw)) return undefined
  const url = new URL(raw)
  return url.protocol === 'https:' ? url.href : undefined
}

function formatName(contest: ContestResponse) {
  switch (contest.source_type) {
    case 'mc': return contest.source_variant === 'moment' ? 'Moment' : 'Quiz'
    case 'guess':
      if (contest.source_variant === 'word_chain') return 'Word Chain'
      if (contest.source_variant === 'word_reveal') return 'Word Reveal'
      return 'Word game'
    case 'prediction': return 'Prediction'
    case 'creative': return 'Creative'
    case 'checkin': return 'Code Swap'
    case 'vote': return 'Vote'
    default: return 'Contest'
  }
}

const validId = (id: string) => /^[\w-]{1,150}$/.test(id)

export function publicRequest(path: string) {
  const base = process.env.FC_PUBLIC_API_URL || (process.env.VERCEL_ENV === 'production'
    ? 'https://api-v2.fanscontest.com' : 'https://api-v2.fanscontest.dev')
  return fetch(new URL('public/' + path, base.replace(/\/?$/, '/')), {
    headers: { accept: 'application/json' },
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  })
}

export const getPublicContest = cache(async (id: string) => {
  if (!validId(id)) notFound()
  const response = await publicRequest('contests/' + id)
  if (response.status === 403 || response.status === 404) notFound()
  if (!response.ok) throw new Error('Public contest service unavailable')

  const { data }: { data?: ContestResponse } = await response.json()
  if (!data || data.id !== id) throw new Error('Unexpected public contest response')
  if (data.space?.access_type !== 'public') notFound()
  if (!data.title?.trim() || !data.space.name?.trim()) throw new Error('Incomplete public contest')

  return {
    id,
    title: data.title,
    description: data.description,
    space: data.space.name,
    format: formatName(data),
    cover:
      coverUrl(data.header_image_url) ?? coverUrl(data.space.header_image_url),
    spaceId: data.space.id,
    state: data.state,
    groups: data.no_of_groups,
    winnersPerGroup: data.winners_per_group,
    regions: data.participation_rules?.allowed_regions
      ?.map((region) => region.name)
      .filter(Boolean),
    ...contestMechanics(data),
    starts: data.timing?.start_at,
    ends: data.timing?.end_at,
  }
})

type SpaceResponse = {
  id: string
  name: string
  access_type: string
  header_image_url?: string
  code?: string
  owner?: { display_name?: string }
  stats?: { members_count?: number }
  regions?: { name?: string }[]
}

export const getPublicSpace = cache(async (id: string) => {
  if (!validId(id)) notFound()
  const response = await publicRequest('spaces/' + id)
  if (response.status === 403 || response.status === 404) notFound()
  if (!response.ok) throw new Error('Public Space service unavailable')

  const { data }: { data?: SpaceResponse } = await response.json()
  if (data?.id !== id) throw new Error('Unexpected public Space response')
  if (data.access_type !== 'public') notFound()
  if (!data.name?.trim()) throw new Error('Incomplete public Space')
  return {
    id, name: data.name, owner: data.owner?.display_name, code: data.code,
    cover: coverUrl(data.header_image_url), members: data.stats?.members_count,
    regions: data.regions?.map(region => region.name).filter(Boolean),
  }
})

export async function spaceContestPage(spaceId: string, cursor?: string) {
  const query = new URLSearchParams({ limit: '6' })
  if (cursor) query.set('cursor', cursor)
  try {
    const response = await publicRequest('spaces/' + spaceId + '/contests?' + query)
    if (!response.ok) return null
    const { data, pagination } = await response.json()
    if (!Array.isArray(data)) return null
    const rows = (data as ContestResponse[]).filter(row => row?.space?.access_type === 'public' &&
      row.space.id === spaceId && typeof row.id === 'string' && validId(row.id) &&
      typeof row.title === 'string' && row.title.trim()
    ).map(row => ({
      id: row.id, title: row.title, format: formatName(row), starts: row.timing?.start_at, state: row.state,
    }))
    const next = pagination?.next_cursor
    return { rows, next: pagination?.has_next && typeof next === 'string' && next !== cursor && next.length <= 2048 ? next : undefined }
  } catch {
    return null
  }
}

export async function otherSpaceContests(spaceId: string | undefined, currentId: string) {
  if (!spaceId || !validId(spaceId)) return []
  const page = await spaceContestPage(spaceId)
  return page?.rows.filter(row => row.id !== currentId).slice(0, 3) ?? []
}

export const contestStates: Record<string, string> = {
  created: 'Upcoming', started: 'In progress', closed: 'Entries closed', completed: 'Completed',
  paused: 'Paused', cancelled: 'Cancelled', judging: 'Judging',
}
