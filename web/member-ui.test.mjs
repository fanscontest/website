import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { build } from 'esbuild'
import { JSDOM, VirtualConsole } from 'jsdom'
import { setTimeout as delay } from 'node:timers/promises'

// Exercise the browser UI with the Firebase boundary substituted. Real
// credentials and a mutation on a shared staging Space are unnecessary here.
test('guest signs in, chooses to join, returns via Your Spaces, and signs out', async () => {
  const { outputFiles } = await build({
    stdin: {
      contents: `
      import React from 'react'
      import {createRoot} from 'react-dom/client'
      import {SpaceMembership} from './space-membership'
      import {MySpaces} from './my-spaces'
      const root = createRoot(document.getElementById('app'))
      const props = {config: {}, openSession: async () => window.api}
      window.show = home => root.render(home ? <MySpaces {...props}/> :
        <SpaceMembership {...props} space={{id:'music', name:'Music Club'}}/>)
    `,
      resolveDir: process.cwd(),
      loader: 'jsx',
    },
    bundle: true,
    write: false,
    define: { 'process.env.NODE_ENV': '"production"' },
  })
  const errors = []
  const console = new VirtualConsole()
  console.on('jsdomError', (err) => errors.push(err.message))
  const dom = new JSDOM('<main id="app"></main>', {
    url: 'https://example.test/channel/music',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
    virtualConsole: console,
  })
  const { window } = dom
  const doc = window.document
  let user = null,
    listener,
    status = 'none',
    joins = 0
  window.api = {
    subscribe(fn) {
      listener = fn
      fn(user)
      return () => {
        listener = null
      }
    },
    async signIn(email, password) {
      assert.equal(email, 'fan@example.test')
      assert.equal(password, 'sample')
      user = { uid: 'fixture' }
      listener(user)
    },
    async spaceContext() {
      return { owner: false, status }
    },
    async membership(account, id, method) {
      assert.equal(account, user)
      assert.equal(id, 'music')
      if (method === 'POST') {
        joins++
        status = 'approved'
      }
      if (method === 'DELETE') status = 'none'
      return status
    },
    async mySpaces() {
      return { spaces: [{ id: 'music', name: 'Music Club' }], next: null }
    },
    async signOut() {
      user = null
      listener(null)
    },
  }
  const wait = async (fn) => {
    for (let i = 0; i < 100; i++) {
      const result = fn()
      if (result) return result
      await delay(10)
    }
    assert.fail('Timed out waiting for UI: ' + doc.body.textContent)
  }
  const button = (label) =>
    wait(() =>
      [...doc.querySelectorAll('button')].find((el) => el.textContent === label)
    )
  try {
    window.eval(outputFiles[0].text)
    window.show(false)
    ;(await button('Sign in to join')).click()
    const form = await wait(() => doc.querySelector('form'))
    form.elements.email.value = 'fan@example.test'
    form.elements.password.value = 'sample'
    form.dispatchEvent(
      new window.Event('submit', { bubbles: true, cancelable: true })
    )
    const join = await button('Join Space')
    assert.equal(joins, 0)
    join.click()
    await wait(() => doc.body.textContent.includes('You’re a member'))
    window.show(true)
    const back = await wait(() => doc.querySelector('a[href="/channel/music"]'))
    assert.equal(back.textContent, 'Music Club')
    window.show(false)
    await wait(() => doc.body.textContent.includes('You’re a member'))
    ;(await button('Leave space')).click()
    await button('Join Space')
    ;(await button('Sign out')).click()
    await button('Sign in to join')
    assert.equal(joins, 1)
    assert.deepEqual(errors, [])
  } finally {
    dom.window.close()
  }
})

test('member retries identical picks after reloading, then sees their receipt and graded result', async () => {
  const { outputFiles } = await build({
    stdin: {
      contents: `
      import React from 'react'
      import {createRoot} from 'react-dom/client'
      import {PredictionEntry} from './prediction-entry'
      const root=createRoot(document.getElementById('app'))
      const page={firebase:{},contest:{state:'started'},contestId:'p'}
      const connect=async()=>window.api
      window.show=on=>root.render(on?<PredictionEntry page={page} openSession={connect}/>:null)
    `,
      resolveDir: process.cwd(),
      loader: 'jsx',
    },
    bundle: true,
    write: false,
    define: { 'process.env.NODE_ENV': '"production"' },
  })
  const dom = new JSDOM('<main id="app"></main>', {
    url: 'https://example.test/contest/p',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  })
  const { window } = dom,
    doc = window.document
  // JSDOM supplies getRandomValues but omits the secure-context UUID API.
  window.crypto.randomUUID = randomUUID
  const sends = []
  let user = { uid: 'first' },
    notify
  window.api = {
    subscribe(fn) {
      notify = fn
      fn(user)
      return () => {
        notify = null
      }
    },
    async prediction(account, id, action, entry, key) {
      assert.equal(account.uid, user.uid)
      assert.equal(id, 'p')
      if (action === 'slip')
        return {
          items: [
            {
              id: 'item',
              eventName: 'Awards',
              label: 'Winner?',
              doubleUp: false,
              options: [{ text: 'A', points: 4 }],
            },
          ],
          groups: [],
        }
      if (action === 'result') return { number: 4, score: 4, rank: 1 }
      sends.push({ body: JSON.stringify(entry), key })
      if (sends.length === 1) throw Error('Connection lost')
      return { number: 4 }
    },
  }
  async function wait(fn) {
    for (let i = 0; i < 100; i++) {
      const value = fn()
      if (value) return value
      await delay(10)
    }
    assert.fail(doc.body.textContent)
  }
  const button = (label) =>
    wait(() =>
      [...doc.querySelectorAll('button')].find((el) => el.textContent === label)
    )
  try {
    window.eval(outputFiles[0].text)
    window.show(true)
    ;(await wait(() => doc.querySelector('input[type=radio]'))).click()
    ;(await button('Submit predictions')).click()
    await wait(() => doc.body.textContent.includes('Connection lost'))
    window.show(false)
    await wait(() => !doc.querySelector('.prediction-entry'))
    window.show(true)
    ;(await button('Retry original submission')).click()
    await wait(() => doc.body.textContent.includes('Entry #4'))
    assert.deepEqual(sends[0], sends[1])
    assert.ok(sends[0].key)
    ;(await button('Check my result')).click()
    await wait(() =>
      doc.body.textContent.includes('You scored 4 points · Rank #1')
    )
    user = { uid: 'second' }
    notify(user)
    await button('Submit predictions')
    assert.doesNotMatch(doc.body.textContent, /Entry #4|You scored/)
    assert.equal(sends.length, 2)
  } finally {
    dom.window.close()
  }
})

test('a member enrolls, withdraws, swaps a code and sees the final group outcome on web', async () => {
  const { outputFiles } = await build({
    stdin: {
      contents: `
    import React from 'react'
    import {createRoot} from 'react-dom/client'
    import {CheckInEntry} from './checkin-entry'
    const root=createRoot(document.querySelector('main'))
    root.render(<CheckInEntry page={{contestId:'day',firebase:{},spaceHref:'/channel/club'}} openSession={async()=>window.api}/>)
  `,
      resolveDir: process.cwd(),
      loader: 'jsx',
    },
    bundle: true,
    write: false,
    define: { 'process.env.NODE_ENV': '"production"' },
  })
  const dom = new JSDOM('<main></main>', {
    url: 'https://example.test/contest/day',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  })
  const win = dom.window,
    doc = win.document,
    writes = []
  win.crypto.randomUUID = randomUUID
  let status = {
    state: 'created',
    status: 'not_enrolled',
    enrollmentOpen: true,
    closes: new Date(Date.now() + 100000).toISOString(),
    eligible: true,
  }
  let revoked = false
  win.api = {
    subscribe(fn) {
      fn({ uid: 'fan' })
      return () => {}
    },
    async checkIn(user, id, action, method = 'GET', fields, token) {
      assert.equal(id, 'day')
      if (revoked) throw Object.assign(Error('Access denied'), { status: 403 })
      if (action === 'status') return status
      writes.push([action, method, fields?.key])
      if (action === 'enrollment') {
        status = {
          ...status,
          status: method === 'DELETE' ? 'not_enrolled' : 'enrolled',
        }
        return {}
      }
      assert.ok(token)
      if (fields.key !== '024')
        throw Object.assign(Error('Code did not match'), { status: 422 })
      return { number: 12 }
    },
  }
  async function until(fn) {
    for (let i = 0; i < 100; i++) {
      const found = fn()
      if (found) return found
      await delay(10)
    }
    assert.fail(doc.body.textContent)
  }
  const button = (label) =>
    until(() =>
      [...doc.querySelectorAll('button')].find(
        (b) => b.textContent === label && !b.disabled
      )
    )
  const refresh = () => doc.dispatchEvent(new win.Event('visibilitychange'))
  try {
    win.eval(outputFiles[0].text)
    ;(await button('Enroll')).click()
    ;(await button('Withdraw enrollment')).click()
    ;(await button('Enroll')).click()
    await button('Withdraw enrollment')
    status = {
      state: 'started',
      status: 'assigned',
      number: 2,
      key: '013',
      members: [{ own: true, checkedIn: false }],
      canSubmit: true,
    }
    refresh()
    let input = await until(() => doc.querySelector('input[name=key]'))
    revoked = true
    refresh()
    await until(() => doc.body.textContent.includes('Access denied'))
    assert.doesNotMatch(doc.body.textContent, /013/)
    revoked = false
    ;(await button('Try again')).click()
    input = await until(() => doc.querySelector('input[name=key]'))
    input.value = '111'
    ;(await button('Submit code')).click()
    await until(() => doc.body.textContent.includes('Code did not match'))
    input.value = '024'
    ;(await button('Submit code')).click()
    await until(() => doc.body.textContent.includes('Entry #12'))
    status = {
      ...status,
      state: 'completed',
      canSubmit: false,
      confirmed: true,
      won: true,
    }
    refresh()
    await until(() => doc.body.textContent.includes('You won!'))
    assert.deepEqual(writes, [
      ['enrollment', 'POST', undefined],
      ['enrollment', 'DELETE', undefined],
      ['enrollment', 'POST', undefined],
      ['submit', 'POST', '111'],
      ['submit', 'POST', '024'],
    ])
  } finally {
    dom.window.close()
  }
})

test('a new fan creates a member profile, verifies, and returns to their Space; login resumes after refresh', async () => {
  const { outputFiles } = await build({
    stdin: {
      contents: `
    import React from 'react'
    import {createRoot} from 'react-dom/client'
    import {AccountPage} from './account-page'
    const root=createRoot(document.querySelector('main'))
    const config={},connect=async()=>window.api
    window.show=path=>root.render(<AccountPage key={path} page={{path,kind:'account',title:path==='/login'?'Log in':'Sign up',firebase:config,next:'/channel/music',canonical:'https://example.test'+path,countries:[{code:'NG',name:'Nigeria'}]}} openSession={connect} navigate={path=>window.destination=path}/>)
  `,
      resolveDir: process.cwd(),
      loader: 'jsx',
    },
    bundle: true,
    write: false,
    define: { 'process.env.NODE_ENV': '"production"' },
  })
  const dom = new JSDOM('<main/>', {
    url: 'https://example.test',
    runScripts: 'outside-only',
  })
  const win = dom.window,
    doc = win.document,
    fan = { uid: '1', email: 'fan@example.test' }
  let user = null,
    profile = null,
    notify,
    sent = 0
  win.api = {
    authChanges(fn) {
      notify = fn
      fn(user)
      return () => {}
    },
    login: async (email, password) => {
      assert.equal(email, fan.email)
      assert.equal(password, 'pass1234')
      user = fan
      notify(user)
    },
    reset: async (email, next) => {
      assert.equal(email, fan.email)
      assert.equal(next, '/channel/music')
    },
    signup: async (email, password) => {
      assert.equal(email, fan.email)
      assert.equal(password, 'pass1234')
      user = fan
      notify(user)
    },
    async account(who, action, fields) {
      assert.equal(who.uid, '1')
      if (action === 'register') {
        assert.equal(fields.consent, true)
        assert.equal(fields.country, 'NG')
        profile = { verified: false }
      }
      if (action === 'resend') sent++
      if (action === 'verify') {
        if (fields.code !== 'ABC012') throw Error('Code mismatch')
        profile = { verified: true }
      }
      if (action === 'region') profile = {...profile, countryConfirmed:true}
      if (action === 'disclaimer') profile = {...profile, disclaimerAccepted:true}
      if (!profile) throw Object.assign(Error('Unregistered'), { status: 401 })
      return profile
    },
  }
  const until = async (fn) => {
    for (let i = 0; i < 100; i++) {
      const value = fn()
      if (value) return value
      await delay(10)
    }
    assert.fail(doc.body.textContent)
  }
  const input = (name) => doc.querySelector('[name="' + name + '"]')
  const submit = () =>
    doc
      .querySelector('form')
      .dispatchEvent(
        new win.Event('submit', { bubbles: true, cancelable: true })
      )
  try {
    win.eval(outputFiles[0].text)
    win.show('/signup')
    await until(
      () => input('email') && !doc.querySelector('form button').disabled
    )
    input('email').value = fan.email
    input('password').value = 'pass1234'
    input('consent').checked = true
    submit()
    await until(() => input('name'))
    input('name').value = 'Ada'
    input('country').value = 'NG'
    submit()
    await until(() => input('code'))
    assert.equal(sent, 1)
    const previousForm = input('code').form
    win.show('/login')
    await until(() => !previousForm.isConnected)
    await until(
      () =>
        doc.querySelector('h1')?.textContent === 'Verify your email' &&
        !doc.querySelector('form button').disabled
    )
    input('code').value = 'bad'
    submit()
    await until(() => doc.body.textContent.includes('Code mismatch'))
    input('code').value = 'ABC012'
    submit()
    await until(() => doc.querySelector('h1')?.textContent === 'Choose your primary region')
    submit()
    await until(() => doc.querySelector('h1')?.textContent === 'How rewards work')
    submit()
    await until(() => win.destination === '/channel/music')
    assert.equal(sent, 1)
    user = null
    win.destination = null
    win.show('/reset-password')
    await until(
      () => input('email') && !doc.querySelector('form button').disabled
    )
    input('email').value = fan.email
    submit()
    await until(() =>
      doc.body.textContent.includes('receive a password reset link')
    )
    win.show('/login')
    await until(
      () => input('password') && !doc.querySelector('form button').disabled
    )
    input('email').value = fan.email
    input('password').value = 'pass1234'
    submit()
    await until(() => win.destination === '/channel/music')
  } finally {
    dom.window.close()
  }
})

test('closure verifies the signed-in user before tenant deletion and resumes after a Firebase failure', async () => {
  const { runInNewContext } = await import('node:vm')
  const { outputFiles } = await build({
    entryPoints: ['member-api.mjs'],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    external: ['firebase/*'],
    write: false,
  })
  const user = {
    uid: 'fixture',
    email: 'fan@example.test',
    providerData: [{ providerId: 'password' }],
    getIdToken: async () => 'fixture-token',
  }
  const calls = []
  const records = new Map()
  const testModule = { exports: {} }
  let deleteAttempts = 0
  runInNewContext(outputFiles[0].text, {
    module: testModule,
    require(name) {
      if (name === 'firebase/app') return { initializeApp: () => ({}) }
      assert.equal(name, 'firebase/auth')
      return {
        getAuth: () => ({ currentUser: user }),
        EmailAuthProvider: {
          credential: (email, password) => ({ email, password }),
        },
        async reauthenticateWithCredential(account, credential) {
          assert.equal(account, user)
          assert.equal(credential.email, user.email)
          calls.push('verify')
          if (credential.password !== 'fixture')
            throw Error('verification failed')
        },
        async deleteUser(account) {
          assert.equal(account, user)
          calls.push('firebase')
          if (++deleteAttempts === 1) throw Error('unavailable')
        },
      }
    },
    async fetch(url, options) {
      assert.equal(url, '/member/settings/delete')
      assert.equal(options.method, 'POST')
      assert.equal(options.headers.Authorization, 'Bearer fixture-token')
      assert.deepEqual(JSON.parse(options.body), { consent: true })
      calls.push('tenant')
      return Response.json({})
    },
    sessionStorage: {
      getItem: (key) => records.get(key),
      setItem: (key, value) => records.set(key, value),
      removeItem: (key) => records.delete(key),
    },
  })
  const session = testModule.exports.memberSession({})
  await assert.rejects(
    session.closeAccount({ ...user, uid: 'other' }, 'fixture'),
    /Sign in again/
  )
  await assert.rejects(
    session.closeAccount(user, 'invalid'),
    /verification failed/
  )
  assert.deepEqual(calls, ['verify'])
  await assert.rejects(
    session.closeAccount(user, 'fixture'),
    /finish removing your sign-in/
  )
  await session.closeAccount(user, 'fixture')
  assert.deepEqual(calls, [
    'verify',
    'verify',
    'tenant',
    'firebase',
    'verify',
    'firebase',
  ])
  assert.equal(records.size, 0)
})

test('account controls use the current member and a late feed response cannot outlive sign-out', async () => {
  const bundle = await build({
    stdin: {
      contents: `
      import React from 'react'
      import {createRoot} from 'react-dom/client'
      import {SettingsPage} from './settings-page'
      import {useMemberFeed} from './member-feed'
      import {WebLanguageProvider} from './web-language'
      const config = {}, root = createRoot(document.getElementById('app'))
      const page = { firebase: config, path:'/settings/profile', section:'profile', title:'Profile',
        canonical: location.href, names:{account:'Account'}, copy:{save:'Save'}, locale:'de',
        language:{messages:{'Copy Fan ID':'Fan-ID kopieren','Profile photo':'Profilfoto','Header image':'Titelbild'}} }
      function Feed() { const feed = useMemberFeed(config, '', 6)
        return <output>{feed ? (feed.loading ? 'Loading' : feed.rows.map(r=>r.title).join(',')) : 'Public feed'}</output> }
      root.render(<WebLanguageProvider page={page}><SettingsPage page={page}/><Feed/></WebLanguageProvider>)
    `,
      resolveDir: process.cwd(),
      loader: 'jsx',
    },
    bundle: true,
    write: false,
    define: { 'process.env.NODE_ENV': '"production"' },
    plugins: [
      {
        name: 'member-session',
        setup(builder) {
          builder.onResolve({ filter: /^\.\/space-membership$/ }, () => ({
            namespace: 'mock',
            path: 'member',
          }))
          builder.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({
            contents: 'export const connect = async () => window.session',
          }))
        },
      },
    ],
  })
  const dom = new JSDOM('<div id="app"></div>', {
    url: 'https://example.test/settings/profile',
    runScripts: 'outside-only',
  })
  const w = dom.window,
    d = w.document,
    listeners = new Set()
  const fan = { uid: 'first' }
  const profile = {
    id: 'member',
    fan_id: '012345',
    display_name: 'First fan',
    profile_pic: '',
    header_image_url: '',
  }
  let pending, copied
  const uploads = []
  w.navigator.clipboard = {
    writeText: async (text) => {
      copied = text
    },
  }
  w.session = {
    authChanges(fn) {
      listeners.add(fn)
      fn(fan)
      return () => listeners.delete(fn)
    },
    async settings() {
      return profile
    },
    async saveProfileImage(user, id, kind, file) {
      uploads.push([user.uid, id, kind, file.name])
      return { ...profile, [kind]: 'https://example.test/uploaded.png' }
    },
    feed(user) {
      return user.uid === fan.uid
        ? Promise.resolve({ rows: [{ title: 'Members only' }] })
        : new Promise((r) => {
            pending = r
          })
    },
  }
  async function until(fn) {
    for (let i = 0; i < 150; i++) {
      if (fn()) return
      await delay(10)
    }
    assert.fail(d.body.textContent)
  }
  try {
    w.eval(bundle.outputFiles[0].text)
    await until(
      () =>
        d.body.textContent.includes('012345') &&
        d.querySelector('output')?.textContent === 'Members only'
    )
    const copy = [...d.querySelectorAll('button')].find(
      (b) => b.textContent === 'Fan-ID kopieren'
    )
    assert.ok(copy)
    copy.click()
    await until(() => copied === '012345')
    const header = [...d.querySelectorAll('label')]
      .find((l) => l.textContent.includes('Titelbild'))
      .querySelector('input')
    Object.defineProperty(header, 'files', {
      value: [new w.File(['img'], 'cover.png', { type: 'image/png' })],
    })
    header.dispatchEvent(new w.Event('change', { bubbles: true }))
    await until(() =>
      d.querySelector('img[src="https://example.test/uploaded.png"]')
    )
    assert.deepEqual(uploads, [
      ['first', 'member', 'header_image_url', 'cover.png'],
    ])
    for (const notify of listeners) notify({ uid: 'second' })
    await until(() => !!pending)
    for (const notify of listeners) notify(null)
    pending({ rows: [{ title: 'Private stale response' }] })
    await until(() => d.querySelector('output')?.textContent === 'Public feed')
    assert.ok(!d.body.textContent.includes('012345'))
    assert.ok(!d.body.textContent.includes('Private stale response'))
  } finally {
    w.close()
  }
})

test('an accepted Creative entry stays submitted while the participation read catches up', async () => {
  const { outputFiles } = await build({
    stdin: {
      contents: `
        import React from 'react'
        import {createRoot} from 'react-dom/client'
        import {CreativeEntry} from './creative-entry'
        createRoot(document.querySelector('main')).render(
          <CreativeEntry page={{contestId:'art',firebase:{}}} openSession={async()=>window.api}/>
        )
      `,
      resolveDir: process.cwd(),
      loader: 'jsx',
    },
    bundle: true,
    write: false,
    define: { 'process.env.NODE_ENV': '"production"' },
  })
  const dom = new JSDOM('<main></main>', {
    url: 'https://example.test/contest/art',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  })
  const win = dom.window,
    doc = win.document
  let accepted = false,
    own = false,
    readsAfterSubmit = 0,
    submissions = 0
  win.crypto.randomUUID = randomUUID
  win.confirm = () => true
  win.api = {
    subscribe(fn) {
      fn({ uid: 'fan' })
      return () => {}
    },
    async uploadEntry() {
      return 'https://example.test/photo.png'
    },
    async creative(user, id, action, method) {
      assert.equal(user.uid, 'fan')
      assert.equal(id, 'art')
      assert.equal(action, 'entry')
      if (method === 'POST') {
        submissions++
        accepted = true
        return { number: 7 }
      }
      if (method === 'DELETE') {
        own = accepted = false
        return {}
      }
      if (accepted) readsAfterSubmit++
      return { own, eligible: true, open: true, actor: 'fan' }
    },
  }
  async function waitFor(fn) {
    for (let i = 0; i < 250; i++) {
      const value = fn()
      if (value) return value
      await delay(20)
    }
    assert.fail(doc.body.textContent)
  }
  const input = () => doc.querySelector('input[type=file]')
  const withdraw = () =>
    [...doc.querySelectorAll('button')].find(
      (b) => b.textContent === 'Withdraw entry'
    )
  try {
    win.eval(outputFiles[0].text)
    const field = await waitFor(input)
    Object.defineProperty(field, 'files', {
      value: [new win.File(['a'], 'a.png', { type: 'image/png' })],
    })
    field.dispatchEvent(new win.Event('change', { bubbles: true }))
    const submit = await waitFor(() =>
      doc.querySelector('form button:not(:disabled)')
    )
    submit.form.dispatchEvent(
      new win.Event('submit', { bubbles: true, cancelable: true })
    )
    await waitFor(
      () =>
        readsAfterSubmit > 0 &&
        doc.body.textContent.includes('Entry submitted · #7')
    )
    assert.match(doc.body.textContent, /Your entry has been submitted/)
    assert.equal(input(), null)
    assert.equal(withdraw(), undefined)
    own = true
    ;(await waitFor(withdraw)).click()
    await waitFor(input)
    assert.match(doc.body.textContent, /Entry withdrawn/)
    assert.equal(submissions, 1)
  } finally {
    win.close()
  }
})
