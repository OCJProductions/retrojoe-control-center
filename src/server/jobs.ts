import { randomUUID } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import type { DatabaseSync } from 'node:sqlite'
import { isTerminal } from '../shared/model.ts'
import type { Channel, Job, Message, Preview, ViewScope } from '../shared/model.ts'
import { planDeletion } from '../shared/messages.ts'
import type { Session } from './auth.ts'
import { audit, transact } from './database.ts'
import type { DiscordProvider, FixtureDeletionPort } from './provider.ts'
import { RequestError } from './views.ts'

type StoredJob = { id: string; channel_id: string; owner_session: string; payload: string }

export class DeletionJobs {
  readonly events = new EventEmitter().setMaxListeners(0)
  private readonly db: DatabaseSync
  private readonly provider: DiscordProvider & FixtureDeletionPort
  private readonly dispatchedDelay: number
  private processing: Promise<void> | undefined
  private wait: { id: string; controller: AbortController } | undefined
  private closing = false

  constructor(db: DatabaseSync, provider: DiscordProvider & FixtureDeletionPort, dispatchedDelay = 160) {
    this.db = db
    this.provider = provider
    this.dispatchedDelay = dispatchedDelay
    if (provider.mode !== 'fixture') throw new Error('Only the fixture deletion transport can be used.')
    db.prepare('DELETE FROM previews WHERE expires_at <= ?').run(Date.now())
    for (const row of this.rows()) {
      const job = this.decode(row)
      if (!isTerminal(job.state)) this.finish(job, 'interrupted')
    }
  }

  async preview(owner: Session, channel: Channel, scope: ViewScope, selected: Message[], cutoff: string): Promise<Preview> {
    const now = Date.now()
    const targets: Message[] = []
    for (const message of selected) {
      const current = await this.provider.find(channel.id, message.id)
      if (current) targets.push(current)
    }
    const candidates = targets.filter(message => !message.pinned)
    const plan = planDeletion(candidates, now)
    const preview: Preview = {
      id: randomUUID(), scope, channelId: channel.id, channelName: channel.name,
      selected: selected.length, eligible: candidates.length, pinned: targets.length - candidates.length,
      missing: selected.length - targets.length, cutoff, expiresAt: now + 5 * 60_000,
      bulk: plan.filter(batch => batch.length > 1).reduce((count, batch) => count + batch.length, 0),
      individual: plan.filter(batch => batch.length === 1).length,
      challenge: scope === 'channel' || (scope === 'matching' && candidates.length > 25) ? channel.name : null,
      sample: targets.slice(0, 4).map(({ id, content, pinned }) => ({ id, content, pinned })),
    }
    transact(this.db, () => {
      this.db.prepare('DELETE FROM previews WHERE expires_at <= ?').run(now)
      this.db.prepare('INSERT INTO previews VALUES (?, ?, ?, ?, ?, ?, NULL)').run(
        preview.id, owner.id, channel.id, preview.expiresAt, JSON.stringify(preview), JSON.stringify(candidates.map(message => message.id)),
      )
      audit(this.db, 'Preview created', '#' + channel.name + ' · ' + preview.eligible + ' eligible fixture messages')
    })
    return preview
  }

  confirm(owner: Session, id: string, challenge: string, limitAccepted: boolean): Job {
    const job = transact(this.db, () => {
      const row = this.db.prepare('SELECT * FROM previews WHERE id = ? AND session_id = ?').get(id, owner.id)
      if (!row) throw new RequestError(404, 'This preview does not exist for your session.')
      if (row.job_id) return this.get(String(row.job_id))
      if (Number(row.expires_at) <= Date.now()) throw new RequestError(409, 'This preview expired. Build a new preview.')
      const preview = JSON.parse(String(row.payload)) as Preview
      if (!preview.eligible) throw new RequestError(409, 'There are no eligible messages in this preview.')
      if (!limitAccepted) throw new RequestError(400, 'Acknowledge the reviewed fixture deletion count.')
      if (preview.challenge && challenge.trim() !== preview.challenge) throw new RequestError(400, 'Type the channel name exactly.')
      if (preview.challenge && Date.now() - owner.issued_at > 15 * 60_000) {
        throw new RequestError(403, 'Sign out and sign back in before confirming this broad operation.')
      }
      const job: Job = {
        id: randomUUID(), channelName: preview.channelName, state: 'queued',
        total: preview.eligible, deleted: 0, skipped: 0, failed: 0, cancelled: 0, failureDetails: [],
        retryAt: null, revision: 1, createdAt: Date.now(),
      }
      this.db.prepare('INSERT INTO jobs VALUES (?, ?, ?, ?)').run(job.id, preview.channelId, owner.id, JSON.stringify(job))
      const insert = this.db.prepare('INSERT INTO job_targets(job_id, message_id, position) VALUES (?, ?, ?)')
      const ids = JSON.parse(String(row.candidates)) as string[]
      ids.forEach((messageId, index) => insert.run(job.id, messageId, index))
      this.db.prepare('UPDATE previews SET job_id = ? WHERE id = ?').run(job.id, id)
      audit(this.db, 'Fixture deletion confirmed', '#' + preview.channelName + ' · ' + ids.length + ' fixed targets', job.id)
      return job
    })
    this.schedule()
    return job
  }

  list() {
    return this.rows().slice(0, 30).map(row => this.decode(row))
  }

  get(id: string) {
    const row = this.db.prepare('SELECT payload FROM jobs WHERE id = ?').get(id)
    if (!row) throw new RequestError(404, 'Job not found.')
    return JSON.parse(String(row.payload)) as Job
  }

  cancel(id: string) {
    const job = this.get(id)
    if (isTerminal(job.state) || job.state === 'cancelling') return job
    if (job.state === 'queued') return this.finish(job, 'cancelled')
    job.state = 'cancelling'
    job.retryAt = null
    transact(this.db, () => {
      this.save(job)
      audit(this.db, 'Cancellation requested', '#' + job.channelName, job.id)
    })
    this.publish(job)
    if (this.wait?.id === job.id) this.wait.controller.abort()
    return job
  }

  async close() {
    this.closing = true
    this.wait?.controller.abort()
    await this.processing
  }

  private rows() {
    return this.db.prepare('SELECT * FROM jobs ORDER BY rowid DESC').all() as StoredJob[]
  }

  private decode(row: StoredJob) {
    return JSON.parse(row.payload) as Job
  }

  private save(job: Job) {
    job.revision++
    this.db.prepare('UPDATE jobs SET payload = ? WHERE id = ?').run(JSON.stringify(job), job.id)
  }

  private publish(job: Job) {
    this.events.emit(job.id, job)
  }

  private pending(id: string) {
    return this.db.prepare("SELECT message_id FROM job_targets WHERE job_id = ? AND state = 'pending' ORDER BY position")
      .all(id).map(row => String(row.message_id))
  }

  private finish(job: Job, state: Job['state']) {
    transact(this.db, () => {
      const count = this.db.prepare("UPDATE job_targets SET state = 'cancelled' WHERE job_id = ? AND state = 'pending'").run(job.id).changes
      job.cancelled += Number(count)
      job.state = state
      job.retryAt = null
      this.save(job)
      audit(this.db, 'Fixture job ' + state.replaceAll('_', ' '),
        '#' + job.channelName + ' · ' + job.deleted + ' deleted · ' + job.skipped + ' skipped · ' + job.failed + ' failed · ' + job.cancelled + ' stopped',
        job.id)
    })
    this.publish(job)
    return job
  }

  private schedule() {
    if (this.processing || this.closing) return
    this.processing = Promise.resolve().then(async () => {
      while (!this.closing) {
        const next = this.rows().reverse().find(row => this.decode(row).state === 'queued')
        if (!next) break
        try {
          await this.run(next)
        } catch {
          this.finish(this.get(next.id), 'interrupted')
        }
      }
    }).finally(() => { this.processing = undefined })
  }

  private async run(row: StoredJob) {
    let job = this.decode(row)
    job.state = 'running'
    this.save(job)
    this.publish(job)
    const pending = this.pending(job.id)
    const available: Message[] = []
    for (const id of pending) {
      const current = await this.provider.find(row.channel_id, id)
      if (current) available.push(current)
    }
    job = this.get(job.id)
    if (!this.dispatchAllowed(row, job)) return
    const seen = new Set(available.map(message => message.id))
    const plan = planDeletion(available, Date.now()).flatMap(batch => {
      const groups = []
      for (let index = 0; index < batch.length; index += 12) groups.push(batch.slice(index, index + 12))
      return groups
    })
    const missing = pending.filter(id => !seen.has(id))
    if (missing.length) this.apply(job, row.channel_id, missing)
    for (const batch of plan) {
      if (!this.dispatchAllowed(row, job)) return
      for (let attempt = 0; attempt < 3; attempt++) {
        const retry = this.provider.retryDelay(row.channel_id, batch, attempt)
        if (retry === undefined) break
        job.state = 'rate_limited'
        job.retryAt = Date.now() + retry
        this.save(job)
        this.publish(job)
        const controller = new AbortController()
        this.wait = { id: job.id, controller }
        await delay(retry, undefined, { signal: controller.signal }).catch((error: NodeJS.ErrnoException) => {
          if (error.name !== 'AbortError') throw error
        })
        this.wait = undefined
        job = this.get(job.id)
        if (!this.dispatchAllowed(row, job)) return
        if (attempt === 2) throw new Error('Fixture retry budget exhausted.')
        job.state = 'running'
        job.retryAt = null
        this.save(job)
        this.publish(job)
      }
      await delay(this.dispatchedDelay)
      job = this.get(job.id)
      this.apply(job, row.channel_id, batch)
    }
    if (!this.dispatchAllowed(row, job)) return
    this.finish(job, job.failed || job.skipped ? 'completed_with_issues' : 'completed')
  }

  private dispatchAllowed(row: StoredJob, job: Job) {
    if (job.state === 'cancelling' || this.closing) {
      this.finish(job, this.closing ? 'interrupted' : 'cancelled')
      return false
    }
    if (!this.db.prepare('SELECT 1 FROM sessions WHERE id = ? AND expires_at > ?').get(row.owner_session, Date.now())) {
      this.finish(job, 'interrupted')
      return false
    }
    return true
  }

  private apply(job: Job, channelId: string, batch: string[]) {
    const update = this.db.prepare('UPDATE job_targets SET state = ?, reason = ? WHERE job_id = ? AND message_id = ?')
    transact(this.db, () => {
      for (const id of batch) {
        const result = this.provider.remove(channelId, id)
        update.run(result.state, result.reason ?? null, job.id, id)
        job[result.state]++
        if (result.state === 'failed' && job.failureDetails.length < 10) {
          job.failureDetails.push({ id, reason: result.reason ?? 'Fixture delete failed' })
        }
      }
      this.save(job)
    })
    this.publish(job)
  }
}
