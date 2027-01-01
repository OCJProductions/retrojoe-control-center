import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import {
  ArrowLeft, ArrowRight, ChevronDown, FlaskConical, Hash, Layers3, ListFilter, LoaderCircle,
  LockKeyhole, RefreshCw, Search, ShieldCheck, SquareCheck, Trash2,
} from 'lucide-react'
import type { Channel, Filters, Job, MessagePage, Preview, Selection, ViewScope } from '../shared/model.ts'
import { selectRange, toggleMessage } from '../shared/messages.ts'
import { api, errorMessage } from './api.ts'
import { PreviewDialog, scopeLabels } from './Jobs.tsx'
import { formatTime, MessageRow } from './ui.tsx'

interface Draft {
  keyword: string
  authorId: string
  authorKind: string
  type: string
  attachment: string
  start: string
  end: string
  pinned: string
}
const emptyDraft: Draft = { keyword: '', authorId: '', authorKind: '', type: '', attachment: '', start: '', end: '', pinned: '' }
const emptySelection: Selection = { scope: 'explicit', ids: [] }
const integer = new Intl.NumberFormat()

function localDate(date: string, next = false) {
  const value = new Date(date + 'T00:00:00')
  if (next) value.setDate(value.getDate() + 1)
  return value.toISOString()
}

function filtersFor(draft: Draft): Filters {
  return {
    keyword: draft.keyword.trim() || undefined,
    authorId: draft.authorId || undefined,
    authorKind: (draft.authorKind || undefined) as Filters['authorKind'],
    type: (draft.type || undefined) as Filters['type'],
    attachment: (draft.attachment || undefined) as Filters['attachment'],
    after: draft.start ? localDate(draft.start) : undefined,
    before: draft.end ? localDate(draft.end, true) : undefined,
    pinned: draft.pinned ? draft.pinned === 'pinned' : undefined,
  }
}

export function MessageManager({ channel, guildName, refreshToken, showMedia, onJob, jobPanel }: {
  channel: Channel
  guildName: string
  refreshToken: number
  showMedia: boolean
  onJob: (job: Job) => void
  jobPanel: ReactNode
}) {
  const [draft, setDraft] = useState(emptyDraft)
  const [applied, setApplied] = useState<Filters>({})
  const [advanced, setAdvanced] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const [pages, setPages] = useState<MessagePage[]>([])
  const [pageIndex, setPageIndex] = useState(0)
  const [selection, setSelection] = useState<Selection>(emptySelection)
  const [loading, setLoading] = useState(channel.readable)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState<Preview | null>(null)
  const anchor = useRef<string | undefined>(undefined)
  const list = useRef<HTMLDivElement>(null)
  const current = useRef<string | undefined>(undefined)
  const operation = useRef(0)

  const base = '/channels/' + channel.id
  const first = loading ? undefined : pages[0]
  const page = loading ? undefined : pages[pageIndex]
  const loaded = pages.flatMap(item => item.messages.map(message => message.id))
  const allMatching = selection.scope === 'matching' || selection.scope === 'channel'
  const selectedCount = allMatching ? Math.max(0, (selection.scope === 'channel' ? first?.channelTotal ?? 0 : first?.total ?? 0) - selection.ids.length)
    : selection.ids.length
  const appliedCount = Object.values(applied).filter(value => value !== undefined).length

  useEffect(() => {
    setSelection(emptySelection)
    setPreview(null)
    setPages([])
    setPageIndex(0)
    setError('')
    setBusy(false)
    anchor.current = undefined
    current.current = undefined
    operation.current++
    if (!channel.readable) return
    const controller = new AbortController()
    setLoading(true)
    api<MessagePage>(base + '/views', { method: 'POST', body: applied, signal: controller.signal })
      .then(next => {
        if (controller.signal.aborted) return
        current.current = next.viewId
        setPages([next])
      }, error => { if (!controller.signal.aborted) setError(errorMessage(error)) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => { controller.abort(); operation.current++ }
  }, [applied, base, channel.readable, refresh, refreshToken])

  useEffect(() => { list.current?.scrollTo({ top: 0 }) }, [pageIndex, first?.viewId])

  function change(key: keyof Draft, value: string) {
    setDraft(previous => ({ ...previous, [key]: value }))
  }

  function resetAllowed() {
    return !selectedCount || window.confirm('Clear the current selection and refresh this message view?')
  }

  function apply(event: FormEvent) {
    event.preventDefault()
    if (draft.start && draft.end && draft.start > draft.end) {
      setError('The start date must be on or before the end date.')
      return
    }
    if (resetAllowed()) {
      setLoading(true)
      setApplied(filtersFor(draft))
    }
  }

  function clearFilters() {
    if (!resetAllowed()) return
    setLoading(true)
    setDraft(emptyDraft)
    setApplied({})
  }

  function pickScope(scope: ViewScope) {
    anchor.current = undefined
    setSelection({ scope, ids: scope === 'loaded' ? loaded : [] })
  }

  async function toggle(id: string, shift: boolean) {
    if (!first || busy) return
    if (shift && anchor.current && anchor.current !== id) {
      const revision = operation.current
      setBusy(true)
      try {
        const query = new URLSearchParams({ view: first.viewId, anchor: anchor.current, endpoint: id })
        const ids = await api<string[]>(base + '/range?' + query)
        if (revision !== operation.current) return
        setSelection(previous => allMatching
          ? { ...previous, ids: previous.ids.filter(item => !ids.includes(item)) }
          : selectRange(previous, ids))
        anchor.current = id
      } catch (error) {
        if (revision === operation.current) setError(errorMessage(error))
      } finally {
        if (revision === operation.current) setBusy(false)
      }
      return
    }
    setSelection(previous => toggleMessage(previous, id))
    anchor.current = id
  }

  async function nextPage() {
    if (!page || busy) return
    if (pages[pageIndex + 1]) {
      setPageIndex(pageIndex + 1)
      return
    }
    if (!page.cursor) return
    const revision = operation.current
    setBusy(true)
    try {
      const query = new URLSearchParams({ view: page.viewId, cursor: page.cursor })
      const next = await api<MessagePage>(base + '/messages?' + query)
      if (revision !== operation.current) return
      setPages(previous => [...previous, next])
      setPageIndex(pageIndex + 1)
    } catch (error) {
      if (revision === operation.current) setError(errorMessage(error))
    } finally {
      if (revision === operation.current) setBusy(false)
    }
  }

  async function review() {
    if (!first || !selectedCount || busy) return
    const revision = operation.current
    setBusy(true)
    setError('')
    try {
      const result = await api<Preview>('/deletion-previews', {
        method: 'POST', body: { channelId: channel.id, viewId: first.viewId, selection },
      })
      if (revision === operation.current && current.current === first.viewId) setPreview(result)
    } catch (error) {
      if (revision === operation.current) setError(errorMessage(error))
    } finally {
      if (revision === operation.current) setBusy(false)
    }
  }

  const scopeOptions = [
    { scope: 'loaded' as const, title: 'Loaded messages', detail: 'Pages opened in this view', count: loaded.length, Icon: SquareCheck },
    { scope: 'matching' as const, title: 'Matching messages', detail: 'All results across history', count: first?.total ?? 0, Icon: ListFilter },
    { scope: 'channel' as const, title: 'Entire channel', detail: 'All messages, regardless of filters', count: first?.channelTotal ?? 0, Icon: Layers3 },
  ]

  return <>
    <header className="page-title">
      <div><div className="eyebrow">{guildName}</div><h1>Message Manager</h1>
        <p>Browse, filter, and review channel messages.</p></div>
      <button className="button" disabled={loading || !channel.readable} onClick={() => {
        if (resetAllowed()) {
          setLoading(true)
          setRefresh(value => value + 1)
        }
      }}>
        <RefreshCw size={16} /> Refresh
      </button>
    </header>
    <div className="manager-layout">
      <div className="workspace">
        <section className="panel channel-panel" aria-label={'Channel ' + channel.name}>
          <div className="channel-heading"><div className="channel-icon"><Hash size={24} /></div>
            <div><h2>{channel.name}</h2><p>{channel.description}</p></div>
            {first && <span className="count-pill">{integer.format(first.channelTotal)} messages</span>}
          </div>
          {channel.readable && <form onSubmit={apply} className="filters">
            <div className="search-row">
              <label className="search"><Search size={17} /><input aria-label="Keyword" placeholder="Search message content…" maxLength={300}
                value={draft.keyword} onChange={event => change('keyword', event.target.value)} /></label>
              <button className={advanced ? 'button pressed' : 'button'} type="button" aria-expanded={advanced} onClick={() => setAdvanced(value => !value)}>
                <ListFilter size={16} /> Filters{appliedCount > 0 && <span className="filter-count">{appliedCount}</span>}<ChevronDown size={13} />
              </button>
              <button className="button primary" type="submit" disabled={loading}>Search</button>
            </div>
            <div className="quick-filters">
              <select aria-label="Author" value={draft.authorId} onChange={event => change('authorId', event.target.value)}>
                <option value="">All authors</option>{first?.authors.map(author => <option key={author.id} value={author.id}>{author.name}</option>)}
              </select>
              <select aria-label="Author kind" value={draft.authorKind} onChange={event => change('authorKind', event.target.value)}>
                <option value="">All sources</option><option value="human">Human</option><option value="bot">Bot</option><option value="webhook">Webhook</option>
              </select>
              <select aria-label="Message type" value={draft.type} onChange={event => change('type', event.target.value)}>
                <option value="">All message types</option><option value="default">Regular</option><option value="system">System</option>
              </select>
              <select aria-label="Attachment type" value={draft.attachment} onChange={event => change('attachment', event.target.value)}>
                <option value="">Any attachment</option><option value="image">Images</option><option value="file">Files</option>
                <option value="audio">Audio</option><option value="video">Video</option>
              </select>
              {appliedCount > 0 && <button type="button" className="text-button" onClick={clearFilters}>Clear filters</button>}
            </div>
            {advanced && <div className="advanced-filters">
              <label className="field">From date<input type="date" value={draft.start} onChange={event => change('start', event.target.value)} /></label>
              <label className="field">Through date<input type="date" value={draft.end} onChange={event => change('end', event.target.value)} /></label>
              <label className="field">Pin state<select value={draft.pinned} onChange={event => change('pinned', event.target.value)}>
                <option value="">Any pin state</option><option value="pinned">Pinned</option><option value="unpinned">Unpinned</option>
              </select></label>
            </div>}
          </form>}
        </section>

        {error && <p className="error banner" role="alert">{error}</p>}
        <section className="panel message-panel" aria-label="Channel messages">
          <div className="list-heading">
            <h2>Messages</h2>
            {first && <span className="coverage" title={'Snapshot taken ' + formatTime(first.cutoff)}>
              <span className="dot" /> Complete fixture history
            </span>}
            {first && <span className="result-count">{integer.format(first.total)} {appliedCount ? 'matching' : 'results'}</span>}
          </div>
          <div className="message-list" ref={list} aria-busy={loading}>
            {!channel.readable && <div className="empty"><LockKeyhole size={25} /><strong>Channel history unavailable</strong>
              <p>The fixture bot has no read access to this channel.</p></div>}
            {loading && <div className="empty"><LoaderCircle size={24} className="spin" /><strong>Loading messages</strong></div>}
            {!loading && !!page && !page.messages.length && <div className="empty"><Search size={25} />
              <strong>{appliedCount ? 'No matching messages' : 'This channel is empty'}</strong>
              {appliedCount > 0 && <button className="button" onClick={clearFilters}>Clear filters</button>}</div>}
            {!loading && page?.messages.map(message => <MessageRow key={message.id} message={message} showMedia={showMedia}
              selected={allMatching ? !selection.ids.includes(message.id) : selection.ids.includes(message.id)}
              onSelect={shift => void toggle(message.id, shift)} />)}
          </div>
          {page && page.total > 0 && <footer className="pagination">
            <span>{page.offset + 1}–{page.offset + page.messages.length} of {page.total} <span className="loaded-count">· {loaded.length} loaded</span></span>
            <div><button className="button" onClick={() => setPageIndex(pageIndex - 1)} disabled={!pageIndex || busy}><ArrowLeft size={15} /> Previous</button>
              <button className="button" onClick={() => void nextPage()} disabled={!page.cursor || busy}>Next <ArrowRight size={15} /></button></div>
          </footer>}
        </section>
      </div>
      <aside className="inspector">
        <section className="panel selection-panel">
          <div className="panel-header"><div><h2>Selection</h2><p>Choose which messages to review.</p></div><SquareCheck size={18} /></div>
          <div className="selection-current">
            <div aria-live="polite"><strong>{integer.format(selectedCount)}</strong><span> selected</span></div>
            <button className="text-button" onClick={() => pickScope('explicit')} disabled={!selectedCount && selection.scope === 'explicit'}>Clear</button>
            <small>{scopeLabels[selection.scope]}</small>
          </div>
          <div className="scope-options" aria-label="Selection scopes">
            {scopeOptions.map(({ scope, title, detail, count, Icon }) => <button type="button" key={scope}
              className={'scope-option' + (selection.scope === scope ? ' active' : '')}
              aria-pressed={selection.scope === scope} disabled={!count || busy || loading} onClick={() => pickScope(scope)}>
              <Icon size={17} /><span><strong>{title}</strong><small>{detail}</small></span><span className="scope-count">{count}</span>
            </button>)}
          </div>
          <div className="selection-actions">
            <div className="pin-note"><ShieldCheck size={15} /> Pinned messages are protected</div>
            <button className="button primary full" onClick={() => void review()} disabled={!selectedCount || loading || busy}>
              <Trash2 size={16} /> Preview deletion
            </button>
            <p className="shortcut-hint"><kbd>Ctrl</kbd> toggle <span>·</span> <kbd>Shift</kbd> select range</p>
          </div>
        </section>
        {jobPanel ?? <div className="fixture-note"><FlaskConical size={17} /><span><strong>Fixture workspace</strong><small>Changes affect simulated messages only.</small></span></div>}
      </aside>
    </div>
    {preview && <PreviewDialog preview={preview} onClose={() => setPreview(null)} onJob={job => {
      setPreview(null)
      pickScope('explicit')
      onJob(job)
    }} />}
  </>
}
