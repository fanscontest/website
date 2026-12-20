import React, { useEffect, useState } from 'react'
import { assetHref, pageHref } from './links.mjs'
import { accountHref } from './account-nav'
import { connect } from './space-membership'
import { useWebLanguage } from './web-language'

const destinations = [
  ['home', 'Home', '/'],
  ['spaces', 'Spaces', '/spaces'],
  ['play', 'Play', '/play'],
  ['activity', 'Activity', '/activity'],
  ['you', 'You', '/settings'],
]

function currentSection(page) {
  const path = new URL(page.canonical).pathname
  if (path === '/' || path === '/home') return 'home'
  switch (path.split('/')[1]) {
    case 'spaces':
    case 'channel':
      return 'spaces'
    case 'play':
    case 'host':
    case 'contest':
    case 'buddy-boards':
    case 'tournaments':
      return 'play'
    case 'activity':
    case 'result':
      return 'activity'
    case 'explore':
      return 'search'
    default:
      return 'you'
  }
}

const glyphs = {
  home: <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z" />,
  spaces: (
    <>
      <circle cx="12" cy="6" r="3" />
      <circle cx="5" cy="17" r="3" />
      <circle cx="19" cy="17" r="3" />
      <path d="m10.5 8.5-4 6m7-6 4 6M8 17h8" />
    </>
  ),
  play: (
    <>
      <path d="M7 7h10c2.5 0 3 2 3.6 5.1l.7 4c.6 3.1-2 4.2-4 1.8L15 15H9l-2.3 2.9c-2 2.4-4.6 1.3-4-1.8l.7-4C4 9 4.5 7 7 7Z" />
      <path d="M8 9v4m-2-2h4m5-1h.01m2 2h.01" />
    </>
  ),
  activity: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="3" />
      <path d="M7 3v4m10-4v4M3 10h18m-12 5 2 2 4-4" />
    </>
  ),
  you: (
    <>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20c.4-4.2 2.8-6 7-6s6.6 1.8 7 6" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m16 16 5 5" />
    </>
  ),
  bell: (
    <path d="M18 9a6 6 0 0 0-12 0c0 6-2 7-2 8h16c0-1-2-2-2-8Zm-8 11c1 1.4 3 1.4 4 0" />
  ),
  plus: <path d="M12 5v14M5 12h14" />,
}
function Icon({ name }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      width="21"
      height="21"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {glyphs[name]}
    </svg>
  )
}
function Navigation({ page, member, phone = false }) {
  const { translate } = useWebLanguage()
  const active =
    !member && page.kind === 'sharedResult' ? 'play' : currentSection(page)
  const path = new URL(page.canonical).pathname
  const links = member
    ? destinations.slice(0, phone ? 5 : 4)
    : destinations.slice(0, 3)
  if (phone && !member) links.push(['login', 'Log in', '/login'])
  return (
    <nav
      className={phone ? 'fc-tabs' : 'fc-primary'}
      aria-label={translate('Page navigation')}
    >
      {links.map(([key, label, route]) => (
        <a
          key={key}
          data-section={key}
          aria-current={
            path === '/login' && key === 'login'
              ? 'page'
              : active === key
                ? path === route
                  ? 'page'
                  : 'location'
                : undefined
          }
          href={
            key === 'login'
              ? accountHref('/login', page)
              : pageHref(route, page.offline)
          }
        >
          <Icon name={key === 'login' ? 'you' : key} />
          <span>{translate(label)}</span>
        </a>
      ))}
    </nav>
  )
}

export function useHeaderMember(config) {
  const [member, setMember] = useState(null)
  useEffect(() => {
    if (!config) return
    let live = true,
      revision = 0,
      unsubscribe,
      session,
      user
    async function refresh() {
      const current = ++revision
      if (!user) return
      try {
        const summary = await session.settings(user, 'navigation')
        if (live && current === revision) setMember(summary)
      } catch {
        /* Keep account and inbox links available if their summary is unavailable. */
      }
    }
    connect(config)
      .then((api) => {
        if (!live) return
        session = api
        unsubscribe = api.authChanges((next) => {
          user = next
          ++revision
          setMember(
            next
              ? { name: next.displayName || '', photo: next.photoURL || '' }
              : null
          )
          void refresh()
        })
      })
      .catch(() => {})
    window.addEventListener('fc-member-summary-changed', refresh)
    return () => {
      live = false
      unsubscribe?.()
      window.removeEventListener('fc-member-summary-changed', refresh)
    }
  }, [config])
  return member
}
function Avatar({ member }) {
  const [failed, setFailed] = useState('')
  if (member.photo && member.photo !== failed)
    return (
      <img src={member.photo} onError={() => setFailed(member.photo)} alt="" />
    )
  const initials = member.name
    ?.trim()
    .split(/\s+/u)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join('')
    .toLocaleUpperCase()
  return initials || <Icon name="you" />
}
export function SiteHeader({ page, member }) {
  const { translate } = useWebLanguage()
  const href = (path) => pageHref(path, page.offline)
  return (
    <>
      <header className="fc-header">
        <div className="wrap fc-toolbar">
          <a className="fc-brand" href={href('/')}>
            <img
              src={assetHref('/assets/fans-contest-192.png', page.offline)}
              width="37"
              height="37"
              alt=""
            />
            <span>Fans Contest</span>
          </a>
          <Navigation member={member} page={page} />
          <div className="fc-actions">
            <a
              className="fc-icon-link"
              href={href('/explore') + '#search'}
              aria-label={translate('Search')}
              aria-current={
                currentSection(page) === 'search' ? 'location' : undefined
              }
            >
              <Icon name="search" />
            </a>
            {member ? (
              <>
                <a className="fc-host" href={href('/host')}>
                  <Icon name="plus" />
                  {translate('Host')}
                </a>
                <a
                  className="fc-icon-link"
                  aria-label={[
                    translate('Inbox'),
                    member.unread && translate('Unread'),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  href={href('/notifications')}
                >
                  <Icon name="bell" />
                  {member.unread && (
                    <i className="fc-unread" aria-hidden="true" />
                  )}
                </a>
                <a
                  className="fc-account"
                  href={href('/settings')}
                  aria-label={translate('Account')}
                >
                  <span className="fc-avatar">
                    <Avatar member={member} />
                  </span>
                </a>
              </>
            ) : (
              <>
                <a className="fc-login" href={accountHref('/login', page)}>
                  {translate('Log in')}
                </a>
                <a className="fc-join" href={accountHref('/signup', page)}>
                  {translate('Join the family')}
                </a>
              </>
            )}
          </div>
        </div>
      </header>
      <Navigation member={member} page={page} phone />
    </>
  )
}
