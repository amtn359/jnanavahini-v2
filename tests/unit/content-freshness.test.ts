import { describe, expect, it } from 'vitest';
import {
  type CanonicalEvent,
  type CanonicalNotice,
  computeAttentionQueue,
  computeCancelUntil,
  effectiveEventEndIso,
  isEventCancelBannerActive,
  isEventUpcomingNow,
  isNoticeActiveNow,
  isNoticeDeadlinePassed,
  isNoticeExpired,
  isNoticeWithdrawn,
} from '../../src/lib/visibility';

describe('Content Freshness & Canonical Visibility (F04–F16)', () => {
  it('F04: enforces publish_at (inclusive) and expire_at (exclusive) at read time without cron', () => {
    const notice: CanonicalNotice = {
      id: 'post_1',
      slug: 'pu-admissions',
      status: 'published',
      publish_at: '2026-05-01T00:00:00+05:30',
      expire_at: '2026-05-10',
    };

    // Before publish_at -> hidden
    expect(isNoticeActiveNow(notice, '2026-04-30T18:29:59Z')).toBe(false);
    // Exactly at publish_at (2026-05-01 00:00 IST = 2026-04-30 18:30Z) -> visible
    expect(isNoticeActiveNow(notice, '2026-04-30T18:30:00Z')).toBe(true);
    // Still visible through 2026-05-10 23:59:59 IST (= 2026-05-10T18:29:59Z)
    expect(isNoticeActiveNow(notice, '2026-05-10T18:29:59Z')).toBe(true);
    // Expired at 2026-05-11 00:00:00 IST (= 2026-05-10T18:30:00Z)
    expect(isNoticeActiveNow(notice, '2026-05-10T18:30:00Z')).toBe(false);
    expect(isNoticeExpired(notice, '2026-05-10T18:30:00Z')).toBe(true);
  });

  it('F05: detects passed deadlines while keeping notice active until expire_at', () => {
    const notice: CanonicalNotice = {
      id: 'post_2',
      slug: 'scholarship-form',
      status: 'published',
      publish_at: '2026-05-01',
      deadline_at: '2026-05-05',
      expire_at: '2026-05-15',
    };

    expect(isNoticeDeadlinePassed(notice, '2026-05-05T18:00:00Z')).toBe(false);
    expect(isNoticeDeadlinePassed(notice, '2026-05-06T00:00:00Z')).toBe(true);
    expect(isNoticeActiveNow(notice, '2026-05-06T00:00:00Z')).toBe(true);
  });

  it('F06: treats withdrawn notices as immediately inactive and withdrawn', () => {
    const withdrawn: CanonicalNotice = {
      id: 'post_3',
      slug: 'mistaken-circular',
      status: 'published',
      publish_at: '2026-05-01',
      withdrawn_at: '2026-05-02T06:00:00Z',
    };

    expect(isNoticeWithdrawn(withdrawn)).toBe(true);
    expect(isNoticeActiveNow(withdrawn, '2026-05-02T06:01:00Z')).toBe(false);
    expect(isNoticeExpired(withdrawn, '2026-05-02T06:01:00Z')).toBe(false);
  });

  it('F08: transitions events from upcoming to past using IST end-of-day when ends_at is null', () => {
    const ev: CanonicalEvent = {
      id: 'evt_1',
      slug: 'science-expo',
      starts_at: '2026-06-15T10:00:00+05:30',
      ends_at: null,
      status: 'published',
    };

    // 2026-06-15 23:59:59 IST = 2026-06-15T18:29:59.000Z
    expect(effectiveEventEndIso(ev)).toBe('2026-06-15T18:29:59.000Z');
    expect(isEventUpcomingNow(ev, '2026-06-15T12:00:00Z')).toBe(true);
    expect(isEventUpcomingNow(ev, '2026-06-15T18:30:00Z')).toBe(false);
  });

  it('F09: keeps cancelled event banner visible for 7 days (or until event end) while excluding from upcoming', () => {
    const ev: CanonicalEvent = {
      id: 'evt_2',
      slug: 'sports-day',
      starts_at: '2026-06-20T09:00:00+05:30',
      ends_at: '2026-06-20T16:00:00+05:30',
      status: 'published',
      cancelled_at: '2026-06-18T05:00:00Z',
      cancel_note_en: 'Postponed due to heavy monsoon rain.',
    };
    ev.cancel_until = computeCancelUntil(ev, ev.cancelled_at!);

    expect(isEventUpcomingNow(ev, '2026-06-19T05:00:00Z')).toBe(false);
    expect(isEventCancelBannerActive(ev, '2026-06-24T05:00:00Z')).toBe(true);
    // After 7 days from cancellation (2026-06-25T05:00:00Z) -> banner retires
    expect(isEventCancelBannerActive(ev, '2026-06-26T05:00:00Z')).toBe(false);
  });

  it('F10 & F12 & F16: builds deduplicated Needs Attention queue, respects snoozes on routine items, and never hides urgent alerts', () => {
    const nowIso = '2026-06-10T06:00:00Z';
    const posts: CanonicalNotice[] = [
      {
        id: 'p_urgent_dl',
        slug: 'exam-fee',
        status: 'draft',
        deadline_at: '2026-06-11',
        en_title: 'Exam Fee Draft',
        version: 1,
      },
      {
        id: 'p_linked',
        slug: 'sports-notice',
        status: 'published',
        publish_at: '2026-06-01',
        linked_event_id: 'evt_cancelled',
        en_title: 'Sports Day Circular',
        kn_title: 'ಕ್ರೀಡಾ ದಿನ',
        kn_tr_status: 'reviewed',
        version: 2,
      },
      {
        id: 'p_missing_kn',
        slug: 'holiday-notice',
        status: 'published',
        publish_at: '2026-06-01',
        en_title: 'Holiday Notice',
        kn_title: 'Holiday Notice',
        kn_tr_status: 'missing',
        review_at: '2026-06-05',
        version: 1,
      },
    ];
    const events: CanonicalEvent[] = [
      {
        id: 'evt_cancelled',
        slug: 'sports-day',
        starts_at: '2026-06-20T09:00:00+05:30',
        status: 'published',
        cancelled_at: '2026-06-09T10:00:00Z',
        version: 3,
      },
    ];

    const queue = computeAttentionQueue({
      posts,
      events,
      lastCronAt: '2026-06-10T04:00:00Z', // 2h ago -> stale (>65m)
      snoozes: {
        // Attempt to snooze both an urgent item and a routine item
        'post:p_urgent_dl:deadline_72h:v1': '2026-06-20T00:00:00Z',
        'post:p_missing_kn:missing_kn:v1': '2026-06-20T00:00:00Z',
      },
      nowIso,
    });

    const keys = queue.map((i) => i.occurrenceKey);
    // Urgent items CANNOT be snoozed away
    expect(keys).toContain('post:p_urgent_dl:deadline_72h:v1');
    expect(keys).toContain('post:p_linked:linked_event_cancelled:evt_cancelled:v3');
    // Routine snoozed item IS hidden
    expect(keys).not.toContain('post:p_missing_kn:missing_kn:v1');
    // Non-snoozed review due + stale cron ARE present
    expect(keys).toContain('post:p_missing_kn:review_due:2026-06-05');
    expect(keys).toContain('cron:stale:2026-06-10');
    // Urgent items sort first
    expect(queue[0]?.severity).toBe('urgent');
    expect(queue[1]?.severity).toBe('urgent');
  });
});
