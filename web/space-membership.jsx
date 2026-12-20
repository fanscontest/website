import { useWebLanguage } from './web-language'
import React, { useEffect, useRef, useState } from 'react'

import { Tournaments, ReportSpace } from './space-member-tools'

export async function connect(config) {
  if (typeof window === 'undefined') throw Error('Member sessions require a browser.')
  const path = '/assets/member-api.js'
  const { memberSession } = await import(path)
  return memberSession(config)
}

const statusText = {
  approved: 'You’re a member of this Space.',
  pending: 'Your request to join is pending.',
  denied: 'Your request to join was declined.',
}

export function SpaceMembership({
  config,
  space,
  tournaments = false,
  onCountChange,
  openSession = connect,
}) {
  const { translate } = useWebLanguage()
  const [session, setSession] = useState(null)
  const [user, setUser] = useState(null)
  const [owner, setOwner] = useState(null)
  const [status, setStatus] = useState('loading')
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const revision = useRef(0)
  const locked = useRef(false)

  useEffect(() => {
    let active = true
    let unsubscribe
    setStatus('loading')
    setError('')
    openSession(config)
      .then((api) => {
        if (!active) return
        setSession(api)
        unsubscribe = api.subscribe(async (account) => {
          const current = ++revision.current
          setUser(account)
          setOwner(null)
          setEditing(false)
          setError('')
          if (!account) {
            setStatus('guest')
            return
          }
          setStatus('loading')
          try {
            const context = await api.spaceContext(account, space.id)
            if (current === revision.current) {
              setOwner(context.owner)
              setStatus(context.status)
            }
          } catch (err) {
            if (current === revision.current) {
              setError(err.message)
              setStatus('error')
            }
          }
        })
      })
      .catch(() => {
        if (active) {
          setStatus('error')
          setError('Sign-in is temporarily unavailable.')
        }
      })
    return () => {
      active = false
      revision.current++
      unsubscribe?.()
    }
  }, [config, space.id, openSession, attempt])

  async function act(operation, failure) {
    if (locked.current) return
    locked.current = true
    const current = revision.current
    setBusy(true)
    setError('')
    try {
      await operation(current)
    } catch (err) {
      if (current === revision.current) setError(failure || err.message)
    } finally {
      locked.current = false
      setBusy(false)
    }
  }

  function signIn(event) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    act(
      () => session.signIn(values.get('email'), values.get('password')),
      'Could not sign in. Check your email, password and connection.'
    )
  }

  function changeMembership(method) {
    act(async (current) => {
      try {
        const saved = await session.membership(user, space.id, method)
        if (revision.current === current) {
          setStatus(saved)
          if (method === 'POST' && saved === 'approved') onCountChange?.(1)
          if (method === 'DELETE' && saved === 'none') onCountChange?.(-1)
        }
      } catch (err) {
        // The write may have succeeded. Read its result before offering another join.
        if (revision.current === current) setStatus('error')
        throw err
      }
    })
  }

  return (
    <div className="membership">
      {status === 'loading' && (
        <p role="status">{translate('Checking membership…')}</p>
      )}
      {status === 'guest' &&
        (editing ? (
          <form onSubmit={signIn}>
            <p>
              {translate('Sign in with your Fans Contest account')}{' '}
              {tournaments
                ? translate('to browse tournaments in')
                : translate('to join')}{' '}
              {space.name}.
            </p>
            <label>
              {translate('Email')}
              <input
                name="email"
                type="email"
                autoComplete="username"
                required
              />
            </label>
            <label>
              {translate('Password')}
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            </label>
            <button className="button" disabled={busy}>
              {translate('Sign in')}
            </button>
            <button
              className="share"
              type="button"
              disabled={busy}
              onClick={() => {
                setEditing(false)
                setError('')
              }}
            >
              {translate('Cancel')}
            </button>
          </form>
        ) : (
          <button className="button" onClick={() => setEditing(true)}>
            {tournaments
              ? translate('Sign in to view tournaments')
              : translate('Sign in to join')}
          </button>
        ))}
      {status === 'none' && owner === false && (
        <button
          className="button"
          disabled={busy}
          onClick={() => changeMembership('POST')}
        >
          {busy ? translate('Joining…') : translate('Join Space')}
        </button>
      )}
      {statusText[status] && (
        <p role="status">{translate(statusText[status])}</p>
      )}
      {status === 'approved' && owner === false && (
        <button
          className="share"
          disabled={busy}
          onClick={() => changeMembership('DELETE')}
        >
          {translate('Leave space')}
        </button>
      )}
      {owner === true && (
        <a className="button" href={'/spaces/' + space.id}>
          {translate('Manage Space')}
        </a>
      )}
      {user && tournaments && (
        <Tournaments
          key={user.uid}
          session={session}
          user={user}
          space={space}
        />
      )}
      {user && owner === false && (
        <ReportSpace
          key={user.uid}
          session={session}
          user={user}
          space={space}
        />
      )}
      {error && <p role="alert">{translate(error)}</p>}
      {status === 'error' && (
        <button
          className="share"
          disabled={busy}
          onClick={() => setAttempt(attempt + 1)}
        >
          {translate('Try again')}
        </button>
      )}
      {user && (
        <button
          className="share"
          disabled={busy}
          onClick={() =>
            act(() => session.signOut(), 'Could not sign out. Try again.')
          }
        >
          {translate('Sign out')}
        </button>
      )}
    </div>
  )
}
