import { notificationDestination } from './settings-routes.mjs'

self.addEventListener('push', (event) => {
  let payload
  try {
    payload = event.data?.json()
  } catch {
    // Older or unreadable messages still open the inbox.
  }
  event.waitUntil(
    self.registration.showNotification(payload?.notification?.title || 'Fans Contest', {
      body: payload?.notification?.body || 'You have a new notification.',
      icon: '/images/fans-contest-192.png',
      data: payload?.data,
    })
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const path = notificationDestination(event.notification.data)
  event.waitUntil(clients.openWindow(path?.startsWith('/') ? path : '/notifications'))
})
