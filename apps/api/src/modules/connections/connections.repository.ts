import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseConnection } from '@dbpm/shared/domain';

interface ConnectionRow {
  id: string;
  data_json: string;
  created_at: string;
}

/**
 * Persistencia das conexoes em SQLite. O `DatabaseConnection` completo (ja com
 * os segredos cifrados) e serializado em `data_json`.
 */
@Injectable()
export class ConnectionsRepository implements OnModuleDestroy {
  private readonly logger = new Logger(ConnectionsRepository.name);
  private readonly db: Database.Database;

  constructor() {
    const dataDir = join(process.cwd(), 'data');
    mkdirSync(dataDir, { recursive: true });
    this.db = new Database(join(dataDir, 'connections.sqlite'));
    this.db.pragma('journal_mode = WAL');
    this.db.exec(
      `CREATE TABLE IF NOT EXISTS connections (
         id TEXT PRIMARY KEY,
         data_json TEXT NOT NULL,
         created_at TEXT NOT NULL
       )`,
    );
  }

  onModuleDestroy(): void {
    this.db.close();
  }

  all(): DatabaseConnection[] {
    const rows = this.db
      .prepare('SELECT data_json FROM connections ORDER BY created_at ASC')
      .all() as Pick<ConnectionRow, 'data_json'>[];
    return rows.map((row) => JSON.parse(row.data_json) as DatabaseConnection);
  }

  get(id: string): DatabaseConnection | undefined {
    const row = this.db
      .prepare('SELECT data_json FROM connections WHERE id = ?')
      .get(id) as Pick<ConnectionRow, 'data_json'> | undefined;
    return row ? (JSON.parse(row.data_json) as DatabaseConnection) : undefined;
  }

  count(): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS n FROM connections')
      .get() as { n: number };
    return row.n;
  }

  insert(connection: DatabaseConnection): void {
    this.db
      .prepare(
        'INSERT INTO connections (id, data_json, created_at) VALUES (?, ?, ?)',
      )
      .run(connection.id, JSON.stringify(connection), connection.createdAt);
  }

  update(connection: DatabaseConnection): boolean {
    const info = this.db
      .prepare('UPDATE connections SET data_json = ? WHERE id = ?')
      .run(JSON.stringify(connection), connection.id);
    return info.changes > 0;
  }

  delete(id: string): boolean {
    const info = this.db
      .prepare('DELETE FROM connections WHERE id = ?')
      .run(id);
    return info.changes > 0;
  }
}
