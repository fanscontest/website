import React, { useEffect, useState } from 'react'
import { useWebLanguage } from './web-language'
import { useMemberFeed } from './member-feed'
import { MySpaces } from './my-spaces'
import { SponsorCredit } from './sponsor-credit'
import { ActivityList, EventTime } from './activity-list'
import { Artwork } from './artwork'
import { assetHref, pageHref } from './links.mjs'
import { contestPresentation } from './formats.mjs'
import { eventStart } from './event-rules.mjs'

function Spotlight({ section, page, member }) {
  const { translate, native } = useWebLanguage()
  const item = section.items?.[0]
  const contest = section.type === 'spotlight_contest'
  const [failedArt, setFailedArt] = useState('')
  const src = assetHref(
    item ? item.image : '/assets/matchday.jpg',
    page.offline
  )
  let href = member ? '#my-spaces' : '/signup'
  let action = member ? 'Your Spaces' : 'Join the family'
  if (contest) {
    href = '/contest/' + item.id
    const actions = {
      prediction: 'Make your prediction',
      checkin: 'Open Code Swap',
    }
    action =
      item.webEntry && item.state === 'started'
        ? actions[item.sourceType] || 'View contest'
        : 'View contest'
  } else if (item) {
    href = '/channel/' + item.id
    action = 'Visit Space'
  }
  return (
    <section
      className={
        'md-spotlight spotlight' + (src && failedArt !== src ? ' with-art' : '')
      }
    >
      <Artwork
        className="spotlight-art"
        src={src}
        onUnavailable={setFailedArt}
        fetchPriority="high"
      />
      <div className="md-feature-copy">
        <p className="md-eyebrow">
          {contest
            ? native(
                contestPresentation(item.sourceType, item.sourceVariant).label
              )
            : item
              ? translate('Featured Space')
              : 'Fans Contest'}
        </p>
        <h1>
          {item?.title || item?.name || translate('There’s room for you here.')}
        </h1>
        {contest ? (
          <>
            <p>
              {translate('Hosted by')}{' '}
              <a href={pageHref('/channel/' + item.space.id, page.offline)}>
                {item.space.name}
              </a>
            </p>
            <SponsorCredit name={item.sponsorName} />
          </>
        ) : (
          <p>
            {translate(
              item ? 'Public Space' : 'Find the people who love what you love.'
            )}
          </p>
        )}
        <a
          className="button"
          href={href.startsWith('#') ? href : pageHref(href, page.offline)}
        >
          {translate(action)} <span aria-hidden="true">↗</span>
        </a>
      </div>
    </section>
  )
}

function Fixtures({ items }) {
  const { translate, locale } = useWebLanguage()
  const [zone, setZone] = useState('UTC')
  useEffect(() => {
    setZone(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')
  }, [])
  const day = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: zone,
  })
  const clock = new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: zone,
    timeZoneName: 'short',
  })
  const rows = items.map((item) => ({ ...item, start: eventStart(item.start) }))
  const dates = [
    ...new Set(
      rows.map((row) =>
        row.start
          ? day.format(new Date(row.start))
          : translate('Time to be announced')
      )
    ),
  ]
  const [selection, setSelection] = useState('')
  const selected = dates.includes(selection) ? selection : dates[0]
  return (
    <section className="md-fixtures" id="fixtures">
      <div className="md-heading">
        <h2>{translate('Match centre')}</h2>
        <span className="md-ball" aria-hidden="true">
          ⚽︎
        </span>
      </div>
      <div className="md-days">
        {dates.map((date) =>
          dates.length === 1 ? (
            <strong key={date}>{date}</strong>
          ) : (
            <button
              key={date}
              aria-pressed={date === selected}
              onClick={() => setSelection(date)}
            >
              {date}
            </button>
          )
        )}
      </div>
      <ul>
        {rows
          .filter(
            (row) =>
              (row.start
                ? day.format(new Date(row.start))
                : translate('Time to be announced')) === selected
          )
          .map((item) => (
            <li key={item.id}>
              <div className="md-fixture-meta">
                <span>{item.league}</span>
                {item.start && (
                  <time dateTime={item.start}>
                    {clock.format(new Date(item.start))}
                  </time>
                )}
              </div>
              {item.home && item.away ? (
                [item.home, item.away].map((team, i) => (
                  <div key={i} className="md-team">
                    <span aria-hidden="true">
                      <Artwork src={team.logo} />
                    </span>
                    {team.name}
                  </div>
                ))
              ) : (
                <strong>{item.name}</strong>
              )}
            </li>
          ))}
      </ul>
    </section>
  )
}

function SpaceCards({ items, page }) {
  const { translate } = useWebLanguage()
  return (
    <section className="md-section" id="spaces">
      <div className="md-heading">
        <h2>{translate('Around the Spaces')}</h2>
        <a href={pageHref('/spaces', page.offline)}>
          {translate('Explore Spaces')} →
        </a>
      </div>
      <div className="md-cards">
        {items.map((s) => (
          <a
            className="md-room"
            key={s.id}
            href={pageHref('/channel/' + s.id, page.offline)}
          >
            <div className="md-room-art">
              <span aria-hidden="true">{s.name.slice(0, 1)}</span>
              <Artwork src={assetHref(s.image, page.offline)} loading="lazy" />
            </div>
            <div>
              <small>{translate('Public Space')}</small>
              <h3>{s.name}</h3>
            </div>
          </a>
        ))}
      </div>
    </section>
  )
}

const statusGroups = {
  Open: ['started'],
  Upcoming: ['created'],
  Finished: ['completed', 'closed'],
}
function ContestSection({ type, items, page }) {
  const { translate, native } = useWebLanguage()
  const [filter, setFilter] = useState('All')
  const titles = {
    creative: 'Creative spotlight',
    agenda: 'Coming up',
    programme: 'Contest programme',
  }
  const path = (p) => pageHref(p, page.offline)
  const shown =
    filter === 'All'
      ? items
      : items.filter((c) => statusGroups[filter].includes(c.state))
  return (
    <section className={'md-section md-' + type} id={type}>
      <div className="md-heading">
        <h2>{translate(titles[type])}</h2>
        {type === 'programme' && (
          <div
            className="md-filters"
            role="group"
            aria-label={translate('Contest status')}
          >
            {['All', ...Object.keys(statusGroups)].map((value) => (
              <button
                key={value}
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
              >
                {translate(value)}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="md-contests">
        {shown.map((c) => (
          <article className="md-contest" key={c.id}>
            {type !== 'agenda' && (
              <div className="md-contest-art">
                <Artwork
                  src={assetHref(c.image, page.offline)}
                  loading="lazy"
                />
              </div>
            )}
            {type === 'agenda' && (
              <div className="md-date">
                <EventTime value={c.starts} />
              </div>
            )}
            <div>
              <small>
                {native(
                  contestPresentation(c.sourceType, c.sourceVariant).label
                )}
              </small>
              <h3>
                <a href={path('/contest/' + c.id)}>{c.title}</a>
              </h3>
              <a className="md-host" href={path('/channel/' + c.space.id)}>
                {c.space.name}
              </a>
              <SponsorCredit name={c.sponsorName} />
            </div>
          </article>
        ))}
      </div>
      {!shown.length && <p>{translate('No contests with this status.')}</p>}
    </section>
  )
}

function Results({ items, page }) {
  const { translate } = useWebLanguage()
  return (
    <section className="md-section md-results" id="results">
      <h2>{translate('The results are in')}</h2>
      <div className="md-cards">
        {items.map((r) => (
          <a
            key={r.id}
            href={pageHref('/result/' + r.id + '/' + r.memberId, page.offline)}
          >
            <small>{translate('Final result')}</small>
            <h3>{r.contest.title}</h3>
            <p>
              {r.name} · {translate('{count} points', { count: r.score })}
            </p>
            <strong>{translate('View result')} →</strong>
          </a>
        ))}
      </div>
    </section>
  )
}

export function DiscoveryHome({ page, member }) {
  const { translate } = useWebLanguage()
  const feed = useMemberFeed(page.firebase, '', 6)
  function renderSection(section) {
    const { type, items } = section
    switch (type) {
      case 'welcome':
      case 'spotlight_space':
      case 'spotlight_contest':
        return <Spotlight section={section} page={page} member={member} />
      case 'fixtures':
        return <Fixtures items={items} />
      case 'spaces':
        return <SpaceCards items={items} page={page} />
      case 'creative':
      case 'programme':
      case 'agenda':
        return <ContestSection type={type} items={items} page={page} />
      case 'results':
        return <Results items={items} page={page} />
      case 'reward':
        return (
          <section className="md-reward md-section">
            <small>{translate('Fan reward')}</small>
            <h2>{items[0].title}</h2>
            {items[0].path && (
              <a href={pageHref(items[0].path, page.offline)}>
                {translate('View contest')} →
              </a>
            )}
          </section>
        )
      case 'activity':
        return (
          <section id="activity" className="md-section md-activity">
            <h2>{translate('Community activity')}</h2>
            <ActivityList
              rows={feed?.rows?.length ? feed.rows : items}
              offline={page.offline}
            />
          </section>
        )
      case 'inside':
        return (
          <section className="md-section md-inside">
            <h2>{translate('Inside Fans Contest')}</h2>
            <p>
              {translate(
                'A Space is where fans gather. Meet your community, make a prediction together, or follow the results from the sidelines.'
              )}
            </p>
            <a href={pageHref('/help/guide', page.offline)}>
              {translate('Fan guide')} →
            </a>
          </section>
        )
      default:
        return null
    }
  }
  return (
    <>
      <main className="md-home md-inner" id="main" tabIndex={-1}>
        {page.sections.map((s) => (
          <React.Fragment key={s.type}>{renderSection(s)}</React.Fragment>
        ))}
        {page.unavailable && (
          <p role="status" className="md-retry">
            {translate('Some Home updates are temporarily unavailable.')}{' '}
            <a href={pageHref('/', page.offline)}>{translate('Try again')}</a>
          </p>
        )}
        {member && page.firebase && (
          <div id="my-spaces" className="md-section">
            <MySpaces config={page.firebase} />
          </div>
        )}
        {feed?.rows?.length > 0 &&
          !page.sections.some((s) => s.type === 'activity') &&
          renderSection({ type: 'activity', items: feed.rows })}
      </main>
    </>
  )
}
