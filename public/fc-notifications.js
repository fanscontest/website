// Opening the signed-in inbox keeps notification details private on shared devices.
self.addEventListener('push', (event) => {
  event.waitUntil(
    self.registration.showNotification('Fans Contest', {
      body: 'You have a new notification.',
      icon: '/images/fans-contest-192.png',
    })
  )
})
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(clients.openWindow('/notifications'))
})
