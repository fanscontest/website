import { useWebLanguage } from './web-language'
import React, { useEffect, useState } from 'react'
import { accountHref } from './account-nav'
import { EventTime } from './activity-list'
import { activityHref, calendarHref } from './activity-path.mjs'
import { MobileParticipation } from './mobile-participation'
import { connect } from './space-membership'
import { ShareLink } from './space-page'

const titles = {
  schedule: 'Upcoming',
  history: 'History',
  results: 'Results and rewards',
  submissions: 'Submission feed',
}
const empty = {
  schedule: 'There are no contests on your schedule.',
  history: 'Your entries will appear here after you participate.',
  submissions: 'No submissions yet.',
}

function ActivityRows({ page, data }) {
  const { translate } = useWebLanguage()
  if (!data.rows.length) return <p>{translate(empty[page.view])}</p>
  return (
    <ul className="personal-rows">
      {data.rows.map((row, index) => {
        if (page.view === 'submissions')
          return (
            <li key={row.number ?? index}>
              <strong>{row.name || translate('Fan')}</strong>{' '}
              {translate('· Submission')} {row.number}
              {row.group && ' ' + translate('· Group') + ' ' + row.group}
              <br />
              <EventTime value={row.date} />
            </li>
          )
        const history = page.view === 'history'
        const c = history ? row.contest : row
        const calendar = history ? null : calendarHref(c)
        return (
          <li key={row.id || c.id}>
            <div>
              <strong>{c.title}</strong>
              <small>{c.space}</small>
            </div>
            {history ? (
              <>
                <EventTime value={row.date} />
                <p>
                  {row.status === 'timed_out'
                    ? translate('Timed out')
                    : translate('Submitted')}
                  {row.number ? ' ' + translate('· Entry #') + row.number : ''}
                  {row.score != null
                    ? ' · ' + translate('{count} points', { count: row.score })
                    : row.status === 'participated'
                      ? ' ' + translate('· Result pending')
                      : ''}
                </p>
              </>
            ) : (
              <>
                <EventTime
                  value={c.start}
                  fallback={translate('Start time to be announced')}
                />
                <MobileParticipation contest={c} compact />
              </>
            )}
            <nav
              aria-label={translate('Actions for') + ' ' + c.title}
              className="directory-pages"
            >
              {c.public && (
                <a href={'/contest/' + c.id}>{translate('View contest')}</a>
              )}
              {(history || !c.public) && (
                <a href={activityHref('results', c.id)}>
                  {translate('View results')}
                </a>
              )}
              {calendar && (
                <a href={calendar} download={c.id + '.ics'}>
                  {translate('Add to calendar')}
                </a>
              )}
            </nav>
          </li>
        )
      })}
    </ul>
  )
}

function rewardLabel(reward, translate) {
  if (
    reward.type === 'none' ||
    (reward.type === 'other' && reward.amount === '0')
  )
    return translate('Bragging rights')
  if (reward.type === 'money')
    return [reward.currency, reward.amount].filter(Boolean).join(' ')
  if (reward.type === 'other') return reward.amount
  return [reward.amount, reward.currency, reward.type].filter(Boolean).join(' ')
}

function ResultBoard({ data, page }) {
  const { translate } = useWebLanguage()
  const { mine, final, contest } = data
  if (data.pending)
    return (
      <p>
        {final
          ? translate('Final results are pending.')
          : translate('No live scores have been published yet.')}
      </p>
    )
  return (
    <>
      <h3>
        {final ? translate('Final results') : translate('Live standings')}
      </h3>
      {mine && (
        <section>
          <h4>{translate('Your result')}</h4>
          <p>
            {mine.score == null
              ? translate('Result pending')
              : translate('{count} points', { count: mine.score })}
            {mine.rank ? ' ' + translate('· Overall #') + mine.rank : ''}
            {mine.groupRank
              ? ' ' + translate('· Group #') + mine.groupRank
              : ''}
            {mine.winner && ' ' + translate('· Contest winner')}
          </p>
          {mine.submissionZone && (
            <p>
              {translate('Submission zone')} · {mine.submissionZone}
              {Number(mine.zoneDeduction) > 0 &&
                ' · ' + translate('Deduction') + ' ' + mine.zoneDeduction}
            </p>
          )}
          {!!mine.answers?.length && (
            <details>
              <summary>{translate('Review your answers')}</summary>
              <ol>
                {mine.answers.map((row, i) => (
                  <li key={i}>
                    <strong>{row.question}</strong>
                    <p>
                      {translate('Your answer')} ·{' '}
                      {row.submitted || translate('No answer')}
                    </p>
                    {row.correct && (
                      <p>
                        {translate('Correct answer')} · {row.correct}
                      </p>
                    )}
                    {row.points != null && (
                      <small>
                        {translate('{count} points', { count: row.points })}
                      </small>
                    )}
                    {row.explanation && <p>{row.explanation}</p>}
                  </li>
                ))}
              </ol>
            </details>
          )}
          {mine.events.map((event) => (
            <div key={event.id}>
              <strong>{event.name}</strong>
              <ul>
                {event.items.map((item) => (
                  <li key={item.id}>
                    {item.label} {translate('· Your pick:')} {item.pick} ·{' '}
                    {item.outcome
                      ? translate('Outcome:') +
                        ' ' +
                        item.outcome +
                        (item.points != null
                          ? ' · ' +
                            translate('{count} points', { count: item.points })
                          : '')
                      : translate('Outcome pending')}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {mine.rewards.length > 0 && (
            <section>
              <h4>{translate('Your rewards')}</h4>
              {mine.rewards.map((reward, index) => (
                <div key={index}>
                  <strong>
                    {reward.name ||
                      (reward.bonus
                        ? translate('Group bonus')
                        : translate('Winner reward'))}
                  </strong>
                  <p>{rewardLabel(reward, translate)}</p>
                  {reward.condition && (
                    <p>
                      {translate('To redeem:')} {reward.condition}
                    </p>
                  )}
                  {reward.type !== 'none' &&
                    !(reward.type === 'other' && reward.amount === '0') && (
                      <a
                        href={
                          ['data', 'airtime'].includes(reward.type)
                            ? '/settings/profile'
                            : '/settings/rewards'
                        }
                      >
                        {['data', 'airtime'].includes(reward.type)
                          ? translate('Update reward phone number')
                          : translate('Reward delivery settings')}
                      </a>
                    )}
                </div>
              ))}
            </section>
          )}
          {mine.shareId && (
            <ShareLink
              canonical={
                new URL(
                  '/result/' + contest.id + '/' + mine.shareId,
                  page.canonical
                ).href
              }
            />
          )}
        </section>
      )}
      {data.conditions.length > 0 && (
        <section>
          <h4>{translate('Reward conditions')}</h4>
          <ul>
            {data.conditions.map((item, index) => (
              <li key={index}>
                <strong>{item.title}</strong> ·{' '}
                {rewardLabel(item.reward, translate)}
                <p>{item.description}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {data.groups.length === 0 && <p>{translate('No ranked entries yet.')}</p>}
      {data.groups.map((group) => (
        <section key={group.name}>
          <h4>
            {group.name
              ? translate('Group') + ' ' + group.name
              : translate('Standings')}
          </h4>
          <ul className="personal-rows">
            {group.rows.map((row, index) => (
              <li key={index}>
                {row.rank && '#' + row.rank + ' · '}
                {row.name || translate('Fan')}
                {row.team && ' · ' + row.team} ·{' '}
                {row.score == null
                  ? translate('Pending')
                  : translate('{count} points', { count: row.score })}
                {row.winner && ' ' + translate('· Winner')}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {data.teams.length > 0 && (
        <section>
          <h4>{translate('Team standings')}</h4>
          <ul>
            {data.teams.map((team) => (
              <li key={team.name}>
                {team.name} · {team.winners} {translate('wins ·')} {team.share}%
                {team.leading && ' ' + translate('· Leading')}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

function MemberView({ page, user, session }) {
  const [revision, setRevision] = useState(0),
    [state, setState] = useState({ loading: true })
  const { view, contestId, cursor } = page
  useEffect(() => {
    let active = true
    setState({ loading: true })
    session
      .activity(user, view, contestId, cursor)
      .then((data) => {
        if (active) setState({ data })
      })
      .catch((err) => {
        if (active)
          setState({ error: err.message, expired: err.status === 401 })
      })
    return () => {
      active = false
    }
  }, [session, user, view, contestId, cursor, revision])
  useEffect(() => {
    if (view !== 'results' || state.data?.final !== false) return
    const timer = setTimeout(() => setRevision((v) => v + 1), 600000)
    return () => clearTimeout(timer)
  }, [view, state.data])
  return (
    <ActivityPanel
      page={page}
      state={state}
      refresh={() => setRevision((v) => v + 1)}
    />
  )
}

function ActivityPanel({ page, state, refresh }) {
  const { translate } = useWebLanguage()
  const { view, contestId, cursor } = page
  const { data, error } = state
  return (
    <section className="panel personal-panel">
      <h2>{data?.contest?.title || translate(titles[view])}</h2>
      {contestId && (
        <nav
          className="directory-tabs"
          aria-label={translate('Contest activity')}
        >
          {['results', 'submissions'].map((key) => (
            <a
              key={key}
              aria-current={key === view ? 'page' : undefined}
              href={activityHref(key, contestId)}
            >
              {translate(titles[key])}
            </a>
          ))}
        </nav>
      )}
      {state.loading ? (
        <p role="status">{translate('Loading activity…')}</p>
      ) : error ? (
        <p role="alert">
          {translate(error)}{' '}
          {state.expired && (
            <a className="button" href={accountHref('/login', page)}>{translate('Log in')}</a>
          )}
        </p>
      ) : view === 'results' ? (
        <ResultBoard page={page} data={data} />
      ) : (
        <ActivityRows page={page} data={data} />
      )}
      <nav
        className="directory-pages"
        aria-label={translate('Activity controls')}
      >
        {cursor && (
          <a href={activityHref(view, contestId)}>{translate('First page')}</a>
        )}
        {data?.next && (
          <a rel="next" href={activityHref(view, contestId, data.next)}>
            {translate('Next page')}
          </a>
        )}
        <button
          type="button"
          className="share"
          disabled={state.loading}
          onClick={refresh}
        >
          {translate('Refresh')}
        </button>
      </nav>
    </section>
  )
}

function PersonalActivity({ page, openSession }) {
  const { translate } = useWebLanguage()
  const [auth, setAuth] = useState({ loading: !!page.firebase })
  useEffect(() => {
    if (!page.firebase) return
    let active = true,
      stop
    openSession(page.firebase)
      .then((session) => {
        if (active)
          stop = session.authChanges((user) => {
            if (active) setAuth({ session, user })
          })
      })
      .catch(() => {
        if (active) setAuth({ error: 'Sign-in is temporarily unavailable.' })
      })
    return () => {
      active = false
      stop?.()
    }
  }, [page.firebase, openSession])
  return (
    <>
      {(auth.user || page.previewActivity) && (
        <nav className="directory-tabs" aria-label={translate('Your activity')}>
          {['schedule', 'history'].map((view) => (
            <a
              key={view}
              href={activityHref(view, null, null, page.offline)}
              aria-current={page.view === view ? 'page' : undefined}
            >
              {translate(titles[view])}
            </a>
          ))}
        </nav>
      )}
      {page.previewActivity ? (
        <ActivityPanel
          page={page}
          state={{ data: page.previewActivity }}
          refresh={() => window.location.reload()}
        />
      ) : auth.user ? (
        <MemberView
          key={auth.user.uid + page.canonical}
          page={page}
          session={auth.session}
          user={auth.user}
        />
      ) : (
        <section className="panel personal-panel">
          {auth.loading ? (
            <p role="status">{translate('Checking sign-in…')}</p>
          ) : (
            <>
              <h2>{translate(titles[page.view])}</h2>
              <p>
                {translate(auth.error) ||
                  translate(
                    'Log in to see your schedule, contest entries and rewards.'
                  )}
              </p>
            </>
          )}
          <a className="button" href={accountHref('/login', page)}>{translate('Log in')}</a>
        </section>
      )}
    </>
  )
}

export function ActivityPage({ page, openSession = connect }) {
  const { translate } = useWebLanguage()
  const result = page.shared
  return (
    <>
      <main
        id="main"
        tabIndex={-1}
        className="wrap directory personal-activity"
      >
        <h1>{page.title}</h1>
        {result ? (
          <section className="panel">
            <h2>{translate('{name}’s result', { name: result.name })}</h2>
            <p>
              {translate('{count} points', { count: result.score })}
              {result.rank > 0 && ' ' + translate('· Overall #') + result.rank}
              {result.winner && ' ' + translate('· Contest winner')}
            </p>
            <p>
              {[
                result.group && translate('Group') + ' ' + result.group,
                result.team,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <a href={'/contest/' + page.contestId}>
              {translate('View contest')}
            </a>
          </section>
        ) : (
          <PersonalActivity page={page} openSession={openSession} />
        )}
      </main>
    </>
  )
}
