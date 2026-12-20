import type { Metadata } from 'next'
import { getPublicContest, otherSpaceContests, contestStates } from '@/lib/public-community'
import styles from './page.module.css'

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

const date = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' })
const time = new Intl.DateTimeFormat('en-GB', { timeStyle: 'short', timeZone: 'UTC' })

function schedule(start?: string, end?: string) {
  if (!start || !Number.isFinite(Date.parse(start))) {
    if (!end || !Number.isFinite(Date.parse(end))) return ''
    const last = new Date(end)
    return 'Ends ' + date.format(last) + ' · ' + time.format(last) + ' UTC'
  }
  const first = new Date(start)
  let label = date.format(first) + ' · ' + time.format(first)
  if (end && Number.isFinite(Date.parse(end))) {
    const last = new Date(end)
    label += date.format(first) === date.format(last)
      ? '–' + time.format(last) : ' – ' + date.format(last) + ', ' + time.format(last)
  }
  return label + ' UTC'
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
  const when = schedule(contest.starts, contest.ends)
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
            <p className={styles.kicker}>{contest.format}{status && <span>{status}</span>}</p>
            <h1 id="contest-title">{contest.title}</h1>
            <p className={styles.host}>Hosted in {contest.spaceId ? <a href={'/space/' + encodeURIComponent(contest.spaceId)}>{contest.space}</a> : <strong>{contest.space}</strong>}</p>
            {when && <p className={styles.when}><time dateTime={contest.starts}>{when}</time></p>}
            {contest.state === 'completed' ? (
              <a className="button plum" href={'/scoreboard/' + contest.id}>View results</a>
            ) : (
              <>
                {browser && (active || contest.state === 'judging') ? (
                  <a className="button plum" href={'/contest/' + contest.id + '?view=entry'}>
                    {contest.state === 'judging' ? 'View entries and judging' : contest.format === 'Code Swap' ? 'Open Code Swap' : contest.format === 'Creative' ? 'Open Creative contest' : 'Open prediction slip'}
                  </a>
                ) : active ? <a className="button plum" href={'com.fanscontest://contest/' + contest.id}>Play this contest in the Fans Contest app</a> : null}
                {['started', 'closed', 'judging'].includes(contest.state ?? '') &&
                  <a className={styles.standings} href={'/scoreboard/' + contest.id}>View standings</a>}
              </>
            )}
          </div>
          {contest.cover && <img className={styles.cover} src={contest.cover} alt="" />}
        </div>
      </section>
      <div className={'wrap ' + styles.body}>
        <div className={styles.overview}>
          {(guide || contest.description) && <section>
            <h2>{guide ? 'How to play' : 'About this contest'}</h2>
            {contest.description && <p className={styles.description}>{contest.description}</p>}
            {guide && <p>{guide}</p>}
          </section>}
          <section className={styles.facts} aria-label="Contest details">
            <h2>Contest details</h2>
            {contest.format === 'Creative' && ['judging','closed','completed'].includes(contest.state ?? '') && <a className={styles.standings} href={'/contest/' + contest.id + '?view=gallery'}>Explore the gallery</a>}
            <dl>
              <div><dt>Format</dt><dd>{contest.format}</dd></div>
              {!!contest.groups && contest.groups > 0 && <div><dt>Groups</dt><dd>{contest.groups}</dd></div>}
              {!!contest.winnersPerGroup && contest.winnersPerGroup > 0 && <div><dt>Winning places per group</dt><dd>{contest.winnersPerGroup}</dd></div>}
              {!!contest.regions?.length && <div><dt>Eligible regions</dt><dd>{contest.regions.join(', ')}</dd></div>}
            </dl>
          </section>
        </div>
        {!!others.length && <section className={styles.more}>
          <h2>More from {contest.space}</h2>
          <ul>{others.map(row => <li key={row.id}><a href={'/contest/' + row.id}>
            <small>{row.format}</small><strong>{row.title}</strong>
            <span>{schedule(row.starts)}</span><b aria-hidden="true">↗</b>
          </a></li>)}</ul>
        </section>}
      </div>
    </main>
  )
}
