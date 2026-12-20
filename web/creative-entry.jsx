import React, { useEffect, useRef, useState } from 'react'
import { SignedEntry } from './signed-entry'
import { connect } from './space-membership'

function MemberCreative({ page, session, user }) {
  const id = page.contestId
  const [status, setStatus] = useState(null),
    [entries, setEntries] = useState(null)
  const [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false)
  const [file, setFile] = useState(null),
    [awaitingEntry, setAwaitingEntry] = useState(false),
    [revision, refresh] = useState(0),
    [cursor, setCursor] = useState('')
  const attempt = useRef(null),
    lock = useRef(false)
  const api = (path, method, data, key) =>
    session.creative(user, id, path, method, data, key)
  useEffect(() => {
    let active = true
    setEntries(null)
    setError('')
    ;(async () => {
      const state = await session.creative(user, id, 'entry')
      if (!active) return
      setStatus(state)
      if (state.own) setAwaitingEntry(false)
      if (state.judging) {
        const list = await session.creative(
          user,
          id,
          'judge?cursor=' + encodeURIComponent(cursor)
        )
        if (active) setEntries(list)
      }
    })().catch((e) => {
      if (active) setError(e.message)
    })
    return () => {
      active = false
    }
  }, [session, user, id, cursor, revision])
  // Creative submissions are accepted before the entry becomes readable.
  useEffect(() => {
    if (!awaitingEntry || !status?.open || status.own || error) return
    const timer = setTimeout(() => refresh((n) => n + 1), 3000)
    return () => clearTimeout(timer)
  }, [awaitingEntry, status, error])
  async function act(work) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    setNotice('')
    try {
      setNotice(await work())
      refresh((n) => n + 1)
    } catch (e) {
      setError(e.message)
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return (
    <section className="panel settings-panel">
      <h2>{status?.judging ? 'Your judging assignment' : 'Your entry'}</h2>
      {!status && !error && <p role="status">Loading your entry…</p>}
      {(status?.own || awaitingEntry) && (
        <>
          <p>Your entry has been submitted.</p>
          {status?.own && status.open && (
            <button
              className="share"
              disabled={busy}
              onClick={() => {
                if (window.confirm('Withdraw your entry?'))
                  act(async () => {
                    await api('entry', 'DELETE')
                    return 'Entry withdrawn.'
                  })
              }}
            >
              Withdraw entry
            </button>
          )}
        </>
      )}
      {status &&
        !awaitingEntry &&
        !status.own &&
        (status.open && status.eligible ? (
          <form
            className="membership"
            onSubmit={(e) => {
              e.preventDefault()
              if (!file) return
              act(async () => {
                const a = attempt.current
                a.url ||= await session.uploadEntry(
                  user,
                  id,
                  status.actor,
                  a.key,
                  file
                )
                const receipt = await api(
                  'entry',
                  'POST',
                  { media_type: file.type.split('/')[0], media_url: a.url },
                  a.key
                )
                attempt.current = null
                setFile(null)
                setAwaitingEntry(true)
                return 'Entry submitted · #' + receipt.number
              })
            }}
          >
            <label>
              Choose an image or video
              <input
                required
                type="file"
                accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
                disabled={busy}
                onChange={(e) => {
                  setFile(e.target.files[0])
                  attempt.current = { key: crypto.randomUUID() }
                }}
              />
            </label>
            <button className="button" disabled={!file || busy}>
              {busy ? 'Submitting…' : 'Submit entry'}
            </button>
          </form>
        ) : (
          <p>
            {status.open
              ? 'You’re not eligible to enter this contest.'
              : 'Entries are closed.'}
          </p>
        ))}
      {entries && (
        <>
          <p>Choose a score from 1 to 5 for each entry.</p>
          {entries.rows.map((r, i) => (
            <form
              key={r.id}
              className="membership fc-showcase"
              onSubmit={(e) => {
                e.preventDefault()
                const score = Number(new FormData(e.currentTarget).get('score'))
                act(async () => {
                  await api('judge/' + r.id, 'PUT', { score })
                  return 'Score saved.'
                })
              }}
            >
              {r.type === 'image' ? (
                <img src={r.url} alt={'Entry ' + (i + 1)} />
              ) : (
                <video controls preload="metadata" src={r.url} />
              )}
              <label>
                Score for entry {i + 1}
                <select name="score" required defaultValue="">
                  <option value="" disabled>
                    Select score
                  </option>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
              <button disabled={busy}>Save score</button>
            </form>
          ))}
          {!entries.rows.length && <p>No entries to score on this page.</p>}
          {entries.next && (
            <button onClick={() => setCursor(entries.next)}>
              More entries
            </button>
          )}
        </>
      )}
      {notice && <p role="status">{notice}</p>}
      {error && (
        <p role="alert">
          {error}{' '}
          <button className="share" onClick={() => refresh((n) => n + 1)}>
            Refresh
          </button>
        </p>
      )}
    </section>
  )
}
export function CreativeEntry({ page, openSession = connect }) {
  if (!page.firebase)
    return <p className="creative-entry">Member sign-in is unavailable.</p>
  return (
    <SignedEntry page={page} openSession={openSession} component={MemberCreative} />
  )
}
