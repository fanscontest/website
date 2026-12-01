'use client'

import { useEffect, useRef, useState } from 'react'
import { boards, campaigns, formats } from './examples'

export function ContestFloor() {
  const dialog = useRef<HTMLDialogElement>(null)
  const [game, setGame] = useState(formats[0])
  const [pick, setPick] = useState<string>()
  const photo =
    game.art === 'photos'
      ? {
          src: '/images/shortlist.jpg',
          alt: 'Shortlist featuring a yellow bus, a saxophonist and the coast',
        }
      : game.art === 'moment'
        ? {
            src: '/images/listening-club.jpg',
            alt: 'Music fans with a vinyl sleeve',
          }
        : null
  return (
    <>
      <div className="games">
        {formats.map((item) => (
          <button
            key={item.name}
            className="game"
            onClick={() => {
              setGame(item)
              setPick(undefined)
              dialog.current?.showModal()
            }}
          >
            <span className={'game-art ' + item.art} aria-hidden="true">
              <b>
                {item.visual?.[0]} {item.visual?.[1] && <i>{item.visual[1]}</i>}{' '}
                {item.visual?.[2]}
              </b>
            </span>
            <span className="game-info">
              <small>{item.name}</small>
              <strong>{item.title}</strong>
              <span>{item.space}</span>
            </span>
            <i aria-hidden="true">↗</i>
          </button>
        ))}
      </div>
      <dialog ref={dialog} aria-labelledby="demo-title">
        <button
          className="close"
          aria-label="Close preview"
          onClick={() => dialog.current?.close()}
        >
          ×
        </button>
        <p className="kicker">{game.name} · Sample contest</p>
        <h2 id="demo-title">{game.title}</h2>
        <small>{game.space}</small>
        <p>{game.detail}</p>
        {photo && <img className="demo-img" src={photo.src} alt={photo.alt} />}
        <strong>{game.prompt}</strong>
        <div className="choices">
          {game.result ||
            game.choices?.map((choice) => (
              <button
                key={choice}
                aria-pressed={pick === choice}
                onClick={() => setPick(choice)}
              >
                {choice}
              </button>
            ))}
        </div>
        <p role="status">
          {pick && (
            <>
              {game.answer &&
                (game.answer === pick ? 'Correct. ' : 'Good try. ')}
              {game.response}
            </>
          )}
        </p>
      </dialog>
    </>
  )
}

type Audience = keyof typeof campaigns
const audiences: Record<Audience, string> = {
  friends: 'With friends',
  brand: 'For a brand',
  creator: 'For a creator',
}
export function HostingExamples() {
  const [audience, setAudience] = useState<Audience>('friends')
  useEffect(() => {
    function followAnchor() {
      if (location.hash === '#brand-space') setAudience('brand')
      if (location.hash === '#hosts') setAudience('friends')
    }
    followAnchor()
    window.addEventListener('hashchange', followAnchor)
    return () => window.removeEventListener('hashchange', followAnchor)
  }, [])
  const example = campaigns[audience]
  function choose(key: Audience) {
    setAudience(key)
    // Let a later navigation to the same anchor select its example again.
    if (location.hash === '#brand-space' || location.hash === '#hosts') {
      history.replaceState(
        history.state,
        '',
        location.pathname + location.search,
      )
    }
  }
  return (
    <div className="campaign">
      <div className="campaign-image">
        <img src={example.photo} alt={example.alt} loading="lazy" />
        <span>{example.caption}</span>
      </div>
      <div className="campaign-copy">
        <div
          className="switch"
          role="group"
          aria-label="Choose a hosting example"
        >
          {(Object.keys(audiences) as Audience[]).map((key) => (
            <button
              key={key}
              id={key === 'brand' ? 'brand-space' : undefined}
              aria-pressed={audience === key}
              onClick={() => choose(key)}
            >
              {audiences[key]}
            </button>
          ))}
        </div>
        <div aria-live="polite">
          <h3>{example.title}</h3>
          <p>{example.description}</p>
          <dl>
            {example.steps.map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <a className="textlink" href="#download">
          Start a Space in the app ↗
        </a>
      </div>
    </div>
  )
}

export function SubmissionZones() {
  const [order, setOrder] = useState(10)
  const score = order <= 25 ? 100 : order <= 75 ? 90 : 80
  return (
    <div className="timing">
      <p className="kicker">Inside a Quiz</p>
      <h2>Timing can change the score.</h2>
      <p>
        A host’s submission-zone configuration can apply different deductions to
        early and later entries. Move the slider to see how a 100-point answer
        scores in this sample quiz.
      </p>
      <div className="zone-key">
        <span>
          First 25% <b>Full points</b>
        </span>
        <span>
          Next 50% <b>10% deduction</b>
        </span>
        <span>
          Last 25% <b>20% deduction</b>
        </span>
      </div>
      <label htmlFor="position">
        Your submission order <output htmlFor="position">{order} of 100</output>
      </label>
      <input
        id="position"
        type="range"
        min="1"
        max="100"
        value={order}
        onChange={(event) => setOrder(event.target.valueAsNumber)}
      />
      <div className="scoreline">
        Your sample score <strong>{score} pts</strong>
      </div>
    </div>
  )
}

type Board = keyof typeof boards
const labels: Record<Board, string> = {
  live: 'Live ranking',
  buddy: 'Buddy Board',
  space: 'Space leaderboard',
}
export function CommunityStandings() {
  const [key, setKey] = useState<Board>('live')
  const [next, setNext] = useState(false)
  const board = boards[key]
  const rows =
    key === 'live' && next
      ? [
          ['Tobi A.', 21],
          ['Amara O.', 20],
          ['Ada E.', 16],
        ]
      : board.rows
  return (
    <section className="boards" id="boards">
      <div className="wrap board-grid">
        <div>
          <p className="kicker">Community standings</p>
          <h2>
            Who’s leading?
            <br />
            Depends who’s asking.
          </h2>
          <p>
            Follow a contest as scores come in. Compare places with your
            friends, or see who keeps showing up for your Space.
          </p>
          <div
            className="board-switch"
            role="group"
            aria-label="Choose standings"
          >
            {(Object.keys(labels) as Board[]).map((id) => (
              <button
                key={id}
                aria-pressed={key === id}
                onClick={() => setKey(id)}
              >
                {labels[id]}
              </button>
            ))}
          </div>
        </div>
        <div className="standings" aria-live="polite">
          <div className="board-label">
            <span>{board.sub}</span>
            <small>Sample</small>
          </div>
          <h3>{board.title}</h3>
          <p>{board.desc}</p>
          <ol>
            {rows.map(([name, score], index) => (
              <li key={name}>
                <small>{String(index + 1).padStart(2, '0')}</small>
                <span className="initial" aria-hidden="true">
                  {String(name)[0]}
                </span>
                <b>{name}</b>
                <strong>
                  {score} {board.unit}
                </strong>
              </li>
            ))}
          </ol>
          {key === 'live' && (
            <button id="next-result" onClick={() => setNext(!next)}>
              {next ? 'Reset sample ranking' : 'Reveal the next award'} →
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
