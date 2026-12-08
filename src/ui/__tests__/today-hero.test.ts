import { describe, expect, it, jest } from '@jest/globals';
import type { WeekDayMark } from '../../domain/moments';
import type { DayProgress } from '../../domain/objectives';
import { dayRingSize, heroLabel, heroLead, leadLabel } from '../today-hero';
import { dayButtonLabel } from '../week-strip';

/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('react-native-worklets', () => require('react-native-worklets/lib/module/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
/* eslint-enable @typescript-eslint/no-require-imports */
jest.mock('../../state/app-state', () => ({
  useApp: () => ({ busy: false, error: null }),
  useBusy: () => false,
}));

// Synthetic weeks ending on today, Monday, November 9, 2026.
const marks = (list: WeekDayMark['mark'][]): WeekDayMark[] =>
  list.map((mark, i) => ({
    date: `2026-11-0${3 + i}`,
    letter: 'TWTFSSM'[i],
    mark,
    today: i === 6,
  }));

const progress = (over: Partial<DayProgress>): DayProgress => ({
  done: 0,
  total: 0,
  skipped: 0,
  remaining: 0,
  missingTimed: 0,
  missingTimedTitles: [],
  cleared: false,
  protected: false,
  ...over,
});

describe("Today's run and best", () => {
  it('gives the run and the best while a run is going', () => {
    const lead = heroLead(
      { current: 4, best: 9 },
      marks(['cleared', 'missed', 'cleared', 'cleared', 'cleared', 'cleared', 'open']),
      false,
    );
    expect(lead).toEqual({
      figure: 4,
      unit: 'days in a row',
      best: 9,
      atBest: false,
      note: null,
    });
    expect(leadLabel(lead)).toBe('4 days in a row, best 9.');
  });

  it('never shows a broken run: it counts only what was cleared', () => {
    const lead = heroLead(
      { current: 0, best: 9 },
      marks(['cleared', 'missed', 'cleared', 'cleared', 'cleared', 'missed', 'open']),
      false,
    );
    expect(lead.figure).toBeNull();
    expect(lead.note).toBe('4 cleared in the last 7 days');
    expect(leadLabel(lead)).not.toMatch(/\b0\b|missed|broke|lost/i);
  });

  it('after a run with nothing cleared this week, names the next step and never a miss', () => {
    const lead = heroLead(
      { current: 0, best: 9 },
      marks(['missed', 'missed', 'none', 'none', 'missed', 'missed', 'open']),
      false,
    );
    expect(lead).toMatchObject({
      figure: null,
      best: 9,
      note: 'Clear today to start a new run',
    });
    expect(leadLabel(lead)).toBe('Clear today to start a new run. Best 9.');
  });

  it('opens a new week or month on its clean page, only when no run is going', () => {
    const week = marks(['cleared', 'missed', 'cleared', 'missed', 'missed', 'missed', 'open']);
    const lead = heroLead({ current: 0, best: 9 }, week, false, 'New week, clean page');
    expect(lead).toMatchObject({ figure: null, best: 9, note: 'New week, clean page' });
    expect(leadLabel(lead)).toBe('New week, clean page. Best 9.');
    // A run going is what is said, whatever else is offered.
    expect(heroLead({ current: 2, best: 9 }, week, false, 'New week, clean page').note).toBeNull();
  });

  it('starts a first run without a zero', () => {
    const lead = heroLead(
      { current: 0, best: 0 },
      marks(Array(6).fill('none').concat('open')),
      false,
    );
    expect(lead).toMatchObject({ figure: null, best: null, note: 'Clear today to start a run' });
    expect(leadLabel(lead)).toBe('Clear today to start a run.');
  });

  it('says when the run is the best one', () => {
    const lead = heroLead({ current: 5, best: 5 }, marks(Array(7).fill('cleared')), false);
    expect(lead.atBest).toBe(true);
    expect(leadLabel(lead)).toBe('5 days in a row, your best run.');
  });

  it('once today is cleared, gives the run through today', () => {
    const lead = heroLead(
      { current: 1, best: 9 },
      marks(Array(6).fill('missed').concat('cleared')),
      true,
    );
    expect(lead).toMatchObject({ figure: 1, unit: 'day in a row' });
  });
});

describe('the hero read as one', () => {
  const run = heroLead({ current: 12, best: 21 }, marks(Array(7).fill('cleared')), false);

  it('reads the day, then the run and the best', () => {
    expect(heroLabel(progress({ done: 4, total: 6, remaining: 2 }), run)).toBe(
      '4 of 6 done, 2 to clear the day. 12 days in a row, best 21.',
    );
  });

  it('reads a cleared day and a day of only skips', () => {
    expect(heroLabel(progress({ done: 6, total: 6, cleared: true }), run)).toBe(
      '6 of 6 done, day cleared. 12 days in a row, best 21.',
    );
    expect(heroLabel(progress({ skipped: 2 }), run)).toBe(
      'All skipped, not cleared. 12 days in a row, best 21.',
    );
  });
});

describe('the day ring and the week rings', () => {
  it('is about 180 pt on a 390 pt screen and scales with it, within limits', () => {
    expect(dayRingSize(390, 844)).toBe(180);
    expect(dayRingSize(430, 932)).toBe(198);
    // A short screen gets a smaller ring; neither side goes past the limits.
    expect(dayRingSize(375, 667)).toBe(147);
    expect([dayRingSize(320, 568), dayRingSize(1024, 1366)]).toEqual([140, 200]);
  });

  it('names each day and what its button opens', () => {
    const week = marks(['missed', 'none', 'none', 'none', 'none', 'free', 'open']);
    expect(dayButtonLabel(week[0])).toBe('Tue, Nov 3, not cleared. Open this day.');
    expect(dayButtonLabel(week[6])).toBe('Mon, Nov 9, today, in progress. Open the month.');
  });
});
