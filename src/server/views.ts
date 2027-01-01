import { randomUUID } from 'node:crypto'
import { pageSize } from '../shared/model.ts'
import type { Filters, Message, MessagePage, Selection } from '../shared/model.ts'
import { matchesMessage } from '../shared/messages.ts'
import type { DiscordProvider } from './provider.ts'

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
}

export class HistoryViews {
  private readonly source: DiscordProvider
  private readonly views = new Map<string, View>()

  constructor(source: DiscordProvider) {
    this.source = source
  }

  async open(owner: string, channelId: string, filters: Filters) {
    for (const [id, view] of this.views) if (view.expiresAt < Date.now()) this.views.delete(id)
    const previous = [...this.views.values()].filter(view => view.owner === owner)
    for (const view of previous.slice(0, Math.max(0, previous.length - 9))) this.views.delete(view.id)
    const all: Message[] = []
    let before: string | undefined
    do {
      const page = await this.source.history(channelId, before)
      all.push(...page.messages)
      if (page.next && (page.next === before || all.length >= 5_000)) {
        throw new RequestError(409, 'The history could not be verified to its end.')
      }
      before = page.next
    } while (before)
    const view: View = {
      id: randomUUID(), owner, channelId, cutoff: new Date().toISOString(),
      expiresAt: Date.now() + 20 * 60_000, all,
      matching: all.filter(message => matchesMessage(message, filters)), loaded: new Set(),
    }
    this.views.set(view.id, view)
    return this.page(view, 0)
  }

  require(owner: string, id: string, channelId: string) {
    const view = this.views.get(id)
    if (!view || view.owner !== owner || view.channelId !== channelId || view.expiresAt < Date.now()) {
      throw new RequestError(409, 'This message view expired or changed. Refresh and try again.')
    }
    return view
  }

  older(view: View, cursor: string) {
    const position = view.matching.findIndex(message => message.id === cursor)
    if (position < 0 || !view.loaded.has(cursor)) throw new RequestError(400, 'Invalid history cursor.')
    return this.page(view, position + 1)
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
        return view.matching.filter(message => !supplied.has(message.id))
      case 'channel':
        return view.all.filter(message => !supplied.has(message.id))
    }
  }

  private page(view: View, offset: number): MessagePage {
    const messages = view.matching.slice(offset, offset + pageSize)
    for (const message of messages) view.loaded.add(message.id)
    return {
      viewId: view.id, offset, messages,
      cursor: offset + messages.length < view.matching.length ? messages.at(-1)?.id ?? null : null,
      authors: [...new Map(view.all.map(message => [message.author.id, message.author])).values()]
        .sort((left, right) => left.name.localeCompare(right.name)),
      total: view.matching.length, channelTotal: view.all.length, cutoff: view.cutoff, coverage: 'complete_fixture',
    }
  }
}
