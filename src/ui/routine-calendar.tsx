import { useState } from 'react';
import { Text, View } from 'react-native';
import { dateObject } from '../domain/model';
import {
  HistoryDay,
  RoutineHistory,
  historyDayLabel,
  historyMonth,
} from '../domain/routine-history';
import { styles } from './components';
import { Arrow, monthName } from './dot-calendar';
import { CellLook, DayGrid } from './study-calendar';
import { palette, type } from './theme';

/**
 * How a day reads: a done day is a Fern seal with a check (as a cleared day is on the Day Clear
 * month), a skipped day a ringed date, every other day its date in faint text, never red and never a
 * miss. Today is ringed in Ember (the halo).
 */
function look(day: HistoryDay): CellLook {
  const date = String(dateObject(day.date).getDate());
  const plain = { border: 'transparent', fill: 'transparent', symbol: date };
  if (day.mark === 'done')
    return {
      symbol: '✓',
      color: palette.onDone,
      border: palette.done,
      fill: palette.done,
      mark: 'done',
    };
  if (day.mark === 'skipped')
    return { ...plain, color: palette.label2, border: palette.checkEdge, edge: 2, mark: 'skipped' };
  return {
    ...plain,
    color: day.today ? palette.label : day.later ? palette.placeholder : palette.label3,
  };
}

/** The padded Monday-first weeks: empty columns before the 1st. */
function padded(days: HistoryDay[]): (HistoryDay | null)[] {
  const lead = (dateObject(days[0].date).getDay() + 6) % 7;
  return [...Array<null>(lead).fill(null), ...days];
}

/**
 * One routine as a month of days, Monday to Sunday: done days filled, skipped days a ring, every
 * other day a faint date. The arrows move a month at a time, back to the first month the routine
 * was recorded; it opens on this month. Tapping a day opens it on Today; a day still to come is
 * shown, not a button.
 */
export function RoutineCalendar({
  history,
  today,
  onOpenDay,
}: {
  history: RoutineHistory;
  today: string;
  onOpenDay: (date: string) => void;
}) {
  const { months } = history;
  const [index, setIndex] = useState(months.length - 1);
  const at = Math.min(index, months.length - 1);
  const month = months[at];
  const days = historyMonth(history, month, today);
  const name = monthName(month);
  const year = month.slice(0, 4);
  const done = days.filter((d) => d.mark === 'done').length;
  return (
    <View testID="routine-calendar" style={{ gap: 8 }}>
      <View style={[styles.spread, { alignItems: 'center' }]}>
        <Arrow
          label={at > 0 ? `Show ${monthName(months[at - 1])}` : 'No earlier month'}
          disabled={at === 0}
          flip
          onPress={() => setIndex(at - 1)}
        />
        <View style={{ alignItems: 'center', flexShrink: 1 }}>
          <Text testID="routine-month" accessibilityRole="header" style={type.item}>
            {year === today.slice(0, 4) ? name : `${name} ${year}`}
          </Text>
          <Text style={{ ...type.caption, color: palette.label2, textAlign: 'center' }}>
            {done > 0
              ? `Done ${done} ${done === 1 ? 'day' : 'days'} in ${name}`
              : `Not done in ${name}`}
          </Text>
        </View>
        <Arrow
          label={at < months.length - 1 ? `Show ${monthName(months[at + 1])}` : 'No later month'}
          disabled={at >= months.length - 1}
          onPress={() => setIndex(at + 1)}
        />
      </View>
      <DayGrid
        days={padded(days)}
        look={look}
        selected={null}
        onSelect={(date) => {
          if (date && date <= today) onOpenDay(date);
        }}
        inert={(d) => d.later}
        testID={(d) => `routine-day:${d.date}`}
        label={historyDayLabel}
        halo={(d) => (d.today ? palette.accent : null)}
        hint="Opens this day on Today."
      />
      <Text style={{ ...type.caption, color: palette.label3 }}>✓ done · ringed date skipped</Text>
    </View>
  );
}
