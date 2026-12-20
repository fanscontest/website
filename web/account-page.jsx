import { AccountLayout } from './account-layout'
import { useWebLanguage } from './web-language'
import React, { useEffect, useRef, useState } from 'react'
import { accountHref } from './account-nav'
import { onboardingStep } from './onboarding.mjs'
import { connect } from './space-membership'

function Policy({ title, sections }) {
  return (
    <details>
      <summary>{title}</summary>
      {Object.entries(sections).map(([key, value]) =>
        key.endsWith('Title') ? (
          <h3 key={key}>{value}</h3>
        ) : (
          <p key={key}>{value}</p>
        )
      )}
    </details>
  )
}

function Consent() {
  const { translate, native } = useWebLanguage()
  return (
    <>
      <Policy
        title={translate('Terms of service')}
        sections={native('static.terms')}
      />
      <Policy
        title={translate('Privacy policy')}
        sections={native('static.privacy')}
      />
      <label>
        <input type="checkbox" name="consent" required />{' '}
        {translate('I agree to the terms of service and privacy policy.')}
      </label>
    </>
  )
}

function friendlyError(err) {
  return (
    {
      'auth/email-already-in-use':
        'An account already uses this email. Log in or reset your password.',
      'auth/invalid-credential': 'Check your email and password and try again.',
      'auth/wrong-password': 'Check your email and password and try again.',
      'auth/weak-password': 'Choose a stronger password and try again.',
      'auth/too-many-requests': 'Too many attempts. Try again later.',
      'auth/popup-blocked': 'Allow the sign-in window and try again.',
      'auth/popup-closed-by-user': 'The sign-in window was closed.',
      'auth/unauthorized-domain':
        'This sign-in provider is unavailable on this site.',
      'auth/network-request-failed': 'Check your connection and try again.',
    }[err.code] ||
    (err.code ? 'Could not complete sign-in. Please try again.' : err.message)
  )
}

export function AccountPage({
  page,
  openSession = connect,
  navigate = (path) => location.assign(path),
}) {
  const { translate, native, locale } = useWebLanguage()
  const [region, setRegion] = useState(page.region || '')
  const [language, setLanguage] = useState(locale.split('-')[0])
  const reset = page.path === '/reset-password',
    signup = page.path === '/signup'
  const [session, setSession] = useState(null),
    [user, setUser] = useState(null)
  const [step, setStep] = useState('credentials'),
    [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState('')
  const acceptedEmail = useRef(null)
  const finish = async (api, member, next) => {
    const revision = epoch.current
    if (next === '/home') {
      try {
        if (!localStorage.getItem('fc_first_space_seen')) {
          const owned = await api.community(member, 'owned')
          if (revision !== epoch.current) return
          if (owned.rows.length === 0 && !owned.next) {
            localStorage.setItem('fc_first_space_seen', '1')
            setStep('first-space')
            return
          }
        }
      } catch {
        /* The invitation is optional. */
      }
    }
    if (revision === epoch.current) currentNavigate.current(next)
  }
  const proceed = useRef(false),
    locked = useRef(false),
    epoch = useRef(0)
  const destination = page.next && page.next !== '/' ? page.next : '/home'
  const currentNavigate = useRef(navigate)
  currentNavigate.current = navigate
  const [reload, setReload] = useState(0)
  useEffect(() => {
    if (!page.firebase) return
    let active = true,
      stop
    setReady(false)
    openSession(page.firebase)
      .then((api) => {
        if (!active) return
        setSession(api)
        stop = api.authChanges(async (account) => {
          const revision = ++epoch.current
          setUser(account)
          setMessage('')
          setError('')
          if (!account || reset) {
            setStep('credentials')
            setReady(true)
            return
          }
          setStep('loading')
          setReady(false)
          try {
            const profile = await api.account(account, 'status')
            if (!active || revision !== epoch.current) return
            setRegion(profile.country || page.region || '')
            setLanguage(profile.language || locale.split('-')[0])
            const next = onboardingStep(profile, account)
            if (next === 'signed') {
              if (proceed.current && profile.language)
                document.cookie =
                  'fc_locale=' +
                  encodeURIComponent(profile.language) +
                  '; Path=/; Max-Age=31536000; SameSite=Lax'
              setStep('signed')
              if (proceed.current) await finish(api, account, destination)
            } else setStep(next)
          } catch (err) {
            if (!active || revision !== epoch.current) return
            if ([401, 404].includes(err.status)) setStep('profile')
            else {
              setStep('retry')
              setError(friendlyError(err))
            }
          } finally {
            if (active && revision === epoch.current) setReady(true)
          }
        })
      })
      .catch(() => {
        if (active) {
          setStep('retry')
          setError('Sign-in is temporarily unavailable.')
        }
      })
    return () => {
      active = false
      epoch.current++
      stop?.()
    }
  }, [
    page.firebase,
    openSession,
    reset,
    reload,
    destination,
    page.region,
    locale,
  ])

  async function run(work) {
    if (locked.current || !session) return
    locked.current = true
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await work()
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      locked.current = false
      setBusy(false)
    }
  }
  function submit(event) {
    const revision = epoch.current
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    run(async () => {
      if (step === 'profile') {
        const provider = user.providerData?.[0]?.providerId?.split('.')[0]
        const profile = await session.account(user, 'register', {
          name: fields.get('name'),
          country: String(fields.get('country')).toUpperCase(),
          consent:
            fields.has('consent') ||
            acceptedEmail.current === user?.email?.toLowerCase(),
          provider,
          language,
        })
        if (revision !== epoch.current) return
        setRegion(
          profile.country || String(fields.get('country')).toUpperCase()
        )
        const next = onboardingStep(profile, user)
        if (next === 'signed') return finish(session, user, destination)
        setStep(next)
        if (next !== 'verify') return
        await session.account(user, 'resend')
        setMessage('Check your email for your verification code.')
      } else if (step === 'verify') {
        const profile = await session.account(user, 'verify', {
          code: fields.get('code'),
        })
        if (revision !== epoch.current) return
        const next = onboardingStep(profile, user)
        if (next === 'signed') await finish(session, user, destination)
        else if (next === 'verify')
          setError('Your email is awaiting verification.')
        else setStep(next)
      } else if (step === 'region' || step === 'disclaimer') {
        const profile = await session.account(
          user,
          step,
          step === 'region' ? { country: region, language } : {}
        )
        if (revision !== epoch.current) return
        const next = onboardingStep(profile, user)
        if (next === 'signed') {
          if (profile.country)
            document.cookie =
              'fc_region=' +
              profile.country +
              '; Path=/; Max-Age=31536000; SameSite=Lax'
          await finish(session, user, destination)
        } else setStep(next)
      } else if (reset) {
        try {
          await session.reset(fields.get('email'), destination)
        } catch (err) {
          if (err.code !== 'auth/user-not-found') throw err
        }
        setStep('sent')
      } else {
        proceed.current = true
        if (signup) {
          if (!fields.has('consent'))
            throw Error(
              'Please accept the terms of service and privacy policy to create your account.'
            )
          acceptedEmail.current = String(fields.get('email'))
            .trim()
            .toLowerCase()
        }
        const method = signup ? 'signup' : 'login'
        await session[method](fields.get('email'), fields.get('password'))
      }
    })
  }
  const title =
    {
      profile: 'Finish creating your account',
      verify: 'Verify your email',
      'first-space': 'Create your first Space',
      region: 'Choose your primary region',
      disclaimer: native('onboarding.rewardsTitle'),
      signed: 'Your account',
      sent: 'Check your email',
    }[step] || page.title
  const disabled = busy || !ready || !session
  return (
    <>
      <AccountLayout page={page}>
        <section className="panel account-panel">
          <h1>{translate(title)}</h1>
          {step === 'credentials' && (
            <form onSubmit={submit}>
              <label>
                {translate('Email')}
                <input
                  type="email"
                  name="email"
                  autoComplete="username"
                  required
                />
              </label>
              {!reset && (
                <label>
                  {translate('Password')}
                  <input
                    type="password"
                    name="password"
                    autoComplete={signup ? 'new-password' : 'current-password'}
                    minLength={signup ? 6 : undefined}
                    required
                  />
                </label>
              )}
              {signup && <Consent />}
              <button className="button" disabled={disabled}>
                {reset
                  ? translate('Send reset email')
                  : signup
                    ? translate('Create account')
                    : translate('Log in')}
              </button>
            </form>
          )}
          {step === 'credentials' &&
            !reset &&
            page.providers?.map((provider) => (
              <button
                key={provider}
                disabled={disabled}
                className="share"
                onClick={() =>
                  run(async () => {
                    proceed.current = true
                    await session.social(provider)
                  })
                }
              >
                {translate('Continue with')}{' '}
                {provider === 'apple' ? 'Apple' : 'Google'}
              </button>
            ))}
          {step === 'profile' && (
            <form onSubmit={submit}>
              <p>{translate('Choose the name fans will see in your Space.')}</p>
              <label>
                {translate('Display name')}
                <input
                  name="name"
                  defaultValue={user?.displayName || ''}
                  maxLength={100}
                  required
                />
              </label>
              <label>
                {translate('Country')}
                {page.countries?.length ? (
                  <select name="country" defaultValue={region} required>
                    <option disabled value="">
                      {translate('Select your country')}
                    </option>
                    {page.countries.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    name="country"
                    placeholder={translate('Two-letter country code')}
                    pattern="[A-Za-z]{2}"
                    maxLength={2}
                    required
                  />
                )}
              </label>
              {acceptedEmail.current !== user?.email?.toLowerCase() && (
                <Consent />
              )}
              <button disabled={disabled} className="button">
                {translate('Continue')}
              </button>
            </form>
          )}
          {step === 'verify' && (
            <>
              <p>
                {translate('Enter the code from the FansContest email sent to')}{' '}
                {user?.email}
                {translate(', or request a new one.')}
              </p>
              <form onSubmit={submit}>
                <label>
                  {translate('Verification code')}
                  <input
                    name="code"
                    autoComplete="one-time-code"
                    maxLength={32}
                    required
                  />
                </label>
                <button className="button" disabled={disabled}>
                  {translate('Verify email')}
                </button>
              </form>
              <button
                className="share"
                disabled={disabled}
                onClick={() =>
                  run(async () => {
                    await session.account(user, 'resend')
                    setMessage('Check your email for a new code.')
                  })
                }
              >
                {translate('Send a new code')}
              </button>
            </>
          )}
          {step === 'region' && (
            <form onSubmit={submit}>
              <p>
                {translate(
                  'Choose the region whose contests you want to see most often.'
                )}
              </p>
              <label>
                {translate('Primary region')}
                {page.countries?.length ? (
                  <select
                    required
                    name="country"
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                  >
                    <option value="">{translate('Select your country')}</option>
                    {page.countries.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    required
                    name="country"
                    pattern="[A-Z]{2}"
                    maxLength={2}
                    value={region}
                    onChange={(e) => setRegion(e.target.value.toUpperCase())}
                  />
                )}
              </label>
              <button className="button" disabled={disabled}>
                {translate('Continue')}
              </button>
            </form>
          )}
          {step === 'disclaimer' && (
            <form onSubmit={submit}>
              {native('static.company.summary')
                .split(/\n+/)
                .map((line) => (
                  <p key={line}>{line}</p>
                ))}
              <button className="button" disabled={disabled}>
                {native('common.iAccept')}
              </button>
            </form>
          )}
          {step === 'first-space' && (
            <>
              <p>
                {translate(
                  'Host contests in your Space. Invite your loved ones, fans, or brand community.'
                )}
              </p>
              <a className="button" href="/spaces/new">
                {translate('Create a Space')}
              </a>
              <a href={destination}>{translate('Skip for now')}</a>
            </>
          )}
          {step === 'signed' && (
            <>
              <p>
                {translate('Signed in as')} {user?.email}.
              </p>
              <a href={destination}>{translate('Continue to FansContest')}</a>
            </>
          )}
          {step === 'sent' && (
            <p>
              {translate(
                'If an account uses that email, you’ll receive a password reset link.'
              )}
            </p>
          )}
          {user && !reset && (
            <button
              className="share"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  proceed.current = false
                  await session.signOut()
                })
              }
            >
              {translate('Sign out')}
            </button>
          )}
          {step === 'retry' && (
            <button onClick={() => setReload((n) => n + 1)}>
              {translate('Try again')}
            </button>
          )}
          {error && <p role="alert">{translate(error)}</p>}
          {message && <p role="status">{translate(message)}</p>}
          {!page.firebase && (
            <p role="status">
              {translate(
                'Account access is available on the live site. This preview uses sample data.'
              )}
            </p>
          )}
          {(!user || reset) && (
            <nav aria-label={translate('Account options')}>
              {!signup && (
                <a href={accountHref('/signup', page)}>
                  {translate('Sign up')}
                </a>
              )}
              {(signup || reset) && (
                <a href={accountHref('/login', page)}>{translate('Log in')}</a>
              )}
              {!reset && (
                <a href={accountHref('/reset-password', page)}>
                  {translate('Forgot password?')}
                </a>
              )}
            </nav>
          )}
        </section>
      </AccountLayout>
    </>
  )
}
