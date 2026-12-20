import type { Metadata } from 'next'
import { getPublicContest, otherSpaceContests, contestStates } from '@/lib/public-community'
import styles from './page.module.css'
import { ContestTime } from './contest-time'

type Props = { params: Promise<{ id: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const contest = await getPublicContest((await params).id)
  const url = '/contest/' + contest.id
  const description = contest.description || contest.format + ' hosted in ' + contest.space
  return {
    title: contest.title, description, alternates: { canonical: url },
    openGraph: {
      type: 'website', siteName: 'Fans Contest', url, title: contest.title, description,
      images: [contest.cover || '/images/fans-contest-192.png'],
    },
  }
}

const guides: Record<string, string> = {
  'Word Reveal': 'Read the question and use the visible letters to guess the words that fit. Submit your answers before time runs out.',
  'Word Chain': 'Complete the chain one word at a time. Each neighbouring pair makes a familiar phrase.',
  Quiz: 'Choose your answers to the host’s questions and submit them before the contest closes.',
  Moment: 'Look or listen closely to the clip, then answer the questions about it.',
  Prediction: 'Review the events on the slip, choose your predictions and submit your picks before entry closes.',
  'Code Swap': 'Enrol before the deadline. When play opens, meet your assigned group and exchange codes.',
  Creative: 'Read the host’s brief, then submit your work during the entry window.',
}


export default async function ContestPage({ params }: Props) {
  const contest = await getPublicContest((await params).id)
  const others = await otherSpaceContests(contest.spaceId, contest.id)
  const guide = guides[contest.format]
  const browser = ['Creative', 'Prediction', 'Code Swap'].includes(contest.format)
  const active = ['created', 'started'].includes(contest.state ?? '') &&
    (!contest.ends || Date.parse(contest.ends) > Date.now())
  const status = contest.state && contestStates[contest.state]
  return (
    <main id="main" className={styles.page}>
      <section className={styles.hero} aria-labelledby="contest-title">
        <div className={'wrap ' + styles.heroInner}>
          <div className={styles.lead}>
            <p className={styles.kicker}>
              {contest.format}
              {status && <span>{status}</span>}
            </p>
            <h1 id="contest-title">{contest.title}</h1>
            <p className={styles.host}>
              Hosted in{' '}
              {contest.spaceId ? (
                <a href={'/space/' + encodeURIComponent(contest.spaceId)}>
                  {contest.space}
                </a>
              ) : (
                <strong>{contest.space}</strong>
              )}
            </p>
            {(contest.starts || contest.ends) && (
              <p className={styles.when}>
                <ContestTime start={contest.starts} end={contest.ends} />
              </p>
            )}
            {contest.state === 'completed' ? (
              <a className="button plum" href={'/scoreboard/' + contest.id}>
                View results
              </a>
            ) : (
              <>
                {browser && (active || contest.state === 'judging') ? (
                  <a
                    className="button plum"
                    href={'/contest/' + contest.id + '?view=entry'}
                  >
                    {contest.state === 'judging'
                      ? 'View entries and judging'
                      : contest.format === 'Code Swap'
                        ? 'Open Code Swap'
                        : contest.format === 'Creative'
                          ? 'Open Creative contest'
                          : 'Open prediction slip'}
                  </a>
                ) : active ? (
                  <a
                    className="button plum"
                    href={'com.fanscontest://contest/' + contest.id}
                  >
                    Play this contest in the Fans Contest app
                  </a>
                ) : null}
                {['started', 'closed', 'judging'].includes(
                  contest.state ?? ''
                ) && (
                  <a
                    className={styles.standings}
                    href={'/scoreboard/' + contest.id}
                  >
                    View standings
                  </a>
                )}
              </>
            )}
          </div>
          {contest.cover && (
            <img className={styles.cover} src={contest.cover} alt="" />
          )}
        </div>
      </section>
      <div className={'wrap ' + styles.body}>
        <div className={styles.overview}>
          {(guide || contest.description) && (
            <section>
              <h2>{guide ? 'How to play' : 'About this contest'}</h2>
              {contest.description && (
                <p className={styles.description}>{contest.description}</p>
              )}
              {guide && (
                <>
                  <p>{guide}</p>
                  <a
                    className={styles.standings}
                    href={
                      '/help/guide?game=' +
                      contest.format.toLowerCase().replaceAll(' ', '-')
                    }
                  >
                    Game guide
                  </a>
                </>
              )}
            </section>
          )}
          <section className={styles.facts} aria-label="Contest details">
            <h2>Contest details</h2>
            {contest.format === 'Creative' &&
              ['judging', 'closed', 'completed'].includes(
                contest.state ?? ''
              ) && (
                <a
                  className={styles.standings}
                  href={'/contest/' + contest.id + '?view=gallery'}
                >
                  Explore the gallery
                </a>
              )}
            <dl>
              {contest.sponsor && (
                <div>
                  <dt>Sponsored by</dt>
                  <dd>{contest.sponsor}</dd>
                </div>
              )}
              {contest.enrollmentEnds && (
                <div>
                  <dt>Enrollment closes</dt>
                  <dd>
                    <ContestTime start={contest.enrollmentEnds} />
                  </dd>
                </div>
              )}
              <div>
                <dt>Format</dt>
                <dd>{contest.format}</dd>
              </div>
              {!!contest.groups && contest.groups > 0 && (
                <div>
                  <dt>Groups</dt>
                  <dd>{contest.groups}</dd>
                </div>
              )}
              {!!contest.winnersPerGroup && contest.winnersPerGroup > 0 && (
                <div>
                  <dt>Winning places per group</dt>
                  <dd>{contest.winnersPerGroup}</dd>
                </div>
              )}
              {!!contest.regions?.length && (
                <div>
                  <dt>Eligible regions</dt>
                  <dd>{contest.regions.join(', ')}</dd>
                </div>
              )}
            </dl>
          </section>
          {!!contest.rewards.length && (
            <section className={styles.facts} aria-label="Rewards">
              <h2>Rewards</h2>
              <dl>
                {contest.rewards.map((r, i) => (
                  <div key={i}>
                    <dt>{r.name}</dt>
                    <dd>
                      {r.amount}
                      {!!r.positions.length && (
                        <span
                          className={styles.positions}
                          aria-label="Group finishing positions"
                        >
                          {r.positions.map((p) => (
                            <b key={p}>{p}</b>
                          ))}
                        </span>
                      )}
                      {r.condition && <small>{r.condition}</small>}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          {contest.zones.some((z) => z.deduction_pct > 0) && (
            <section className={styles.facts}>
              <h2>Submission zones</h2>
              <dl>
                {contest.zones.map((z) => (
                  <div key={z.title}>
                    <dt>
                      {z.title} · {z.zone_pct_description}
                    </dt>
                    <dd>{z.deduction_pct}% deduction</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          {['started', 'closed', 'judging', 'completed'].includes(
            contest.state || ''
          ) && (
            <section>
              <h2>Contest activity</h2>
              <a
                className={styles.standings}
                href={'/contest/' + contest.id + '/submissions'}
              >
                Submission feed
              </a>
              {contest.state === 'completed' && (
                <a
                  className={styles.standings}
                  href={'/activity?view=results&contest=' + contest.id}
                >
                  My result and rewards
                </a>
              )}
            </section>
          )}
        </div>
        {!!others.length && (
          <section className={styles.more}>
            <h2>More from {contest.space}</h2>
            <ul>
              {others.map((row) => (
                <li key={row.id}>
                  <a href={'/contest/' + row.id}>
                    <small>{row.format}</small>
                    <strong>{row.title}</strong>
                    <span>
                      <ContestTime start={row.starts} />
                    </span>
                    <b aria-hidden="true">↗</b>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  )
}
