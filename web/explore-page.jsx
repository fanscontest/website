import { useWebLanguage } from './web-language'
import { SponsorCredit } from './sponsor-credit'
import { useMemberFeed } from './member-feed'
import React, { useEffect, useState } from 'react'
import { MemberAvatar } from './list-items'
import { ContestTypeBadges } from './list-items'
import { ActivityList, EventTime } from './activity-list'
import { Artwork } from './artwork'
import { MobileParticipation } from './mobile-participation'
import {
  exploreHref,
  exploreOptions,
  sampleResults,
  views,
} from './explore.mjs'
import { assetHref, pageHref } from './links.mjs'

function DirectoryRows({ rows, view, offline }) {
  const { translate } = useWebLanguage()
  if (view === 'activity') return <ActivityList rows={rows} offline={offline} />
  return (
    <ul>
      {rows.map((item) => (
        <li key={item.id}>
          {view === 'spaces' ? (
            <a
              className="schedule-link"
              href={pageHref('/channel/' + item.id, offline)}
            >
              <span aria-hidden="true">
                <MemberAvatar name={item.name} size={42} />
              </span>
              <span>
                <strong>{item.name}</strong>
                <small>
                  {item.regions?.join(', ') || translate('Worldwide')}
                  {Number.isFinite(item.members) &&
                    ' · ' +
                      item.members +
                      (' ' +
                        translate(item.members === 1 ? 'Member' : 'Members'))}
                </small>
              </span>
            </a>
          ) : (
            <a
              className="schedule-link"
              href={pageHref('/contest/' + item.id, offline)}
            >
              <span className="thumb">
                <Artwork src={assetHref(item.image, offline)} />
              </span>
              <div>
                <strong>{item.title}</strong>
                <small>{item.space.name}</small>
                <SponsorCredit name={item.sponsorName} />
                <ContestTypeBadges contest={item} />
                <MobileParticipation contest={item} compact />
              </div>
              {item.starts && (
                <span className="schedule-time">
                  <EventTime value={item.starts} />
                </span>
              )}
            </a>
          )}
        </li>
      ))}
    </ul>
  )
}

export function ExplorePage({ page }) {
  const { translate } = useWebLanguage()
  const [preview, setPreview] = useState(null)
  useEffect(() => {
    if (!page.offline || !page.catalog) return
    const options = exploreOptions(
      new URLSearchParams(window.location.search),
      page.path
    )
    setPreview({ options, ...sampleResults(page.catalog, options) })
  }, [page])
  const directory = preview ?? page
  const { options } = directory
  const memberCursor =
    new URL(page.canonical).searchParams.get('memberCursor') || ''
  const member = useMemberFeed(
    options.view === 'activity' ? page.firebase : null,
    memberCursor,
    20
  )
  const { rows, next, unavailable } = member ?? directory
  const { view, region, q, cursor, problem } = options
  const title = translate(views.get(view))
  const href = (params) => exploreHref(params, page.offline, page.path)
  const action = pageHref(page.path, page.offline)
  const searchable = view === 'spaces' || view === 'contests'
  const firstPage = href({ view, region, q })
  function submitPreview(event) {
    // A local file has no server to handle a form submission.
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    window.location.assign(action + '?' + new URLSearchParams(fields))
  }
  return (
    <>
      <main id="main" tabIndex={-1} className="wrap discovery directory">
        <h1>{page.title}</h1>
        <nav
          className="directory-tabs"
          aria-label={translate('Explore sections')}
        >
          {Array.from(views).map(([id, label]) => (
            <a
              key={id}
              aria-current={id === view ? 'page' : undefined}
              href={href({
                view: id,
                region,
                q:
                  searchable && (id === 'spaces' || id === 'contests') ? q : '',
              })}
            >
              {translate(label)}
            </a>
          ))}
        </nav>
        {searchable && (
          <form
            key={view + q}
            role="search"
            action={action}
            onSubmit={page.offline ? submitPreview : undefined}
            method="get"
            className="directory-form"
          >
            <input type="hidden" name="view" value={view} />
            <input type="hidden" name="region" value={region} />
            <label>
              {translate('Search')} {title}
              <input
                id="search"
                type="search"
                name="q"
                defaultValue={q}
                maxLength={120}
                placeholder={
                  view === 'spaces'
                    ? translate('Space name or code')
                    : translate('Contest title or Space name')
                }
              />
            </label>
            <button className="button">{translate('Search')}</button>
          </form>
        )}
        <section
          className={view === 'activity' ? 'activity' : 'schedule'}
          aria-label={title}
        >
          <h2>{q ? translate('Results for “') + q + '”' : title}</h2>
          {!q && view !== 'activity' && (
            <form
              className="directory-form"
              action={action}
              onSubmit={page.offline ? submitPreview : undefined}
              method="get"
              key={view + region}
            >
              <input type="hidden" name="view" value={view} />
              <label>
                {translate('Browse by country')}
                {page.countries.length ? (
                  <select name="region" defaultValue={region}>
                    {!page.countries.some((c) => c.code === region) && (
                      <option value={region}>{region}</option>
                    )}
                    {page.countries.map((c) => (
                      <option value={c.code} key={c.code}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    name="region"
                    defaultValue={region}
                    required
                    pattern="[A-Za-z]{2}"
                    maxLength={2}
                    aria-label={translate('Two-letter country code')}
                  />
                )}
              </label>
              <button className="button">{translate('Apply')}</button>
            </form>
          )}
          {q && (
            <a href={href({ view, region })}>{translate('Clear search')}</a>
          )}
          {member?.loading ? (
            <p role="status">{translate('Loading…')}</p>
          ) : problem ? (
            <p>{translate(problem)}</p>
          ) : unavailable ? (
            <p>
              {title} {translate('temporarily unavailable.')}{' '}
              <a
                href={
                  member && memberCursor
                    ? firstPage +
                      '&memberCursor=' +
                      encodeURIComponent(memberCursor)
                    : href(options)
                }
              >
                {translate('Try again')}
              </a>
            </p>
          ) : rows.length ? (
            <DirectoryRows rows={rows} view={view} offline={page.offline} />
          ) : (
            <p>
              {member
                ? translate('No updates yet.')
                : next
                  ? translate('No public results on this page.')
                  : translate(
                      q
                        ? 'No {items} match your search.'
                        : 'No {items} to show.',
                      { items: title.toLocaleLowerCase(page.locale) }
                    )}
            </p>
          )}
          <nav
            className="directory-pages"
            aria-label={translate('Result pages')}
          >
            {view === 'activity' && (
              <a href={firstPage}>{translate('Refresh feed')}</a>
            )}
            {(member ? memberCursor : cursor) && (
              <a href={firstPage}>{translate('First page')}</a>
            )}
            {next && (
              <a
                rel="next"
                href={
                  member
                    ? firstPage + '&memberCursor=' + encodeURIComponent(next)
                    : href({ ...options, cursor: next })
                }
              >
                {translate('Next page')}
              </a>
            )}
          </nav>
        </section>
      </main>
    </>
  )
}
