import { describe, expect, it } from 'vitest';
import { BENCH, LEG_EXT, SQUAT, checkIn, phase, plan } from '../../tests/fixtures';
import {
  currentPhase,
  describeLimit,
  isHeavierPrescription,
  isLoosening,
  isPhaseOverdue,
  limitWarnings,
  nextPhase,
  NO_RULES,
  redFlags,
  rulesForExercise,
  symmetryPercent,
  planLoosenings,
  followingPhase,
} from './rehab';
import { rehabSummary, summaryCsv, summaryHtml } from './rehabSummary';
import type { RehabLimit, RehabPrescription } from './types';

const limit = (over: Partial<RehabLimit> = {}): RehabLimit => ({
  id: 'l',
  type: 'maxLoad',
  exerciseId: null,
  muscle: 'quads',
  value: 40,
  note: '',
  createdAt: 0,
  ...over,
});
const prescription = (over: Partial<RehabPrescription> = {}): RehabPrescription => ({
  id: 'p',
  exerciseId: 'squat',
  sets: 3,
  repMin: 10,
  repMax: 12,
  seconds: null,
  loadKg: 20,
  restSec: null,
  perWeek: 3,
  note: '',
  source: 'clinician',
  ...over,
});

describe('which limits apply', () => {
  it('leaves unrelated exercises completely alone', () => {
    expect(rulesForExercise(BENCH, [plan({ muscles: ['quads'], phases: [phase({ limits: [limit()] })] })])).toBe(
      NO_RULES,
    );
  });

  it('applies a muscle limit to exercises that train it directly', () => {
    expect(rulesForExercise(SQUAT, [plan({ phases: [phase({ limits: [limit()] })] })])).toMatchObject({
      maxLoadKg: 40,
      painStop: 4,
    });
  });

  it('warns, but does not enforce, when the muscle only helps out', () => {
    const rules = rulesForExercise(SQUAT, [plan({ phases: [phase({ limits: [limit({ muscle: 'glutes' })] })] })]);
    expect(rules.maxLoadKg).toBeNull();
    expect(rules.cautions).toHaveLength(1);
    expect(rules.painStop).toBe(4);
  });

  it('applies limits even before the phase is confirmed', () => {
    const p = plan({ phases: [phase({ approvedOn: null, limits: [limit()] })] });
    expect(rulesForExercise(SQUAT, [p]).maxLoadKg).toBe(40);
  });

  it('keeps prescriptions unusable until the clinician approved the phase', () => {
    const p = (approvedOn: string | null) =>
      plan({ phases: [phase({ approvedOn, prescriptions: [prescription()] })] });
    expect(rulesForExercise(SQUAT, [p(null)])).toMatchObject({ prescription: null, holdLoad: true });
    expect(rulesForExercise(SQUAT, [p('2026-01-01')]).prescription).not.toBeNull();
  });

  it('takes the strictest of several limits and plans', () => {
    const a = plan({ phases: [phase({ painStop: 5, limits: [limit({ value: 60 }), limit({ value: 50 })] })] });
    const b = plan({ phases: [phase({ painStop: 3, limits: [limit({ value: 45 })] })] });
    expect(rulesForExercise(SQUAT, [a, b])).toMatchObject({ maxLoadKg: 45, painStop: 3 });
  });

  it('ignores paused and finished plans', () => {
    for (const status of ['paused', 'completed'] as const) {
      expect(rulesForExercise(SQUAT, [plan({ status, phases: [phase({ limits: [limit()] })] })])).toBe(NO_RULES);
    }
  });

  it('uses only the current phase and never moves on by itself', () => {
    const one = phase({ id: 'one', endDay: '2026-01-10', limits: [limit({ value: 20 })] });
    const two = phase({ id: 'two', startDay: '2026-01-11', limits: [limit({ value: 60 })] });
    const p = plan({ phases: [one, two], currentPhaseId: 'one' });
    expect(isPhaseOverdue(one, '2026-02-01')).toBe(true);
    expect(currentPhase(p)?.id).toBe('one');
    expect(nextPhase(p)?.id).toBe('two');
    expect(rulesForExercise(SQUAT, [p]).maxLoadKg).toBe(20);
  });

  it('holds the load on covered muscles unless told otherwise', () => {
    const p = (selfProgress: boolean) => plan({ muscles: ['quads'], phases: [phase({ selfProgress })] });
    expect(rulesForExercise(LEG_EXT, [p(false)]).holdLoad).toBe(true);
    expect(rulesForExercise(LEG_EXT, [p(true)]).holdLoad).toBe(false);
  });
});

describe('warnings on a logged set', () => {
  const rules = { ...NO_RULES, maxLoadKg: 40, maxReps: 12, maxSets: 3 };

  it('is quiet up to and including the limit', () => {
    expect(limitWarnings(rules, { weightKg: 40, reps: 12 }, 3, 'metric')).toEqual([]);
  });

  it('names every limit that was passed', () => {
    const w = limitWarnings(rules, { weightKg: 42.5, reps: 13 }, 4, 'metric');
    expect(w).toHaveLength(3);
    expect(w[0]).toBe('42.5 kg is over the 40 kg limit in your rehab plan.');
  });

  it('warns above a prescribed load', () => {
    const r = { ...NO_RULES, prescription: prescription({ loadKg: 20 }) };
    expect(limitWarnings(r, { weightKg: 25, reps: 10 }, 1, 'metric')).toHaveLength(1);
    expect(limitWarnings(r, { weightKg: 20, reps: 10 }, 1, 'metric')).toHaveLength(0);
  });

  it('is not fooled by pound conversions', () => {
    const r = { ...NO_RULES, maxLoadKg: 90 * 0.45359237 };
    expect(limitWarnings(r, { weightKg: 40.82, reps: 5 }, 1, 'imperial')).toEqual([]);
  });
});

describe('loosening a limit', () => {
  it('knows raising or removing a limit from tightening it', () => {
    expect(isLoosening(limit(), limit({ value: 50 }))).toBe(true);
    expect(isLoosening(limit(), limit({ value: 30 }))).toBe(false);
    expect(isLoosening(limit(), limit({ value: null }))).toBe(true);
    expect(isLoosening(limit(), null)).toBe(true);
    expect(isLoosening(null, limit())).toBe(false);
  });

  it('treats swapping what it applies to as loosening', () => {
    expect(isLoosening(limit(), limit({ muscle: 'calves' }))).toBe(true);
    expect(isLoosening(limit({ type: 'block', value: null }), limit())).toBe(true);
    expect(isLoosening(limit({ type: 'note' }), null)).toBe(false);
  });

  it('spots heavier prescriptions', () => {
    expect(isHeavierPrescription(prescription(), prescription({ loadKg: 25 }))).toBe(true);
    expect(isHeavierPrescription(prescription(), prescription({ loadKg: null }))).toBe(true);
    expect(isHeavierPrescription(prescription(), prescription({ sets: 4 }))).toBe(true);
    expect(isHeavierPrescription(prescription(), prescription({ loadKg: 15 }))).toBe(false);
  });
});

describe('red flags', () => {
  const day = (n: number) => `2026-01-0${n}`;
  const kinds = (c: Parameters<typeof redFlags>) => redFlags(...c).map((f) => f.kind);

  it('raises one for each warning sign', () => {
    const c = checkIn(day(1), { givingWay: true, locking: true, swelling: 'severe', newInjury: true });
    expect(kinds([c, []])).toEqual(['newInjury', 'givingWay', 'locking', 'severeSwelling']);
  });

  it('stays quiet on an ordinary day', () => {
    const c = checkIn(day(1), { pain: 6, swelling: 'moderate', givingWay: false, locking: false, newInjury: false });
    expect(kinds([c, []])).toEqual([]);
  });

  it('flags pain that climbs three days in a row', () => {
    const others = [checkIn(day(1), { pain: 2 }), checkIn(day(2), { pain: 3 })];
    expect(kinds([checkIn(day(3), { pain: 4 }), others])).toEqual(['risingPain']);
    expect(kinds([checkIn(day(3), { pain: 3 }), others])).toEqual([]);
  });

  it('needs the days to be next to each other', () => {
    const others = [checkIn(day(1), { pain: 2 }), checkIn(day(3), { pain: 3 })];
    expect(kinds([checkIn(day(4), { pain: 5 }), others])).toEqual([]);
  });

  it('uses the corrected answer when a check-in is edited', () => {
    const others = [checkIn(day(1), { pain: 2 }), checkIn(day(2), { pain: 3 }), checkIn(day(3), { pain: 9 })];
    expect(kinds([checkIn(day(3), { pain: 1 }), others])).toEqual([]);
  });

  it('does not mix up two plans', () => {
    const others = [checkIn(day(1), { pain: 2, planId: 'x' }), checkIn(day(2), { pain: 3, planId: 'x' })];
    expect(kinds([checkIn(day(3), { pain: 4 }), others])).toEqual([]);
  });
});

describe('descriptions and symmetry', () => {
  it('describes limits in plain words', () => {
    const name = () => 'Leg press';
    expect(describeLimit(limit(), name, 'metric')).toBe('Quads exercises: no more than 40 kg');
    expect(describeLimit(limit({ exerciseId: 'x', muscle: null, type: 'maxRange', value: 90 }), name, 'metric')).toBe(
      'Leg press: bend no further than 90°',
    );
    expect(describeLimit(limit({ muscle: null, type: 'weightBearing', value: null, note: 'Two crutches' }), name, 'metric')).toBe(
      'Two crutches',
    );
  });

  it('compares the recovering side with the other one', () => {
    expect(symmetryPercent({ left: 72, right: 90 }, 'left')).toBeCloseTo(80);
    expect(symmetryPercent({ left: 90, right: 72 }, 'right')).toBeCloseTo(80);
    expect(symmetryPercent({ left: 72, right: null }, 'left')).toBeNull();
    expect(symmetryPercent({ left: 72, right: 0 }, 'left')).toBeNull();
    expect(symmetryPercent({ left: 72, right: 90 }, null)).toBeNull();
  });
});

describe('changes to a whole plan', () => {
  const limit = (over = {}) => ({ id: 'l1', type: 'maxLoad' as const, exerciseId: 'x', muscle: null, value: 40, note: '', createdAt: 0, ...over });
  const pre = (over = {}) => ({ id: 'p1', exerciseId: 'x', sets: 3, repMin: 8, repMax: 10, seconds: null, loadKg: 20, restSec: null, perWeek: 3, note: '', source: 'clinician' as const, ...over });
  const one = phase({ id: 'a', limits: [limit()], prescriptions: [pre()] });
  const two = phase({ id: 'b', approvedOn: null });
  const before = plan({ muscles: ['quads', 'calves'], phases: [one, two], currentPhaseId: 'a' });
  const withPhase = (over: Partial<typeof one>) => ({ ...before, phases: [{ ...one, ...over }, two] });
  const n = (after: typeof before) => planLoosenings(before, after).length;

  it('lets stricter and neutral changes through', () => {
    expect(n(before)).toBe(0);
    expect(n(withPhase({ painStop: 3, name: 'New name', note: 'x' }))).toBe(0);
    expect(n(withPhase({ limits: [limit({ value: 30 }), limit({ id: 'l2' })] }))).toBe(0);
    expect(n(withPhase({ prescriptions: [pre({ loadKg: 15 })] }))).toBe(0);
    expect(n(withPhase({ prescriptions: [] }))).toBe(0);
    expect(n({ ...before, muscles: ['quads', 'calves', 'glutes'] })).toBe(0);
  });

  it('catches everything that allows more', () => {
    expect(n({ ...before, status: 'paused' })).toBe(1);
    expect(n({ ...before, status: 'completed' })).toBe(1);
    expect(n({ ...before, muscles: ['quads'] })).toBe(1);
    expect(n({ ...before, currentPhaseId: 'b' })).toBe(1);
    expect(n({ ...before, phases: [two] })).toBe(1);
    expect(n({ ...before, phases: [] })).toBe(1);
    expect(n(withPhase({ painStop: 6 }))).toBe(1);
    expect(n(withPhase({ selfProgress: true }))).toBe(1);
    expect(n(withPhase({ limits: [] }))).toBe(1);
    expect(n(withPhase({ limits: [limit({ value: 50 })] }))).toBe(1);
    expect(n(withPhase({ prescriptions: [pre({ loadKg: 25 })] }))).toBe(1);
    expect(n(withPhase({ prescriptions: [pre(), pre({ id: 'p2' })] }))).toBe(1);
  });

  it('asks for approval once, and not about a plan that isn’t active', () => {
    const open = plan({ phases: [phase({ id: 'a', approvedOn: null, prescriptions: [pre()] })], currentPhaseId: 'a' });
    const approved = { ...open, phases: [{ ...open.phases[0]!, approvedOn: '2026-02-01' }] };
    expect(planLoosenings(open, approved)).toHaveLength(1);
    // Not in force yet, so typing in exercises is free.
    expect(planLoosenings(open, { ...open, phases: [{ ...open.phases[0]!, prescriptions: [pre({ loadKg: 99 })] }] })).toEqual([]);
    expect(planLoosenings({ ...before, status: 'paused' }, { ...before, status: 'active' })).toEqual([]);
  });

  it('starts a new phase unapproved, with the same limits', () => {
    let i = 0;
    const next = followingPhase({ ...before, phases: [phase({ selfProgress: true, painStop: 3, limits: [limit()] })] }, () => `n${i++}`);
    expect(next).toMatchObject({ name: 'Phase 2', approvedOn: null, selfProgress: false, painStop: 3 });
    expect(next.limits[0]).toMatchObject({ value: 40 });
    expect(next.limits[0]!.id).not.toBe('l1');
  });
});

describe('summary for the clinician', () => {
  it('escapes what the user typed and leaves empty parts out', () => {
    const p = plan({ injury: '<b>Knee</b>' });
    const sections = rehabSummary({ plan: p, checkIns: [checkIn('2026-02-01', { pain: 3 })], flags: [], milestones: [], reviews: [], audit: [] }, (x) => x, 'metric', '2026-01-01');
    expect(sections.map((s) => s.title)).toEqual(['<b>Knee</b>', 'Current phase: Phase 1', 'Check-ins since Jan 1, 2026']);
    const html = summaryHtml(sections, '2026-02-02');
    expect(html).not.toContain('<b>Knee');
    expect(html).toContain('&lt;b&gt;Knee');
    expect(summaryCsv(sections)).toContain('3');
  });
});
