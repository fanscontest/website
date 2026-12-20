import { useWebLanguage } from './web-language'
import React, { useState } from 'react'

export function SpaceForm({ space, country, busy, save }) {
  const { translate } = useWebLanguage()
  const creating = !space
  function submit(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    save(
      {
        name: fields.get('name'),
        fan: fields.get('official') === 'no',
        worldwide: fields.get('region') === 'world',
        ...(creating
          ? {
              size: Number(fields.get('size')),
              access_code: fields.get('access_code'),
            }
          : { visibility: fields.get('visibility') }),
      },
      fields.get('header')?.size ? fields.get('header') : undefined
    )
  }
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        <label>
          {translate('Space name')}
          <input required name="name" defaultValue={space?.name} />
        </label>
        {creating && (
          <>
            <label>
              {translate('Member capacity')}
              <input
                type="number"
                min="2"
                max="1000"
                name="size"
                required
                defaultValue="500"
              />
            </label>
            <label>
              {translate('Access code')}
              <input
                name="access_code"
                required
                autoComplete="off"
                pattern="[\p{L}\p{N}]+"
                title={translate('Use letters and numbers')}
              />
            </label>
          </>
        )}
        <label>
          {translate('Who can join?')}
          <select
            name="region"
            defaultValue={
              (creating ? !country : space.worldwide) ? 'world' : 'regional'
            }
          >
            {(creating ? country : !space.worldwide) && (
              <option value="regional">
                {country || space?.regions.join(', ')}
              </option>
            )}
            <option value="world">{translate('Worldwide')}</option>
          </select>
        </label>
        {!creating && !space.worldwide && (
          <p>
            {translate(
              'Choosing worldwide permanently opens this Space to all regions.'
            )}
          </p>
        )}
        <label>
          {translate('Do you officially represent this brand?')}
          <select
            name="official"
            required
            defaultValue={creating ? '' : space.fan ? 'no' : 'yes'}
          >
            <option value="" disabled>
              {translate('Choose an answer')}
            </option>
            <option value="yes">{translate('Yes')}</option>
            <option value="no">{translate('No')}</option>
          </select>
        </label>
        {!creating && (
          <label>
            {translate('Header image')}
            <input
              type="file"
              name="header"
              accept="image/png,image/jpeg,image/webp"
            />
          </label>
        )}
        {!creating && (
          <label>
            {translate('Leaderboard')}
            <select name="visibility" defaultValue={space.visibility}>
              <option value="visible">{translate('Visible')}</option>
              <option value="hidden">{translate('Hidden')}</option>
            </select>
          </label>
        )}
        <button className="button">
          {creating ? translate('Create Space') : translate('Save changes')}
        </button>
      </fieldset>
    </form>
  )
}

export function TeamForm({ set, busy, save }) {
  const { translate } = useWebLanguage()
  const [teams, update] = useState(set?.teams || [{ name: '' }, { name: '' }])
  function submit(e) {
    e.preventDefault()
    save({ ...set, name: new FormData(e.currentTarget).get('name'), teams })
  }
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        <label>
          {translate('Team set name')}
          <input required name="name" defaultValue={set?.name} />
        </label>
        {teams.map((team, i) => (
          <div key={i}>
            <label>
              {translate('Team')} {i + 1}
              <input
                required
                value={team.name}
                onChange={(e) =>
                  update(
                    teams.map((row, n) =>
                      n === i ? { ...row, name: e.target.value } : row
                    )
                  )
                }
              />
            </label>
            {teams.length > 1 && (
              <button
                type="button"
                className="share"
                onClick={() => update(teams.filter((_, n) => n !== i))}
              >
                {translate('Remove team')} {i + 1}
              </button>
            )}
          </div>
        ))}
        <button
          type="button"
          className="share"
          onClick={() => update([...teams, { name: '' }])}
        >
          {translate('Add team')}
        </button>
        <button className="button">{translate('Save team set')}</button>
      </fieldset>
    </form>
  )
}
