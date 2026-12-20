export function buddyPage(path) {
  const match =
    /^\/buddy-boards(?:\/(invites)|\/contest\/([\w-]{1,150})(?:\/([\w-]{1,150}))?)?$/.exec(
      path
    )
  if (!match) return null
  const [, invites, contest, board] = match
  const title = board
    ? 'Buddy Board'
    : contest
      ? 'Challenge friends'
      : invites
        ? 'Board invitations'
        : 'Buddy Boards'
  return {
    path,
    title,
    description: title,
    kind: 'boards',
    invites: !!invites,
    contestId: contest,
    boardId: board,
  }
}
export function boardHref(contest, board) {
  return '/buddy-boards/contest/' + contest + (board ? '/' + board : '')
}
