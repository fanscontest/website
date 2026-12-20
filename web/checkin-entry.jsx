import { useWebLanguage } from './web-language'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { SignedEntry } from './signed-entry'
import { connect } from './space-membership'

function localTime(locale, value) {
  if (!value || !Number.isFinite(Date.parse(value))) return ''
  return new Date(value).toLocaleString(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

function Room({ status, receipt, busy, submit, sample }) {
  const { translate, native } = useWebLanguage()
  const labels = native('checkin')
  return (
    <>
      <h4>
        {translate('Group')} {status.number}
      </h4>
      {status.key && (
        <p>
          {labels.yourKey} <strong>{status.key}</strong>
          {translate('. Share it with someone in your group.')}
        </p>
      )}
      {status.members?.length > 0 && (
        <ul aria-label={labels.groupProgress}>
          {status.members.map((person, index) => (
            <li key={index}>
              {person.own
                ? labels.you
                : person.name ||
                  translate('Participant') + ' ' + (index + 1)}{' '}
              · {person.checkedIn ? labels.checkedIn : labels.waitingMember}
            </li>
          ))}
        </ul>
      )}
      {status.won != null ? (
        <p role="status">
          {status.won ? labels.outcomeWon : labels.outcomeNotWinner}
        </p>
      ) : status.confirmed ? (
        <p role="status">
          {status.members.length === 1
            ? labels.soloRoomConfirmed
            : labels.statusConfirmed}
          . {labels.outcomePending}
        </p>
      ) : status.state === 'completed' ? (
        <p>{labels.groupIncomplete}</p>
      ) : receipt ||
        status.members.some((member) => member.own && member.checkedIn) ? (
        <p role="status">
          {sample
            ? translate('Practice Code Swap complete.')
            : receipt
              ? translate('Code submitted · Entry #') + receipt + '.'
              : labels.waitingOnOthers}
        </p>
      ) : status.canSubmit ? (
        <form
          className="membership"
          onSubmit={(event) => {
            event.preventDefault()
            const key = new FormData(event.currentTarget).get('key')
            submit(key)
          }}
        >
          {sample && (
            <p>
              {translate('For this practice round, your groupmate’s code is')}{' '}
              <strong>302</strong>.
            </p>
          )}
          <label>
            {labels.enterRoommateKey}
            <input
              type="text"
              name="key"
              inputMode="numeric"
              autoComplete="off"
              pattern={'[0-9]{' + status.key.length + '}'}
              maxLength={status.key.length}
              required
              disabled={busy}
            />
          </label>
          <button disabled={busy} className="button">
            {labels.checkInButton}
          </button>
        </form>
      ) : (
        <p>
          {status.state === 'created'
            ? translate('Code entry opens when the contest starts.')
            : labels.outcomePending}
        </p>
      )}
    </>
  )
}

function SampleCheckIn() {
  const { translate } = useWebLanguage()
  const [receipt, setReceipt] = useState(null)
  const [error, setError] = useState('')
  return (
    <>
      <p>{translate('Practice Code Swap with a sample group.')}</p>
      <Room
        sample
        receipt={receipt}
        busy={false}
        status={{
          state: 'started',
          number: 1,
          key: '017',
          canSubmit: !receipt,
          members: [
            { own: true, checkedIn: !!receipt },
            { name: 'Ada', checkedIn: false },
          ],
        }}
        submit={(key) => {
          if (key === '302') {
            setError('')
            setReceipt(1)
          } else setError('Try the sample groupmate’s code, 302.')
        }}
      />
      {error && <p role="alert">{translate(error)}</p>}
    </>
  )
}

// Retain the retry token and receipt across a reload, without storing room codes.
function readAttempt(key) {
  try {
    return JSON.parse(sessionStorage.getItem(key)) || {}
  } catch {
    return {}
  }
}
function MemberCheckIn({ page, session, user }) {
  const { translate, native, locale } = useWebLanguage()
  const labels = native('checkin')
  const id = page.contestId
  const storageKey = 'fc:checkin:' + user.uid + ':' + id
  const attempt = useRef(null)
  if (!attempt.current) attempt.current = readAttempt(storageKey)
  const [receipt, setReceipt] = useState(attempt.current.number)
  const [status, setStatus] = useState(null)
  const [busy, setBusy] = useState(false)
  const [readError, setReadError] = useState('')
  const [actionError, setActionError] = useState('')
  const active = useRef(false)
  const revision = useRef(0)
  const locked = useRef(false)
  const loading = useRef(false)

  const refresh = useCallback(async () => {
    const current = ++revision.current
    loading.current = true
    try {
      const next = await session.checkIn(user, id, 'status')
      if (active.current && current === revision.current) {
        setStatus(next)
        setReadError('')
      }
    } catch (err) {
      if (active.current && current === revision.current) {
        if ([401, 403, 404].includes(err.status)) setStatus(null)
        setReadError(err.message)
      }
    } finally {
      if (current === revision.current) loading.current = false
    }
  }, [user, id, session])
  useEffect(() => {
    active.current = true
    void refresh()
    return () => {
      active.current = false
      revision.current++
    }
  }, [refresh])
  const terminal =
    status?.status === 'host' ||
    status?.state === 'cancelled' ||
    (status?.state === 'completed' && (!status.confirmed || status.won != null))
  useEffect(() => {
    if (terminal) return
    const poll = () => {
      if (!document.hidden && !loading.current && !locked.current)
        void refresh()
    }
    const interval = setInterval(poll, 5000)
    document.addEventListener('visibilitychange', poll)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', poll)
    }
  }, [terminal, refresh])
  function saveAttempt(value) {
    attempt.current = value
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(value))
    } catch {
      /* In-memory retry is still available. */
    }
  }
  async function mutate(method, key) {
    if (locked.current) return
    locked.current = true
    ++revision.current
    setBusy(true)
    setActionError('')
    try {
      if (key !== undefined) {
        const token = attempt.current.token || crypto.randomUUID()
        saveAttempt({ token })
        const data = await session.checkIn(
          user,
          id,
          'submit',
          'POST',
          { key },
          token
        )
        saveAttempt({ number: data.number })
        if (active.current) {
          setReceipt(data.number)
          window.dispatchEvent(new window.Event('fc-entry-submitted'))
        }
      } else await session.checkIn(user, id, 'enrollment', method)
    } catch (err) {
      if (key !== undefined && [400, 422].includes(err.status)) saveAttempt({})
      if (active.current) setActionError(err.message)
    } finally {
      if (active.current) await refresh()
      locked.current = false
      if (active.current) setBusy(false)
    }
  }
  return (
    <>
      {!status && !readError && (
        <p role="status">{translate('Checking your enrollment…')}</p>
      )}
      {status &&
        (status.status === 'host' ? (
          <p>
            {translate('You’re hosting this Code Swap.')}{' '}
            <a href={'/host/contests/' + id + '#rooms'}>
              {translate('View Code Swap rooms')}
            </a>
          </p>
        ) : status.state === 'cancelled' ? (
          <p>{labels.contestCancelled}</p>
        ) : status.status === 'assigned' ? (
          <Room
            status={status}
            receipt={receipt}
            busy={busy}
            submit={(key) => mutate('POST', key)}
          />
        ) : status.status === 'enrolled' ? (
          <>
            <p>
              {status.state === 'completed'
                ? labels.groupIncomplete
                : labels.enrolledHint}
            </p>
            {status.enrollmentOpen && (
              <button
                disabled={busy}
                className="share"
                onClick={() => mutate('DELETE')}
              >
                {labels.withdraw}
              </button>
            )}
          </>
        ) : status.enrollmentOpen ? (
          <>
            <p>
              {translate('Enroll by')} {localTime(locale, status.closes)}{' '}
              {translate('to receive your group and private code.')}
            </p>
            {status.eligible ? (
              <button
                disabled={busy}
                className="button"
                onClick={() => mutate('POST')}
              >
                {labels.enroll}
              </button>
            ) : (
              <a className="button" href={page.spaceHref}>
                {translate('Visit the Space to join')}
              </a>
            )}
          </>
        ) : (
          <p>
            {status.state === 'created' && Date.parse(status.opens) > Date.now()
              ? translate('Enrollment opens') +
                ' ' +
                localTime(locale, status.opens) +
                '.'
              : labels.enrollmentClosed}
          </p>
        ))}
      {actionError && <p role="alert">{actionError}</p>}
      {readError && (
        <p role="alert">
          {readError}{' '}
          <button type="button" disabled={busy} onClick={refresh}>
            {translate('Try again')}
          </button>
        </p>
      )}
    </>
  )
}

export function CheckInEntry({ page, openSession = connect }) {
  const { translate, native } = useWebLanguage()
  const labels = native('checkin')
  return (
    <section className="panel contest-info checkin-entry">
      <h3>{labels.screenTitle}</h3>
      {page.sample ? (
        <SampleCheckIn />
      ) : page.firebase ? (
        <SignedEntry
          page={page}
          openSession={openSession}
          component={MemberCheckIn}
        />
      ) : (
        <p>{translate('Member sign-in is unavailable.')}</p>
      )}
    </section>
  )
}
