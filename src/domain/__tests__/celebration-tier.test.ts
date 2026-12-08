import { describe, expect, it } from '@jest/globals';
import { demoState } from '../demo';
import { Block, Day, State, emptyState, shiftDate } from '../model';
import { MILESTONES, celebrationTier, dayMoments, freshStart, isMilestone } from '../moments';
import { dayClearStreak, dayOutcome, protectDay } from '../objectives';
import { setStatus } from '../planner';

// Synthetic days only. Monday, November 9, 2026 is "today".
const TODAY = '2026-11-09';

type Kind = 'cleared' | 'open' | 'protected' | 'free';

function day(date: string, kind: Kind): Day {
  const block: Block = {
    id: `${date}:a`,
    routineId: null,
    programId: null,
    actualAt: null,
    title: 'Walk',
    start: null,
    duration: null,
    fixed: false,
    status: kind === 'cleared' ? 'done' : 'planned',
    steps: [],
    reason: null,
    checklist: true,
  };
  const made: Day = { date, blocks: kind === 'free' ? [] : [block], revisions: [] };
  return kind === 'protected' ? protectDay(made, 'illness', `${date}T09:00:00.000Z`) : made;
}

/** The days ending on `end`, oldest first. */
function history(kinds: Kind[], end = TODAY): State {
  const days: State['days'] = {};
  kinds.forEach((kind, i) => {
    const date = shiftDate(end, i - kinds.length + 1);
    days[date] = day(date, kind);
  });
  return { ...emptyState(), days };
}

const cleared = (n: number): Kind[] => Array<Kind>(n).fill('cleared');
const tierOf = (state: State) => celebrationTier(state, TODAY, TODAY)?.tier;

describe('milestones', () => {
  it('are one list, then every 100', () => {
    expect(MILESTONES).toEqual([3, 7, 14, 30, 66, 100, 200, 365]);
    expect([400, 500, 1000].map(isMilestone)).toEqual([true, true, true]);
    expect([300, 366, 401, 450].map(isMilestone)).toEqual([false, false, false, false]);
  });

  it.each([3, 7, 14, 30, 66, 100, 200, 365, 400, 500])(
    'is the day the run reaches %i, and not the day after',
    (n) => {
      expect(tierOf(history(cleared(n)))).toBe('milestone');
      expect(tierOf(history(cleared(n + 1)))).toBe('clear');
      expect(tierOf(history(cleared(n - 1)))).not.toBe('milestone');
    },
  );

  it('counts the run, which protected days hold without adding to it', () => {
    expect(tierOf(history(['cleared', 'protected', 'cleared', 'free', 'cleared']))).toBe(
      'milestone',
    );
  });

  it('is worked out again when an earlier day changes', () => {
    const state = history(cleared(7));
    const earlier = shiftDate(TODAY, -2);
    state.days[earlier] = day(earlier, 'open');
    expect(dayClearStreak(state, TODAY, TODAY).current).toBe(2);
    expect(tierOf(state)).toBe('clear');
  });
});

describe('a comeback', () => {
  it('is the first cleared day after a day left open', () => {
    expect(tierOf(history(['cleared', 'cleared', 'open', 'cleared']))).toBe('comeback');
    // Days off in between do not use it up.
    expect(tierOf(history(['cleared', 'open', 'protected', 'free', 'cleared']))).toBe('comeback');
    // With no run before the miss it is still a return.
    expect(tierOf(history(['open', 'cleared']))).toBe('comeback');
  });

  it('is only the first one', () => {
    expect(tierOf(history(['open', 'cleared', 'cleared']))).toBe('clear');
  });

  it('never follows a protected day or a day with nothing due', () => {
    expect(tierOf(history(['cleared', 'protected', 'cleared']))).toBe('clear');
    expect(tierOf(history(['cleared', 'free', 'cleared']))).toBe('clear');
  });

  it('never follows a day that was not recorded, or starts a first record', () => {
    const state = history(['cleared', 'open', 'cleared']);
    delete state.days[shiftDate(TODAY, -1)];
    expect(tierOf(state)).toBe('clear');
    expect(tierOf(history(['cleared']))).toBe('clear');
  });
});

describe('Undo', () => {
  it('takes the celebration back with the clearing Done, and gives it again', () => {
    const state = history(cleared(3));
    expect(tierOf(state)).toBe('milestone');
    const undone: State = {
      ...state,
      days: {
        ...state.days,
        [TODAY]: setStatus(state.days[TODAY], `${TODAY}:a`, 'planned'),
      },
    };
    expect(celebrationTier(undone, TODAY, TODAY)).toBeNull();
    expect(tierOf(state)).toBe('milestone');
  });
});

describe('a best week', () => {
  // Weeks from Monday: Oct 12, 19, 26, Nov 2, then Nov 9.
  const MONDAYS = ['2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02', '2026-11-09'];
  function weeks(counts: number[]): State {
    const days: State['days'] = {};
    counts.forEach((count, w) => {
      for (let i = 0; i < 7; i++) {
        const date = shiftDate(MONDAYS[w], i);
        days[date] = day(date, i < count ? 'cleared' : 'open');
      }
    });
    return { ...emptyState(), days };
  }
  const weekAt = (state: State, date: string) =>
    celebrationTier(state, date, date)?.surprises.filter((m) => m.kind === 'week') ?? [];

  it('is said once, on the day the week passes each of the four before it', () => {
    const state = weeks([2, 3, 1, 2, 5]);
    // Wednesday is the third clear (ties the best), Thursday the fourth (passes it).
    expect(weekAt(state, '2026-11-11')).toEqual([]);
    expect(weekAt(state, '2026-11-12')).toEqual([
      {
        id: 'week:2026-11-12',
        kind: 'week',
        direction: 'up',
        title: 'Best week in 4 weeks',
        detail: '4 days cleared this week',
      },
    ]);
    expect(weekAt(state, '2026-11-13')).toEqual([]);
    expect(dayMoments(state, '2026-11-12', '2026-11-12').map((m) => m.kind)).toContain('week');
  });

  it('needs four earlier weeks of records and one of them with a clear', () => {
    const short = weeks([2, 3, 1, 2, 5]);
    for (let i = 0; i < 7; i++) delete short.days[shiftDate(MONDAYS[0], i)];
    expect(weekAt(short, '2026-11-12')).toEqual([]);
    expect(weekAt(weeks([0, 0, 0, 0, 1]), '2026-11-09')).toEqual([]);
  });

  it('is not said when an earlier one of the four was as good', () => {
    const state = weeks([6, 1, 1, 1, 5]);
    for (let i = 0; i < 5; i++) expect(weekAt(state, shiftDate(MONDAYS[4], i))).toEqual([]);
  });
});

describe('a fresh start', () => {
  // TODAY is a Monday; December 1, 2026 is a Tuesday, and February 1, 2027 a Monday.
  const gap = (days: number, end = TODAY): State =>
    history(['cleared', ...Array<Kind>(days).fill('open'), 'open'], end);

  it('opens a Monday after three days without a clear, not after two', () => {
    expect(freshStart(gap(3), TODAY)).toBe('New week, clean page');
    expect(freshStart(gap(2), TODAY)).toBeNull();
  });

  it('opens the 1st of a month after three days, and says month when it is also a Monday', () => {
    expect(freshStart(gap(3, '2026-12-01'), '2026-12-01')).toBe('New month, clean page');
    expect(freshStart(gap(2, '2026-12-01'), '2026-12-01')).toBeNull();
    expect(freshStart(gap(3, '2027-02-01'), '2027-02-01')).toBe('New month, clean page');
  });

  it('says nothing on another day', () => {
    const tuesday = shiftDate(TODAY, 1);
    expect(freshStart(gap(3, tuesday), tuesday)).toBeNull();
  });

  it('never talks over a run that days off are holding, or a cleared today', () => {
    expect(freshStart(history(['cleared', 'protected', 'free', 'protected', 'open']), TODAY)).toBe(
      null,
    );
    expect(freshStart(history(['cleared', 'open', 'open', 'open', 'cleared']), TODAY)).toBeNull();
  });

  it('needs records that reach back three days', () => {
    expect(freshStart({ ...emptyState() }, TODAY)).toBeNull();
    expect(freshStart(history(['open', 'open', 'open']), TODAY)).toBeNull();
    expect(freshStart(history(['open', 'open', 'open', 'open']), TODAY)).toBe(
      'New week, clean page',
    );
  });
});

describe('the demo', () => {
  const demo = demoState(TODAY);
  const past = Object.keys(demo.days)
    .filter((d) => d < TODAY)
    .sort();

  it('gives known dates their tiers', () => {
    const on = (d: string) => celebrationTier(demo, d, TODAY)?.tier ?? null;
    // The third day of a run, the day after a missed one, an ordinary day and a day not cleared.
    expect(on('2026-10-30')).toBe('milestone');
    expect(on('2026-11-08')).toBe('comeback');
    expect(on('2026-11-03')).toBe('clear');
    expect(on('2026-11-07')).toBeNull();
    // Today, left open in the demo.
    expect(on(TODAY)).toBeNull();
  });

  it('lists a lift best among the surprises of its day', () => {
    const lifts = past.flatMap(
      (d) => celebrationTier(demo, d, TODAY)?.surprises.filter((m) => m.kind === 'lift') ?? [],
    );
    expect(lifts.length).toBeGreaterThan(0);
    for (const d of past)
      if (dayOutcome(demo, d) !== 'cleared') expect(celebrationTier(demo, d, TODAY)).toBeNull();
  });
});
