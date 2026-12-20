import { useWebLanguage } from './web-language'
import { SponsorCredit } from './sponsor-credit'
import React, { useEffect, useState } from 'react'
import { MemberAvatar } from './list-items'
import { MobileParticipation } from './mobile-participation'
import { Artwork } from './artwork'
import { pageHref } from './links.mjs'
import { periods } from './space-lists.mjs'
import { connect, SpaceMembership } from './space-membership'

export function ShareLink({ canonical }) {
  const { translate } = useWebLanguage()
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        className="share"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {translate('Share link')}
      </button>
      {open && (
        <label className="share-field">
          {translate('Page link')}
          <input
            readOnly
            value={canonical}
            onFocus={(event) => event.target.select()}
          />
        </label>
      )}
    </>
  )
}

function Code({ code }) {
  const { translate } = useWebLanguage()
  const [status, setStatus] = useState('')
  return (
    <div className="space-row">
      <span>
        {translate('Space code')} <strong>{code}</strong>
      </span>
      <button
        className="share"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(code)
            setStatus('Copied')
          } catch {
            setStatus('Select the code to copy it.')
          }
        }}
      >
        {translate('Copy code')}
      </button>
      <span role="status">{translate(status)}</span>
    </div>
  )
}

function SpaceList({ page }) {
  const { translate, native } = useWebLanguage()
  const { space } = page
  const [memberBoard, setMemberBoard] = useState(null)
  useEffect(() => {
    if (!page.firebase || page.list.view !== 'leaderboard') return
    let active = true,
      revision = 0,
      unsubscribe
    connect(page.firebase)
      .then((api) => {
        if (!active) return
        unsubscribe = api.subscribe(async (user) => {
          const current = ++revision
          setMemberBoard(null)
          if (!user) return
          try {
            const board = await api.standings(user, space.id, page.list.period)
            if (active && current === revision)
              setMemberBoard({ ...board, unavailable: false })
          } catch {
            if (active && current === revision)
              setMemberBoard({ rows: [], unavailable: true })
          }
        })
      })
      .catch(() => {})
    return () => {
      active = false
      unsubscribe?.()
    }
  }, [page, space.id])
  const list = { ...page.list, ...memberBoard }
  const base = '/channel/' + space.id + '/' + list.view
  const href = (path) => pageHref(path, page.offline)
  return (
    <section className="panel space-list">
      {list.view === 'leaderboard' && !list.hidden && (
        <nav aria-label={translate('Leaderboard period')}>
          {Object.entries(periods).map(([period, label]) => (
            <a
              key={period}
              aria-current={period === list.period ? 'page' : undefined}
              href={href(base + (period === 'lifetime' ? '' : '/' + period))}
            >
              {translate(label)}
            </a>
          ))}
        </nav>
      )}
      {list.hidden ? (
        <p>{native('space.hiddenStandings')}</p>
      ) : list.unavailable ? (
        <p role="status">
          {translate('This list is temporarily unavailable.')}{' '}
          <a href={page.offline ? href(base) : page.canonical}>
            {translate('Try again')}
          </a>
        </p>
      ) : list.rows.length ? (
        <ul>
          {list.rows.map((row, i) => (
            <li key={row.id || i}>
              {list.view === 'members' && (
                <>
                  <MemberAvatar name={row.name} size={32} />
                  {row.name}
                </>
              )}
              {list.view === 'hosts' && (
                <a href={href('/channel/' + row.id)}>{row.name}</a>
              )}
              {list.view === 'contests' && (
                <div>
                  <a href={href('/contest/' + row.id)}>{row.title}</a>
                  <SponsorCredit name={row.sponsorName} />
                  <MobileParticipation contest={row} compact />
                </div>
              )}
              {list.view === 'leaderboard' && (
                <>
                  <span>
                    {row.personal && translate('Your position ·') + ' '}#
                    {row.rank}
                  </span>
                  <strong>{row.name}</strong>
                  <span>
                    {row.points} {translate('points')}
                    {Number.isFinite(row.played) &&
                      ' · ' + row.played + ' played'}
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p>
          {
            {
              members: native('space.noMembers'),
              leaderboard: translate('No standings for this period yet.'),
              contests: translate('No contests on this page.'),
              hosts: native('space.noPublic'),
            }[list.view]
          }
        </p>
      )}
      {list.next && (
        <a
          className="button"
          href={base + '?cursor=' + encodeURIComponent(list.next)}
        >
          {translate('Next page')}
        </a>
      )}
    </section>
  )
}

export function SpacePage({ page, member }) {
  const { translate, native } = useWebLanguage()
  const { space } = page
  const base = '/channel/' + space.id
  const [tournaments, setTournaments] = useState(false)
  const [memberDelta, setMemberDelta] = useState(0)
  const link = (suffix) => pageHref(base + suffix, page.offline)
  const count = (n, one, many) =>
    Number.isFinite(n)
      ? n + ' ' + translate(n === 1 ? one : many)
      : translate(many)
  return (
    <>
      <main
        id="main"
        tabIndex={-1}
        className={
          page.list ? 'wrap space-detail' : 'wrap space-detail space-overview'
        }
      >
        {page.list ? (
          <>
            <p>
              <a href={link('')}>{space.name}</a>
            </p>
            <h1>{page.title}</h1>
            <SpaceList page={page} />
          </>
        ) : (
          <>
            <div className="panel space-identity">
              <Artwork
                className="space-cover"
                src={page.image}
                fetchPriority="high"
              />
              <div className="space-identity-body">
                <span className="space-kind">{translate('Public Space')}</span>
                <h1>{space.name}</h1>
                <div className="space-byline">
                  {space.owner && (
                    <div className="space-host">
                      <MemberAvatar
                        name={space.owner}
                        uri={space.ownerPhoto}
                        size={38}
                      />
                      <div>
                        <small>{translate('Hosted by')}</small>
                        {space.ownerId ? (
                          <a href={link('/hosts')}>{space.owner}</a>
                        ) : (
                          <strong>{space.owner}</strong>
                        )}
                        {space.ownerCompany && (
                          <small>
                            {space.ownerCompany}
                            {space.ownerOfficial &&
                              ' ' + translate('· Official')}
                          </small>
                        )}
                      </div>
                    </div>
                  )}
                  <ShareLink canonical={page.canonical} />
                </div>
              </div>
            </div>
            <div className="space-columns">
              <div className="space-stream">
                <section className="panel space-community">
                  <h2>{native('space.community')}</h2>
                  <div className="space-community-links">
                    <a href={link('/members')}>
                      {count(
                        Number.isFinite(space.members)
                          ? Math.max(0, space.members + memberDelta)
                          : undefined,
                        'Member',
                        'Members'
                      )}
                    </a>
                    <a href={link('/leaderboard')}>
                      {native('common.leaderboard')}
                    </a>
                  </div>
                  <div id="space-account" className="space-account">
                    {page.firebase ? (
                      <SpaceMembership
                        config={page.firebase}
                        space={space}
                        tournaments={tournaments}
                        onCountChange={(n) => setMemberDelta((old) => old + n)}
                      />
                    ) : (
                      <p>
                        {translate(
                          'Tournaments and membership are available when signed in to the live app.'
                        )}
                      </p>
                    )}
                  </div>
                </section>
                <section className="panel space-play">
                  <div className="space-play-heading">
                    <h2>{native('navigation.play')}</h2>
                    {Number.isFinite(space.contests) && (
                      <small>
                        {count(space.contests, 'Contest', 'Contests')}
                      </small>
                    )}
                  </div>
                  {page.spaceContests.length > 0 && (
                    <ul>
                      {page.spaceContests.map((item) => (
                        <li key={item.id}>
                          <a
                            className="row-title"
                            href={pageHref('/contest/' + item.id, page.offline)}
                          >
                            {item.title}
                          </a>
                          <SponsorCredit name={item.sponsorName} />
                          <MobileParticipation contest={item} compact />
                        </li>
                      ))}
                    </ul>
                  )}
                  {page.contestsUnavailable ? (
                    <p>{translate('Contests are temporarily unavailable.')}</p>
                  ) : (
                    !page.spaceContests.length &&
                    !space.contests && <p>{translate('No contests yet.')}</p>
                  )}
                  <nav
                    className="space-play-links"
                    aria-label={native('navigation.play')}
                  >
                    <a href={link('/contests')}>
                      {translate('View all contests')}
                    </a>
                    {member && (
                      <a
                        href="#space-account"
                        onClick={() => setTournaments(true)}
                      >
                        {translate('Tournaments')}
                      </a>
                    )}
                  </nav>
                </section>
              </div>
              <section className="panel space-actions">
                <h2>{native('space.information')}</h2>
                {space.code && <Code code={space.code} />}
                <div className="space-row">
                  <strong>{native('channel.regions')}</strong>
                  <span>
                    {space.regions?.join(', ') ||
                      (space.regions
                        ? native('space.worldwide')
                        : translate('Unavailable'))}
                  </span>
                </div>
                {space.fanSpace && (
                  <details>
                    <summary>{native('space.unofficial')}</summary>
                    {[
                      native('channel.fanChannelsNotEndorsed'),
                      native('channel.contentRepresentsPersonalViews'),
                      native('channel.weEncourageUsersToVerify'),
                      native('channel.weAppreciateYourCooperation'),
                    ].map((line) => (
                      <p key={line}>{line}</p>
                    ))}
                  </details>
                )}
              </section>
            </div>
          </>
        )}
      </main>
    </>
  )
}
