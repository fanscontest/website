import { useWebLanguage } from './web-language'
import React, { useRef, useState } from 'react'
import { ReadState, useHostRead } from './host-controls'

const stateName = (state) => state?.replaceAll('_', ' ')
const emptyBracket = [
  { label: '', no_of_groups: 1, advance_per_group: 2 },
  { label: '', no_of_groups: 1, advance_per_group: 1 },
]

function TournamentForm({ api, space, cfg }) {
  const { translate } = useWebLanguage()
  const templates = cfg.templates
  const preset = templates.find((t) => t.type === 'balanced') || templates[0]
  const [rounds, setRounds] = useState(preset?.rounds || emptyBracket)
  const [template, setTemplate] = useState(preset?.type || '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  function change(i, fields) {
    setTemplate('')
    setRounds(rounds.map((r, n) => (i === n ? { ...r, ...fields } : r)))
  }
  async function create(event) {
    event.preventDefault()
    if (lock.current) return
    const data = new FormData(event.currentTarget)
    let field = cfg.members
    for (const [i, round] of rounds.entries()) {
      if (field < round.no_of_groups * cfg.minimumGroup) {
        setError(
          translate(
            'Round {round} needs at least {minimum} fans. Its starting field is {field}.',
            {
              round: i + 1,
              minimum: round.no_of_groups * cfg.minimumGroup,
              field,
            }
          )
        )
        return
      }
      field = round.no_of_groups * round.advance_per_group
    }
    lock.current = true
    setBusy(true)
    setError('')
    try {
      const saved = await api('tournaments', 'POST', {
        space_id: space,
        title: data.get('title'),
        description: data.get('description'),
        rounds,
      })
      location.replace('/tournaments/' + saved.id)
    } catch (e) {
      setError(
        translate(e.message) +
          ' ' +
          translate('Check My tournaments before retrying.')
      )
      lock.current = false
      setBusy(false)
    }
  }
  return (
    <form onSubmit={create}>
      <fieldset disabled={busy}>
        <label>
          {translate('Tournament title')}
          <input name="title" required />
        </label>
        <label>
          {translate('Description')}
          <textarea name="description" />
        </label>
        {templates.length > 0 && (
          <label>
            {translate('Bracket template')}
            <select
              value={template}
              onChange={(e) => {
                const chosen = templates.find((t) => t.type === e.target.value)
                if (chosen) {
                  setTemplate(chosen.type)
                  setRounds(chosen.rounds)
                }
              }}
            >
              <option value="" disabled>
                {translate('Custom bracket')}
              </option>
              {templates.map((t) => (
                <option key={t.type} value={t.type}>
                  {t.type}
                </option>
              ))}
            </select>
          </label>
        )}
        <h2>{translate('Rounds')}</h2>
        <ol>
          {rounds.map((r, i) => (
            <li key={i}>
              {r.label || translate('Round') + ' ' + (i + 1)} · {r.no_of_groups}{' '}
              {Number(r.no_of_groups) === 1
                ? translate('Group')
                : translate('Groups')}{' '}
              {translate('· top')} {r.advance_per_group}{' '}
              {translate('per group')}{' '}
              {i === rounds.length - 1
                ? translate('win')
                : translate('advance')}
            </li>
          ))}
        </ol>
        <details>
          <summary>{translate('Customize rounds')}</summary>
          {rounds.map((r, i) => (
            <fieldset key={i}>
              <legend>
                {translate('Round')} {i + 1}
              </legend>
              <label>
                {translate('Round label')}
                <input
                  value={r.label || ''}
                  onChange={(e) => change(i, { label: e.target.value })}
                />
              </label>
              <label>
                {translate('Groups')}
                <input
                  type="number"
                  required
                  min="1"
                  value={r.no_of_groups}
                  onChange={(e) =>
                    change(i, {
                      no_of_groups:
                        e.target.value === '' ? '' : Number(e.target.value),
                    })
                  }
                />
              </label>
              <label>
                {translate('Advancing fans per group')}
                <input
                  type="number"
                  required
                  min="1"
                  value={r.advance_per_group}
                  onChange={(e) =>
                    change(i, {
                      advance_per_group:
                        e.target.value === '' ? '' : Number(e.target.value),
                    })
                  }
                />
              </label>
              {rounds.length > 2 && (
                <button
                  type="button"
                  onClick={() => {
                    setTemplate('')
                    setRounds(rounds.filter((_, n) => n !== i))
                  }}
                >
                  {translate('Remove round')} {i + 1}
                </button>
              )}
            </fieldset>
          ))}
          <button
            type="button"
            onClick={() => {
              setTemplate('')
              setRounds([
                ...rounds,
                { label: '', no_of_groups: 1, advance_per_group: 1 },
              ])
            }}
          >
            {translate('Add round')}
          </button>
        </details>
        {error && <p role="alert">{translate(error)}</p>}
        <button className="button" disabled={busy}>
          {translate('Create tournament')}
        </button>
      </fieldset>
    </form>
  )
}

function Create({ api, community, initial }) {
  const { translate } = useWebLanguage()
  const [space, setSpace] = useState(initial || '')
  const [cursor, setCursor] = useState(''),
    [prior, setPrior] = useState([])
  const spaces = useHostRead(
    community,
    'owned?cursor=' + encodeURIComponent(cursor)
  )
  const cfg = useHostRead(
    api,
    space ? 'tournaments/configuration/' + encodeURIComponent(space) : null
  )
  const all = [...prior, ...(spaces.data?.rows || [])]
  return (
    <>
      <ReadState result={spaces} />
      <label>
        {translate('Hosting Space')}
        <select value={space} onChange={(e) => setSpace(e.target.value)}>
          <option value="">{translate('Choose your Space')}</option>
          {initial && !all.some((s) => s.id === initial) && (
            <option value={initial}>{translate('Selected Space')}</option>
          )}
          {all.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      {spaces.data?.next && (
        <button
          onClick={() => {
            setPrior(all)
            setCursor(spaces.data.next)
          }}
        >
          {translate('More Spaces')}
        </button>
      )}
      {spaces.data && !all.length && (
        <a href="/spaces/new">{translate('Create a Space')}</a>
      )}
      {space && <ReadState result={cfg} />}
      {cfg.data &&
        (cfg.data.eligible ? (
          <TournamentForm key={space} api={api} space={space} cfg={cfg.data} />
        ) : (
          <p>
            {cfg.data.members < 32
              ? translate(
                  'A Space needs at least 32 members to host a tournament. This Space has'
                ) +
                ' ' +
                cfg.data.members +
                '.'
              : translate(
                  'Tournament creation is currently unavailable for this Space.'
                )}
          </p>
        ))}
    </>
  )
}

function Bracket({ api, id }) {
  const { translate } = useWebLanguage()
  const result = useHostRead(api, 'tournaments/' + id)
  const cup = result.data
  return (
    <>
      <ReadState result={result} />
      {cup && (
        <>
          <h2>{cup.title}</h2>
          <a href={'/channel/' + cup.space}>
            {cup.spaceName || translate('View Space')}
          </a>
          <p>{translate(stateName(cup.state))}</p>
          {cup.description && <p>{cup.description}</p>}
          <h3>{translate('Rounds')}</h3>
          <ol className="personal-rows">
            {cup.rounds.map((r, i) => (
              <li key={r.id}>
                <strong>
                  {r.label || translate('Round') + ' ' + r.number}
                </strong>
                <p>
                  {translate(stateName(r.state))} · {r.groups}{' '}
                  {r.groups === 1 ? translate('Group') : translate('Groups')}{' '}
                  {translate('· top')} {r.advance} {translate('per group')}{' '}
                  {i === cup.rounds.length - 1
                    ? translate('win')
                    : translate('advance')}
                </p>
                {r.contest && (
                  <a href={'/contest/' + r.contest}>
                    {translate('View round')} {r.number} {translate('contest')}
                  </a>
                )}
                {cup.nextRound === r.id && (
                  <a
                    href={
                      '/host/new/prediction?tournament=' +
                      cup.id +
                      '&round=' +
                      r.id
                    }
                  >
                    {translate('Host Prediction for round')} {r.number}
                  </a>
                )}
              </li>
            ))}
          </ol>
          <button onClick={result.retry}>{translate('Refresh bracket')}</button>
        </>
      )}
    </>
  )
}

function Directory({ api, space }) {
  const { translate } = useWebLanguage()
  const [cursor, setCursor] = useState(''),
    [prior, setPrior] = useState([])
  const result = useHostRead(
    api,
    'tournaments' +
      (space ? '/space/' + space : '') +
      '?cursor=' +
      encodeURIComponent(cursor)
  )
  const rows = [...prior, ...(result.data?.rows || [])]
  return (
    <>
      {(!space || result.data?.owner) && (
        <a
          className="button"
          href={'/tournaments/new' + (space ? '?space=' + space : '')}
        >
          {translate('Create a tournament')}
        </a>
      )}
      <ReadState result={result} />
      <ul className="personal-rows">
        {rows.map((c) => (
          <li key={c.id}>
            <a href={'/tournaments/' + c.id}>{c.title}</a>
            <p>{translate(stateName(c.state))}</p>
          </li>
        ))}
      </ul>
      {result.data && !rows.length && (
        <p>
          {space
            ? translate('This Space has no tournaments yet.')
            : translate('You haven’t hosted a tournament yet.')}
        </p>
      )}
      {result.data?.next && (
        <button
          onClick={() => {
            setPrior(rows)
            setCursor(result.data.next)
          }}
        >
          {translate('More tournaments')}
        </button>
      )}
    </>
  )
}

export function TournamentWorkspace({ api, community, page, space }) {
  const { translate } = useWebLanguage()
  return (
    <>
      {page.path !== '/tournaments' && (
        <a href="/tournaments">{translate('My tournaments')}</a>
      )}
      {page.record === 'new' ? (
        <Create api={api} community={community} initial={space} />
      ) : page.record ? (
        <Bracket api={api} id={page.record} />
      ) : (
        <Directory api={api} space={page.tournamentSpace} />
      )}
    </>
  )
}
