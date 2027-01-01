import { existsSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createApp } from './app.ts'
import { localAccessKey } from './auth.ts'
import { readConfig } from './config.ts'

try {
  const discordToken = process.env.JOE_PROVIDER === 'discord' ? process.env.JOE_DISCORD_TOKEN : undefined
  if (existsSync('.env')) process.loadEnvFile('.env')
  delete process.env.JOE_DISCORD_TOKEN
  const config = readConfig()
  if (!existsSync(resolve('dist/index.html'))) throw new Error('Build the dashboard first with npm run build:web.')
  mkdirSync(config.dataDir, { recursive: true, mode: 0o700 })
  const app = await createApp(config, {
    accessKey: localAccessKey(config.dataDir),
    databasePath: join(config.dataDir, 'control-center.sqlite'),
    discordToken: config.provider === 'discord' ? discordToken : undefined,
  })
  let address: string
  try {
    address = await app.listen({ host: config.host, port: config.port })
  } catch (error) {
    await app.close()
    throw error
  }
  console.log((config.provider === 'discord' ? 'RetroJoe live workspace' : 'Stoner Joe fixture workspace') + ' · ' + address)
  console.log('Read the local access key from ' + join(config.dataDir, 'local-access.txt'))
  process.once('SIGINT', () => { void app.close() })
  process.once('SIGTERM', () => { void app.close() })
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Local startup failed.')
  process.exitCode = 1
}
