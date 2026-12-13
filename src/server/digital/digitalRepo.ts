/**
 * Summary and digital version of a document (fork feature, see FORK.md).
 *
 * The table is created here with IF NOT EXISTS instead of a numbered migration, so the fork's
 * schema never takes a migration number that a later upstream release uses for something else.
 */
import type { DigitalVersion } from '../../shared/api.js';
import type { Db } from '../db/database.js';

interface Row {
  document_id: number;
  summary: string;
  body: string;
  truncated: number;
  model: string | null;
  created_at: number;
}

export interface NewDigitalVersion {
  summary: string;
  body: string;
  truncated: boolean;
  model: string | null;
}

export class DigitalRepo {
  constructor(private readonly db: Db) {
    db.exec(`CREATE TABLE IF NOT EXISTS document_digital (
      document_id INTEGER PRIMARY KEY,
      summary TEXT NOT NULL,
      body TEXT NOT NULL,
      truncated INTEGER NOT NULL DEFAULT 0,
      model TEXT,
      created_at INTEGER NOT NULL
    )`);
  }

  get(documentId: number): DigitalVersion | null {
    const r = this.db.prepare('SELECT * FROM document_digital WHERE document_id = ?').get(documentId) as Row | undefined;
    if (!r) return null;
    return { summary: r.summary, body: r.body, truncated: r.truncated === 1, model: r.model, createdAt: r.created_at };
  }

  put(documentId: number, v: NewDigitalVersion): void {
    this.db
      .prepare(
        `INSERT INTO document_digital (document_id, summary, body, truncated, model, created_at) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(document_id) DO UPDATE SET summary = excluded.summary, body = excluded.body,
           truncated = excluded.truncated, model = excluded.model, created_at = excluded.created_at`,
      )
      .run(documentId, v.summary, v.body, v.truncated ? 1 : 0, v.model, Date.now());
  }

  remove(documentIds: number[]): void {
    const del = this.db.prepare('DELETE FROM document_digital WHERE document_id = ?');
    for (const id of documentIds) del.run(id);
  }
}
