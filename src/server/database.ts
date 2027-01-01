import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'

const migrations = [
  `
    CREATE TABLE fixture_state (id INTEGER PRIMARY KEY CHECK(id = 1));
    CREATE TABLE messages (
      id TEXT PRIMARY KEY, channel_id TEXT NOT NULL, position INTEGER NOT NULL,
      payload TEXT NOT NULL, deleted INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX message_history ON messages(channel_id, deleted, position DESC);
    CREATE TABLE sessions (
      id TEXT PRIMARY KEY, csrf TEXT NOT NULL, issued_at INTEGER NOT NULL, expires_at INTEGER NOT NULL
    );
    CREATE TABLE previews (
      id TEXT PRIMARY KEY, session_id TEXT NOT NULL, channel_id TEXT NOT NULL, expires_at INTEGER NOT NULL,
      payload TEXT NOT NULL, candidates TEXT NOT NULL, job_id TEXT
    );
    CREATE TABLE jobs (
      id TEXT PRIMARY KEY, channel_id TEXT NOT NULL, owner_session TEXT NOT NULL, payload TEXT NOT NULL
    );
    CREATE TABLE job_targets (
      job_id TEXT NOT NULL REFERENCES jobs(id), message_id TEXT NOT NULL, position INTEGER NOT NULL,
      state TEXT NOT NULL DEFAULT 'pending', reason TEXT,
      PRIMARY KEY(job_id, message_id)
    );
    CREATE TABLE audit (
      id INTEGER PRIMARY KEY, at INTEGER NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL, jobId TEXT
    );
  `,
  'CREATE TABLE runtime_owner (id INTEGER PRIMARY KEY CHECK(id = 1), pid INTEGER NOT NULL, token TEXT NOT NULL);',
  'CREATE TABLE workspace_identity (id INTEGER PRIMARY KEY CHECK(id = 1), identity TEXT NOT NULL);',
  `CREATE TABLE job_observations (
    job_id TEXT NOT NULL, message_id TEXT NOT NULL,
    outcome TEXT NOT NULL CHECK(outcome IN ('present','absent')), observed_at INTEGER NOT NULL,
    PRIMARY KEY(job_id, message_id),
    FOREIGN KEY(job_id, message_id) REFERENCES job_targets(job_id, message_id)
  );`,
]

export function transact<T>(db: DatabaseSync, operation: () => T): T {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = operation()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function bindWorkspace(db: DatabaseSync, identity: string) {
  transact(db, () => {
    const prior = db.prepare('SELECT identity FROM workspace_identity WHERE id = 1').get()?.identity
    if ((prior && prior !== identity) || (identity !== 'fixture' && db.prepare('SELECT 1 FROM fixture_state').get())) {
      throw new Error('Use a separate data directory for this Discord bot and guild or fixture workspace.')
    }
    db.prepare('INSERT OR IGNORE INTO workspace_identity VALUES (1, ?)').run(identity)
  })
}

export function openDatabase(path: string) {
  const db = new DatabaseSync(path)
  try {
    db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000')
    transact(db, () => {
      const { user_version: current } = db.prepare('PRAGMA user_version').get() as { user_version: number }
      if (current > migrations.length) throw new Error('This database requires a newer Control Center version.')
      for (let index = current; index < migrations.length; index++) {
        db.exec(migrations[index])
        db.exec(`PRAGMA user_version = ${index + 1}`)
      }
    })
    return db
  } catch (error) {
    db.close()
    throw error
  }
}

export function audit(db: DatabaseSync, action: string, detail: string, jobId: string | null = null) {
  db.prepare('INSERT INTO audit(at, action, detail, jobId) VALUES (?, ?, ?, ?)').run(Date.now(), action, detail, jobId)
}

export function claimRuntime(db: DatabaseSync) {
  const token = randomUUID()
  transact(db, () => {
    const existing = db.prepare('SELECT pid FROM runtime_owner WHERE id = 1').get()
    if (existing) {
      let active = true
      try {
        process.kill(Number(existing.pid), 0)
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error
        active = false
      }
      if (active) throw new Error('Another Control Center process already owns this data directory.')
    }
    db.prepare('INSERT OR REPLACE INTO runtime_owner VALUES (1, ?, ?)').run(process.pid, token)
  })
  return () => db.prepare('DELETE FROM runtime_owner WHERE token = ?').run(token)
}
