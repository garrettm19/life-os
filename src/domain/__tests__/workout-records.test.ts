import { describe, expect, it } from '@jest/globals';
import { LoggedSet, State, WeightUnit, WorkoutSession } from '../model';
import { exerciseTarget, liveRecord, setRecord } from '../workouts';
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
    // 100 kg reads as 220.5 lb.
    const inPounds = training([session('2026-11-02', [set(100, 5)], { unit: 'kg' })]);
    expect(record(inPounds, set(220.5, 5))).toEqual(NONE);
    expect(record(inPounds, set(221, 5))).toEqual({ heaviest: true, oneRepMax: true });
    // 225 lb reads as 102.1 kg, so 110 kg beats it and 100 kg does not.
    const inKilos = training([session('2026-11-02', [set(225, 5)])], 'kg');
    expect(record(inKilos, set(100, 5))).toEqual(NONE);
    expect(record(inKilos, set(110, 5)).heaviest).toBe(true);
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
  const kind = (sets: LoggedSet[], index: number) =>
    liveRecord(now(sets), NOW, 'Bench press', index);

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
