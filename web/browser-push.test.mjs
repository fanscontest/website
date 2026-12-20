import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

const worker = await readFile(new URL('../public/fc-notifications.js', import.meta.url), 'utf8')

for (const [type, title, body, destination] of [
  ['contest-starting-soon', 'Contest starting soon', 'Starts in 5 minutes.', '/contest/contest-42'],
  ['contest-ending-soon', 'Submissions closing soon', 'Closes in 1 minute.', '/contest/contest-42'],
  ['channel-participation-result', 'Contest results are ready', 'Tap to view your result.', '/activity?view=results&contest=contest-42'],
  ['unknown', 'An update', 'Read your notification.', '/notifications'],
  ['', 'Fans Contest', 'You have a new notification.', '/notifications'],
]) {
  test('browser push displays and opens ' + (type || 'an older generic notification'), async () => {
    const listeners = {}
    const displayed = []
    const opened = []
    runInNewContext(worker, {
      self: {
        addEventListener(name, fn) { listeners[name] = fn },
        registration: { async showNotification(title, options) { displayed.push({ title, ...options }) } },
      },
      clients: { async openWindow(path) { opened.push(path) } },
      URL, URLSearchParams,
    })
    const payload = type
      ? { notification: { title, body }, data: { type, id: 'contest-42' } }
      : { data: { event: 'notification' } }
    let pending
    const waitUntil = promise => { pending = promise }
    listeners.push({ data: { json: () => payload }, waitUntil })
    await pending
    assert.equal(displayed.length, 1)
    assert.equal(displayed[0].title, title)
    assert.equal(displayed[0].body, body)
    listeners.notificationclick({ notification: { ...displayed[0], close() {} }, waitUntil })
    await pending
    assert.deepEqual(opened, [destination])
  })
}
