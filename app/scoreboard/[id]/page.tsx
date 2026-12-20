import type { Metadata } from 'next'
import { getPublicContest } from '@/lib/public-community'
import { readStandings } from './standings'
import styles from './page.module.css'

type Props = { params: Promise<{ id: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const contest = await getPublicContest((await params).id)
  const title = contest.title + ' · Standings'
  const url = '/scoreboard/' + contest.id
  const description = 'Contest standings for ' + contest.title + ' in ' + contest.space + '.'
  return { title, description, alternates: { canonical: url }, openGraph: {
    title, description, url, images: [contest.cover || '/images/fans-contest-192.png'],
  } }
}

export default async function ScoreboardPage({ params }: Props) {
  const contest = await getPublicContest((await params).id)
  const board = await readStandings(contest)
  const final = contest.state === 'completed'
  const pending = contest.state === 'created' ? 'This contest hasn’t started yet.'
    : contest.state === 'cancelled' ? 'This contest was cancelled.'
    : board && final ? 'There are no ranked entries for this contest.'
    : final || contest.state === 'closed' ? 'Final results are pending.'
    : 'Live standings haven’t been published yet.'

  return <main id="main" className={'wrap ' + styles.page}>
    <a className={styles.back} href={'/contest/' + contest.id}>← Contest details</a>
    <div className={styles.heading}>
      <p>{contest.format} <span>·</span> {contest.spaceId ? <a href={'/space/' + contest.spaceId}>{contest.space}</a> : contest.space}</p>
      <h1>{contest.title}</h1>
    </div>
    <section className={styles.board} aria-labelledby="scoreboard-title">
      <div className={styles.title}>
        <h2 id="scoreboard-title">{final ? 'Final standings' : board ? 'Provisional standings' : 'Standings'}</h2>
        {!final && contest.state !== 'cancelled' && contest.state !== 'created' &&
          <a href={'/scoreboard/' + contest.id}>Refresh</a>}
      </div>
      {!board?.groups.length && <p className={styles.empty}>{pending}</p>}
      {board?.groups.map(group => <section key={group.name} className={styles.group}>
        <h3>{/^[A-Z]$|^\d+$/.test(group.name) ? 'Group ' + group.name : group.name}</h3>
        <table aria-label={group.name + ' standings'}>
          <thead><tr><th scope="col">Place</th><th scope="col">Participant</th><th scope="col">Points</th></tr></thead>
          <tbody>{group.rows.map((row, i) => <tr key={i}>
            <td>{row.place ?? '—'}</td>
            <th scope="row">{row.name}{row.winner && <small className={styles.winner}>Winner</small>}{row.team && <span className={styles.team}>{row.team}</span>}</th>
            <td>{row.points ?? '—'}</td>
          </tr>)}</tbody>
        </table>
      </section>)}
      {!!board?.teams.length && <section className={styles.group}>
        <h3>Team results</h3>
        <table aria-label="Team results">
          <thead><tr><th scope="col">Team</th><th scope="col">Winners</th></tr></thead>
          <tbody>{board.teams.map(team => <tr key={team.name}><th scope="row">{team.name}</th><td>{team.winners}</td></tr>)}</tbody>
        </table>
      </section>}
    </section>
  </main>
}
