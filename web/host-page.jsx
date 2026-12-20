import { FormatMark } from './format-mark'
import { SponsorLink, PackagePicker, Sponsorships } from './sponsorships'
import { JuryPage, InviteJuror } from './jury-page'
import { CreatorLibrary } from './library-page'
import { useWebLanguage } from './web-language'
import { TournamentWorkspace } from './tournament-page'
import { HostOperations } from './host-operations'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  dateInput,
  defaultReward,
  Library,
  Prizes,
  ReadState,
  SlipBuilder,
  useHostRead,
} from './host-controls'
import {
  hostFormats,
  hostFormat,
  creativeCategories,
} from './hosting-formats.mjs'
import { SourcePicker } from './source-picker'

const names = { prediction: 'Prediction', checkin: 'Code Swap' }
const rules = {
  everyone: 'Everyone',
  yet_to_win: 'Fans who have yet to win',
  non_current_winners: 'Fans who are not current winners',
  first_time_participants: 'First-time participants',
  winners_only: 'Previous winners',
}
function readDate(value, previous) {
  if (previous && dateInput(previous) === value) return previous
  if (!value) return null
  const d = new Date(value)
  return Number.isFinite(d.getTime()) ? d.toISOString() : null
}
function Catalog({ api, space, userEvents }) {
  const { translate } = useWebLanguage()
  const [cursor, setCursor] = useState('')
  const result = useHostRead(
    api,
    'contests?cursor=' + encodeURIComponent(cursor)
  )
  const suffix = space ? '?space=' + encodeURIComponent(space) : ''
  return (
    <>
      <div className="host-workbench">
        <section>
          <h2 id="format-heading">{translate('Choose a format')}</h2>
          <nav className="host-format-grid" aria-labelledby="format-heading">
            {Object.entries(hostFormats).map(([slug, f]) => (
              <a key={slug} href={'/host/new/' + slug + suffix}>
                <FormatMark type={f.variant || f.type} />
                <span>{translate(f.name)}</span>
              </a>
            ))}
          </nav>
        </section>
        <aside>
          <h2>{translate('Creator tools')}</h2>
          <nav className="settings-links">
            <a href="/host/library">Content library</a>
            <a href={'/host/slips' + suffix}>{translate('Prediction slips')}</a>
            {userEvents && <a href="/host/events">{translate('My events')}</a>}
            <a href="/host/approvals">{translate('Pending approvals')}</a>
            <a href="/tournaments">{translate('My tournaments')}</a>
            <SponsorLink api={api} />
            <a href="/host/overview">{translate('Creator overview')}</a>
          </nav>
        </aside>
      </div>
      <h2>{translate('My contests')}</h2>
      <ReadState result={result} />
      {result.data && (
        <>
          <ul className="personal-rows">
            {result.data.rows.map((c) => (
              <li key={c.id}>
                <a
                  href={
                    (hostFormat(c.source_type, c.source_variant)
                      ? '/host/contests/'
                      : '/contest/') + c.id
                  }
                >
                  {c.title}
                </a>
                {!hostFormat(c.source_type, c.source_variant) &&
                  c.state === 'completed' && (
                    <a href={'/host/contests/' + c.id + '/winners'}>
                      {translate('Winners and rewards')}
                    </a>
                  )}
                <p>
                  {[
                    c.space,
                    translate(
                      hostFormat(c.source_type, c.source_variant)?.name ||
                        c.source_type
                    ),
                    translate(c.state),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </li>
            ))}
          </ul>
          {!result.data.rows.length && (
            <p>{translate('No hosted contests on this page.')}</p>
          )}
          {result.data.next && (
            <button onClick={() => setCursor(result.data.next)}>
              {translate('More contests')}
            </button>
          )}
        </>
      )}
    </>
  )
}
function Rooms({ api, id }) {
  const { translate } = useWebLanguage()
  const [after, setAfter] = useState(0)
  const rooms = useHostRead(api, 'contests/' + id + '/rooms?after=' + after)
  return (
    <section id="rooms">
      <h2>{translate('Code Swap rooms')}</h2>
      <ReadState result={rooms} />
      {rooms.data && (
        <>
          <button onClick={rooms.retry}>{translate('Refresh rooms')}</button>
          <ul className="personal-rows">
            {rooms.data.rows.map((r) => (
              <li key={r.number}>
                <strong>
                  {translate('Room')} {r.number} ·{' '}
                  {r.confirmed
                    ? translate('Confirmed')
                    : translate('In progress')}
                </strong>
                <ul>
                  {r.members.map((m, i) => (
                    <li key={i}>
                      {m.name || translate('Fan')} ·{' '}
                      {m.checked
                        ? translate('Checked in')
                        : translate('Waiting')}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          {!rooms.data.rows.length && (
            <p>{translate('No assigned rooms on this page.')}</p>
          )}
          {rooms.data.next && (
            <button onClick={() => setAfter(rooms.data.next)}>
              {translate('More rooms')}
            </button>
          )}
        </>
      )}
    </section>
  )
}

async function publish(api, user, fields, route = 'contests') {
  // Reuse both the key and the immediate start timestamp after an uncertain response.
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(
      JSON.stringify(route === 'contests' ? fields : [route, fields])
    )
  )
  const storageKey =
    'fc.publish.' +
    user.uid +
    '.' +
    Array.from(new Uint8Array(digest), (v) =>
      v.toString(16).padStart(2, '0')
    ).join('')
  const previous = sessionStorage.getItem(storageKey)
  const attempt = previous
    ? JSON.parse(previous)
    : { key: crypto.randomUUID(), start: new Date().toISOString() }
  sessionStorage.setItem(storageKey, JSON.stringify(attempt))
  const body =
    fields.source_type === 'prediction'
      ? { ...fields, timing: { start_at: attempt.start } }
      : fields
  const result = await api(route, 'POST', body, attempt.key)
  sessionStorage.removeItem(storageKey)
  return result.id
}

function ContestForm({
  api,
  readCommunity,
  page,
  user,
  original,
  slip,
  initialSpace,
  round,
  cup,
  roundQuery,
}) {
  const { translate, locale } = useWebLanguage()
  const format = original
    ? hostFormat(original.source_type, original.source_variant)
    : hostFormats[page.path.split('/').pop()]
  const type = format.type,
    prediction = type === 'prediction',
    checkIn = type === 'checkin'
  const preselected = new URL(page.canonical).searchParams.get('source')
  const sourceDetail = useHostRead(
    api,
    !original && preselected && ['guess', 'mc'].includes(type)
      ? 'library/' +
          (type === 'guess' ? 'boards/' : 'sheets/') +
          encodeURIComponent(preselected)
      : null
  )
  const [source, setSource] = useState(null)
  useEffect(() => {
    const r = sourceDetail.data
    if (
      r &&
      (type === 'guess'
        ? r.kind === format.variant
        : r.format === (format.variant || 'quiz'))
    )
      setSource({
        id: r.id,
        title: r.prompt || r.name,
        count: r.answer_count || r.answers?.length || r.puzzles?.length,
      })
  }, [sourceDetail.data, type, format.variant])
  const [space, setSpace] = useState(initialSpace || ''),
    [cursor, setCursor] = useState(''),
    [prior, setPrior] = useState([])
  const spaces = useHostRead(
    readCommunity,
    original ? null : 'owned?cursor=' + encodeURIComponent(cursor)
  )
  const options = useHostRead(
    api,
    !original && space
      ? 'teams?space=' + encodeURIComponent(space) + '&format=' + type
      : null
  )
  const allSpaces = [...prior, ...(spaces.data?.rows || [])]
  const [prizes, setPrizes] = useState(
    original?.rewards?.length ? original.rewards : [{ ...defaultReward }]
  )
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    lock = useRef(false)
  const [groups, setGroups] = useState(
      round?.groups || original?.no_of_groups || 1
    ),
    [customWindow, setCustomWindow] = useState(false)
  const regions = new Map()
  for (const c of page.regions || []) {
    if (c.continent)
      regions.set('continent:' + c.continent, c.continentName || c.continent)
    regions.set('country:' + c.code, c.name)
  }
  const sourceLink =
    '/host/slips' +
    (space ? '?space=' + encodeURIComponent(space) + (roundQuery || '') : '')
  const slipCloses = slip?.events.length
    ? Math.min(...slip.events.map((event) => Date.parse(event.start)))
    : NaN
  const upcomingSlip = slipCloses > Date.now()
  const starts = original?.timing?.start_at || Date.now() + 2 * 3600000
  const ends = original?.timing?.end_at || Number(new Date(starts)) + 600000
  async function submit(e) {
    e.preventDefault()
    if (lock.current) return
    const f = new FormData(e.currentTarget)
    const fields = {
      title: f.get('title'),
      description: f.get('description'),
      rewards: prizes,
      ...(original
        ? {}
        : {
            space_id: space,
            source_type: type,
            rule_preset: f.get('rule'),
            sponsorship_package_id:
              f.get('sponsorship_package_id') || undefined,
            allowed_regions: f.getAll('regions').map((r) => {
              const [type, code] = r.split(':')
              return { type, code }
            }),
          }),
    }
    if (!checkIn)
      Object.assign(fields, {
        no_of_groups: Number(groups),
        winners_per_group: round?.advance || Number(f.get('winners')),
        grouping_type: f.get('grouping') || 'system',
        ...(!original && {
          source_id: prediction ? slip?.id : type === 'mc' ? source?.id : '',
          source_variant: format.variant,
          ...(type === 'mc' && { zone_advantage: Number(f.get('zone')) }),
          ...(type === 'guess' && { board_id: source?.id }),
          ...(source && { no_of_puzzles: source.count }),
          ...(type === 'creative' && {
            category: f.get('category'),
            juror_selection_mode: f.get('juror_mode'),
          }),
          team_set_id: f.get('teams') || undefined,
        }),
      })
    else
      Object.assign(fields, {
        winning_rooms: Number(f.get('winning_rooms')),
        ...(!original && {
          room_size: Number(f.get('room_size')),
          room_visibility: f.get('room_visibility'),
        }),
      })
    if (original || !prediction)
      fields.timing = {
        start_at: readDate(f.get('start'), original?.timing?.start_at),
        end_at: readDate(f.get('end'), original?.timing?.end_at),
      }
    if (!original && checkIn && customWindow)
      fields.enrollment_timing = {
        start_at: readDate(f.get('opens')),
        end_at: readDate(f.get('closes')),
      }
    lock.current = true
    setBusy(true)
    setError('')
    try {
      const id = original
        ? (await api('contests/' + original.id, 'PATCH', fields)).id
        : await publish(
            api,
            user,
            fields,
            round ? 'tournaments/' + cup.id + '/rounds/' + round.id : 'contests'
          )
      location.assign(round ? '/tournaments/' + cup.id : '/host/contests/' + id)
    } catch (e) {
      setError(e.message)
      lock.current = false
      setBusy(false)
    }
  }
  return (
    <form className="contest-form" onSubmit={submit}>
      <fieldset disabled={busy}>
        {!original && (
          <>
            <ReadState result={spaces} />
            <label>
              {translate('Hosting Space')}
              <select
                required
                disabled={!!round}
                value={space}
                onChange={(e) => setSpace(e.target.value)}
              >
                <option value="">{translate('Choose your Space')}</option>
                {initialSpace &&
                  !allSpaces.some((s) => s.id === initialSpace) && (
                    <option value={initialSpace}>
                      {options.data?.spaceName || translate('Selected Space')}
                    </option>
                  )}
                {allSpaces.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            {spaces.data?.next && (
              <button
                type="button"
                onClick={() => {
                  setPrior(allSpaces)
                  setCursor(spaces.data.next)
                }}
              >
                {translate('More Spaces')}
              </button>
            )}
            {!allSpaces.length && spaces.data && (
              <a href="/spaces/new">{translate('Create a Space')}</a>
            )}
            {(type === 'guess' || type === 'mc') && (
              <SourcePicker
                api={api}
                format={format}
                selected={source}
                onSelect={setSource}
              />
            )}
            {type === 'creative' && (
              <>
                <label>
                  Choose jurors
                  <select name="juror_mode">
                    <option value="random">From the juror pool</option>
                    <option value="invited">Invite jurors</option>
                    <option value="hybrid">Pool and invitations</option>
                  </select>
                </label>
                <label>
                  Category
                  <select name="category">
                    {creativeCategories.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
              </>
            )}
            {prediction && (
              <section>
                <h2>{translate('Prediction slip')}</h2>
                {slip ? (
                  <>
                    <strong>{slip.name}</strong>
                    <p>
                      {upcomingSlip
                        ? translate(
                            'Entries close when the first event starts,'
                          ) +
                          ' ' +
                          new Date(slipCloses).toLocaleString(locale) +
                          '.'
                        : translate(
                            'Choose a slip with upcoming events to publish.'
                          )}
                    </p>
                  </>
                ) : (
                  <p>
                    {translate(
                      'Choose events and questions before publishing.'
                    )}
                  </p>
                )}
                <a href={sourceLink}>
                  {slip
                    ? translate('Change slip')
                    : translate('Choose or build a slip')}
                </a>
              </section>
            )}
          </>
        )}
        <h2>{translate('Contest details')}</h2>
        <label>
          {translate('Contest title')}
          <input
            name="title"
            required
            defaultValue={original?.title || slip?.name || ''}
          />
        </label>
        <label>
          {translate('Description')}
          <textarea
            name="description"
            required
            defaultValue={
              original?.description ||
              translate(
                prediction
                  ? 'Predict the outcomes with your Space.'
                  : checkIn
                    ? 'Exchange codes with your group to check in.'
                    : ''
              )
            }
          />
        </label>
        {(original || !prediction) && (
          <div className="paired-fields">
            <label>
              {translate('Play starts')}
              <input
                type="datetime-local"
                name="start"
                required
                defaultValue={dateInput(starts)}
              />
            </label>
            <label>
              {translate('Play ends')}
              <input
                type="datetime-local"
                name="end"
                required
                defaultValue={dateInput(ends)}
              />
            </label>
          </div>
        )}
        {checkIn && (
          <fieldset>
            <legend>{translate('Code Swap setup')}</legend>
            {!original && (
              <>
                <label>
                  {translate('People per room')}
                  <input
                    type="number"
                    min="2"
                    name="room_size"
                    required
                    defaultValue="2"
                  />
                </label>
                <label>
                  {translate('Member names in rooms')}
                  <select name="room_visibility">
                    <option value="hidden">{translate('Hidden')}</option>
                    <option value="visible">{translate('Visible')}</option>
                  </select>
                </label>
              </>
            )}
            {!original || original.room_size ? (
              <label>
                {translate('Winning rooms')}
                <input
                  type="number"
                  min="1"
                  name="winning_rooms"
                  required
                  defaultValue={
                    original
                      ? original.winners_per_group / original.room_size
                      : 1
                  }
                />
              </label>
            ) : (
              <p>
                {original.winners_per_group} {translate('winning places')}
              </p>
            )}
            {!original && (
              <>
                <p>
                  {translate(
                    'Enrollment normally opens at publication and closes ten minutes before play.'
                  )}
                </p>
                <label>
                  <input
                    type="checkbox"
                    checked={customWindow}
                    onChange={(e) => setCustomWindow(e.target.checked)}
                  />{' '}
                  {translate('Set an enrollment window')}
                </label>
                {customWindow && (
                  <>
                    <label>
                      {translate('Enrollment opens')}
                      <input
                        type="datetime-local"
                        name="opens"
                        required
                        defaultValue={dateInput(Date.now())}
                      />
                    </label>
                    <label>
                      {translate('Enrollment closes')}
                      <input
                        type="datetime-local"
                        name="closes"
                        required
                        defaultValue={dateInput(
                          new Date(starts).getTime() - 600000
                        )}
                      />
                    </label>
                  </>
                )}
              </>
            )}
          </fieldset>
        )}
        {round && (
          <p>
            {round.label || translate('Round') + ' ' + round.number}{' '}
            {translate('uses the tournament’s group and advancement settings.')}
          </p>
        )}
        {!checkIn && (
          <fieldset>
            <legend>{translate('Groups and teams')}</legend>
            <label>
              {translate('Groups')}
              <input
                type="number"
                min="1"
                required
                disabled={!!round}
                value={groups}
                onChange={(e) => setGroups(e.target.value)}
              />
            </label>
            <label>
              {translate('Winners per group')}
              <input
                type="number"
                min="1"
                required
                name="winners"
                disabled={!!round}
                defaultValue={
                  round?.advance || original?.winners_per_group || 1
                }
              />
            </label>
            {groups > 1 && !round && (
              <label>
                {translate('Group assignment')}
                <select
                  name="grouping"
                  defaultValue={original?.grouping_type || 'system'}
                >
                  <option value="system">{translate('Automatic')}</option>
                  <option value="open">{translate('Fans choose')}</option>
                </select>
              </label>
            )}
            {!original && space && (
              <label>
                {translate('Team set')}
                <select name="teams" key={space}>
                  <option value="">{translate('No teams')}</option>
                  {options.data?.rows.map((t) => (
                    <option value={t.id} key={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </fieldset>
        )}
        {!original && (
          <fieldset>
            <legend>{translate('Eligibility')}</legend>
            <label>
              {translate('Who can participate?')}
              <select name="rule">
                {Object.entries(rules).map(([v, label]) => (
                  <option key={v} value={v}>
                    {translate(label)}
                  </option>
                ))}
              </select>
            </label>
            {space && <ReadState result={options} />}
            {options.data?.worldwide && regions.size > 0 && (
              <label>
                {translate('Eligible regions (leave empty for worldwide)')}
                <select name="regions" key={space} multiple>
                  {Array.from(regions, ([v, label]) => (
                    <option key={v} value={v}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </fieldset>
        )}
        {type === 'mc' && !original && (
          <label>
            {translate('Submission zone advantage')}
            <select name="zone" defaultValue="1">
              {[0, 1, 2, 3].map((n) => (
                <option key={n} value={n}>
                  {n ? n + ' UP' : translate('None')}
                </option>
              ))}
            </select>
          </label>
        )}
        {!original && <PackagePicker api={api} />}
        <Prizes rows={prizes} setRows={setPrizes} bonus={!checkIn} />
        <button
          className="button"
          disabled={
            !original &&
            (!space ||
              !options.data ||
              (prediction && !upcomingSlip) ||
              (['mc', 'guess'].includes(type) && !source))
          }
        >
          {busy
            ? translate('Saving…')
            : original
              ? translate('Save contest')
              : translate('Publish') + ' ' + translate(format.name)}
        </button>
        {error && <p role="alert">{translate(error)}</p>}
      </fieldset>
    </form>
  )
}

function Manage({ api, readCommunity, page, user }) {
  const { translate, locale } = useWebLanguage()
  const result = useHostRead(api, 'contests/' + page.id)
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const c = result.data
  return (
    <>
      <ReadState result={result} />
      {c && (
        <>
          <h2>{c.title}</h2>
          <p>
            {translate(
              hostFormat(c.source_type, c.source_variant)?.name || c.source_type
            )}{' '}
            · {translate(c.state)}
          </p>
          <nav
            className="settings-links"
            aria-label={translate('Contest tools')}
          >
            <a href={'/contest/' + c.id}>{translate('View contest')}</a>
            <a href={'/host/contests/' + c.id + '/winners'}>
              {translate('Winners and rewards')}
            </a>
          </nav>
          {c.source_type === 'creative' && c.state === 'paused' && (
            <details>
              <summary>{translate('Proceed to judging')}</summary>
              <p>{translate('Start judging with the available jurors?')}</p>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true)
                  setError('')
                  try {
                    await api('contests/' + c.id + '/force-proceed', 'POST', {})
                    result.retry()
                  } catch (e) {
                    setError(e.message)
                  } finally {
                    setBusy(false)
                  }
                }}
              >
                {translate('Confirm and start judging')}
              </button>
            </details>
          )}
          <SponsorLink api={api} contest={c.id} />
          {c.canInviteJurors && <InviteJuror api={api} id={c.id} />}
          {c.enrollment && (
            <p>
              {translate('Enrollment runs from')}{' '}
              {new Date(c.enrollment.start_at).toLocaleString(locale)}{' '}
              {translate('to')}{' '}
              {new Date(c.enrollment.end_at).toLocaleString(locale)}.
            </p>
          )}
          {c.editable && (
            <>
              <details>
                <summary>{translate('Edit contest')}</summary>
                <ContestForm
                  page={page}
                  api={api}
                  readCommunity={readCommunity}
                  user={user}
                  original={c}
                />
              </details>
              <details>
                <summary>{translate('Cancel contest')}</summary>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault()
                    setBusy(true)
                    try {
                      await api('contests/' + c.id, 'DELETE', { confirm: true })
                      location.replace('/host')
                    } catch (err) {
                      setError(err.message)
                      setBusy(false)
                    }
                  }}
                >
                  <label>
                    <input type="checkbox" required />{' '}
                    {translate('Confirm cancellation of')} {c.title}
                  </label>
                  <button disabled={busy}>
                    {translate('Confirm cancellation')}
                  </button>
                </form>
              </details>
            </>
          )}
          {error && <p role="alert">{translate(error)}</p>}
          {c.source_type === 'checkin' && <Rooms api={api} id={c.id} />}
        </>
      )}
    </>
  )
}

export function HostWorkspace({ page, session, user }) {
  const { translate } = useWebLanguage()
  const active = useRef(true)
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])
  const api = useMemo(
    () =>
      async (...args) => {
        const value = await session.host(user, ...args)
        if (!active.current) throw Error('Account changed.')
        return value
      },
    [session, user]
  )
  const community = useMemo(
    () => (path) => session.community(user, path),
    [session, user]
  )
  const params = new URL(page.canonical).searchParams
  const space = params.get('space'),
    editing = page.path === '/host/slips' ? params.get('edit') : null
  const id =
    editing || (page.path.endsWith('/prediction') && params.get('slip'))
  const slip = useHostRead(api, id ? 'slips/' + encodeURIComponent(id) : null)
  const tournamentId = params.get('tournament'),
    roundId = params.get('round')
  const inRound =
    (page.path === '/host/slips' || page.path === '/host/new/prediction') &&
    (params.has('tournament') || params.has('round'))
  const validRound =
    inRound &&
    [tournamentId, roundId].every(
      (v) => typeof v === 'string' && /^[\w-]{1,150}$/.test(v)
    )
  const tournament = useHostRead(
    api,
    validRound ? 'tournaments/' + tournamentId : null
  )
  const cup = tournament.data
  const round =
    cup?.nextRound === roundId && cup?.rounds.find((r) => r.id === roundId)
  const roundQuery = round ? '&tournament=' + cup.id + '&round=' + round.id : ''
  const hostingSpace = inRound ? cup?.space : space
  const creatingFormat = page.path.startsWith('/host/new/') ? hostFormats[page.path.split('/').pop()] : null
  return (
    <section className={page.path === '/host' ? 'host-dashboard' : 'panel settings-panel'}>
      {page.path === '/host' ? (
        <header className="host-mast"><h1>{page.title}</h1></header>
      ) : (
        <header className="workspace-heading">
          <a className="workspace-back" href="/host">{translate('Host dashboard')}</a>
          <div className="workspace-title">
            {creatingFormat && <FormatMark type={creatingFormat.variant || creatingFormat.type} />}
            <h1>{page.title}</h1>
          </div>
          {creatingFormat && (
            <a className="workspace-guide" href={'/help/guide?game=' + page.path.split('/').pop()}>
              {translate('How to play')}
            </a>
          )}
        </header>
      )}
      {cup && <a href={'/tournaments/' + cup.id}>{cup.title}</a>}
      {page.tournament ? (
        <TournamentWorkspace {...{ api, community, page, space }} />
      ) : inRound && !round ? (
        validRound && !cup ? (
          <ReadState result={tournament} />
        ) : (
          <p role="alert">
            {translate('This round is unavailable for hosting.')}
          </p>
        )
      ) : page.path === '/activity/jury' ? (
        <JuryPage api={api} />
      ) : page.path === '/host/library' ? (
        <CreatorLibrary api={api} page={page} />
      ) : page.operation === 'sponsorships' ? (
        <Sponsorships api={api} page={page} />
      ) : page.operation ? (
        <HostOperations api={api} page={page} />
      ) : page.id ? (
        <Manage {...{ api, readCommunity: community, page, user }} />
      ) : page.path === '/host' ? (
        <Catalog userEvents={page.userEvents} {...{ api, space }} />
      ) : (
        <>
          {id && <ReadState result={slip} />}
          {(!id || slip.data) &&
            (page.path === '/host/slips' ? (
              <>
                {(!editing || !slip.data?.locked) && (
                  <SlipBuilder
                    ownEvents={page.userEvents}
                    target={params.get('event')}
                    api={api}
                    initial={slip.data}
                    space={hostingSpace}
                    roundQuery={roundQuery}
                  />
                )}
                <Library {...{ api, page, space: hostingSpace, roundQuery }} />
              </>
            ) : (
              <ContestForm
                {...{
                  api,
                  readCommunity: community,
                  page,
                  user,
                  slip: slip.data,
                  initialSpace: hostingSpace,
                  cup,
                  round,
                  roundQuery,
                }}
              />
            ))}
        </>
      )}
    </section>
  )
}
