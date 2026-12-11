import type { NumberAssessment, PracticeItem, StudyPack } from '../data/student-hub-packs';

export type ReviewOutcome = 'missed' | 'assisted' | 'independent';

export interface NumericParseResult {
  ok: boolean;
  value?: number;
  errorCode?: 'blank' | 'invalid_format' | 'wrong_unit';
}

const KANNADA_DIGITS: Record<string, string> = {
  '೦': '0',
  '೧': '1',
  '೨': '2',
  '೩': '3',
  '೪': '4',
  '೫': '5',
  '೬': '6',
  '೭': '7',
  '೮': '8',
  '೯': '9',
};

/**
 * Normalizes student numeric input:
 * - Converts Kannada decimal digits (೦-೯) to ASCII 0-9
 * - Converts Unicode minus (−, –, —) to ASCII '-'
 * - For currency items (displayCurrency === 'INR'), strips leading ₹ and valid grouping commas
 * - Rejects blank, NaN, partial matches, and unexpected trailing text (does NOT count as an attempt)
 */
export function normalizeNumericInput(
  raw: string,
  opts?: { displayCurrency?: 'INR'; expectedUnit?: string; providedUnit?: string },
): NumericParseResult {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) {
    return { ok: false, errorCode: 'blank' };
  }

  let s = trimmed
    .replace(/[೦-೯]/g, (ch) => KANNADA_DIGITS[ch] ?? ch)
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .trim();

  if (opts?.displayCurrency === 'INR') {
    s = s.replace(/^₹\s*/, '');
    // Allow valid grouping commas (standard 3-digit or Indian 2,2,3 grouping)
    if (s.includes(',')) {
      const validCommaPattern = /^[+-]?(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d+)?$/;
      if (!validCommaPattern.test(s)) {
        return { ok: false, errorCode: 'invalid_format' };
      }
      s = s.replace(/,/g, '');
    }
  } else if (s.includes(',')) {
    const validCommaPattern = /^[+-]?(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d+)?$/;
    if (!validCommaPattern.test(s)) {
      return { ok: false, errorCode: 'invalid_format' };
    }
    s = s.replace(/,/g, '');
  }

  // Require a complete, exact numeric token (no trailing text like "6000abc" or "5 cm")
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(s)) {
    return { ok: false, errorCode: 'invalid_format' };
  }

  const parsed = Number(s);
  if (!Number.isFinite(parsed)) {
    return { ok: false, errorCode: 'invalid_format' };
  }

  if (opts?.expectedUnit && opts.providedUnit !== undefined) {
    const normExp = opts.expectedUnit.trim().toLowerCase();
    const normProv = opts.providedUnit.trim().toLowerCase();
    if (normProv !== normExp) {
      return { ok: false, value: parsed, errorCode: 'wrong_unit' };
    }
  }

  return { ok: true, value: parsed };
}

export function evaluateNumericAnswer(
  raw: string,
  assessment: NumberAssessment,
  providedUnit?: string,
): { status: 'input_error' | 'wrong_unit' | 'correct' | 'incorrect'; parsed?: number } {
  const res = normalizeNumericInput(raw, {
    displayCurrency: assessment.displayCurrency,
    expectedUnit: assessment.unit,
    providedUnit,
  });

  if (!res.ok) {
    if (res.errorCode === 'wrong_unit') {
      const isCalcRight =
        res.value !== undefined && Math.abs(res.value - assessment.value) <= assessment.absoluteTolerance;
      return { status: isCalcRight ? 'wrong_unit' : 'incorrect', parsed: res.value };
    }
    return { status: 'input_error' };
  }

  const val = res.value ?? Number.NaN;
  const isCorrect = Math.abs(val - assessment.value) <= assessment.absoluteTolerance;
  return { status: isCorrect ? 'correct' : 'incorrect', parsed: val };
}

/**
 * Adds whole calendar days to a YYYY-MM-DD local date string deterministically.
 * Review intervals for v1:
 * - missed: +1 day
 * - assisted (correct with hint): +3 days
 * - independent (correct without hint): +7 days
 */
export function computeNextReviewDate(localDateIso: string, outcome: ReviewOutcome): string {
  const parts = localDateIso.split('-').map((p) => Number(p));
  const y = parts[0] ?? 2026;
  const m = parts[1] ?? 12;
  const d = parts[2] ?? 11;
  const addDays = outcome === 'missed' ? 1 : outcome === 'assisted' ? 3 : 7;
  const dt = new Date(Date.UTC(y, m - 1, d + addDays));
  const yyyy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export interface ItemProgressRecord {
  itemId: string;
  version: number;
  lastAttemptDate: string;
  outcome: ReviewOutcome;
  nextReviewDate: string;
}

/**
 * Orders practice items: overdue items first (oldest due date first),
 * then missed items, then new items, then future scheduled items.
 * A future item never displaces an overdue item.
 */
export function prioritizeReviewQueue(
  items: PracticeItem[],
  progress: Record<string, ItemProgressRecord>,
  todayIso: string,
  limit = 10,
): PracticeItem[] {
  const scored = items.map((item, idx) => {
    const rec = progress[item.id];
    let bucket = 2; // new item
    let sortKey = '9999-99-99';
    if (rec && rec.version === item.version) {
      if (rec.nextReviewDate <= todayIso) {
        bucket = 0; // overdue / due today
        sortKey = rec.nextReviewDate;
      } else if (rec.outcome === 'missed') {
        bucket = 1; // recently missed
        sortKey = rec.nextReviewDate;
      } else {
        bucket = 3; // future review
        sortKey = rec.nextReviewDate;
      }
    }
    return { item, idx, bucket, sortKey };
  });

  scored.sort((a, b) => {
    if (a.bucket !== b.bucket) return a.bucket - b.bucket;
    if (a.sortKey !== b.sortKey) return a.sortKey < b.sortKey ? -1 : 1;
    return a.idx - b.idx;
  });

  return scored.slice(0, limit).map((s) => s.item);
}

export type SelfCheckStatus = 'in_progress' | 'finished';

export interface MockScoreSummary {
  autoEarned: number;
  autoMax: number;
  rubricEarned: number;
  rubricMax: number;
  rubricItemsCheckedCount: number;
  rubricItemsTotalCount: number;
  selfCheckStatus: SelfCheckStatus;
  awaitingSelfCheck: boolean;
  combinedEarned: number | null;
  combinedMax: number;
  scoreLabel: 'self_assessed';
  perItem: Record<string, { earned: number; max: number; status: 'correct' | 'incorrect' | 'self_mark' | 'unanswered' }>;
}

/**
 * Deterministic mock scorer:
 * - Objective items (single_choice, number) score full marks or 0 (all-or-nothing)
 * - Self-mark items score sum of checked rubric criteria marks
 * - Combined mark is reported ONLY when selfCheckStatus === 'finished' (never inferred from checkbox count)
 */
export function scoreMockSubmission(
  pack: StudyPack,
  answers: Record<string, string>,
  rubricChecks: Record<string, number[]>,
  selfCheckStatus: SelfCheckStatus | boolean = 'in_progress',
): MockScoreSummary {
  const normalizedStatus: SelfCheckStatus =
    selfCheckStatus === 'finished' || selfCheckStatus === true ? 'finished' : 'in_progress';
  const mockItems = pack.mock.itemIds
    .map((id) => pack.items.find((it) => it.id === id))
    .filter((it): it is PracticeItem => Boolean(it));

  let autoEarned = 0;
  let autoMax = 0;
  let rubricEarned = 0;
  let rubricMax = 0;
  let rubricItemsCheckedCount = 0;
  let rubricItemsTotalCount = 0;
  const perItem: MockScoreSummary['perItem'] = {};

  for (const item of mockItems) {
    const raw = (answers[item.id] ?? '').trim();
    if (item.assessment.type === 'single_choice') {
      autoMax += item.marks;
      if (!raw) {
        perItem[item.id] = { earned: 0, max: item.marks, status: 'unanswered' };
      } else if (raw === item.assessment.correctChoiceId) {
        autoEarned += item.marks;
        perItem[item.id] = { earned: item.marks, max: item.marks, status: 'correct' };
      } else {
        perItem[item.id] = { earned: 0, max: item.marks, status: 'incorrect' };
      }
    } else if (item.assessment.type === 'number') {
      autoMax += item.marks;
      if (!raw) {
        perItem[item.id] = { earned: 0, max: item.marks, status: 'unanswered' };
      } else {
        const evalRes = evaluateNumericAnswer(raw, item.assessment);
        if (evalRes.status === 'correct') {
          autoEarned += item.marks;
          perItem[item.id] = { earned: item.marks, max: item.marks, status: 'correct' };
        } else {
          perItem[item.id] = { earned: 0, max: item.marks, status: 'incorrect' };
        }
      }
    } else {
      rubricMax += item.marks;
      rubricItemsTotalCount += 1;
      const checkedIndices = rubricChecks[item.id] ?? [];
      if (checkedIndices.length > 0) {
        rubricItemsCheckedCount += 1;
      }
      let earned = 0;
      for (const idx of checkedIndices) {
        const crit = item.assessment.rubric[idx];
        if (crit) earned += crit.marks;
      }
      earned = Math.min(earned, item.marks);
      rubricEarned += earned;
      perItem[item.id] = { earned, max: item.marks, status: 'self_mark' };
    }
  }

  const awaitingSelfCheck = rubricMax > 0 && normalizedStatus !== 'finished';
  const combinedMax = autoMax + rubricMax;
  const combinedEarned = awaitingSelfCheck ? null : autoEarned + rubricEarned;

  return {
    autoEarned,
    autoMax,
    rubricEarned,
    rubricMax,
    rubricItemsCheckedCount,
    rubricItemsTotalCount,
    selfCheckStatus: normalizedStatus,
    awaitingSelfCheck,
    combinedEarned,
    combinedMax,
    scoreLabel: 'self_assessed',
    perItem,
  };
}

export interface RevisionPlanDay {
  dayIndex: number;
  dateIso: string;
  totalMinutes: number;
  tasks: Array<{ subject: string; focus: string; minutes: number; priority: 'high' | 'normal' | 'buffer' }>;
}

export interface RevisionPlanResult {
  daysRemaining: number;
  isLastDayChecklist: boolean;
  days: RevisionPlanDay[];
  overflowCount: number;
}

function daysBetween(startIso: string, endIso: string): number {
  const s = startIso.split('-').map(Number);
  const e = endIso.split('-').map(Number);
  const t1 = Date.UTC(s[0] ?? 2026, (s[1] ?? 12) - 1, s[2] ?? 11);
  const t2 = Date.UTC(e[0] ?? 2026, (e[1] ?? 12) - 1, e[2] ?? 12);
  return Math.max(1, Math.round((t2 - t1) / 86_400_000));
}

function addCalDays(startIso: string, offset: number): string {
  const s = startIso.split('-').map(Number);
  const dt = new Date(Date.UTC(s[0] ?? 2026, (s[1] ?? 12) - 1, (s[2] ?? 11) + offset));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

export function buildRevisionPlan(opts: {
  todayIso: string;
  targetDateIso: string;
  subjects: string[];
  minutesPerDay: number;
  weakTopics?: string[];
  missedDays?: number;
}): RevisionPlanResult {
  const safeSubjects = opts.subjects.length > 0 ? opts.subjects : ['Mathematics', 'Science'];
  const budget = Math.max(15, Math.min(240, opts.minutesPerDay || 45));
  const rawDays = daysBetween(opts.todayIso, opts.targetDateIso);
  const effectiveDays = Math.max(1, rawDays - Math.max(0, opts.missedDays ?? 0));

  if (effectiveDays <= 1) {
    const slot = Math.max(10, Math.floor(budget / Math.min(3, safeSubjects.length + 1)));
    const tasks: RevisionPlanDay['tasks'] = [];
    let used = 0;
    for (const subj of safeSubjects.slice(0, 2)) {
      if (used + slot <= budget) {
        tasks.push({ subject: subj, focus: 'Formula & key-error quick check', minutes: slot, priority: 'high' });
        used += slot;
      }
    }
    if (budget - used >= 5) {
      tasks.push({ subject: 'Exam Readiness', focus: 'Hall ticket, stationery & rest buffer', minutes: budget - used, priority: 'buffer' });
    }
    return {
      daysRemaining: 1,
      isLastDayChecklist: true,
      days: [{ dayIndex: 1, dateIso: opts.todayIso, totalMinutes: budget, tasks }],
      overflowCount: Math.max(0, safeSubjects.length - 2),
    };
  }

  const maxPlanDays = Math.min(effectiveDays, 14);
  const weak = opts.weakTopics ?? [];
  const queue: Array<{ subject: string; focus: string; minutes: number; priority: 'high' | 'normal' }> = [];

  for (const w of weak) {
    queue.push({ subject: w, focus: 'Weak-topic repair & retry', minutes: Math.min(25, Math.floor(budget * 0.6)), priority: 'high' });
  }
  for (let i = 0; i < maxPlanDays; i++) {
    const subj = safeSubjects[i % safeSubjects.length] ?? 'Study';
    queue.push({ subject: subj, focus: i % 2 === 0 ? 'Active recall & practice' : 'Past paper & self-check', minutes: Math.min(25, Math.floor(budget * 0.55)), priority: 'normal' });
  }

  const days: RevisionPlanDay[] = [];
  let cursor = 0;
  for (let d = 0; d < maxPlanDays; d++) {
    const dateIso = addCalDays(opts.todayIso, d + (opts.missedDays ?? 0));
    const tasks: RevisionPlanDay['tasks'] = [];
    let used = 0;
    while (cursor < queue.length) {
      const next = queue[cursor];
      if (!next) break;
      if (used + next.minutes > budget && tasks.length > 0) break;
      const allocated = Math.min(next.minutes, budget - used);
      if (allocated <= 0) break;
      tasks.push({ ...next, minutes: allocated });
      used += allocated;
      cursor += 1;
      if (used >= Math.floor(budget * 0.8)) break; // Reserve ~20% buffer
    }
    if (budget - used >= 5) {
      tasks.push({ subject: 'Buffer', focus: 'Spaced review / catch-up buffer', minutes: budget - used, priority: 'buffer' });
    }
    days.push({ dayIndex: d + 1, dateIso, totalMinutes: budget, tasks });
  }

  return {
    daysRemaining: effectiveDays,
    isLastDayChecklist: false,
    days,
    overflowCount: Math.max(0, queue.length - cursor),
  };
}
