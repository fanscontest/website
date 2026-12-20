import { bodyOf } from './member-server-api.mjs'
import { isWordBoardId } from './hosting-formats.mjs'
import { fail, valid } from './space-access.mjs'

export async function libraryRequest(req, api, path) {
  const match = /^library\/(sheets|boards)(?:\/([\w:%-]{1,180}))?$/.exec(path)
  if (!match) fail(404)
  const [, kind, rawId] = match,
    board = kind === 'boards'
  const id = rawId?.replace(/%3a/i, ':')
  if (id && !(board ? isWordBoardId(id) : valid(id))) fail(404)
  const method = req.method,
    upstream =
      (board ? 'answer-boards' : 'puzzle-sheets') + (id ? '/' + id : '')
  if (method === 'GET' && id) {
    const item = await api(upstream)
    if (!board) {
      const me = await api('members/me')
      if (
        !me?.platform_identity_id ||
        item?.owner_id !== me.platform_identity_id
      )
        fail(404)
    }
    return item
  }
  if (method === 'DELETE' && id) {
    await api(upstream, { method })
    return {}
  }
  if (
    !(
      (method === 'POST' && !id) ||
      (id && method === (board ? 'PUT' : 'PATCH'))
    )
  )
    fail(405)
  const b = await bodyOf(req)
  const value = board
    ? { kind: b.kind, prompt: b.prompt, answers: b.answers }
    : {
        name: b.name,
        description: b.description,
        format: b.format,
        visibility: b.visibility || 'private',
        tags: b.tags || [],
        puzzles: b.puzzles,
      }
  return await api(upstream, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  })
}
