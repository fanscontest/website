import { initializeApp } from 'firebase/app'
import {
  createUserWithEmailAndPassword,
  deleteUser,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  EmailAuthProvider,
  sendPasswordResetEmail,
  GoogleAuthProvider,
  OAuthProvider,
  signInWithPopup,
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth'

import { onboardingStep } from './onboarding.mjs'

let auth
export function memberSession(config) {
  auth ??= getAuth(initializeApp(config))
  async function uploadImage(user, path, file) {
    if (auth.currentUser?.uid !== user.uid)
      throw Error('Sign in again to upload an image.')
    if (!config.storageBucket)
      throw Error('Image uploads are unavailable on this web server.')
    if (!['image/jpeg', 'image/webp', 'image/png'].includes(file.type))
      throw Error('Choose a JPEG, PNG or WebP image.')
    const { getStorage, ref, uploadBytes, getDownloadURL } = await import(
      'firebase/storage'
    )
    const target = ref(getStorage(auth.app), path)
    const uploaded = await uploadBytes(target, file, { contentType: file.type })
    return getDownloadURL(uploaded.ref)
  }
  async function disableBrowserPush() {
    const { deleteToken, getMessaging } = await import('firebase/messaging')
    await deleteToken(getMessaging(auth.app))
    localStorage.removeItem('fc_browser_push_member')
  }
  async function revokeBrowserPush() {
    try {
      if (!globalThis.localStorage?.getItem('fc_browser_push_member')) return
    } catch {
      return
    }
    try {
      await disableBrowserPush()
    } catch {
      const registration = await navigator.serviceWorker?.getRegistration(
        '/fc-notifications.js'
      )
      if (registration?.active?.scriptURL.endsWith('/fc-notifications.js'))
        await registration.unregister()
      localStorage.removeItem('fc_browser_push_member')
    }
  }
  return {
    async setBrowserPush(user, enable) {
      if (!enable) return disableBrowserPush()
      const consent = await Notification.requestPermission()
      if (consent !== 'granted')
        throw Error(
          'Allow notifications in your browser settings to receive alerts.'
        )
      const { getMessaging, getToken, isSupported } = await import(
        'firebase/messaging'
      )
      if (!(await isSupported()))
        throw Error('This browser does not support push notifications.')
      await navigator.serviceWorker.register('/fc-notifications.js')
      const registration = await navigator.serviceWorker.ready
      const token = await getToken(getMessaging(auth.app), {
        vapidKey: config.vapidKey,
        serviceWorkerRegistration: registration,
      })
      if (!token || auth.currentUser?.uid !== user.uid)
        throw Error('Sign in again to enable notifications.')
      await read(user, '/member/settings/browser-push', 'POST', { token })
      localStorage.setItem('fc_browser_push_member', user.uid)
    },
    creative: (user, id, path, method = 'GET', body, key) =>
      read(user, '/member/creative/' + id + '/' + path, method, body, key),
    async uploadEntry(user, id, actor, key, file) {
      if (auth.currentUser?.uid !== user.uid || !config.storageBucket)
        throw Error('Sign in to upload your entry.')
      if (
        ![
          'image/jpeg',
          'image/webp',
          'image/png',
          'video/mp4',
          'video/webm',
          'video/quicktime',
        ].includes(file.type)
      )
        throw Error('Choose a JPEG, PNG, WebP, MP4, MOV or WebM file.')
      const { getStorage, ref, uploadBytes, getDownloadURL } = await import(
        'firebase/storage'
      )
      const target = ref(
        getStorage(auth.app),
        'contest-entries/' + id + '/' + actor + '/' + key
      )
      const uploaded = await uploadBytes(target, file, {
        contentType: file.type,
      })
      return getDownloadURL(uploaded.ref)
    },
    sharedEntry: (user, kind, id) =>
      read(user, '/member/shared/' + kind + '/' + id, 'GET'),
    authChanges: (listener) => onAuthStateChanged(auth, listener),
    subscribe(listener) {
      let revision = 0
      const stop = onAuthStateChanged(auth, async (user) => {
        const current = ++revision
        if (!user) {
          listener(null)
          return
        }
        try {
          const profile = await account(user, 'status')
          if (current === revision) {
            rememberRegion(profile)
            listener(onboardingStep(profile, user) === 'signed' ? user : null)
          }
        } catch {
          if (current === revision) listener(null)
        }
      })
      return () => {
        revision++
        stop()
      }
    },
    login: (email, password) =>
      signInWithEmailAndPassword(auth, email.trim(), password),
    async signIn(email, password) {
      const { user } = await signInWithEmailAndPassword(
        auth,
        email.trim(),
        password
      )
      let ready = false
      try {
        const profile = await account(user, 'status')
        ready = onboardingStep(profile, user) === 'signed'
      } catch {}
      if (!ready)
        location.assign(
          '/login?next=' +
            encodeURIComponent(location.pathname + location.search)
        )
    },
    signup: (email, password) =>
      createUserWithEmailAndPassword(auth, email.trim(), password),
    social(provider) {
      if (provider === 'google')
        return signInWithPopup(auth, new GoogleAuthProvider())
      const apple = new OAuthProvider('apple.com')
      apple.addScope('email')
      apple.addScope('name')
      return signInWithPopup(auth, apple)
    },
    reset: (email, next = '/') =>
      sendPasswordResetEmail(auth, email.trim(), {
        url:
          location.origin +
          '/login' +
          (next === '/' ? '' : '?next=' + encodeURIComponent(next)),
      }),
    account,
    async signOut() {
      await revokeBrowserPush()
      await signOut(auth)
      document.cookie = 'fc_region=; Path=/; Max-Age=0; SameSite=Lax'
    },
    async membership(user, id, method = 'GET') {
      const data = await read(
        user,
        '/member/spaces/' + encodeURIComponent(id),
        method
      )
      return data.status
    },
    prediction: (user, id, action, entry, key) =>
      read(
        user,
        '/member/predictions/' + id + '/' + action,
        entry ? 'POST' : 'GET',
        entry,
        key
      ),
    checkIn: (user, id, action, method = 'GET', fields, key) =>
      read(
        user,
        '/member/checkins/' + encodeURIComponent(id) + '/' + action,
        method,
        fields,
        key
      ),
    feed: (user, cursor, limit) =>
      read(
        user,
        '/member/feed?' + new URLSearchParams({ cursor, limit }),
        'GET'
      ),
    standings: (user, id, period) =>
      read(user, '/member/spaces/' + id + '/standings?window=' + period, 'GET'),
    spaceContext: (user, id) =>
      read(user, '/member/spaces/' + id + '/context', 'GET'),
    tournaments: (user, id, cursor) =>
      read(
        user,
        '/member/spaces/' +
          id +
          '/tournaments' +
          (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''),
        'GET'
      ),
    report: (user, id, fields) =>
      read(user, '/member/spaces/' + id + '/report', 'POST', fields),
    uploadSpaceHeader: (user, id, file) =>
      uploadImage(user, 'header-image/channel/' + id, file),
    async saveProfileImage(user, id, kind, file) {
      const folder = kind === 'profile_pic' ? 'profile-image' : 'header-image'
      const url = await uploadImage(user, folder + '/user/' + id, file)
      return read(user, '/member/settings/image', 'PUT', { kind, url })
    },
    boards: (user, path, method = 'GET', body) =>
      read(user, '/member/boards/' + path, method, body),
    host: (user, path, method = 'GET', body, key) =>
      read(user, '/member/host/' + path, method, body, key),
    community: (user, path, method = 'GET', fields, key) =>
      read(user, '/member/community/' + path, method, fields, key),
    settings(user, action, method = 'GET', value) {
      return read(user, '/member/settings/' + action, method, value)
    },
    async closeAccount(user, password) {
      if (auth.currentUser?.uid !== user.uid)
        throw Error('Sign in again to confirm deletion.')
      const provider =
        user.providerData.find((p) => p.providerId === 'password')
          ?.providerId ?? user.providerData[0]?.providerId
      if (provider === 'password')
        await reauthenticateWithCredential(
          user,
          EmailAuthProvider.credential(user.email, password)
        )
      else if (provider === 'google.com' || provider === 'apple.com')
        await reauthenticateWithPopup(
          user,
          provider === 'google.com'
            ? new GoogleAuthProvider()
            : new OAuthProvider('apple.com')
        )
      else throw Error('This sign-in method could not be verified.')
      const key = 'fanscontest:close-account:' + user.uid
      if (sessionStorage.getItem(key) !== 'closed') {
        await read(user, '/member/settings/delete', 'POST', { consent: true })
        sessionStorage.setItem(key, 'closed')
      }
      try {
        await revokeBrowserPush()
        await deleteUser(user)
      } catch {
        throw Error(
          'Your FansContest account is closed. Submit this form again to finish removing your sign-in.'
        )
      }
      sessionStorage.removeItem(key)
    },
    activity(user, view, id, cursor) {
      const path =
        '/member/activity/' +
        (id ? 'contest/' + encodeURIComponent(id) + '/' : '') +
        view
      return read(
        user,
        path + (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''),
        'GET'
      )
    },
    mySpaces(user, cursor) {
      return read(
        user,
        '/member/spaces' +
          (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''),
        'GET'
      )
    },
  }
}

export function rememberRegion(profile) {
  if (profile.countryConfirmed && /^[A-Z]{2}$/.test(profile.country))
    document.cookie =
      'fc_region=' +
      profile.country +
      '; Path=/; Max-Age=31536000; SameSite=Lax'
}

function account(user, action, fields) {
  return read(
    user,
    '/member/account/' + action,
    action === 'status' ? 'GET' : 'POST',
    fields
  )
}

async function read(user, path, method, fields, key) {
  const response = await fetch(path, {
    method,
    body: fields && JSON.stringify(fields),
    headers: {
      ...(key && { 'Idempotency-Key': key }),
      ...(fields && { 'Content-Type': 'application/json' }),
      Authorization: 'Bearer ' + (await user.getIdToken()),
    },
    cache: 'no-store',
    redirect: 'error',
  })
  if (!response.ok) {
    const message = {
      401: 'Your session could not be verified. Sign out and sign in again.',
      403: 'Your account cannot perform this action in this Space.',
      404: 'This Space or your FansContest profile is unavailable.',
      410: 'This Space has expired.',
    }[response.status]
    if (path.startsWith('/member/boards/'))
      throw Error(
        {
          401: 'Sign in again to open Buddy Boards.',
          403: 'You don’t have access to this board action.',
          404: 'This fan, board or contest is unavailable.',
          409: 'This invitation has already been answered.',
          422: 'Check the Fan ID or board settings and try again.',
        }[response.status] || 'The board could not be loaded. Try again.'
      )
    if (path === '/member/host/suggest-board')
      throw Error(
        {
          403: 'Word board suggestions are unavailable for this account.',
          422: 'Try a different brief or ask for up to nine words.',
          429: 'The suggestion limit has been reached.',
        }[response.status] || 'Could not generate a word board. Try again.'
      )
    if (path.startsWith('/member/host/'))
      throw Object.assign(
        Error(
          {
            400: 'The tenant could not accept these settings.',
            401: 'Your sign-in expired. Log in again.',
            403: 'Your account cannot manage this item.',
            404: 'This item is unavailable.',
            409: 'The contest or slip has changed. Refresh to see its current state.',
            422: 'Check the dates, prizes and selections before continuing.',
          }[response.status] || 'The hosting service is unavailable. Try again.'
        ),
        { status: response.status }
      )
    if (path.startsWith('/member/community/'))
      throw Object.assign(
        Error(
          {
            400: 'Check the details and try again.',
            401: 'Sign in again to continue.',
            403: 'Access was declined. Check your invitation or contact the host.',
            404: 'This Space or item is unavailable.',
            409: 'The Space has changed. Refresh and try again.',
            410: 'This Space has expired.',
          }[response.status] || 'Could not complete the request. Try again.'
        ),
        { status: response.status }
      )
    if (path.startsWith('/member/settings/'))
      throw Object.assign(
        Error(
          response.status === 401
            ? 'Your session expired. Log in again.'
            : response.status === 400
              ? 'Check your selections and try again.'
              : response.status === 404
                ? 'This item is unavailable.'
                : 'Could not complete this request. Please try again.'
        ),
        { status: response.status }
      )
    if (path.startsWith('/member/activity/'))
      throw Object.assign(
        Error(
          response.status === 401
            ? 'Your session expired. Log in again.'
            : response.status === 403 || response.status === 404
              ? 'This activity is unavailable to this account.'
              : 'Activity could not be loaded. Please try again.'
        ),
        { status: response.status }
      )
    if (path.startsWith('/member/account/'))
      throw Object.assign(
        Error(
          path.endsWith('/verify') && response.status === 401
            ? 'That code did not match. Check the latest email.'
            : 'Could not complete this account request. Please try again.'
        ),
        { status: response.status }
      )
    if (path.startsWith('/member/checkins/'))
      throw Object.assign(
        Error(
          {
            401: 'Sign in again to view your group.',
            403: 'Your account cannot take this action in this Space.',
            404: 'This Code Swap is unavailable.',
            409: 'Your enrollment or group status has changed. Check your current status.',
            422: 'That code didn’t match. Enter the code shared by a groupmate.',
          }[response.status] ||
            'Could not confirm the request. Check your connection and try again.'
        ),
        { status: response.status }
      )
    if (path.startsWith('/member/predictions/'))
      throw Object.assign(
        Error(
          {
            401: 'Sign in again to continue.',
            409: 'Entry status has changed. Check your entry before retrying.',
            422: 'The slip changed. Reopen it to review your choices.',
          }[response.status] ||
            'Could not confirm your prediction. Please try again.'
        ),
        { status: response.status }
      )
    throw Error(
      message ||
        'Could not confirm membership. Check your connection and try again.'
    )
  }
  return response.json()
}
