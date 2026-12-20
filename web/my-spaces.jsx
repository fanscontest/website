import { useWebLanguage } from './web-language'
import React, { useEffect, useRef, useState } from 'react'
import { connect } from './space-membership'

export function MySpaces({ config, openSession = connect }) {
  const { translate } = useWebLanguage()
  const [account, setAccount] = useState(null)
  const [spaces, setSpaces] = useState([])
  const [next, setNext] = useState(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState(false)
  const revision = useRef(0)
  const session = useRef(null)

  async function load(user, cursor, current) {
    setBusy(true)
    setError(false)
    try {
      const page = await session.current.mySpaces(user, cursor)
      if (revision.current !== current) return
      setSpaces((old) => (cursor ? [...old, ...page.spaces] : page.spaces))
      setNext(page.next)
    } catch {
      if (revision.current === current) setError(true)
    } finally {
      if (revision.current === current) setBusy(false)
    }
  }

  useEffect(() => {
    let active = true
    let unsubscribe
    openSession(config)
      .then((api) => {
        if (!active) return
        session.current = api
        unsubscribe = api.subscribe((user) => {
          const current = ++revision.current
          setAccount(user)
          setSpaces([])
          setNext(null)
          if (user) load(user, null, current)
        })
      })
      .catch(() => {
        /* Public discovery stays available when auth fails to initialize. */
      })
    return () => {
      active = false
      revision.current++
      unsubscribe?.()
    }
  }, [config, openSession])

  if (!account) return null
  return (
    <section className="spaces-strip my-spaces">
      <h2>{translate('Your Spaces')}</h2>
      <nav className="directory-tabs">
        <a href="/spaces/new">{translate('Create a Space')}</a>
        <a href="/spaces/owned">{translate('Spaces you host')}</a>
      </nav>
      {spaces.length > 0 && (
        <ul>
          {spaces.map((space) => (
            <li key={space.id}>
              <a
                href={(space.restricted ? '/spaces/' : '/channel/') + space.id}
              >
                {space.name}
              </a>
            </li>
          ))}
        </ul>
      )}
      {!busy && !error && !spaces.length && (
        <p>{translate('No joined Spaces on this page.')}</p>
      )}
      {busy && <p role="status">{translate('Loading your Spaces…')}</p>}
      {error && <p role="alert">{translate('Could not load your Spaces.')}</p>}
      {!busy && (error || next) && (
        <button
          className="share"
          onClick={() => load(account, next, revision.current)}
        >
          {error ? translate('Try again') : translate('Show more')}
        </button>
      )}
    </section>
  )
}
