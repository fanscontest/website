import { boardHref } from './buddy-routes.mjs'
import { activityHref } from './activity-path.mjs'

export const settingsRoutes = new Map([
  ['/settings', 'account'],
  ['/settings/profile', 'profile'],
  ['/settings/region', 'region'],
  ['/settings/rewards', 'rewards'],
  ['/settings/delete', 'delete'],
  ['/settings/notifications', 'preferences'],
  ['/notifications', 'inbox'],
  ['/help', 'help'],
  ['/help/guide', 'guide'],
  ['/help/rules', 'rules'],
  ['/help/privacy', 'privacy'],
  ['/help/terms', 'terms'],
  ['/help/support', 'support'],
])
export const messageId = (path) =>
  /^\/notifications\/([a-zA-Z0-9_-]{1,150})$/.exec(path)?.[1]

export const validId = (id) => typeof id === 'string' && /^[\w-]{1,150}$/.test(id)

export function notificationDestination(payload = {}) {
  if (!payload) return null
  const { type, id } = payload
  if (type === 'buddy-board-invite-received') return '/buddy-boards/invites'
  if (
    ['buddy-board-invite-accepted', 'buddy-board-invite-declined'].includes(
      type
    ) &&
    validId(payload.contest_id) &&
    validId(payload.board_id)
  )
    return boardHref(payload.contest_id, payload.board_id)
  if (validId(id)) {
    if (type === 'channel-participation-result')
      return activityHref('results', id)
    if (
      [
        'contest-starting-soon',
        'contest-ending-soon',
        'schedule-reminder',
      ].includes(type)
    )
      return '/contest/' + id
    if (type === 'channel-new-subscription') return '/channel/' + id
  }
  if (
    ['juror-invitation-accepted', 'juror-invitation-declined'].includes(type) &&
    validId(payload.contest_id)
  )
    return '/contest/' + payload.contest_id
  if (type === 'campaign' && typeof payload.url === 'string') {
    try {
      const u = new URL(payload.url)
      if (u.protocol === 'https:' && !u.username && !u.password) return u.href
    } catch {}
  }
  return null
}
