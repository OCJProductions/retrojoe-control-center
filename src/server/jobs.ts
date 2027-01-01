import { randomUUID } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import type { DatabaseSync } from 'node:sqlite'
import { isTerminal } from '../shared/model.ts'
import type { Channel, Filters, Job, Message, Preview, ViewScope } from '../shared/model.ts'
import { planDeletion } from '../shared/messages.ts'
import type { Session } from './auth.ts'
import { audit, transact } from './database.ts'
import type { DiscordProvider, FixtureDeletionPort } from './provider.ts'
import { RequestError } from './views.ts'
import { DiscordFailure, messageAgeTimestamp } from './discord.ts'
import type { LiveDiscordProvider } from './discord.ts'
import { deleteLiveTargets } from './live-deletion.ts'
import type { TargetOutcome } from './live-deletion.ts'

type StoredJob = { id: string; channel_id: string; owner_session: string; payload: string }
type Provider = (DiscordProvider & FixtureDeletionPort) | LiveDiscordProvider

export class DeletionJobs {
  readonly events = new EventEmitter().setMaxListeners(0)
  private readonly db: DatabaseSync
  private readonly provider: Provider
  private readonly dispatchedDelay: number
  private processing: Promise<void> | undefined
  private wait: { id: string; controller: AbortController } | undefined
  private live: { id: string; controller: AbortController } | undefined
  private check: { id: string; controller: AbortController; done: Promise<void> } | undefined
  private readonly draftFilters = new Map<string, { expires: number; filters: Filters }>()
  private readonly jobFilters = new Map<string, Filters>()
  private closing = false

  constructor(db: DatabaseSync, provider: Provider, dispatchedDelay = 160) {
    this.db = db
    this.provider = provider
    this.dispatchedDelay = dispatchedDelay
    db.prepare('DELETE FROM previews WHERE expires_at <= ? OR job_id IS NULL').run(Date.now())
    for (const row of this.rows()) {
      const job = this.decode(row)
      if (!isTerminal(job.state)) this.finish(job, 'interrupted')
      if (job.reconciliation?.state === 'checking') {
        this.finishCheck(job, 'interrupted', 'The app closed before the history check finished.')
      }
    }
  }

  async preview(owner: Session, channel: Channel, scope: ViewScope, selected: Message[], cutoff: string, filters: Filters = {}): Promise<Preview> {
    const now = Date.now()
    const live = this.provider.mode === 'discord'
    let targets: Message[] = []
    if (this.provider.mode === 'discord') {
      if (scope !== 'channel' && selected.length > 250) {
        throw new RequestError(400, 'Filtered and individual live previews can review up to 250 messages. Narrow the selection.')
      }
      channel = await this.provider.authorize(channel.id, true)
      const pins = await this.provider.pins(channel.id)
      targets = selected.map(message => ({ ...message, pinned: message.pinned || pins.has(message.id) }))
    } else {
      for (const message of selected) {
        const current = await this.provider.find(channel.id, message.id)
        if (current) targets.push(current)
      }
    }
    const candidates = targets.filter(message => !message.pinned)
    const plan = planDeletion(live ? candidates.map(({ id }) => ({ id, timestamp: new Date(messageAgeTimestamp(id)).toISOString() })) : candidates, now)
    const preview: Preview = {
      id: randomUUID(), scope, channelId: channel.id, channelName: channel.name,
      selected: selected.length, eligible: candidates.length, pinned: targets.length - candidates.length,
      missing: selected.length - targets.length, cutoff, expiresAt: now + 5 * 60_000,
      bulk: plan.filter(batch => batch.length > 1).reduce((count, batch) => count + batch.length, 0),
      individual: plan.filter(batch => batch.length === 1).length,
      challenge: live || scope === 'channel' || (scope === 'matching' && candidates.length > 25) ? channel.name : null,
      sample: targets.slice(0, 4).map(({ id, content, pinned, embeds, embed }) => ({
        id, content: content || (embeds?.[0] ?? embed)?.title || 'No text body', pinned,
      })),
      mode: this.provider.mode,
      targetIds: live ? candidates.map(message => message.id) : undefined,
    }
    transact(this.db, () => {
      this.db.prepare('DELETE FROM previews WHERE expires_at <= ?').run(now)
      this.db.prepare('INSERT INTO previews VALUES (?, ?, ?, ?, ?, ?, NULL)').run(
        preview.id, owner.id, channel.id, preview.expiresAt, JSON.stringify(live ? { ...preview, sample: [], targetIds: undefined } : preview), JSON.stringify(candidates.map(message => message.id)),
      )
      audit(this.db, live ? 'Live preview created' : 'Preview created', '#' + channel.name + ' · ' + preview.eligible + ' eligible messages')
    })
    for (const [id, item] of this.draftFilters) if (item.expires <= now) this.draftFilters.delete(id)
    if (live && scope === 'matching') this.draftFilters.set(preview.id, { expires: preview.expiresAt, filters })
    return preview
  }

  confirm(owner: Session, id: string, challenge: string, limitAccepted: boolean): Job {
    if (this.closing) throw new RequestError(409, 'RetroJoe is shutting down.')
    let reviewedFilters: Filters | undefined
    const job = transact(this.db, () => {
      const row = this.db.prepare('SELECT * FROM previews WHERE id = ? AND session_id = ?').get(id, owner.id)
      if (!row) throw new RequestError(404, 'This preview does not exist for your session.')
      if (row.job_id) return this.get(String(row.job_id))
      if (this.check) throw new RequestError(409, 'Wait for the Discord history check to finish before confirming deletion.')
      if (Number(row.expires_at) <= Date.now()) throw new RequestError(409, 'This preview expired. Build a new preview.')
      const preview = JSON.parse(String(row.payload)) as Preview
      if (!preview.eligible) throw new RequestError(409, 'There are no eligible messages in this preview.')
      if (!limitAccepted) throw new RequestError(400, 'Acknowledge the reviewed deletion count.')
      if (preview.challenge && challenge.trim() !== preview.challenge) throw new RequestError(400, 'Type the channel name exactly.')
      if (preview.challenge && Date.now() - owner.issued_at > 15 * 60_000) {
        throw new RequestError(403, 'Sign out and sign back in before confirming this deletion.')
      }
      if (preview.mode === 'discord' && this.provider.mode !== 'discord') throw new RequestError(409, 'The preview belongs to a different workspace.')
      if (this.provider.mode === 'discord' && preview.scope === 'matching') {
        reviewedFilters = this.draftFilters.get(id)?.filters
        if (!reviewedFilters) throw new RequestError(409, 'The reviewed search expired. Create a new preview.')
      }
      const job: Job = {
        id: randomUUID(), channelName: preview.channelName, state: 'queued',
        total: preview.eligible, deleted: 0, skipped: 0, failed: 0, cancelled: 0, failureDetails: [],
        retryAt: null, revision: 1, createdAt: Date.now(), mode: this.provider.mode,
      }
      this.db.prepare('INSERT INTO jobs VALUES (?, ?, ?, ?)').run(job.id, preview.channelId, owner.id, JSON.stringify(job))
      const insert = this.db.prepare('INSERT INTO job_targets(job_id, message_id, position) VALUES (?, ?, ?)')
      const ids = JSON.parse(String(row.candidates)) as string[]
      ids.forEach((messageId, index) => insert.run(job.id, messageId, index))
      this.db.prepare('UPDATE previews SET job_id = ? WHERE id = ?').run(job.id, id)
      audit(this.db, this.provider.mode === 'discord' ? 'Live deletion confirmed' : 'Fixture deletion confirmed',
        '#' + preview.channelName + ' · ' + ids.length + ' fixed targets', job.id)
      return job
    })
    if (reviewedFilters) this.jobFilters.set(job.id, reviewedFilters)
    this.draftFilters.delete(id)
    this.schedule()
    return job
  }

  list() {
    return this.rows().slice(0, 30).map(row => this.decode(row))
  }

  prepareToStop() {
    if (this.rows().some(row => !isTerminal(this.decode(row).state))) {
      throw new RequestError(409, 'A deletion job is active. Cancel it or wait for its result before stopping RetroJoe.')
    }
    this.closing = true
  }

  get(id: string) {
    const row = this.db.prepare('SELECT payload FROM jobs WHERE id = ?').get(id)
    if (!row) throw new RequestError(404, 'Job not found.')
    return JSON.parse(String(row.payload)) as Job
  }

  reconcile(owner: Session, id: string) {
    const job = this.get(id)
    if (this.closing || this.provider.mode !== 'discord' || job.mode !== 'discord' || !isTerminal(job.state)) {
      throw new RequestError(409, 'Discord history checks are available for finished live jobs.')
    }
    if (this.check?.id === id) return job
    if (this.check || this.rows().some(row => !isTerminal(this.decode(row).state))) {
      throw new RequestError(409, 'Wait for active jobs or history checks to finish.')
    }
    const row = this.db.prepare('SELECT * FROM jobs WHERE id = ?').get(id) as StoredJob
    const provider = this.provider
    const controller = new AbortController()
    job.reconciliation = { state: 'checking', checked: 0, present: 0, absent: 0, at: Date.now(), retryAt: null }
    transact(this.db, () => {
      this.db.prepare('DELETE FROM job_observations WHERE job_id = ?').run(id)
      this.save(job)
      audit(this.db, 'Discord history check started', '#' + job.channelName + ' · ' + job.total + ' fixed targets', id)
    })
    const done = Promise.resolve().then(() => this.runCheck(job, row.channel_id, owner.id, provider, controller.signal))
      .finally(() => { this.check = undefined })
    this.check = { id, controller, done }
    this.publish(job)
    return job
  }

  private async runCheck(job: Job, channelId: string, session: string, provider: LiveDiscordProvider, signal: AbortSignal) {
    const result = job.reconciliation!
    const ids = this.db.prepare('SELECT message_id FROM job_targets WHERE job_id = ? ORDER BY position')
      .all(job.id).map(row => String(row.message_id))
    const insert = this.db.prepare('INSERT INTO job_observations VALUES (?, ?, ?, ?)')
    const active = () => !this.closing && !signal.aborted && this.sessionActive(session)

    try {
      let verifiedAt = 0
      for (const id of ids) {
        while (active()) {
          try {
            if (Date.now() - verifiedAt >= 30_000) {
              await provider.authorize(channelId, false, signal)
              verifiedAt = Date.now()
            }
            if (!active()) break
            const outcome = await provider.find(channelId, id, signal) ? 'present' : 'absent'
            transact(this.db, () => {
              insert.run(job.id, id, outcome, Date.now())
              result.checked++
              result[outcome]++
              this.save(job)
            })
            this.publish(job)
            break
          } catch (error) {
            if (!active()) break
            if (!(error instanceof DiscordFailure) || error.status !== 429) throw error
            result.retryAt = discordRetryAt(error.wait)
            this.save(job)
            this.publish(job)
            await waitUntil(result.retryAt, signal, active)
            result.retryAt = null
          }
        }
        if (!active()) break
      }
      if (result.checked === ids.length) this.finishCheck(job, 'complete')
      else this.finishCheck(job, 'interrupted', 'The owner session or application closed before the check finished.')
    } catch {
      this.finishCheck(job, 'interrupted', 'Discord access or connectivity could not be verified for the remaining IDs. You can run a new history check.')
    }
  }

  private finishCheck(job: Job, state: 'complete' | 'interrupted', note?: string) {
    const result = job.reconciliation!
    Object.assign(result, { state, note, retryAt: null, at: Date.now() })
    transact(this.db, () => {
      this.save(job)
      audit(this.db, 'Discord history check ' + state,
        '#' + job.channelName + ' · ' + result.present + ' present · ' + result.absent + ' absent · '
        + (job.total - result.checked) + ' unchecked', job.id)
    })
    this.publish(job)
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
    if (this.live?.id === job.id) this.live.controller.abort()
    return job
  }

  async close() {
    this.closing = true
    this.wait?.controller.abort()
    this.live?.controller.abort()
    this.check?.controller.abort()
    await Promise.all([this.processing, this.check?.done])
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

  private finish(job: Job, state: Job['state'], note?: string) {
    transact(this.db, () => {
      const inFlight = this.db.prepare("UPDATE job_targets SET state = 'uncertain', reason = 'Dispatch interrupted' WHERE job_id = ? AND state = 'in_flight'").run(job.id).changes
      const count = this.db.prepare("UPDATE job_targets SET state = 'cancelled' WHERE job_id = ? AND state = 'pending'").run(job.id).changes
      job.cancelled += Number(count)
      if (inFlight) job.uncertain = (job.uncertain ?? 0) + Number(inFlight)
      job.state = state
      job.retryAt = null
      job.note = note ?? (inFlight ? 'The app stopped during a Discord request. Check the channel before starting another deletion.' : undefined)
      this.save(job)
      audit(this.db, (job.mode === 'discord' ? 'Live job ' : 'Fixture job ') + state.replaceAll('_', ' '),
        '#' + job.channelName + ' · ' + job.deleted + ' deleted · ' + (job.bulkAcknowledged ?? 0) + ' bulk acknowledged · '
        + job.skipped + ' skipped · ' + job.failed + ' failed · ' + (job.uncertain ?? 0) + ' uncertain · ' + job.cancelled + ' stopped',
        job.id)
    })
    this.jobFilters.delete(job.id)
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
          if (this.provider.mode === 'discord') await this.runLive(next, this.provider)
          else await this.runFixture(next, this.provider)
        } catch {
          this.finish(this.get(next.id), 'interrupted')
        }
      }
    }).finally(() => { this.processing = undefined })
  }

  private async runFixture(row: StoredJob, provider: DiscordProvider & FixtureDeletionPort) {
    let job = this.decode(row)
    job.state = 'running'
    this.save(job)
    this.publish(job)
    const pending = this.pending(job.id)
    const available: Message[] = []
    for (const id of pending) {
      const current = await provider.find(row.channel_id, id)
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
    if (missing.length) this.applyFixture(job, row.channel_id, missing, provider)
    for (const batch of plan) {
      if (!this.dispatchAllowed(row, job)) return
      for (let attempt = 0; attempt < 3; attempt++) {
        const retry = provider.retryDelay(row.channel_id, batch, attempt)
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
      this.applyFixture(job, row.channel_id, batch, provider)
    }
    if (!this.dispatchAllowed(row, job)) return
    this.finish(job, job.failed || job.skipped ? 'completed_with_issues' : 'completed')
  }

  private async runLive(row: StoredJob, provider: LiveDiscordProvider) {
    const controller = new AbortController()
    this.live = { id: row.id, controller }
    const job = this.get(row.id)
    job.state = 'running'
    this.save(job)
    this.publish(job)
    const canContinue = () => !this.closing && !controller.signal.aborted && this.get(row.id).state !== 'cancelling'
      && this.sessionActive(row.owner_session)
    try {
      const note = await deleteLiveTargets(provider, {
        channel: row.channel_id, jobId: row.id, ids: this.pending(row.id), filters: this.jobFilters.get(row.id),
        signal: controller.signal, canContinue,
        markDispatch: ids => this.markTargets(row.id, ids, 'in_flight'),
        markPending: ids => this.markTargets(row.id, ids, 'pending'),
        record: (ids, outcome, reason) => this.recordLive(row.id, ids, outcome, reason),
        wait: async milliseconds => {
          if (!canContinue()) return false
          const current = this.get(row.id)
          current.state = 'rate_limited'
          const retryAt = discordRetryAt(milliseconds)
          current.retryAt = retryAt
          this.save(current)
          this.publish(current)
          await waitUntil(retryAt, controller.signal, canContinue)
          if (!canContinue()) return false
          current.state = 'running'
          current.retryAt = null
          this.save(current)
          this.publish(current)
          return true
        },
      })
      const current = this.get(row.id)
      if (current.state === 'cancelling') this.finish(current, 'cancelled', note)
      else if (note || !canContinue()) this.finish(current, 'interrupted', note ?? 'The owner session or application stopped.')
      else this.finish(current, current.skipped || current.failed || current.uncertain ? 'completed_with_issues' : 'completed')
    } finally {
      this.live = undefined
    }
  }

  private markTargets(jobId: string, ids: string[], state: 'in_flight' | 'pending') {
    const update = this.db.prepare('UPDATE job_targets SET state = ? WHERE job_id = ? AND message_id = ?')
    transact(this.db, () => { for (const id of ids) update.run(state, jobId, id) })
  }

  private recordLive(jobId: string, ids: string[], outcome: TargetOutcome, reason?: string) {
    const job = this.get(jobId)
    const statement = this.db.prepare("UPDATE job_targets SET state = ?, reason = ? WHERE job_id = ? AND message_id = ? AND state IN ('pending', 'in_flight')")
    transact(this.db, () => {
      for (const id of ids) {
        if (!statement.run(outcome, reason ?? null, jobId, id).changes) continue
        job[outcome] = (job[outcome] ?? 0) + 1
        if (reason && job.failureDetails.length < 10) job.failureDetails.push({ id, reason })
      }
      this.save(job)
    })
    this.publish(job)
  }

  private sessionActive(id: string) {
    return Boolean(this.db.prepare('SELECT 1 FROM sessions WHERE id = ? AND expires_at > ?').get(id, Date.now()))
  }

  private dispatchAllowed(row: StoredJob, job: Job) {
    if (job.state === 'cancelling' || this.closing) {
      this.finish(job, this.closing ? 'interrupted' : 'cancelled')
      return false
    }
    if (!this.sessionActive(row.owner_session)) {
      this.finish(job, 'interrupted')
      return false
    }
    return true
  }

  private applyFixture(job: Job, channelId: string, batch: string[], provider: FixtureDeletionPort) {
    const update = this.db.prepare('UPDATE job_targets SET state = ?, reason = ? WHERE job_id = ? AND message_id = ?')
    transact(this.db, () => {
      for (const id of batch) {
        const result = provider.remove(channelId, id)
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

function discordRetryAt(milliseconds = 1000) {
  return Date.now() + (Number.isFinite(milliseconds) && milliseconds > 0 ? Math.max(250, milliseconds) : 1000)
}

async function waitUntil(retryAt: number, signal: AbortSignal, canContinue: () => boolean) {
  while (canContinue() && retryAt > Date.now()) {
    await delay(Math.min(30_000, Math.max(1, retryAt - Date.now())), undefined, { signal }).catch((error: NodeJS.ErrnoException) => {
      if (error.name !== 'AbortError') throw error
    })
  }
}
