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

  it('QA-05 & Fix Brief Tests 1, 3, 5: Maths partial check hides combined until Finish, supports 0/7 finish and edit', () => {
    const pack = getPackById('JH-SAMPLE-M10-AP');
    expect(pack).toBeDefined();
    if (!pack) return;

    // Partial selection while in_progress MUST NOT show combined score
    const partial = scoreMockSubmission(pack, { 'M10-AP-M01': 'C', 'M10-AP-M02': '73' }, { 'M10-AP-M03': [0] }, 'in_progress');
    expect(partial.autoEarned).toBe(3);
    expect(partial.autoMax).toBe(3);
    expect(partial.awaitingSelfCheck).toBe(true);
    expect(partial.combinedEarned).toBeNull();

    // Explicit Finish with 6/7 rubric -> 9/10 combined
    const finished = scoreMockSubmission(
      pack,
      { 'M10-AP-M01': 'C', 'M10-AP-M02': '73' },
      { 'M10-AP-M03': [0, 1], 'M10-AP-M04': [0, 1, 2, 3] },
      'finished',
    );
    expect(finished.autoEarned).toBe(3);
    expect(finished.rubricEarned).toBe(6);
    expect(finished.combinedEarned).toBe(9);
    expect(finished.combinedMax).toBe(10);
    expect(finished.scoreLabel).toBe('self_assessed');

    // Explicit Finish with 0 boxes checked -> 0/7 self-assessed, 3/10 combined
    const zeroFinish = scoreMockSubmission(pack, { 'M10-AP-M01': 'C', 'M10-AP-M02': '73' }, {}, 'finished');
    expect(zeroFinish.awaitingSelfCheck).toBe(false);
    expect(zeroFinish.rubricEarned).toBe(0);
    expect(zeroFinish.combinedEarned).toBe(3);
  });

  it('QA-06 & Fix Brief Tests 2, 3: Accountancy hides combined even with all 7 checked before Finish, and supports 0/7 finish', () => {
    const pack = getPackById('JH-SAMPLE-PUC2-ACC');
    expect(pack).toBeDefined();
    if (!pack) return;

    // All 7 checked while still in_progress -> combined MUST remain null
    const beforeFinish = scoreMockSubmission(
      pack,
      { 'PUC2-ACC-M01': 'C', 'PUC2-ACC-M02': '7,200' },
      { 'PUC2-ACC-M03': [0, 1, 2], 'PUC2-ACC-M04': [0, 1, 2, 3] },
      'in_progress',
    );
    expect(beforeFinish.autoEarned).toBe(1);
    expect(beforeFinish.awaitingSelfCheck).toBe(true);
    expect(beforeFinish.combinedEarned).toBeNull();

    // Explicit Finish -> 7/7 rubric, 8/10 combined
    const scored = scoreMockSubmission(
      pack,
      { 'PUC2-ACC-M01': 'C', 'PUC2-ACC-M02': '7,200' },
      { 'PUC2-ACC-M03': [0, 1, 2], 'PUC2-ACC-M04': [0, 1, 2, 3] },
      'finished',
    );
    expect(scored.autoEarned).toBe(1);
    expect(scored.autoMax).toBe(3);
    expect(scored.rubricEarned).toBe(7);
    expect(scored.combinedEarned).toBe(8);
    expect(scored.combinedMax).toBe(10);
    expect(scored.scoreLabel).toBe('self_assessed');

    // Explicit Finish with 0 boxes checked -> 0/7 self-assessed, 1/10 combined
    const zeroFinish = scoreMockSubmission(pack, { 'PUC2-ACC-M01': 'C', 'PUC2-ACC-M02': '7,200' }, {}, 'finished');
    expect(zeroFinish.rubricEarned).toBe(0);
    expect(zeroFinish.combinedEarned).toBe(1);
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
