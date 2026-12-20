import { getPublicContest, publicRequest } from '@/lib/public-community'
import { ContestTime } from '../contest-time'
import styles from '../page.module.css'

type Entry = {
  contest_id: string
  submission_number: number
  submitted_at?: string
  group?: string
  member?: { display_name?: string }
}
type Props = {
  params: Promise<{ id: string }>
  searchParams: Promise<{ cursor?: string }>
}
export default async function SubmissionFeed({ params, searchParams }: Props) {
  const contest = await getPublicContest((await params).id)
  const { cursor } = await searchParams
  const query = new URLSearchParams({ limit: '30' })
  if (typeof cursor === 'string' && cursor.length <= 2048)
    query.set('cursor', cursor)
  const response = await publicRequest(
    'contests/' + contest.id + '/submission-feed?' + query
  )
  if (!response.ok) throw Error('Submission feed unavailable')
  const { data, pagination } = await response.json()
  if (!Array.isArray(data)) throw Error('Unexpected submission feed')
  const rows = (data as Entry[]).filter(
    (row) => row.contest_id === contest.id && row.submission_number > 0
  )
  const next = pagination?.has_next && pagination.next_cursor
  return (
    <main className="wrap info-page" id="main">
      <a href={'/contest/' + contest.id}>← {contest.title}</a>
      <h1>Submission feed</h1>
      {rows.length ? (
        <ol className={styles.feed}>
          {rows.map((row) => (
            <li key={row.submission_number}>
              <strong>{row.member?.display_name || 'Deleted member'}</strong>
              <span>
                Submission {row.submission_number}
                {row.group && ' · Group ' + row.group}
              </span>
              <small>
                <ContestTime start={row.submitted_at} />
              </small>
            </li>
          ))}
        </ol>
      ) : (
        <p>No submissions on this page.</p>
      )}
      {typeof next === 'string' && next !== cursor && (
        <a className="button plum" href={'?cursor=' + encodeURIComponent(next)}>
          More submissions
        </a>
      )}
    </main>
  )
}
