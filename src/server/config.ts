import { resolve } from 'node:path'

export interface Config {
  host: '127.0.0.1'
  port: number
  dataDir: string
  provider: 'fixture'
}

export function readConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const port = Number(env.JOE_PORT ?? '4317')
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('JOE_PORT must be an integer from 1024 to 65535.')
  if (env.JOE_HOST && env.JOE_HOST !== '127.0.0.1') throw new Error('JOE_HOST must be 127.0.0.1 for local evaluation.')
  if (env.JOE_PROVIDER && env.JOE_PROVIDER !== 'fixture') throw new Error('Only the fixture provider is available.')
  if (env.JOE_DATA_DIR !== undefined && !env.JOE_DATA_DIR.trim()) throw new Error('JOE_DATA_DIR cannot be empty.')
  return { host: '127.0.0.1', port, dataDir: resolve(env.JOE_DATA_DIR ?? '.data'), provider: 'fixture' }
}
