import React, { useState } from 'react'
import { ReadState, useHostRead } from './host-controls'
import { creativeCategories } from './hosting-formats.mjs'

export function JuryPage({ api }) {
  const [revision, setRevision] = useState(0)
  const [cursor, setCursor] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const invitations = useHostRead(api, 'jury/invitations?revision=' + revision)
  const assignments = useHostRead(
    api,
    'jury/assignments?' + new URLSearchParams({ cursor, revision })
  )
  async function act(path, body, confirmation) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await api('jury/' + path, 'POST', body)
      setRevision((n) => n + 1)
      setNotice(confirmation)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section>
      <h2>Invitations</h2>
      <ReadState result={invitations} />
      {invitations.data && (
        <ul className="personal-rows">
          {invitations.data.rows.map((row) => (
            <li key={row.id}>
              <a href={'/contest/' + row.contest}>View contest</a>
              {['accept', 'decline'].map((action) => (
                <button
                  key={action}
                  disabled={busy}
                  onClick={() =>
                    act(
                      'invitations/' + row.id + '/' + action,
                      {},
                      action === 'accept'
                        ? 'Invitation accepted.'
                        : 'Invitation declined.'
                    )
                  }
                >
                  {action === 'accept' ? 'Accept' : 'Decline'}
                </button>
              ))}
            </li>
          ))}
        </ul>
      )}
      {invitations.data?.rows.length === 0 && <p>No pending invitations.</p>}
      <h2>Your assignments</h2>
      <ReadState result={assignments} />
      {assignments.data && (
        <ul className="personal-rows">
          {assignments.data.rows.map((row) => (
            <li key={row.id}>
              <a href={'/contest/' + row.contest + '?view=entry'}>
                Open contest
              </a>{' '}
              · {row.status}
            </li>
          ))}
        </ul>
      )}
      {assignments.data?.rows.length === 0 && <p>No judging assignments.</p>}
      {assignments.data?.next && (
        <button onClick={() => setCursor(assignments.data.next)}>
          More assignments
        </button>
      )}
      <details>
        <summary>Volunteer as a juror</summary>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const categories = new FormData(e.currentTarget).getAll(
              'categories'
            )
            if (!categories.length)
              return setError('Choose at least one category.')
            act(
              'opt-in',
              { categories },
              'Your judging categories have been saved.'
            )
          }}
        >
          <fieldset disabled={busy}>
            <legend>Choose your categories</legend>
            {creativeCategories.map((c) => (
              <label key={c}>
                <input type="checkbox" name="categories" value={c} /> {c}
              </label>
            ))}
            <button>Save categories</button>
          </fieldset>
        </form>
      </details>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  )
}

export function InviteJuror({ api, id }) {
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(''),
    [error, setError] = useState('')
  return (
    <details>
      <summary>Invite a juror</summary>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          const form = e.currentTarget,
            fan = new FormData(form).get('fan')
          setBusy(true)
          setError('')
          setNotice('')
          try {
            await api('contests/' + id + '/invite-juror', 'POST', { fan })
            form.reset()
            setNotice('Invitation sent.')
          } catch (e) {
            setError(e.message)
          } finally {
            setBusy(false)
          }
        }}
      >
        <label>
          Fan ID
          <input
            required
            name="fan"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
          />
        </label>
        <button disabled={busy}>Send invitation</button>
      </form>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
    </details>
  )
}
