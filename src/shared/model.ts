export const version = '0.2.1'
export const pageSizes = [12, 25, 50, 100] as const
export type PageSize = typeof pageSizes[number]
export type WorkspaceMode = 'fixture' | 'discord'

export type AuthorKind = 'human' | 'bot' | 'webhook'
export type AttachmentKind = 'image' | 'file' | 'audio' | 'video'
export type MessageType = 'default' | 'system'
export type ViewScope = 'explicit' | 'loaded' | 'matching' | 'channel'
export type JobState = 'queued' | 'running' | 'rate_limited' | 'cancelling' | 'cancelled' | 'completed' | 'completed_with_issues' | 'interrupted'

export interface Author {
  id: string
  name: string
  kind: AuthorKind
  initials: string
  color: number
  avatarUrl?: string
}

export interface Attachment {
  name: string
  kind: AttachmentKind
  size: string
  url?: string
}

export interface Message {
  id: string
  channelId: string
  author: Author
  timestamp: string
  edited: boolean
  pinned: boolean
  type: MessageType
  content: string
  attachments: Attachment[]
  embed?: { title: string; description: string; footer: string }
  embeds?: NonNullable<Message['embed']>[]
}

export interface Channel {
  id: string
  name: string
  description: string
  category: string
  kind: 'text' | 'announcement' | 'thread' | 'voice' | 'forum'
  readable: boolean
  deletable?: boolean
}

export interface Guild {
  id: string
  name: string
  initials: string
  channels: Channel[]
}

export interface Filters {
  authorId?: string
  authorKind?: AuthorKind
  keyword?: string
  after?: string
  before?: string
  type?: MessageType
  attachment?: AttachmentKind
  pinned?: boolean
}

export interface MessagePage {
  viewId: string
  messages: Message[]
  cursor: string | null
  offset: number
  authors: Author[]
  total: number
  channelTotal: number
  cutoff: string
  scanned: number
  channelComplete: boolean
  coverage: 'complete_fixture' | 'complete' | 'partial' | 'scan_limit'
}

export type HistoryProgress = Pick<MessagePage, 'scanned' | 'total' | 'channelTotal' | 'channelComplete' | 'coverage'>

export interface Selection {
  scope: ViewScope
  ids: string[]
}

export interface Preview {
  id: string
  scope: ViewScope
  channelId: string
  channelName: string
  selected: number
  eligible: number
  pinned: number
  missing: number
  bulk: number
  individual: number
  cutoff: string
  expiresAt: number
  challenge: string | null
  sample: Pick<Message, 'id' | 'content' | 'pinned'>[]
  mode?: WorkspaceMode
  targetIds?: string[]
}

export interface Job {
  id: string
  channelName: string
  state: JobState
  total: number
  deleted: number
  bulkAcknowledged?: number
  uncertain?: number
  failed: number
  skipped: number
  cancelled: number
  failureDetails: { id: string; reason: string }[]
  retryAt: number | null
  revision: number
  createdAt: number
  mode?: WorkspaceMode
  note?: string
  reconciliation?: {
    state: 'checking' | 'complete' | 'interrupted'
    checked: number
    present: number
    absent: number
    at: number
    retryAt: number | null
    note?: string
  }
}

export interface Activity {
  id: number
  at: number
  action: string
  detail: string
  jobId: string | null
}

export interface Status {
  mode: WorkspaceMode
  version: string
  liveDiscord: boolean
  database: 'ready'
  worker: 'ready'
  bot?: { id: string; name: string; guildId: string; messageContent: boolean }
  deleteEnabled?: boolean
  desktop?: boolean
}

export const terminalStates: readonly JobState[] = ['cancelled', 'completed', 'completed_with_issues', 'interrupted']

export function isTerminal(state: JobState) {
  return terminalStates.includes(state)
}
