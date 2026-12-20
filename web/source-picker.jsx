import React, { useState } from 'react'
import { useHostRead, ReadState } from './host-controls'
export function SourcePicker({ api, format, selected, onSelect }) {
  const [cursor, setCursor] = useState(''),
    [library, setLibrary] = useState('mine')
  const board = format.type === 'guess'
  const result = useHostRead(
    api,
    'sources?' +
      new URLSearchParams({ format: format.variant || 'quiz', library, cursor })
  )
  return (
    <fieldset>
      <legend>{board ? 'Word board' : 'Question sheet'}</legend>
      {board && (
        <label>
          Library
          <select
            value={library}
            onChange={(e) => {
              setLibrary(e.target.value)
              setCursor('')
              onSelect(null)
            }}
          >
            <option value="mine">My boards</option>
            <option value="community">Community boards</option>
          </select>
        </label>
      )}
      <ReadState result={result} />
      {result.data && (
        <>
          <label>
            {board ? 'Select a board' : 'Select a sheet'}
            <select
              aria-label={board ? 'Select a board' : 'Select a sheet'}
              required
              value={selected?.id || ''}
              onChange={(e) =>
                onSelect(result.data.rows.find((r) => r.id === e.target.value))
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
