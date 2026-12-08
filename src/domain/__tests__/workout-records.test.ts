import { describe, expect, it } from '@jest/globals';
import { LoggedSet, State, WeightUnit, WorkoutSession } from '../model';
import { exerciseTarget, liveRecord, setRecord, topTarget, workoutSummary } from '../workouts';
import { trainingState } from '../../test-support/fixtures';

const NONE = { heaviest: false, oneRepMax: false };

const set = (load: number, reps: number, done = true): LoggedSet => ({ load, reps, done });

/** A synthetic Upper body session holding one exercise's sets. */
function session(
  date: string,
  sets: LoggedSet[],
  { unit = 'lb' as WeightUnit, status = 'completed' as WorkoutSession['status'] } = {},
): WorkoutSession {
  return {
    id: `session:${date}`,
    templateId: 'template-upper',
    routineId: 'upper',
    occurrenceId: `${date}:routine:upper`,
    scheduledDate: date,
    date,
    startedAt: `${date}T12:00:00.000Z`,
    finishedAt: status === 'completed' ? `${date}T13:00:00.000Z` : null,
    status,
    note: '',
    exercises: [
      {
        exerciseId: 'upper-a',
        name: 'Bench press',
        unit,
        plan: { sets: sets.length, repsMin: 8, repsMax: null, load: null },
        sets,
      },
    ],
  };
}

const NOW = 'session:2026-11-09';

/** History, then today's session in progress. */
function training(history: WorkoutSession[], unit: WeightUnit = 'lb'): State {
  return {
    ...trainingState(),
    workoutSessions: [...history, session('2026-11-09', [], { unit, status: 'active' })],
  };
}

const record = (state: State, logged: LoggedSet) => setRecord(state, NOW, 'Bench press', logged);

describe('setRecord', () => {
  it('finds no record in the first session of an exercise: there is nothing to beat', () => {
    expect(record(training([]), set(185, 8))).toEqual(NONE);
  });

  it('calls a load above every finished session the heaviest', () => {
    const state = training([
      session('2026-10-26', [set(185, 8)]),
      session('2026-11-02', [set(180, 8)]),
    ]);
    expect(record(state, set(190, 8))).toEqual({ heaviest: true, oneRepMax: true });
    // Heavier than last time, but not than the time before.
    expect(record(state, set(182.5, 5)).heaviest).toBe(false);
  });

  it('finds an estimated one-rep max record at a lighter load', () => {
    const state = training([session('2026-11-02', [set(185, 5)])]);
    // 185 × 5 is 216 estimated; 175 × 10 is 233.5.
    expect(record(state, set(175, 10))).toEqual({ heaviest: false, oneRepMax: true });
  });

  it('does not call a tie a record', () => {
    const state = training([session('2026-11-02', [set(185, 8)])]);
    expect(record(state, set(185, 8))).toEqual(NONE);
    // The same estimate once rounded to the nearest 0.5: 234.33 and 234.5 both read 234.5.
    expect(record(state, set(180.4, 9))).toEqual(NONE);
  });

  it('compares pounds and kilograms after conversion', () => {
    // 100 kg is 220.462 lb.
    const inPounds = training([session('2026-11-02', [set(100, 5)], { unit: 'kg' })]);
    expect(record(inPounds, set(220.46, 5))).toEqual(NONE);
    expect(record(inPounds, set(221, 5))).toEqual({ heaviest: true, oneRepMax: true });
    // 225 lb reads as 102.1 kg, so 110 kg beats it and 100 kg does not.
    const inKilos = training([session('2026-11-02', [set(225, 5)])], 'kg');
    expect(record(inKilos, set(100, 5))).toEqual(NONE);
    expect(record(inKilos, set(110, 5)).heaviest).toBe(true);
  });

  it('compares the loads themselves, not the figures rounded for display', () => {
    // 50 kg is 110.231 lb, which shows as 110.2.
    const state = training([session('2026-11-02', [set(50, 5)], { unit: 'kg' })]);
    expect(record(state, set(110.21, 5)).heaviest).toBe(false);
    expect(record(state, set(110.24, 5)).heaviest).toBe(true);
    // 100 lb is 45.359 kg, which shows as 45.4.
    const inKilos = training([session('2026-11-02', [set(100, 5)])], 'kg');
    expect(record(inKilos, set(45.38, 5)).heaviest).toBe(true);
  });

  it('never counts a bodyweight set, as the record or as the bar', () => {
    const weighted = training([session('2026-11-02', [set(25, 8)])]);
    expect(record(weighted, set(0, 40))).toEqual(NONE);
    const bodyweight = training([session('2026-11-02', [set(0, 8)])]);
    expect(record(bodyweight, set(10, 8))).toEqual(NONE);
  });

  it('ignores unfinished sessions and sets that were not performed', () => {
    const state = training([
      session('2026-10-26', [set(185, 8), set(300, 8, false), set(300, 0)]),
      session('2026-11-02', [set(225, 8)], { status: 'active' }),
    ]);
    expect(record(state, set(190, 8)).heaviest).toBe(true);
    expect(record(state, set(190, 8, false))).toEqual(NONE);
  });

  it('compares a finished session only with what was finished before it', () => {
    const state = {
      ...trainingState(),
      workoutSessions: [
        session('2026-11-02', [set(185, 8)]),
        session('2026-11-09', [set(190, 8)]),
        session('2026-11-16', [set(200, 8)]),
      ],
    };
    expect(record(state, set(190, 8)).heaviest).toBe(true);
  });

  it('knows the exercise by name from another plan', () => {
    const earlier = session('2026-11-02', [set(185, 8)]);
    earlier.exercises[0] = { ...earlier.exercises[0], exerciseId: 'other', name: ' bench PRESS ' };
    expect(record(training([earlier]), set(190, 8)).heaviest).toBe(true);
  });
});

describe('liveRecord', () => {
  /** One earlier 185 × 8, and today's sets as they stand. */
  function now(sets: LoggedSet[]): State {
    return {
      ...trainingState(),
      workoutSessions: [
        session('2026-11-02', [set(185, 8)]),
        session('2026-11-09', sets, { status: 'active' }),
      ],
    };
  }
  const kind = (sets: LoggedSet[], index: number) => liveRecord(now(sets), NOW, 'upper-a', index);

  it('names the heaviest first, else the estimated one-rep max', () => {
    expect(kind([set(190, 8)], 0)).toBe('heaviest');
    expect(kind([set(175, 12)], 0)).toBe('oneRepMax');
    expect(kind([set(185, 8)], 0)).toBeNull();
  });

  it('does not repeat a record for a set that only matches one already done today', () => {
    expect(kind([set(190, 8), set(190, 8)], 1)).toBeNull();
    expect(kind([set(190, 8), set(195, 5)], 1)).toBe('heaviest');
    expect(kind([set(190, 8), set(190, 9)], 1)).toBe('oneRepMax');
    // A set not done yet is no bar to beat.
    expect(kind([set(200, 8, false), set(190, 8)], 1)).toBe('heaviest');
  });

  it('counts the sets of another workout left unfinished the same day', () => {
    const left = {
      ...session('2026-11-09', [set(200, 8), set(250, 8, false)], { status: 'active' }),
      id: 'session:left',
      occurrenceId: 'left',
    };
    const after = (logged: LoggedSet) => {
      const state = now([logged]);
      const both = { ...state, workoutSessions: [...state.workoutSessions, left] };
      return liveRecord(both, NOW, 'upper-a', 0);
    };
    expect(after(set(190, 8))).toBeNull();
    expect(after(set(205, 8))).toBe('heaviest');
    // Another day's unfinished workout is still no bar.
    const old = { ...left, date: '2026-11-08' };
    const state = now([set(190, 8)]);
    const both = { ...state, workoutSessions: [...state.workoutSessions, old] };
    expect(liveRecord(both, NOW, 'upper-a', 0)).toBe('heaviest');
  });
});

describe('an exercise planned twice in one workout', () => {
  /** A heavy block and a back-off block under one name. */
  function twice(status: WorkoutSession['status'], backOff: LoggedSet[]): State {
    const current = session('2026-11-09', [set(195, 3)], { status });
    current.exercises.push({ ...current.exercises[0], exerciseId: 'back-off', sets: backOff });
    return {
      ...trainingState(),
      workoutSessions: [session('2026-11-02', [set(185, 8)]), current],
    };
  }

  it('reads the set that was ticked, against both blocks', () => {
    // 190 beats last week, but not the 195 already done in the first block.
    const state = twice('active', [set(190, 3)]);
    expect(liveRecord(state, NOW, 'back-off', 0)).toBeNull();
    expect(liveRecord(state, NOW, 'upper-a', 0)).toBe('heaviest');
  });

  it('names one winner when the two blocks are in different units, as it was logged', () => {
    const current = session('2026-11-09', [set(60, 8)], { unit: 'kg' });
    current.exercises.push({
      ...current.exercises[0],
      exerciseId: 'back-off',
      unit: 'lb',
      sets: [set(110, 8)],
    });
    const state = {
      ...trainingState(),
      workoutSessions: [session('2026-11-02', [set(100, 8)]), current],
    };
    // 60 kg is 132.3 lb, so the 110 lb set is no second record.
    expect(workoutSummary(state, NOW)!.records).toEqual([
      { exercise: 'Bench press', kind: 'heaviest', load: 60, reps: 8, unit: 'kg' },
    ]);
  });

  it('names the record once in the summary', () => {
    const state = twice('completed', [set(190, 3)]);
    expect(workoutSummary(state, NOW)!.records.map((r) => [r.kind, r.load])).toEqual([
      ['heaviest', 195],
    ]);
  });
});

describe('exerciseTarget', () => {
  const exercise = (sets: LoggedSet[]) => session('2026-11-09', sets).exercises[0];

  it('gives last time and the suggestion for the next open set', () => {
    const open = { load: null, reps: null, done: false };
    const previous = [set(185, 8), set(190, 6)];
    expect(exerciseTarget(exercise([open, open]), previous)).toEqual({
      last: '185 × 8',
      next: '185 × 8',
    });
    expect(exerciseTarget(exercise([set(185, 8), open]), previous)).toEqual({
      last: '190 × 6',
      next: '190 × 6',
    });
  });

  it('says nothing with no earlier session or no open set', () => {
    const open = { load: null, reps: null, done: false };
    expect(exerciseTarget(exercise([open]), undefined)).toBeNull();
    expect(exerciseTarget(exercise([set(185, 8)]), [set(185, 8)])).toBeNull();
  });

  it('writes a bodyweight set and a timed one in words', () => {
    const open = { load: null, reps: null, done: false };
    expect(exerciseTarget(exercise([open]), [set(0, 12)])!.next).toBe('Bodyweight × 12');
    const plank = { ...exercise([{ ...open, seconds: null }]), kind: 'time' as const };
    const held = [{ reps: null, load: null, done: true, seconds: 45 }];
    expect(exerciseTarget(plank, held)).toEqual({ last: '45 s', next: '45 s' });
  });
});

describe('workoutSummary', () => {
  const finished = (sets: LoggedSet[], history: WorkoutSession[]): State => ({
    ...trainingState(),
    workoutSessions: [...history, session('2026-11-09', sets)],
  });
  const summary = (state: State) => workoutSummary(state, NOW)!;

  it('counts the sets, names the records and compares the volume with last time', () => {
    const state = finished(
      [set(185, 8), set(190, 8), set(190, 6, false)],
      [session('2026-11-02', [set(185, 8), set(185, 8)])],
    );
    expect(summary(state)).toEqual({
      title: 'Upper body',
      sets: 2,
      records: [{ exercise: 'Bench press', kind: 'heaviest', load: 190, reps: 8, unit: 'lb' }],
      // 3,000 against 2,960 lifted.
      volume: { total: 3000, unit: 'lb', change: 1 },
      next: 'Bench press: try 185 × 8',
    });
  });

  it('lists both kinds when two different sets hold them', () => {
    const state = finished([set(190, 2), set(175, 12)], [session('2026-11-02', [set(185, 5)])]);
    expect(summary(state).records.map((r) => [r.kind, r.load, r.reps])).toEqual([
      ['heaviest', 190, 2],
      ['oneRepMax', 175, 12],
    ]);
  });

  it('compares only with the same workout, across units, and says nothing without one', () => {
    const other = { ...session('2026-11-04', [set(50, 8)]), templateId: 'template-lower' };
    expect(summary(finished([set(185, 8)], [other])).volume!.change).toBeNull();
    // 100 kg × 8 last time; 220.5 lb × 4 is half of it.
    const inKilos = session('2026-11-02', [set(100, 8)], { unit: 'kg' });
    expect(summary(finished([set(220.5, 4)], [inKilos])).volume!.change).toBe(-50);
  });

  it("aims next time at the plan's first exercise, not what stood in for it today", () => {
    const today = session('2026-11-09', [set(70, 10)]);
    today.exercises[0] = {
      ...today.exercises[0],
      exerciseId: 'dumbbell',
      name: 'Dumbbell press',
      substitutedFor: { exerciseId: 'upper-a', name: 'Bench press' },
    };
    const history = [session('2026-11-02', [set(185, 8)])];
    const state = { ...trainingState(), workoutSessions: [...history, today] };
    expect(summary(state).next).toBe('Bench press: try 185 × 8');
    // With no history of the planned exercise, there is no target to give.
    expect(summary({ ...state, workoutSessions: [today] }).next).toBeNull();
  });

  it('keeps that target when the first planned exercise was left unlogged', () => {
    const today = session('2026-11-09', [set(185, 8, false)]);
    today.exercises.push({
      ...today.exercises[0],
      exerciseId: 'upper-b',
      name: 'Lat pulldown',
      sets: [set(100, 10)],
    });
    const history = [session('2026-11-02', [set(180, 8)])];
    const state = { ...trainingState(), workoutSessions: [...history, today] };
    expect(summary(state).next).toBe('Bench press: try 180 × 8');
  });

  it('has no volume for a bodyweight workout, and no summary for one still open', () => {
    expect(summary(finished([set(0, 12)], [])).volume).toBeNull();
    expect(workoutSummary(training([]), NOW)).toBeNull();
  });
});

describe('topTarget', () => {
  const block = {
    id: '2026-11-09:routine:upper',
    routineId: 'upper',
  } as Parameters<typeof topTarget>[2];

  it("is the first exercise's target, from its last session", () => {
    const state = { ...trainingState(), workoutSessions: [session('2026-11-02', [set(185, 8)])] };
    expect(topTarget(state, '2026-11-09', block)).toBe('Bench press: try 185 × 8');
    expect(topTarget(trainingState(), '2026-11-09', block)).toBeNull();
  });
});
