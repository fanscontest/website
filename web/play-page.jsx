import { FormatMark } from './format-mark'
import React, { useEffect, useState } from 'react'
import { contestPresentation } from './formats.mjs'
import { accountHref } from './account-nav'
import { Artwork } from './artwork'
import { EventTime } from './activity-list'
import { exploreHref, exploreOptions, sampleResults } from './explore.mjs'
import { assetHref, pageHref } from './links.mjs'
import { openOnWeb, playStatus } from './play-model.mjs'
import { SponsorCredit } from './sponsor-credit'
import { useWebLanguage } from './web-language'

function contestHref(c, page, enter = false) {
  return (
    pageHref('/contest/' + c.id, page.offline) +
    (enter && openOnWeb(c, page.asOf)
      ? '?view=entry'
      : c.publicShowcase
        ? '#showcase'
        : '')
  )
}
function HostSpace({ contest, page, className }) {
  return (
    <a
      className={className}
      href={pageHref('/channel/' + contest.space.id, page.offline)}
    >
      {contest.space.name} ↗
    </a>
  )
}
function Feature({ contest: c, page, member }) {
  const { translate: t, native } = useWebLanguage()
  const fixtures = c.id === page.featureId ? page.fixtures || [] : []
  const canEnter = Boolean(member || page.sampleMode)
  const total = fixtures.reduce((sum, f) => sum + f.picks, 0)
  const words = c.title.trim().split(/\s+/)
  const ending = words.pop()
  const open = openOnWeb(c, page.asOf)
  const prediction = c.sourceType === 'prediction'
  return (
    <section className="matchweek" aria-labelledby="featured-contest">
      <div className="poster">
        <Artwork
          className="poster-art"
          src={assetHref(c.image, page.offline)}
          fetchPriority="high"
        />
        <HostSpace className="space-tag" contest={c} page={page} />
        <div className="poster-type">
          <p className="caps">
            <i className="signal" />
            {native(contestPresentation(c.sourceType, c.sourceVariant).label)}
          </p>
          <h2 id="featured-contest">
            {words.length > 0 && (
              <>
                {words.join(' ')}
                <br />
              </>
            )}
            <i>{ending}</i>
          </h2>
          {c.description && <p>{c.description}</p>}
          <SponsorCredit name={c.sponsorName} />
        </div>
      </div>
      <div className="fixture-cab">
        <div className="caprow">
          <span className="caps">
            {t(prediction ? 'Prediction slip' : 'Contest details')}
          </span>
          <span className="state">{t(playStatus(c, page.asOf))}</span>
        </div>
        <h3>
          {t(
            fixtures.length
              ? 'On the slip'
              : open
                ? 'How to play'
                : 'About this contest'
          )}
        </h3>
        {fixtures.length > 0 ? (
          <div className="fixture-strip">
            {fixtures.slice(0, 3).map((f, i) => (
              <div className="fixture" key={i}>
                <span aria-hidden="true" className={'fixture-number tone-' + i}>
                  {String(i + 1).padStart(2, '0')}
                </span>
                <div>
                  <strong>{f.name}</strong>
                  <small>
                    <EventTime value={f.start} />
                  </small>
                </div>
                <b>
                  {t(f.picks === 1 ? '1 pick' : '{count} picks', {
                    count: f.picks,
                  })}
                </b>
              </div>
            ))}
            {fixtures.length > 3 && (
              <small>
                {t('{count} more events', { count: fixtures.length - 3 })}
              </small>
            )}
          </div>
        ) : (
          <p>
            {t(
              open
                ? prediction
                  ? 'Choose an outcome for each question on the host’s slip.'
                  : 'Enrol, meet your assigned group and exchange your codes.'
                : 'Visit the contest to see its details and follow the results.'
            )}
          </p>
        )}
        <a className="solid" href={contestHref(c, page, canEnter)}>
          {t(
            !canEnter
              ? 'View contest'
              : total
                ? 'Open the {count}-pick slip'
                : open
                  ? prediction
                    ? 'Open prediction slip'
                    : c.sourceType === 'creative' ? 'Open Creative contest' : 'Open Code Swap'
                  : 'View contest',
            { count: total }
          )}
          <span aria-hidden="true">→</span>
        </a>
        {open && c.ends && (
          <p className="deadline">
            {t('Entries close')} · <EventTime value={c.ends} />
          </p>
        )}
        {member && (prediction || c.sourceType === 'checkin') && (
          <a
            href={pageHref(
              '/host/new/' + (prediction ? 'prediction' : 'code-swap'),
              page.offline
            )}
            className="cab-host"
          >
            {t(prediction ? 'Build a slip for your Space' : 'Host a Code Swap')}{' '}
            ↗
          </a>
        )}
      </div>
    </section>
  )
}

function formatStyle(c) {
  if (c.sourceType === 'checkin') return 'music'
  if (c.sourceType === 'creative') return 'gallery'
  if (c.sourceVariant === 'moment') return 'cinema'
  return 'other'
}
function AroundSpaces({ rows, page, canEnter }) {
  const { translate: t, native } = useWebLanguage()
  const cards = []
  for (const style of ['music', 'gallery', 'cinema']) {
    const item =
      rows.find((c) => formatStyle(c) === style && c.publicShowcase) ||
      rows.find((c) => formatStyle(c) === style)
    if (item) cards.push(item)
  }
  for (const c of rows)
    if (cards.length < 3 && !cards.includes(c)) cards.push(c)
  if (!cards.length) return null
  const sharedCover = cards.length > 1 && cards.every(c => c.image === cards[0].image)
  return (
    <section className="shelf">
      <div className="sec-head">
        <h2>
          {t('Around the Spaces')}
          <span>.</span>
        </h2>
        <a href="#contest-floor">{t('Browse contests')} ↓</a>
      </div>
      <div className={sharedCover ? 'spotlights compact-shelf' : 'spotlights'}>
        {cards.map((c) => {
          const type = formatStyle(c),
            format = native(
              contestPresentation(c.sourceType, c.sourceVariant).label
            )
          const isRoom =
            canEnter && c.sourceType === 'checkin' && openOnWeb(c, page.asOf)
          const cover = (
            <Artwork src={assetHref(c.image, page.offline)} loading="lazy" />
          )
          return (
            <article className={'spot ' + type} key={c.id}>
              {sharedCover ? (
                <FormatMark type={c.sourceVariant || c.sourceType} />
              ) : type === 'music' && c.image !== '/assets/afrobeats.jpg' ? (
                <div className="swap-passes" aria-hidden="true">
                  {cover}
                  <span>⇄</span>
                </div>
              ) : type === 'music' ? (
                <div aria-hidden="true" className="sleeve">
                  <div className="record" />
                  <div className="cover-print">
                    {cover}
                    <b>
                      Side
                      <br />
                      <i>A.</i>
                    </b>
                  </div>
                </div>
              ) : (
                <div
                  aria-hidden="true"
                  className={type === 'cinema' ? 'film' : 'card-photo'}
                >
                  {cover}
                </div>
              )}
              <div className="spot-body">
                <span className="caps">
                  {format} · {t(playStatus(c, page.asOf))}
                </span>
                <h3>{c.title}</h3>
                <HostSpace className="by" contest={c} page={page} />
                <SponsorCredit name={c.sponsorName} />
                {c.description && <p>{c.description}</p>}
                <a className="spot-go" href={contestHref(c, page, isRoom)}>
                  {t(
                    isRoom
                      ? 'Open Code Swap'
                      : c.publicShowcase === 'gallery'
                        ? 'Walk the gallery'
                        : c.publicShowcase === 'moment'
                          ? 'See the reveal'
                          : 'View contest'
                  )}{' '}
                  <span>→</span>
                </a>
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}

function HostDesk({ page, welcome, member }) {
  const { translate: t } = useWebLanguage()
  const [format, setFormat] = useState('prediction')
  const prediction = format === 'prediction'
  return (
    <section
      id="host-desk"
      className={welcome ? 'studio play-welcome' : 'studio'}
    >
      <div className="studio-copy">
        <p className="caps">{t('The host desk')}</p>
        <h2>
          {t('Host the next round')}
          <i>.</i>
        </h2>
        <p>{t('Bring your people together. What would you like to host?')}</p>
        <div
          className="studio-tabs"
          role="group"
          aria-label={t('Contest format')}
        >
          {['prediction', 'code-swap'].map((key) => (
            <button
              key={key}
              aria-pressed={format === key}
              onClick={() => setFormat(key)}
            >
              {t(key === 'prediction' ? 'Prediction' : 'Code Swap')}
            </button>
          ))}
        </div>
      </div>
      <div className="studio-preview" aria-live="polite">
        <small className="caps">
          {t(prediction ? 'Prediction builder' : 'Code Swap setup')}
        </small>
        <h3>
          {t(
            prediction ? 'Build a matchweek slip' : 'Bring your group together'
          )}
        </h3>
        <p>
          {t(
            prediction
              ? 'Pick events, choose questions, and set the points your fans can earn.'
              : 'Choose a Space and set the schedule. Fans enrol, receive a group, and exchange their assigned codes.'
          )}
        </p>
        <a
          className="studio-start"
          href={
            member
              ? pageHref('/host/new/' + format, page.offline)
              : accountHref('/signup', { ...page, next: '/host/new/' + format })
          }
        >
          {t(
            member
              ? prediction
                ? 'Create a prediction'
                : 'Create a Code Swap'
              : 'Sign up to host'
          )}{' '}
          →
        </a>
      </div>
    </section>
  )
}

export function PlayPage({ page, member }) {
  const { translate: t, native } = useWebLanguage()
  const [local, setLocal] = useState(null)
  useEffect(() => {
    if (page.offline && page.catalog) {
      const options = exploreOptions(
        new URLSearchParams(location.search),
        '/play'
      )
      setLocal({ options, ...sampleResults(page.catalog, options) })
    }
  }, [page])
  const { options, rows, next, unavailable } = local || page
  const { view, q, region, cursor, problem } = options
  const canEnter = Boolean(member || page.sampleMode)
  const daily = view === 'daily'
  const browse = !daily && !q && !cursor && !problem
  const shelfRows = rows.length ? rows : page.highlights || []
  const featured =
    browse && (shelfRows.find((c) => c.id === page.featureId) || shelfRows[0])
  const href = (params) => exploreHref(params, page.offline, '/play')
  const query = new URL(page.canonical).searchParams
  const statuses = ['All', 'Open', 'Upcoming', 'Finished']
  const [status, setStatus] = useState(
    statuses.includes(query.get('status')) ? query.get('status') : 'All'
  )
  const [web, setWeb] = useState(query.get('web') === '1')
  function floorHref(params) {
    return (
      href(params) +
      (status !== 'All' ? '&status=' + status : '') +
      (web ? '&web=1' : '') +
      '#contest-floor'
    )
  }
  const shown = rows.filter(
    (c) =>
      (status === 'All' || playStatus(c, page.asOf) === status) &&
      (!web || openOnWeb(c, page.asOf))
  )
  const action = pageHref('/play', page.offline)
  function submitFile(event) {
    event.preventDefault()
    window.location.assign(
      action + '?' + new URLSearchParams(new FormData(event.currentTarget))
    )
  }
  return (
    <main className="play-floor" id="main" tabIndex={-1}>
      <div className="play-mast">
        <h1>
          {t('Play')}
          <span>.</span>
        </h1>
        <nav aria-label={t('Play sections')}>
          <a
            href={href({ view: 'contests', region })}
            aria-current={!daily ? 'page' : undefined}
          >
            {t('Discover')}
          </a>
          <a
            href={href({ view: 'daily', region })}
            aria-current={daily ? 'page' : undefined}
          >
            {t('Daily contests')}
          </a>
          {member && (
            <>
              <a href={pageHref('/buddy-boards', page.offline)}>
                {t('Buddy Boards')}
              </a>
              <a href={pageHref('/tournaments', page.offline)}>
                {t('Tournaments')}
              </a>
            </>
          )}
        </nav>
        {member && (
          <a className="host-link" href={pageHref('/host', page.offline)}>
            <span aria-hidden="true">＋ </span>
            {t('Host a contest')}
          </a>
        )}
      </div>
      {featured && <Feature contest={featured} page={page} member={member} />}
      {featured && (
        <AroundSpaces
          canEnter={canEnter}
          rows={shelfRows.filter((c) => c.id !== featured.id)}
          page={page}
        />
      )}
      {browse && <HostDesk member={member} page={page} welcome={!featured} />}
      <section className="directory" id="contest-floor">
        <div className="sec-head">
          <h2>
            {t(daily ? 'Daily contests' : 'Contest floor')}
            <span>.</span>
          </h2>
          <form
            className="play-search"
            role="search"
            method="get"
            action={action}
            onSubmit={page.offline ? submitFile : undefined}
          >
            <input type="hidden" name="view" value={view} />
            {status !== 'All' && (
              <input type="hidden" name="status" value={status} />
            )}
            {web && <input type="hidden" name="web" value="1" />}
            {!daily && (
              <input
                aria-label={t('Contest title or Space name')}
                name="q"
                type="search"
                key={q}
                defaultValue={q}
                maxLength={120}
                placeholder={t('Contest title or Space name')}
              />
            )}
            <label>
              <span className="sr-only">{t('Browse by country')}</span>
              {page.countries.length > 0 ? (
                <select key={region} name="region" defaultValue={region}>
                  {!page.countries.some((c) => c.code === region) && (
                    <option>{region}</option>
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
                  pattern="[A-Za-z]{2}"
                  maxLength="2"
                  required
                />
              )}
            </label>
            <button type="submit">{t(daily ? 'Apply' : 'Search')}</button>
          </form>
        </div>
        {q && (
          <p>
            {t('Results for “')}
            {q}” · <a href={href({ view, region })}>{t('Clear search')}</a>
          </p>
        )}
        <div className="tools">
          <div
            className="switches"
            role="group"
            aria-label={t('Contest status')}
          >
            {statuses.map((v) => (
              <button
                key={v}
                aria-pressed={v === status}
                onClick={() => setStatus(v)}
              >
                {t(v)}
              </button>
            ))}
          </div>
          <label className="web-only">
            <input
              type="checkbox"
              checked={web}
              onChange={(e) => setWeb(e.target.checked)}
            />
            {t('Open for web play')}
          </label>
        </div>
        {problem ? (
          <p role="status">{t(problem)}</p>
        ) : unavailable ? (
          <p role="status">
            {t('Contests temporarily unavailable.')}{' '}
            <a href={href(options)}>{t('Try again')}</a>
          </p>
        ) : shown.length ? (
          <div className="lineup">
            {shown.map((c) => {
              const label = native(
                  contestPresentation(c.sourceType, c.sourceVariant).label
                ),
                style = formatStyle(c)
              return (
                <article className="entry" key={c.id}>
                  <span aria-hidden="true" className={'mark ' + style}>
                    {{ music: '⇄', gallery: '▧', cinema: '◫' }[style] ||
                      label.slice(0, 1)}
                  </span>
                  <div className="entry-name">
                    <small>
                      {label} · <HostSpace contest={c} page={page} />
                    </small>
                    <h3>
                      <a href={contestHref(c, page)}>{c.title}</a>
                    </h3>
                    <SponsorCredit name={c.sponsorName} />
                  </div>
                  <span className="entry-meta">
                    <EventTime value={c.starts} />
                  </span>
                  <span className="state">{t(playStatus(c, page.asOf))}</span>
                  <a className="entry-go" href={contestHref(c, page, canEnter)}>
                    {t(
                      canEnter && openOnWeb(c, page.asOf)
                        ? c.sourceType === 'prediction'
                          ? 'Open slip'
                          : c.sourceType === 'creative' ? 'Open Creative contest' : 'Open Code Swap'
                        : 'View contest'
                    )}{' '}
                    →
                  </a>
                </article>
              )
            })}
          </div>
        ) : (
          <p role="status">
            {t(
              status !== 'All' || web
                ? 'No contests with this status.'
                : daily
                  ? 'No daily contests to show.'
                  : q
                    ? 'No contests match your search.'
                    : 'No public contests in this country yet.'
            )}{' '}
            {(status !== 'All' || web) && (
              <button
                onClick={() => {
                  setStatus('All')
                  setWeb(false)
                }}
              >
                {t('Clear filters')}
              </button>
            )}
          </p>
        )}
        <nav className="directory-pages" aria-label={t('Result pages')}>
          {cursor && (
            <a href={floorHref({ view, region, q })}>{t('First page')}</a>
          )}
          {next && (
            <a rel="next" href={floorHref({ ...options, cursor: next })}>
              {t('Next page')}
            </a>
          )}
        </nav>
      </section>
    </main>
  )
}
