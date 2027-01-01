import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import {
  Activity as ActivityIcon, ChevronDown, ChevronRight, CircleHelp, FlaskConical, Hash, LayoutList,
  LockKeyhole, LogOut, Megaphone, PanelLeft, Radio, RefreshCw, Server, Settings, ShieldCheck,
} from 'lucide-react'
import type { Activity, Channel, Guild, Job, Status, WorkspaceMode } from '../shared/model.ts'
import { api, errorMessage, useSessionToken } from './api.ts'
import { JobPanel, jobLabels } from './Jobs.tsx'
import { MessageManager } from './MessageManager.tsx'
import { Brand, formatTime } from './ui.tsx'

type SessionInfo = { authenticated: boolean; csrf?: string; mode?: WorkspaceMode }
type Tab = 'messages' | 'activity' | 'settings'

function SignIn({ onSignIn, live }: { onSignIn: (data: SessionInfo) => void; live: boolean }) {
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      onSignIn(await api<SessionInfo>('/session', { method: 'POST', body: { key: key.trim() } }))
    } catch (error) {
      setError(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }
  return <main className="entry">
    <section className="panel login-card">
      <Brand live={live} />
      <span className="environment">{live ? <Radio size={14} /> : <FlaskConical size={14} />} {live ? 'Live Discord' : 'Fixture mode'}</span>
      <h1>Owner sign-in</h1>
      <p>Enter the owner key from <code>{live ? '.data/retrojoe/local-access.txt' : '.data/local-access.txt'}</code>.</p>
      <form onSubmit={event => void submit(event)}>
        <label className="field">Local access key<input type="password" value={key}
          autoComplete="current-password" required maxLength={128} onChange={event => setKey(event.target.value)} /></label>
        {error && <p role="alert" className="error">{error}</p>}
        <button className="button primary full" disabled={busy || !key.trim()}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </section>
  </main>
}

export function App() {
  const [session, setSession] = useState<SessionInfo | null>(null)
  const [sessionError, setSessionError] = useState('')
  function applySession(value: SessionInfo) {
    useSessionToken(value.csrf)
    setSession(value)
  }

  useEffect(() => {
    const controller = new AbortController()
    const launch = /^#open=([A-Za-z0-9_-]{43})$/.exec(window.location.hash)?.[1]
    if (launch) window.history.replaceState(null, '', window.location.pathname + window.location.search)
    const readSession = () => api<SessionInfo>('/session', { signal: controller.signal })
    const open = launch
      ? api<SessionInfo>('/desktop/open', { method: 'POST', body: { ticket: launch }, signal: controller.signal }).catch(readSession)
      : readSession()
    open.then(applySession, error => {
      if (!controller.signal.aborted) setSessionError(errorMessage(error))
    })
    const expired = () => { useSessionToken(); setSession(value => ({ authenticated: false, mode: value?.mode })) }
    window.addEventListener('joe-session-expired', expired)
    return () => { controller.abort(); window.removeEventListener('joe-session-expired', expired) }
  }, [])
  useEffect(() => {
    document.title = (session?.mode === 'discord' ? 'RetroJoe' : 'Stoner Joe') + ' · Discord Control Center'
  }, [session?.mode])

  if (session === null) return <main className="entry"><section className="panel login-card">
    <Brand /><p role="status">{sessionError || 'Connecting to the local dashboard…'}</p>
    {sessionError && <button className="button" onClick={() => window.location.reload()}>Retry</button>}
  </section></main>
  const live = session.mode === 'discord'
  if (!session.authenticated) return <SignIn onSignIn={applySession} live={live} />
  return <Dashboard live={live} onSignOut={() => applySession({ authenticated: false, mode: session.mode })} />
}

function Dashboard({ onSignOut, live }: { onSignOut: () => void; live: boolean }) {
  const [guilds, setGuilds] = useState<Guild[]>([])
  const [guildId, setGuildId] = useState('')
  const [channelId, setChannelId] = useState('')
  const [tab, setTab] = useState<Tab>('messages')
  const [status, setStatus] = useState<Status | null>(null)
  const [connection, setConnection] = useState<'connecting' | 'online' | 'offline'>('connecting')
  const [job, setJob] = useState<Job | null>(null)
  const [refreshToken, setRefreshToken] = useState(0)
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [menu, setMenu] = useState(false)
  const [error, setError] = useState('')
  const [catalogError, setCatalogError] = useState('')
  const [showMedia, setShowMedia] = useState(() => localStorage.getItem('joe-media') !== 'off')
  const [compact, setCompact] = useState(() => localStorage.getItem('joe-density') === 'compact')
  const [openChannelId, setOpenChannelId] = useState('')
  const [openingChannel, setOpeningChannel] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    let catalogLoaded = false
    let readingCatalog = false
    let checkingStatus = false
    const stored = localStorage.getItem(live ? 'joe-last-discord-job' : 'joe-last-fixture-job')
    let restore = Boolean(stored)
    async function checkStatus() {
      if (checkingStatus) return
      checkingStatus = true
      try {
        setStatus(await api<Status>('/status', { signal: controller.signal }))
        setConnection('online')
        if (stored && restore) {
          void api<Job>('/jobs/' + stored, { signal: controller.signal }).then(value => setJob(current => current ?? value), () => {})
          restore = false
        }
        if (!catalogLoaded && !readingCatalog) {
          readingCatalog = true
          void api<Guild[]>('/guilds', { signal: controller.signal }).then(result => {
            setGuilds(result)
            setGuildId(result[0]?.id ?? '')
            setChannelId(result[0]?.channels.find(channel => channel.readable)?.id ?? '')
            setCatalogError('')
            catalogLoaded = true
          }, error => { if (!controller.signal.aborted) setCatalogError(errorMessage(error)) })
            .finally(() => { readingCatalog = false })
        }
      } catch {
        if (!controller.signal.aborted) setConnection('offline')
      } finally {
        checkingStatus = false
      }
    }
    void checkStatus()
    const interval = setInterval(() => void checkStatus(), 5_000)
    return () => { controller.abort(); clearInterval(interval) }
  }, [live])

  const guild = guilds.find(item => item.id === guildId)
  const channel = guild?.channels.find(item => item.id === channelId)
  const categories = new Map<string, Channel[]>()
  for (const item of guild?.channels ?? []) categories.set(item.category, [...categories.get(item.category) ?? [], item])
  const tabName = { messages: 'Message Manager', activity: 'Activity Log', settings: 'Settings' }[tab]

  function selectGuild(id: string) {
    setGuildId(id)
    setChannelId(guilds.find(item => item.id === id)?.channels.find(item => item.readable)?.id ?? '')
    setTab('messages')
    setCollapsed(new Set())
    setMenu(false)
  }

  function selectTab(value: Tab) {
    setTab(value)
    setMenu(false)
  }

  async function openChannel(event: FormEvent) {
    event.preventDefault()
    if (!guild || !openChannelId.trim()) return
    setOpeningChannel(true)
    setError('')
    try {
      const opened = await api<Channel>('/channels/' + encodeURIComponent(openChannelId.trim()))
      setGuilds(current => current.map(item => item.id !== guild.id || item.channels.some(channel => channel.id === opened.id)
        ? item : { ...item, channels: [...item.channels, opened] }))
      setOpenChannelId('')
      setChannelId(opened.id)
      selectTab('messages')
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setOpeningChannel(false)
    }
  }

  async function signOut() {
    try {
      await api('/logout', { method: 'POST' })
      onSignOut()
    } catch (error) {
      setError(errorMessage(error))
    }
  }

  function showJob(value: Job | null) {
    const key = live ? 'joe-last-discord-job' : 'joe-last-fixture-job'
    if (value) localStorage.setItem(key, value.id)
    else localStorage.removeItem(key)
    setJob(value)
  }

  const jobPanel = job && <JobPanel initial={job} key={job.id} onClose={() => showJob(null)} onFinished={() => setRefreshToken(value => value + 1)} />
  return <div className={'app-shell' + (compact ? ' compact' : '')}>
    {menu && <button className="nav-overlay" aria-label="Close navigation" onClick={() => setMenu(false)} />}
    <aside className={'sidebar' + (menu ? ' mobile-open' : '')}>
      <Brand live={live} />
      <div className="sidebar-scroll">
        <label className="server-select">
          <span className="guild-avatar">{guild?.initials || 'SJ'}</span>
          <span className="server-field"><span>SERVER</span>
            <select aria-label="Server" value={guildId} onChange={event => selectGuild(event.target.value)}>
              {guilds.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </span><ChevronDown size={14} />
        </label>
        <nav className="module-nav" aria-label="Workspace">
          <p className="nav-heading">WORKSPACE</p>
          <button className={tab === 'messages' ? 'nav-link current' : 'nav-link'} onClick={() => selectTab('messages')}><LayoutList size={17} /> Message Manager</button>
          <button className={tab === 'activity' ? 'nav-link current' : 'nav-link'} onClick={() => selectTab('activity')}><ActivityIcon size={17} /> Activity Log</button>
          <button className={tab === 'settings' ? 'nav-link current' : 'nav-link'} onClick={() => selectTab('settings')}><Settings size={17} /> Settings</button>
        </nav>
        <nav className="channel-nav" aria-label="Channels">
          <p className="nav-heading">CHANNELS</p>
          {live && <form className="channel-lookup" onSubmit={event => void openChannel(event)}>
            <input aria-label="Discord channel or thread ID" placeholder="Channel or thread ID" inputMode="numeric" pattern="[0-9]{17,20}"
              value={openChannelId} onChange={event => setOpenChannelId(event.target.value)} />
            <button className="button" type="submit" disabled={openingChannel || !openChannelId.trim()}>Open</button>
          </form>}
          {[...categories].map(([category, entries]) => <div key={category} className="category">
            <button className="category-heading" aria-expanded={!collapsed.has(category)} onClick={() => setCollapsed(previous => {
              const next = new Set(previous)
              if (next.has(category)) next.delete(category)
              else next.add(category)
              return next
            })}>{collapsed.has(category) ? <ChevronRight size={13} /> : <ChevronDown size={13} />}{category}</button>
            {!collapsed.has(category) && entries.map(item => {
              const Icon = item.kind === 'announcement' ? Megaphone : Hash
              return <button key={item.id} className={'channel-link' + (item.id === channelId && tab === 'messages' ? ' selected' : '')}
                onClick={() => { setChannelId(item.id); selectTab('messages') }}><Icon size={16} />{item.name}
                {!item.readable && <LockKeyhole className="channel-lock" size={12} aria-label="Restricted" />}</button>
            })}
          </div>)}
        </nav>
      </div>
      <footer className="sidebar-footer">
        <span className="avatar avatar-human avatar-0"><span>OC</span></span>
        <div><strong>OLDCOOT</strong><small>Local owner</small></div>
        <button className="icon-button" title="Sign out" aria-label="Sign out" onClick={() => void signOut()}><LogOut size={16} /></button>
      </footer>
    </aside>
    <div className="app-content">
      <header className="topbar">
        <div className="breadcrumbs">
          <button className="icon-button menu-toggle" aria-label="Show navigation" onClick={() => setMenu(value => !value)}><PanelLeft size={20} /></button>
          <span>Workspace</span><ChevronRight size={14} /><strong>{tabName}</strong>
        </div>
        <div className="topbar-status">
          <span className="environment">{live ? <Radio size={14} /> : <FlaskConical size={14} />} {live ? 'Live Discord' : 'Fixture mode'}</span>
          <span className={'connection' + (connection === 'online' ? '' : ' offline')}><span className="dot" />
            {connection === 'online' ? 'Dashboard online' : connection === 'offline' ? 'Disconnected · retrying' : 'Connecting'}</span>
        </div>
      </header>
      <main className="main">
        {(error || catalogError) && <p role="alert" className="error banner">{error || catalogError}</p>}
        {tab === 'messages' && channel && guild && <MessageManager key={channel.id} channel={channel} guildName={guild.name}
          refreshToken={refreshToken} showMedia={showMedia} onJob={showJob} jobPanel={jobPanel}
          live={live} messageContent={!live || Boolean(status?.bot?.messageContent)} />}
        {tab === 'messages' && !channel && <div className="empty"><Server size={24} /><strong>Loading the local server catalog</strong></div>}
        {tab === 'activity' && <ActivityPage live={live} jobPanel={jobPanel} showJob={showJob} />}
        {tab === 'settings' && <SettingsPage status={status} compact={compact} showMedia={showMedia}
          changeCompact={value => { setCompact(value); localStorage.setItem('joe-density', value ? 'compact' : 'comfortable') }}
          changeMedia={value => { setShowMedia(value); localStorage.setItem('joe-media', value ? 'on' : 'off') }} />}
      </main>
    </div>
  </div>
}

function ActivityPage({ live, jobPanel, showJob }: { live: boolean; jobPanel: ReactNode; showJob: (job: Job) => void }) {
  const [events, setEvents] = useState<Activity[]>([])
  const [jobs, setJobs] = useState<Job[]>([])
  const [refresh, setRefresh] = useState(0)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    Promise.all([api<Activity[]>('/activity', { signal: controller.signal }), api<Job[]>('/jobs', { signal: controller.signal })])
      .then(([activity, recent]) => { setEvents(activity); setJobs(recent) },
        error => { if (!controller.signal.aborted) setError(errorMessage(error)) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [refresh])
  return <>
    <header className="page-title"><div><div className="eyebrow">ADMINISTRATION</div><h1>Activity Log</h1>
      <p>{live ? 'Owner actions and live Discord deletion results.' : 'Owner actions and simulated deletion results.'}</p></div>
      <button className="button" onClick={() => setRefresh(value => value + 1)} disabled={loading}><RefreshCw size={16} /> Refresh</button>
    </header>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="manager-layout"><div className="workspace">
      <section className="panel">
        <div className="panel-header"><div><h2>Recent operations</h2><p>{live ? 'Confirmed Discord deletion jobs' : 'Local fixture deletion jobs'}</p></div>
          {live ? <Radio size={18} /> : <FlaskConical size={18} />}</div>
        {jobs.length ? jobs.map(item => <div key={item.id} className="activity-row"><div><strong>#{item.channelName}</strong>
          <small>{formatTime(item.createdAt)} · {item.total} targets</small></div>
          <span className="count-pill">{jobLabels[item.state]}</span>
          <button className="button" onClick={() => showJob(item)}>View</button></div>)
          : <div className="empty"><ActivityIcon size={23} />{loading ? 'Loading operations…' : 'No deletion jobs yet.'}</div>}
      </section>
      <section className="panel">
        <div className="panel-header"><div><h2>Audit events</h2><p>Latest local actions</p></div><ActivityIcon size={18} /></div>
        {events.map(item => <div className="activity-row" key={item.id}><div><strong>{item.action}</strong><small>{item.detail}</small></div>
          <time dateTime={new Date(item.at).toISOString()}>{formatTime(item.at)}</time></div>)}
      </section>
    </div><aside className="inspector">{jobPanel}</aside></div>
  </>
}

function SettingsPage({ status, compact, showMedia, changeCompact, changeMedia }: {
  status: Status | null; compact: boolean; showMedia: boolean
  changeCompact: (value: boolean) => void; changeMedia: (value: boolean) => void
}) {
  const live = status?.mode === 'discord'
  return <>
    <header className="page-title"><div><div className="eyebrow">ADMINISTRATION</div><h1>Settings</h1>
      <p>Local connection status and dashboard preferences.</p></div></header>
    <div className="settings-layout">
      <section className="panel">
        <div className="panel-header"><div><h2>Connection</h2><p>{live ? 'RetroJoe Control Center' : 'Stoner Joe fixture workspace'}</p></div><Radio size={18} /></div>
        <dl className="settings-list">
          <div><dt>Version</dt><dd>{status?.version ?? 'Unavailable'}</dd></div>
          <div><dt>Discord provider</dt><dd>{live ? 'Discord Bot REST' : 'Simulated fixtures'}</dd></div>
          <div><dt>Live Discord</dt><dd><span className="count-pill">{live ? 'Verified at startup' : 'Disabled'}</span></dd></div>
          {status?.bot && <>
            <div><dt>Bot identity</dt><dd>{status.bot.name} · {status.bot.id}</dd></div>
            <div><dt>Approved server</dt><dd>{status.bot.guildId}</dd></div>
            <div><dt>Message Content</dt><dd>{status.bot.messageContent ? 'Flag reported' : 'Flag unavailable'}</dd></div>
          <div><dt>Live deletion</dt><dd>{status.deleteEnabled ? 'Available in approved channels' : 'Disabled'}</dd></div>
          </>}
          <div><dt>Database</dt><dd>{status ? 'SQLite ready' : 'Unavailable'}</dd></div>
          <div><dt>Job worker</dt><dd>{status ? 'Ready' : 'Unavailable'}</dd></div>
          <div><dt>Network</dt><dd>Loopback only</dd></div>
        </dl>
      </section>
      <section className="panel">
        <div className="panel-header"><div><h2>Display</h2><p>Saved for this browser</p></div><Settings size={18} /></div>
        <label className="setting-toggle"><span><strong>Inline image previews</strong><small>Show image attachments in the message list.</small></span>
          <input className="check" type="checkbox" checked={showMedia} onChange={event => changeMedia(event.target.checked)} /></label>
        <label className="setting-toggle"><span><strong>Compact rows</strong><small>Reduce the space between messages.</small></span>
          <input className="check" type="checkbox" checked={compact} onChange={event => changeCompact(event.target.checked)} /></label>
        <div className="setting-toggle"><span><strong>Pinned-message protection</strong><small>Pins are excluded and checked before deletion.</small></span><ShieldCheck size={20} /></div>
      </section>
    </div>
    <p className="settings-note"><CircleHelp size={17} /> {live ? 'Live deletion requires an approved channel and owner confirmation.' : 'This workspace uses local, disposable data for evaluation.'}</p>
  </>
}
