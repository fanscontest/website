import { matchweekSheet } from './sample-matchweek.mjs'
// The guest BFF envelope uses snake_case; the sample follows the same read path as live data.
export const sampleSpace = {
  id: 'lagos-listening-club',
  name: 'Lagos Listening Club',
  access_type: 'public',
  owner: { id: 'amara', display_name: 'Amara Okafor' },
  code: 'LAGOSLISTENS',
  regions: [],
  is_fan_space: true,
  header_image_url: '/assets/afrobeats.jpg',
  stats: { members_count: 3, contests_count: 1 },
}
export const sampleContest = {
  id: 'afrobeats',
  title: 'Afrobeats Chart Predictions',
  description: 'Pick the artist you think will lead Friday’s chart.',
  state: 'started',
  source_type: 'prediction',
  space: sampleSpace,
  sender: { display_name: 'Amara Okafor', company: sampleSpace.name },
  header_image_url: sampleSpace.header_image_url,
  rewards: [
    { awarded_to: 'contest_winners', reward_type: 'other', value: '0' },
  ],
}

const matchday = matchweekSheet.events[0].start_time.slice(0, 10)
const upcoming = [
  [
    'football',
    'Saturday Match Predictions',
    'naija-sports-fans',
    'Naija Sports Fans',
    'Tobi Adeleke',
    matchday + 'T15:00:00Z',
  ],
  [
    'nollywood',
    'Nollywood Award Predictions',
    'nollywood-lovers',
    'Nollywood Lovers',
    'Ada Eze',
    matchday + 'T18:00:00Z',
  ],
].map(([id, title, spaceId, name, owner, start_at]) => {
  const image = '/assets/' + id + '.jpg'
  const space = {
    id: spaceId,
    name,
    access_type: 'public',
    owner: { id: spaceId + '-host', display_name: owner },
    code: id.toUpperCase(),
    regions: [{ code: 'NG', name: 'Nigeria' }],
    header_image_url: image,
    stats: { members_count: 1, contests_count: 1 },
  }
  return {
    id,
    title,
    state: 'created',
    source_type: 'prediction',
    description:
      id === 'football'
        ? 'Pick the outcomes before kickoff.'
        : 'Pick your winners before the awards ceremony.',
    participation_rules: { allowed_regions: [{ code: 'NG', name: 'Nigeria' }] },
    space,
    header_image_url: image,
    timing: {
      start_at,
      end_at: new Date(Date.parse(start_at) + 3600000).toISOString(),
    },
    sender: { display_name: owner, company: name },
  }
})

const codeSwap = {
  ...sampleContest,
  id: 'code-swap',
  source_type: 'checkin',
  title: 'Listening Club Code Swap',
  description: 'Meet your group and swap codes before the listening party.',
}
const moment = {
  ...upcoming[1],
  id: 'movie-moment',
  source_type: 'mc',
  source_variant: 'moment',
  title: 'Name That Nollywood Moment',
  description: 'Recognize the movie from a scene.',
}
sampleSpace.stats.contests_count = 2
upcoming[1].space.stats.contests_count = 2
const derby = {
  ...upcoming[0],
  id: 'london-derby',
  title: 'Who takes London?',
  description: 'Arsenal meet Chelsea. Make your pick with Naija Sports Fans.',
  web_entry: true,
  header_image_url: '/assets/matchday.jpg',
  state: 'started',
  timing: {},
}
const creative = {
  ...upcoming[1],
  id: 'one-frame',
  title: 'Lagos in one frame',
  state: 'judging',
  description: 'A one-frame film festival from Nollywood Lovers.',
  source_type: 'creative',
  header_image_url: '/assets/shortlist.jpg',
  timing: {},
}
const final = {
  ...sampleContest,
  id: 'encore',
  title: 'The encore is yours',
  state: 'completed',
  source_type: 'vote',
  description: 'The listening club picked the final song.',
}
export const sampleContests = [
  sampleContest,
  ...upcoming,
  codeSwap,
  moment,
  derby,
  creative,
  final,
  {
    ...moment,
    id: 'frame-reveal',
    title: 'Know that scene?',
    state: 'completed',
    timing: {},
    description:
      'One still, one film. See the answer from the Space’s last round.',
  },
  {
    ...derby,
    id: 'weekend-forecast',
    title: 'The weekend forecast',
    header_image_url: '/assets/terrace.jpg',
    description:
      'Three fixtures. Six calls. How well does your Space know this weekend’s football?',
    timing: { end_at: matchweekSheet.events[0].start_time },
  },
]
// These directory covers and invitations belong to the sample host Spaces.
export const sampleSpaces = [
  {
    ...sampleSpace,
    header_image_url: '/assets/listening-club.jpg',
    topics: ['Music'],
    description: 'For the ones who always ask, “What song is this?”',
  },
  {
    ...upcoming[0].space,
    header_image_url: '/assets/matchday.jpg',
    topics: ['Football'],
    description: 'There’s always room on the matchday sofa.',
  },
  {
    ...upcoming[1].space,
    topics: ['Film'],
    description: 'For the fans who stay through the credits.',
  },
  {
    id: 'one-frame-club',
    name: 'One Frame Club',
    code: 'ONEFRAME',
    access_type: 'public',
    owner: { id: 'ife', display_name: 'Ife' },
    topics: ['Photography'],
    regions: [],
    header_image_url: '/assets/shortlist.jpg',
    description: 'A place for people who notice the little things.',
  },
  {
    id: 'accra-record-circle',
    name: 'Accra Record Circle',
    code: 'ACCRARECORD',
    access_type: 'public',
    owner: { id: 'esi', display_name: 'Esi' },
    topics: ['Music'],
    regions: [{ name: 'Ghana', code: 'GH' }],
    description: 'Deep cuts and new discoveries, passed from fan to fan.',
  },
  {
    id: 'sunday-sketchbook',
    name: 'Sunday Sketchbook',
    code: 'SKETCH',
    access_type: 'public',
    owner: { id: 'zara', display_name: 'Zara' },
    topics: ['Art'],
    regions: [],
    description: 'Open sketchbooks and a warm welcome for first-timers.',
  },
]
export const sampleFeed = [
  {
    id: 'music-open',
    category: 'contest',
    meta: { contest: { contest_id: 'afrobeats', contest_type: 'prediction' } },
    title: 'Lagos Listening Club opened Afrobeats Chart Predictions',
    created_at: '2026-11-27T14:00:00Z',
  },
  {
    id: 'cinema-scheduled',
    category: 'contest',
    meta: { contest: { contest_id: 'nollywood', contest_type: 'prediction' } },
    title: 'Nollywood Lovers announced Nollywood Award Predictions',
    created_at: '2026-11-27T11:00:00Z',
  },
]

export const sampleHomeResult = {
  contest: final,
  member_id: 'amara',
  name: 'Amara Okafor',
  score: 10,
}
export const sampleHome = {
  sections: [
    { type: 'spotlight_contest', items: [derby] },
    {
      type: 'fixtures',
      items: [
        ['ars-che', 'Arsenal', 'Chelsea', 'Premier League', '17:30'],
        ['mil-rom', 'Milan', 'Roma', 'Serie A', '19:45'],
        ['bar-bet', 'Barcelona', 'Real Betis', 'La Liga', '20:00'],
      ].map(([id, home, away, league, time]) => ({
        id,
        name: home + ' vs ' + away,
        start_time: '2026-11-28T' + time + ':00Z',
        metadata: {
          home_team: { name: home },
          away_team: { name: away },
          competition: { name: league },
        },
      })),
    },
    { type: 'spaces', items: [sampleSpace, ...upcoming.map((c) => c.space)] },
    { type: 'creative', items: [creative] },
    { type: 'results', items: [sampleHomeResult] },
    { type: 'agenda', items: upcoming },
    {
      type: 'programme',
      items: sampleContests.filter((c) => c.id !== 'frame-reveal'),
    },
    {
      type: 'reward',
      items: [
        {
          id: 'listening-reward',
          title: 'Two seats at the listening party',
          path: '/contest/afrobeats',
        },
      ],
    },
    {
      type: 'activity',
      items: sampleFeed.map((row) => ({
        id: row.id,
        title: row.title,
        date: row.created_at,
        path: '/contest/' + row.meta.contest.contest_id,
      })),
    },
  ],
}
