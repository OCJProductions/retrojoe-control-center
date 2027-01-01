import type { Filters, Message, Selection } from './model.ts'

export function matchesMessage(message: Message, filters: Filters): boolean {
  return (!filters.authorId || message.author.id === filters.authorId)
    && (!filters.authorKind || message.author.kind === filters.authorKind)
    && (!filters.keyword || message.content.toLowerCase().includes(filters.keyword.toLowerCase()))
    && (!filters.after || message.timestamp >= filters.after)
    && (!filters.before || message.timestamp < filters.before)
    && (!filters.type || message.type === filters.type)
    && (!filters.attachment || message.attachments.some(item => item.kind === filters.attachment))
    && (filters.pinned === undefined || message.pinned === filters.pinned)
}

export function toggleMessage(selection: Selection, id: string): Selection {
  return {
    scope: selection.scope,
    ids: selection.ids.includes(id) ? selection.ids.filter(value => value !== id) : [...selection.ids, id],
  }
}

export function selectRange(selection: Selection, ids: string[]): Selection {
  return { scope: selection.scope, ids: [...new Set([...selection.ids, ...ids])] }
}

export function planDeletion(ids: { id: string; timestamp: string }[], now: number): string[][] {
  const recent: string[] = []
  const individual: string[][] = []
  const threshold = now - 14 * 86_400_000 + 60_000
  for (const message of ids) {
    if (Date.parse(message.timestamp) > threshold) recent.push(message.id)
    else individual.push([message.id])
  }
  const batches: string[][] = []
  for (let start = 0; start < recent.length; start += 100) batches.push(recent.slice(start, start + 100))
  return [...batches, ...individual]
}

// Keep fixture media on this origin and out of arbitrary Discord message values.
export function safeFixtureMedia(url: string | undefined) {
  return url && /^\/fixtures\/[a-z0-9][a-z0-9-]*\.(?:webp|png|jpg)$/.test(url) ? url : undefined
}
