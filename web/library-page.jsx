import React, { useEffect, useRef, useState } from 'react'
import { useHostRead, ReadState } from './host-controls'
import { hostFormats } from './hosting-formats.mjs'

const blankQuestion = () => ({
  question: '',
  puzzle_type: 'mc',
  points: 1,
  options: { a: '', b: '' },
  solution: 'a',
})
const empty = (format) =>
  format.type === 'guess'
    ? { kind: format.variant, prompt: '', answers: ['', '', '', ''] }
    : {
        format: format.variant || 'quiz',
        name: '',
        visibility: 'private',
        puzzles: [blankQuestion()],
      }
function QuestionEditor({ item, index, onChange, moment }) {
  const options = Object.keys(item.options)
  return (
    <fieldset>
      <legend>Question {index + 1}</legend>
      <label>
        Question
        <input
          required={!moment}
          minLength={moment ? undefined : 9}
          maxLength="200"
          value={item.question}
          onChange={(e) => onChange({ ...item, question: e.target.value })}
        />
      </label>
      {moment && (
        <>
          <label>
            Media type
            <select
              value={item.media?.type || 'image'}
              onChange={(e) =>
                onChange({
                  ...item,
                  media: { ...item.media, type: e.target.value },
                })
              }
            >
              <option>image</option>
              <option>video</option>
            </select>
          </label>
          <label>
            Media URL
            <input
              required
              type="url"
              pattern="https://.*"
              value={item.media?.url || ''}
              onChange={(e) =>
                onChange({
                  ...item,
                  media: { type: 'image', ...item.media, url: e.target.value },
                })
              }
            />
          </label>
        </>
      )}
      {options.map((k) => (
        <label key={k}>
          Option {k.toUpperCase()}
          <input
            required
            value={item.options[k]}
            onChange={(e) =>
              onChange({
                ...item,
                options: { ...item.options, [k]: e.target.value },
              })
            }
          />
        </label>
      ))}
      {options.length < 4 && (
        <button
          type="button"
          onClick={() =>
            onChange({
              ...item,
              options: {
                ...item.options,
                [['a', 'b', 'c', 'd'].find(
                  (k) => !Object.hasOwn(item.options, k)
                )]: '',
              },
            })
          }
        >
          Add option
        </button>
      )}
      <label>
        Correct answer
        <select
          value={item.solution}
          onChange={(e) => onChange({ ...item, solution: e.target.value })}
        >
          {options.map((k) => (
            <option key={k} value={k}>
              {k.toUpperCase()}
            </option>
          ))}
        </select>
      </label>
      <label>
        Points
        <input
          type="number"
          min="1"
          value={item.points}
          onChange={(e) =>
            onChange({ ...item, points: Number(e.target.value) })
          }
          required
        />
      </label>
    </fieldset>
  )
}
export function CreatorLibrary({ api, page }) {
  const params = new URL(page.canonical).searchParams
  const slug = ['quiz', 'moment', 'word-chain', 'word-reveal'].includes(
    params.get('format')
  )
    ? params.get('format')
    : 'quiz'
  const format = hostFormats[slug],
    board = format.type === 'guess'
  const id = params.get('id'),
    creating = params.get('new') === '1'
  const link = '/host/library?format=' + slug,
    path = 'library/' + (board ? 'boards' : 'sheets')
  const [cursor, setCursor] = useState(''),
    [draft, setDraft] = useState(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const [brief, setBrief] = useState(''),
    lock = useRef(false)
  const list = useHostRead(
    api,
    !id && !creating
      ? 'sources?' +
          new URLSearchParams({
            format: format.variant || 'quiz',
            library: 'mine',
            cursor,
          })
      : null
  )
  const detail = useHostRead(
    api,
    id ? path + '/' + encodeURIComponent(id) : null
  )
  useEffect(() => {
    setDraft(creating ? empty(format) : detail.data || null)
  }, [creating, format, detail.data])
  const write = async (job) => {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      await job()
    } catch (e) {
      setError(e.message)
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  if (!id && !creating)
    return (
      <>
        <nav className="directory-tabs">
          {['quiz', 'moment', 'word-chain', 'word-reveal'].map((k) => (
            <a
              aria-current={k === slug ? 'page' : undefined}
              href={'/host/library?format=' + k}
              key={k}
            >
              {hostFormats[k].name}
            </a>
          ))}
        </nav>
        <a className="button" href={link + '&new=1'}>
          Create {board ? 'board' : 'sheet'}
        </a>
        <ReadState result={list} />
        {list.data && (
          <ul className="personal-rows">
            {list.data.rows.map((r) => (
              <li key={r.id}>
                <a href={link + '&id=' + r.id}>{r.title}</a>
              </li>
            ))}
          </ul>
        )}
        {list.data && !list.data.rows.length && (
          <p>Your saved {board ? 'boards' : 'sheets'} will appear here.</p>
        )}
        {list.data?.next && (
          <button onClick={() => setCursor(list.data.next)}>More</button>
        )}
      </>
    )
  if (!draft) return <ReadState result={detail} />
  return (
    <>
      <a href={link}>← {format.name} library</a>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          write(async () => {
            const body = board
              ? draft
              : {
                  ...draft,
                  puzzles: draft.puzzles.map((q, i) => ({
                    ...q,
                    number: i + 1,
                  })),
                }
            const saved = await api(
              path + (id ? '/' + encodeURIComponent(id) : ''),
              id ? (board ? 'PUT' : 'PATCH') : 'POST',
              body
            )
            location.assign(link + '&id=' + encodeURIComponent(id || saved.id))
          })
        }}
      >
        <fieldset disabled={busy}>
          {board && creating && (
            <details>
              <summary>Suggest with AI</summary>
              <label>
                What should the board be about?
                <input
                  value={brief}
                  onChange={(e) => setBrief(e.target.value)}
                />
              </label>
              <button
                type="button"
                disabled={!brief.trim()}
                onClick={() =>
                  write(async () => {
                    const r = await api('suggest-board', 'POST', {
                      kind: format.variant,
                      brief,
                    })
                    setDraft({ ...draft, prompt: r.prompt, answers: r.answers })
                  })
                }
              >
                Generate suggestion
              </button>
            </details>
          )}
          <label>
            {board ? 'Question' : 'Sheet title'}
            <input
              required
              value={(board ? draft.prompt : draft.name) || ''}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  [board ? 'prompt' : 'name']: e.target.value,
                })
              }
            />
          </label>
          {board ? (
            <>
              <ol>
                {draft.answers.map((word, i) => (
                  <li key={i}>
                    <label>
                      Word {i + 1}
                      <input
                        required
                        value={word}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            answers: draft.answers.map((v, n) =>
                              n === i ? e.target.value : v
                            ),
                          })
                        }
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          answers: draft.answers.filter((_, n) => n !== i),
                        })
                      }
                    >
                      Remove word {i + 1}
                    </button>
                  </li>
                ))}
              </ol>
              <button
                type="button"
                onClick={() =>
                  setDraft({ ...draft, answers: [...draft.answers, ''] })
                }
              >
                Add word
              </button>
            </>
          ) : (
            <>
              {draft.puzzles.map((q, i) => (
                <div key={i}>
                  <QuestionEditor
                    item={q}
                    index={i}
                    moment={slug === 'moment'}
                    onChange={(v) =>
                      setDraft({
                        ...draft,
                        puzzles: draft.puzzles.map((old, n) =>
                          n === i ? v : old
                        ),
                      })
                    }
                  />
                  {draft.puzzles.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          puzzles: draft.puzzles.filter((_, n) => n !== i),
                        })
                      }
                    >
                      Remove question {i + 1}
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setDraft({
                    ...draft,
                    puzzles: [...draft.puzzles, blankQuestion()],
                  })
                }
              >
                Add question
              </button>
            </>
          )}
          <button className="button">Save {board ? 'board' : 'sheet'}</button>
        </fieldset>
      </form>
      {id && (
        <>
          <a
            className="button"
            href={'/host/new/' + slug + '?source=' + encodeURIComponent(id)}
          >
            Use in contest
          </a>
          <button
            disabled={busy}
            onClick={() => {
              if (
                window.confirm(
                  'Delete this ' + (board ? 'board' : 'sheet') + '?'
                )
              )
                write(async () => {
                  await api(path + '/' + id, 'DELETE')
                  location.assign(link)
                })
            }}
          >
            Delete
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  )
}
