import type { DatabaseSync } from 'node:sqlite'
import type { Guild, Message } from '../shared/model.ts'
import { transact } from './database.ts'
import { fixtureMessages, guilds } from './fixtures.ts'

export interface DiscordProvider {
  catalog(): Promise<Guild[]>
  history(channel: string, before?: string, limit?: number): Promise<{ messages: Message[]; next?: string }>
  find(channel: string, id: string): Promise<Message | undefined>
}

export interface DeleteResult {
  state: 'deleted' | 'skipped' | 'failed'
  reason?: string
}

// Live Discord is intentionally absent. Only the fixture adapter implements this port.
export interface FixtureDeletionPort {
  readonly mode: 'fixture'
  retryDelay(channel: string, ids: string[], attempt: number): number | undefined
  remove(channel: string, id: string): DeleteResult
}

export function fixtureProvider(db: DatabaseSync, rateLimitDelay = 1_250): DiscordProvider & FixtureDeletionPort {
  const seedAt = Date.now()
  transact(db, () => {
    const result = db.prepare('INSERT OR IGNORE INTO fixture_state(id) VALUES (1)').run()
    if (!result.changes) return
    const insert = db.prepare('INSERT INTO messages(id, channel_id, position, payload) VALUES (?, ?, ?, ?)')
    guilds.flatMap(guild => guild.channels).forEach((channel, channelIndex) => {
      if (!channel.readable) return
      fixtureMessages(channel.id, channelIndex, seedAt).forEach((message, index) => {
        insert.run(message.id, channel.id, -index, JSON.stringify(message))
      })
    })
  })

  const read = db.prepare('SELECT position, payload FROM messages WHERE channel_id = ? AND id = ? AND deleted = 0')
  const position = db.prepare('SELECT position FROM messages WHERE channel_id = ? AND id = ?')
  const history = db.prepare('SELECT payload FROM messages WHERE channel_id = ? AND deleted = 0 AND position < ? ORDER BY position DESC LIMIT ?')
  const remove = db.prepare('UPDATE messages SET deleted = 1 WHERE channel_id = ? AND id = ?')
  const readable = new Set(guilds.flatMap(guild => guild.channels).filter(channel => channel.readable).map(channel => channel.id))

  return {
    mode: 'fixture',
    catalog: async () => guilds,
    async history(channel, before, limit = 100) {
      if (!readable.has(channel)) return { messages: [] }
      const ceiling = before ? position.get(channel, before)?.position : 1
      if (typeof ceiling !== 'number') return { messages: [] }
      const rows = history.all(channel, ceiling, limit + 1)
      const messages = rows.slice(0, limit).map(row => JSON.parse(String(row.payload)) as Message)
      return { messages, next: rows.length > limit ? messages.at(-1)?.id : undefined }
    },
    async find(channel, id) {
      const row = readable.has(channel) ? read.get(channel, id) : undefined
      return row ? JSON.parse(String(row.payload)) as Message : undefined
    },
    retryDelay(channel, ids, attempt) {
      if (attempt > 0) return undefined
      return ids.some(id => {
        const value = position.get(channel, id)?.position
        return typeof value === 'number' && value < 0 && value % 23 === 0
      }) ? rateLimitDelay : undefined
    },
    remove(channel, id) {
      const row = readable.has(channel) ? read.get(channel, id) : undefined
      if (!row) return { state: 'skipped', reason: 'Message already absent' }
      const message = JSON.parse(String(row.payload)) as Message
      if (message.pinned) return { state: 'skipped', reason: 'Pinned message protected' }
      const value = Number(row.position)
      if (value < 0 && value % 37 === 0) return { state: 'failed', reason: 'Simulated Discord permission error' }
      remove.run(channel, id)
      return { state: 'deleted' }
    },
  }
}
