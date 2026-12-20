import { AccountLayout } from './account-layout'
import { useWebLanguage } from './web-language'
import { SponsorCredit } from './sponsor-credit'
import React, { useEffect, useRef, useState } from 'react'
import { accountHref } from './account-nav'
import { connect } from './space-membership'
import { SpaceForm, TeamForm } from './community-forms'
import { periods } from './space-lists.mjs'

const tabs = {
  detail: 'Overview',
  members: 'Members',
  contests: 'Contests',
  teams: 'Team sets',
  standings: 'Leaderboard',
}
function readInvite(page) {
  const key = 'fc.invite.' + page.section + '.' + page.id
  const code = new URLSearchParams(location.hash.slice(1)).get('accessCode')
  if (code) {
    sessionStorage.setItem(key, code)
    history.replaceState(null, '', location.pathname + location.search)
  }
  return { key, code: sessionStorage.getItem(key) || '' }
}

function SpaceTools({ page, user, session, invite, ContestPage }) {
  const { translate } = useWebLanguage()
  const { section, id } = page
  const params = new URL(page.canonical).searchParams
  const tab = Object.hasOwn(tabs, params.get('view'))
    ? params.get('view')
    : 'detail'
  const cursor = params.get('cursor'),
    period = params.get('window') || 'lifetime'
  const [data, setData] = useState(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const [revision, reload] = useState(0),
    [editing, setEditing] = useState(null)
  const [notice, setNotice] = useState('')
  const active = useRef(false),
    lock = useRef(false)
  const root = 'space/' + id + '/'
  const api = (path, method, fields, key) =>
    session.community(user, path, method, fields, key)
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])
  useEffect(() => {
    let current = true
    async function load() {
      const query = new URLSearchParams()
      if (cursor) query.set('cursor', cursor)
      if (tab === 'standings') query.set('window', period)
      const suffix = query.size ? '?' + query : ''
      if (section === 'space') {
        const space = await api(root + 'detail')
        if (space.locked || tab === 'detail') return { space }
        return { space, list: await api(root + tab + suffix) }
      }
      if (section === 'contest') return { contest: await api('contest/' + id) }
      return {
        list: await api((section === 'create' ? 'defaults' : section) + suffix),
      }
    }
    setData(null)
    setError('')
    load()
      .then((result) => {
        if (current) setData(result)
      })
      .catch((e) => {
        if (current) setError(e.message)
      })
    return () => {
      current = false
    }
  }, [session, user, section, id, tab, cursor, period, revision])
  async function act(work, message) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await work()
      if (active.current) {
        setEditing(null)
        setData(null)
        setNotice(message || '')
        reload((n) => n + 1)
      }
    } catch (e) {
      if (active.current) setError(e.message)
    } finally {
      lock.current = false
      if (active.current) setBusy(false)
    }
  }
  function href(view, next, currPeriod) {
    const query = new URLSearchParams()
    if (view && view !== 'detail') query.set('view', view)
    if (next) query.set('cursor', next)
    if (currPeriod) query.set('window', currPeriod)
    return location.pathname + (query.size ? '?' + query : '')
  }
  const { space, list, contest } = data || {}
  const locked = space?.locked ? space : contest?.locked ? contest : null
  const next = list?.next && (
    <a href={href(tab, list.next, tab === 'standings' ? period : null)}>
      {translate('Next page')}
    </a>
  )
  if (contest && !contest.locked)
    return (
      <ContestPage
        member={user}
        page={{ ...page, ...contest, spaceHref: '/spaces/' + contest.space.id }}
      />
    )
  return (
    <CommunityLayout>
      <section className="panel settings-panel">
        <h1>{space?.name || page.title}</h1>
        {notice && <p role="status">{translate(notice)}</p>}
        {error && (
          <p role="alert">
            {translate(error)}{' '}
            <button
              type="button"
              className="share"
              onClick={() => reload((n) => n + 1)}
            >
              {translate('Refresh')}
            </button>
          </p>
        )}
        {!data && !error && <p role="status">{translate('Loading…')}</p>}
        {locked &&
          (locked.status === 'none' ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const code = new FormData(e.currentTarget).get('access_code')
                act(async () => {
                  await api(
                    'space/' + (contest?.spaceId || id) + '/join',
                    'POST',
                    { access_code: code }
                  )
                  sessionStorage.removeItem(invite.key)
                }, 'Membership updated.')
              }}
            >
              <fieldset disabled={busy}>
                <legend>{translate('Join with an invitation')}</legend>
                <label>
                  {translate('Access code')}
                  <input
                    name="access_code"
                    required
                    defaultValue={invite.code}
                    autoComplete="off"
                  />
                </label>
                <button className="button">{translate('Join Space')}</button>
              </fieldset>
            </form>
          ) : (
            <p>
              {locked.status === 'pending'
                ? translate('Your request to join is pending.')
                : translate('Access is unavailable for this account.')}
            </p>
          ))}
        {section === 'create' && list && (
          <>
            <p>
              {translate(
                'Create a restricted Space. Fans can join with the access code you choose.'
              )}
            </p>
            <SpaceForm
              country={list.country}
              busy={busy}
              save={(fields) =>
                act(async () => {
                  const digest = await crypto.subtle.digest(
                    'SHA-256',
                    new TextEncoder().encode(JSON.stringify(fields))
                  )
                  const storageKey =
                    'fc.create-space.' +
                    user.uid +
                    '.' +
                    Array.from(new Uint8Array(digest), (n) =>
                      n.toString(16).padStart(2, '0')
                    ).join('')
                  const key =
                    sessionStorage.getItem(storageKey) || crypto.randomUUID()
                  sessionStorage.setItem(storageKey, key)
                  const result = await api('create', 'POST', fields, key)
                  sessionStorage.removeItem(storageKey)
                  if (active.current) location.assign('/spaces/' + result.id)
                })
              }
            />
          </>
        )}
        {section === 'owned' && list && (
          <>
            <a href="/spaces/new">{translate('Create a Space')}</a>
            <ul className="settings-links">
              {list.rows.map((row) => (
                <li key={row.id}>
                  <a href={'/spaces/' + row.id}>{row.name}</a>
                </li>
              ))}
            </ul>
            {!list.rows.length && (
              <p>{translate('No hosted Spaces on this page.')}</p>
            )}
            {next}
          </>
        )}
        {section === 'blocks' && list && (
          <>
            <ul className="personal-rows">
              {list.rows.map((row) => (
                <li key={row.id}>
                  <strong>{row.name}</strong>
                  <p>{row.space || translate('All your Spaces')}</p>
                  <button
                    disabled={busy}
                    onClick={() =>
                      act(
                        () =>
                          api(
                            'blocks?target=' + encodeURIComponent(row.id),
                            'DELETE'
                          ),
                        'Account unblocked.'
                      )
                    }
                  >
                    {translate('Unblock')}
                  </button>
                </li>
              ))}
            </ul>
            {!list.rows.length && <p>{translate('No blocked accounts.')}</p>}
            {next}
          </>
        )}
        {space && !locked && (
          <>
            <nav
              className="directory-tabs"
              aria-label={translate('Space sections')}
            >
              {Object.entries(tabs)
                .filter(([key]) => key !== 'teams' || space.owner)
                .map(([key, title]) => (
                  <a
                    key={key}
                    aria-current={tab === key ? 'page' : undefined}
                    href={href(key)}
                  >
                    {translate(title)}
                  </a>
                ))}
            </nav>
            {tab === 'detail' && (
              <>
                {space.header && (
                  <img className="space-cover" src={space.header} alt="" />
                )}
                {space.host && (
                  <p>
                    {translate('Hosted by')} {space.host}
                  </p>
                )}
                <p>
                  {space.access === 'restricted'
                    ? translate('Restricted Space')
                    : translate('Public Space')}{' '}
                  ·{' '}
                  {space.worldwide
                    ? translate('Worldwide')
                    : space.regions.join(', ')}
                </p>
                <a href={'/tournaments/space/' + id}>
                  {translate('Space tournaments')}
                </a>
                {space.invite && (
                  <details>
                    <summary>{translate('Invite fans')}</summary>
                    <label>
                      {translate('Invitation link')}
                      <input
                        readOnly
                        value={
                          location.origin +
                          '/channel/' +
                          id +
                          '?accessCode=' +
                          encodeURIComponent(space.invite)
                        }
                        onFocus={(e) => e.target.select()}
                      />
                    </label>
                    <p>
                      {translate('Access code ·')} {space.invite}
                    </p>
                  </details>
                )}
                {space.owner && (
                  <>
                    <a href={'/host?space=' + encodeURIComponent(id)}>
                      {translate('Host a contest here')}
                    </a>
                    <details>
                      <summary>{translate('Edit Space')}</summary>
                      <SpaceForm
                        space={space}
                        busy={busy}
                        save={(fields, file) =>
                          act(async () => {
                            const header = file
                              ? await session.uploadSpaceHeader(user, id, file)
                              : undefined
                            await api(root + 'edit', 'PUT', {
                              ...fields,
                              header,
                            })
                          }, 'Space updated.')
                        }
                      />
                    </details>
                    <details>
                      <summary>{translate('Delete Space')}</summary>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault()
                          act(async () => {
                            await api(root + 'delete', 'DELETE', {
                              confirm: true,
                            })
                            if (active.current)
                              location.replace('/spaces/owned')
                          })
                        }}
                      >
                        <fieldset disabled={busy}>
                          <label>
                            <input required type="checkbox" />{' '}
                            {translate('Permanently delete this Space')}
                          </label>
                          <button className="share">
                            {translate('Confirm deletion')}
                          </button>
                        </fieldset>
                      </form>
                    </details>
                  </>
                )}
                {!space.owner && space.status === 'approved' && (
                  <button
                    className="share"
                    disabled={busy}
                    onClick={() =>
                      act(
                        () => api(root + 'leave', 'DELETE'),
                        'You left the Space.'
                      )
                    }
                  >
                    {translate('Leave Space')}
                  </button>
                )}
              </>
            )}
            {tab === 'standings' && (
              <nav className="directory-tabs">
                {Object.entries(periods).map(([key, title]) => (
                  <a key={key} href={href(tab, null, key)}>
                    {translate(title)}
                  </a>
                ))}
              </nav>
            )}
            {list?.rows && (
              <ul className="personal-rows">
                {list.rows.map((row, index) => (
                  <li key={row.id || index}>
                    {tab === 'contests' ? (
                      <a href={'/contest/' + row.id + (space.access === 'restricted' ? '?view=member' : '')}>{row.name}</a>
                    ) : (
                      <strong>
                        {tab === 'standings' ? '#' + row.rank + ' · ' : ''}
                        {row.name}
                      </strong>
                    )}
                    {tab === 'contests' && (
                      <SponsorCredit name={row.sponsorName} />
                    )}
                    {tab === 'standings' && (
                      <p>
                        {row.points} {translate('points')}
                      </p>
                    )}
                    {tab === 'teams' && (
                      <>
                        <p>{row.teams.map((t) => t.name).join(' · ')}</p>
                        {space.owner && (
                          <button
                            className="share"
                            onClick={() => setEditing(row)}
                          >
                            {translate('Edit team set')}
                          </button>
                        )}
                      </>
                    )}
                    {tab === 'members' && space.owner && !row.host && (
                      <details>
                        <summary>
                          {translate('Block')} {row.name}
                        </summary>
                        <form
                          onSubmit={(e) => {
                            e.preventDefault()
                            const scope = new FormData(e.currentTarget).get(
                              'scope'
                            )
                            act(
                              () =>
                                api(root + 'block', 'POST', {
                                  target: row.id,
                                  scope,
                                }),
                              'Account blocked.'
                            )
                          }}
                        >
                          <fieldset disabled={busy}>
                            <label>
                              {translate('Block from')}
                              <select name="scope">
                                <option value="space">
                                  {translate('This Space')}
                                </option>
                                <option value="all">
                                  {translate('All my Spaces')}
                                </option>
                              </select>
                            </label>
                            <button className="share">
                              {translate('Confirm block')}
                            </button>
                          </fieldset>
                        </form>
                      </details>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {list && !list.rows?.length && (
              <p>
                {list.hidden
                  ? translate('The host has hidden the leaderboard.')
                  : translate('No {items} to show.', {
                      items: translate(tabs[tab]).toLocaleLowerCase(
                        page.locale
                      ),
                    })}
              </p>
            )}
            {next}
            {tab === 'teams' && space.owner && (
              <>
                <button className="share" onClick={() => setEditing({})}>
                  {translate('Create team set')}
                </button>
                {editing && (
                  <TeamForm
                    key={editing.id || 'new'}
                    set={editing.id ? editing : undefined}
                    busy={busy}
                    save={(fields) =>
                      act(
                        () =>
                          api(
                            root + 'teams',
                            editing.id ? 'PUT' : 'POST',
                            fields
                          ),
                        'Team set saved.'
                      )
                    }
                  />
                )}
              </>
            )}
            {tab === 'members' && space.owner && (
              <a href="/settings/blocked">
                {translate('Manage blocked accounts')}
              </a>
            )}
          </>
        )}
      </section>
    </CommunityLayout>
  )
}

export function CommunityPage({ page, ContestPage, MemberContent }) {
  const { translate } = useWebLanguage()
  const [auth, setAuth] = useState({ loading: !!page.firebase })
  const [invite, setInvite] = useState({ code: '' })
  useEffect(() => {
    let current = true,
      stop
    if (!MemberContent) setInvite(readInvite(page))
    const restore = (event) => {
      if (event.persisted) location.reload()
    }
    window.addEventListener('pageshow', restore)
    if (page.firebase)
      connect(page.firebase)
        .then((session) => {
          if (current)
            stop = session.authChanges((user) => {
              if (current) setAuth({ user, session })
            })
        })
        .catch(() => {
          if (current) setAuth({ error: true })
        })
    return () => {
      current = false
      stop?.()
      window.removeEventListener('pageshow', restore)
    }
  }, [page, MemberContent])
  if (auth.user && MemberContent)
    return (
      <CommunityLayout>
        <MemberContent
          key={auth.user.uid + page.canonical}
          page={page}
          session={auth.session}
          user={auth.user}
        />
      </CommunityLayout>
    )
  if (auth.user)
    return (
      <SpaceTools
        key={auth.user.uid + page.canonical}
        user={auth.user}
        session={auth.session}
        page={page}
        invite={invite}
        ContestPage={ContestPage}
      />
    )
  return (
    <AccountLayout page={page} loading={auth.loading}>
      <section className="panel account-panel">
        <h1>{page.title}</h1>
        <p>
          {auth.loading
            ? translate('Checking sign-in…')
            : auth.error
              ? translate('Sign-in is temporarily unavailable.')
              : translate('Sign in to continue.')}
        </p>
        <div className="account-actions">
          <a className="button" href={accountHref('/login', page)}>{translate('Log in')}</a>
          <a href={accountHref('/signup', page)}>{translate('Sign up')}</a>
        </div>
      </section>
    </AccountLayout>
  )
}
function CommunityLayout({ children }) {
  return (
    <main id="main" className="wrap settings-layout" tabIndex={-1}>
      {children}
    </main>
  )
}
