// Canonical Read-Time Visibility, Freshness, Needs Attention & Inline FTS5 Sync
// All time checks accept an injectable `nowIso` clock for deterministic testing.

export interface CanonicalNotice {
  id: string;
  slug: string;
  type?: string;
  status: string;
  publish_at?: string | null;
  expire_at?: string | null;
  deadline_at?: string | null;
  review_at?: string | null;
  linked_event_id?: string | null;
  audience?: string | null;
  owner_label?: string | null;
  withdrawn_at?: string | null;
  version?: number | null;
  en_title?: string | null;
  kn_title?: string | null;
  kn_tr_status?: string | null;
}

export interface CanonicalEvent {
  id: string;
  slug: string;
  starts_at: string;
  ends_at?: string | null;
  all_day?: number | null;
  location?: string | null;
  status: string;
  publish_at?: string | null;
  audience?: string | null;
  owner_label?: string | null;
  cancelled_at?: string | null;
  cancel_note_en?: string | null;
  cancel_note_kn?: string | null;
  cancel_until?: string | null;
  withdrawn_at?: string | null;
  version?: number | null;
  en_title?: string | null;
  kn_title?: string | null;
  kn_tr_status?: string | null;
}

export function parseInstantMs(iso: string | null | undefined): number | null {
  if (!iso || !iso.trim()) return null;
  const s = iso.trim();
  // Date-only expiry (YYYY-MM-DD): treat as visible THROUGH that IST local date
  // i.e. exclusive boundary is start of the next local IST day (00:00:00+05:30).
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const parts = s.split('-').map(Number);
    const dt = new Date(Date.UTC(parts[0] ?? 2026, (parts[1] ?? 1) - 1, (parts[2] ?? 1) + 1));
    const nextDay = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
    const ms = Date.parse(`${nextDay}T00:00:00+05:30`);
    return Number.isFinite(ms) ? ms : null;
  }
  const ms = Date.parse(s);
  return Number.isFinite(ms) ? ms : null;
}

export function parseStartInstantMs(iso: string | null | undefined): number | null {
  if (!iso || !iso.trim()) return null;
  const s = iso.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const ms = Date.parse(`${s}T00:00:00+05:30`);
    return Number.isFinite(ms) ? ms : null;
  }
  const ms = Date.parse(s);
  return Number.isFinite(ms) ? ms : null;
}

export function isNoticeWithdrawn(row: CanonicalNotice): boolean {
  return Boolean(row.withdrawn_at && row.withdrawn_at.trim());
}

/**
 * Notice is actively live iff:
 * - status === 'published' AND not withdrawn
 * - publish_at is null OR publish_at <= now (inclusive)
 * - expire_at is null OR now < expire_at (exclusive; date-only means visible through that IST date)
 */
export function isNoticeActiveNow(row: CanonicalNotice, nowIso = new Date().toISOString()): boolean {
  if (row.status !== 'published' || isNoticeWithdrawn(row)) return false;
  const nowMs = Date.parse(nowIso);
  if (!Number.isFinite(nowMs)) return false;

  const pubMs = parseStartInstantMs(row.publish_at);
  if (pubMs !== null && nowMs < pubMs) return false;

  const expMs = parseInstantMs(row.expire_at);
  if (expMs !== null && nowMs >= expMs) return false;

  return true;
}

export function isNoticeExpired(row: CanonicalNotice, nowIso = new Date().toISOString()): boolean {
  if (isNoticeWithdrawn(row)) return false;
  if (row.status === 'archived') return true;
  if (row.status !== 'published') return false;
  const nowMs = Date.parse(nowIso);
  const expMs = parseInstantMs(row.expire_at);
  return expMs !== null && Number.isFinite(nowMs) && nowMs >= expMs;
}

export function isNoticeDeadlinePassed(row: CanonicalNotice, nowIso = new Date().toISOString()): boolean {
  const dlMs = parseInstantMs(row.deadline_at);
  const nowMs = Date.parse(nowIso);
  return dlMs !== null && Number.isFinite(nowMs) && nowMs >= dlMs;
}

export function isEventWithdrawn(row: CanonicalEvent): boolean {
  return Boolean(row.withdrawn_at && row.withdrawn_at.trim());
}

export function isEventCancelled(row: CanonicalEvent): boolean {
  return Boolean(row.cancelled_at && row.cancelled_at.trim());
}

/**
 * Returns the effective end timestamp in UTC ISO:
 * uses ends_at if provided; otherwise end of the local IST event day (23:59:59+05:30).
 */
export function effectiveEventEndIso(row: CanonicalEvent): string {
  if (row.ends_at && row.ends_at.trim()) {
    const ms = parseInstantMs(row.ends_at);
    if (ms !== null) return new Date(ms).toISOString();
  }
  const dateOnly = (row.starts_at || '').slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateOnly)) {
    const ms = Date.parse(`${dateOnly}T23:59:59+05:30`);
    if (Number.isFinite(ms)) return new Date(ms).toISOString();
  }
  return row.starts_at;
}

export function computeCancelUntil(row: CanonicalEvent, cancelledAtIso: string): string {
  const endMs = Date.parse(effectiveEventEndIso(row));
  const cancelMs = Date.parse(cancelledAtIso);
  const sevenDaysLater = Number.isFinite(cancelMs) ? cancelMs + 7 * 86_400_000 : Date.now() + 7 * 86_400_000;
  const target = Number.isFinite(endMs) ? Math.max(endMs, sevenDaysLater) : sevenDaysLater;
  return new Date(target).toISOString();
}

export function isEventUpcomingNow(row: CanonicalEvent, nowIso = new Date().toISOString()): boolean {
  if (row.status !== 'published' || isEventWithdrawn(row) || isEventCancelled(row)) return false;
  const nowMs = Date.parse(nowIso);
  if (!Number.isFinite(nowMs)) return false;

  const pubMs = parseStartInstantMs(row.publish_at);
  if (pubMs !== null && nowMs < pubMs) return false;

  const endMs = Date.parse(effectiveEventEndIso(row));
  return Number.isFinite(endMs) && nowMs < endMs;
}

export function isEventCancelBannerActive(row: CanonicalEvent, nowIso = new Date().toISOString()): boolean {
  if (!isEventCancelled(row) || isEventWithdrawn(row)) return false;
  const nowMs = Date.parse(nowIso);
  const untilIso = row.cancel_until || computeCancelUntil(row, row.cancelled_at ?? nowIso);
  const untilMs = Date.parse(untilIso);
  return Number.isFinite(nowMs) && Number.isFinite(untilMs) && nowMs <= untilMs;
}

export interface AttentionItem {
  occurrenceKey: string;
  severity: 'urgent' | 'operational' | 'routine';
  category: 'deadline' | 'linked_event' | 'translation' | 'review' | 'cron';
  title: string;
  reason: string;
  owner: string;
  dueDate: string | null;
  actionLabel: string;
  actionHref: string;
  canSnooze: boolean;
}

export function computeAttentionQueue(input: {
  posts: CanonicalNotice[];
  events: CanonicalEvent[];
  lastCronAt: string | null;
  snoozes: Record<string, string>; // occurrenceKey -> snoozed_until ISO
  nowIso?: string;
}): AttentionItem[] {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const nowMs = Date.parse(nowIso);
  const items: AttentionItem[] = [];
  const seen = new Set<string>();
  const eventById = new Map(input.events.map((e) => [e.id, e]));

  const pushUnique = (item: AttentionItem) => {
    if (seen.has(item.occurrenceKey)) return;
    // Snoozes hide routine items only until snoozed_until; urgent items remain visible
    const snoozeUntil = input.snoozes[item.occurrenceKey];
    if (item.canSnooze && snoozeUntil) {
      const sMs = Date.parse(snoozeUntil);
      if (Number.isFinite(sMs) && sMs > nowMs) return;
    }
    seen.add(item.occurrenceKey);
    items.push(item);
  };

  for (const p of input.posts) {
    if (isNoticeWithdrawn(p)) continue;
    const ver = p.version ?? 1;
    const label = p.en_title || p.slug || p.id;
    const owner = p.owner_label || 'Site Owner';

    // 1. Draft / in_review notice with deadline within 72 hours -> Urgent
    const dlMs = parseInstantMs(p.deadline_at);
    if ((p.status === 'draft' || p.status === 'in_review') && dlMs !== null) {
      const hoursLeft = (dlMs - nowMs) / 3_600_000;
      if (hoursLeft > 0 && hoursLeft <= 72) {
        pushUnique({
          occurrenceKey: `post:${p.id}:deadline_72h:v${ver}`,
          severity: 'urgent',
          category: 'deadline',
          title: label,
          reason: `Unpublished notice has a deadline within ${Math.ceil(hoursLeft)}h`,
          owner,
          dueDate: p.deadline_at ?? null,
          actionLabel: 'Review notice',
          actionHref: '/admin/notices',
          canSnooze: false,
        });
      }
    }

    // 2. Active notice linked to cancelled, withdrawn, or missing event
    if (isNoticeActiveNow(p, nowIso) && p.linked_event_id) {
      const ev = eventById.get(p.linked_event_id);
      if (!ev || isEventWithdrawn(ev) || isEventCancelled(ev)) {
        const statusDesc = !ev ? 'missing' : isEventWithdrawn(ev) ? 'withdrawn' : 'cancelled';
        pushUnique({
          occurrenceKey: `post:${p.id}:linked_event_${statusDesc}:${p.linked_event_id}:v${ev?.version ?? 0}`,
          severity: 'urgent',
          category: 'linked_event',
          title: label,
          reason: `Linked event is ${statusDesc} — verify notice wording`,
          owner,
          dueDate: null,
          actionLabel: 'Review linked notice',
          actionHref: '/admin/notices',
          canSnooze: false,
        });
      }
    }

    // 3. Published notice missing Kannada translation
    if (p.status === 'published' && !isNoticeExpired(p, nowIso)) {
      const missingKn =
        p.kn_tr_status === 'missing' || !p.kn_title || p.kn_title.trim() === '';
      if (missingKn) {
        pushUnique({
          occurrenceKey: `post:${p.id}:missing_kn:v${ver}`,
          severity: 'routine',
          category: 'translation',
          title: label,
          reason: 'Published notice is missing reviewed Kannada translation',
          owner,
          dueDate: null,
          actionLabel: 'Complete translation',
          actionHref: '/admin/notices',
          canSnooze: true,
        });
      }
    }

    // 4. Published notice due for content review
    const revMs = parseStartInstantMs(p.review_at);
    if (isNoticeActiveNow(p, nowIso) && revMs !== null && nowMs >= revMs) {
      pushUnique({
        occurrenceKey: `post:${p.id}:review_due:${p.review_at}`,
        severity: 'routine',
        category: 'review',
        title: label,
        reason: `Scheduled content review due (${p.review_at})`,
        owner,
        dueDate: p.review_at ?? null,
        actionLabel: 'Reconfirm or edit',
        actionHref: '/admin/notices',
        canSnooze: true,
      });
    }
  }

  for (const e of input.events) {
    if (isEventWithdrawn(e)) continue;
    const ver = e.version ?? 1;
    const label = e.en_title || e.slug || e.id;
    const owner = e.owner_label || 'Site Owner';

    if (isEventUpcomingNow(e, nowIso)) {
      const missingKn = e.kn_tr_status === 'missing' || !e.kn_title || e.kn_title.trim() === '';
      if (missingKn) {
        pushUnique({
          occurrenceKey: `event:${e.id}:missing_kn:v${ver}`,
          severity: 'routine',
          category: 'translation',
          title: label,
          reason: 'Upcoming event is missing reviewed Kannada translation',
          owner,
          dueDate: e.starts_at.slice(0, 10),
          actionLabel: 'Complete translation',
          actionHref: '/admin/events',
          canSnooze: true,
        });
      }
    }
  }

  // 5. Stale cron heartbeat (> 65 minutes old)
  if (input.lastCronAt) {
    const cronMs = Date.parse(input.lastCronAt);
    if (Number.isFinite(cronMs) && nowMs - cronMs > 65 * 60_000) {
      const dayKey = nowIso.slice(0, 10);
      pushUnique({
        occurrenceKey: `cron:stale:${dayKey}`,
        severity: 'operational',
        category: 'cron',
        title: 'Scheduled Worker Heartbeat',
        reason: `Last cron heartbeat was >1 hour ago (${input.lastCronAt.slice(0, 16)}Z)`,
        owner: 'Operations',
        dueDate: null,
        actionLabel: 'Inspect job health',
        actionHref: '/api/health',
        canSnooze: true,
      });
    }
  }

  const sevRank: Record<AttentionItem['severity'], number> = { urgent: 0, operational: 1, routine: 2 };
  items.sort((a, b) => {
    if (sevRank[a.severity] !== sevRank[b.severity]) return sevRank[a.severity] - sevRank[b.severity];
    if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1;
    if (a.dueDate && !b.dueDate) return -1;
    if (!a.dueDate && b.dueDate) return 1;
    return a.occurrenceKey < b.occurrenceKey ? -1 : 1;
  });

  return items;
}

/**
 * Inline FTS5 sync helper: removes stale entries for (entityType, entityId)
 * and inserts fresh EN/KN rows iff the item is currently eligible for public search.
 */
export async function syncEntityToFts5(
  db: D1Database | undefined,
  opts: {
    entityType: 'post' | 'event';
    entityId: string;
    slug: string;
    eligible: boolean;
    enTitle: string;
    enBody: string;
    knTitle: string;
    knBody: string;
  },
): Promise<void> {
  if (!db) return;
  try {
    await db
      .prepare('DELETE FROM search_index WHERE entity_type = ? AND entity_id = ?')
      .bind(opts.entityType, opts.entityId)
      .run();
    if (!opts.eligible) return;

    const enUrl = opts.entityType === 'post' ? `/en/notices/${opts.slug}` : `/en/events/${opts.entityId}`;
    const knUrl = opts.entityType === 'post' ? `/kn/notices/${opts.slug}` : `/kn/events/${opts.entityId}`;
    await db.batch([
      db
        .prepare(
          'INSERT INTO search_index (entity_type, entity_id, lang, slug, url, title, body) VALUES (?, ?, ?, ?, ?, ?, ?)',
        )
        .bind(opts.entityType, opts.entityId, 'en', opts.slug, enUrl, opts.enTitle, opts.enBody),
      db
        .prepare(
          'INSERT INTO search_index (entity_type, entity_id, lang, slug, url, title, body) VALUES (?, ?, ?, ?, ?, ?, ?)',
        )
        .bind(opts.entityType, opts.entityId, 'kn', opts.slug, knUrl, opts.knTitle, opts.knBody),
    ]);
  } catch {
    // Non-fatal if search_index FTS5 table is not present in minimal test env
  }
}
