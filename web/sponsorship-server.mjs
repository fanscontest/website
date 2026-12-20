import { bodyOf } from './member-server-api.mjs'
import { fail, mayReadContest } from './space-access.mjs'

// The mobile client evaluates this project flag using the Fans Contest member ID.
export async function sponsorshipEnabled(api) {
  const key = process.env.FC_POSTHOG_PROJECT_TOKEN
  if (!key) return false
  const me = await api('members/me')
  if (!me?.id) return false
  const result = await fetch('https://eu.i.posthog.com/flags/?v=2', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    redirect: 'error',
    body: JSON.stringify({
      api_key: key,
      distinct_id: me.id,
      flag_keys_to_evaluate: ['sponsorship-enabled'],
    }),
    signal: AbortSignal.timeout(3500),
  })
  if (!result.ok) fail(503)
  const data = await result.json()
  return data.flags?.['sponsorship-enabled']?.enabled === true
}
const endpoints = [
  [/^sponsors$/, ['GET', 'POST']],
  [/^sponsors\/[\w-]+(?:\/sponsorships)?$/, ['GET']],
  [/^sponsorship-packages$/, ['GET', 'POST']],
  [/^sponsorship-packages\/available$/, ['GET']],
  [/^sponsorship-packages\/[\w-]+\/(?:agreement|sponsorships)$/, ['GET']],
  [/^sponsorship-packages\/[\w-]+\/cancel$/, ['POST']],
  [/^sponsorship-terms$/, ['GET', 'POST']],
  [/^sponsorship-terms\/platform$/, ['GET']],
  [/^contests\/[\w-]+\/sponsorships$/, ['GET', 'POST']],
  [/^sponsorships\/[\w-]+\/agreement$/, ['GET']],
  [/^sponsorships\/[\w-]+\/(accept|reject)$/, ['POST']],
]
export async function sponsorRequest(req, api, route, url) {
  const enabled = await sponsorshipEnabled(api)
  if (route === 'access' && req.method === 'GET') return { enabled }
  if (!enabled) fail(404)
  if (
    !endpoints.some(
      ([pattern, methods]) =>
        pattern.test(route) && methods.includes(req.method)
    )
  )
    fail(404)
  if (route.startsWith('contests/')) {
    const id = route.split('/')[1],
      contest = await api('contests/' + id)
    if (contest?.id !== id || !(await mayReadContest(api, contest))) fail(404)
  }
  if (req.method === 'GET') {
    const query = new URLSearchParams({ limit: '30' })
    const cursor = url.searchParams.get('cursor')
    if (cursor) {
      if (cursor.length > 2048) fail(400)
      query.set('cursor', cursor)
    }
    const envelope = await api(route + '?' + query, {}, true)
    return {
      data: envelope.data,
      next: envelope.pagination?.has_next
        ? envelope.pagination.next_cursor
        : null,
    }
  }
  const fields = await bodyOf(req)
  return {
    data: await api(route, {
      method: req.method,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(fields),
    }),
  }
}
