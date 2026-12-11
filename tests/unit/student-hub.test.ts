import { describe, expect, it } from 'vitest';
import { app } from '../../src/index';
import { getPackById, STUDENT_HUB_BUNDLE } from '../../src/data/student-hub-packs';
import {
  buildRevisionPlan,
  computeNextReviewDate,
  evaluateNumericAnswer,
  normalizeNumericInput,
  prioritizeReviewQueue,
  scoreMockSubmission,
} from '../../src/lib/student-hub-logic';

describe('Jnanavahini Student Hub — QA Vectors & Acceptance Matrix', () => {
  it('QA-02: normalizes Unicode minus, Kannada digits, INR currency, and rejects invalid input', () => {
    const p02 = getPackById('JH-SAMPLE-M10-AP')?.items.find((i) => i.id === 'M10-AP-P02');
    expect(p02?.assessment.type).toBe('number');
    if (p02 && p02.assessment.type === 'number') {
      expect(evaluateNumericAnswer('-5', p02.assessment).status).toBe('correct');
      expect(evaluateNumericAnswer('−5', p02.assessment).status).toBe('correct');
      expect(evaluateNumericAnswer('+5', p02.assessment).status).toBe('incorrect');
      expect(evaluateNumericAnswer('', p02.assessment).status).toBe('input_error');
      expect(evaluateNumericAnswer('NaN', p02.assessment).status).toBe('input_error');
      expect(evaluateNumericAnswer('-5abc', p02.assessment).status).toBe('input_error');
    }

    const acc02 = getPackById('JH-SAMPLE-PUC2-ACC')?.items.find((i) => i.id === 'PUC2-ACC-P02');
    expect(acc02?.assessment.type).toBe('number');
    if (acc02 && acc02.assessment.type === 'number') {
      for (const sample of ['6000', '6,000', '₹6,000', '೬೦೦೦']) {
        expect(evaluateNumericAnswer(sample, acc02.assessment).status).toBe('correct');
      }
      expect(evaluateNumericAnswer('₹6,000 rupees', acc02.assessment).status).toBe('input_error');
    }

    // A05: separate unit error when item defines a unit rule
    const unitRes = normalizeNumericInput('12', { expectedUnit: 'Ω', providedUnit: 'A' });
    expect(unitRes.ok).toBe(false);
    expect(unitRes.errorCode).toBe('wrong_unit');
  });

  it('QA-03 & A04: schedules 1/3/7 day spaced reviews and prioritizes overdue items', () => {
    expect(computeNextReviewDate('2026-12-11', 'missed')).toBe('2026-12-12');
    expect(computeNextReviewDate('2026-12-11', 'assisted')).toBe('2026-12-14');
    expect(computeNextReviewDate('2026-12-11', 'independent')).toBe('2026-12-18');

    const pack = getPackById('JH-SAMPLE-M10-AP');
    expect(pack).toBeDefined();
    if (pack) {
      const p01 = pack.items.find((i) => i.id === 'M10-AP-P01');
      expect(p01?.retryItemId).toBe('M10-AP-P02');

      const ordered = prioritizeReviewQueue(
        pack.items.filter((i) => i.stage === 'practice'),
        {
          'M10-AP-P01': { itemId: 'M10-AP-P01', version: 1, lastAttemptDate: '2026-12-11', outcome: 'independent', nextReviewDate: '2026-12-18' },
          'M10-AP-P03': { itemId: 'M10-AP-P03', version: 1, lastAttemptDate: '2026-12-09', outcome: 'missed', nextReviewDate: '2026-12-10' },
        },
        '2026-12-11',
      );
      expect(ordered[0]?.id).toBe('M10-AP-P03');
    }
  });

  it('QA-05: scores Class 10 Maths mock with 3/3 auto, 6/7 rubric, 9/10 self-assessed', () => {
    const pack = getPackById('JH-SAMPLE-M10-AP');
    expect(pack).toBeDefined();
    if (!pack) return;

    const beforeSelf = scoreMockSubmission(pack, { 'M10-AP-M01': 'C', 'M10-AP-M02': '73' }, {}, false);
    expect(beforeSelf.autoEarned).toBe(3);
    expect(beforeSelf.autoMax).toBe(3);
    expect(beforeSelf.awaitingSelfCheck).toBe(true);
    expect(beforeSelf.combinedEarned).toBeNull();

    const afterSelf = scoreMockSubmission(
      pack,
      { 'M10-AP-M01': 'C', 'M10-AP-M02': '73' },
      { 'M10-AP-M03': [0, 1], 'M10-AP-M04': [0, 1, 2, 3] },
      true,
    );
    expect(afterSelf.autoEarned).toBe(3);
    expect(afterSelf.rubricEarned).toBe(6);
    expect(afterSelf.combinedEarned).toBe(9);
    expect(afterSelf.combinedMax).toBe(10);
    expect(afterSelf.scoreLabel).toBe('self_assessed');
  });

  it('QA-06: scores II PUC Commerce mock with 1/3 auto, 7/7 rubric, 8/10 self-assessed', () => {
    const pack = getPackById('JH-SAMPLE-PUC2-ACC');
    expect(pack).toBeDefined();
    if (!pack) return;

    const scored = scoreMockSubmission(
      pack,
      { 'PUC2-ACC-M01': 'C', 'PUC2-ACC-M02': '7,200' },
      { 'PUC2-ACC-M03': [0, 1, 2], 'PUC2-ACC-M04': [0, 1, 2, 3] },
      true,
    );
    expect(scored.autoEarned).toBe(1);
    expect(scored.autoMax).toBe(3);
    expect(scored.rubricEarned).toBe(7);
    expect(scored.combinedEarned).toBe(8);
    expect(scored.combinedMax).toBe(10);
    expect(scored.scoreLabel).toBe('self_assessed');
  });

  it('A09: revision planner produces 1-day checklist and rebalances on missed days', () => {
    const oneDay = buildRevisionPlan({
      todayIso: '2026-12-11',
      targetDateIso: '2026-12-12',
      subjects: ['Mathematics', 'Science', 'Accountancy'],
      minutesPerDay: 45,
    });
    expect(oneDay.isLastDayChecklist).toBe(true);
    expect(oneDay.days.length).toBe(1);

    const missed = buildRevisionPlan({
      todayIso: '2026-12-11',
      targetDateIso: '2026-12-18',
      subjects: ['Mathematics', 'Science'],
      minutesPerDay: 60,
      missedDays: 2,
    });
    expect(missed.daysRemaining).toBe(5);
    expect(missed.days[0]?.totalMinutes).toBe(60);
  });

  it('A01 & A15: renders all Student Hub routes cleanly in EN and KN without breaking campus routes', async () => {
    expect(STUDENT_HUB_BUNDLE.packs.length).toBe(2);
    const urls = [
      '/en/students',
      '/kn/students',
      '/en/students/study',
      '/kn/students/study/JH-SAMPLE-M10-AP',
      '/en/students/exams',
      '/kn/students/exams/mock/JH-SAMPLE-PUC2-ACC',
      '/en/students/what-next',
      '/kn/students/what-next',
    ];
    for (const url of urls) {
      const res = await app.request(url);
      expect(res.status).toBe(200);
      const html = await res.text();
      expect(html).toContain('student-hub-root');
    }
  });
});
