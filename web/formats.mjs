const labels = {
  prediction: 'contest.prediction',
  checkin: 'checkin.screenTitle',
  creative: 'contest.creative',
  vote: 'contest.vote',
  mc: 'contest.quiz',
  guess: 'communityBoard.board',
}
const games = {
  word_chain: 'communityBoard.wordChain',
  word_reveal: 'communityBoard.wordReveal',
  fans_feud: 'communityBoard.fansFeud',
}
export function contestPresentation(type, variant) {
  const label =
    type === 'mc' && variant === 'moment'
      ? 'moment.title'
      : (type === 'guess' && games[variant]) ||
        labels[type] ||
        'contest.contest'
  return { label }
}
