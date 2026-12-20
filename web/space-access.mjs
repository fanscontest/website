export const valid = (value) =>
  typeof value === 'string' && /^[\w-]{1,150}$/.test(value)
export const fail = (status) => {
  throw Object.assign(Error('Space request failed'), { status })
}

export async function spaceAccess(api, id) {
  if (!valid(id)) fail(404)
  const [space, me] = await Promise.all([
    api('spaces/' + id),
    api('members/me'),
  ])
  if (space?.id !== id || !['restricted', 'public'].includes(space.access_type))
    fail(404)
  if (!valid(me?.platform_identity_id) || !valid(space.owner?.id)) fail(502)
  const owner = space.owner.id === me.platform_identity_id
  const status = space.membership?.status ?? 'none'
  const allowed =
    owner ||
    status === 'approved' ||
    (space.access_type === 'public' && status === 'none')
  return { space, owner, status, allowed }
}

export async function mayReadContest(api, contest) {
  if (contest?.space?.access_type === 'public') return true
  if (contest?.space?.access_type !== 'restricted' || !valid(contest.space.id))
    return false
  try {
    const ctx = await spaceAccess(api, contest.space.id)
    return ctx.allowed && ctx.space.access_type === 'restricted'
  } catch (err) {
    if ([403, 404].includes(err.status)) return false
    throw err
  }
}
