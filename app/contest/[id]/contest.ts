import { cache } from 'react'
import { notFound } from 'next/navigation'

type ContestResponse = {
  id: string
  title: string
  description?: string
  source_type: string
  source_variant?: string
  header_image_url?: string
  space?: { name: string; access_type: string; header_image_url?: string }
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

export const getPublicContest = cache(async (id: string) => {
  if (!/^[\w-]{1,150}$/.test(id)) notFound()

  const base = process.env.FC_PUBLIC_API_URL || (process.env.VERCEL_ENV === 'production'
    ? 'https://api-v2.fanscontest.com' : 'https://api-v2.fanscontest.dev')
  const response = await fetch(new URL('public/contests/' + id, base.replace(/\/?$/, '/')), {
    headers: { accept: 'application/json' },
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  })
  if (response.status === 403 || response.status === 404) notFound()
  if (!response.ok) throw new Error('Public contest service unavailable')

  const { data }: { data?: ContestResponse } = await response.json()
  if (!data || data.id !== id) throw new Error('Unexpected public contest response')
  if (data.space?.access_type !== 'public') notFound()
  if (!data.title?.trim() || !data.space.name?.trim()) throw new Error('Incomplete public contest')

  return {
    id, title: data.title, description: data.description, space: data.space.name,
    format: formatName(data), cover: coverUrl(data.header_image_url) ?? coverUrl(data.space.header_image_url),
    starts: data.timing?.start_at, ends: data.timing?.end_at,
  }
})
