import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { FastifyReply, FastifyRequest } from 'fastify'
import type { DatabaseSync } from 'node:sqlite'
import { audit } from './database.ts'
import { RequestError } from './views.ts'

const sessionDuration = 8 * 60 * 60_000
const derive = promisify(scrypt)
const token = () => randomBytes(32).toString('base64url')
const digest = (value: string) => createHash('sha256').update(value).digest('base64url')

export interface Session {
  id: string
  csrf: string
  issued_at: number
  expires_at: number
}

export function localAccessKey(directory: string) {
  const path = join(directory, 'local-access.txt')
  if (!existsSync(path)) {
    try {
      writeFileSync(path, token() + '\n', { mode: 0o600, flag: 'wx' })
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
    }
  }
  const key = readFileSync(path, 'utf8').trim()
  if (!/^[A-Za-z0-9_-]{43}$/.test(key)) throw new Error('The local access file is invalid.')
  return key
}

export function ownerAuth(db: DatabaseSync, key: string, live = false) {
  const cookieName = live ? 'retrojoe_live_session' : 'joe_local_session'
  const salt = randomBytes(16)
  const expected = derive(key, salt, 32) as Promise<Buffer>
  const sessionQuery = db.prepare('SELECT * FROM sessions WHERE id = ? AND expires_at > ?')
  const desktopTickets = new Map<string, number>()
  let failures = 0
  let blockedUntil = 0
  let pending = 0
  function session(request: FastifyRequest) {
    const credential = request.headers.cookie?.split(';').map(part => part.trim())
      .find(part => part.startsWith(cookieName + '='))?.slice(cookieName.length + 1)
    if (!credential || !/^[A-Za-z0-9_-]{43}$/.test(credential)) return undefined
    return sessionQuery.get(digest(credential), Date.now()) as Session | undefined
  }

  function createSession(reply: FastifyReply) {
    const credential = token()
    const csrf = token()
    const now = Date.now()
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now)
    db.prepare('INSERT INTO sessions VALUES (?, ?, ?, ?)').run(digest(credential), csrf, now, now + sessionDuration)
    reply.header('set-cookie', cookieName + '=' + credential + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800')
    audit(db, 'Signed in', 'Local owner session started')
    return { authenticated: true, csrf }
  }

  async function verifyKey(submitted: string) {
    if (Date.now() < blockedUntil || pending >= 2) throw new RequestError(429, 'Too many attempts. Try again shortly.')
    pending++
    let valid: boolean
    try {
      const actual = await derive(submitted, salt, 32) as Buffer
      valid = timingSafeEqual(await expected, actual)
    } finally {
      pending--
    }
    if (!valid) {
      if (++failures >= 5) {
        failures = 0
        blockedUntil = Date.now() + 30_000
      }
      audit(db, 'Sign-in declined', 'Invalid local access key')
      throw new RequestError(401, 'That access key could not be verified.')
    }
    failures = 0
  }

  return {
    session,
    require(request: FastifyRequest, csrf = false) {
      const owner = session(request)
      if (!owner) throw new RequestError(401, 'Sign in to continue.')
      if (csrf && request.headers['x-joe-csrf'] !== owner.csrf) throw new RequestError(403, 'Refresh your session and try again.')
      return owner
    },
    async login(request: FastifyRequest, reply: FastifyReply, submitted: string) {
      await verifyKey(submitted)
      const old = session(request)
      if (old) db.prepare('DELETE FROM sessions WHERE id = ?').run(old.id)
      return createSession(reply)
    },
    async desktopTicket(keyProof: string) {
      await verifyKey(keyProof)
      const now = Date.now()
      for (const [id, expires] of desktopTickets) if (expires <= now) desktopTickets.delete(id)
      if (desktopTickets.size >= 8) throw new RequestError(429, 'Wait a moment before opening another dashboard window.')
      const ticket = token()
      desktopTickets.set(digest(ticket), now + 90_000)
      return ticket
    },
    openFromDesktop(request: FastifyRequest, reply: FastifyReply, ticket: string) {
      const now = Date.now()
      const id = digest(ticket)
      const expires = desktopTickets.get(id)
      desktopTickets.delete(id)
      if (expires === undefined || expires <= now) {
        throw new RequestError(410, 'This launch link expired. Double-click Open RetroJoe again.')
      }
      const existing = session(request)
      if (!existing) return createSession(reply)
      db.prepare('UPDATE sessions SET issued_at = ? WHERE id = ?').run(now, existing.id)
      return { authenticated: true, csrf: existing.csrf }
    },
    logout(reply: FastifyReply, owner: Session) {
      db.prepare('DELETE FROM sessions WHERE id = ?').run(owner.id)
      reply.header('set-cookie', cookieName + '=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0')
      audit(db, 'Signed out', 'Local owner session ended')
      return { authenticated: false }
    },
    active(id: string) {
      return Boolean(sessionQuery.get(id, Date.now()))
    },
  }
}
