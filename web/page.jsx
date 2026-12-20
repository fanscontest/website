import { SharedEntry } from './shared-entry'
import { SiteHeader, useHeaderMember } from './site-header'
import { useWebLanguage, WebLanguageProvider } from './web-language'
import { SponsorCredit } from './sponsor-credit'
import { BuddyWorkspace, BuddyChallengeLink } from './buddy-page'
import { HostWorkspace } from './host-page'
import { CommunityPage } from './community-page'
import { SettingsPage } from './settings-page'
import { ActivityPage } from './activity-page'
import { activityHref } from './activity-path.mjs'
import { AccountPage } from './account-page'
import React, { useState, useEffect } from 'react'
import { ContestListCard } from './list-items'
import { Artwork } from './artwork'
import { SpacePage, ShareLink } from './space-page'
import { webEntryType } from './contest-availability.mjs'
import { CreativeEntry } from './creative-entry'
import { CheckInEntry } from './checkin-entry'
import { MobileParticipation } from './mobile-participation'
import { PredictionEntry } from './prediction-entry'
import { SpacesDirectory } from './spaces-directory'
import { ExplorePage } from './explore-page'
import { PlayPage } from './play-page'
import { pageHref } from './links.mjs'
import { PublishedShowcase } from './published-showcase'
import { SiteFooter } from './site-footer'
import { DiscoveryHome } from './discovery-home'
export function GuestPage({ page: initialPage }) {
  const [fileEntry, setFileEntry] = useState(false)
  useEffect(() => {
    if (initialPage.offline && initialPage.kind === 'contest')
      setFileEntry(
        new URLSearchParams(window.location.search).get('view') === 'entry' &&
          Boolean(webEntryType(initialPage.contest.sourceType))
      )
  }, [initialPage])
  const page = fileEntry ? { ...initialPage, focusedEntry: true } : initialPage
  const signedInMember = useHeaderMember(page.firebase)
  const member = page.demo
    ? { name: page.demo.hosted[0]?.owner }
    : page.previewMember || signedInMember
  return (
    <WebLanguageProvider page={page}>
      <SiteHeader page={page} member={member} />
      <PageContent page={page} member={member} />
      <SiteFooter page={page} member={member} />
    </WebLanguageProvider>
  )
}
function PageContent({ page, member }) {
  const { translate, native } = useWebLanguage()
  const [failedCover, setFailedCover] = useState(null)
  if (page.kind === 'sharedEntry') return <SharedEntry page={page} />
  if (page.kind === 'boards')
    return <CommunityPage page={page} MemberContent={BuddyWorkspace} />
  if (page.kind === 'host')
    return <CommunityPage page={page} MemberContent={HostWorkspace} />
  if (page.kind === 'community')
    return <CommunityPage page={page} ContestPage={PageContent} />
  if (page.kind === 'settings')
    return <SettingsPage page={page} member={member} />
  if (page.kind === 'activity' || page.kind === 'sharedResult')
    return <ActivityPage page={page} />
  if (page.kind === 'account') return <AccountPage page={page} />
  if (page.kind !== 'contest') {
    return (
      <>
        {page.kind === 'home' ? (
          <DiscoveryHome page={page} member={member} />
        ) : page.path === '/play' ? (
          <PlayPage page={page} member={member} />
        ) : page.path === '/spaces' ? (
          <SpacesDirectory page={page} />
        ) : page.kind === 'explore' ? (
          <ExplorePage page={page} />
        ) : (
          <SpacePage page={page} member={member} />
        )}
      </>
    )
  }
  const entry = webEntryType(page.contest.sourceType)
  if (new URL(page.canonical).searchParams.get('view') === 'gallery')
    return (
      <main id="main" className="wrap fc-entry-task">
        <a href={'/contest/' + page.contestId}>← Contest details</a>
        <h1>{page.title}</h1>
        <PublishedShowcase page={page} />
      </main>
    )
  if (page.focusedEntry && entry)
    return (
      <main id="main" tabIndex={-1} className="wrap fc-entry-task">
        <a href={pageHref('/contest/' + page.contestId, page.offline)}>
          ← {translate('Contest details')}
        </a>
        <h1>{page.title}</h1>
        {entry === 'prediction' ? (
          <PredictionEntry page={page} />
        ) : entry === 'creative' ? (
          <CreativeEntry page={page} />
        ) : (
          <CheckInEntry page={page} />
        )}
        {member && entry !== 'creative' && (
          <a
            href={pageHref(
              '/host/new/' +
                (entry === 'prediction' ? 'prediction' : 'code-swap'),
              page.offline
            )}
          >
            {translate(
              entry === 'prediction' ? 'Host a Prediction' : 'Host a Code Swap'
            )}{' '}
            ↗
          </a>
        )}
      </main>
    )
  const spacePath = page.spaceHref
  return (
    <>
      <main id="main" tabIndex={-1} className="wrap">
        <section
          className={
            page.image && failedCover !== page.image
              ? 'hero'
              : 'hero without-cover'
          }
        >
          <div className="intro">
            <p className="label">Fans Contest</p>
            <h1>{page.title}</h1>
            <p>
              {translate('Hosted by')} <a href={spacePath}>{page.space.name}</a>
            </p>
            <SponsorCredit name={page.contest.sponsorName} />
          </div>
          {page.image && (
            <Artwork
              onUnavailable={setFailedCover}
              className="cover"
              alt=""
              src={page.image}
              fetchPriority="high"
            />
          )}
        </section>
        <div className="columns">
          <section>
            <h2>{translate('Contest details')}</h2>

            <ContestListCard
              contest={page.contest}
              rewardFallback={translate('Bragging rights')}
              startTime={() => page.startTime}
              verifiedIcon={
                <span aria-label={translate('Official host')}>✓</span>
              }
            />
            {entry === 'prediction' ? (
              <PredictionEntry page={page} />
            ) : entry === 'creative' ? (
              <CreativeEntry page={page} />
            ) : entry === 'checkin' ? (
              <CheckInEntry page={page} />
            ) : (
              <MobileParticipation contest={page.contest} member={member} />
            )}
            <PublishedShowcase page={page} />
            {member && !page.offline && (
              <nav
                aria-label={translate('Contest activity')}
                className="panel directory-tabs"
              >
                <BuddyChallengeLink page={page} />
                <a href={activityHref('results', page.contestId)}>
                  {translate('Contest results')}
                </a>
                <a href={activityHref('submissions', page.contestId)}>
                  {translate('Submission feed')}
                </a>
              </nav>
            )}
            {page.entryDetails && (
              <>
                {(page.startTime || page.entryDetails.ends) && (
                  <section className="panel contest-info">
                    <h3>{native('contest.whenItHappens')}</h3>
                    <dl>
                      {page.startTime && (
                        <>
                          <dt>{native('contest.startAt')}</dt>
                          <dd>{page.startTime}</dd>
                        </>
                      )}
                      {page.entryDetails.ends && (
                        <>
                          <dt>{native('contest.endAt')}</dt>
                          <dd>{page.entryDetails.ends}</dd>
                        </>
                      )}
                    </dl>
                  </section>
                )}
                {page.entryDetails.regions.length > 0 && (
                  <section className="panel contest-info">
                    <h3>{native('participationEligibility.regions')}</h3>
                    <p>
                      {native(
                        'participationEligibility.allowedRegionsSummary'
                      ).replace(
                        '%{regions}',
                        page.entryDetails.regions.join(', ')
                      )}
                    </p>
                  </section>
                )}
                {!!page.entryDetails.rewards?.length && (
                  <section className="panel contest-info">
                    <h3>{translate('Rewards')}</h3>
                    <dl>
                      {page.entryDetails.rewards.map((reward, i) => (
                        <div key={i}>
                          <dt>{reward.name}</dt>
                          <dd>
                            {reward.amount}
                            {!!reward.positions.length && (
                              <span className="entry-positions">
                                {reward.positions.map((n) => (
                                  <span key={n}>{n}</span>
                                ))}
                              </span>
                            )}
                            {reward.condition && <p>{reward.condition}</p>}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                )}
                {!!page.entryDetails.zones?.length && (
                  <section className="panel contest-info">
                    <h3>{translate('Submission zones')}</h3>
                    <dl>
                      {page.entryDetails.zones.map((z) => (
                        <div key={z.title}>
                          <dt>{z.title}</dt>
                          <dd>
                            {z.zone_pct_description} · {z.deduction_pct}%
                            deduction
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                )}
                {page.entryDetails.info.map((info, i) => (
                  <section key={i} className="panel contest-info">
                    <h3>{info.title}</h3>
                    <p>{info.description}</p>
                  </section>
                ))}
              </>
            )}
          </section>
          <aside>
            <h2>{translate('Explore the Space')}</h2>
            <div className="panel">
              <h3>{page.space.name}</h3>
              <a className="button" href={spacePath}>
                {translate('Visit Space')}
              </a>
              <ShareLink canonical={page.canonical} />
            </div>
          </aside>
        </div>
      </main>
    </>
  )
}
