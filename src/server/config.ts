import { resolve } from 'node:path'

interface BaseConfig {
  host: '127.0.0.1'
  port: number
  dataDir: string
}

export type LiveConfig = BaseConfig & {
  provider: 'discord'
  botId: string
  guildId: string
  deleteChannels: ReadonlySet<string>
  guildDeletion: boolean
  desktop: boolean
  scanLimit: number
}
export type Config = (BaseConfig & { provider: 'fixture' }) | LiveConfig

export function isDiscordId(value: unknown): value is string {
  return typeof value === 'string' && /^[1-9]\d{16,19}$/.test(value) && BigInt(value) <= 18446744073709551615n
}

export function readConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const provider = env.JOE_PROVIDER ?? 'fixture'
  if (provider !== 'fixture' && provider !== 'discord') throw new Error('JOE_PROVIDER must be fixture or discord.')
  const port = Number(env.JOE_PORT ?? (provider === 'discord' ? '4321' : '4317'))
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('JOE_PORT must be an integer from 1024 to 65535.')
  if (env.JOE_HOST && env.JOE_HOST !== '127.0.0.1') throw new Error('JOE_HOST must be 127.0.0.1 for local evaluation.')
  if (env.JOE_DATA_DIR !== undefined && !env.JOE_DATA_DIR.trim()) throw new Error('JOE_DATA_DIR cannot be empty.')
  const base = { host: '127.0.0.1' as const, port, dataDir: resolve(env.JOE_DATA_DIR ?? (provider === 'discord' ? '.data/retrojoe' : '.data')) }
  if (provider === 'fixture') return { ...base, provider }
  const botId = env.JOE_DISCORD_BOT_ID
  const guildId = env.JOE_DISCORD_GUILD_ID
  if (!isDiscordId(botId) || !isDiscordId(guildId)) throw new Error('Set JOE_DISCORD_BOT_ID and JOE_DISCORD_GUILD_ID to the approved Discord IDs.')
  const writeMode = env.JOE_DISCORD_WRITE_MODE ?? 'disabled'
  const guildDeletion = writeMode === 'owner-confirmed-guild'
  if (writeMode !== 'disabled' && writeMode !== 'owner-confirmed' && !guildDeletion) throw new Error('Invalid JOE_DISCORD_WRITE_MODE.')
  const channels = (env.JOE_DISCORD_DELETE_CHANNELS ?? '').split(',').map(id => id.trim()).filter(Boolean)
  if (!channels.every(isDiscordId) || (writeMode === 'owner-confirmed' && !channels.length)) {
    throw new Error('Live deletion requires an explicit JOE_DISCORD_DELETE_CHANNELS allowlist.')
  }
  const scanLimit = Number(env.JOE_DISCORD_SCAN_LIMIT ?? '5000')
  if (!Number.isInteger(scanLimit) || scanLimit < 100 || scanLimit > 20000) throw new Error('JOE_DISCORD_SCAN_LIMIT must be an integer from 100 to 20000.')
  return {
    ...base, provider, botId, guildId, scanLimit, guildDeletion, desktop: env.JOE_DESKTOP === '1',
    deleteChannels: new Set(writeMode === 'owner-confirmed' ? channels : []),
  }
}
