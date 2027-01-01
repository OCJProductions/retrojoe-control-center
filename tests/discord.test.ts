import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { createApp } from '../src/server/app.ts'
import { readConfig } from '../src/server/config.ts'
import type { LiveConfig } from '../src/server/config.ts'
import { DiscordFailure, botTransport, connectRetroJoe, effectivePermissions } from '../src/server/discord.ts'
import type { DiscordTransport } from '../src/server/discord.ts'
import { safeDiscordMedia } from '../src/shared/messages.ts'
import { isTerminal } from '../src/shared/model.ts'
import type { Filters, Guild, Job, MessagePage, Preview, Selection, Status } from '../src/shared/model.ts'

const botId = '111111111111111111'
const guildId = '222222222222222222'
const channelId = '333333333333333333'
const otherChannel = '333333333333333334'
const foreign = '333333333333333335'
const category = '333333333333333336'
const archive = '333333333333333337'
const roleId = '444444444444444444'
const write = (1n << 10n) | (1n << 16n) | (1n << 13n)
const base = '/api/v1'
const description = '/channels/' + channelId
const key = 'retrojoe synthetic local key'
const day = 86_400_000
const time = Date.now()

function notification(index: number, days = 1, content = 'Palworld server started') {
  const timestamp = time - days * day - index * 1000
  return {
    id: (BigInt(timestamp - 1420070400000) << 22n).toString(),
    channel_id: channelId, timestamp: new Date(timestamp).toISOString(),
    author: { id: '666666666666666666', username: 'Game Relay', bot: true },
    webhook_id: '666666666666666666', type: 0, pinned: false,
    content: '', embeds: [{ title: content, description: 'Server notification' }],
  }
}

class FakeDiscord implements DiscordTransport {
  readonly messages = new Map<string, ReturnType<typeof notification>>()
  readonly calls: { method: string; route: string; ids?: string[] }[] = []
  flags = 1 << 19
  bot = botId
  member = true
  canManage = true
  canRead = true
  onHistory: (() => void) | undefined
  beforeRead: ((id: string) => void) | undefined
  beforeWrite: ((ids: string[]) => void) | undefined
  substitutedRead: ReturnType<typeof notification> | undefined

  constructor(messages: ReturnType<typeof notification>[] = []) {
    for (const message of messages) this.messages.set(message.id, message)
  }

  async request<T>(...args: Parameters<DiscordTransport['request']>): Promise<T> {
    const [method, route, options] = args
    this.calls.push({ method, route })
    if (route === '/users/@me') return { id: this.bot, username: 'RetroJoe', bot: true } as T
    if (route === '/oauth2/applications/@me') return { id: this.bot, flags: this.flags } as T
    if (route === '/guilds/' + guildId) {
      return { id: guildId, name: 'Owner’s Discord', owner_id: '555555555555555555',
        roles: [{ id: guildId, permissions: (write & ~(1n << 13n) & (this.canRead ? write : ~(1n << 16n))).toString() },
          { id: roleId, permissions: this.canManage ? (1n << 13n).toString() : '0' }] } as T
    }
    if (route === '/guilds/' + guildId + '/members/' + botId) {
      if (!this.member) throw new DiscordFailure(404, 10007)
      return { roles: [roleId], user: { id: botId, username: 'RetroJoe', bot: true } } as T
    }
    if (route === '/guilds/' + guildId + '/channels') {
      return [
        { id: category, guild_id: guildId, name: 'Palworld', type: 4, position: 1 },
        { id: channelId, guild_id: guildId, name: 'palworld-relay', type: 0, parent_id: category, position: 1 },
        { id: otherChannel, guild_id: guildId, name: 'general', type: 0, position: 0 },
      ] as T
    }
    if (route === '/guilds/' + guildId + '/threads/active') return { threads: [], members: [] } as T
    if (route === '/channels/' + channelId || route === '/channels/' + otherChannel) {
      const id = route.split('/')[2]
      return { id, guild_id: guildId, name: id === channelId ? 'palworld-relay' : 'general', type: 0 } as T
    }
    if (route === '/channels/' + foreign) return { id: foreign, guild_id: foreign, name: 'foreign', type: 0 } as T
    if (route === '/channels/' + archive) return { id: archive, guild_id: guildId, name: 'archived-post', parent_id: channelId, type: 11,
      thread_metadata: { archived: true, locked: true } } as T
    if (route === description + '/messages/pins') {
      return { has_more: false, items: [...this.messages.values()].filter(message => message.pinned)
        .map(message => ({ pinned_at: message.timestamp, message })) } as T
    }
    if (route === description + '/messages') {
      this.onHistory?.()
      const before = options?.query?.get('before')
      const limit = Number(options?.query?.get('limit') ?? 100)
      return [...this.messages.values()].filter(message => !before || BigInt(message.id) < BigInt(before))
        .sort((a, b) => BigInt(a.id) > BigInt(b.id) ? -1 : 1).slice(0, limit) as T
    }
    if (route.startsWith(description + '/messages/')) {
      const last = route.split('/').at(-1)!
      if (method === 'GET') {
        this.beforeRead?.(last)
        const message = this.substitutedRead ?? this.messages.get(last)
        if (!message) throw new DiscordFailure(404, 10008)
        return message as T
      }
      const ids = method === 'POST' ? (options?.body as { messages: string[] }).messages : [last]
      this.calls.at(-1)!.ids = [...ids]
      this.beforeWrite?.(ids)
      for (const id of ids) this.messages.delete(id)
      return undefined as T
    }
    throw new Error('Unexpected mock endpoint ' + method + ' ' + route)
  }

  writes() { return this.calls.filter(call => call.method !== 'GET') }
}

function config(writable = true): LiveConfig {
  const values = readConfig({
    JOE_PROVIDER: 'discord', JOE_DISCORD_BOT_ID: botId, JOE_DISCORD_GUILD_ID: guildId,
    JOE_DISCORD_WRITE_MODE: writable ? 'owner-confirmed' : 'disabled', JOE_DISCORD_DELETE_CHANNELS: channelId,
  })
  assert.equal(values.provider, 'discord')
  return values
}

async function harness(discord: FakeDiscord, writable = true, overrides: Partial<LiveConfig> = {}) {
  const settings = { ...config(writable), ...overrides }
  const host = '127.0.0.1:' + settings.port
  const origin = 'http://' + host
  const app = await createApp(settings, { databasePath: ':memory:', accessKey: key, staticRoot: 'no-test-assets', discordTransport: discord })
  const session = await app.inject({ method: 'POST', url: base + '/session', headers: { host, origin }, payload: { key } })
  assert.equal(session.statusCode, 200, session.body)
  const headers = { host, origin, cookie: String(session.headers['set-cookie']).split(';')[0], 'x-joe-csrf': session.json<{ csrf: string }>().csrf }
  const request = (path: string, body?: object) => app.inject({
    method: body === undefined ? 'GET' : 'POST', url: base + path, payload: body, headers,
  })
  const view = async (query: Filters & { pageSize?: number } = {}) => {
    const response = await request(description + '/views', query)
    assert.equal(response.statusCode, 200, response.body)
    return response.json<MessagePage>()
  }
  const preview = async (page: MessagePage, selection: Selection) => {
    const response = await request('/deletion-previews', { channelId, viewId: page.viewId, selection })
    assert.equal(response.statusCode, 200, response.body)
    return response.json<Preview>()
  }
  const confirm = async (checked: Preview) => {
    const response = await request('/deletion-jobs', { previewId: checked.id, challenge: checked.challenge, acknowledged: true })
    assert.equal(response.statusCode, 202, response.body)
    return response.json<Job>()
  }
  const until = async (id: string, predicate: (job: Job) => boolean) => {
    for (let index = 0; index < 200; index++) {
      const job = (await request('/jobs/' + id)).json<Job>()
      if (predicate(job)) return job
      await delay(15)
    }
    assert.fail('Timed out waiting for the mock live job.')
  }
  return { app, request, view, preview, confirm, until }
}

test('live startup verifies bot identity, application flags and guild membership', async t => {
  const wrong = new FakeDiscord()
  wrong.bot = foreign
  await assert.rejects(connectRetroJoe(config(), wrong), /does not match/)
  const absent = new FakeDiscord()
  absent.member = false
  await assert.rejects(connectRetroJoe(config(), absent), /could not find/)
  const noContent = new FakeDiscord([notification(1)])
  noContent.flags = 0
  const h = await harness(noContent)
  t.after(() => h.app.close())
  const status = (await h.request('/status')).json<Status>()
  assert.equal(status.bot?.messageContent, false)
  assert.equal(status.deleteEnabled, false)
  assert.equal((await h.request(description + '/views', { keyword: 'Palworld' })).statusCode, 403)
  const view = await h.view()
  assert.equal((await h.request('/deletion-previews', { channelId, viewId: view.viewId, selection: { scope: 'explicit', ids: [view.messages[0].id] } })).statusCode, 403)
  assert.equal(noContent.writes().length, 0)
})

test('permission overwrites honor everyone, aggregate roles, and the bot-specific override', () => {
  const manage = 1n << 13n
  const guild = { id: guildId, name: 'Owner', owner_id: foreign, roles: [{ id: guildId, permissions: write.toString() }] }
  const member = { roles: [roleId, foreign] }
  const bits = effectivePermissions(guild, member, botId, [
    { type: 0, id: guildId, allow: '0', deny: manage.toString() },
    { type: 0, id: roleId, allow: manage.toString(), deny: '0' },
    { type: 0, id: foreign, allow: '0', deny: manage.toString() },
    { type: 1, id: botId, allow: '0', deny: manage.toString() },
  ])
  assert.equal(bits & manage, 0n)
  assert.equal((bits & (1n << 16n)) !== 0n, true)
})

test('incremental Discord history filters embeds and gates incomplete scopes, with all supported page sizes', async t => {
  const seed = Array.from({ length: 235 }, (_, index) => notification(index, 2, index === 220 ? 'Palworld Server Stopped' : 'Routine update'))
  const discord = new FakeDiscord(seed)
  const h = await harness(discord)
  t.after(() => h.app.close())
  const guild = (await h.request('/guilds')).json<Guild[]>()
  assert.equal(guild[0].channels.find(channel => channel.id === channelId)?.category, 'Palworld')
  assert.equal(guild[0].channels.find(channel => channel.id === otherChannel)?.deletable, false)
  assert.equal((await h.request('/channels/' + foreign + '/views', {})).statusCode, 404)
  const archived = await h.request('/channels/' + archive)
  assert.equal(archived.statusCode, 200, archived.body)
  assert.equal(archived.json().deletable, false)
  for (const size of [12, 25, 50, 100]) assert.equal((await h.view({ pageSize: size })).messages.length, size)
  assert.equal((await h.request(description + '/views', { pageSize: 99 })).statusCode, 400)
  const page = await h.view({ keyword: 'server stopped', authorKind: 'webhook', pageSize: 25 })
  assert.equal(page.coverage, 'partial')
  assert.equal(page.scanned, 200)
  assert.equal(page.messages.length, 0)
  assert.equal((await h.request('/deletion-previews', { channelId, viewId: page.viewId, selection: { scope: 'matching', ids: [] } })).statusCode, 409)
  const response = await h.request(description + '/messages?view=' + page.viewId + '&cursor=' + page.cursor)
  assert.equal(response.statusCode, 200, response.body)
  const complete = response.json<MessagePage>()
  assert.equal(complete.coverage, 'complete')
  assert.equal(complete.messages[0].id, seed[220].id)
  const draft = await h.preview(complete, { scope: 'matching', ids: [] })
  assert.deepEqual(draft.targetIds, [seed[220].id])
  assert.equal(discord.writes().length, 0)
})

test('an empty or final Discord page cannot certify completed coverage after history permission is lost', async t => {
  const discord = new FakeDiscord([])
  const h = await harness(discord)
  t.after(() => h.app.close())
  discord.onHistory = () => { discord.canRead = false }
  const response = await h.request(description + '/views', {})
  assert.equal(response.statusCode, 403)
  assert.equal(discord.writes().length, 0)
})

test('live read-only mode rejects confirmation preparation and keeps fixture and Discord separate', async t => {
  const discord = new FakeDiscord([notification(1)])
  const h = await harness(discord, false)
  t.after(() => h.app.close())
  const page = await h.view()
  const response = await h.request('/deletion-previews', {
    channelId, viewId: page.viewId, selection: { scope: 'explicit', ids: [page.messages[0].id] },
  })
  assert.equal(response.statusCode, 403)
  assert.equal(discord.writes().length, 0)
  assert.equal(config(false).deleteChannels.size, 0)
  assert.throws(() => readConfig({ JOE_PROVIDER: 'discord', JOE_DISCORD_BOT_ID: botId, JOE_DISCORD_GUILD_ID: guildId,
    JOE_DISCORD_WRITE_MODE: 'owner-confirmed' }), /allowlist/)
})

test('live confirmation fixes targets, protects current pins, and separates bulk acknowledgement from individual receipts', async t => {
  const recentA = notification(1)
  const recentB = notification(2)
  const pinned = notification(3)
  const old = notification(4, 24)
  const edited = notification(5, 24)
  const discord = new FakeDiscord([recentA, recentB, pinned, old, edited])
  const h = await harness(discord)
  t.after(() => h.app.close())
  const page = await h.view({ keyword: 'palworld' })
  const draft = await h.preview(page, { scope: 'matching', ids: [] })
  assert.equal(draft.eligible, 5)
  assert.equal(discord.writes().length, 0)
  assert.equal((await h.request('/deletion-jobs', { previewId: draft.id, challenge: 'wrong', acknowledged: true })).statusCode, 400)
  pinned.pinned = true
  edited.embeds[0].title = 'A different notification'
  const arrival = notification(6, 0)
  discord.messages.set(arrival.id, arrival)
  const job = await h.confirm(draft)
  assert.equal((await h.confirm(draft)).id, job.id)
  const done = await h.until(job.id, item => isTerminal(item.state))
  assert.equal(done.deleted, 1)
  assert.equal(done.bulkAcknowledged, 2)
  assert.equal(done.skipped, 2)
  assert.deepEqual(discord.writes().map(call => [call.method, call.ids]), [
    ['POST', [recentA.id, recentB.id]], ['DELETE', [old.id]],
  ])
  assert.deepEqual(new Set(discord.messages.keys()), new Set([pinned.id, edited.id, arrival.id]))
})

test('live rate-limit cancellation stops further dispatch', async t => {
  const discord = new FakeDiscord([notification(1, 40), notification(2, 40)])
  discord.beforeWrite = () => { throw new DiscordFailure(429, undefined, 64_570) }
  const h = await harness(discord, true, { desktop: true })
  t.after(() => h.app.close())
  const draft = await h.preview(await h.view(), { scope: 'matching', ids: [] })
  const job = await h.confirm(draft)
  const waiting = await h.until(job.id, item => item.state === 'rate_limited')
  assert.ok(waiting.retryAt && waiting.retryAt - Date.now() > 60_000)
  assert.equal((await h.request('/desktop/stop', {})).statusCode, 409)
  assert.equal((await h.request('/jobs/' + job.id + '/cancel', {})).statusCode, 200)
  const done = await h.until(job.id, item => isTerminal(item.state))
  assert.equal(done.state, 'cancelled')
  assert.equal(done.cancelled, 2)
  assert.equal(discord.writes().length, 1)
})

test('live jobs resume after more than four 429 responses and retain the exact reviewed target', async t => {
  const target = notification(1, 30)
  const unrelated = notification(2, 30)
  const discord = new FakeDiscord([target, unrelated])
  let attempts = 0
  discord.beforeWrite = () => {
    if (++attempts <= 5) throw new DiscordFailure(429, undefined, 20)
  }
  const h = await harness(discord)
  t.after(() => h.app.close())
  const job = await h.confirm(await h.preview(await h.view(), { scope: 'explicit', ids: [target.id] }))
  const done = await h.until(job.id, item => isTerminal(item.state))
  assert.equal(done.deleted, 1)
  assert.equal(done.cancelled, 0)
  assert.equal(attempts, 6)
  assert.ok(discord.writes().every(call => call.ids?.length === 1 && call.ids[0] === target.id))
  assert.equal(discord.calls.filter(call => call.method === 'GET' && call.route.endsWith('/' + target.id)).length, 6)
  assert.ok(discord.messages.has(unrelated.id))
})

test('REST transport paces known short limits and forwards fractional global 429 cooldowns without replaying writes', async () => {
  const calls: string[] = []
  const transport = botTransport('fixture-token-'.padEnd(60, 'x'), async (_url, init) => {
    calls.push(init.method ?? 'GET')
    const response = init.method === 'DELETE' ? Response.json({ retry_after: 64.57, global: true }, { status: 429 }) : Response.json({ ok: true })
    return {
      body: null, get bodyUsed() { return response.bodyUsed }, headers: response.headers,
      ok: response.ok, status: response.status, statusText: response.statusText,
      json: () => response.json(), text: () => response.text(), arrayBuffer: () => response.arrayBuffer(),
    }
  })
  for (let index = 0; index < 5; index++) await transport.request('GET', '/users/@me')
  await assert.rejects(
    transport.request('DELETE', '/channels/333333333333333333/messages/666666666666666666', { sendBefore: Date.now() + 5000 }),
    (error: DiscordFailure) => error.status === 429 && (error.wait ?? 0) >= 64_570,
  )
  assert.deepEqual(calls, ['GET', 'GET', 'GET', 'GET', 'GET', 'DELETE'])
  await assert.rejects(transport.request('GET', '/users/@me'),
    (error: DiscordFailure) => error.status === 429 && (error.wait ?? 0) > 60_000)
  assert.equal(calls.length, 6)
})

test('history reconciliation reads exact IDs and keeps missing observations separate from ambiguous job receipts', async t => {
  const first = notification(1)
  const second = notification(2)
  const unrelated = notification(3)
  const discord = new FakeDiscord([first, second, unrelated])
  discord.beforeWrite = () => {
    discord.messages.delete(first.id)
    throw new DiscordFailure(502)
  }
  const h = await harness(discord)
  t.after(() => h.app.close())
  const job = await h.confirm(await h.preview(await h.view(), { scope: 'explicit', ids: [first.id, second.id] }))
  const done = await h.until(job.id, item => isTerminal(item.state))
  assert.equal(done.uncertain, 2)
  const path = '/jobs/' + job.id + '/reconcile'
  const anonymous = await h.app.inject({ method: 'POST', url: base + path, headers: { host: '127.0.0.1:4321', origin: 'http://127.0.0.1:4321' } })
  assert.equal(anonymous.statusCode, 401)
  let delayed = false
  discord.beforeRead = () => {
    if (!delayed) {
      delayed = true
      throw new DiscordFailure(429, undefined, 10)
    }
  }
  const before = discord.calls.length
  assert.equal((await h.request(path, {})).statusCode, 202)
  const checked = await h.until(job.id, item => item.reconciliation?.state === 'complete')
  assert.equal(checked.reconciliation?.absent, 1)
  assert.equal(checked.reconciliation?.present, 1)
  assert.equal(checked.deleted, 0)
  assert.equal(checked.uncertain, 2)
  assert.equal(discord.writes().length, 1)
  assert.ok(!discord.calls.slice(before).some(call => call.route.endsWith('/' + unrelated.id)))

  discord.beforeRead = () => { throw new DiscordFailure(404, 10003) }
  assert.equal((await h.request(path, {})).statusCode, 202)
  const interrupted = await h.until(job.id, item => item.reconciliation?.state === 'interrupted')
  assert.equal(interrupted.reconciliation?.checked, 0)
  assert.equal(interrupted.reconciliation?.absent, 0)
  assert.equal(discord.writes().length, 1)
})

test('live 429 retries recheck pins and an ambiguous response is never replayed', async t => {
  const first = notification(1, 30)
  const second = notification(2, 30)
  const discord = new FakeDiscord([first, second])
  discord.beforeWrite = ids => {
    if (ids.includes(first.id)) {
      first.pinned = true
      throw new DiscordFailure(429, undefined, 10)
    }
    throw new DiscordFailure(502)
  }
  const h = await harness(discord)
  t.after(() => h.app.close())
  const job = await h.confirm(await h.preview(await h.view(), { scope: 'matching', ids: [] }))
  const done = await h.until(job.id, item => isTerminal(item.state))
  assert.equal(done.state, 'interrupted')
  assert.equal(done.skipped, 1)
  assert.equal(done.uncertain, 1)
  assert.equal(discord.writes().length, 2)
  assert.equal(discord.messages.size, 2)
})

test('live permission loss after preview stops the job before writes, and media URLs stay within Discord origins', async t => {
  const discord = new FakeDiscord([notification(1)])
  const h = await harness(discord)
  t.after(() => h.app.close())
  const draft = await h.preview(await h.view(), { scope: 'matching', ids: [] })
  discord.canManage = false
  const job = await h.confirm(draft)
  const done = await h.until(job.id, item => isTerminal(item.state))
  assert.equal(done.state, 'interrupted')
  assert.equal(done.cancelled, 1)
  assert.equal(discord.writes().length, 0)
  assert.ok(safeDiscordMedia('https://media.discordapp.net/attachments/1/2/log.png', 'attachment'))
  assert.equal(safeDiscordMedia('https://media.discordapp.net.example.org/attachments/1/2/log.png', 'attachment'), undefined)
  assert.equal(safeDiscordMedia('https://cdn.discordapp.com/attachments/1/2/%2fredirect.png', 'attachment'), undefined)
})

test('a mismatched Discord message lookup never expands a fixed deletion preview', async t => {
  const selected = notification(1)
  const unrelated = notification(2)
  const discord = new FakeDiscord([selected, unrelated])
  const h = await harness(discord)
  t.after(() => h.app.close())
  const draft = await h.preview(await h.view(), { scope: 'explicit', ids: [selected.id] })
  discord.substitutedRead = unrelated
  const job = await h.confirm(draft)
  const done = await h.until(job.id, item => isTerminal(item.state))
  assert.equal(done.state, 'interrupted')
  assert.equal(done.cancelled, 1)
  assert.equal(discord.writes().length, 0)
})

test('desktop guild scope follows Discord permissions and never authorizes a channel in a different server', async t => {
  const discord = new FakeDiscord([notification(1)])
  const h = await harness(discord, false, { guildDeletion: true })
  t.after(() => h.app.close())
  let guilds = (await h.request('/guilds')).json<Guild[]>()
  assert.equal(guilds[0].channels.filter(channel => channel.deletable).length, 2)
  assert.equal((await h.request('/channels/' + foreign)).statusCode, 404)
  discord.canManage = false
  guilds = (await h.request('/guilds')).json<Guild[]>()
  assert.equal(guilds[0].channels.filter(channel => channel.deletable).length, 0)
  assert.equal(discord.writes().length, 0)
})

test('desktop launch tickets require the local key, enforce same origin and cannot be used twice', async t => {
  const h = await harness(new FakeDiscord(), false, { desktop: true })
  t.after(() => h.app.close())
  const host = '127.0.0.1:4321'
  const origin = 'http://' + host
  const request = (path: string, body: object, from = origin) => h.app.inject({
    url: '/api/v1/desktop/' + path, method: 'POST', payload: body, headers: { host, origin: from },
  })
  assert.equal((await request('ticket', { key: 'wrong key' })).statusCode, 401)
  assert.equal((await request('ticket', { key }, 'http://different.local')).statusCode, 403)
  const issued = await request('ticket', { key })
  assert.equal(issued.statusCode, 200, issued.body)
  const { ticket } = issued.json<{ ticket: string }>()
  const opened = await request('open', { ticket })
  assert.equal(opened.statusCode, 200, opened.body)
  assert.equal(opened.json().authenticated, true)
  assert.match(String(opened.headers['set-cookie']), /HttpOnly; SameSite=Strict/)
  assert.equal((await request('open', { ticket })).statusCode, 410)
})

test('preparing whole-channel history scans the remaining pages and previews more than 250 fixed targets without writing', async t => {
  const messages = Array.from({ length: 365 }, (_, index) => notification(index))
  messages[260].pinned = true
  const discord = new FakeDiscord(messages)
  const h = await harness(discord)
  t.after(() => h.app.close())
  const page = await h.view({ pageSize: 12 })
  assert.equal(page.channelComplete, false)
  assert.equal(page.scanned, 100)
  const premature = await h.request('/deletion-previews', { channelId, viewId: page.viewId, selection: { scope: 'channel', ids: [] } })
  assert.equal(premature.statusCode, 409)
  let progress = { channelComplete: false, scanned: page.scanned }
  for (let step = 0; step < 5 && !progress.channelComplete; step++) {
    const scan = await h.request(description + '/views/' + page.viewId + '/scan', {})
    assert.equal(scan.statusCode, 200, scan.body)
    progress = scan.json()
  }
  assert.equal(progress.channelComplete, true)
  assert.equal(progress.scanned, 365)
  const preview = await h.preview(page, { scope: 'channel', ids: [] })
  assert.equal(preview.pinned, 1)
  assert.equal(preview.eligible, 364)
  assert.equal(preview.targetIds?.length, 364)
  assert.ok(!preview.targetIds?.includes(messages[260].id))
  assert.equal(discord.writes().length, 0)
})
