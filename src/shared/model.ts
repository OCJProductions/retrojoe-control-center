export const version = '0.1.0'
export const pageSize = 12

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
}

export interface Channel {
  id: string
  name: string
  description: string
  category: string
  kind: 'text' | 'announcement' | 'thread'
  readable: boolean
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
  coverage: 'complete_fixture'
}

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
}

export interface Job {
  id: string
  channelName: string
  state: JobState
  total: number
  deleted: number
  failed: number
  skipped: number
  cancelled: number
  failureDetails: { id: string; reason: string }[]
  retryAt: number | null
  revision: number
  createdAt: number
}

export interface Activity {
  id: number
  at: number
  action: string
  detail: string
  jobId: string | null
}

export interface Status {
  mode: 'fixture'
  version: string
  liveDiscord: false
  database: 'ready'
  worker: 'ready'
}

export const terminalStates: readonly JobState[] = ['cancelled', 'completed', 'completed_with_issues', 'interrupted']

export function isTerminal(state: JobState) {
  return terminalStates.includes(state)
}
