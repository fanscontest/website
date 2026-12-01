export const campaigns = {
  friends: {
    title: 'Who gets to pick Friday’s movie?',
    description:
      'Maya starts a Space for her Friday movie friends. This week everyone photographs their neighbourhood like a film still. Two friends judge the entries. The winner chooses Friday’s movie.',
    steps: [
      ['Invite', 'The Friday Movie Club group chat'],
      ['Play', 'A one-photo creative challenge'],
      ['Celebrate', 'Let the winner pick the film'],
    ],
    photo: '/images/shortlist.jpg',
    alt: 'Photo entries showing a city bus, a saxophonist and the coast',
    caption: 'Friday Movie Club · Sample Space',
  },
  brand: {
    title: 'Give the regulars a reason to dig through the crates.',
    description:
      'A record shop starts a weekly music quiz in its Space. Fans who know the deep cuts get a moment in the spotlight, and the winner picks a record from the shop.',
    steps: [
      ['Host', 'A Friday deep-cuts quiz'],
      ['Reward', 'A record of the winner’s choice'],
      ['Bring them back', 'A different genre next Friday'],
    ],
    photo: '/images/listening-club.jpg',
    alt: 'Friends browsing records at a neighbourhood music shop',
    caption: 'Record shop Fridays · Sample brand campaign',
  },
  creator: {
    title: 'Let your listeners help open the show.',
    description:
      'A DJ invites listeners into a Space before a listening party. Fans trade codes at the door, then share cover artwork for a jury to score.',
    steps: [
      ['Meet in person', 'Code Swap at the listening party'],
      ['Create', 'Fan-made cover art'],
      ['Reward', 'Feature the winning artwork at the next set'],
    ],
    photo: '/images/listening-club.jpg',
    alt: 'Three music fans looking through records together',
    caption: 'The listening party · Sample campaign',
  },
}
export const formats = [
  {
    name: 'Creative',
    title: 'Lagos in one frame',
    space: 'Nollywood Lovers',
    art: 'photos',
    detail:
      'Fans submit their photos. Jurors score the entries. Try judging the three-photo shortlist for how well it captures the city.',
    prompt: 'What score would you give the first frame?',
    choices: ['1', '2', '3', '4', '5'],
    response: 'Sample juror score recorded.',
  },
  {
    name: 'Word Chain',
    title: 'From beat to beak',
    space: 'Wordplay Social',
    art: 'chain',
    visual: ['BEAT', '→', 'BEA_'],
    detail:
      'Use the given letters to fill connected words in order. In this example, change one letter at each step.',
    prompt: 'BEAT → BEA_ → BEAK. Which word fits the middle?',
    choices: ['BEAR', 'BOOK', 'BOAT'],
    answer: 'BEAR',
    response: 'BEAT → BEAR → BEAK. Each step changes one letter.',
  },
  {
    name: 'Quiz',
    title: 'Know your Afrobeats?',
    space: 'Lagos Listening Club',
    art: 'quiz',
    visual: ['A', 'B', 'C'],
    detail:
      'Answer each question before the round closes. A host can use submission zones to reward early correct answers.',
    prompt: 'Which instrument is associated with Fela Kuti?',
    choices: ['Saxophone', 'Harp', 'Cello'],
    answer: 'Saxophone',
    response: 'Fela Kuti was known for playing the saxophone.',
  },
  {
    name: 'Prediction',
    title: 'The weekend forecast',
    space: 'Naija Sports Fans',
    art: 'pitch',
    visual: ['ARS', 'v', 'CHE'],
    detail:
      'Build one slip across three fixtures. Try the first of six picks before kickoff.',
    prompt: 'Arsenal v Chelsea · Match result',
    choices: ['Arsenal', 'Draw', 'Chelsea'],
    response:
      'Sample pick saved. Your other fixtures are Liverpool v Spurs and Brighton v Man City.',
  },
  {
    name: 'Moment',
    title: 'Catch that detail',
    space: 'Nollywood Lovers',
    art: 'moment',
    detail:
      'A picture, a question and one tap to answer. Look closely at the listening room.',
    prompt: 'What is the group holding?',
    choices: ['A vinyl sleeve', 'A film reel', 'A match ticket'],
    answer: 'A vinyl sleeve',
    response: 'It’s a vinyl sleeve.',
  },
  {
    name: 'Word Reveal',
    title: 'Behind the letters',
    space: 'Wordplay Social',
    art: 'reveal',
    visual: ['V I _ Y L'],
    detail:
      'A theme and a few visible letters are your clues. Find the hidden words, then submit the board.',
    prompt: 'Record shop finds · V I _ Y L',
    choices: ['VINYL', 'VIOLA', 'VOCAL'],
    answer: 'VINYL',
    response: 'The missing letter is N. The word is VINYL.',
  },
  {
    name: 'Code Swap',
    title: 'Meet before the music',
    space: 'Lagos Listening Club',
    art: 'swap',
    visual: ['AFRO', '⇄', 'BEAT'],
    detail:
      'Enrol before the party. When play opens, meet your assigned group online or at the venue and exchange codes. The first groups to finish take the winning places.',
    prompt:
      'Your code is AFRO. Your groupmate shares BEAT. Which code do you enter?',
    choices: ['BEAT', 'AFRO'],
    answer: 'BEAT',
    response:
      'That records your sample check-in. Your groupmate enters your code on their own device.',
  },
  {
    name: 'Vote',
    title: 'Choose the encore',
    space: 'Lagos Listening Club',
    art: 'vote',
    visual: ['64%', '/', '36%'],
    detail:
      'See how the room voted on the last song of the night. Here’s the published result from a sample vote.',
    prompt: 'The encore result',
    result: 'Side A · 64%   /   Side B · 36%',
  },
]
export const boards = {
  live: {
    title: 'Awards night predictions',
    sub: 'Live contest ranking',
    unit: 'pts',
    desc: 'See the standings change as each award is announced.',
    rows: [
      ['Amara O.', 18],
      ['Tobi A.', 16],
      ['Ada E.', 14],
    ],
  },
  buddy: {
    title: 'The Saturday regulars',
    sub: 'Invite-only Buddy Board',
    unit: 'pts',
    desc: 'Invite friends from the same contest. Pick how many win and choose a reward. This group plays for Saturday breakfast.',
    rows: [
      ['Tobi A.', 16],
      ['Femi B.', 12],
      ['Lola K.', 10],
    ],
  },
  space: {
    title: 'Friday Movie Club',
    sub: 'Weekly Space leaderboard',
    unit: 'pts',
    desc: 'Follow the wider Space across contests. This sample shows the weekly standings.',
    rows: [
      ['Ada E.', 86],
      ['Amara O.', 78],
      ['Tobi A.', 72],
    ],
  },
}
