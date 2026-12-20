import { useWebLanguage } from './web-language'
import React, { useState } from 'react'
import { ReadState, useHostRead, dateInput } from './host-controls'
import { categories, requiredFields, templateFields } from './event-rules.mjs'

function BoardReviewLink({ api }) {
  const access = useHostRead(api, 'board-review?access=1')
  return access.data?.access ? (
    <a href="/host/board-review">Review word boards</a>
  ) : null
}

function BoardReview({ api }) {
  const [kind, setKind] = useState('word_chain'),
    [status, setStatus] = useState('pending_review'),
    [cursor, setCursor] = useState('')
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const list = useHostRead(
    api,
    'board-review?' + new URLSearchParams({ kind, status, cursor })
  )
  async function decide(id, next) {
    setBusy(true)
    setError('')
    try {
      await api('board-review/' + id, 'PUT', { status: next })
      list.retry()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section>
      <label>
        Game
        <select
          value={kind}
          onChange={(e) => {
            setKind(e.target.value)
            setCursor('')
          }}
        >
          <option value="word_chain">Word Chain</option>
          <option value="word_reveal">Word Reveal</option>
        </select>
      </label>
      <label>
        Review status
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value)
            setCursor('')
          }}
        >
          <option value="pending_review">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </label>
      <ReadState result={list} />
      {error && <p role="alert">{error}</p>}
      {list.data && (
        <>
          <ul className="personal-rows">
            {list.data.rows.map((b) => (
              <li key={b.id}>
                <details>
                  <summary>{b.title}</summary>
                  <p>
                    {[b.language, b.difficulty, ...(b.topics || [])]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  <ol>
                    {b.answers.map((answer, i) => (
                      <li key={i}>{answer}</li>
                    ))}
                  </ol>
                  <button
                    disabled={busy || b.status === 'approved'}
                    onClick={() => decide(b.id, 'approved')}
                  >
                    Approve
                  </button>
                  <button
                    disabled={busy || b.status === 'rejected'}
                    onClick={() => decide(b.id, 'rejected')}
                  >
                    Reject
                  </button>
                </details>
              </li>
            ))}
          </ul>
          {!list.data.rows.length && <p>No boards with this status.</p>}
          {list.data.next && (
            <button onClick={() => setCursor(list.data.next)}>
              More boards
            </button>
          )}
        </>
      )}
    </section>
  )
}

function Events({ api, review = false }) {
  const { translate, locale } = useWebLanguage()
  const [cursor, setCursor] = useState('')
  const result = useHostRead(
    api,
    review ? 'approvals?cursor=' + encodeURIComponent(cursor) : 'my-events'
  )
  return (
    <>
      {review && <BoardReviewLink api={api} />}
      {!review && <a href="/host/events/new">{translate('Create an event')}</a>}
      <ReadState result={result} />
      {result.data && (
        <>
          <ul className="personal-rows">
            {result.data.rows.map((e) => (
              <li key={e.id}>
                <a
                  href={
                    '/host/' + (review ? 'approvals' : 'events') + '/' + e.id
                  }
                >
                  {e.name}
                </a>
                <p>
                  {[
                    e.start && new Date(e.start).toLocaleString(locale),
                    translate(
                      e.approved ? 'Approved' : e.status?.replaceAll('_', ' ')
                    ),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </li>
            ))}
          </ul>
          {!result.data.rows.length && (
            <p>
              {review
                ? translate('No results awaiting approval.')
                : translate('You haven’t created any events yet.')}
            </p>
          )}
          {result.data.next && (
            <button onClick={() => setCursor(result.data.next)}>
              {translate('More results')}
            </button>
          )}
        </>
      )}
    </>
  )
}
const fieldNames = {
  home_team: 'Home team',
  away_team: 'Away team',
  player1: 'First player',
  player2: 'Second player',
  award_name: 'Award name',
  competition: 'Competition',
  venue: 'Venue',
  tournament: 'Tournament',
  year: 'Year',
  category: 'Category',
}
const emptyOption = () => ({ option: '', points: 1 })
const emptyQuestion = () => ({
  question: '',
  options: [emptyOption(), emptyOption()],
})
function EventForm({ api }) {
  const { translate } = useWebLanguage()
  const [mode, setMode] = useState('custom'),
    [template, setTemplate] = useState(''),
    [questions, setQuestions] = useState(() => [emptyQuestion()])
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const templates = useHostRead(api, mode === 'template' ? 'templates' : null)
  const selected = templates.data?.rows.find((t) => t.id === template)
  const fields = templateFields[selected?.type] || []
  function change(n, patch) {
    setQuestions((current) =>
      current.map((q, i) => (i === n ? { ...q, ...patch } : q))
    )
  }
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    const f = new FormData(e.currentTarget)
    const payload =
      mode === 'template'
        ? {
            template_id: template,
            visibility: f.get('public') ? 'public' : 'private',
            configuration: Object.fromEntries(fields.map((k) => [k, f.get(k)])),
          }
        : {
            name: f.get('name'),
            description: f.get('description'),
            category: f.get('category'),
            items: questions,
          }
    payload.start_time = new Date(f.get('starts')).toISOString()
    setBusy(true)
    setError('')
    try {
      const created = await api('my-events', 'POST', payload)
      location.assign('/host/events/' + created.id)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        <label>
          {translate('Event format')}
          <select value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="custom">
              {translate('Write your own questions')}
            </option>
            <option value="template">{translate('Use a template')}</option>
          </select>
        </label>
        <label>
          {translate('Event starts')}
          <input
            name="starts"
            type="datetime-local"
            required
            defaultValue={dateInput(Date.now() + 86400000)}
          />
        </label>
        {mode === 'template' ? (
          <>
            <ReadState result={templates} />
            {templates.data && (
              <>
                <label>
                  {translate('Template')}
                  <select
                    required
                    value={template}
                    onChange={(e) => setTemplate(e.target.value)}
                  >
                    <option value="">{translate('Choose a template')}</option>
                    {templates.data.rows.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </label>
                <fieldset key={template} disabled={!selected}>
                  <legend>{translate('Event details')}</legend>
                  {fields.map((k) => (
                    <label key={k}>
                      {translate(fieldNames[k])}
                      <input name={k} required={requiredFields.has(k)} />
                    </label>
                  ))}
                  <label>
                    <input type="checkbox" name="public" />{' '}
                    {translate('Make the event public')}
                  </label>
                </fieldset>
              </>
            )}
          </>
        ) : (
          <>
            <label>
              {translate('Event name')}
              <input name="name" required />
            </label>
            <label>
              {translate('Category')}
              <select name="category">
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {translate(c[0].toUpperCase() + c.slice(1))}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {translate('Description')}
              <textarea name="description" />
            </label>
            {questions.map((q, n) => (
              <fieldset key={n}>
                <legend>
                  {translate('Prediction question')} {n + 1}
                </legend>
                <label>
                  {translate('Question')} {n + 1}
                  <input
                    required
                    value={q.question}
                    onChange={(e) => change(n, { question: e.target.value })}
                  />
                </label>
                {q.options.map((o, i) => {
                  function update(patch) {
                    change(n, {
                      options: q.options.map((v, j) =>
                        i === j ? { ...v, ...patch } : v
                      ),
                    })
                  }
                  return (
                    <fieldset key={i}>
                      <legend>
                        {translate('Answer')} {i + 1}
                      </legend>
                      <label>
                        {translate('Option')} {i + 1}
                        <input
                          required
                          value={o.option}
                          onChange={(e) => update({ option: e.target.value })}
                        />
                      </label>
                      <label>
                        {translate('Points')}
                        <input
                          required
                          type="number"
                          min="1"
                          value={o.points}
                          onChange={(e) =>
                            update({
                              points:
                                e.target.value === ''
                                  ? ''
                                  : Number(e.target.value),
                            })
                          }
                        />
                      </label>
                      {q.options.length > 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            change(n, {
                              options: q.options.filter((_, j) => j !== i),
                            })
                          }
                        >
                          {translate('Remove option')}
                        </button>
                      )}
                    </fieldset>
                  )
                })}
                <button
                  type="button"
                  onClick={() =>
                    change(n, { options: [...q.options, emptyOption()] })
                  }
                >
                  {translate('Add option')}
                </button>
                {questions.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setQuestions(questions.filter((_, j) => n !== j))
                    }
                  >
                    {translate('Remove question')}
                  </button>
                )}
              </fieldset>
            ))}
            <button
              type="button"
              onClick={() => setQuestions([...questions, emptyQuestion()])}
            >
              {translate('Add question')}
            </button>
          </>
        )}
        <button className="button" disabled={mode === 'template' && !selected}>
          {translate('Create event')}
        </button>
        {error && <p role="alert">{translate(error)}</p>}
      </fieldset>
    </form>
  )
}
function ResultForm({ api, path, event, review, reload }) {
  const { translate, locale } = useWebLanguage()
  const [chosen, setChosen] = useState(() =>
    Object.fromEntries(event.picks.map((p) => [p.id, p.index]))
  )
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const picks = event.items.map((i) => ({ id: i.id, index: chosen[i.id] }))
  const complete =
    picks.length > 0 && picks.every((p) => Number.isInteger(p.index))
  const changed =
    event.picks.length !== Object.keys(chosen).length ||
    event.picks.some((p) => p.index !== chosen[p.id])
  async function act(approve) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      if (approve) {
        await api(path + '/approve', 'POST', {
          picks: event.picks,
          resultStatus: event.resultStatus,
        })
        if (review) {
          location.replace('/host/approvals')
          return
        }
      } else await api(path + '/result', 'PATCH', { picks })
      reload()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  return (
    <>
      <h2>{event.name}</h2>
      <p>
        {event.start && new Date(event.start).toLocaleString(locale)}
        {event.start && ' · '}
        {event.approved
          ? translate('Result approved')
          : translate(event.status?.replaceAll('_', ' '))}
      </p>
      {!review && Date.parse(event.start) > Date.now() && (
        <a href={'/host/slips?event=' + event.id}>
          {translate('Use in a Prediction slip')}
        </a>
      )}
      {event.resultStatus === 'no_result' && (
        <p>{translate('Saved outcome: no result.')}</p>
      )}
      {event.items.map((i) => (
        <fieldset key={i.id} disabled={busy || !event.editable}>
          <legend>{i.label}</legend>
          {i.options.map((o, index) => (
            <label key={index}>
              <input
                type="radio"
                name={i.id}
                checked={chosen[i.id] === index}
                onChange={() => setChosen({ ...chosen, [i.id]: index })}
              />{' '}
              {o}
            </label>
          ))}
        </fieldset>
      ))}
      {event.editable && (
        <button
          disabled={busy || !complete || !changed}
          onClick={() => act(false)}
        >
          {event.saved
            ? translate('Update outcome')
            : translate('Save outcome')}
        </button>
      )}
      {event.canApprove && (
        <button disabled={busy || changed} onClick={() => act(true)}>
          {translate('Approve saved outcome')}
        </button>
      )}
      {error && <p role="alert">{translate(error)}</p>}
    </>
  )
}
function EventResult({ api, record, review }) {
  const path = (review ? 'approvals/' : 'my-events/') + record
  const result = useHostRead(api, path)
  return (
    <>
      <ReadState result={result} />
      {result.data && (
        <ResultForm
          api={api}
          path={path}
          event={result.data}
          review={review}
          reload={result.retry}
        />
      )}
    </>
  )
}
function Overview({ api }) {
  const { translate } = useWebLanguage()
  const r = useHostRead(api, 'overview'),
    a = r.data
  return (
    <>
      <ReadState result={r} />
      {a && (
        <>
          <p>
            {a.contests ?? 0} {translate('contests ·')} {a.spaces ?? 0}{' '}
            {translate('Spaces')}
          </p>
          {[
            [a.participants, 'Top participants', 'contests'],
            [a.ranked, 'Top ranked', 'points'],
          ].map(([rows, title, unit]) => (
            <section key={title}>
              <h2>{translate(title)}</h2>
              {rows.length ? (
                <ol className="personal-rows">
                  {rows.map((r, i) => (
                    <li key={i}>
                      <strong>{r.name}</strong> · {r.count} {unit}
                    </li>
                  ))}
                </ol>
              ) : (
                <p>{translate('No participants yet.')}</p>
              )}
            </section>
          ))}
        </>
      )}
    </>
  )
}
const deliveryLabels = {
  method: 'Delivery method',
  bank: 'Bank',
  account: 'Account number',
  phone: 'Phone',
  address: 'Postal address',
  other: 'Other delivery details',
}
function Fee({ api, id }) {
  const { translate } = useWebLanguage()
  const r = useHostRead(api, 'winners/' + id + '/fee'),
    f = r.data
  return (
    <>
      <ReadState result={r} />
      {f && (
        <>
          <p>{f.header}</p>
          <p>
            {translate('The payout service fee covers the main reward only.')}
          </p>
          <dl>
            {f.rows.map((v, i) => (
              <React.Fragment key={i}>
                <dt>{v.label}</dt>
                <dd>{v.amount}</dd>
              </React.Fragment>
            ))}
          </dl>
          <p>{f.instructions}</p>
          <p>
            {[f.bank, f.account, f.name, f.reference]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <p>{f.additional}</p>
        </>
      )}
    </>
  )
}
function Winners({ api, id }) {
  const { translate } = useWebLanguage()
  const [reveal, setReveal] = useState(false),
    [fee, setFee] = useState(false)
  const r = useHostRead(api, 'winners/' + id + (reveal ? '?delivery=1' : '')),
    w = r.data
  return (
    <>
      <ReadState result={r} />
      {w && (
        <>
          <h2>{w.title}</h2>
          {w.groups.some((g) => g.rows.length) ? (
            <button onClick={() => setReveal(!reveal)}>
              {translate(
                reveal ? 'Hide delivery details' : 'Show delivery details'
              )}
            </button>
          ) : (
            <p>{translate('No winners available yet.')}</p>
          )}
          {w.groups.map((g) => (
            <section key={g.group}>
              <h3>
                {g.group
                  ? translate('Group') + ' ' + g.group
                  : translate('Winners')}
              </h3>
              <ul className="personal-rows">
                {g.rows.map((row, i) => (
                  <li key={i}>
                    <strong>{row.name}</strong> {translate('· Rank')} {row.rank}
                    {row.rewards.map((p, j) => (
                      <p key={j}>
                        {p.name ||
                          (p.recipient === 'group_positions'
                            ? translate('Bonus prize')
                            : translate('Winner’s prize'))}{' '}
                        ·{' '}
                        {[
                          p.currency,
                          p.value,
                          p.type === 'data'
                            ? 'GB'
                            : p.type === 'airtime'
                              ? translate('airtime')
                              : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                      </p>
                    ))}
                    {reveal && (
                      <dl>
                        {Object.entries(row.delivery || {})
                          .filter(([, v]) => v)
                          .map(([k, v]) => (
                            <React.Fragment key={k}>
                              <dt>{translate(deliveryLabels[k])}</dt>
                              <dd>{v}</dd>
                            </React.Fragment>
                          ))}
                      </dl>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {w.money && (
            <>
              <button onClick={() => setFee(!fee)}>
                {fee
                  ? translate('Hide payout service fee')
                  : translate('View payout service fee')}
              </button>
              {fee && <Fee api={api} id={id} />}
            </>
          )}
        </>
      )}
    </>
  )
}
export function HostOperations({ api, page }) {
  const { translate } = useWebLanguage()
  const { operation, record } = page
  if (operation === 'board-review') return <BoardReview api={api} />
  if (operation === 'overview') return <Overview api={api} />
  if (operation === 'winners') return <Winners api={api} id={record} />
  const review = operation === 'approvals'
  if (!review && !page.userEvents)
    return <p>{translate('Custom events are currently unavailable.')}</p>
  if (operation === 'events/new') return <EventForm api={api} />
  return record ? (
    <EventResult api={api} record={record} review={review} />
  ) : (
    <Events api={api} review={review} />
  )
}
