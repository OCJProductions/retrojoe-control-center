import { matchesMessage, planDeletion } from '../shared/messages.ts'
import type { Filters, Message } from '../shared/model.ts'
import { DiscordFailure, messageAgeTimestamp } from './discord.ts'
import type { LiveDiscordProvider } from './discord.ts'
import { RequestError } from './views.ts'

export type TargetOutcome = 'deleted' | 'bulkAcknowledged' | 'skipped' | 'failed' | 'uncertain'

interface LiveWork {
  channel: string
  jobId: string
  ids: string[]
  filters?: Filters
  signal: AbortSignal
  canContinue(): boolean
  markDispatch(ids: string[]): void
  markPending(ids: string[]): void
  record(ids: string[], outcome: TargetOutcome, reason?: string): void
  wait(milliseconds: number): Promise<boolean>
}

const ageOf = (id: string) => ({ id, timestamp: new Date(messageAgeTimestamp(id)).toISOString() })

export async function deleteLiveTargets(provider: LiveDiscordProvider, work: LiveWork): Promise<string | undefined> {
  // Small recent-message groups limit the age of checks on the first target.
  const groups = planDeletion(work.ids.map(ageOf), Date.now()).flatMap(group => {
    const chunks: string[][] = []
    for (let index = 0; index < group.length; index += 8) chunks.push(group.slice(index, index + 8))
    return chunks
  })

  async function dispatch(targets: string[], forceSingle = false): Promise<string | undefined> {
    let pending = targets
    for (let attempt = 0; attempt < 4; attempt++) {
      if (!pending.length || !work.canContinue()) return undefined
      const checked: Message[] = []
      await provider.authorize(work.channel, true, work.signal)
      for (const id of pending) {
        if (!work.canContinue()) return undefined
        const current = await provider.find(work.channel, id)
        if (!current) work.record([id], 'skipped', 'Already absent')
        else if (current.id !== id || current.channelId !== work.channel) throw new RequestError(502, 'Discord returned a different target.')
        else if (current.pinned) work.record([id], 'skipped', 'Pinned message protected')
        else if (work.filters && !matchesMessage(current, work.filters)) work.record([id], 'skipped', 'Message no longer matches the reviewed filters')
        else checked.push(current)
      }
      if (!checked.length || !work.canContinue()) return undefined
      const pins = await provider.pins(work.channel)
      const ready = checked.filter(message => {
        if (!pins.has(message.id)) return true
        work.record([message.id], 'skipped', 'Pinned message protected')
        return false
      })
      if (!ready.length || !work.canContinue()) return undefined
      const requests = forceSingle ? ready.map(message => [message.id]) : planDeletion(ready.map(message => ageOf(message.id)), Date.now())
      if (requests.length > 1) {
        for (const request of requests) {
          const stop = await dispatch(request, true)
          if (stop || !work.canContinue()) return stop
        }
        return undefined
      }

      const ids = requests[0]
      work.markDispatch(ids)
      try {
        await provider.dispatch(work.channel, ids, work.jobId, work.signal)
      } catch (error) {
        if (error instanceof DiscordFailure) {
          if (error.status === 429) {
            work.markPending(ids)
            const wait = Math.max(250, error.wait || 1000)
            if (attempt === 3 || wait > 60_000) return 'Discord rate limit exceeded the job’s retry window. Review the remaining messages.'
            if (!await work.wait(wait)) return undefined
            pending = ids
            continue
          }
          if (error.status === 400 && (error.code === 50034 || error.code === 50021) && ids.length > 1) {
            work.markPending(ids)
            for (const id of ids) {
              const stop = await dispatch([id], true)
              if (stop || !work.canContinue()) return stop
            }
            return undefined
          }
          if (error.status === 404 && error.code === 10008 && ids.length === 1) {
            work.record(ids, 'skipped', 'Already absent')
            return undefined
          }
          if (error.status >= 400 && error.status < 500) {
            work.record(ids, 'failed', 'Discord rejected this request (HTTP ' + error.status + ').')
            return [401, 403, 404].includes(error.status) ? 'Discord access changed. Review permissions before trying again.' : undefined
          }
        }
        if (error instanceof RequestError) {
          work.record(ids, 'failed', 'Live delete authorization did not pass.')
          return 'Live delete authorization changed.'
        }
        work.record(ids, 'uncertain', 'Discord did not acknowledge the request. Check the channel before trying again.')
        return 'A request had an uncertain result. Refresh the channel and review it before attempting another deletion.'
      }
      work.record(ids, ids.length === 1 ? 'deleted' : 'bulkAcknowledged')
      return undefined
    }
    return undefined
  }

  try {
    for (const group of groups) {
      if (!work.canContinue()) return undefined
      const stop = await dispatch(group)
      if (stop) return stop
    }
  } catch {
    return work.canContinue() ? 'A required permission, message, or pin check could not be completed. No further deletes were sent.' : undefined
  }
  return undefined
}
