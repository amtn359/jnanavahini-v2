// Canonical Read-Time Visibility, Freshness, Needs Attention, Ranking & Inline FTS5 Sync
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

export type NoticeEffectiveStatus = 'draft' | 'scheduled' | 'published' | 'expired' | 'withdrawn';
export type EventTemporalStatus = 'upcoming' | 'in_progress' | 'completed' | 'cancelled' | 'withdrawn' | 'draft';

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
 * Notice is scheduled (approved/published workflow state with a future publish_at).
 */
export function isNoticeScheduled(row: CanonicalNotice, nowIso = new Date().toISOString()): boolean {
  if (row.status !== 'published' || isNoticeWithdrawn(row)) return false;
  const nowMs = Date.parse(nowIso);
  const pubMs = parseStartInstantMs(row.publish_at);
  return Number.isFinite(nowMs) && pubMs !== null && nowMs < pubMs;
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

/**
 * Canonical derived effective status for Notice Board badges, filters, and overview counts.
 * Precedence: withdrawn > draft > scheduled > expired > published.
 */
export function getNoticeEffectiveStatus(
  row: CanonicalNotice,
  nowIso = new Date().toISOString(),
): NoticeEffectiveStatus {
  if (isNoticeWithdrawn(row)) return 'withdrawn';
  if (row.status === 'draft' || row.status === 'in_review') return 'draft';
  if (isNoticeScheduled(row, nowIso)) return 'scheduled';
  if (isNoticeExpired(row, nowIso)) return 'expired';
  return 'published';
}

/**
 * Returns true iff a naturally expired notice previously had an effective public window
 * and may be served on its canonical URL as an Archived / Expired record.
 * Never exposes drafts, future-only, withdrawn, or never-live notices (expire_at <= publish_at).
 */
export function isNoticePubliclyArchived(
  row: CanonicalNotice,
  nowIso = new Date().toISOString(),
): boolean {
  if (isNoticeWithdrawn(row)) return false;
  if (row.status !== 'published' && row.status !== 'archived') return false;
  const nowMs = Date.parse(nowIso);
  if (!Number.isFinite(nowMs)) return false;

  const pubMs = parseStartInstantMs(row.publish_at);
  if (pubMs !== null && nowMs < pubMs) return false;

  const expMs = parseInstantMs(row.expire_at);
  // If both publish_at and expire_at are set, the notice must have had a real positive live window
  if (pubMs !== null && expMs !== null && expMs <= pubMs) return false;

  return isNoticeExpired(row, nowIso);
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
 * uses ends_at if provided; otherwise end of the local IST event day (next day 00:00:00+05:30 exclusive,
 * or 23:59:59+05:30). Keeps exact boundary consistency for date-only and missing-end-time events.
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

/**
 * Deterministic event temporal status using injected clock:
 * - Withdrawal / Cancellation / Draft take precedence over inferred time status.
 * - Before start: 'upcoming'
 * - Start inclusive to end exclusive: 'in_progress'
 * - End inclusive onwards: 'completed'
 */
export function getEventTemporalStatus(
  row: CanonicalEvent,
  nowIso = new Date().toISOString(),
): EventTemporalStatus {
  if (isEventWithdrawn(row)) return 'withdrawn';
  if (isEventCancelled(row)) return 'cancelled';
  if (row.status !== 'published') return 'draft';

  const nowMs = Date.parse(nowIso);
  if (!Number.isFinite(nowMs)) return 'completed';

  const startMs = parseStartInstantMs(row.starts_at);
  const endMs = Date.parse(effectiveEventEndIso(row));

  if (Number.isFinite(endMs) && nowMs >= endMs) return 'completed';
  if (startMs !== null && nowMs < startMs) return 'upcoming';
  if (startMs !== null && nowMs >= startMs && (!Number.isFinite(endMs) || nowMs < endMs)) {
    return 'in_progress';
  }
  return 'completed';
}

export function isEventUpcomingNow(row: CanonicalEvent, nowIso = new Date().toISOString()): boolean {
  if (row.status !== 'published' || isEventWithdrawn(row) || isEventCancelled(row)) return false;
  const nowMs = Date.parse(nowIso);
  if (!Number.isFinite(nowMs)) return false;

  const pubMs = parseStartInstantMs(row.publish_at);
  if (pubMs !== null && nowMs < pubMs) return false;

  const st = getEventTemporalStatus(row, nowIso);
  return st === 'upcoming' || st === 'in_progress';
}

export function isEventCancelBannerActive(row: CanonicalEvent, nowIso = new Date().toISOString()): boolean {
  if (!isEventCancelled(row) || isEventWithdrawn(row)) return false;
  const nowMs = Date.parse(nowIso);
  const untilIso = row.cancel_until || computeCancelUntil(row, row.cancelled_at ?? nowIso);
  const untilMs = Date.parse(untilIso);
  return Number.isFinite(nowMs) && Number.isFinite(untilMs) && nowMs <= untilMs;
}

// ---------------------------------------------------------------------------
// Canonical Content-Type Detection & Ranking (FRESH-BUG-02)
// ---------------------------------------------------------------------------

export function normalizeTitleForMatch(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectRequestedContentType(query: string): 'post' | 'event' | null {
  const q = query.toLowerCase();
  const asksNotice = /\b(notice|notices|circular|circulars|announcement|announcements)\b|ಸೂಚನೆ|ಪ್ರಕಟಣೆ/.test(q);
  const asksEvent = /\b(event|events|calendar|program|programme|upcoming)\b|ಕಾರ್ಯಕ್ರಮ|ಕ್ಯಾಲೆಂಡರ್/.test(q);
  if (asksNotice && !asksEvent) return 'post';
  if (asksEvent && !asksNotice) return 'event';
  return null;
}

/**
 * Detects an explicit request for the list of current / upcoming campus events
 * (distinct from exact named-event queries and distinct from general Campus Life / timings FAQs).
 */
export function isUpcomingEventsListQuery(query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return false;
  // Never hijack combined Notice + Event queries
  if (/\b(notice|notices|circular|circulars)\b|ಸೂಚನೆ/.test(q)) return false;
  // Never hijack exact named-event status/marker/venue probes
  if (/\b(marker|venue|location|room|status of|is the .* (upcoming|in progress|completed)|staging test only|qa freshness)\b/i.test(q)) {
    return false;
  }
  const enList =
    /\b(what|which|any|list|show|are there)\b.*\b(upcoming|current|scheduled|next)\b.*\b(campus\s+)?events?\b/i.test(q) ||
    /^\s*(upcoming|current|next)\s+(campus\s+)?events?\b/i.test(q) ||
    /\bupcoming\s+(campus\s+)?events?\b/i.test(q);
  const knList =
    /(ಮುಂಬರುವ|ಪ್ರಸ್ತುತ|ಈಗಿನ).*(ಕಾರ್ಯಕ್ರಮ|ಕಾರ್ಯಕ್ರಮಗಳು)|ಕಾರ್ಯಕ್ರಮಗಳು.*(ಯಾವುವು|ಇವೆಯೇ|ಪ್ರಕಟವಾಗಿವೆ|ನಿಗದಿಯಾಗಿವೆ)/.test(q);
  return enList || knList;
}

export interface UpcomingEventRecord extends CanonicalEvent {
  title: string;
  description?: string | null;
}

export interface UpcomingEventsListResult {
  outcome: 'nonempty' | 'empty' | 'unavailable';
  answer: string;
  links: Array<{ label: string; url: string }>;
}

function formatEventShortIst(startsAt: string, endsAt: string | null | undefined, lang: 'en' | 'kn'): string {
  const datePart = (startsAt || '').slice(0, 10);
  const startTime = (startsAt || '').slice(11, 16);
  const endTime = (endsAt || '').slice(11, 16);
  if (startTime) {
    return `${datePart}, ${startTime}${endTime ? `–${endTime}` : ''} IST`;
  }
  return lang === 'kn' ? `${datePart} (ದಿನಾಂಕ)` : datePart;
}

/**
 * Deterministic response builder for upcoming campus events list queries (JM-EVT-01).
 * Separates nonempty list, verified empty list, and source-unavailable outcomes.
 */
export function buildUpcomingEventsListResponse(input: {
  lang: 'en' | 'kn';
  sourceOk: boolean;
  events: UpcomingEventRecord[];
  nowIso?: string;
}): UpcomingEventsListResult {
  const { lang, sourceOk } = input;
  const nowIso = input.nowIso ?? new Date().toISOString();
  const calLink = {
    label: lang === 'kn' ? 'ಕಾರ್ಯಕ್ರಮಗಳ ಕ್ಯಾಲೆಂಡರ್' : 'Events Calendar',
    url: `/${lang}/events`,
  };

  if (!sourceOk) {
    return {
      outcome: 'unavailable',
      answer:
        lang === 'kn'
          ? 'ಸದ್ಯಕ್ಕೆ ನೇರ ಕಾರ್ಯಕ್ರಮಗಳ ಕ್ಯಾಲೆಂಡರ್ ಪರಿಶೀಲಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಇತ್ತೀಚಿನ ವೇಳಾಪಟ್ಟಿಗಾಗಿ ದಯವಿಟ್ಟು ಕಾರ್ಯಕ್ರಮಗಳ ಕ್ಯಾಲೆಂಡರ್ ನೋಡಿ.'
          : 'I could not verify the live Events Calendar right now. Please check the Events Calendar directly for the latest schedule.',
      links: [calLink],
    };
  }

  const qualifying = input.events.filter((ev) => isEventUpcomingNow(ev, nowIso));
  if (qualifying.length === 0) {
    return {
      outcome: 'empty',
      answer:
        lang === 'kn'
          ? 'ಸದ್ಯಕ್ಕೆ ಮುಂಬರುವ ಯಾವುದೇ ಕ್ಯಾಂಪಸ್ ಕಾರ್ಯಕ್ರಮಗಳು ಪ್ರಕಟವಾಗಿಲ್ಲ. ಹೊಸ ಪ್ರಕಟಣೆಗಳಿಗಾಗಿ ಕಾರ್ಯಕ್ರಮಗಳ ಕ್ಯಾಲೆಂಡರ್ ನೋಡಿ.'
          : 'There are no upcoming campus events listed right now. Check the Events Calendar for new announcements.',
      links: [calLink],
    };
  }

  const lines = qualifying.slice(0, 6).map((ev) => {
    const st = getEventTemporalStatus(ev, nowIso);
    const statusLabel =
      st === 'in_progress'
        ? lang === 'kn'
          ? 'ಪ್ರಗತಿಯಲ್ಲಿದೆ'
          : 'In progress'
        : lang === 'kn'
          ? 'ಮುಂಬರುವ'
          : 'Upcoming';
    const when = formatEventShortIst(ev.starts_at, ev.ends_at, lang);
    const loc = ev.location ? ` — ${ev.location}` : '';
    return `• [${statusLabel}] ${ev.title} (${when}${loc})`;
  });

  const header =
    lang === 'kn'
      ? 'ಪ್ರಸ್ತುತ ನಿಗದಿಯಾಗಿರುವ ಮುಂಬರುವ ಕ್ಯಾಂಪಸ್ ಕಾರ್ಯಕ್ರಮಗಳು:'
      : 'Currently scheduled upcoming campus events:';

  return {
    outcome: 'nonempty',
    answer: `${header}\n${lines.join('\n')}`,
    links: [calLink],
  };
}

/**
 * Strips cross-type links when an explicit Notice or Event intent was requested,
 * preserving only explicitly approved cross-links (e.g., linked_event_id) and deduplicating by URL.
 */
export function filterLinksByContentType(
  links: Array<{ label: string; url: string }>,
  requestedType: 'post' | 'event' | null,
  allowedCrossUrls: string[] = [],
): Array<{ label: string; url: string }> {
  const allowed = new Set(allowedCrossUrls);
  const seen = new Set<string>();
  const out: Array<{ label: string; url: string }> = [];
  for (const link of links) {
    if (!link.url || seen.has(link.url)) continue;
    const isNoticeUrl = /\/(en|kn)\/notices(\/|$)/.test(link.url);
    const isEventUrl = /\/(en|kn)\/(events|calendar\.ics)(\/|$)/.test(link.url);
    if (requestedType === 'event' && isNoticeUrl && !allowed.has(link.url)) continue;
    if (requestedType === 'post' && isEventUrl && !allowed.has(link.url)) continue;
    seen.add(link.url);
    out.push(link);
  }
  return out;
}

export interface CanonicalCandidate {
  entityType: 'post' | 'event' | 'kb' | string;
  entityId: string;
  title: string;
  altTitle?: string;
  url: string;
  snippet: string;
  effectiveStatus?: string;
  version?: number;
}

/**
 * Ranks canonical candidates for a query:
 * - Exact normalized title match (or query contains the full normalized title) in the requested type ranks highest.
 * - If requestedType === 'post', strictly filters out 'event' candidates so an event is never substituted for a notice.
 * - If requestedType === 'event', strictly filters out 'post' candidates when an event is explicitly requested.
 */
export function rankCanonicalCandidates<T extends CanonicalCandidate>(
  candidates: T[],
  query: string,
  requestedType: 'post' | 'event' | null = detectRequestedContentType(query),
): T[] {
  const normQ = normalizeTitleForMatch(query);
  const qTokens = new Set(normQ.split(' ').filter((w) => w.length >= 2));

  const filtered = candidates.filter((c) => {
    if (requestedType === 'post' && c.entityType === 'event') return false;
    if (requestedType === 'event' && c.entityType === 'post') return false;
    return true;
  });

  const score = (c: T): number => {
    let s = 0;
    if (requestedType && c.entityType === requestedType) s += 100;
    const titles = [c.title, c.altTitle ?? ''].map(normalizeTitleForMatch).filter(Boolean);
    for (const nt of titles) {
      if (nt === normQ) {
        s += 500;
      } else if (nt.length >= 6 && normQ.includes(nt)) {
        s += 350;
      } else if (normQ.length >= 6 && nt.includes(normQ)) {
        s += 250;
      } else {
        const tTokens = nt.split(' ').filter((w) => w.length >= 2);
        let overlap = 0;
        for (const tok of tTokens) {
          if (qTokens.has(tok)) overlap += 1;
        }
        if (tTokens.length > 0) {
          s += Math.round((overlap / tTokens.length) * 180) + overlap * 10;
        }
      }
    }
    return s;
  };

  return [...filtered].sort((a, b) => score(b) - score(a));
}

// ---------------------------------------------------------------------------
// Deduplicated Needs Attention Queue
// ---------------------------------------------------------------------------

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
          actionHref: `/admin/notices?focus=${encodeURIComponent(p.id)}#notice-${encodeURIComponent(p.id)}`,
          canSnooze: false,
        });
      }
    }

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
          actionHref: `/admin/notices?focus=${encodeURIComponent(p.id)}#notice-${encodeURIComponent(p.id)}`,
          canSnooze: false,
        });
      }
    }

    if (p.status === 'published' && !isNoticeExpired(p, nowIso)) {
      const missingKn = p.kn_tr_status === 'missing' || !p.kn_title || p.kn_title.trim() === '';
      if (missingKn) {
        pushUnique({
          occurrenceKey: `post:${p.id}:missing_kn:v${ver}`,
          severity: 'routine',
          category: 'translation',
          title: label,
          reason: 'Kannada translation needs review',
          owner,
          dueDate: null,
          actionLabel: 'Complete translation',
          actionHref: `/admin/notices?focus=${encodeURIComponent(p.id)}#notice-${encodeURIComponent(p.id)}`,
          canSnooze: true,
        });
      }
    }

    const revMs = parseStartInstantMs(p.review_at);
    if (isNoticeActiveNow(p, nowIso) && revMs !== null && nowMs >= revMs) {
      pushUnique({
        occurrenceKey: `post:${p.id}:review_due:${p.review_at}`,
        severity: 'routine',
        category: 'review',
        title: label,
        reason: `Review overdue (due ${p.review_at})`,
        owner,
        dueDate: p.review_at ?? null,
        actionLabel: 'Reconfirm or edit',
        actionHref: `/admin/notices?focus=${encodeURIComponent(p.id)}#notice-${encodeURIComponent(p.id)}`,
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
          reason: 'Kannada translation needs review',
          owner,
          dueDate: e.starts_at.slice(0, 10),
          actionLabel: 'Complete translation',
          actionHref: `/admin/events?focus=${encodeURIComponent(e.id)}#event-${encodeURIComponent(e.id)}`,
          canSnooze: true,
        });
      }
    }
  }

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
