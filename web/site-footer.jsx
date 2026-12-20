import React from 'react'
import { assetHref, pageHref } from './links.mjs'
import { useWebLanguage } from './web-language'

export function SiteFooter({ page, member }) {
  const { translate } = useWebLanguage()
  const href = (p) => pageHref(p, page.offline)
  const full = page.kind === 'home'
  const publicPage =
    ['explore', 'channel', 'spaceList', 'contest', 'sharedResult'].includes(
      page.kind
    ) ||
    (page.kind === 'settings' && page.path?.startsWith('/help')) ||
    (page.kind === 'activity' && ['results', 'submissions'].includes(page.view))
  if (page.focusedEntry || (!full && !publicPage)) return null
  const brand = (
    <a className="md-brand" href={href('/')}>
      <img
        src={assetHref('/assets/fans-contest-192.png', page.offline)}
        width={full ? 40 : 26}
        height={full ? 40 : 26}
        alt=""
      />
      Fans Contest
    </a>
  )
  const stores = (
    <details className="fc-download">
      <summary>{translate('Get the app')}</summary>
      <div>
        <a href="https://apps.apple.com/us/app/fans-contest/id1660521129">
          App Store
        </a>
        <a href="https://play.google.com/store/apps/details?id=com.fanscontest">
          Google Play
        </a>
      </div>
    </details>
  )
  const legal = (
    <>
      <a href={href('/help/privacy')}>{translate('Privacy')}</a>
      <a href={href('/help/terms')}>{translate('Terms')}</a>
    </>
  )
  if (!full)
    return (
      <footer className="fc-compact">
        <div>
          {brand}
          <nav aria-label={translate('Help')}>
            {stores}
            <a href={href('/help')}>{translate('Help')}</a>
            {legal}
          </nav>
        </div>
      </footer>
    )
  const groups = [
    [
      'Discover',
      [
        ['Spaces', '/spaces'],
        ['Browse contests', '/play'],
        ['Community activity', '/explore'],
      ],
    ],
    ...(member
      ? [
          [
            'For hosts',
            [
              ['Create a Space', '/spaces/new'],
              ['Host a contest', '/host'],
              ['My tournaments', '/tournaments'],
            ],
          ],
        ]
      : []),
    [
      'Help',
      [
        ['Help centre', '/help'],
        ['Fan guide', '/help/guide'],
        ['Contest rules', '/help/rules'],
        ['Contact support', '/help/support'],
      ],
    ],
  ]
  return (
    <footer className="md-footer">
      <div className="md-inner">
        <div className="md-footer-intro">
          <div>
            <h2>
              {translate(member ? 'Your fan community' : 'Join the family')}
              <i>.</i>
            </h2>
            <p>
              {translate(
                'Find a Space that loves what you love, or bring your own fans together.'
              )}
            </p>
          </div>
          <a className="button" href={href(member ? '/spaces' : '/signup')}>
            {translate(member ? 'Explore Spaces' : 'Create an account')} ↗
          </a>
        </div>
        <div className="md-footer-links">
          {brand}
          {groups.map(([title, links]) => (
            <nav key={title} aria-label={translate(title)}>
              <h3>{translate(title)}</h3>
              {links.map(([label, route]) => (
                <a
                  key={label}
                  href={
                    href(route) +
                    (label === 'Community activity' ? '?view=activity' : '')
                  }
                >
                  {translate(label)}
                </a>
              ))}
            </nav>
          ))}
        </div>
        <div className="md-legal">
          {stores}
          {legal}
          <a href="#main">{translate('Back to top')} ↑</a>
        </div>
      </div>
    </footer>
  )
}
