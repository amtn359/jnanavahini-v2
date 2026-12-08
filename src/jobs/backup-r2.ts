export const BACKUP_TABLES = [
  'settings',
  'departments',
  'departments_i18n',
  'programs',
  'programs_i18n',
  'posts',
  'posts_i18n',
  'events',
  'events_i18n',
  'results',
  'people',
  'people_i18n',
  'media',
  'donation_causes',
  'leads',
  'alumni_records',
  'kb_articles',
  'audit_log',
] as const;

export function rowsToJsonl(rows: Array<Record<string, unknown>>): string {
  return rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length > 0 ? '\n' : '');
}

export async function runNightlyBackupToR2(
  db: D1Database,
  bucket: R2Bucket | undefined,
  now = new Date(),
): Promise<{ dateIst: string; tablesExported: number }> {
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  const dateIst = ist.toISOString().slice(0, 10);
  let tablesExported = 0;

  if (bucket) {
    for (const table of BACKUP_TABLES) {
      const allLines: string[] = [];
      let offset = 0;
      const pageSize = 500;
      while (true) {
        const { results } = await db
          .prepare(`SELECT * FROM ${table} LIMIT ? OFFSET ?`)
          .bind(pageSize, offset)
          .all<Record<string, unknown>>();
        if (!results || results.length === 0) break;
        allLines.push(...results.map((r) => JSON.stringify(r)));
        if (results.length < pageSize) break;
        offset += pageSize;
      }
      const key = `backups/d1/${dateIst}/${table}.jsonl`;
      await bucket.put(key, allLines.join('\n') + (allLines.length ? '\n' : ''), {
        httpMetadata: { contentType: 'application/x-ndjson; charset=utf-8' },
      });
      tablesExported++;
    }
  }

  const nowIso = now.toISOString();
  await db
    .prepare("INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES ('last_backup_at', ?, ?)")
    .bind(nowIso, nowIso)
    .run();

  return { dateIst, tablesExported };
}
