import {
  ContestFloor,
  HostingExamples,
  SubmissionZones,
  CommunityStandings,
} from '@/components/landing'
export default function Home() {
  return (
    <main id="main">
      <section className="four-hero wrap" aria-labelledby="headline">
        <div className="four-intro">
          <h1 id="headline">
            Play together. <em>Anywhere.</em>
          </h1>
          <a className="button yellow" href="/#play">
            Try a contest ↓
          </a>
        </div>
        <div
          className="four-scenes"
          role="img"
          aria-label="Four friends in different homes share a matchday moment. One smiles over dinner, another grips his phone, and two celebrate."
        >
          <span></span>
          <span></span>
          <span></span>
          <span></span>
        </div>
        <div className="four-result">
          <span>
            Friends’ Buddy Board <small>Sample</small>
          </span>
          <strong>Ada moves up to 2nd ↑</strong>
        </div>
      </section>
      <section className="catalog" id="play">
        <div className="wrap">
          <div className="section-head">
            <p className="kicker">The contest floor</p>
            <h2>Find something you love.</h2>
            <p>
              Score a photo, solve a word puzzle, or call the weekend’s matches.
              Try a sample on your own or compare answers with a friend.
            </p>
          </div>
          <ContestFloor />
        </div>
      </section>
      <section className="wrap host-section" id="hosts">
        <div className="section-head">
          <p className="kicker">Host a Space</p>
          <h2>Bring your people together.</h2>
          <p>
            A Space can start with your group chat. It can also be the place
            where a brand rewards its fans or a creator meets their listeners.
          </p>
        </div>
        <HostingExamples />
      </section>
      <section className="wrap mechanics" id="zones">
        <SubmissionZones />
        <div className="tourney" id="tournaments">
          <p className="kicker">Tournaments</p>
          <h2>Give next week a storyline.</h2>
          <p>
            Link contests into rounds so fans have another date to come back
            for.
          </p>
          <ol>
            <li>
              <small>Round 1</small>
              <b>Name that film quote</b>
            </li>
            <li>
              <small>Round 2</small>
              <b>Predict awards night</b>
            </li>
            <li>
              <small>Final</small>
              <b>Recognise the scene</b>
            </li>
          </ol>
          <small>Sample Friday Movie Club tournament</small>
        </div>
      </section>
      <CommunityStandings />
    </main>
  )
}
