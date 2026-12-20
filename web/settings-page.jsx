import { useWebLanguage } from './web-language'
import React, { useEffect, useRef, useState } from 'react'
import { accountHref } from './account-nav'
import { connect } from './space-membership'
import { pageHref } from './links.mjs'
import { settingsRoutes } from './settings-routes.mjs'
import { EventTime } from './activity-list'

const helpSections = ['guide', 'rules', 'support', 'terms', 'privacy']
const accountSections = [
  'profile',
  'region',
  'rewards',
  'inbox',
  'preferences',
  'delete',
]
const pathFor = new Map(
  Array.from(settingsRoutes, ([path, section]) => [section, path])
)
function SectionLinks({ page, sections }) {
  return (
    <ul className="settings-links">
      {sections.map((section) => (
        <li key={section}>
          <a href={pageHref(pathFor.get(section), page.offline)}>
            {page.names[section]}
          </a>
        </li>
      ))}
    </ul>
  )
}

function Help({ page }) {
  const { translate } = useWebLanguage()
  const { section, article } = page
  if (section === 'help')
    return <SectionLinks page={page} sections={helpSections} />
  if (section === 'support')
    return <a href="mailto:contact@fanscontest.com">contact@fanscontest.com</a>
  if (section === 'guide')
    return (
      <div className="game-guides">
        {article.map((guide) => (
          <details
            key={guide.slug}
            id={guide.slug}
            open={page.guide === guide.slug || undefined}
          >
            <summary>{guide.name}</summary>
            <p>{guide.play}</p>
            <h3>{guide.winningLabel}</h3>
            <p>{guide.winning}</p>
            <h3>{guide.hostLabel}</h3>
            <p>{guide.host}</p>
          </details>
        ))}
      </div>
    )
  if (section === 'rules')
    return Object.entries(article).map(([key, group]) => (
      <section key={key}>
        <h2>{group.title ?? key}</h2>
        {Object.entries(group)
          .filter(([k]) => k !== 'title')
          .map(([k, v]) => (
            <p key={k}>
              {v}
              {k === 'linkPrefix' && (
                <a href={pageHref('/help/terms', page.offline)}>
                  {page.names.terms}
                </a>
              )}
            </p>
          ))}
      </section>
    ))
  return Object.entries(article).map(([key, value]) =>
    key.endsWith('Title') ? (
      <h2 key={key}>{value}</h2>
    ) : (
      <p key={key}>
        {key === 'contactForm' && /^https:\/\//.test(value) ? (
          <a href={value}>{value}</a>
        ) : (
          value
        )}
      </p>
    )
  )
}

function FanId({ id }) {
  const { translate } = useWebLanguage()
  const [message, setMessage] = useState('')
  if (!id) return null
  async function copy() {
    try {
      await navigator.clipboard.writeText(id)
      setMessage('Copied')
    } catch {
      setMessage('Select the Fan ID and copy it.')
    }
  }
  return (
    <div className="fan-id">
      <p>
        {translate('Fan ID')} ·{' '}
        <strong>
          <bdi>{id}</bdi>
        </strong>
      </p>
      <button onClick={copy}>{translate('Copy Fan ID')}</button>
      <span role="status">{translate(message)}</span>
    </div>
  )
}

function ProfileImages({ data, busy, change }) {
  const { translate } = useWebLanguage()
  return (
    <fieldset disabled={busy}>
      <legend>{translate('Profile images')}</legend>
      {[
        ['profile_pic', 'Profile photo'],
        ['header_image_url', 'Header image'],
      ].map(([key, label]) => (
        <label key={key}>
          {translate(label)}
          {data[key]?.startsWith('https://') && (
            <img className="profile-preview" src={data[key]} alt="" />
          )}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(event) => {
              const file = event.target.files[0]
              event.target.value = ''
              if (file) change(key, file)
            }}
          />
        </label>
      ))}
    </fieldset>
  )
}

function ProfileForm({ page, data, submit, busy }) {
  const labels = {
    display_name: page.copy.displayName,
    first_name: page.copy.firstName,
    last_name: page.copy.lastName,
    phone: page.copy.phone,
    company: page.copy.organization,
  }
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        {Object.entries(labels).map(([key, label]) => (
          <label key={key}>
            {label}
            <input
              name={key}
              required={key === 'display_name'}
              type={key === 'phone' ? 'tel' : 'text'}
              defaultValue={data[key]}
            />
          </label>
        ))}
        <button className="button">{page.copy.save}</button>
      </fieldset>
    </form>
  )
}
function RegionForm({ page, data, submit, busy }) {
  const locale =
    page.languages.find(
      (l) => l.code.split('-')[0] === data.language_code?.split('-')[0]
    )?.code || page.locale
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        <label>
          {page.copy.country}
          {page.countries.length ? (
            <select
              name="country_code"
              defaultValue={data.country_code || ''}
              required
            >
              <option value="" disabled>
                {page.copy.country}
              </option>
              {data.country_code &&
                !page.countries.some((c) => c.code === data.country_code) && (
                  <option>{data.country_code}</option>
                )}
              {page.countries.map((c) => (
                <option value={c.code} key={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          ) : (
            <input
              required
              name="country_code"
              pattern="[A-Za-z]{2}"
              maxLength={2}
              defaultValue={data.country_code}
            />
          )}
        </label>
        <label>
          {page.copy.language}
          <select name="language_code" defaultValue={locale}>
            {page.languages.map((l) => (
              <option key={l.code} value={l.code}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
        <button className="button">{page.copy.save}</button>
      </fieldset>
    </form>
  )
}

function RewardForm({ page, data, submit, busy }) {
  const c = page.copy
  const defaultMethod =
    page.countries.find((x) => x.code === data.country_code)?.continent === 'AF'
      ? 'bank'
      : 'other'
  const [method, setMethod] = useState(data.payment_method || defaultMethod)
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        <legend>{c.monetaryReward}</legend>
        <label>
          {c.rewardDestinationPrompt}
          <select
            name="payment_method"
            value={method}
            onChange={(e) => setMethod(e.target.value)}
          >
            <option value="bank">{c.bank}</option>
            <option value="other">{c.other}</option>
          </select>
        </label>
        <div hidden={method !== 'bank'}>
          <p>
            {data.display_name} · {c.accountOwnerNameShouldMatchYourName}
          </p>
          <label>
            {c.bank}
            <input
              name="payment_bank_name"
              defaultValue={data.payment_bank_name}
            />
          </label>
          <label>
            {c.accountNumber}
            <input
              name="payment_bank_account_number"
              inputMode="numeric"
              defaultValue={data.payment_bank_account_number}
            />
          </label>
        </div>
        <div hidden={method !== 'other'}>
          <label>
            {c.other}
            <textarea name="payment_other" defaultValue={data.payment_other} />
          </label>
        </div>
      </fieldset>
      <fieldset disabled={busy}>
        <legend>{c.nonMonetaryReward}</legend>
        <label>
          {c.postalAddress}
          <textarea name="postal_address" defaultValue={data.postal_address} />
        </label>
      </fieldset>
      <button className="button" disabled={busy}>
        {c.save}
      </button>
    </form>
  )
}

function BrowserNotifications({ page, session, user }) {
  const { translate } = useWebLanguage()
  const [enabled, setEnabled] = useState(false),
    [available, setAvailable] = useState(false)
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  useEffect(() => {
    setAvailable(
      !!page.firebase?.vapidKey &&
        !!page.firebase?.messagingSenderId &&
        'Notification' in window &&
        'PushManager' in window &&
        'serviceWorker' in navigator
    )
    setEnabled(
      window.Notification?.permission === 'granted' &&
        localStorage.getItem('fc_browser_push_member') === user.uid
    )
  }, [page.firebase, user.uid])
  if (!available) return null
  return (
    <section>
      <h2>{translate('This browser')}</h2>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          setError('')
          try {
            await session.setBrowserPush(user, !enabled)
            setEnabled(!enabled)
          } catch (e) {
            setError(e.message)
          } finally {
            setBusy(false)
          }
        }}
      >
        {translate(
          enabled ? 'Turn off browser alerts' : 'Enable browser alerts'
        )}
      </button>
      {error && <p role="alert">{translate(error)}</p>}
    </section>
  )
}

function Preferences({ page, data, save, busy }) {
  const c = page.copy
  const [offsets, setOffsets] = useState(
    data.find((row) => row.notification_type === 'contest.starting_soon')
      ?.options?.offsets_minutes ?? []
  )
  const labels = {
    all: c.enableNotifications,
    'contest.completed': c.resultsPushNotifications,
    'contest.starting_soon': c.startingSoonPushNotifications,
  }
  function submit(event) {
    event.preventDefault()
    const f = new FormData(event.currentTarget)
    return save(
      data.map((row) => ({
        ...row,
        enabled: f.has(row.notification_type),
        ...(row.notification_type === 'contest.starting_soon' && {
          options: { offsets_minutes: offsets },
        }),
      }))
    )
  }
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        <legend>{c.pushNotificationPreferences}</legend>
        <p>{c.pushMasterHelp}</p>
        {data.map((row) => (
          <label key={row.notification_type}>
            <input
              type="checkbox"
              name={row.notification_type}
              defaultChecked={row.enabled}
            />{' '}
            {labels[row.notification_type] || row.notification_type}
          </label>
        ))}
        <fieldset>
          <legend>{c.remindMeBeforeStart}</legend>
          {[10, 5, 1].map((n) => (
            <label key={n}>
              <input
                type="checkbox"
                name="offset"
                value={n}
                checked={offsets.includes(n)}
                onChange={(event) => {
                  if (event.target.checked)
                    setOffsets([...offsets, n].sort((a, b) => b - a))
                  else if (offsets.length > 1)
                    setOffsets(offsets.filter((x) => x !== n))
                }}
              />{' '}
              {c.minutesBeforeStart.replace('{{count}}', String(n))}
            </label>
          ))}
        </fieldset>
        <button className="button">{c.save}</button>
      </fieldset>
    </form>
  )
}

function MemberSettings({ page, session, user }) {
  const { translate } = useWebLanguage()
  const view = page.section
  const [load, setLoad] = useState(0),
    [formVersion, setFormVersion] = useState(0),
    [data, setData] = useState(null),
    [error, setError] = useState(null),
    [saved, setSaved] = useState(false),
    [busy, setBusy] = useState(false)
  const active = useRef(true),
    lock = useRef(false)
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])
  useEffect(() => {
    if (view === 'delete') return
    let current = true
    setData(null)
    setError(null)
    setSaved(false)
    session
      .settings(
        user,
        view === 'message'
          ? 'message/' + page.id
          : view === 'account'
            ? 'profile'
            : view
      )
      .then((result) => {
        if (current) setData(result)
      })
      .catch((err) => {
        if (current) setError(err)
      })
    return () => {
      current = false
    }
  }, [user, session, page.id, view, load])
  async function action(work) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setSaved(false)
    setError(null)
    try {
      await work()
      if (active.current) setSaved(true)
    } catch (e) {
      if (active.current) setError(e)
    } finally {
      lock.current = false
      if (active.current) setBusy(false)
    }
  }
  function save(fields) {
    return action(async () => {
      const values =
        view === 'region'
          ? {
              country_code: fields.country_code.toUpperCase(),
              language_code: fields.language_code.split('-')[0],
            }
          : fields
      const result = await session.settings(user, view, 'PUT', values)
      if (!active.current) return
      if (view === 'profile')
        window.dispatchEvent(new Event('fc-member-summary-changed'))
      if (view === 'region') {
        document.cookie =
          'fc_region=' +
          values.country_code +
          '; Path=/; Max-Age=31536000; SameSite=Lax'
        document.cookie =
          'fc_locale=' +
          encodeURIComponent(fields.language_code) +
          '; Path=/; Max-Age=31536000; SameSite=Lax'
        if (fields.language_code !== page.locale) {
          location.assign('/settings/region')
          return
        }
      }
      setData(view === 'rewards' ? { ...data, ...result } : result)
      setFormVersion((n) => n + 1)
    })
  }
  const submit = (event) => {
    event.preventDefault()
    return save(Object.fromEntries(new FormData(event.currentTarget)))
  }
  function close(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    if (!form.has('consent')) return
    action(async () => {
      await session.closeAccount(user, form.get('password'))
      location.replace('/')
    })
  }
  const c = page.copy
  return (
    <>
      {view === 'account' ? (
        <>
          <FanId id={data?.fan_id} />
          <SectionLinks page={page} sections={accountSections} />
          <nav className="settings-links">
            <a href="/activity/jury">{translate('Jury invitations and assignments')}</a>
            <a href="/settings/blocked">{translate('Blocked accounts')}</a>
          </nav>
          <button
            className="share"
            onClick={() =>
              action(async () => {
                await session.signOut()
                location.assign('/')
              })
            }
          >
            {c.logout}
          </button>
        </>
      ) : view === 'delete' ? (
        <form onSubmit={close}>
          <fieldset disabled={busy}>
            <p>{c.deleteAccountMessage}</p>
            {user.providerData?.some((p) => p.providerId === 'password') && (
              <label>
                {c.password}
                <input
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                />
              </label>
            )}
            <label>
              <input type="checkbox" name="consent" required />{' '}
              {c.deleteConsentMessage}
            </label>
            <button className="button">{c.deleteAccount}</button>
          </fieldset>
        </form>
      ) : !data ? (
        !error && <p role="status">{translate('Loading…')}</p>
      ) : view === 'profile' ? (
        <>
          <FanId id={data.fan_id} />
          <ProfileImages
            data={data}
            busy={busy}
            change={(kind, file) =>
              action(async () => {
                const result = await session.saveProfileImage(
                  user,
                  data.id,
                  kind,
                  file
                )
                if (active.current) {
                  setData(result)
                  if (kind === 'profile_pic')
                    window.dispatchEvent(new Event('fc-member-summary-changed'))
                }
              })
            }
          />
          <ProfileForm {...{ page, data, submit, busy }} />
        </>
      ) : view === 'region' ? (
        <RegionForm {...{ page, data, submit, busy }} />
      ) : view === 'rewards' ? (
        <RewardForm key={formVersion} {...{ page, data, submit, busy }} />
      ) : view === 'preferences' ? (
        <>
          <Preferences {...{ page, data, save, busy }} />
          <BrowserNotifications {...{ page, session, user }} />
        </>
      ) : view === 'inbox' ? (
        <>
          <a href={pageHref('/settings/notifications', page.offline)}>
            {page.names.preferences}
          </a>
          {data.length ? (
            <ul className="personal-rows">
              {data.map((row) => (
                <li key={row.id}>
                  <a href={'/notifications/' + row.id}>{row.title}</a>
                  {!row.read && <small>{translate('Unread')}</small>}
                  <EventTime value={row.date} />
                </li>
              ))}
            </ul>
          ) : (
            <p>{translate('Your inbox is empty.')}</p>
          )}
        </>
      ) : (
        <>
          <h2>{data.title}</h2>
          <EventTime value={data.date} />
          <p>{data.body}</p>
          {data.href && <a href={data.href}>{translate('Open update')}</a>}
          {!data.read && (
            <button
              className="share"
              disabled={busy}
              onClick={() =>
                action(async () => {
                  await session.settings(user, 'read', 'PUT', { id: data.id })
                  if (active.current) setData({ ...data, read: true })
                  window.dispatchEvent(new Event('fc-member-summary-changed'))
                })
              }
            >
              {translate('Mark as read')}
            </button>
          )}
        </>
      )}
      {saved && <p role="status">{c.updateSuccessful}</p>}
      {error && (
        <div role="alert">
          <p>
            {error.code?.startsWith('auth/')
              ? translate('Could not verify your sign-in. Please try again.')
              : translate(error.message)}
          </p>
          {error.status === 401 ? (
            <a href={accountHref('/login', page)}>{translate('Log in')}</a>
          ) : (
            !data &&
            view !== 'delete' && (
              <button onClick={() => setLoad((n) => n + 1)}>
                {translate('Retry')}
              </button>
            )
          )}
        </div>
      )}
    </>
  )
}

function SignedSettings({ page }) {
  const { translate } = useWebLanguage()
  const [auth, setAuth] = useState({ loading: !!page.firebase })
  useEffect(() => {
    let active = true,
      stop
    if (page.firebase)
      connect(page.firebase)
        .then((session) => {
          if (active)
            stop = session.authChanges((user) => {
              if (active) setAuth({ session, user })
            })
        })
        .catch(() => {
          if (active) setAuth({ error: true })
        })
    return () => {
      active = false
      stop?.()
    }
  }, [page.firebase])
  if (auth.user)
    return (
      <MemberSettings
        key={auth.user.uid + page.path}
        user={auth.user}
        session={auth.session}
        page={page}
      />
    )
  return (
    <>
      {auth.loading ? (
        <p role="status">{translate('Checking sign-in…')}</p>
      ) : (
        <p>
          {auth.error
            ? translate('Sign-in is temporarily unavailable.')
            : translate('Log in to manage your account.')}
        </p>
      )}
      <a className="button" href={accountHref('/login', page)}>{translate('Log in')}</a>
    </>
  )
}

export function SettingsPage({ page, member }) {
  const help = page.path.startsWith('/help')
  return (
    <>
      <main id="main" className="wrap settings-layout" tabIndex={-1}>
        <section className="panel settings-panel">
          {(member || help) && page.section !== (help ? 'help' : 'account') && (
            <a
              href={pageHref(
                help
                  ? '/help'
                  : page.section === 'message'
                    ? '/notifications'
                    : '/settings',
                page.offline
              )}
            >
              {
                page.names[
                  help
                    ? 'help'
                    : page.section === 'message'
                      ? 'inbox'
                      : 'account'
                ]
              }
            </a>
          )}
          <h1>{page.title}</h1>
          {help ? <Help page={page} /> : <SignedSettings page={page} />}
        </section>
        {!help && (
          <footer>
            <a href={pageHref('/help', page.offline)}>{page.names.help}</a>
          </footer>
        )}
      </main>
    </>
  )
}
