import React, { useState } from 'react'
import { ReadState, useHostRead } from './host-controls'

const root = '/host/sponsorships'
const url = (fields) => root + '?' + new URLSearchParams(fields)
const amount = (value) =>
  [value?.currency, value?.value].filter(Boolean).join(' ')
export function SponsorLink({ api, contest }) {
  const access = useHostRead(api, 'sponsoring/access')
  return access.data?.enabled ? (
    <a href={contest ? url({ contest }) : root}>Sponsorships</a>
  ) : null
}
function useList(api, path) {
  const [cursor, setCursor] = useState('')
  const result = useHostRead(
    api,
    path ? 'sponsoring/' + path + '?cursor=' + encodeURIComponent(cursor) : null
  )
  return [
    result,
    result.data?.next ? (
      <button type="button" onClick={() => setCursor(result.data.next)}>
        More
      </button>
    ) : null,
  ]
}
export function PackagePicker({ api }) {
  const access = useHostRead(api, 'sponsoring/access')
  const [list, more] = useList(
    api,
    access.data?.enabled ? 'sponsorship-packages/available' : null
  )
  const [selected, setSelected] = useState(null)
  if (!access.data?.enabled) return null
  return (
    <fieldset>
      <legend>Sponsorship package</legend>
      <ReadState result={list} />
      {list.data && (
        <label>
          Available packages
          <select
            name="sponsorship_package_id"
            value={selected?.id || ''}
            onChange={(e) =>
              setSelected(list.data.data.find((p) => p.id === e.target.value))
            }
          >
            <option value="">None</option>
            {selected && !list.data.data.some((p) => p.id === selected.id) && (
              <option value={selected.id}>
                {amount(selected.remaining_budget)}
              </option>
            )}
            {list.data.data.map((p) => (
              <option key={p.id} value={p.id}>
                {amount(p.remaining_budget)} ·{' '}
                {p.allowed_contest_topics?.join(', ') || 'All topics'}
              </option>
            ))}
          </select>
        </label>
      )}
      {more}
      {selected && (
        <a target="_blank" rel="noreferrer" href={url({ pack: selected.id })}>
          Read package agreement
        </a>
      )}
    </fieldset>
  )
}

function Submit({ api, path, method = 'POST', fields, done, children, label }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        if (busy) return
        const form = e.currentTarget,
          values = new FormData(form)
        setBusy(true)
        setError('')
        try {
          const response = await api(
            'sponsoring/' + path,
            method,
            fields(values)
          )
          form.reset()
          done(response.data)
        } catch (e) {
          setError(e.message)
        } finally {
          setBusy(false)
        }
      }}
    >
      <fieldset disabled={busy}>
        {children}
        <button className="button">{label}</button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </form>
  )
}

function Terms({ api, selected }) {
  const [own, more] = useList(api, 'sponsorship-terms'),
    [platform, morePlatform] = useList(api, 'sponsorship-terms/platform')
  const [terms, setTerms] = useState([])
  const rows = [
    ...new Map(
      [...(own.data?.data || []), ...(platform.data?.data || [])]
        .filter((t) => t.is_active !== false)
        .map((t) => [t.id, t])
    ).values(),
  ]
  return (
    <fieldset>
      <legend>Agreement terms</legend>
      <ReadState result={own} />
      <ReadState result={platform} />
      {terms.map((id) => (
        <input key={id} type="hidden" name="term_ids" value={id} />
      ))}
      {rows.map((t) => (
        <label key={t.id}>
          <input
            type="checkbox"
            checked={terms.includes(t.id)}
            onChange={(e) => {
              const next = e.target.checked
                ? [...terms, t.id]
                : terms.filter((id) => id !== t.id)
              setTerms(next)
              selected?.(next)
            }}
          />
          {t.title} <small>{t.description}</small>
        </label>
      ))}
      {more}
      {morePlatform}
    </fieldset>
  )
}
function List({ api, path, render, empty }) {
  const [list, more] = useList(api, path)
  return (
    <>
      <ReadState result={list} />
      {list.data &&
        (list.data.data.length ? (
          <ul className="personal-rows">
            {list.data.data.map((r) => (
              <li key={r.id}>{render(r)}</li>
            ))}
          </ul>
        ) : (
          <p>{empty}</p>
        ))}
      {more}
    </>
  )
}
const offerRow = (s) => (
  <a href={url({ offer: s.id, contest: s.contest_id })}>
    {amount(s.amount)} · {s.state}
  </a>
)
function Agreement({ api, pack, offer, contest }) {
  const path = pack ? 'sponsorship-packages/' + pack : 'sponsorships/' + offer
  const result = useHostRead(api, 'sponsoring/' + path + '/agreement')
  const agreement = result.data?.data
  return (
    <>
      <ReadState result={result} />
      {agreement && (
        <section>
          <h2>{pack ? 'Package agreement' : 'Sponsorship agreement'}</h2>
          <p>
            {amount(agreement.amount || agreement.budget_per_contest)} ·{' '}
            {agreement.state}
          </p>
          {agreement.branding_terms && <p>{agreement.branding_terms}</p>}
          <ul>
            {agreement.terms_snapshot?.map((t, i) => (
              <li key={i}>
                <strong>{t.title}</strong>
                <p>{t.description}</p>
              </li>
            ))}
          </ul>
          {(agreement.deadline || agreement.acceptance_deadline) && (
            <p>
              Deadline ·{' '}
              {new Date(
                agreement.deadline || agreement.acceptance_deadline
              ).toLocaleString()}
            </p>
          )}
          {(pack && agreement.state === 'active'
            ? ['cancel']
            : offer && agreement.state === 'pending'
              ? ['accept', 'reject']
              : []
          ).map((action) => (
            <details key={action}>
              <summary>
                {action[0].toUpperCase() + action.slice(1)}{' '}
                {pack ? 'package' : 'offer'}
              </summary>
              <Submit
                api={api}
                path={path + '/' + action}
                fields={() => ({})}
                done={() => result.retry()}
                label={'Confirm ' + action}
              />
            </details>
          ))}
          {pack && (
            <>
              <h3>Sponsored contests</h3>
              <List
                api={api}
                path={path + '/sponsorships'}
                render={offerRow}
                empty="No sponsored contests yet."
              />
            </>
          )}
          {contest && <a href={'/contest/' + contest}>View contest</a>}
        </section>
      )}
    </>
  )
}
function fundingFields(form) {
  const terms = form.getAll('term_ids')
  if (!terms.length) throw Error('Choose at least one agreement term.')
  return {
    term_ids: terms,
    branding_terms: form.get('branding_terms') || undefined,
  }
}
function FundingForm({ api, contest }) {
  const date = (form) =>
    form.get('deadline')
      ? new Date(form.get('deadline')).toISOString()
      : undefined
  return (
    <details>
      <summary>
        {contest ? 'Make a sponsorship offer' : 'Create a package'}
      </summary>
      <Submit
        api={api}
        path={
          contest
            ? 'contests/' + contest + '/sponsorships'
            : 'sponsorship-packages'
        }
        label={contest ? 'Send offer' : 'Create package'}
        done={(record) =>
          location.assign(
            url(contest ? { contest, offer: record.id } : { pack: record.id })
          )
        }
        fields={(f) => ({
          ...fundingFields(f),
          ...(contest
            ? {
                contest_id: contest,
                amount_value: f.get('amount'),
                amount_currency: f.get('currency'),
                deadline: date(f),
              }
            : {
                total_budget_value: f.get('amount'),
                total_budget_currency: f.get('currency'),
                budget_per_contest_value: f.get('per_contest'),
                budget_per_contest_currency: f.get('currency'),
                total_contests: Number(f.get('total')),
                max_contests: f.get('max') ? Number(f.get('max')) : undefined,
                allowed_contest_topics: f
                  .get('topics')
                  ?.split(',')
                  .map((t) => t.trim())
                  .filter(Boolean),
                acceptance_deadline: date(f),
              }),
        })}
      >
        <label>
          {contest ? 'Offer amount' : 'Total budget'}
          <input name="amount" type="number" step="any" min="0.01" required />
        </label>
        <label>
          Currency
          <input
            name="currency"
            required
            pattern="[A-Z]{3}"
            maxLength="3"
            placeholder="NGN"
          />
        </label>
        {!contest && (
          <>
            <label>
              Budget per contest
              <input
                name="per_contest"
                type="number"
                step="any"
                min="0.01"
                required
              />
            </label>
            <label>
              Number of contests
              <input
                name="total"
                type="number"
                min="1"
                defaultValue="1"
                required
              />
            </label>
            <label>
              Maximum contests
              <input name="max" type="number" min="1" />
            </label>
            <label>
              Allowed topics
              <input name="topics" />
            </label>
          </>
        )}
        <Terms api={api} />
        <label>
          Branding terms
          <textarea name="branding_terms" />
        </label>
        <label>
          Acceptance deadline
          <input name="deadline" type="datetime-local" />
        </label>
      </Submit>
    </details>
  )
}
export function Sponsorships({ api, page }) {
  const access = useHostRead(api, 'sponsoring/access')
  const params = new URL(page.canonical).searchParams
  const [contest, sponsor, pack, offer] = [
    'contest',
    'sponsor',
    'pack',
    'offer',
  ].map((k) =>
    /^[\w-]{1,150}$/.test(params.get(k) || '') ? params.get(k) : null
  )
  const [notice, setNotice] = useState(''),
    [revision, setRevision] = useState(0)
  function saved() {
    setNotice('Saved.')
    setRevision((n) => n + 1)
  }
  if (!access.data) return <ReadState result={access} />
  if (!access.data.enabled)
    return <p>Sponsorships are currently unavailable.</p>
  return (
    <section>
      <nav className="directory-tabs">
        <a href={root}>Sponsorships</a>
        <a href="/host">Host dashboard</a>
      </nav>
      {notice && <p role="status">{notice}</p>}
      {pack || offer ? (
        <Agreement {...{ api, pack, offer, contest }} />
      ) : sponsor ? (
        <>
          <h2>Sponsor offers</h2>
          <List
            api={api}
            path={'sponsors/' + sponsor + '/sponsorships'}
            render={offerRow}
            empty="No offers yet."
          />
        </>
      ) : contest ? (
        <>
          <h2>Contest offers</h2>
          <List
            api={api}
            path={'contests/' + contest + '/sponsorships'}
            render={offerRow}
            empty="No offers for this contest."
          />
          <FundingForm api={api} contest={contest} />
        </>
      ) : (
        <>
          <h2>My sponsors</h2>
          <List
            key={'brands' + revision}
            api={api}
            path="sponsors"
            render={(s) => <a href={url({ sponsor: s.id })}>{s.name}</a>}
            empty="No sponsor profiles yet."
          />
          <details>
            <summary>Create a sponsor</summary>
            <Submit
              api={api}
              path="sponsors"
              fields={(f) => ({
                name: f.get('name'),
                url: f.get('url'),
                supervisor_id: f.get('supervisor_id') || undefined,
              })}
              done={saved}
              label="Create sponsor"
            >
              <label>
                Sponsor name
                <input required name="name" />
              </label>
              <label>
                Website
                <input type="url" required name="url" />
              </label>
              <label>
                Supervisor ID (optional)
                <input name="supervisor_id" />
              </label>
            </Submit>
          </details>
          <h2>My packages</h2>
          <List
            api={api}
            path="sponsorship-packages"
            render={(p) => (
              <a href={url({ pack: p.id })}>
                {amount(p.remaining_budget)} available · {p.state}
              </a>
            )}
            empty="No packages yet."
          />
          <FundingForm key={revision} api={api} />
          <details>
            <summary>Create an agreement term</summary>
            <Submit
              api={api}
              path="sponsorship-terms"
              fields={(f) => ({
                title: f.get('title'),
                description: f.get('description'),
                version: f.get('version') || undefined,
              })}
              done={saved}
              label="Save term"
            >
              <label>
                Title
                <input required name="title" />
              </label>
              <label>
                Description
                <textarea required name="description" />
              </label>
              <label>
                Version
                <input name="version" />
              </label>
            </Submit>
          </details>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const raw = new FormData(e.currentTarget).get('contest').trim()
              const id = raw.match(
                /(?:^|\/contest\/)([\w-]{1,150})\/?(?:[?#].*)?$/
              )?.[1]
              if (id) location.assign(url({ contest: id }))
              else setNotice('Enter the contest link or ID.')
            }}
          >
            <label>
              Look up a contest for sponsorship
              <input name="contest" required />
            </label>
            <button>View contest offers</button>
          </form>
        </>
      )}
    </section>
  )
}
