import { buddyPage } from './buddy-routes.mjs'
import { hostPage } from './host-routes.mjs'
import { settingsRoutes, messageId } from './settings-routes.mjs'
export const accountTitles = new Map([
  ['/login', 'Log in'],
  ['/signup', 'Sign up'],
  ['/reset-password', 'Reset password'],
])

export function returnPath(value) {
  if (
    typeof value !== 'string' ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    /[\\\r\n]/.test(value)
  )
    return '/'
  const url = new URL(value, 'https://web.invalid')
  if (url.origin !== 'https://web.invalid') return '/'
  if (
    !buddyPage(url.pathname) &&
    !hostPage(url.pathname) &&
    !settingsRoutes.has(url.pathname) &&
    !messageId(url.pathname) &&
    url.pathname !== '/activity' &&
    url.pathname !== '/settings/blocked' &&
    !/^\/spaces\/[\w-]{1,150}$/.test(url.pathname) &&
    !/^\/result\/[\w-]{1,150}\/[\w-]{1,150}$/.test(url.pathname) &&
    !['/home','/explore', '/play', '/spaces'].includes(url.pathname) &&
    !/^\/(?:contest|channel|space|scoreboard|participation|submission)\/[\w-]{1,150}(?:\/(?:members|contests|hosts|leaderboard)(?:\/(?:week|month))?)?\/?$/.test(
      url.pathname
    )
  )
    return '/'
  return url.pathname + url.search
}
