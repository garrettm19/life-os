// A .ts test has no JSX, and createElement's typing needs children among the props.
import { describe, expect, it, jest } from '@jest/globals';
import { createElement } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { DayProgress } from '../../domain/objectives';
import { WeekDayMark } from '../../domain/moments';
import { palette } from '../theme';
import { TodayHero, leadLabel, heroLead } from '../today-hero';

/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('react-native-worklets', () => require('react-native-worklets/lib/module/mock'));
jest.mock('react-native-reanimated', () => ({
  ...require('react-native-reanimated/mock'),
  useReducedMotion: () => false,
  LayoutAnimationConfig: ({ children }: { children: unknown }) => children,
}));
/* eslint-enable @typescript-eslint/no-require-imports */
jest.mock('../../state/app-state', () => ({
  useApp: () => ({ error: null }),
  useBusy: () => false,
}));

const week: WeekDayMark[] = ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((letter, i) => ({
  date: `2026-11-${String(15 + i).padStart(2, '0')}`,
  letter,
  mark: i === 6 ? 'cleared' : i === 5 ? 'missed' : i === 4 ? 'protected' : 'none',
  today: i === 6,
}));
const cleared: DayProgress = {
  done: 3,
  total: 3,
  skipped: 0,
  remaining: 0,
  missingTimed: 0,
  missingTimedTitles: [],
  cleared: true,
  protected: false,
};

function texts(tree: ReactTestRenderer): string[] {
  return tree.root.findAllByType(Text).map((t) => [t.props.children].flat().join(''));
}

function hero(progress: DayProgress, extra: object = {}, days = week): ReactTestRenderer {
  let tree: ReactTestRenderer | null = null;
  act(() => {
    tree = create(
      createElement(TodayHero, {
        progress,
        streak: { current: 1, best: 4 },
        week: days,
        outcome: progress.cleared ? 'cleared' : 'open',
        celebrate: false,
        onOpenStreak: () => {},
        onOpenDay: () => {},
        ...extra,
      }),
    );
  });
  return tree!;
}

/** One day of the week: its button, with everything drawn inside it. */
const day = (tree: ReactTestRenderer, date: string) =>
  tree.root.findAll((n) => n.props.testID === `week-day:${date}`)[0];

describe('the hero with yesterday to finish', () => {
  it('keeps the streak figure it reads to VoiceOver on screen', () => {
    const streak = { current: 1, best: 4 };
    const tree = hero(cleared, {
      finish: { remaining: 1, onOpen: () => {}, onDismiss: () => {} },
    });
    expect(leadLabel(heroLead(streak, week, true))).toContain('1 day in a row');
    // The figure is its own Text, in front of its words on the same line.
    expect(texts(tree)).toContain('1');
    const line = tree.root
      .findAllByType(Text)
      .find((t) => [t.props.children].flat().includes(' day in a row'));
    expect(line).toBeDefined();
  });
});

describe('the protection note', () => {
  const protection = { reason: 'travel', at: '2026-11-21T09:00:00.000Z' };
  const note = (tree: ReactTestRenderer) => texts(tree).filter((t) => /streak is held/.test(t));

  it('says the streak is held while the day is protected', () => {
    const progress = { ...cleared, done: 1, remaining: 2, cleared: false, protected: true };
    const tree = hero(progress, { outcome: 'protected', protection });
    expect(note(tree)).toHaveLength(1);
  });

  it('goes once the protected day is cleared: the run advanced, it was not held', () => {
    const tree = hero({ ...cleared, protected: true }, { outcome: 'cleared', protection });
    expect(note(tree)).toHaveLength(0);
    expect(texts(tree).join()).not.toMatch(/Protected/);
  });
});

describe('the rings on the hero', () => {
  const open = { ...cleared, done: 1, remaining: 2, cleared: false };
  const openWeek = week.map((d) => (d.today ? { ...d, mark: 'open' as const } : d));
  const styles = (tree: ReturnType<typeof day>) =>
    tree.findAll((n) => n.type === View).map((n) => StyleSheet.flatten(n.props.style) ?? {});

  it('says the count in the ring while open, and shows the tick once cleared', () => {
    const counting = hero(open);
    expect(texts(counting)).toEqual(expect.arrayContaining(['1 of 3', 'to clear the day']));
    expect(counting.root.findAll((n) => n.props.testID === 'seal-tick')).toHaveLength(0);
    const closed = hero(cleared);
    expect(texts(closed)).not.toContain('to clear the day');
    expect(closed.root.findAll((n) => n.props.testID === 'seal-tick').length).toBeGreaterThan(0);
  });

  it('draws today on an Ember track, a protected day as its ringed date, others as their date', () => {
    const tree = hero(open, {}, openWeek);
    expect(styles(day(tree, '2026-11-21')).map((s) => s.borderColor)).toContain(palette.accentEdge);
    expect(texts(tree)).toEqual(expect.arrayContaining(['19', '20', '15']));
    expect(styles(day(tree, '2026-11-19')).map((s) => s.borderColor)).toContain(palette.done);
    const missed = styles(day(tree, '2026-11-20'));
    expect(missed.map((s) => s.borderColor)).not.toContain(palette.danger);
    expect(missed.map((s) => s.borderColor)).not.toContain(palette.accentEdge);
  });

  it('opens an earlier day from its ring, and the month from today’s', () => {
    const opened: string[] = [];
    const tree = hero(
      open,
      { onOpenDay: (d: string) => opened.push(d), onOpenStreak: () => opened.push('month') },
      openWeek,
    );
    const press = (date: string) =>
      tree.root.find((n) => n.props.testID === `week-day:${date}` && !!n.props.onPress).props
        .onPress;
    act(() => press('2026-11-20')());
    act(() => press('2026-11-21')());
    expect(opened).toEqual(['2026-11-20', 'month']);
  });
});
