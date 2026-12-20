import React, { useRef, useState } from 'react'
import { useHostRead, ReadState } from './host-controls'
function PrepareSheet({ api, format, sheet, topic, maximum, onSelect }) {
  const [count, setCount] = useState(Math.min(12, maximum))
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const active = useRef(true)
  React.useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])
  async function prepare() {
    setError('')
    setBusy(true)
    try {
      const prepared =
        sheet && count === maximum
          ? sheet
          : await api('prepare-sheet', 'POST', {
              format,
              ...(sheet ? { sheet: sheet.id } : { topic }),
              count,
            })
      if (active.current) onSelect(prepared)
    } catch (e) {
      if (active.current) setError(e.message)
    } finally {
      if (active.current) setBusy(false)
    }
  }
  if (!maximum) return <p>No questions available for this topic.</p>
  return (
    <>
      <label>
        Number of questions{' '}
        <input
          type="number"
          min="1"
          max={maximum}
          step="1"
          value={count || ''}
          onChange={(e) => setCount(Number(e.target.value))}
        />
      </label>
      <button
        type="button"
        disabled={
          busy || count < 1 || count > maximum || !Number.isInteger(count)
        }
        onClick={prepare}
      >
        {busy ? 'Preparing questions…' : 'Use these questions'}
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  )
}

function TopicPicker({ api, format, onSelect }) {
  const [input, setInput] = useState(''),
    [query, setQuery] = useState(''),
    [topic, setTopic] = useState('')
  const list = useHostRead(
    api,
    'topics?' + new URLSearchParams({ format, q: query })
  )
  const size = useHostRead(
    api,
    topic ? 'topic-size?' + new URLSearchParams({ format, topic }) : null
  )
  function search() {
    setQuery(input.trim())
    setTopic('')
  }
  return (
    <>
      <label>
        Find a question topic{' '}
        <input
          type="search"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              search()
            }
          }}
        />
      </label>
      <button type="button" onClick={search}>
        Search topics
      </button>
      <ReadState result={list} />
      {list.data &&
        (list.data.rows.length ? (
          <label>
            Topic{' '}
            <select value={topic} onChange={(e) => setTopic(e.target.value)}>
              <option value="">Choose a topic…</option>
              {list.data.rows.map((row) => (
                <option key={row.keyword} value={row.keyword}>
                  {row.title}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p>No matching topics.</p>
        ))}
      {topic && <ReadState result={size} />}
      {size.data && (
        <PrepareSheet
          key={topic}
          api={api}
          format={format}
          topic={topic}
          maximum={Math.min(200, size.data.count)}
          onSelect={onSelect}
        />
      )}
    </>
  )
}

export function SourcePicker({ api, format, selected, onSelect }) {
  const [cursor, setCursor] = useState(''),
    [library, setLibrary] = useState('mine')
  const [sheet, setSheet] = useState(null)
  const board = format.type === 'guess'
  const result = useHostRead(
    api,
    !board && library === 'community'
      ? null
      : 'sources?' +
          new URLSearchParams({
            format: format.variant || 'quiz',
            library,
            cursor,
          })
  )
  return (
    <fieldset>
      <legend>{board ? 'Word board' : 'Question sheet'}</legend>
      {
        <label>
          Library
          <select
            value={library}
            onChange={(e) => {
              setLibrary(e.target.value)
              setCursor('')
              setSheet(null)
              onSelect(null)
            }}
          >
            <option value="mine">{board ? 'My boards' : 'My sheets'}</option>
            <option value="community">
              {board ? 'Community boards' : 'Community question bank'}
            </option>
          </select>
        </label>
      }
      {selected && !board && (
        <p role="status">
          {selected.title} · {selected.count} questions selected{' '}
          <button
            type="button"
            onClick={() => {
              setSheet(null)
              onSelect(null)
            }}
          >
            Change
          </button>
        </p>
      )}
      {!selected && !board && library === 'community' && (
        <TopicPicker
          api={api}
          format={format.variant || 'quiz'}
          onSelect={onSelect}
        />
      )}
      {(board || (library === 'mine' && !selected)) && (
        <ReadState result={result} />
      )}
      {result.data && (board || !selected) && (
        <>
          <label>
            {board ? 'Select a board' : 'Select a sheet'}
            <select
              aria-label={board ? 'Select a board' : 'Select a sheet'}
              value={sheet?.id || selected?.id || ''}
              onChange={(e) =>
                (board ? onSelect : setSheet)(
                  result.data.rows.find((r) => r.id === e.target.value)
                )
              }
            >
              <option value="">Choose…</option>
              {selected &&
                !result.data.rows.some((r) => r.id === selected.id) && (
                  <option value={selected.id}>{selected.title}</option>
                )}
              {result.data.rows.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
          </label>
          {sheet && !board && (
            <PrepareSheet
              key={sheet.id}
              api={api}
              format={format.variant || 'quiz'}
              sheet={sheet}
              maximum={sheet.count}
              onSelect={onSelect}
            />
          )}
          {!result.data.rows.length && (
            <p>No {board ? 'boards' : 'sheets'} on this page.</p>
          )}
          {result.data.next && (
            <button type="button" onClick={() => setCursor(result.data.next)}>
              More {board ? 'boards' : 'sheets'}
            </button>
          )}
        </>
      )}
    </fieldset>
  )
}
