import test from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import server from './dist/server.cjs'

const respond = server.handler({
  origin: 'https://website.example',
  apiBase: 'https://api.example/',
  firebase: { storageBucket: 'staging-bucket' },
})
async function request(path, method = 'GET', value, key) {
  const req = Readable.from(value ? [Buffer.from(JSON.stringify(value))] : [])
  Object.assign(req, {
    method,
    url: '/member/' + path,
    headers: {
      authorization: 'Bearer member',
      ...(key && { 'idempotency-key': key }),
    },
  })
  const result = {
    writeHead(status) {
      this.status = status
    },
    end(raw) {
      this.value = JSON.parse(raw || '{}')
    },
  }
  await respond(req, result)
  return result
}
function tenant(t, route) {
  const unexpected = []
  t.after(() => assert.deepEqual(unexpected, []))
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.headers.authorization, 'Bearer member')
    const u = new URL(url)
    const result = route(
      u.pathname.slice(1),
      options.method,
      options.body ? JSON.parse(options.body) : undefined,
      u.searchParams,
      options.headers
    )
    if (result === undefined) {
      unexpected.push(options.method + ' ' + u.pathname)
      return new Response(null, { status: 404 })
    }
    return Response.json(result)
  })
}

test('Creative accepts one upload from its owner, reuses the submit key and permits withdrawal', async (t) => {
  const writes = []
  tenant(t, (path, method, body, q, headers) => {
    if (path === 'members/me') return { data: { platform_identity_id: 'fan' } }
    if (path === 'contests/art')
      return {
        data: {
          id: 'art',
          source_type: 'creative',
          space: { access_type: 'public' },
          state: 'started',
          timing: { end_at: new Date(Date.now() + 60000) },
          member_participation: { can_participate: true },
        },
      }
    if (path === 'submissions') {
      writes.push({ body, key: headers['Idempotency-Key'] })
      return {
        data: {
          submission_number: 7,
          status: 'accepted',
          target: { id: 'art', type: 'contest' },
        },
      }
    }
    if (path === 'contests/art/entries' && method === 'DELETE') return {}
  })
  const media_url =
    'https://firebasestorage.googleapis.com/v0/b/staging-bucket/o/contest-entries%2Fart%2Ffan%2Ftry-1?alt=media'
  const state = await request('creative/art/entry')
  assert.equal(state.value.eligible, true)
  assert.equal(
    (
      await request(
        'creative/art/entry',
        'POST',
        {
          media_type: 'image',
          media_url: media_url.replace('fan%2F', 'other%2F'),
        },
        'try-1'
      )
    ).status,
    422
  )
  for (let i = 0; i < 2; i++)
    assert.equal(
      (
        await request(
          'creative/art/entry',
          'POST',
          { media_type: 'image', media_url },
          'try-1'
        )
      ).value.number,
      7
    )
  assert.deepEqual(writes[0], writes[1])
  assert.equal(writes[0].key, 'try-1')
  assert.deepEqual(writes[0].body.target, { id: 'art', type: 'contest' })
  assert.equal((await request('creative/art/entry', 'DELETE')).status, 200)
})

test('only confirmed jurors see judging actions and score other entrants', async (t) => {
  let status = 'pending',
    lastScore
  tenant(t, (path, method, body) => {
    if (path === 'members/me')
      return { data: { platform_identity_id: 'judge' } }
    if (path === 'contests/art')
      return {
        data: {
          id: 'art',
          source_type: 'creative',
          space: { access_type: 'public' },
          state: 'judging',
        },
      }
    if (path === 'jurors/assignments')
      return { data: [{ id: 'slot', contest_id: 'art', status }] }
    if (path === 'jurors/invitations/slot/accept' && method === 'POST') {
      status = 'confirmed'
      return {}
    }
    if (path === 'contests/art/entries')
      return {
        data: ['judge', 'artist'].map((participant_id) => ({
          id: participant_id,
          participant_id,
          contest_id: 'art',
          media_type: 'image',
          media_url: 'https://images.example/work.jpg',
        })),
      }
    if (path === 'contests/art/entries/artist/score' && method === 'PUT') {
      lastScore = body.score
      return {}
    }
  })
  assert.equal((await request('creative/art/entry')).value.judging, false)
  assert.equal((await request('creative/art/judge')).status, 403)
  assert.equal(
    (await request('host/jury/invitations/slot/accept', 'POST', {})).status,
    200
  )
  assert.equal((await request('creative/art/entry')).value.judging, true)
  assert.deepEqual(
    (await request('creative/art/judge')).value.rows.map((r) => r.id),
    ['artist']
  )
  assert.equal(
    (await request('creative/art/judge/artist', 'PUT', { score: 6 })).status,
    422
  )
  assert.equal(
    (await request('creative/art/judge/artist', 'PUT', { score: 4 })).status,
    200
  )
  assert.equal(lastScore, 4)
})

test('a host can publish Creative and the four mobile-play formats with their own sources', async (t) => {
  const sent = []
  tenant(t, (path, method, body) => {
    if (path === 'members/me') return { data: { platform_identity_id: 'host' } }
    if (path === 'spaces/space')
      return {
        data: { id: 'space', access_type: 'public', owner: { id: 'host' } },
      }
    if (path.startsWith('puzzle-sheets/')) {
      const id = path.split('/')[1]
      return { data: { id, owner_id: 'host', format: id, puzzles: [{}, {}] } }
    }
    if (path === 'contests' && method === 'POST') {
      sent.push(body)
      return { data: { id: 'created' } }
    }
  })
  const base = {
    space_id: 'space',
    title: 'Sunday challenge',
    description: 'Join the challenge',
    rule_preset: 'everyone',
    grouping_type: 'system',
    no_of_groups: 2,
    winners_per_group: 2,
    rewards: [
      {
        awarded_to: 'contest_winners',
        reward_type: 'other',
        value: 'Bragging rights',
      },
    ],
    timing: {
      start_at: new Date(Date.now() + 3600000).toISOString(),
      end_at: new Date(Date.now() + 7200000).toISOString(),
    },
  }
  for (const extra of [
    { source_type: 'mc', source_id: 'quiz' },
    { source_type: 'mc', source_variant: 'moment', source_id: 'moment' },
    ...['word_chain', 'word_reveal'].map((kind) => ({
      source_type: 'guess',
      source_variant: kind,
      board_id: kind + ':example',
      no_of_puzzles: 4,
    })),
    {
      source_type: 'creative',
      category: 'photography',
      juror_selection_mode: 'invited',
    },
  ]) {
    assert.equal(
      (
        await request(
          'host/contests',
          'POST',
          { ...base, ...extra },
          'create-key'
        )
      ).status,
      201,
      extra.source_id || extra.source_variant || extra.source_type
    )
  }
  assert.equal(sent[0].no_of_puzzles, 2)
  assert.equal(sent[1].source_variant, 'moment')
  assert.equal(sent[2].matching_rule, 'by_position')
  assert.equal(sent[3].matching_rule, 'any_order')
  assert.equal(sent[4].juror_selection_mode, 'invited')
  assert.ok(
    sent.every((c) => c.space_id === 'space' && c.winners_per_group === 2)
  )
})

test('word board IDs from the content API survive browsing, editing and deletion', async (t) => {
  const board = {
    id: 'word_reveal:source',
    kind: 'word_reveal',
    prompt: 'On your feet',
    answers: ['shoe', 'sock'],
  }
  let updated
  tenant(t, (path, method, body) => {
    if (path === 'answer-boards/community')
      return { data: [{ ...board, answer_count: 2 }] }
    if (path === 'answer-boards/word_reveal:source') {
      if (method === 'PUT') {
        updated = body
        return { data: board }
      }
      return method === 'DELETE' ? {} : { data: board }
    }
  })
  assert.equal(
    (await request('host/sources?format=word_reveal&library=community')).value
      .rows[0].id,
    board.id
  )
  const path = 'host/library/boards/word_reveal%3Asource'
  assert.deepEqual((await request(path)).value.answers, board.answers)
  assert.equal((await request(path, 'PUT', board)).status, 200)
  assert.deepEqual(updated, {
    kind: board.kind,
    prompt: board.prompt,
    answers: board.answers,
  })
  assert.equal((await request(path, 'DELETE')).status, 200)
})

test('shared submissions respect the host Space and only show final placements after grading', async (t) => {
  let access = 'restricted',
    state = 'started'
  tenant(t, (path) => {
    if (path === 'og/submissions/entry')
      return {
        data: {
          contest_id: 'contest',
          contest_title: 'Picks',
          score: 8,
          rank: 1,
        },
      }
    if (path === 'contests/contest')
      return {
        data: {
          id: 'contest',
          state,
          space: { id: 'room', access_type: access },
        },
      }
    if (path === 'members/me')
      return { data: { platform_identity_id: 'viewer' } }
    if (path === 'spaces/room')
      return {
        data: {
          id: 'room',
          owner: { id: 'owner' },
          access_type: 'restricted',
          membership: { status: 'none' },
        },
      }
  })
  assert.equal((await request('shared/submission/entry')).status, 404)
  access = 'public'
  assert.equal((await request('shared/submission/entry')).value.rank, undefined)
  state = 'completed'
  assert.equal((await request('shared/submission/entry')).value.rank, 1)
})
