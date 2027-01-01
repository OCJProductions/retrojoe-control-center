import { randomUUID } from 'node:crypto'
import { pageSizes } from '../shared/model.ts'
import type { Filters, HistoryProgress, Message, MessagePage, PageSize, Selection } from '../shared/model.ts'
import { matchesMessage } from '../shared/messages.ts'
import type { DiscordProvider } from './provider.ts'

const epoch = 1420070400000
const upperSnowflake = (time: number) => (BigInt(Math.max(time, epoch) - epoch) << 22n).toString()

export class RequestError extends Error {
  readonly statusCode: number
  constructor(statusCode: number, message: string) {
    super(message)
    this.statusCode = statusCode
  }
}

interface View {
  id: string
  owner: string
  channelId: string
  cutoff: string
  expiresAt: number
  all: Message[]
  matching: Message[]
  loaded: Set<string>
  seen: Set<string>
  filters: Filters
  size: PageSize
  nextBefore?: string
  complete: boolean
  limited: boolean
  channelComplete: boolean
  cursors: Map<string, { offset: number; pending?: Promise<MessagePage> }>
  pendingScan?: Promise<void>
}

export class HistoryViews {
  private readonly source: DiscordProvider
  private readonly scanLimit: number | undefined
  private readonly verifyExhaustion?: (channelId: string) => Promise<unknown>
  private readonly views = new Map<string, View>()
  private readonly expiration: ReturnType<typeof setInterval> | undefined

  constructor(source: DiscordProvider, scanLimit?: number, verifyExhaustion?: (channelId: string) => Promise<unknown>) {
    this.source = source
    this.scanLimit = scanLimit
    this.verifyExhaustion = verifyExhaustion
    if (scanLimit !== undefined) this.expiration = setInterval(() => this.purgeExpired(), 60_000).unref()
  }

  async open(owner: string, channelId: string, filters: Filters, size: PageSize = pageSizes[0]) {
    this.purgeExpired()
    const now = Date.now()
    const live = this.scanLimit !== undefined
    const earlierThan = filters.before ? Math.min(Date.parse(filters.before), now + 1) : now + 1
    const view: View = {
      id: randomUUID(), owner, channelId, cutoff: new Date(now).toISOString(),
      expiresAt: now + 20 * 60_000, all: [], matching: [], loaded: new Set(), seen: new Set(),
      filters, size, nextBefore: live ? upperSnowflake(earlierThan) : undefined,
      complete: false, limited: false, channelComplete: false, cursors: new Map(),
    }
    const previous = [...this.views.values()]
    for (const old of previous.slice(0, Math.max(0, previous.length - (live ? 2 : 9)))) this.views.delete(old.id)
    this.views.set(view.id, view)
    try {
      await this.scan(view, 0)
      return this.page(view, 0)
    } catch (error) {
      this.views.delete(view.id)
      throw error
    }
  }

  require(owner: string, id: string, channelId: string) {
    const view = this.views.get(id)
    if (!view || view.owner !== owner || view.channelId !== channelId || view.expiresAt < Date.now()) {
      throw new RequestError(409, 'This message view expired or changed. Refresh and try again.')
    }
    return view
  }

  clearChannel(channelId: string) {
    for (const [id, view] of this.views) if (view.channelId === channelId) this.views.delete(id)
  }

  close() {
    clearInterval(this.expiration)
    this.views.clear()
  }

  private purgeExpired() {
    const now = Date.now()
    for (const [id, view] of this.views) if (view.expiresAt < now) this.views.delete(id)
  }

  older(view: View, cursor: string) {
    const step = view.cursors.get(cursor)
    if (!step) throw new RequestError(400, 'Invalid history cursor.')
    if (!step.pending) {
      step.pending = this.scan(view, step.offset).then(() => this.page(view, step.offset)).catch(error => {
        step.pending = undefined
        throw error
      })
    }
    return step.pending
  }

  range(view: View, anchor: string, endpoint: string) {
    const start = view.matching.findIndex(message => message.id === anchor)
    const end = view.matching.findIndex(message => message.id === endpoint)
    if (start < 0 || end < 0 || !view.loaded.has(anchor) || !view.loaded.has(endpoint)) {
      throw new RequestError(400, 'Open both endpoints of the range in the same message view.')
    }
    const ids = view.matching.slice(Math.min(start, end), Math.max(start, end) + 1).map(message => message.id)
    for (const id of ids) view.loaded.add(id)
    return ids
  }

  resolve(view: View, selection: Selection) {
    const supplied = new Set(selection.ids)
    if ([...supplied].some(id => !view.loaded.has(id))) throw new RequestError(400, 'Selection contains messages outside the loaded view.')
    switch (selection.scope) {
      case 'explicit':
      case 'loaded':
        return view.matching.filter(message => supplied.has(message.id))
      case 'matching':
        if (!view.complete) throw new RequestError(409, 'Finish scanning this search before selecting all matches.')
        return view.matching.filter(message => !supplied.has(message.id))
      case 'channel':
        if (!view.channelComplete) throw new RequestError(409, 'Scan the channel from the newest message without date bounds before selecting it entirely.')
        return view.all.filter(message => !supplied.has(message.id))
    }
  }

  async scanWholeChannel(view: View): Promise<HistoryProgress> {
    if (Object.values(view.filters).some(value => value !== undefined)) {
      throw new RequestError(409, 'Open the channel without filters to scan its entire history.')
    }
    await this.scan(view, view.matching.length)
    return this.progress(view)
  }

  private progress(view: View): HistoryProgress {
    return {
      total: view.matching.length, channelTotal: view.all.length, scanned: view.seen.size,
      channelComplete: view.channelComplete,
      coverage: this.scanLimit === undefined ? 'complete_fixture' : view.complete ? 'complete' : view.limited ? 'scan_limit' : 'partial',
    }
  }

  private page(view: View, offset: number): MessagePage {
    const messages = view.matching.slice(offset, offset + view.size)
    for (const message of messages) view.loaded.add(message.id)
    const nextOffset = offset + messages.length
    const cursor = nextOffset < view.matching.length || (!view.complete && !view.limited) ? randomUUID() : null
    if (cursor) view.cursors.set(cursor, { offset: nextOffset })
    return {
      viewId: view.id, offset, messages, cursor,
      authors: [...new Map(view.all.map(message => [message.author.id, message.author])).values()]
        .sort((left, right) => left.name.localeCompare(right.name)),
      cutoff: view.cutoff, ...this.progress(view),
    }
  }

  private scan(view: View, offset: number) {
    const run = (view.pendingScan ?? Promise.resolve()).then(() => this.readPages(view, offset))
    view.pendingScan = run.catch(() => {})
    return run
  }

  private async readPages(view: View, offset: number) {
    const live = this.scanLimit !== undefined
    const maximum = this.scanLimit ?? 5000
    const lower = live ? view.filters.after : undefined
    const limit = live ? 2 : 50
    for (let index = 0; index < limit && !view.complete && !view.limited; index++) {
      if (live && view.matching.length >= offset + view.size) break
      const size = Math.min(100, maximum - view.seen.size)
      if (!size) { view.limited = true; break }
      const { messages, next } = await this.source.history(view.channelId, view.nextBefore, size)
      if (live && !next) await this.verifyExhaustion?.(view.channelId)
      let crossedLower = false
      let previous = view.nextBefore
      for (const message of messages) {
        if (message.channelId !== view.channelId || (live && previous && BigInt(message.id) >= BigInt(previous))) {
          throw new RequestError(502, 'Discord returned messages outside the requested history page.')
        }
        previous = message.id
        if (view.seen.has(message.id)) continue
        view.seen.add(message.id)
        if (lower && message.timestamp < lower) { crossedLower = true; continue }
        view.all.push(message)
        if (matchesMessage(message, view.filters)) view.matching.push(message)
      }
      if (crossedLower || !next) {
        view.complete = true
        view.channelComplete = !live || (!crossedLower && !view.filters.after && !view.filters.before)
      } else {
        if (view.nextBefore && BigInt(next) >= BigInt(view.nextBefore)) throw new RequestError(409, 'The older-history cursor stopped advancing.')
        view.nextBefore = next
        view.limited = view.seen.size >= maximum
      }
    }
    if (!live && !view.complete) throw new RequestError(409, 'The fixture history could not be verified to its end.')
  }
}
