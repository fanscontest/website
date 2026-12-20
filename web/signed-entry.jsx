import { useWebLanguage } from './web-language'
import React, { useState, useEffect } from 'react'

export function SignedEntry({ page, openSession, component: Entry }) {
  const { translate } = useWebLanguage()
  const [account, setAccount] = useState(null)
  const [session, setSession] = useState(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let current = true,
      unsubscribe
    openSession(page.firebase)
      .then((api) => {
        if (!current) return
        setSession(api)
        unsubscribe = api.subscribe((user) => {
          if (current) {
            setAccount(user)
            setReady(true)
            setError('')
          }
        })
      })
      .catch(() => {
        if (current)
          setError('Sign-in is temporarily unavailable. Reload to try again.')
      })
    return () => {
      current = false
      unsubscribe?.()
    }
  }, [page.firebase, openSession])
  if (account)
    return (
      <Entry
        key={account.uid + ':' + page.contestId}
        page={page}
        session={session}
        user={account}
      />
    )
  return (
    <>
      {!ready && !error && (
        <p role="status">{translate('Checking sign-in…')}</p>
      )}
      {ready && <div className="entry-account-actions">
        <a className="button" href={'/login?next=' + encodeURIComponent(location.pathname + location.search)}>Log in to participate</a>
        <a href={'/signup?next=' + encodeURIComponent(location.pathname + location.search)}>Create an account</a>
      </div>}
      {error && <p role="alert">{translate(error)}</p>}
    </>
  )
}
