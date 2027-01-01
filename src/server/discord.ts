import { DefaultRestOptions, DiscordAPIError, HTTPError, RateLimitError, RequestMethod, REST } from '@discordjs/rest'
import type { RESTOptions } from '@discordjs/rest'
import { AsyncLocalStorage } from 'node:async_hooks'
import { setTimeout as delay } from 'node:timers/promises'
import type { Attachment, Channel, Guild, Message, Status } from '../shared/model.ts'
import { safeDiscordMedia } from '../shared/messages.ts'
import type { LiveConfig } from './config.ts'
import { isDiscordId } from './config.ts'
import type { DiscordProvider } from './provider.ts'
import { RequestError } from './views.ts'

const ADMIN = 1n << 3n
const VIEW = 1n << 10n
const MANAGE_MESSAGES = 1n << 13n
const HISTORY = 1n << 16n
const CONNECT = 1n << 20n
const MANAGE_THREADS = 1n << 34n
const CONTENT_FLAGS = (1 << 18) | (1 << 19)
export const discordEpoch = 1420070400000

type Route = `/${string}`
type Method = 'GET' | 'DELETE' | 'POST'
interface DiscordRequestOptions {
  query?: URLSearchParams
  body?: unknown
  reason?: string
  signal?: AbortSignal
  sendBefore?: number
}
export interface DiscordTransport {
  request<T>(method: Method, route: Route, options?: DiscordRequestOptions): Promise<T>
}

export class DiscordFailure extends Error {
  readonly status: number
  readonly code?: number
  readonly wait?: number
  constructor(status: number, code?: number, wait?: number) {
    super('Discord request failed.')
    this.status = status
    this.code = code
    this.wait = wait
  }
}

export class DiscordNotSent extends Error {}

function cooldown(...values: unknown[]) {
  return Math.max(250, ...values.filter((value): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0).map(Math.ceil))
}

export function botTransport(token: string, makeRequest: RESTOptions['makeRequest'] = DefaultRestOptions.makeRequest): DiscordTransport {
  if (!/^[A-Za-z0-9_.-]{35,250}$/.test(token)) throw new Error('Enter the existing RetroJoe bot token in the local prompt.')
  const active = new AsyncLocalStorage<{ key: string; rateLimited?: boolean; remoteWait?: number; sendBefore?: number }>()
  let globalUntil = 0
  const routeUntil = new Map<string, number>()
  function remaining(key: string) {
    const now = Date.now()
    for (const [route, until] of routeUntil) if (until <= now) routeUntil.delete(route)
    return Math.max(globalUntil, routeUntil.get(key) ?? 0) - now
  }
  const rest = new REST({
    version: '10', timeout: 10_000, retries: 0,
    globalRequestsPerSecond: 5,
    // Let the SDK pace short, known bucket waits before the first request.
    // A real HTTP 429 is handed back to the worker for a guarded retry.
    rejectOnRateLimit: data => Boolean(active.getStore()?.rateLimited) || cooldown(data.retryAfter, data.timeToReset) > 5_000,
    async makeRequest(url, init) {
      const context = active.getStore()
      if (init.signal?.aborted) throw new DiscordNotSent()
      if (context) {
        const wait = remaining(context.key)
        if (wait > 0) throw new DiscordFailure(429, undefined, wait)
      }
      if (context?.sendBefore && Date.now() >= context.sendBefore) {
        throw new DiscordFailure(429, undefined, 1_000)
      }
      const response = await makeRequest(url, init)
      if (context && response.status === 429) {
        context.rateLimited = true
        const headerDelay = Number(response.headers.get('retry-after')) * 1000
        const body = await response.json().catch(() => undefined) as { retry_after?: number; global?: boolean } | undefined
        const bodyDelay = typeof body?.retry_after === 'number' ? body.retry_after * 1000 : 0
        context.remoteWait = cooldown(headerDelay, bodyDelay, (!headerDelay && !bodyDelay) ? 1000 : 0)
        const until = Date.now() + context.remoteWait
        if (body?.global === true || response.headers.has('x-ratelimit-global') || response.headers.get('x-ratelimit-scope') === 'global') {
          globalUntil = Math.max(globalUntil, until)
        } else {
          routeUntil.set(context.key, Math.max(routeUntil.get(context.key) ?? 0, until))
        }
      }
      return response
    },
  }).setToken(token)
  return {
    async request<T>(method: Method, route: Route, options?: DiscordRequestOptions) {
      const { sendBefore, ...requestOptions } = options ?? {}
      const key = method + ':' + route.replace(/\/messages\/\d+$/, '/messages/:id')
      return active.run({ key, sendBefore }, async () => {
        try {
          const wait = remaining(key)
          if (wait > 0) throw new DiscordFailure(429, undefined, wait)
          if (method === 'GET') return await rest.get(route, requestOptions) as T
          const response = await rest.queueRequest({
            ...requestOptions, fullRoute: route, method: method === 'DELETE' ? RequestMethod.Delete : RequestMethod.Post,
          })
          if (response.status !== 204) throw new DiscordFailure(response.status)
          return undefined as T
        } catch (error) {
          if (error instanceof DiscordFailure || error instanceof DiscordNotSent) throw error
          if (error instanceof RateLimitError) {
            throw new DiscordFailure(429, undefined, cooldown(active.getStore()?.remoteWait, error.retryAfter, error.timeToReset, error.sublimitTimeout))
          }
          if (error instanceof DiscordAPIError) {
            const retry = error.status === 429 && error.rawError && typeof error.rawError === 'object' && 'retry_after' in error.rawError
              ? Number(error.rawError.retry_after) * 1000 : undefined
            throw new DiscordFailure(error.status, Number(error.code), Number.isFinite(retry) ? retry : undefined)
          }
          if (error instanceof HTTPError) throw new DiscordFailure(error.status)
          throw new DiscordFailure(0)
        }
      })
    },
  }
}

type RawUser = { id: string; username: string; global_name?: string | null; avatar?: string | null; bot?: boolean }
type Role = { id: string; permissions: string }
type RawGuild = { id: string; name: string; owner_id: string; roles: Role[] }
type Member = { roles: string[]; user?: RawUser }
type Overwrite = { id: string; type: number; allow: string; deny: string }
type RawChannel = {
  id: string; guild_id?: string; name: string; type: number; parent_id?: string | null; topic?: string | null
  position?: number; permission_overwrites?: Overwrite[]; thread_metadata?: { archived: boolean; locked: boolean }
}
type RawMessage = {
  id: string; channel_id: string; author: RawUser; member?: { nick?: string | null }
  timestamp: string; edited_timestamp?: string | null; type: number; content: string; pinned: boolean
  webhook_id?: string
  attachments?: { filename: string; size: number; content_type?: string; url?: string }[]
  embeds?: { title?: string; description?: string; fields?: { name: string; value: string }[]; footer?: { text?: string } }[]
}

export interface LiveDiscordProvider extends DiscordProvider {
  readonly mode: 'discord'
  readonly bot: NonNullable<Status['bot']>
  readonly scanLimit: number
  readonly deleteEnabled: boolean
  authorize(channel: string, write?: boolean, signal?: AbortSignal): Promise<Channel>
  pins(channel: string, signal?: AbortSignal): Promise<Set<string>>
  dispatch(channel: string, ids: string[], jobId: string, signal: AbortSignal): Promise<void>
}

export function messageAgeTimestamp(id: string) {
  return Number(BigInt(id) >> 22n) + discordEpoch
}

export function effectivePermissions(guild: RawGuild, member: Member, botId: string, overwrites: Overwrite[]) {
  const roles = new Set(member.roles)
  let bits = 0n
  for (const role of guild.roles) if (role.id === guild.id || roles.has(role.id)) bits |= BigInt(role.permissions)
  if (guild.owner_id === botId || (bits & ADMIN) !== 0n) return (1n << 64n) - 1n
  const everyone = overwrites.find(entry => entry.type === 0 && entry.id === guild.id)
  if (everyone) bits = (bits & ~BigInt(everyone.deny)) | BigInt(everyone.allow)
  let deny = 0n
  let allow = 0n
  for (const entry of overwrites) {
    if (entry.type !== 0 || !roles.has(entry.id)) continue
    deny |= BigInt(entry.deny)
    allow |= BigInt(entry.allow)
  }
  bits = (bits & ~deny) | allow
  const individual = overwrites.find(entry => entry.type === 1 && entry.id === botId)
  if (individual) bits = (bits & ~BigInt(individual.deny)) | BigInt(individual.allow)
  return bits
}

const has = (bits: bigint, needed: bigint) => (bits & needed) === needed
const isThread = (type: number) => type === 10 || type === 11 || type === 12
const isVoice = (type: number) => type === 2 || type === 13
const canRead = (channel: RawChannel, bits: bigint) => has(bits, VIEW | HISTORY | (isVoice(channel.type) ? CONNECT : 0n))
  && ([0, 5].includes(channel.type) || isThread(channel.type) || isVoice(channel.type))
const unknownMessage = (error: unknown) => error instanceof DiscordFailure && error.status === 404 && error.code === 10008

export function publicDiscordError(error: unknown) {
  if (!(error instanceof DiscordFailure)) return error
  if (error.status === 401) return new RequestError(503, 'Discord rejected the RetroJoe credential. Check the existing token locally.')
  if (error.status === 403) return new RequestError(403, 'RetroJoe lacks the required Discord permissions.')
  if (error.status === 404) return new RequestError(404, 'Discord could not find the permitted server, channel, or message.')
  if (error.status === 429) return new RequestError(429, 'Discord is rate limiting this connection. Try again shortly.')
  return new RequestError(502, 'Discord could not finish the request. Try again after checking the connection.')
}

function normalizeMessage(raw: RawMessage, channel: string): Message {
  if (!isDiscordId(raw.id) || raw.channel_id !== channel || typeof raw.pinned !== 'boolean' ||
    !raw.author || !isDiscordId(raw.author.id) || !Number.isFinite(Date.parse(raw.timestamp))) {
    throw new DiscordFailure(502)
  }
  const kind = raw.webhook_id ? 'webhook' : raw.author.bot ? 'bot' : 'human'
  const name = raw.member?.nick || raw.author.global_name || raw.author.username
  const avatar = raw.author.avatar
  const avatarUrl = avatar && /^(?:a_)?[a-f0-9]{32}$/i.test(avatar)
    ? 'https://cdn.discordapp.com/avatars/' + raw.author.id + '/' + avatar + '.png?size=64' : undefined
  const attachments = (raw.attachments ?? []).map((item): Attachment => {
    const mediaType = item.content_type?.split('/')[0]
    const kind = mediaType === 'image' || mediaType === 'audio' || mediaType === 'video' ? mediaType
      : !mediaType && /\.(?:png|jpe?g|webp|gif|avif)$/i.test(item.filename) ? 'image'
        : !mediaType && /\.(?:mp3|ogg|wav|flac)$/i.test(item.filename) ? 'audio'
          : !mediaType && /\.(?:mp4|webm|mov)$/i.test(item.filename) ? 'video' : 'file'
    return { name: item.filename, size: Math.max(1, Math.ceil(item.size / 1024)) + ' KB', kind,
      url: safeDiscordMedia(item.url, 'attachment') }
  })
  const embeds = (raw.embeds ?? []).filter(item => item.title || item.description || item.fields?.length || item.footer?.text)
    .map(item => ({
      title: item.title ?? 'Discord embed',
      description: [item.description, ...(item.fields?.map(field => field.name + '\n' + field.value) ?? [])].filter(Boolean).join('\n'),
      footer: item.footer?.text ?? '',
    }))
  return {
    id: raw.id, channelId: channel,
    author: { id: raw.author.id, name, kind, initials: name.slice(0, 2).toUpperCase(), color: 7, avatarUrl },
    timestamp: new Date(raw.timestamp).toISOString(), edited: Boolean(raw.edited_timestamp),
    pinned: raw.pinned, type: [0, 19, 20, 21, 23].includes(raw.type) ? 'default' : 'system',
    content: raw.content ?? '', attachments,
    embeds,
  }
}

export async function connectRetroJoe(config: LiveConfig, transport: DiscordTransport): Promise<LiveDiscordProvider> {
  async function get<T>(route: Route, query?: URLSearchParams, signal?: AbortSignal): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await transport.request<T>('GET', route, { query, signal })
      } catch (error) {
        if (signal || !(error instanceof DiscordFailure) || error.status !== 429 || attempt >= 2 || (error.wait ?? 1000) > 10_000) throw error
        await delay(error.wait ?? 1000, undefined, { signal })
      }
    }
  }
  function guildPath(suffix = ''): Route { return ('/guilds/' + config.guildId + suffix) as Route }
  function channelPath(channel: string, suffix = ''): Route {
    if (!isDiscordId(channel)) throw new RequestError(404, 'Channel not found.')
    return ('/channels/' + channel + suffix) as Route
  }
  async function guildContext(signal?: AbortSignal) {
    const [guild, member] = await Promise.all([
      get<RawGuild>(guildPath(), undefined, signal),
      get<Member>(guildPath('/members/' + config.botId), undefined, signal),
    ])
    if (guild.id !== config.guildId || !member.user?.bot || member.user.id !== config.botId || member.roles === undefined) {
      throw new RequestError(403, 'RetroJoe membership could not be verified for the configured server.')
    }
    return { guild, member }
  }
  let bot: LiveDiscordProvider['bot']
  let lastContentCheck = 0
  const grants = new Map<string, number>()
  const inWriteScope = (channelId: string) => config.guildDeletion || config.deleteChannels.has(channelId)
  try {
    const user = await get<RawUser>('/users/@me')
    if (!user.bot || user.id !== config.botId) throw new RequestError(403, 'The credential does not match the configured RetroJoe bot ID.')
    const application = await get<{ id: string; flags?: number }>('/oauth2/applications/@me')
    if (application.id !== config.botId) throw new RequestError(403, 'The credential does not match the configured application ID.')
    await guildContext()
    bot = { id: user.id, name: user.global_name || user.username, guildId: config.guildId, messageContent: Boolean((application.flags ?? 0) & CONTENT_FLAGS) }
    lastContentCheck = Date.now()
  } catch (error) {
    throw publicDiscordError(error)
  }

  function card(raw: RawChannel, category: string, bits: bigint, visible = true): Channel {
    const readable = visible && canRead(raw, bits)
    return {
      id: raw.id, name: raw.name, category,
      description: raw.topic || (readable ? 'Discord channel history' : 'History is unavailable to RetroJoe in this channel.'),
      kind: isThread(raw.type) ? 'thread' : isVoice(raw.type) ? 'voice' : raw.type === 5 ? 'announcement' : raw.type === 15 || raw.type === 16 ? 'forum' : 'text',
      readable,
      deletable: readable && bot.messageContent && inWriteScope(raw.id) && has(bits, MANAGE_MESSAGES)
        && !raw.thread_metadata?.archived && !raw.thread_metadata?.locked,
    }
  }

  async function authorize(channel: string, write = false, signal?: AbortSignal): Promise<Channel> {
    if (write) {
      grants.delete(channel)
      if (!inWriteScope(channel)) throw new RequestError(403, 'This channel is outside the live deletion scope.')
    }
    if (write && Date.now() - lastContentCheck > 15_000) {
      const application = await get<{ id: string; flags?: number }>('/oauth2/applications/@me', undefined, signal)
      if (application.id !== bot.id || !((application.flags ?? 0) & CONTENT_FLAGS)) {
        throw new RequestError(403, 'RetroJoe’s Message Content permission could not be reverified.')
      }
      lastContentCheck = Date.now()
    }
    const raw = await get<RawChannel>(channelPath(channel), undefined, signal)
    if (raw.id !== channel || raw.guild_id !== config.guildId) throw new RequestError(404, 'Channel not found in the approved server.')
    const { guild, member } = await guildContext(signal)
    let parent = raw
    if (isThread(raw.type)) {
      if (!raw.parent_id) throw new RequestError(403, 'The thread parent could not be verified.')
      parent = await get<RawChannel>(channelPath(raw.parent_id), undefined, signal)
      if (parent.id !== raw.parent_id || parent.guild_id !== config.guildId) throw new RequestError(403, 'The thread parent is outside the approved server.')
    }
    const bits = effectivePermissions(guild, member, bot.id, parent.permission_overwrites ?? [])
    if (raw.type === 12 && !has(bits, MANAGE_THREADS)) {
      const membership = await get<{ user_id?: string }>(channelPath(channel, '/thread-members/' + bot.id), undefined, signal)
      if (membership.user_id !== bot.id) throw new RequestError(403, 'RetroJoe membership in this private thread could not be verified.')
    }
    const result = card(raw, isThread(raw.type) ? 'OPENED THREADS' : 'OPENED CHANNELS', bits)
    if (!result.readable) throw new RequestError(403, 'RetroJoe cannot read this channel’s history.')
    if (write && !result.deletable) throw new RequestError(403, 'RetroJoe needs Message Content and effective Manage Messages permission in an unlocked channel in the approved scope.')
    if (write) grants.set(channel, Date.now() + 90_000)
    return result
  }

  return {
    mode: 'discord', bot, scanLimit: config.scanLimit, deleteEnabled: Boolean(bot.messageContent && (config.guildDeletion || config.deleteChannels.size)),
    authorize,
    async catalog(): Promise<Guild[]> {
      const { guild, member } = await guildContext()
      const rawChannels = await get<RawChannel[]>(guildPath('/channels'))
      const active = await get<{ threads: RawChannel[]; members: { id: string; user_id?: string }[] }>(guildPath('/threads/active')).catch(error => {
        if (error instanceof DiscordFailure && error.status === 403) return { threads: [], members: [] }
        throw error
      })
      const joined = new Set(active.members.filter(item => item.user_id === bot.id).map(item => item.id))
      const byId = new Map(rawChannels.filter(item => !item.guild_id || item.guild_id === config.guildId).map(item => [item.id, item]))
      const sorted = [...byId.values()].filter(item => item.type !== 4)
        .sort((a, b) => (byId.get(a.parent_id ?? '')?.position ?? -1) - (byId.get(b.parent_id ?? '')?.position ?? -1)
          || (a.position ?? 0) - (b.position ?? 0))
      const channels: Channel[] = []
      for (const item of sorted) {
        if (![0, 2, 5, 13, 15, 16].includes(item.type)) continue
        const bits = effectivePermissions(guild, member, bot.id, item.permission_overwrites ?? [])
        if (!has(bits, VIEW)) continue
        const category = byId.get(item.parent_id ?? '')?.name ?? 'UNCATEGORIZED'
        channels.push(card(item, category, bits))
        for (const thread of active.threads) {
          if ((thread.guild_id && thread.guild_id !== config.guildId) || thread.parent_id !== item.id) continue
          if (thread.type === 12 && !joined.has(thread.id) && !has(bits, MANAGE_THREADS)) continue
          channels.push(card(thread, category + ' / ' + item.name, bits))
        }
      }
      return [{ id: guild.id, name: guild.name, initials: guild.name.slice(0, 2).toUpperCase(), channels }]
    },
    async history(channel, before, limit = 100) {
      const query = new URLSearchParams({ limit: String(limit) })
      if (before) query.set('before', before)
      const rows = await get<RawMessage[]>(channelPath(channel, '/messages'), query)
      const messages = rows.map(raw => normalizeMessage(raw, channel))
      return { messages, next: rows.length === limit ? messages.at(-1)?.id : undefined }
    },
    async find(channel, id, signal) {
      if (!isDiscordId(id)) throw new RequestError(400, 'Invalid Discord message ID.')
      try {
        const raw = await get<RawMessage>(channelPath(channel, '/messages/' + id), undefined, signal)
        if (raw.id !== id || raw.channel_id !== channel) throw new DiscordFailure(502)
        return normalizeMessage(raw, channel)
      } catch (error) {
        if (unknownMessage(error)) return undefined
        throw error
      }
    },
    async pins(channel, signal) {
      const ids = new Set<string>()
      let before: string | undefined
      for (let pageIndex = 0; pageIndex < 25; pageIndex++) {
        const query = new URLSearchParams({ limit: '50' })
        if (before) query.set('before', before)
        const page = await get<{ items: { pinned_at: string; message: RawMessage }[]; has_more: boolean }>(channelPath(channel, '/messages/pins'), query, signal)
        for (const item of page.items) {
          if (item.message.channel_id !== channel || !isDiscordId(item.message.id)) throw new DiscordFailure(502)
          ids.add(item.message.id)
        }
        if (!page.has_more) return ids
        const next = page.items.at(-1)?.pinned_at
        if (!next || next === before) break
        before = next
      }
      throw new RequestError(409, 'Discord’s pinned-message list could not be verified.')
    },
    async dispatch(channel, ids, jobId, signal) {
      const authorizedUntil = grants.get(channel) ?? 0
      grants.delete(channel)
      if (!bot.messageContent || !inWriteScope(channel) || Date.now() >= authorizedUntil ||
        !ids.length || ids.length > 100 || new Set(ids).size !== ids.length || !ids.every(isDiscordId)) {
        throw new RequestError(403, 'This live delete request falls outside the approved scope.')
      }
      if (signal.aborted) throw new DiscordNotSent()
      const sendBefore = Math.min(authorizedUntil, Date.now() + 6_000)
      if (ids.length === 1) {
        await transport.request('DELETE', channelPath(channel, '/messages/' + ids[0]), { signal, sendBefore })
      } else {
        await transport.request('POST', channelPath(channel, '/messages/bulk-delete'), {
          body: { messages: ids }, reason: 'RetroJoe Control Center job ' + jobId, signal, sendBefore,
        })
      }
    },
  }
}
