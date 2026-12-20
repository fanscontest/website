import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getPublicSpace, spaceContestPage, contestStates } from '@/lib/public-community'
import styles from './page.module.css'

type Props = {
  params: Promise<{ id: string }>
  searchParams: Promise<{ cursor?: string | string[] }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const space = await getPublicSpace((await params).id)
  const url = '/space/' + space.id
  const description = 'Explore contests hosted in ' + space.name + ' on Fans Contest.'
  return {
    title: space.name, description, alternates: { canonical: url },
    openGraph: {
      type: 'website', siteName: 'Fans Contest', url, title: space.name, description,
      images: [space.cover || '/images/fans-contest-192.png'],
    },
  }
}

const date = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })
export default async function SpacePage({ params, searchParams }: Props) {
  const space = await getPublicSpace((await params).id)
  const { cursor } = await searchParams
  if (cursor !== undefined && (typeof cursor !== 'string' || cursor.length > 2048)) notFound()
  const contests = await spaceContestPage(space.id, cursor)
  const url = '/space/' + space.id
  return (
    <main id="main" className={'wrap ' + styles.page}>
      <section className={styles.hero} aria-labelledby="space-name">
        <div className={styles.identity}>
          <p className={styles.label}>Public Space</p>
          <h1 id="space-name">{space.name}</h1>
          {space.owner && <p>Hosted by <strong>{space.owner}</strong></p>}
          <a className="button plum" href={'com.fanscontest://space/' + space.id}>Open Space in the app</a>
        </div>
        {space.cover && <img className={styles.cover} src={space.cover} alt="" />}
      </section>
      <div className={styles.content}>
        <section id="contests" className={styles.programme} aria-labelledby="contests-title">
          <h2 id="contests-title">Contests</h2>
          {contests === null ? <p>Contests are temporarily unavailable.</p> :
            contests.rows.length ? <ul>
              {contests.rows.map(row => <li key={row.id}><a href={'/contest/' + row.id}>
                <span><small>{row.format}{row.state && contestStates[row.state] && <span className={styles.state}> · {contestStates[row.state]}</span>}</small><strong>{row.title}</strong></span>
                {row.starts && Number.isFinite(Date.parse(row.starts)) &&
                  <time dateTime={row.starts}>{date.format(new Date(row.starts))} UTC</time>}
                <span className={styles.arrow} aria-hidden="true">→</span>
              </a></li>)}
            </ul> : <p>{cursor ? 'No more public contests.' : 'No public contests to show yet.'}</p>}
          {(cursor || contests?.next) && <nav aria-label="Contest pages" className={styles.paging}>
            {cursor && <a href={url + '#contests'}>First page</a>}
            {contests?.next && <a href={url + '?' + new URLSearchParams({ cursor: contests.next }) + '#contests'}>Next contests →</a>}
          </nav>}
        </section>
        <aside className={styles.about}>
          <h2>Space information</h2>
          <dl>
            {space.members != null && <div><dt>Members</dt><dd>{space.members.toLocaleString('en-GB')}</dd></div>}
            {space.code && <div><dt>Space code</dt><dd>{space.code}</dd></div>}
            <div><dt>Regions</dt><dd>{space.regions?.join(', ') || 'Worldwide'}</dd></div>
          </dl>
        </aside>
      </div>
    </main>
  )
}
