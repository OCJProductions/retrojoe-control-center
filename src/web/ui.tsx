import { AudioLines, Bot, FileText, Link2, Music, Pin, Video } from 'lucide-react'
import type { Author, Message } from '../shared/model.ts'
import { safeDiscordMedia, safeFixtureMedia } from '../shared/messages.ts'

const timestamp = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export function formatTime(value: string | number) {
  return timestamp.format(new Date(value))
}

export function Brand({ live = false }: { live?: boolean }) {
  return <div className="brand">
    <div className="brand-mark"><AudioLines size={22} strokeWidth={2.4} /></div>
    <div><strong>{live ? 'RetroJoe' : 'Stoner Joe'}</strong><small>DISCORD CONTROL CENTER</small></div>
  </div>
}

export function Avatar({ author }: { author: Author }) {
  const avatar = safeDiscordMedia(author.avatarUrl, 'avatar')
  if (avatar) return <span className="avatar avatar-live" aria-hidden><img src={avatar} alt="" loading="lazy" referrerPolicy="no-referrer" /></span>
  if (author.kind === 'bot') return <span className="avatar avatar-bot" aria-hidden><Bot size={19} /></span>
  if (author.kind === 'webhook') return <span className="avatar avatar-webhook" aria-hidden><Link2 size={17} /></span>
  if (author.color === 7) return <span className="avatar avatar-live" aria-hidden>{author.initials}</span>
  return <span className={'avatar avatar-human avatar-' + author.color} aria-hidden>
    <span>{author.initials}</span>
  </span>
}

export function MessageRow({ message, selected, onSelect, showMedia }: {
  message: Message
  selected: boolean
  onSelect: (shift: boolean) => void
  showMedia: boolean
}) {
  return <article className={'message-row' + (selected ? ' message-selected' : '')} onClick={event => {
    if ((event.ctrlKey || event.metaKey || event.shiftKey) && !(event.target as HTMLElement).closest('a,input,button')) {
      event.preventDefault()
      onSelect(event.shiftKey)
    }
  }}>
    <input className="check" type="checkbox" checked={selected} aria-label={'Select message by ' + message.author.name}
      onChange={() => {}} onClick={event => onSelect(event.shiftKey)} />
    <Avatar author={message.author} />
    <div className="message-body">
      <div className="message-meta">
        <strong>{message.author.name}</strong>
        {message.author.kind === 'human'
          ? <span className="human-label">Human</span>
          : <span className={'author-tag ' + message.author.kind}>{message.author.kind === 'bot' ? 'BOT' : 'WEBHOOK'}</span>}
        {message.type === 'system' && <span className="muted system-label">System</span>}
        {message.pinned && <span className="pin-label" title="Pinned and protected"><Pin size={12} /> Pinned</span>}
        <time dateTime={message.timestamp}>{formatTime(message.timestamp)}</time>
      </div>
      <div className="message-text">{message.content}{message.edited && <span className="edited"> (edited)</span>}</div>
      {(message.embeds ?? (message.embed ? [message.embed] : [])).map((embed, index) => <div className="embed" key={index}>
        <strong>{embed.title}</strong>
        <div>{embed.description}</div>
        <small>{embed.footer}</small>
      </div>)}
      {message.attachments.map(item => {
        const url = safeFixtureMedia(item.url) ?? safeDiscordMedia(item.url, 'attachment')
        const Icon = item.kind === 'audio' ? Music : item.kind === 'video' ? Video : FileText
        return url && item.kind === 'image' && showMedia
          ? <a className="image-attachment" href={url} target="_blank" rel="noreferrer" key={item.name}>
            <img src={url} alt={'Attachment ' + item.name} loading="lazy" referrerPolicy="no-referrer" />
            <span>{item.name}</span>
          </a>
          : url ? <a className="file-attachment" href={url} target="_blank" rel="noreferrer" key={item.name}>
            <Icon size={16} /><span>{item.name}</span><small>{item.size}</small>
          </a> : <div className="file-attachment" key={item.name}>
            <Icon size={16} /><span>{item.name}</span><small>{item.size}</small>
          </div>
      })}
    </div>
  </article>
}
