import type { Metadata } from 'next'
import { getPublicContest } from './contest'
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

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC',
})

function ContestTime({ label, value }: { label: string; value?: string }) {
  if (!value || !Number.isFinite(Date.parse(value))) return null
  return <div><dt>{label}</dt><dd><time dateTime={value}>{dateFormat.format(new Date(value))} UTC</time></dd></div>
}

export default async function ContestPage({ params }: Props) {
  const contest = await getPublicContest((await params).id)
  return (
    <main id="main" className={'wrap ' + styles.page}>
      <article className={styles.contest}>
        {contest.cover && <img className={styles.cover} src={contest.cover} alt="" />}
        <div className={styles.details}>
          <span className={styles.format}>{contest.format}</span>
          <h1>{contest.title}</h1>
          <p>Hosted in <strong>{contest.space}</strong></p>
          {contest.description && <p className={styles.description}>{contest.description}</p>}
          <dl className={styles.times}>
            <ContestTime label="Starts" value={contest.starts} />
            <ContestTime label="Ends" value={contest.ends} />
          </dl>
          <a className="button plum" href={'com.fanscontest://contest/' + contest.id}>Open in the Fans Contest app</a>
        </div>
      </article>
    </main>
  )
}
