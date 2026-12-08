import { demoState } from '../../src/domain/demo';
import { Day, State, shiftDate } from '../../src/domain/model';

// The fictional demo shaped for the celebration: today, Monday, November 9, 2026, one tap from
// cleared, with the days before it set to give each tier.

export const TODAY = '2026-11-09';

/** The day with every block and bundled step done, except the routine `left` open. */
function done(day: Day, left?: string): Day {
  const actualAt = new Date(`${day.date}T08:00:00`).toISOString();
  const next: Day = {
    ...day,
    blocks: day.blocks.map((b) =>
      b.routineId === left
        ? b
        : {
            ...b,
            status: 'done',
            actualAt,
            ...(b.bundledSteps && {
              bundledSteps: b.bundledSteps.map((s) => ({
                ...s,
                status: 'done' as const,
                actualAt,
              })),
            }),
          },
    ),
  };
  delete next.protection;
  return next;
}

export function almostCleared(): State {
  const state = demoState(TODAY);
  state.days[TODAY] = done(state.days[TODAY], 'demo-morning');
  return state;
}

/**
 * `almostCleared` with exactly `before` cleared days up to yesterday, after one day left open: the
 * tap on Today makes the run `before + 1`. With 0, yesterday is the open day.
 */
export function runOf(before: number): State {
  const state = almostCleared();
  const yesterday = state.days[shiftDate(TODAY, -1)];
  const days: State['days'] = { [TODAY]: state.days[TODAY] };
  const copy = (ago: number): Day => {
    const date = shiftDate(TODAY, -ago);
    return {
      date,
      revisions: [],
      blocks: yesterday.blocks.map((b, i) => ({
        ...b,
        id: `${date}:run:${i}`,
        status: 'planned' as const,
        actualAt: null,
        bundledSteps: undefined,
      })),
    };
  };
  for (let ago = 1; ago <= before; ago++) days[shiftDate(TODAY, -ago)] = done(copy(ago));
  days[shiftDate(TODAY, -before - 1)] = copy(before + 1);
  return { ...state, days };
}
