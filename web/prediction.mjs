// An entry slip contains the fan's choices. Results and correct answers belong on the results page.
export function predictionItems(slip) {
  const seen = new Set()
  const items = []
  for (const event of [...slip.events].sort(
    (a, b) =>
      (Date.parse(a.start_time) || Infinity) -
      (Date.parse(b.start_time) || Infinity)
  )) {
    for (const item of event.items || []) {
      if (!item.configuration?.is_selected) continue
      if (!item.id || !event.id || seen.has(item.id) || !item.options?.length)
        throw Error('Invalid prediction slip')
      seen.add(item.id)
      const options = item.options.map((option) => {
        const text = option.option_text ?? option.option
        if (typeof text !== 'string' || !text)
          throw Error('Invalid prediction option')
        return { text, points: option.points }
      })
      items.push({
        id: item.id,
        eventId: event.id,
        eventName: event.name,
        start: event.start_time,
        label: item.label,
        options,
        doubleUp: item.configuration.double_up === true,
      })
    }
  }
  if (!items.length) throw Error('No selected prediction items')
  return items
}

export function predictionPayload(items, groups, entry) {
  if (
    !Array.isArray(entry?.picks) ||
    entry.picks.length !== items.length ||
    (groups.length ? !groups.includes(entry.group) : !!entry.group)
  )
    return null
  const picks = new Map(entry.picks.map((pick) => [pick?.itemId, pick]))
  const solutions = []
  for (const item of items) {
    const pick = picks.get(item.id)
    if (
      !pick ||
      !Number.isInteger(pick.index) ||
      typeof pick.doubleUp !== 'boolean' ||
      (pick.doubleUp && !item.doubleUp)
    )
      return null
    const option = item.options[pick.index]
    if (!option || option.text !== pick.text) return null
    solutions.push({
      event_id: item.eventId,
      item_id: item.id,
      event_name: item.eventName,
      item_label: item.label,
      option_index: pick.index,
      solution: option.text,
      metadata: { double_up: pick.doubleUp },
    })
  }
  return {
    solutions,
    ...(groups.length && { contest_group_name: entry.group }),
    metadata: { client_version: 'fanscontest-web', events: [] },
  }
}

export function gradedPredictions(result) {
  const sheet = result?.graded_sheet ?? result?.gradedSheet
  const events = []
  if (result?.score_pct == null || !Array.isArray(sheet?.events)) return events
  for (const event of sheet.events) {
    const items = []
    for (const item of event.items ?? []) {
      const answer = item.participant_answer ?? item.participantAnswer
      if (!answer) continue
      const outcome = item.correct_answer ?? item.correctAnswer
      items.push({
        id: item.id,
        label: item.label,
        pick: answer.option_text ?? answer.optionText,
        outcome: outcome?.option_text ?? outcome?.optionText,
        points: item.points_earned,
      })
    }
    if (items.length) events.push({ id: event.id, name: event.name, items })
  }
  return events
}

export const sampleSlip = {
  groups: [],
  items: [
    {
      id: 'winner',
      eventId: 'chart',
      eventName: 'Friday chart countdown',
      label: 'Which artist will top the chart?',
      doubleUp: true,
      options: [
        { text: 'Tems', points: 2 },
        { text: 'Burna Boy', points: 3 },
        { text: 'Ayra Starr', points: 2 },
      ],
    },
  ],
}
