const saturday = new Date()
saturday.setUTCHours(12, 30, 0, 0)
saturday.setUTCDate(
  saturday.getUTCDate() + ((6 - saturday.getUTCDay() + 7) % 7)
)
if (saturday.getTime() <= Date.now())
  saturday.setUTCDate(saturday.getUTCDate() + 7)

export const matchweekSheet = {
  events: [
    ['Arsenal', 'Chelsea', 0, 'Will both teams score?', ['Yes', 'No']],
    [
      'Liverpool',
      'Spurs',
      5,
      'Total goals in the match?',
      ['0–2', '3 or more'],
    ],
    [
      'Brighton',
      'Man City',
      25.5,
      'Who scores first?',
      ['Brighton', 'Man City', 'No goals'],
    ],
  ].map(([home, away, hours, question, options], index) => ({
    id: 'fixture-' + index,
    name: home + ' v ' + away,
    start_time: new Date(saturday.getTime() + hours * 3600000).toISOString(),
    items: [
      ['Match result', [home, 'Draw', away]],
      [question, options],
    ].map(([label, answers], q) => ({
      id: 'fixture-' + index + '-q' + q,
      label,
      configuration: { is_selected: true, double_up: index === 0 && q === 1 },
      options: answers.map((option, n) => ({
        option_text: option,
        points: q === 0 && n === 1 ? 4 : q === 0 ? 3 : 2,
      })),
    })),
  })),
}
