import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, CircleAlert, Clock3, FlaskConical, LoaderCircle, ShieldCheck, Trash2, X } from 'lucide-react'
import type { Job, Preview, ViewScope } from '../shared/model.ts'
import { isTerminal } from '../shared/model.ts'
import { api, errorMessage } from './api.ts'
import { formatTime } from './ui.tsx'

export const scopeLabels: Record<ViewScope, string> = {
  explicit: 'Individual selection',
  loaded: 'Loaded messages',
  matching: 'Matching messages',
  channel: 'Entire channel',
}

export const jobLabels: Record<Job['state'], string> = {
  queued: 'Queued', running: 'Running', rate_limited: 'Waiting on rate limit',
  cancelling: 'Cancelling', cancelled: 'Cancelled', completed: 'Completed',
  completed_with_issues: 'Completed with issues', interrupted: 'Interrupted',
}

export function PreviewDialog({ preview, onClose, onJob }: { preview: Preview; onClose: () => void; onJob: (job: Job) => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [challenge, setChallenge] = useState('')
  const [acknowledged, setAcknowledged] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const live = preview.mode === 'discord'
  useEffect(() => { dialog.current?.showModal() }, [])

  async function confirm() {
    setBusy(true)
    setError('')
    try {
      const job = await api<Job>('/deletion-jobs', { method: 'POST', body: { previewId: preview.id, challenge, acknowledged } })
      onJob(job)
    } catch (error) {
      setError(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return <dialog ref={dialog} className="preview-dialog" onCancel={event => {
    event.preventDefault()
    if (!busy) onClose()
  }} aria-labelledby="preview-title">
    <div className="dialog-head">
      <span className="dialog-icon"><Trash2 size={21} /></span>
      <div><h2 id="preview-title">{live ? 'Review live Discord deletion' : 'Review fixture deletion'}</h2><p>#{preview.channelName} · {scopeLabels[preview.scope]}</p></div>
      <button className="icon-button" aria-label="Close preview" onClick={onClose} disabled={busy}><X size={20} /></button>
    </div>
    <div className="dialog-content">
      <div className="notice">{live ? <CircleAlert size={17} /> : <FlaskConical size={17} />}
        <span>{live ? 'This permanently removes real messages from Discord. Pins are rechecked, but Discord cannot apply the check and delete atomically.'
          : 'This removes messages from the local fixture database.'}</span></div>
      <div className="preview-stats">
        <div><small>Selected</small><strong>{preview.selected}</strong></div>
        <div><small>{live ? 'Up to' : 'Will attempt'}</small><strong>{preview.eligible}</strong></div>
        <div><small>Protected pins</small><strong>{preview.pinned}</strong></div>
        <div><small>{live ? 'Rechecked at run' : 'Already absent'}</small><strong>{live ? preview.eligible : preview.missing}</strong></div>
      </div>
      <p className="small muted">{preview.bulk} bulk-eligible · {preview.individual} individual · Snapshot {formatTime(preview.cutoff)}</p>
      {live && <p className="small muted">Discord channel ID <code>{preview.channelId}</code></p>}
      {preview.scope === 'channel' && <p className="small">Entire-channel selection disregards the message filters shown in the dashboard.</p>}
      {preview.sample.length > 0 && <ul className="preview-sample" aria-label="Sample of reviewed messages">
        {preview.sample.map(message => <li key={message.id}>{message.pinned && <ShieldCheck size={14} />}<span>{message.content}</span></li>)}
      </ul>}
      {!!preview.targetIds?.length && <details className="manifest"><summary>Review fixed Discord message IDs</summary>
        <ul>{preview.targetIds.map(id => <li key={id}><code>{id}</code></li>)}</ul>
      </details>}
      {preview.challenge && <label className="field">Type <strong>{preview.challenge}</strong> to confirm
        <input autoComplete="off" value={challenge} onChange={event => setChallenge(event.target.value)} />
      </label>}
      <label className="ack"><input className="check" type="checkbox" checked={acknowledged} onChange={event => setAcknowledged(event.target.checked)} />
        <span>{live ? 'I reviewed this channel and authorize permanent deletion of up to ' + preview.eligible + ' Discord messages.'
          : 'I reviewed the scope and want to attempt deletion of ' + preview.eligible + ' fixture messages.'}</span>
      </label>
      {error && <p role="alert" className="error">{error}</p>}
    </div>
    <div className="dialog-actions">
      <button className="button" onClick={onClose} disabled={busy}>Back</button>
      <button className="button danger" disabled={busy || !acknowledged || !preview.eligible || Boolean(preview.challenge && challenge.trim() !== preview.challenge)}
        onClick={() => void confirm()}>{busy ? 'Confirming…' : live ? 'Permanently delete Discord messages' : 'Delete fixture messages'}</button>
    </div>
  </dialog>
}

export function JobPanel({ initial, onFinished, onClose }: { initial: Job; onFinished: () => void; onClose: () => void }) {
  const [job, setJob] = useState(initial)
  const [stream, setStream] = useState('Connecting')
  const [error, setError] = useState('')
  const [cancelling, setCancelling] = useState(false)
  const current = useRef(initial)
  const finish = useRef(onFinished)
  const streamRef = useRef<EventSource | null>(null)
  finish.current = onFinished

  useEffect(() => {
    if (isTerminal(initial.state)) return
    const source = new EventSource('/api/v1/jobs/' + initial.id + '/events')
    streamRef.current = source
    function update(value: Job) {
      if (value.revision < current.current.revision || (isTerminal(current.current.state) && value.revision === current.current.revision)) return
      current.current = value
      setJob(value)
      if (isTerminal(value.state)) {
        source.close()
        finish.current()
      }
    }
    source.onopen = () => setStream('Live progress')
    source.addEventListener('job', event => update(JSON.parse(event.data) as Job))
    source.onerror = () => setStream('Reconnecting')
    const poll = setInterval(() => {
      if (!isTerminal(current.current.state) && source.readyState !== EventSource.OPEN) {
        void api<Job>('/jobs/' + initial.id).then(update, () => {})
      }
    }, 1_500)
    return () => { source.close(); streamRef.current = null; clearInterval(poll) }
  }, [initial])

  async function cancel() {
    setCancelling(true)
    try {
      const next = await api<Job>('/jobs/' + job.id + '/cancel', { method: 'POST' })
      if (next.revision > current.current.revision) {
        current.current = next
        setJob(next)
        if (isTerminal(next.state)) {
          streamRef.current?.close()
          finish.current()
        }
      }
    } catch (error) {
      setError(errorMessage(error))
    } finally {
      setCancelling(false)
    }
  }

  const terminal = isTerminal(job.state)
  const live = job.mode === 'discord'
  const processed = job.deleted + job.failed + job.skipped + job.cancelled + (job.bulkAcknowledged ?? 0) + (job.uncertain ?? 0)
  const Icon = terminal ? (job.state === 'completed' ? CheckCircle2 : CircleAlert) : job.state === 'rate_limited' ? Clock3 : LoaderCircle
  return <section className="panel job-panel" aria-label={live ? 'Discord job progress' : 'Fixture job progress'}>
    <header className="panel-header"><div><h2>{live ? 'Discord job' : 'Fixture job'}</h2><p>#{job.channelName} · {terminal ? 'Operation summary' : stream}</p></div>
      <button className="icon-button" aria-label="Close job panel" onClick={onClose}><X size={17} /></button>
    </header>
    <div className="job-contents">
      <div className="job-state" role="status"><Icon size={17} />{!live && job.state === 'rate_limited' ? 'Waiting on simulated rate limit' : jobLabels[job.state]}</div>
      <progress max={job.total || 1} value={processed} aria-label="Messages processed" />
      <p className="muted small">{processed} of {job.total} accounted for</p>
      <dl className="job-counts">
        <div><dt>Deleted</dt><dd>{job.deleted}</dd></div>
        <div><dt>Skipped</dt><dd>{job.skipped}</dd></div>
        <div><dt>Failed</dt><dd>{job.failed}</dd></div>
        <div><dt>Stopped</dt><dd>{job.cancelled}</dd></div>
        {live && <>
          <div title="Discord accepted the bulk request without individual receipts"><dt>Bulk acknowledged</dt><dd>{job.bulkAcknowledged ?? 0}</dd></div>
          <div><dt>Uncertain</dt><dd>{job.uncertain ?? 0}</dd></div>
        </>}
      </dl>
      {job.note && <p className="notice">{job.note}</p>}
      {!!job.failureDetails.length && <details><summary>{live ? 'Result details' : 'Failure details'}</summary>
        <ul>{job.failureDetails.map(item => <li key={item.id}>{item.reason} <code>{item.id}</code></li>)}</ul>
      </details>}
      {!terminal && <button className="button full" onClick={() => void cancel()} disabled={cancelling || job.state === 'cancelling'}>Cancel job</button>}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  </section>
}
