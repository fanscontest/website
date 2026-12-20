import React, { useEffect, useState } from 'react'
import { useWebLanguage } from './web-language'
import { connect } from './space-membership'
import { Artwork } from './artwork'
import { assetHref, pageHref } from './links.mjs'
import { contestPresentation } from './formats.mjs'
import { EventTime } from './activity-list'
import {
  interests,
  spaceTopics,
  directoryOptions,
  directoryQuery,
  sampleDirectory,
} from './spaces-directory.mjs'

function Emblem({ space }) {
  const words = space.name.trim().split(/\s+/u).slice(0, 3)
  const initials = words
    .map((w) => Array.from(w)[0])
    .join('')
    .toLocaleUpperCase()
  const shade = Array.from(space.id).reduce(
    (n, c) => (n + c.codePointAt(0)) % 5,
    0
  )
  return (
    <span aria-hidden="true" className={'sd-emblem tone-' + shade}>
      {initials}
    </span>
  )
}
function Cover({ space, offline, priority = false }) {
  return (
    <>
      <span className="sd-fallback">
        <Emblem space={space} />
      </span>
      <Artwork
        src={assetHref(space.image, offline)}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : undefined}
      />
    </>
  )
}
function SpaceMeta({ space }) {
  const { translate } = useWebLanguage()
  return [
    spaceTopics(space)
      .map((t) => translate(t))
      .join(', '),
    space.regions?.join(', ') || translate('Worldwide'),
  ]
    .filter(Boolean)
    .join(' · ')
}
const spaceLink = (s, page) =>
  pageHref((s.restricted ? '/spaces/' : '/channel/') + s.id, page.offline)
function MemberCount({ space }) {
  const { translate, locale } = useWebLanguage()
  if (!Number.isFinite(space.members)) return null
  return (
    <span>
      {space.members.toLocaleString(locale)}{' '}
      {translate(space.members === 1 ? 'Member' : 'Members')}
    </span>
  )
}
function Discover({ page, directory, url }) {
  const { translate } = useWebLanguage()
  const { options, rows, next, unavailable } = directory
  const { q, region, interest, cursor, problem } = options
  const featured =
    !unavailable && !problem && !q && !interest && !cursor ? rows[0] : null
  const cards =
    featured && rows.length > 1 ? rows.slice(1) : featured ? [] : rows
  return (
    <>
      {featured && (
        <section className="sd-focus">
          <div className="sd-portrait">
            <Cover space={featured} offline={page.offline} priority />
            {featured.owner && (
              <div className="sd-caption">
                <Emblem space={featured} />
                <div>
                  <strong>
                    {translate('Hosted by')} {featured.owner}
                  </strong>
                  <small>
                    <SpaceMeta space={featured} />
                  </small>
                </div>
              </div>
            )}
          </div>
          <div className="sd-invite">
            <small>{translate('Space in focus')}</small>
            <h2>
              {featured.name}
              <i>.</i>
            </h2>
            {featured.invitation && <p>{featured.invitation}</p>}
            <div className="sd-actions">
              <a className="sd-visit" href={spaceLink(featured, page)}>
                {translate('Visit Space')} ↗
              </a>
              <MemberCount space={featured} />
            </div>
          </div>
        </section>
      )}
      <section>
        <div className="sd-section-head">
          <h2>{translate('Discover Spaces')}</h2>
          <nav aria-label={translate('Interest')} className="sd-filters">
            {['', ...interests].map((t) => (
              <a
                key={t}
                href={url('discover', { ...options, interest: t, cursor: '' })}
                aria-current={interest === t ? 'true' : undefined}
              >
                {translate(t || 'All')}
              </a>
            ))}
          </nav>
        </div>
        {problem || unavailable ? (
          <p role="status">
            {translate(
              problem
                ? 'Choose a country and start a new search.'
                : 'Featured Spaces are temporarily unavailable.'
            )}{' '}
            <a href={problem ? url('discover', {}) : url('discover', options)}>
              {translate(problem ? 'Clear search' : 'Try again')}
            </a>
          </p>
        ) : cards.length > 0 ? (
          <div className="sd-cards">
            {cards.map((s) => (
              <a className="sd-card" key={s.id} href={spaceLink(s, page)}>
                <div className="sd-cover">
                  <Cover space={s} offline={page.offline} />
                </div>
                <div className="sd-card-body">
                  <Emblem space={s} />
                  <small>
                    <SpaceMeta space={s} />
                  </small>
                  <h3>{s.name}</h3>
                  {(s.invitation || s.owner) && (
                    <p>
                      {s.invitation || translate('Hosted by') + ' ' + s.owner}
                    </p>
                  )}
                  <div className="sd-card-foot">
                    <MemberCount space={s} />
                    <span aria-hidden="true">↗</span>
                  </div>
                </div>
              </a>
            ))}
          </div>
        ) : (
          !featured && (
            <p>
              {translate(
                next
                  ? 'No public results on this page.'
                  : 'No Spaces match this search.'
              )}{' '}
              <a href={url('discover', {})}>{translate('Clear search')}</a>
            </p>
          )
        )}
        {(cursor || next) && (
          <nav className="directory-pages">
            {cursor && (
              <a href={url('discover', { ...options, cursor: '' })}>
                {translate('First page')}
              </a>
            )}
            {next && (
              <a
                rel="next"
                href={url('discover', { ...options, cursor: next })}
              >
                {translate('Next page')}
              </a>
            )}
          </nav>
        )}
      </section>
    </>
  )
}
function DirectorySearch({ page, options }) {
  const { translate } = useWebLanguage()
  return (
    <form
      className="sd-search"
      action={pageHref('/spaces', page.offline)}
      method="get"
      key={options.q + ':' + options.region}
    >
      <input type="hidden" name="tab" value="discover" />
      {options.interest && (
        <input type="hidden" name="interest" value={options.interest} />
      )}
      {page.demo && <input type="hidden" name="preview" value="member" />}
      <input
        id="search"
        type="search"
        name="q"
        aria-label={translate('Search Spaces')}
        placeholder={translate('Search Spaces')}
        defaultValue={options.q}
        maxLength={120}
      />
      {page.countries.length ? (
        <select
          name="region"
          aria-label={translate('Browse by country')}
          defaultValue={options.region}
        >
          <option value="WORLD">{translate('Worldwide')}</option>
          {options.region !== 'WORLD' &&
            !page.countries.some((c) => c.code === options.region) && (
              <option>{options.region}</option>
            )}
          {page.countries.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
      ) : (
        <input
          aria-label={translate('Two-letter country code')}
          name="region"
          defaultValue={options.region}
          maxLength={5}
        />
      )}
      <button aria-label={translate('Search')}>
        <svg
          aria-hidden="true"
          width="19"
          height="19"
          viewBox="0 0 24 24"
          stroke="currentColor"
          fill="none"
          strokeWidth="2"
        >
          <circle cx="10" cy="10" r="6.5" />
          <path d="m15 15 6 6" />
        </svg>
      </button>
    </form>
  )
}

function SpaceBoard({ space, page, actor, compact = false, onPick }) {
  const { translate, native } = useWebLanguage()
  const [data, setData] = useState(null),
    [error, setError] = useState(false),
    [attempt, retry] = useState(0)
  useEffect(() => {
    let active = true
    if (page.demo) return
    setError(false)
    setData(null)
    actor.session
      .community(actor.user, 'space/' + space.id + '/board')
      .then((value) => {
        if (active) setData(value)
      })
      .catch(() => {
        if (active) setError(true)
      })
    return () => {
      active = false
    }
  }, [space.id, page.demo, actor, attempt])
  const board = page.demo
    ? { space, contests: page.demo.boards[space.id] || [] }
    : data
  const s = board?.space || space,
    posts = board?.contests || []
  if (compact)
    return (
      <button className="sd-other" onClick={onPick}>
        <Emblem space={s} />
        <span>
          <small>{s.name}</small>
          <strong>{posts[0]?.name || translate('Visit Space')}</strong>
        </span>
        <span aria-hidden="true">→</span>
      </button>
    )
  return (
    <>
      <article className="sd-member-feature">
        <div className="sd-banner">
          <Cover space={s} offline={page.offline} priority />
        </div>
        <div className="sd-identity">
          <Emblem space={s} />
          <div>
            <small>{board ? <SpaceMeta space={s} /> : null}</small>
            <h2>{s.name}</h2>
          </div>
          {board && (
            <a className="sd-visit" href={spaceLink(s, page)}>
              {translate('Visit Space')} ↗
            </a>
          )}
        </div>
      </article>
      <section className="sd-board">
        <h2>{translate('On the board')}</h2>
        {error ? (
          <p role="alert">
            {translate('Could not load this Space.')}{' '}
            <button onClick={() => retry((n) => n + 1)}>
              {translate('Try again')}
            </button>
          </p>
        ) : !board ? (
          <p role="status">{translate('Loading…')}</p>
        ) : posts.length ? (
          posts.map((c) => (
            <a
              key={c.id}
              className="sd-notice"
              href={pageHref('/contest/' + c.id, page.offline)}
            >
              <span aria-hidden="true" className="sd-note-icon">
                ✦
              </span>
              <span>
                <small>
                  {native(
                    contestPresentation(c.sourceType, c.sourceVariant).label
                  )}
                  {c.state === 'completed' && <> · {translate('Finished')}</>}
                  {c.state === 'created' && <> · {translate('Upcoming')}</>}
                  {c.start && (
                    <>
                      {' '}
                      · <EventTime value={c.start} />
                    </>
                  )}
                </small>
                <strong>{c.name}</strong>
              </span>
              <span aria-hidden="true">↗</span>
            </a>
          ))
        ) : (
          <p>{translate('No contests to show.')}</p>
        )}
      </section>
    </>
  )
}
function useRoster(actor, tab, demo) {
  const [list, setList] = useState(null),
    [pageRequest, setRequest] = useState({ cursor: '', attempt: 0 })
  useEffect(() => {
    if (!actor || demo) return
    let active = true
    const { cursor } = pageRequest
    setList((prev) => ({ ...prev, error: false, busy: true }))
    async function readPage() {
      const seen = new Set()
      let after = cursor
      while (active && !seen.has(after)) {
        seen.add(after)
        const data =
          tab === 'hosting'
            ? await actor.session.community(
                actor.user,
                'owned' + (after ? '?cursor=' + encodeURIComponent(after) : '')
              )
            : await actor.session.mySpaces(actor.user, after)
        const rows = tab === 'hosting' ? data.rows : data.spaces
        if (rows.length || !data.next) return data
        after = data.next
      }
      throw new Error('Invalid Space pagination')
    }
    const read = readPage()
    read
      .then((data) => {
        if (!active) return
        const rows = tab === 'hosting' ? data.rows : data.spaces
        setList((prev) => {
          const merged = new Map(
            (cursor ? prev?.rows || [] : []).map((s) => [s.id, s])
          )
          for (const s of rows) merged.set(s.id, s)
          return {
            rows: [...merged.values()],
            next: data.next !== cursor ? data.next : null,
            busy: false,
          }
        })
      })
      .catch(() => {
        if (active) setList((prev) => ({ ...prev, error: true, busy: false }))
      })
    return () => {
      active = false
    }
  }, [actor, tab, demo, pageRequest])
  return {
    list: demo ? { rows: tab === 'hosting' ? demo.hosted : demo.joined } : list,
    load: (cursor) =>
      setRequest((prev) => ({
        cursor: cursor || '',
        attempt: prev.attempt + 1,
      })),
    retry: () => setRequest((prev) => ({ ...prev, attempt: prev.attempt + 1 })),
  }
}

function DirectoryView({ page, actor, requested, directory, ready }) {
  const { translate } = useWebLanguage()
  const roster = useRoster(
    requested === 'discover' ? null : actor,
    requested === 'hosting' ? 'hosting' : 'joined',
    page.demo
  )
  const { list } = roster
  const tab = requested || (list?.rows?.length ? 'joined' : 'discover')
  const [picked, setPicked] = useState(null)
  const rows = list?.rows || [],
    selected = rows.find((s) => s.id === picked) || rows[0]
  const url = (tab, options = {}) =>
    pageHref('/spaces', page.offline) +
    directoryQuery(options, tab) +
    (page.demo ? '&preview=member' : '')
  const signed = !!actor || !!page.demo
  const heading =
    tab === 'discover'
      ? 'Find your people'
      : tab === 'hosting'
        ? 'Spaces you host'
        : 'Your Spaces'
  const login =
    pageHref('/login', page.offline) +
    (page.offline ? '' : '?next=' + encodeURIComponent('/spaces?tab=' + tab))
  return (
    <main id="main" tabIndex={-1} className="sd-page">
      <div className="sd-top">
        <div>
          <small>{translate('Spaces')}</small>
          <h1>
            {translate(heading)}
            <i>.</i>
          </h1>
        </div>
        {tab === 'discover' ? (
          <DirectorySearch page={page} options={directory.options} />
        ) : (
          signed && (
            <a
              className="sd-create"
              href={pageHref('/spaces/new', page.offline)}
            >
              ＋ {translate('Create a Space')}
            </a>
          )
        )}
      </div>
      <nav className="sd-tabs" aria-label={translate('Spaces')}>
        {[
          ['discover', 'Discover'],
          ...(signed
            ? [
                ['joined', 'Your Spaces'],
                ['hosting', 'Hosting'],
              ]
            : []),
        ].map(([key, label]) => (
          <a
            key={key}
            href={url(key)}
            aria-current={tab === key ? 'page' : undefined}
          >
            {translate(label)}
          </a>
        ))}
      </nav>
      {tab === 'discover' && !requested && list?.error && (
        <p role="alert">
          {translate('Could not load your Spaces.')}{' '}
          <button onClick={roster.retry}>{translate('Try again')}</button>
        </p>
      )}
      {tab === 'discover' ? (
        <Discover page={page} directory={directory} url={url} />
      ) : !signed ? (
        ready ? (
          <p>
            <a href={login}>{translate('Log in')}</a> ·{' '}
            {translate('Your Spaces')}
          </p>
        ) : (
          <p role="status">{translate('Loading…')}</p>
        )
      ) : (
        <div className="sd-member-grid">
          <aside>
            <h2>
              {translate(
                tab === 'hosting' ? 'Spaces you host' : 'Your communities'
              )}
            </h2>
            <div className="sd-roster">
              {rows.map((s) => (
                <button
                  key={s.id}
                  aria-pressed={selected?.id === s.id}
                  onClick={() => setPicked(s.id)}
                >
                  <Emblem space={s} />
                  <strong>{s.name}</strong>
                  <span aria-hidden="true">›</span>
                </button>
              ))}
            </div>
            {list?.error && (
              <p role="alert">
                {translate('Could not load your Spaces.')}{' '}
                <button onClick={roster.retry}>{translate('Try again')}</button>
              </p>
            )}
            {list?.next && !list.error && (
              <button
                disabled={list.busy}
                onClick={() => roster.load(list.next)}
              >
                {translate('Show more')}
              </button>
            )}
            <a className="sd-discover-link" href={url('discover')}>
              {translate('Discover Spaces')} →
            </a>
          </aside>
          <div>
            {selected ? (
              <>
                <SpaceBoard
                  key={selected.id}
                  space={selected}
                  page={page}
                  actor={actor}
                />
                {rows.length > 1 && (
                  <section>
                    <h2>{translate('From your other Spaces')}</h2>
                    <div className="sd-others">
                      {rows
                        .filter((s) => s.id !== selected.id)
                        .slice(0, 2)
                        .map((s) => (
                          <SpaceBoard
                            key={s.id}
                            compact
                            space={s}
                            page={page}
                            actor={actor}
                            onPick={() => setPicked(s.id)}
                          />
                        ))}
                    </div>
                  </section>
                )}
              </>
            ) : (
              <p role="status">
                {translate(
                  !list || list.busy
                    ? 'Loading…'
                    : list.error
                      ? 'Could not load your Spaces.'
                      : tab === 'hosting'
                        ? 'No Spaces to show.'
                        : 'No joined Spaces on this page.'
                )}
              </p>
            )}
          </div>
        </div>
      )}
    </main>
  )
}
export function SpacesDirectory({ page }) {
  const [actor, setActor] = useState(null),
    [ready, setReady] = useState(!page.firebase)
  const [offlineSearch, setSearch] = useState(null)
  useEffect(() => {
    if (page.offline) setSearch(window.location.search)
    if (!page.firebase) return
    let active = true,
      stop
    connect(page.firebase)
      .then((session) => {
        if (active)
          stop = session.authChanges((user) => {
            if (active) {
              setActor(user ? { session, user } : null)
              setReady(true)
            }
          })
      })
      .catch(() => {
        if (active) setReady(true)
      })
    return () => {
      active = false
      stop?.()
    }
  }, [page.firebase, page.offline])
  const params = new URLSearchParams(
    offlineSearch ?? new URL(page.canonical).search
  )
  const options = directoryOptions(params)
  const directory =
    offlineSearch !== null
      ? {
          options,
          rows: options.problem
            ? []
            : sampleDirectory(page.sampleDirectory || [], options),
        }
      : page
  const explicit = params.get('tab')
  const requested = ['joined', 'hosting', 'discover'].includes(explicit)
    ? explicit
    : ['region', 'interest', 'q', 'cursor', 'view'].some((k) => params.has(k))
      ? 'discover'
      : null
  return (
    <DirectoryView
      key={(actor?.user.uid || 'guest') + ':' + (requested || 'auto')}
      page={page}
      actor={actor}
      requested={requested}
      directory={directory}
      ready={ready}
    />
  )
}
