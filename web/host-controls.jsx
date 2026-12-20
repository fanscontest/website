import { useWebLanguage } from './web-language'
import React, { useEffect, useState } from 'react'
import {
  highlightedPair,
  eligibleHighlights,
} from './prediction-quick-build.mjs'

export function useHostRead(read, path) {
  const [record, setRecord] = useState(null),
    [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    if (path)
      read(path)
        .then((data) => {
          if (active) setRecord({ path, data })
        })
        .catch((error) => {
          if (active) setRecord({ path, error })
        })
    return () => {
      active = false
    }
  }, [read, path, revision])
  const current = record?.path === path ? record : null
  return {
    ...current,
    retry: () => {
      setRecord(null)
      setRevision((n) => n + 1)
    },
  }
}
export function ReadState({ result }) {
  const { translate } = useWebLanguage()
  if (result.error)
    return (
      <p role="alert">
        {translate(result.error.message)}{' '}
        <button type="button" onClick={result.retry}>
          {translate('Retry')}
        </button>
      </p>
    )
  if (!result.data) return <p role="status">{translate('Loading…')}</p>
  return null
}
export function dateInput(value) {
  const d = new Date(value)
  return Number.isFinite(d.getTime())
    ? new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
    : ''
}
export const defaultReward = {
  awarded_to: 'contest_winners',
  reward_type: 'other',
  value: 'Bragging rights',
  currency: '',
  redemption_condition: '',
}
export function Prizes({ rows, setRows, bonus }) {
  const { translate } = useWebLanguage()
  function change(i, fields) {
    setRows(rows.map((r, n) => (i === n ? { ...r, ...fields } : r)))
  }
  return (
    <fieldset>
      <legend>{translate('Prizes')}</legend>
      {rows.map((r, i) => (
        <fieldset key={i}>
          <legend>
            {i ? translate('Bonus Reward') : translate('Main Reward')}
          </legend>
          {i > 0 && (
            <>
              <label>
                {translate('Bonus name')}
                <input
                  required
                  value={r.name || ''}
                  onChange={(e) => change(i, { name: e.target.value })}
                />
              </label>
              <fieldset>
                <legend>{translate('Group finishing positions')}</legend>
                <div className="position-slots">
                  {(r.positions?.length ? r.positions : [0]).map(
                    (position, n, slots) => (
                      <label key={n}>
                        <span className="visually-hidden">
                          Position {n + 1}
                        </span>
                        <input
                          type="number"
                          min="1"
                          required
                          step="1"
                          value={position || ''}
                          onChange={(e) => {
                            const next = slots.slice()
                            next[n] = Number(e.target.value)
                            change(i, { positions: next })
                          }}
                        />
                        {slots.length > 1 && (
                          <button
                            type="button"
                            aria-label={'Remove position ' + (n + 1)}
                            onClick={() =>
                              change(i, {
                                positions: slots.filter(
                                  (_, index) => index !== n
                                ),
                              })
                            }
                          >
                            ×
                          </button>
                        )}
                      </label>
                    )
                  )}
                  <button
                    type="button"
                    aria-label="Add position"
                    onClick={() =>
                      change(i, {
                        positions: [
                          ...(r.positions?.length ? r.positions : [0]),
                          0,
                        ],
                      })
                    }
                  >
                    +
                  </button>
                </div>
                {r.positions?.length > new Set(r.positions).size && (
                  <p role="alert">Use each position once.</p>
                )}
              </fieldset>
            </>
          )}
          <label>
            {translate('Prize type')}
            <select
              value={
                !i &&
                r.reward_type === 'other' &&
                r.value === defaultReward.value
                  ? 'none'
                  : r.reward_type
              }
              onChange={(e) =>
                change(i, {
                  reward_type:
                    e.target.value === 'none' ? 'other' : e.target.value,
                  value: e.target.value === 'none' ? defaultReward.value : '',
                  currency: '',
                })
              }
            >
              {!i && <option value="none">{translate('None')}</option>}
              {['other', 'money', 'data', 'airtime'].map((t) => (
                <option key={t} value={t}>
                  {translate(t[0].toUpperCase() + t.slice(1))}
                </option>
              ))}
            </select>
          </label>
          {(i > 0 ||
            r.reward_type !== 'other' ||
            r.value !== defaultReward.value) && (
            <label>
              {translate('Prize value')}
              <input
                required
                value={r.value}
                onChange={(e) => change(i, { value: e.target.value })}
              />
            </label>
          )}
          {['airtime', 'money'].includes(r.reward_type) && (
            <label>
              {translate('Currency')}
              <input
                required
                maxLength={3}
                pattern="[A-Z]{3}"
                placeholder="NGN"
                value={r.currency || ''}
                onChange={(e) =>
                  change(i, { currency: e.target.value.toUpperCase() })
                }
              />
            </label>
          )}
          <label>
            {translate('Redemption instructions')}
            <input
              value={r.redemption_condition || ''}
              onChange={(e) =>
                change(i, { redemption_condition: e.target.value })
              }
            />
          </label>
          {i > 0 && (
            <button
              type="button"
              onClick={() => setRows(rows.filter((_, n) => n !== i))}
            >
              {translate('Remove bonus prize')}
            </button>
          )}
        </fieldset>
      ))}
      {bonus && rows.length === 1 && (
        <button
          type="button"
          onClick={() =>
            setRows([
              ...rows,
              {
                ...defaultReward,
                value: '',
                name: '',
                awarded_to: 'group_positions',
                positions: [],
              },
            ])
          }
        >
          {translate('Add bonus prize')}
        </button>
      )}
    </fieldset>
  )
}
export function Library({ api, page, space, roundQuery = '' }) {
  const { translate, locale } = useWebLanguage()
  const [catalog, setCatalog] = useState('slips'),
    [cursor, setCursor] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const list = useHostRead(
    api,
    catalog + '?cursor=' + encodeURIComponent(cursor)
  )
  const spaceArg =
    (space ? '&space=' + encodeURIComponent(space) : '') + roundQuery
  async function clone(id) {
    setBusy(true)
    setError('')
    try {
      const copy = await api(
        'slips/' +
          id +
          '/clone' +
          (catalog === 'curated' ? '?catalog=curated' : ''),
        'POST',
        {}
      )
      location.assign('/host/slips?edit=' + copy.id + spaceArg)
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }
  return (
    <section>
      <h2>{translate('Slip library')}</h2>
      {page.curated && (
        <label>
          {translate('Library')}
          <select
            value={catalog}
            onChange={(e) => {
              setCatalog(e.target.value)
              setCursor('')
            }}
          >
            <option value="slips">{translate('My slips')}</option>
            <option value="curated">{translate('Curated slips')}</option>
          </select>
        </label>
      )}
      <ReadState result={list} />
      {list.data && (
        <>
          <ul className="personal-rows">
            {list.data.rows.map((s) => (
              <li key={s.id}>
                <strong>{s.name}</strong>
                <details>
                  <summary>
                    {s.events.length} {translate('events')}
                  </summary>
                  {s.events.map((e) => (
                    <p key={e.id}>
                      {e.name} · {new Date(e.start).toLocaleString(locale)}
                    </p>
                  ))}
                </details>
                {catalog === 'slips' && !s.locked && (
                  <>
                    <a href={'/host/new/prediction?slip=' + s.id + spaceArg}>
                      {translate('Use this slip')}
                    </a>
                    {' · '}
                    <a href={'/host/slips?edit=' + s.id + spaceArg}>
                      {translate('Edit slip')}
                    </a>{' '}
                  </>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => clone(s.id)}
                >
                  {translate('Make a copy')}
                </button>
              </li>
            ))}
          </ul>
          {!list.data.rows.length && (
            <p>{translate('No slips on this page.')}</p>
          )}
          {list.data.next && (
            <button onClick={() => setCursor(list.data.next)}>
              {translate('More slips')}
            </button>
          )}
        </>
      )}
      {error && <p role="alert">{translate(error)}</p>}
    </section>
  )
}

export function SlipBuilder({
  api,
  initial,
  space,
  ownEvents,
  target,
  roundQuery = '',
}) {
  const { translate, locale } = useWebLanguage()
  const [name, setName] = useState(initial?.name || '')
  const [chosen, setChosen] = useState(() =>
    Object.fromEntries(
      (initial?.events || []).map((e) => [
        e.id,
        { ...e, items: e.items.filter((i) => i.selected) },
      ])
    )
  )
  const [search, setSearch] = useState(''),
    [cursor, setCursor] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const results = useHostRead(
      api,
      'events?' + search + '&cursor=' + encodeURIComponent(cursor)
    ),
    highlights = useHostRead(api, 'highlights')
  const [view, setView] = useState(ownEvents && target ? 'mine' : 'events')
  const mine = useHostRead(
    api,
    ownEvents && view === 'mine' ? 'own-slip-events' : null
  )
  const list = view === 'mine' ? mine : view === 'events' ? results : highlights
  function toggle(event, item, checked) {
    const items = chosen[event.id]?.items || []
    const updated = checked
      ? [...items, { ...item, double: false }]
      : items.filter((i) => i.id !== item.id)
    const copy = { ...chosen }
    if (updated.length) copy[event.id] = { ...event, items: updated }
    else delete copy[event.id]
    setChosen(copy)
  }
  async function save(e) {
    e.preventDefault()
    const events = Object.values(chosen).filter((e) => e.items.length)
    if (!events.length) {
      setError('Select at least one prediction question.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const saved = await api(
        initial ? 'slips/' + initial.id : 'slips',
        initial ? 'PUT' : 'POST',
        {
          name,
          events: events.map((e) => ({
            es_event_id: e.id,
            items: e.items.map((i) => ({
              [i.template ? 'event_template_item_id' : 'item_id']: i.id,
              configuration: { double_up: i.double },
            })),
          })),
        }
      )
      location.assign(
        '/host/new/prediction?slip=' +
          saved.id +
          (space ? '&space=' + encodeURIComponent(space) : '') +
          roundQuery
      )
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }
  return (
    <>
      <h2>{initial ? translate('Edit slip') : translate('Build a slip')}</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const q = new URLSearchParams()
          for (const [k, v] of new FormData(e.currentTarget)) if (v) q.set(k, v)
          setSearch(q.toString())
          setCursor('')
          setView('events')
        }}
      >
        <label>
          {translate('Find events')}
          <input type="search" name="q" />
        </label>
        <label>
          {translate('From')}
          <input name="date_from" type="date" />
        </label>
        <label>
          {translate('Through')}
          <input name="date_to" type="date" />
        </label>
        <button>{translate('Search events')}</button>
      </form>
      <nav className="directory-tabs">
        <button type="button" onClick={() => setView('events')}>
          {translate('Events')}
        </button>
        {ownEvents && (
          <button type="button" onClick={() => setView('mine')}>
            {translate('My events')}
          </button>
        )}
        <button type="button" onClick={() => setView('highlights')}>
          {translate('Highlights')}
        </button>
      </nav>
      {Object.keys(chosen).length === 0 &&
        eligibleHighlights(highlights.data?.rows || []).length >= 2 && (
          <button
            type="button"
            className="share"
            onClick={() => {
              const pair = highlightedPair(highlights.data.rows)
              if (pair.length) {
                setChosen(
                  Object.fromEntries(pair.map((event) => [event.id, event]))
                )
                if (!name) setName('Prediction Challenge')
              }
            }}
          >
            Build a slip from two highlights
          </button>
        )}
      <ReadState result={list} />
      {list.data && (
        <>
          {list.data.rows
            .filter((e) => Date.parse(e.start) > Date.now())
            .map((event) => (
              <details
                key={event.id}
                open={
                  view === 'mine' && event.record === target ? true : undefined
                }
              >
                <summary>
                  {event.name} · {new Date(event.start).toLocaleString(locale)}
                </summary>
                {event.items.map((item) => (
                  <label key={item.id}>
                    <input
                      type="checkbox"
                      checked={
                        !!chosen[event.id]?.items.some((i) => i.id === item.id)
                      }
                      onChange={(e) => toggle(event, item, e.target.checked)}
                    />{' '}
                    {item.name}
                  </label>
                ))}
                {!event.items.length && (
                  <p>{translate('No prediction questions available.')}</p>
                )}
              </details>
            ))}
          {!list.data.rows.some((e) => Date.parse(e.start) > Date.now()) && (
            <p>{translate('No upcoming events on this page.')}</p>
          )}
          {view === 'events' && list.data.next && (
            <button onClick={() => setCursor(list.data.next)}>
              {translate('More events')}
            </button>
          )}
        </>
      )}
      <form onSubmit={save}>
        <fieldset disabled={busy}>
          <legend>{translate('Your slip')}</legend>
          <label>
            {translate('Slip name')}
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          {Object.values(chosen).map((event) => (
            <section key={event.id}>
              <h3>{event.name}</h3>
              {event.items.map((item) => (
                <div key={item.id}>
                  {item.name}{' '}
                  <label>
                    <input
                      type="checkbox"
                      checked={item.double}
                      onChange={(e) =>
                        setChosen({
                          ...chosen,
                          [event.id]: {
                            ...event,
                            items: event.items.map((i) =>
                              i.id === item.id
                                ? { ...i, double: e.target.checked }
                                : i
                            ),
                          },
                        })
                      }
                    />{' '}
                    {translate('Allow double points')}
                  </label>
                  <button
                    type="button"
                    onClick={() => toggle(event, item, false)}
                  >
                    {translate('Remove question')}
                  </button>
                </div>
              ))}
            </section>
          ))}
          <button className="button">
            {translate('Save slip and continue')}
          </button>
        </fieldset>
      </form>
      {error && <p role="alert">{translate(error)}</p>}
    </>
  )
}
