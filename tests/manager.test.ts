import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createApp } from '../src/server/app.ts'
import { readConfig } from '../src/server/config.ts'
import { openDatabase } from '../src/server/database.ts'
import { fixtureMessages } from '../src/server/fixtures.ts'
import { matchesMessage, planDeletion, safeFixtureMedia, selectRange, toggleMessage } from '../src/shared/messages.ts'
import { isTerminal } from '../src/shared/model.ts'
import type { Activity, Job, MessagePage, Preview, Selection } from '../src/shared/model.ts'

const config = readConfig({})
const host = '127.0.0.1:' + config.port
const origin = 'http://' + host
const key = 'fixture test access key'
const fixedTime = Date.parse('2027-01-01T16:00:00.000Z')
const channel = '10011'
const base = '/api/v1'
const viewPath = '/channels/' + channel + '/views'
const fixtures = fixtureMessages(channel, 0, fixedTime)
const elsewhere = '10012'

async function harness(databasePath = ':memory:') {
  const app = await createApp(config, { accessKey: key, databasePath, dispatchDelay: 12, rateLimitDelay: 125, staticRoot: 'no-test-assets' })
  async function login() {
    const response = await app.inject({ method: 'POST', url: base + '/session', headers: { host, origin }, payload: { key } })
    assert.equal(response.statusCode, 200, response.body)
    const cookie = String(response.headers['set-cookie']).split(';')[0]
    const { csrf } = response.json<{ csrf: string }>()
    return (path: string, body?: object) => app.inject({
      method: body === undefined ? 'GET' : 'POST', url: base + path,
      headers: { host, origin, cookie, 'x-joe-csrf': csrf }, payload: body,
    })
  }
  const request = await login()
  const open = async (path = viewPath, filters = {}) => {
    const response = await request(path, filters)
    assert.equal(response.statusCode, 200, response.body)
    return response.json<MessagePage>()
  }
  const preview = async (view: MessagePage, selection: Selection) => {
    const response = await request('/deletion-previews', { channelId: channel, viewId: view.viewId, selection })
    assert.equal(response.statusCode, 200, response.body)
    return response.json<Preview>()
  }
  const confirm = async (preview: Preview) => {
    const response = await request('/deletion-jobs', { previewId: preview.id, challenge: preview.challenge ?? '', acknowledged: true })
    assert.equal(response.statusCode, 202, response.body)
    return response.json<Job>()
  }
  const until = async (id: string, predicate: (job: Job) => boolean) => {
    for (let count = 0; count < 350; count++) {
      const job = (await request('/jobs/' + id)).json<Job>()
      if (predicate(job)) return job
      await delay(15)
    }
    assert.fail('Timed out waiting for fixture job.')
  }
  return { app, request, login, open, preview, confirm, until }
}

test('canonical filters combine author, source, literal text, UTC dates, type, attachment and pins', () => {
  const message = fixtures[1]
  assert.equal(matchesMessage(message, {
    authorId: message.author.id, authorKind: 'human', keyword: 'PINE RIDGE', type: 'default',
    attachment: 'image', after: message.timestamp, before: fixtures[0].timestamp, pinned: false,
  }), true)
  for (const filter of [
    { authorId: '999' }, { authorKind: 'webhook' }, { keyword: 'pine.*ridge' },
    { before: message.timestamp }, { after: fixtures[0].timestamp }, { type: 'system' },
    { attachment: 'file' }, { pinned: true },
  ] as const) assert.equal(matchesMessage(message, filter), false)
})

test('selection uses stable message IDs across page and range operations', () => {
  const a = fixtures[0].id
  const b = fixtures[12].id
  const c = fixtures[13].id
  let selection: Selection = { scope: 'explicit', ids: [] }
  selection = toggleMessage(selection, a)
  selection = toggleMessage(selection, b)
  selection = selectRange(selection, [b, c])
  assert.deepEqual(selection.ids, [a, b, c])
  assert.deepEqual(toggleMessage(selection, b).ids, [a, c])
  assert.equal(BigInt(a) > BigInt(Number.MAX_SAFE_INTEGER), true)
})

test('loaded, matching and entire channel previews have distinct bounded selections', async t => {
  const h = await harness()
  t.after(() => h.app.close())
  const first = await h.open(viewPath, { keyword: 'the', authorKind: 'human' })
  assert.ok(first.total > first.messages.length)
  const loaded = await h.preview(first, { scope: 'loaded', ids: first.messages.map(message => message.id) })
  const matches = await h.preview(first, { scope: 'matching', ids: [] })
  const entire = await h.preview(first, { scope: 'channel', ids: [] })
  assert.equal(loaded.selected, first.messages.length)
  assert.equal(matches.selected, first.total)
  assert.equal(entire.selected, first.channelTotal)
  assert.equal(entire.challenge, 'general')
  const excluded = await h.preview(first, { scope: 'matching', ids: [first.messages[0].id] })
  assert.equal(excluded.selected, matches.selected - 1)
  const next = (await h.request('/channels/' + channel + '/messages?view=' + first.viewId + '&cursor=' + first.cursor)).json<MessagePage>()
  const range = await h.request('/channels/' + channel + '/range?view=' + first.viewId +
    '&anchor=' + first.messages.at(-1)?.id + '&endpoint=' + next.messages[0].id)
  assert.deepEqual(range.json(), [first.messages.at(-1)?.id, next.messages[0].id])
  const frozenLoaded = await h.preview(first, { scope: 'loaded', ids: first.messages.map(message => message.id) })
  assert.equal(frozenLoaded.selected, loaded.selected)
})

test('preview and dispatch protect pins, freeze membership and reuse the confirmed job', async t => {
  const directory = mkdtempSync(join(tmpdir(), 'joe-manager-unit-'))
  const path = join(directory, 'test.sqlite')
  const h = await harness(path)
  t.after(async () => { await h.app.close(); rmSync(directory, { recursive: true, force: true }) })
  const view = await h.open()
  const [pinned, changed, normal] = view.messages
  const preview = await h.preview(view, { scope: 'loaded', ids: [pinned.id, changed.id, normal.id] })
  assert.equal(preview.pinned, 1)
  assert.equal(preview.eligible, 2)
  const db = openDatabase(path)
  try {
    db.prepare('UPDATE messages SET payload = ? WHERE id = ?').run(JSON.stringify({ ...changed, pinned: true }), changed.id)
    const newcomer = { ...normal, id: (BigInt(normal.id) + 900_000n).toString(), content: 'New since the verified scope.' }
    db.prepare('INSERT INTO messages(id, channel_id, position, payload) VALUES (?, ?, ?, ?)').run(newcomer.id, channel, 0, JSON.stringify(newcomer))
  } finally {
    db.close()
  }
  const job = await h.confirm(preview)
  assert.equal((await h.confirm(preview)).id, job.id)
  const done = await h.until(job.id, item => isTerminal(item.state))
  assert.equal(done.deleted, 1)
  assert.equal(done.skipped, 1)
  assert.equal(done.state, 'completed_with_issues')
  const after = await h.open()
  assert.equal(after.channelTotal, view.channelTotal)
  assert.equal(after.messages.some(message => message.id === normal.id), false)
  assert.ok(after.messages.find(message => message.id === pinned.id)?.pinned)
  assert.ok(after.messages.find(message => message.id === changed.id)?.pinned)
  assert.ok(after.messages.some(message => message.content === 'New since the verified scope.'))
})

test('simulated rate limits pause a job and cancellation preserves undispatched targets', async t => {
  const h = await harness()
  t.after(() => h.app.close())
  const view = await h.open()
  const job = await h.confirm(await h.preview(view, { scope: 'channel', ids: [] }))
  await h.until(job.id, item => item.state === 'rate_limited')
  const cancel = await h.request('/jobs/' + job.id + '/cancel', {})
  assert.equal(cancel.statusCode, 200)
  const done = await h.until(job.id, item => isTerminal(item.state))
  assert.equal(done.state, 'cancelled')
  assert.ok(done.cancelled > 0)
  assert.equal(done.deleted + done.failed + done.skipped + done.cancelled, done.total)
  const events = (await h.request('/activity')).json<Activity[]>()
  assert.ok(events.some(event => event.action === 'Cancellation requested' && event.jobId === done.id))
})

test('a simulated rate limit recovers and predictable partial failures remain in history', async t => {
  const h = await harness()
  t.after(() => h.app.close())
  const view = await h.open()
  const otherBefore = await h.open('/channels/' + elsewhere + '/views')
  const job = await h.confirm(await h.preview(view, { scope: 'channel', ids: [] }))
  const done = await h.until(job.id, item => isTerminal(item.state))
  assert.equal(done.state, 'completed_with_issues')
  assert.ok(done.failed > 0)
  assert.ok(done.deleted > 0)
  assert.equal(done.failed + done.deleted + done.skipped, done.total)
  const after = await h.open()
  assert.equal(after.channelTotal, view.channelTotal - done.deleted)
  assert.equal((await h.open('/channels/' + elsewhere + '/views')).channelTotal, otherBefore.channelTotal)
})

test('unauthenticated, cross-origin, missing-CSRF and cross-scope calls are rejected', async t => {
  const h = await harness()
  t.after(() => h.app.close())
  const app = h.app
  assert.equal((await app.inject({ url: base + '/guilds', headers: { host } })).statusCode, 401)
  assert.equal((await app.inject({ url: base + '/jobs/00000000-0000-0000-0000-000000000000/events', headers: { host } })).statusCode, 401)
  assert.equal((await app.inject({ method: 'POST', url: base + '/session', headers: { host, origin: 'http://other.local' }, payload: { key } })).statusCode, 403)
  assert.equal((await app.inject({ url: '/api/health', headers: { host: 'other.local' } })).statusCode, 403)
  const initial = await app.inject({ method: 'POST', url: base + '/session', headers: { host, origin }, payload: { key } })
  assert.match(String(initial.headers['set-cookie']), /HttpOnly; SameSite=Strict/)
  const cookie = String(initial.headers['set-cookie']).split(';')[0]
  assert.equal((await app.inject({ method: 'POST', url: base + viewPath, headers: { host, origin, cookie }, payload: {} })).statusCode, 403)
  const view = await h.open()
  const freshSession = await h.login()
  assert.equal((await freshSession('/deletion-previews', { channelId: channel, viewId: view.viewId, selection: { scope: 'matching', ids: [] } })).statusCode, 409)
  assert.equal((await h.request('/deletion-previews', { channelId: elsewhere, viewId: view.viewId, selection: { scope: 'matching', ids: [] } })).statusCode, 409)
  assert.equal((await h.request('/channels/10017/views', {})).statusCode, 403)
  assert.equal((await h.request('/deletion-previews', { channelId: channel, viewId: view.viewId, selection: { scope: 'loaded', ids: ['123'] } })).statusCode, 400)
  const preview = await h.preview(view, { scope: 'channel', ids: [] })
  assert.equal((await h.request('/deletion-jobs', { previewId: preview.id, challenge: 'wrong-channel', acknowledged: true })).statusCode, 400)
  assert.equal((await freshSession('/deletion-jobs', { previewId: preview.id, challenge: 'general', acknowledged: true })).statusCode, 404)
  assert.throws(() => readConfig({ JOE_PROVIDER: 'discord' }), /approved Discord IDs/)
  assert.throws(() => readConfig({ JOE_HOST: '0.0.0.0' }), /127\.0\.0\.1/)
})

test('media allowlist is same-origin and deletion planning obeys age and batch bounds', () => {
  assert.equal(safeFixtureMedia('/fixtures/pine-ridge-outpost.webp'), '/fixtures/pine-ridge-outpost.webp')
  for (const path of ['https://cdn.example.org/file.webp', '/other/avatar.png', '/fixtures/../sample.png', 'data:image/png,foo', '//example.org/a.png']) {
    assert.equal(safeFixtureMedia(path), undefined)
  }
  const recent = Array.from({ length: 101 }, (_, index) => ({ id: String(index + 1), timestamp: new Date(fixedTime).toISOString() }))
  const old = { id: 'old', timestamp: new Date(fixedTime - 14 * 86_400_000).toISOString() }
  assert.deepEqual(planDeletion([...recent, old], fixedTime).map(batch => batch.length), [100, 1, 1])
})
