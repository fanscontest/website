import { useWebLanguage } from './web-language'
import React, { useEffect, useState } from 'react'
import { MobileParticipation } from './mobile-participation'

export function Tournaments({ session, user, space }) {
  const { translate, native } = useWebLanguage()
  const [cursor, setCursor] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    let active = true
    setResult(null)
    setError(false)
    session
      .tournaments(user, space.id, cursor)
      .then((data) => {
        if (active) setResult(data)
      })
      .catch(() => {
        if (active) setError(true)
      })
    return () => {
      active = false
    }
  }, [session, user, space.id, cursor, attempt])
  return (
    <section>
      <h3>{translate('Tournaments')}</h3>
      <a href={'/tournaments/space/' + space.id}>
        {translate('All Space tournaments')}
      </a>
      {error ? (
        <p role="alert">
          {translate('Could not load tournaments.')}{' '}
          <button onClick={() => setAttempt(attempt + 1)}>
            {translate('Try again')}
          </button>
        </p>
      ) : !result ? (
        <p role="status">{translate('Loading tournaments…')}</p>
      ) : (
        <>
          {result.rows.length ? (
            result.rows.map((item) => (
              <details key={item.id}>
                <summary>{item.title}</summary>
                <p>{item.description}</p>
                <p>{translate(item.state)}</p>
                {item.rounds.map((round) => (
                  <p key={round.number}>
                    {round.label || translate('Round') + ' ' + round.number} ·{' '}
                    {translate(round.state)}
                    {round.contest && (
                      <>
                        {' '}
                        ·{' '}
                        <a
                          href={'/contest/' + encodeURIComponent(round.contest)}
                        >
                          {translate('View contest')}
                        </a>
                        <MobileParticipation contest={round} compact />
                      </>
                    )}
                  </p>
                ))}
              </details>
            ))
          ) : (
            <p>{native('tournament.noTournamentsInChannel')}</p>
          )}
          {result.next && (
            <button className="share" onClick={() => setCursor(result.next)}>
              {translate('Next page')}
            </button>
          )}
        </>
      )}
    </section>
  )
}

export function ReportSpace({ session, user, space }) {
  const { translate, native } = useWebLanguage()
  const [status, setStatus] = useState('')
  async function submit(event) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    setStatus('sending')
    try {
      await session.report(user, space.id, fields)
      setStatus('sent')
    } catch {
      setStatus('error')
    }
  }
  return (
    <details>
      <summary>{native('space.report')}</summary>
      {status === 'sent' ? (
        <p role="status">{translate('Report sent.')}</p>
      ) : (
        <form onSubmit={submit}>
          <label>
            {translate('Reason')}
            <select name="reason" required defaultValue="">
              <option value="">{translate('Select reason')}</option>
              <option value="Reward not sent">
                {translate('Reward not sent')}
              </option>
              <option value="Abuse">
                {translate('Copyright infringement')}
              </option>
              <option value="Violation of terms">
                {translate('Violation of terms')}
              </option>
            </select>
          </label>
          <label>
            {translate('Comment')}
            <textarea name="comment" maxLength={2500} />
          </label>
          <p>{native('space.reportWarning')}</p>
          {status === 'error' && (
            <p role="alert">
              {translate('Could not send your report. Please try again.')}
            </p>
          )}
          <button disabled={status === 'sending'}>
            {translate('Submit report')}
          </button>
        </form>
      )}
    </details>
  )
}
