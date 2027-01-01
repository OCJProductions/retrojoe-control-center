import Fastify from 'fastify'
import { extname, join, resolve } from 'node:path'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { version } from '../shared/model.ts'
import type { Activity, Filters, Job, PageSize, Selection, Status } from '../shared/model.ts'
import { ownerAuth } from './auth.ts'
import { bindWorkspace, claimRuntime, openDatabase } from './database.ts'
import { botTransport, connectRetroJoe, publicDiscordError } from './discord.ts'
import type { DiscordTransport, LiveDiscordProvider } from './discord.ts'
import { DeletionJobs } from './jobs.ts'
import { fixtureProvider } from './provider.ts'
import { HistoryViews, RequestError } from './views.ts'
import type { Config } from './config.ts'

const identifier = { type: 'string', pattern: '^[0-9]{1,22}$' }
const uuid = { type: 'string', pattern: '^[a-f0-9-]{36}$' }
const dateTime = { type: 'string', format: 'date-time', maxLength: 24 }
const text = (maxLength: number) => ({ type: 'string', maxLength })
const choice = (...values: string[]) => ({ type: 'string', enum: values })
const schema = (properties: Record<string, unknown>, required: string[] = Object.keys(properties)) =>
  ({ type: 'object', additionalProperties: false, properties, required })
const filters = schema({
  authorId: identifier, authorKind: choice('human', 'bot', 'webhook'), keyword: text(300),
  after: dateTime, before: dateTime, type: choice('default', 'system'),
  attachment: choice('image', 'file', 'audio', 'video'), pinned: { type: 'boolean' },
  pageSize: { type: 'integer', enum: [12, 25, 50, 100] },
}, [])
const channelParams = schema({ channel: identifier })
const jobParams = schema({ id: uuid })

interface Options {
  databasePath: string
  accessKey: string
  dispatchDelay?: number
  rateLimitDelay?: number
  staticRoot?: string
  discordToken?: string
  discordTransport?: DiscordTransport
}

export async function createApp(config: Config, options: Options) {
  const app = Fastify({
    logger: false,
    bodyLimit: 48_000,
    ajv: { customOptions: { removeAdditional: false, coerceTypes: false } },
  })
  const db = openDatabase(options.databasePath)
  let release: ReturnType<typeof claimRuntime> | undefined
  let provider: ReturnType<typeof fixtureProvider> | LiveDiscordProvider
  let jobs: DeletionJobs
  try {
    release = claimRuntime(db)
    if (config.provider === 'discord') {
      provider = await connectRetroJoe(config, options.discordTransport ?? botTransport(options.discordToken ?? ''))
      bindWorkspace(db, 'discord:' + config.botId + ':' + config.guildId)
    } else {
      bindWorkspace(db, 'fixture')
      provider = fixtureProvider(db, options.rateLimitDelay)
    }
    jobs = new DeletionJobs(db, provider, options.dispatchDelay)
  } catch (error) {
    release?.()
    db.close()
    throw error
  }
  const live = provider.mode === 'discord' ? provider : undefined
  const desktop = config.provider === 'discord' && config.desktop
  const auth = ownerAuth(db, options.accessKey, Boolean(live))
  const views = new HistoryViews(provider, live?.scanLimit, live ? id => live.authorize(id) : undefined)
  const hosts = new Set([config.host + ':' + config.port, 'localhost:' + config.port])
  const channels = new Map(live ? [] : (await provider.catalog()).flatMap(guild => guild.channels).map(channel => [channel.id, channel] as const))
  const closeStreams = new Set<() => void>()

  async function channelFor(id: string) {
    if (live) {
      try {
        return await live.authorize(id)
      } catch (error) {
        views.clearChannel(id)
        throw error
      }
    }
    const channel = channels.get(id)
    if (!channel) throw new RequestError(404, 'Channel not found.')
    if (!channel.readable) throw new RequestError(403, 'The fixture bot cannot read this channel.')
    return channel
  }

  app.addHook('onRequest', async (request, reply) => {
    reply.header('x-content-type-options', 'nosniff')
    reply.header('referrer-policy', 'no-referrer')
    reply.header('x-frame-options', 'DENY')
    reply.header('content-security-policy',
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'" +
      (live ? ' https://cdn.discordapp.com https://media.discordapp.net' : '') +
      "; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
    if (!hosts.has(request.headers.host ?? '')) throw new RequestError(403, 'This dashboard is restricted to its loopback address.')
    if (request.url.startsWith('/api/')) reply.header('cache-control', 'no-store')
    if (request.method === 'POST' &&
      (request.headers.origin !== 'http://' + request.headers.host || request.headers['sec-fetch-site'] === 'cross-site')) {
      throw new RequestError(403, 'Open the dashboard directly to send this request.')
    }
  })
  app.setErrorHandler((error, _request, reply) => {
    const safe = publicDiscordError(error)
    const code = safe && typeof safe === 'object' && 'statusCode' in safe ? safe.statusCode : undefined
    const statusCode = typeof code === 'number' && code >= 400 && (code < 500 || safe instanceof RequestError) ? code : 500
    const message = safe instanceof RequestError ? safe.message
      : statusCode < 500 ? 'Invalid request.' : 'The local Control Center could not complete the request.'
    void reply.code(statusCode).send({ message })
  })
  app.addHook('preClose', async () => {
    for (const close of closeStreams) close()
    await jobs.close()
  })
  app.addHook('onClose', async () => {
    views.close()
    try { release() } finally { db.close() }
  })

  const status: Status = { mode: provider.mode, version, liveDiscord: Boolean(live), database: 'ready', worker: 'ready',
    bot: live?.bot, deleteEnabled: live?.deleteEnabled, desktop }
  app.get('/api/health', async () => {
    db.prepare('SELECT 1').get()
    return { status: 'ok', mode: status.mode, version, desktop }
  })
  app.get('/api/v1/session', async request => {
    const owner = auth.session(request)
    return owner ? { authenticated: true, csrf: owner.csrf, mode: status.mode } : { authenticated: false, mode: status.mode }
  })
  app.post<{ Body: { key: string } }>('/api/v1/session', { schema: { body: schema({ key: text(128) }) } },
    async (request, reply) => ({ ...await auth.login(request, reply, request.body.key), mode: status.mode }))
  app.post('/api/v1/logout', async (request, reply) => auth.logout(reply, auth.require(request, true)))
  if (desktop) {
    app.post<{ Body: { key: string } }>('/api/v1/desktop/ticket',
      { schema: { body: schema({ key: text(128) }) } },
      async request => ({ ticket: await auth.desktopTicket(request.body.key) }))
    app.post<{ Body: { ticket: string } }>('/api/v1/desktop/open',
      { schema: { body: schema({ ticket: { type: 'string', pattern: '^[A-Za-z0-9_-]{43}$' } }) } },
      async (request, reply) => ({ ...auth.openFromDesktop(request, reply, request.body.ticket), mode: status.mode }))
    app.post('/api/v1/desktop/stop', async (request, reply) => {
      auth.require(request, true)
      jobs.prepareToStop()
      reply.raw.once('finish', () => { void app.close() })
      return { stopped: true }
    })
  }
  app.get('/api/v1/status', async request => {
    auth.require(request)
    return status
  })
  app.get('/api/v1/guilds', async request => {
    auth.require(request)
    return provider.catalog()
  })
  app.get<{ Params: { channel: string } }>('/api/v1/channels/:channel', { schema: { params: channelParams } }, async request => {
    auth.require(request)
    return channelFor(request.params.channel)
  })
  app.post<{ Params: { channel: string }; Body: Filters & { pageSize?: PageSize } }>('/api/v1/channels/:channel/views',
    { schema: { params: channelParams, body: filters } }, async request => {
      const owner = auth.require(request, true)
      const channel = await channelFor(request.params.channel)
      const { pageSize, ...filter } = request.body
      const query = { ...filter, keyword: filter.keyword?.trim() }
      if (live && !live.bot.messageContent && (query.keyword || query.attachment)) {
        throw new RequestError(403, 'RetroJoe’s Message Content flag is unavailable. Content and attachment filters are disabled.')
      }
      if (query.after) query.after = new Date(query.after).toISOString()
      if (query.before) query.before = new Date(query.before).toISOString()
      if (query.after && query.before && query.after >= query.before) throw new RequestError(400, 'Choose a valid date range.')
      return views.open(owner.id, channel.id, query, pageSize)
    })
  app.post<{ Params: { channel: string; view: string } }>('/api/v1/channels/:channel/views/:view/scan',
    { schema: { params: schema({ channel: identifier, view: uuid }) } }, async request => {
      const owner = auth.require(request, true)
      const channel = await channelFor(request.params.channel)
      return views.scanWholeChannel(views.require(owner.id, request.params.view, channel.id))
    })
  app.get<{ Params: { channel: string }; Querystring: { view: string; cursor: string } }>('/api/v1/channels/:channel/messages',
    { schema: { params: channelParams, querystring: schema({ view: uuid, cursor: uuid }) } }, async request => {
      const owner = auth.require(request)
      const channel = await channelFor(request.params.channel)
      return views.older(views.require(owner.id, request.query.view, channel.id), request.query.cursor)
    })
  app.get<{ Params: { channel: string }; Querystring: { view: string; anchor: string; endpoint: string } }>('/api/v1/channels/:channel/range',
    { schema: { params: channelParams, querystring: schema({ view: uuid, anchor: identifier, endpoint: identifier }) } }, async request => {
      const owner = auth.require(request)
      const channel = await channelFor(request.params.channel)
      return views.range(views.require(owner.id, request.query.view, channel.id), request.query.anchor, request.query.endpoint)
    })
  app.post<{ Body: { channelId: string; viewId: string; selection: Selection } }>('/api/v1/deletion-previews',
    { schema: { body: schema({ channelId: identifier, viewId: uuid,
      selection: schema({ scope: choice('explicit', 'loaded', 'matching', 'channel'), ids: { type: 'array', maxItems: 1600, items: identifier } }),
    }) } }, async request => {
      const owner = auth.require(request, true)
      const channel = await channelFor(request.body.channelId)
      const view = views.require(owner.id, request.body.viewId, channel.id)
      const selected = views.resolve(view, request.body.selection)
      if (!selected.length) throw new RequestError(400, 'Select at least one message first.')
      return jobs.preview(owner, channel, request.body.selection.scope, selected, view.cutoff, view.filters)
    })
  app.post<{ Body: { previewId: string; challenge: string; acknowledged: boolean } }>('/api/v1/deletion-jobs',
    { schema: { body: schema({ previewId: uuid, challenge: text(100), acknowledged: { type: 'boolean' } }) } }, async (request, reply) => {
      const owner = auth.require(request, true)
      const { previewId, challenge, acknowledged } = request.body
      return reply.code(202).send(jobs.confirm(owner, previewId, challenge, acknowledged))
    })
  app.get('/api/v1/jobs', async request => {
    auth.require(request)
    return jobs.list()
  })
  app.get<{ Params: { id: string } }>('/api/v1/jobs/:id', { schema: { params: jobParams } }, async request => {
    auth.require(request)
    return jobs.get(request.params.id)
  })
  app.post<{ Params: { id: string } }>('/api/v1/jobs/:id/cancel', { schema: { params: jobParams } }, async request => {
    auth.require(request, true)
    return jobs.cancel(request.params.id)
  })
  app.post<{ Params: { id: string } }>('/api/v1/jobs/:id/reconcile', { schema: { params: jobParams } }, async (request, reply) => {
    const owner = auth.require(request, true)
    return reply.code(202).send(jobs.reconcile(owner, request.params.id))
  })
  app.get<{ Params: { id: string } }>('/api/v1/jobs/:id/events', { schema: { params: jobParams } }, async (request, reply) => {
    const owner = auth.require(request)
    const job = jobs.get(request.params.id)
    if (closeStreams.size >= 12) throw new RequestError(429, 'Too many open progress streams.')
    reply.hijack()
    for (const [key, value] of Object.entries(reply.getHeaders())) {
      if (value !== undefined) reply.raw.setHeader(key, value)
    }
    reply.raw.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'x-accel-buffering': 'no', connection: 'keep-alive' })
    function send(update: Job) {
      if (!auth.active(owner.id)) return close()
      reply.raw.write('id: ' + update.revision + '\nevent: job\ndata: ' + JSON.stringify(update) + '\n\n')
    }
    function close() {
      clearInterval(heartbeat)
      jobs.events.off(job.id, send)
      closeStreams.delete(close)
      if (!reply.raw.destroyed) reply.raw.end()
    }
    const heartbeat = setInterval(() => {
      if (!auth.active(owner.id)) close()
      else reply.raw.write(': heartbeat\n\n')
    }, 4_000)
    closeStreams.add(close)
    reply.raw.once('close', close)
    jobs.events.on(job.id, send)
    send(job)
  })
  app.get('/api/v1/activity', async request => {
    auth.require(request)
    return db.prepare('SELECT * FROM audit ORDER BY id DESC LIMIT 100').all() as unknown as Activity[]
  })

  const root = options.staticRoot ?? resolve('dist')
  if (existsSync(join(root, 'index.html'))) {
    const index = readFileSync(join(root, 'index.html'))
    app.get('/', async (_request, reply) => reply.type('text/html; charset=utf-8').header('cache-control', 'no-cache').send(index))
    const assetDirectory = join(root, 'assets')
    for (const name of readdirSync(assetDirectory).filter(name => /^index-[a-zA-Z0-9_-]+\.(?:css|js)$/.test(name))) {
      const body = readFileSync(join(assetDirectory, name))
      const mime = extname(name) === '.css' ? 'text/css' : 'text/javascript'
      app.get('/assets/' + name, async (_request, reply) => reply.type(mime).header('cache-control', 'public, max-age=31536000, immutable').send(body))
    }
    for (const name of ['avatars.webp', 'pine-ridge-outpost.webp']) {
      const body = readFileSync(join(root, 'fixtures', name))
      app.get('/fixtures/' + name, async (_request, reply) => reply.type('image/webp').header('cache-control', 'no-cache').send(body))
    }
  }
  return app
}
