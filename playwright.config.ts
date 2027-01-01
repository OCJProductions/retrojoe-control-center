import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import { defineConfig, devices } from '@playwright/test'

const port = process.env.JOE_E2E_PORT ?? '4318'
const url = 'http://127.0.0.1:' + port
const dataDir = process.env.JOE_E2E_DATA ?? resolve('.data', 'e2e-' + randomUUID())
process.env.JOE_E2E_DATA = dataDir

export default defineConfig({
  testDir: './tests/browser',
  workers: 1,
  retries: 0,
  use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 },
    channel: process.env.JOE_E2E_BROWSER || (process.platform === 'win32' ? 'msedge' : 'chromium'),
    baseURL: url, screenshot: 'only-on-failure', trace: 'retain-on-failure' },
  webServer: {
    command: 'npm run preview',
    url: url + '/api/health',
    env: { JOE_PORT: port, JOE_HOST: '127.0.0.1', JOE_PROVIDER: 'fixture', JOE_DATA_DIR: dataDir },
    reuseExistingServer: false,
    timeout: 45_000,
  },
})
