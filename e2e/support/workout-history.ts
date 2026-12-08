import type { State, WorkoutSession } from '../../src/domain/model';
import { trainingState } from '../../src/test-support/fixtures';

// Synthetic training history: one finished Upper body session the Monday before the clock's.

/** The browser clock for these screens: Monday, November 9, 2026, 9:00. */
export const WINS_CLOCK = new Date(2026, 10, 9, 9);
export const WINS_TODAY = '2026-11-09';
const LAST = '2026-11-02';

export function lastUpperBody(): WorkoutSession {
  const at = (hour: number) => new Date(2026, 10, 2, hour).toISOString();
  const sets = (load: number, reps: number) =>
    Array.from({ length: 3 }, () => ({ load, reps, done: true }));
  return {
    id: `session:${LAST}:routine:upper`,
    templateId: 'template-upper',
    routineId: 'upper',
    occurrenceId: `${LAST}:routine:upper`,
    scheduledDate: LAST,
    date: LAST,
    startedAt: at(12),
    finishedAt: at(13),
    status: 'completed',
    note: '',
    exercises: [
      {
        exerciseId: 'upper-a',
        name: 'Bench press',
        unit: 'lb',
        plan: { sets: 3, repsMin: 8, repsMax: null, load: 135 },
        sets: sets(185, 8),
      },
      {
        exerciseId: 'upper-b',
        name: 'Lat pulldown',
        unit: 'lb',
        plan: { sets: 3, repsMin: 10, repsMax: 12, load: null },
        sets: sets(120, 10),
      },
    ],
  };
}

export function winsState(): State {
  return { ...trainingState(), workoutSessions: [lastUpperBody()] };
}
