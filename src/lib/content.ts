export async function bumpContentVersion(db: D1Database): Promise<number> {
  const row = await db
    .prepare("SELECT value FROM settings WHERE key = 'content_version'")
    .first<{ value: string }>();
  const next = (Number(row?.value ?? '1') || 1) + 1;
  await db
    .prepare("INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES ('content_version', ?, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))")
    .bind(String(next))
    .run();
  return next;
}

export async function savePostRevision(
  db: D1Database,
  postId: string,
  snapshot: Record<string, unknown>,
  editorId: string | null,
): Promise<void> {
  const revId = `rev_${crypto.randomUUID()}`;
  await db.batch([
    db
      .prepare('INSERT INTO post_revisions (id, post_id, snapshot_json, editor_id) VALUES (?, ?, ?, ?)')
      .bind(revId, postId, JSON.stringify(snapshot), editorId),
    db
      .prepare(
        `DELETE FROM post_revisions
         WHERE post_id = ? AND id NOT IN (
           SELECT id FROM post_revisions WHERE post_id = ? ORDER BY created_at DESC LIMIT 20
         )`,
      )
      .bind(postId, postId),
  ]);
}

export async function runScheduledPublishExpire(
  db: D1Database,
  nowIso = new Date().toISOString(),
): Promise<{ published: number; expired: number }> {
  const pubRes = await db
    .prepare(
      `UPDATE posts
       SET status = 'published', updated_at = ?
       WHERE status = 'draft' AND publish_at IS NOT NULL AND publish_at <= ? AND (expire_at IS NULL OR expire_at > ?)`,
    )
    .bind(nowIso, nowIso, nowIso)
    .run();

  const expRes = await db
    .prepare(
      `UPDATE posts
       SET status = 'archived', updated_at = ?
       WHERE status = 'published' AND expire_at IS NOT NULL AND expire_at <= ?`,
    )
    .bind(nowIso, nowIso)
    .run();

  const published = pubRes.meta?.changes ?? 0;
  const expired = expRes.meta?.changes ?? 0;
  if (published > 0 || expired > 0) {
    await bumpContentVersion(db);
  }
  return { published, expired };
}
