import { useWebLanguage } from './web-language'
import React, { useEffect, useRef, useState } from 'react'
import { SignedEntry } from './signed-entry'
import { connect } from './space-membership'
import { sampleSlip } from './prediction.mjs'

function PickForm({ slip, sample, submit, busy }) {
  const { translate } = useWebLanguage()
  const [choices, setChoices] = useState({})
  const [group, setGroup] = useState('')
  const [team, setTeam] = useState('')
  const [step, setStep] = useState(0)
  const events = [...new Set(slip.items.map((item) => item.eventId))]
  const grouped = events.length > 1
  const review = grouped && step === events.length
  const visibleItems = grouped
    ? slip.items.filter((item) => item.eventId === events[step])
    : slip.items
  const firstIncomplete = events.findIndex((event) =>
    slip.items.some((item) => item.eventId === event && !choices[item.id])
  )
  const picks = slip.items.map((item) => choices[item.id]).filter(Boolean)
  const complete =
    picks.length === slip.items.length && (!slip.groups.length || group)
  const points = slip.items.reduce((sum, item) => {
    const choice = choices[item.id]
    return (
      sum +
      (Number(item.options[choice?.index]?.points) || 0) *
        (choice?.doubleUp ? 2 : 1)
    )
  }, 0)
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (grouped && !review) {
          if (
            visibleItems.every((item) => choices[item.id]) &&
            (!slip.groups.length || group)
          )
            setStep(firstIncomplete === -1 ? events.length : firstIncomplete)
          return
        }
        if (complete)
          submit({ picks, group, ...(slip.teamSet && { team: team || null }) })
      }}
    >
      {sample && (
        <p>{translate('Try a practice prediction with sample data.')}</p>
      )}
      <fieldset disabled={busy} className="slip-fields">
        <legend className="sr-only">{translate('Your choices')}</legend>
        {grouped && (
          <div className="fc-slip-steps">
            {events.map((event, i) => (
              <button
                type="button"
                key={event}
                disabled={busy}
                aria-current={i === step ? 'step' : undefined}
                onClick={() => setStep(i)}
              >
                {translate('Event')} {i + 1}
              </button>
            ))}
          </div>
        )}
        {slip.groups.length > 0 && (
          <label>
            {translate('Contest group')}
            <select
              value={group}
              onChange={(e) => setGroup(e.target.value)}
              required
            >
              <option value="">{translate('Choose a group')}</option>
              {slip.groups.map((value) => (
                <option key={value} value={value}>
                  {translate('Group')} {value}
                </option>
              ))}
            </select>
          </label>
        )}
        {slip.teamSet && (
          <label>
            {slip.teamSet.name || translate('Team')}
            <select value={team} onChange={(e) => setTeam(e.target.value)}>
              <option value="">{translate('Play without a team')}</option>
              {slip.teamSet.teams.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {review && (
          <section className="fc-slip-review">
            <h4>{translate('Review your picks')}</h4>
            {events.map((event) => {
              const items = slip.items.filter((item) => item.eventId === event)
              return (
                <div key={event}>
                  <strong>{items[0].eventName}</strong>
                  <dl>
                    {items.map((item) => (
                      <React.Fragment key={item.id}>
                        <dt>{item.label}</dt>
                        <dd>
                          {choices[item.id]?.text ||
                            translate('Choose an outcome')}
                          {choices[item.id]?.doubleUp &&
                            ' · ' + translate('Double up')}
                        </dd>
                      </React.Fragment>
                    ))}
                  </dl>
                </div>
              )
            })}
          </section>
        )}
        {visibleItems.map((item) => (
          <fieldset key={item.id} className="prediction-question">
            <legend>
              <small>{item.eventName}</small>
              {item.label}
            </legend>
            {item.options.map((option, index) => (
              <label key={index}>
                <input
                  type="radio"
                  name={'pick-' + item.id}
                  checked={choices[item.id]?.index === index}
                  onChange={() =>
                    setChoices({
                      ...choices,
                      [item.id]: {
                        itemId: item.id,
                        index,
                        text: option.text,
                        doubleUp: false,
                      },
                    })
                  }
                />
                <span>{option.text}</span>
                {Number.isFinite(option.points) && (
                  <small>
                    {option.points} {translate('pts')}
                  </small>
                )}
              </label>
            ))}
            {item.doubleUp && (
              <label>
                <input
                  type="checkbox"
                  disabled={!choices[item.id]}
                  checked={!!choices[item.id]?.doubleUp}
                  onChange={(e) =>
                    setChoices({
                      ...choices,
                      [item.id]: {
                        ...choices[item.id],
                        doubleUp: e.target.checked,
                      },
                    })
                  }
                />
                {translate('Double up')}
              </label>
            )}
          </fieldset>
        ))}
      </fieldset>
      <p aria-live="polite">
        {picks.length} {translate('of')} {slip.items.length}{' '}
        {translate('picked ·')} {points} {translate('possible points')}
      </p>
      <button
        className="button"
        disabled={
          busy ||
          (grouped && !review
            ? visibleItems.some((item) => !choices[item.id]) ||
              (slip.groups.length > 0 && !group)
            : !complete)
        }
      >
        {grouped && !review
          ? translate(
              firstIncomplete === -1 ? 'Review your picks' : 'Next event'
            )
          : sample
            ? translate('Submit practice prediction')
            : translate('Submit predictions')}
      </button>
    </form>
  )
}

function recall(key) {
  try {
    return JSON.parse(sessionStorage.getItem(key))
  } catch {
    return null
  }
}
function remember(key, data) {
  try {
    if (data) sessionStorage.setItem(key, JSON.stringify(data))
    else sessionStorage.removeItem(key)
  } catch {
    /* The current page can still retry using its in-memory request. */
  }
}

function MemberEntry({ page, session, user }) {
  const { translate } = useWebLanguage()
  const id = page.contestId
  const key = 'fc:prediction:' + user.uid + ':' + id
  const [transaction, setTransaction] = useState(() => recall(key))
  const [slip, setSlip] = useState(null)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)
  const lock = useRef(false)
  const active = useRef(true)
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])
  useEffect(() => {
    let current = true
    setSlip(null)
    setError('')
    session
      .prediction(user, id, 'slip')
      .then((data) => {
        if (current) setSlip(data)
      })
      .catch((err) => {
        if (current) setError(err.message)
      })
    return () => {
      current = false
    }
  }, [session, user, id, revision])
  function save(value) {
    remember(key, value)
    if (active.current) setTransaction(value)
  }
  async function act(operation) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      await operation()
    } catch (err) {
      if (active.current) setError(err.message)
    } finally {
      lock.current = false
      if (active.current) setBusy(false)
    }
  }
  function submit(entry) {
    act(async () => {
      const attempt = transaction?.entry
        ? transaction
        : { entry, token: crypto.randomUUID() }
      save(attempt)
      try {
        const receipt = await session.prediction(
          user,
          id,
          'submit',
          attempt.entry,
          attempt.token
        )
        save({ receipt })
        if (typeof window !== 'undefined')
          window.dispatchEvent(new window.Event('fc-entry-submitted'))
      } catch (err) {
        if ([400, 409, 422].includes(err.status)) {
          if (err.status !== 409) save(null)
          if (active.current) setRevision((n) => n + 1)
        }
        throw err
      }
    })
  }
  const receipt = transaction?.receipt
  return (
    <>
      {receipt || slip?.reason === 'submitted' ? (
        <p role="status">
          {translate('Predictions submitted')}
          {receipt?.number ? ' ' + translate('· Entry #') + receipt.number : ''}
          .
        </p>
      ) : slip?.reason === 'closed' ? (
        <p>{translate('Entries are closed.')}</p>
      ) : slip?.reason === 'host' ? (
        <p>{translate('You’re hosting this contest.')}</p>
      ) : slip?.reason === 'not_advanced' ? (
        <p>
          {translate(
            'You didn’t advance to this round. You can still follow the tournament in its'
          )}{' '}
          <a href={page.spaceHref}>{translate('Space')}</a>.
        </p>
      ) : slip?.reason === 'ineligible' ? (
        <p>
          {translate('Your account is currently ineligible to enter.')}{' '}
          <a href={page.spaceHref}>{translate('View host Space')}</a>
        </p>
      ) : !slip ? (
        !error && (
          <p role="status">{translate('Loading your prediction slip…')}</p>
        )
      ) : transaction?.entry ? (
        <>
          <p>{translate('Waiting for confirmation of your picks.')}</p>
          <button
            className="button"
            disabled={busy}
            onClick={() => submit(transaction.entry)}
          >
            {translate('Retry original submission')}
          </button>
        </>
      ) : (
        <PickForm slip={slip} submit={submit} busy={busy} />
      )}
      {(receipt ||
        transaction?.entry ||
        ['submitted', 'closed'].includes(slip?.reason)) && (
        <button
          className="share"
          disabled={busy}
          onClick={() =>
            act(async () => {
              const data = await session.prediction(user, id, 'result')
              if (data.number) save({ receipt: { number: data.number } })
              if (active.current) setResult(data)
            })
          }
        >
          {translate('Check my result')}
        </button>
      )}
      {result && (
        <p role="status">
          {result.score != null
            ? translate('You scored {count} points', { count: result.score }) +
              (result.rank ? ' ' + translate('· Rank #') + result.rank : '')
            : result.number || receipt || slip?.reason === 'submitted'
              ? translate('Your result is pending.')
              : translate('No confirmed entry is available yet.')}
        </p>
      )}
      {result?.events?.map((event) => (
        <section key={event.id}>
          <h4>{event.name}</h4>
          <dl>
            {event.items.map((item) => (
              <React.Fragment key={item.id}>
                <dt>{item.label}</dt>
                <dd>
                  {translate('Your pick ·')} {item.pick}
                </dd>
                <dd>
                  {item.outcome
                    ? translate('Outcome ·') + ' ' + item.outcome
                    : translate('Outcome pending')}
                  {item.outcome &&
                    Number.isFinite(item.points) &&
                    ' · ' + item.points + ' ' + translate('points')}
                </dd>
              </React.Fragment>
            ))}
          </dl>
        </section>
      ))}
      {error && (
        <p role="alert">
          {translate(error)}{' '}
          {!slip && (
            <button className="share" onClick={() => setRevision((n) => n + 1)}>
              {translate('Try again')}
            </button>
          )}
        </p>
      )}
    </>
  )
}

export function PredictionEntry({ page, openSession = connect }) {
  const { translate } = useWebLanguage()
  const [practiced, setPracticed] = useState(false)
  return (
    <section className="panel contest-info prediction-entry">
      <h3>{translate('Your predictions')}</h3>
      {page.contest.state === 'created' ? (
        <p>{translate('Entries open when the contest starts.')}</p>
      ) : page.sample ? (
        practiced ? (
          <p role="status">{translate('Practice prediction complete.')}</p>
        ) : (
          <PickForm
            slip={page.practiceSlip || sampleSlip}
            sample
            submit={() => setPracticed(true)}
            busy={false}
          />
        )
      ) : page.firebase ? (
        <SignedEntry
          page={page}
          openSession={openSession}
          component={MemberEntry}
        />
      ) : (
        <p>{translate('Member sign-in is unavailable.')}</p>
      )}
    </section>
  )
}
