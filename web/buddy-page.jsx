import { useWebLanguage } from './web-language'
import { connect } from './space-membership'
import React, { useCallback, useEffect, useState } from 'react'
import { defaultReward, Prizes, ReadState, useHostRead } from './host-controls'
import { boardHref } from './buddy-routes.mjs'

export function BuddyChallengeLink({ page }) {
  const { translate } = useWebLanguage()
  const [eligible, setEligible] = useState(false)
  useEffect(() => {
    if (!page.firebase || !page.contestId) return
    let active = true,
      stop,
      session,
      member,
      revision = 0
    async function refresh() {
      const request = ++revision
      if (!member) return
      try {
        const r = await session.boards(member, 'contest/' + page.contestId)
        if (active && request === revision) setEligible(r.eligible)
      } catch {
        if (active && request === revision) setEligible(false)
      }
    }
    connect(page.firebase)
      .then((api) => {
        if (!active) return
        session = api
        stop = api.authChanges((user) => {
          member = user
          setEligible(false)
          void refresh()
        })
      })
      .catch(() => {})
    window.addEventListener('fc-entry-submitted', refresh)
    return () => {
      active = false
      stop?.()
      window.removeEventListener('fc-entry-submitted', refresh)
    }
  }, [page.firebase, page.contestId])
  return eligible ? (
    <a href={boardHref(page.contestId)}>{translate('Challenge friends')}</a>
  ) : null
}
function BoardList({ api, view }) {
  const { translate } = useWebLanguage()
  const [cursor, setCursor] = useState('')
  const own = view === 'owned',
    pending = view === 'pending'
  const path =
    (own ? 'owned?' : 'invites?status=' + view + '&') +
    'cursor=' +
    encodeURIComponent(cursor)
  const result = useHostRead(api, path)
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  async function respond(row, action) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await api(
        'contest/' + row.contest + '/' + row.id + '/' + action,
        'POST',
        {}
      )
      if (action === 'accept') {
        location.assign(boardHref(row.contest, row.id))
        return
      }
      setCursor('')
      result.retry()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section>
      <ReadState result={result} />
      {result.data && (
        <>
          <ul className="personal-rows">
            {result.data.rows.map((r) => (
              <li key={r.id}>
                {pending ? (
                  <strong>{r.title}</strong>
                ) : (
                  <a href={boardHref(r.contest, r.id)}>{r.title}</a>
                )}
                {r.contestTitle && (
                  <p>
                    {r.contestTitle}
                    {r.from && ' ' + translate('· Invited by') + ' ' + r.from}
                  </p>
                )}
                {pending && (
                  <div className="directory-tabs">
                    <button
                      disabled={busy}
                      onClick={() => respond(r, 'accept')}
                    >
                      {translate('Accept')}
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => respond(r, 'decline')}
                    >
                      {translate('Decline')}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {!result.data.rows.length && (
            <p>
              {pending
                ? translate('No pending invitations.')
                : own
                  ? translate('You haven’t created a board yet.')
                  : translate('No joined boards yet.')}
            </p>
          )}
          {result.data.next && (
            <button onClick={() => setCursor(result.data.next)}>
              {translate('More boards')}
            </button>
          )}
        </>
      )}
      {error && <p role="alert">{translate(error)}</p>}
    </section>
  )
}
function Directory({ api, invites }) {
  const { translate } = useWebLanguage()
  const [view, setView] = useState('owned')
  return (
    <>
      {invites ? (
        <BoardList api={api} view="pending" />
      ) : (
        <>
          <nav className="directory-tabs">
            <button
              aria-pressed={view === 'owned'}
              onClick={() => setView('owned')}
            >
              {translate('Created by me')}
            </button>
            <button
              aria-pressed={view === 'accepted'}
              onClick={() => setView('accepted')}
            >
              {translate('Joined boards')}
            </button>
            <a href="/buddy-boards/invites">{translate('Invitations')}</a>
          </nav>
          <BoardList key={view} api={api} view={view} />
          <p>
            {translate(
              'Open a contest you’ve hosted or entered to challenge friends.'
            )}
          </p>
          <a href="/activity?view=history">
            {translate('Your contest entries')}
          </a>
          {' · '}
          <a href="/host">{translate('Hosted contests')}</a>
        </>
      )}
    </>
  )
}
function CreateBoard({ api, cid }) {
  const { translate } = useWebLanguage()
  const path = 'contest/' + cid,
    result = useHostRead(api, path)
  const [rewards, setRewards] = useState([{ ...defaultReward }]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    const f = new FormData(e.currentTarget)
    setBusy(true)
    setError('')
    try {
      const b = await api(path, 'POST', {
        title: f.get('name'),
        no_of_winners: Number(f.get('winners')),
        reward: rewards[0],
      })
      location.assign(boardHref(cid, b.id))
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }
  return (
    <>
      <ReadState result={result} />
      {result.data && (
        <>
          <a href={'/contest/' + cid}>{result.data.title}</a>
          {result.data.eligible ? (
            <form onSubmit={submit}>
              <fieldset disabled={busy}>
                <label>
                  {translate('Board name (optional)')}
                  <input name="name" />
                </label>
                <label>
                  {translate('Number of winners')}
                  <input
                    name="winners"
                    type="number"
                    min="1"
                    required
                    defaultValue="1"
                  />
                </label>
                <Prizes rows={rewards} setRows={setRewards} bonus={false} />
                <button className="button">
                  {translate('Create Buddy Board')}
                </button>
              </fieldset>
            </form>
          ) : (
            <p>
              {translate('Enter this contest to create a Buddy Board for it.')}
            </p>
          )}
        </>
      )}
      {error && <p role="alert">{translate(error)}</p>}
    </>
  )
}
function InviteFan({ api, path }) {
  const { translate } = useWebLanguage()
  const [digits, setDigits] = useState(''),
    [query, setQuery] = useState(''),
    [busy, setBusy] = useState(false),
    [sent, setSent] = useState(false),
    [error, setError] = useState('')
  const result = useHostRead(api, query ? path + '/lookup?fan=' + query : null)
  async function invite() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await api(path + '/invite', 'POST', { fanId: query })
      setSent(true)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section>
      <h2>{translate('Invite a friend')}</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          setQuery(digits)
          setSent(false)
          setError('')
        }}
      >
        <label>
          {translate('Fan ID')}
          <input
            value={digits}
            disabled={busy}
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            onChange={(e) => {
              setQuery('')
              setSent(false)
              setError('')
              setDigits(e.target.value.replace(/\D/g, ''))
            }}
          />
        </label>
        <button disabled={busy}>{translate('Find fan')}</button>
      </form>
      {query && (
        <>
          <ReadState result={result} />
          {result.data && (
            <>
              <p>
                {result.data.name} · {result.data.fanId}
              </p>
              {sent ? (
                <p role="status">{translate('Invitation sent.')}</p>
              ) : (
                <button disabled={busy} onClick={invite}>
                  {translate('Invite {name}', { name: result.data.name })}
                </button>
              )}
            </>
          )}
        </>
      )}
      {error && <p role="alert">{translate(error)}</p>}
    </section>
  )
}
function Members({ api, path }) {
  const { translate } = useWebLanguage()
  const [cursor, setCursor] = useState('')
  const result = useHostRead(
    api,
    path + '/members?cursor=' + encodeURIComponent(cursor)
  )
  return (
    <section>
      <h2>{translate('Board members')}</h2>
      <ReadState result={result} />
      {result.data && (
        <>
          <ul>
            {result.data.rows.map((p) => (
              <li key={p.id}>{p.name}</li>
            ))}
          </ul>
          {!result.data.rows.length && (
            <p>{translate('No accepted members yet.')}</p>
          )}
          {result.data.next && (
            <button onClick={() => setCursor(result.data.next)}>
              {translate('More members')}
            </button>
          )}
        </>
      )}
    </section>
  )
}
function Detail({ api, cid, bid }) {
  const { translate } = useWebLanguage()
  const path = 'contest/' + cid + '/' + bid,
    r = useHostRead(api, path),
    b = r.data
  return (
    <>
      <ReadState result={r} />
      {b && (
        <>
          <h2>{b.title}</h2>
          <a href={'/contest/' + cid}>{b.contestTitle}</a>
          <p>
            {translate(
              b.winners === 1
                ? '{count} winning place'
                : '{count} winning places',
              { count: b.winners }
            )}{' '}
            ·{' '}
            {[
              b.reward.currency,
              b.reward.value,
              b.reward.reward_type === 'data'
                ? 'GB'
                : b.reward.reward_type === 'airtime'
                  ? translate('airtime')
                  : '',
            ]
              .filter(Boolean)
              .join(' ')}
          </p>
          {b.reward.redemption_condition && (
            <p>{b.reward.redemption_condition}</p>
          )}
          <section>
            <h2>{translate('Friend standings')}</h2>
            <button onClick={r.retry}>{translate('Refresh standings')}</button>
            {b.scores.length ? (
              <ol className="personal-rows">
                {b.scores.map((s, i) => (
                  <li key={i}>
                    <strong>{s.name}</strong> ·{' '}
                    {s.score == null
                      ? translate('Score pending')
                      : translate('{count} points', { count: s.score })}
                    {s.rank > 0 &&
                      ' ' + translate('· Contest rank') + ' ' + s.rank}
                    {s.winner && ' ' + translate('· Board winner')}
                  </li>
                ))}
              </ol>
            ) : (
              <p>{translate('No scores yet.')}</p>
            )}
          </section>
          <Members api={api} path={path} />
          {b.owner && <InviteFan api={api} path={path} />}
        </>
      )}
    </>
  )
}
export function BuddyWorkspace({ session, user, page }) {
  const { translate } = useWebLanguage()
  const api = useCallback(
    (...args) => session.boards(user, ...args),
    [session, user]
  )
  return (
    <section className="panel settings-panel">
      {page.path !== '/buddy-boards' && (
        <a href="/buddy-boards">{translate('All Buddy Boards')}</a>
      )}
      <h1>{page.title}</h1>
      {page.boardId ? (
        <Detail api={api} cid={page.contestId} bid={page.boardId} />
      ) : page.contestId ? (
        <CreateBoard api={api} cid={page.contestId} />
      ) : (
        <Directory api={api} invites={page.invites} />
      )}
    </section>
  )
}
