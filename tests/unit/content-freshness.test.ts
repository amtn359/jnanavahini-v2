import { describe, expect, it } from 'vitest';
import {
  type CanonicalEvent,
  type CanonicalNotice,
  computeAttentionQueue,
  computeCancelUntil,
  detectRequestedContentType,
  effectiveEventEndIso,
  getEventTemporalStatus,
  getNoticeEffectiveStatus,
  isEventCancelBannerActive,
  isEventUpcomingNow,
  isNoticeActiveNow,
  isNoticeDeadlinePassed,
  isNoticeExpired,
  isNoticePubliclyArchived,
  isNoticeScheduled,
  isNoticeWithdrawn,
  rankCanonicalCandidates,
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

    expect(isNoticeActiveNow(notice, '2026-04-30T18:29:59Z')).toBe(false);
    expect(isNoticeActiveNow(notice, '2026-04-30T18:30:00Z')).toBe(true);
    expect(isNoticeActiveNow(notice, '2026-05-10T18:29:59Z')).toBe(true);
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
      lastCronAt: '2026-06-10T04:00:00Z',
      snoozes: {
        'post:p_urgent_dl:deadline_72h:v1': '2026-06-20T00:00:00Z',
        'post:p_missing_kn:missing_kn:v1': '2026-06-20T00:00:00Z',
      },
      nowIso,
    });

    const keys = queue.map((i) => i.occurrenceKey);
    expect(keys).toContain('post:p_urgent_dl:deadline_72h:v1');
    expect(keys).toContain('post:p_linked:linked_event_cancelled:evt_cancelled:v3');
    expect(keys).not.toContain('post:p_missing_kn:missing_kn:v1');
    expect(keys).toContain('post:p_missing_kn:review_due:2026-06-05');
    expect(keys).toContain('cron:stale:2026-06-10');
    expect(queue[0]?.severity).toBe('urgent');
    expect(queue[1]?.severity).toBe('urgent');
  });
});

describe('Staging Freshness Fixes (FRESH-BUG-01 through FRESH-BUG-04)', () => {
  it('FRESH-BUG-01: resolves exact event temporal status at start-1s, start, end-1s, end, end+1s, date-only, no-end, cancelled, and withdrawn', () => {
    // 2026-12-11 20:52:00+05:30 = 2026-12-11T15:22:00Z
    // 2026-12-11 20:57:00+05:30 = 2026-12-11T15:27:00Z
    const timed: CanonicalEvent = {
      id: 'evt_qa_timed',
      slug: 'qa-timed-event',
      starts_at: '2026-12-11T20:52:00+05:30',
      ends_at: '2026-12-11T20:57:00+05:30',
      status: 'published',
    };

    expect(getEventTemporalStatus(timed, '2026-12-11T15:21:59Z')).toBe('upcoming');
    expect(getEventTemporalStatus(timed, '2026-12-11T15:22:00Z')).toBe('in_progress');
    expect(getEventTemporalStatus(timed, '2026-12-11T15:26:59Z')).toBe('in_progress');
    expect(getEventTemporalStatus(timed, '2026-12-11T15:27:00Z')).toBe('completed');
    expect(getEventTemporalStatus(timed, '2026-12-11T15:27:01Z')).toBe('completed');

    // Calendar upcoming predicate aligns: true before end, false at/after end
    expect(isEventUpcomingNow(timed, '2026-12-11T15:26:59Z')).toBe(true);
    expect(isEventUpcomingNow(timed, '2026-12-11T15:27:00Z')).toBe(false);

    // Date-only event
    const dateOnly: CanonicalEvent = {
      id: 'evt_date_only',
      slug: 'annual-day',
      starts_at: '2026-12-15',
      status: 'published',
    };
    expect(getEventTemporalStatus(dateOnly, '2026-12-14T18:29:59Z')).toBe('upcoming');
    expect(getEventTemporalStatus(dateOnly, '2026-12-15T06:00:00Z')).toBe('in_progress');
    expect(getEventTemporalStatus(dateOnly, '2026-12-15T18:30:00Z')).toBe('completed');

    // Timed event without ends_at stays active until 23:59:59 IST
    const noEnd: CanonicalEvent = {
      id: 'evt_no_end',
      slug: 'seminar',
      starts_at: '2026-12-15T10:00:00+05:30',
      ends_at: null,
      status: 'published',
    };
    expect(getEventTemporalStatus(noEnd, '2026-12-15T04:29:59Z')).toBe('upcoming');
    expect(getEventTemporalStatus(noEnd, '2026-12-15T04:30:00Z')).toBe('in_progress');
    expect(getEventTemporalStatus(noEnd, '2026-12-15T18:29:59Z')).toBe('completed');

    // Cancellation & withdrawal override time status
    expect(getEventTemporalStatus({ ...timed, cancelled_at: '2026-12-11T15:00:00Z' }, '2026-12-11T15:21:00Z')).toBe('cancelled');
    expect(getEventTemporalStatus({ ...timed, withdrawn_at: '2026-12-11T15:00:00Z' }, '2026-12-11T15:21:00Z')).toBe('withdrawn');
  });

  it('FRESH-BUG-02: keeps Notice and Event types strictly separate even with a shared title prefix', () => {
    const candidates = [
      {
        entityType: 'event',
        entityId: 'evt_qa_1',
        title: 'QA Freshness 2046 Event (STAGING TEST ONLY)',
        altTitle: 'QA Freshness 2046 ಕಾರ್ಯಕ್ರಮ',
        url: '/en/events/evt_qa_1',
        snippet: 'Marker: QA Indigo Lantern. Venue: QA Copper Room.',
      },
      {
        entityType: 'post',
        entityId: 'post_qa_1',
        title: 'QA Freshness 2046 Notice (STAGING TEST ONLY)',
        altTitle: 'QA Freshness 2046 ಸೂಚನೆ',
        url: '/en/notices/qa-freshness-2046-notice',
        snippet: 'Marker: QA Violet Ledger.',
      },
    ];

    const noticeQuery = 'What is the marker in QA Freshness 2046 Notice (STAGING TEST ONLY)?';
    expect(detectRequestedContentType(noticeQuery)).toBe('post');
    const rankedNotice = rankCanonicalCandidates(candidates, noticeQuery);
    expect(rankedNotice).toHaveLength(1);
    expect(rankedNotice[0]?.entityType).toBe('post');
    expect(rankedNotice[0]?.url).toBe('/en/notices/qa-freshness-2046-notice');
    expect(rankedNotice[0]?.snippet).toContain('QA Violet Ledger');

    const eventQuery = 'What is the venue for QA Freshness 2046 Event (STAGING TEST ONLY)?';
    expect(detectRequestedContentType(eventQuery)).toBe('event');
    const rankedEvent = rankCanonicalCandidates(candidates, eventQuery);
    expect(rankedEvent).toHaveLength(1);
    expect(rankedEvent[0]?.entityType).toBe('event');
    expect(rankedEvent[0]?.snippet).toContain('QA Copper Room');

    // Kannada localized notice query
    const knNoticeQuery = 'QA Freshness 2046 ಸೂಚನೆ ಬಗ್ಗೆ ಮಾಹಿತಿ ನೀಡಿ';
    expect(detectRequestedContentType(knNoticeQuery)).toBe('post');
    const rankedKn = rankCanonicalCandidates(candidates, knNoticeQuery);
    expect(rankedKn[0]?.entityType).toBe('post');
  });

  it('FRESH-BUG-03: derives Scheduled, Published, Expired, Draft, and Withdrawn across IST day boundaries', () => {
    const scheduledNotice: CanonicalNotice = {
      id: 'post_sched',
      slug: 'future-notice',
      status: 'published',
      publish_at: '2026-12-15',
      expire_at: '2026-12-20',
    };

    // Before 2026-12-15 00:00:00 IST (= 2026-12-14T18:30:00Z) -> Scheduled
    expect(isNoticeScheduled(scheduledNotice, '2026-12-14T18:29:59Z')).toBe(true);
    expect(getNoticeEffectiveStatus(scheduledNotice, '2026-12-14T18:29:59Z')).toBe('scheduled');
    expect(isNoticeActiveNow(scheduledNotice, '2026-12-14T18:29:59Z')).toBe(false);

    // At 2026-12-15 00:00:00 IST -> Published
    expect(isNoticeScheduled(scheduledNotice, '2026-12-14T18:30:00Z')).toBe(false);
    expect(getNoticeEffectiveStatus(scheduledNotice, '2026-12-14T18:30:00Z')).toBe('published');
    expect(isNoticeActiveNow(scheduledNotice, '2026-12-14T18:30:00Z')).toBe(true);

    // After 2026-12-20 23:59:59 IST (= 2026-12-20T18:30:00Z) -> Expired
    expect(getNoticeEffectiveStatus(scheduledNotice, '2026-12-20T18:30:00Z')).toBe('expired');

    // Draft and Withdrawn always override date-derived states (even after schedule elapses)
    expect(getNoticeEffectiveStatus({ ...scheduledNotice, status: 'draft' }, '2026-12-16T06:00:00Z')).toBe('draft');
    expect(
      getNoticeEffectiveStatus(
        { ...scheduledNotice, withdrawn_at: '2026-12-12T10:00:00Z' },
        '2026-12-16T06:00:00Z',
      ),
    ).toBe('withdrawn');
  });

  it('FRESH-BUG-04: serves public archive only for previously live expired notices, never drafts, future, never-live, or withdrawn', () => {
    const nowIso = '2026-12-12T06:00:00Z';

    // Previously live (published Dec 1, expired Dec 10) -> publicly archived
    expect(
      isNoticePubliclyArchived(
        { id: 'n1', slug: 'n1', status: 'published', publish_at: '2026-12-01', expire_at: '2026-12-10' },
        nowIso,
      ),
    ).toBe(true);

    // Expired without ever being live (expire_at before publish_at) -> NOT archived
    expect(
      isNoticePubliclyArchived(
        { id: 'n2', slug: 'n2', status: 'published', publish_at: '2026-12-10', expire_at: '2026-12-05' },
        nowIso,
      ),
    ).toBe(false);

    // Future scheduled -> NOT archived
    expect(
      isNoticePubliclyArchived(
        { id: 'n3', slug: 'n3', status: 'published', publish_at: '2026-12-20', expire_at: '2026-12-25' },
        nowIso,
      ),
    ).toBe(false);

    // Draft with past dates -> NOT archived
    expect(
      isNoticePubliclyArchived(
        { id: 'n4', slug: 'n4', status: 'draft', publish_at: '2026-12-01', expire_at: '2026-12-10' },
        nowIso,
      ),
    ).toBe(false);

    // Withdrawn -> NOT archived (must return 410 Gone)
    expect(
      isNoticePubliclyArchived(
        {
          id: 'n5',
          slug: 'n5',
          status: 'published',
          publish_at: '2026-12-01',
          expire_at: '2026-12-10',
          withdrawn_at: '2026-12-11T10:00:00Z',
        },
        nowIso,
      ),
    ).toBe(false);
  });
});
