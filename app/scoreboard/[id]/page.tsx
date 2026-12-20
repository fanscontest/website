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

type Board = NonNullable<Awaited<ReturnType<typeof readStandings>>>
type Group = Board['groups'][number]

function groupLabel(name: string) {
  return /^[A-Z]$|^\d+$/.test(name) ? 'Group ' + name : name
}

function Winner({ won }: { won: boolean }) {
  return won ? <small className={styles.winner}>Winner</small> : null
}

function GroupStandings({ group, final, index }: { group: Group; final: boolean; index: number }) {
  const [first, ...rest] = group.rows
  // Only feature an outright first place returned by the grader.
  const leader = first?.place === 1 && rest[0]?.place !== 1 ? first : undefined
  const rows = leader ? rest : group.rows
  return <section id={'group-' + index} className={styles.group} aria-label={group.name + ' standings'}>
    <div className={styles.groupHeading}>
      <h2>{groupLabel(group.name)}</h2>
      <span>{group.rows.length} {group.rows.length === 1 ? 'participant' : 'participants'}</span>
    </div>
    {leader && <div className={styles.leader}>
      <div className={styles.identity}>
        <p>{final ? 'First place' : 'Current leader'}</p>
        <h3>{leader.name}</h3>
        {leader.team && <span className={styles.leaderTeam}>{leader.team}</span>}
        <Winner won={leader.winner}/>
      </div>
      {leader.points != null && <div className={styles.leaderScore}>
        <strong>{leader.points}</strong><span>{leader.points === 1 ? 'point' : 'points'}</span>
      </div>}
    </div>}
    {rows.length > 0 && <table className={styles.table} aria-label={groupLabel(group.name) + ' places'}>
      <thead><tr><th scope="col">Place</th><th scope="col">Participant</th><th scope="col">Points</th></tr></thead>
      <tbody>{rows.map((row, i) => <tr key={i}>
        <td>{row.place ?? '—'}</td>
        <th scope="row">{row.name} <Winner won={row.winner}/>{row.team && <span className={styles.team}>{row.team}</span>}</th>
        <td>{row.points ?? '—'}</td>
      </tr>)}</tbody>
    </table>}
  </section>
}

export default async function ScoreboardPage({ params }: Props) {
  const contest = await getPublicContest((await params).id)
  const board = await readStandings(contest)
  const groups = board?.groups ?? []
  const final = contest.state === 'completed'
  const canRefresh = !final && contest.state !== 'cancelled' && contest.state !== 'created'
  const pending = contest.state === 'created' ? 'This contest hasn’t started yet.'
    : contest.state === 'cancelled' ? 'This contest was cancelled.'
    : board && final ? 'There are no ranked entries for this contest.'
    : final || contest.state === 'closed' ? 'Final results are pending.'
    : 'Live standings haven’t been published yet.'

  return <main id="main" className={styles.page}>
    <div className={styles.mast}>
      <div className={'wrap ' + styles.mastInner}>
        <div>
          <p className={styles.edition}>{final ? 'Final standings' : board ? 'Provisional standings' : 'Standings'}</p>
          <h1>{contest.title}</h1>
          <p className={styles.byline}>{contest.format} <span>·</span> {contest.spaceId ? <a href={'/space/' + contest.spaceId}>{contest.space}</a> : contest.space}</p>
        </div>
        {contest.cover && <img className={styles.cover} src={contest.cover} alt="" />}
      </div>
    </div>
    <div className={'wrap ' + styles.floor}>
      <div className={styles.standings}>
        {groups.length > 1 && <nav aria-label="Jump to group" className={styles.nav}>{groups.map((group, i) =>
          <a href={'#group-' + i} key={group.name}>{groupLabel(group.name)}</a>)}</nav>}
        {!groups.length && <section className={styles.empty}><h2>Contest standings</h2><p>{pending}</p></section>}
        {groups.map((group, i) => <GroupStandings key={group.name} group={group} final={final} index={i}/>)}
        {!!board?.teams.length && <section className={styles.group}>
          <div className={styles.groupHeading}><h2>Team results</h2></div>
          <table className={styles.table} aria-label="Team results">
            <thead><tr><th scope="col">Team</th><th scope="col">Winners</th></tr></thead>
            <tbody>{board.teams.map(team => <tr key={team.name}><th scope="row">{team.name}</th><td>{team.winners}</td></tr>)}</tbody>
          </table>
        </section>}
      </div>
      <aside className={styles.summary}>
        <h2>Contest summary</h2>
        <dl>
          {!!groups.length && <div><dt>Ranked participants</dt><dd>{groups.reduce((n, group) => n + group.rows.length, 0)}</dd></div>}
          {!!contest.groups && <div><dt>Groups</dt><dd>{contest.groups}</dd></div>}
          {!!contest.winnersPerGroup && <div><dt>Winning places per group</dt><dd>{contest.winnersPerGroup}</dd></div>}
        </dl>

        <a className={styles.details} href={'/contest/' + contest.id}>Contest details <span aria-hidden="true">→</span></a>
        {canRefresh && <a className={styles.refresh} href={'/scoreboard/' + contest.id}>Refresh standings</a>}
      </aside>
    </div>
  </main>
}
