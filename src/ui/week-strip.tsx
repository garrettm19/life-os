import { useState } from 'react';
import { Text, View } from 'react-native';
import { WeekDayMark } from '../domain/moments';
import { dateObject, displayDate } from '../domain/model';
import { PressableScale } from './motion';
import { Ring } from './ring';
import { fonts, palette } from './theme';

const SPOKEN: Record<WeekDayMark['mark'], string> = {
  cleared: 'cleared',
  protected: 'protected, streak held',
  missed: 'not cleared',
  open: 'in progress',
  later: 'still to come',
  free: 'nothing due',
  none: 'nothing recorded',
};

/** The week as VoiceOver reads it: how many cleared, then each day and what it was. */
export function weekLabel(days: WeekDayMark[]): string {
  const cleared = days.filter((d) => d.mark === 'cleared').length;
  return `Last 7 days: ${cleared} cleared. ${days
    .map((d) => `${displayDate(d.date)} ${SPOKEN[d.mark]}`)
    .join('. ')}.`;
}

/**
 * One day's button. Today is already open, so its ring opens the month in the streak details
 * instead.
 */
export function dayButtonLabel(day: WeekDayMark): string {
  const what = `${displayDate(day.date)}${day.today ? ', today' : ''}, ${SPOKEN[day.mark]}`;
  return `${what}. ${day.today ? 'Open the month' : 'Open this day'}.`;
}

/**
 * One day as a small ring: full Fern once cleared, a ringed date when protected (the run is held),
 * today's own progress on an Ember track while it is open. Every other day is its date, faint,
 * never a red mark: the week is something to build, not a record of failure.
 */
function DayMark({ day, size, progress }: { day: WeekDayMark; size: number; progress: number }) {
  const stroke = Math.max(3, Math.round(size * 0.14));
  if (day.mark === 'cleared') return <Ring progress={1} size={size} width={stroke} />;
  if (day.mark === 'open' && day.today)
    return <Ring progress={progress} size={size} width={stroke} track={palette.accentEdge} />;
  const held = day.mark === 'protected';
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: held ? 1.5 : 0,
        borderColor: held ? palette.done : 'transparent',
        backgroundColor: held ? palette.doneTint : 'transparent',
      }}>
      <Text
        maxFontSizeMultiplier={1.2}
        style={{
          ...fonts.figure,
          fontSize: 13,
          lineHeight: 16,
          color: held ? palette.label2 : palette.label3,
        }}>
        {dateObject(day.date).getDate()}
      </Text>
    </View>
  );
}

/**
 * The last seven days as seven small rings under their weekday letters. With `onOpenDay` each is
 * its own 44 pt button; without it the week reads as one. Today's letter is Ember while it is open
 * and Fern once cleared.
 */
export function WeekStrip({
  days,
  size = 30,
  todayProgress = 0,
  onOpenDay,
}: {
  days: WeekDayMark[];
  size?: number;
  /** Today's required Done of required due, from 0 to 1, for its ring while it is open. */
  todayProgress?: number;
  onOpenDay?: (day: WeekDayMark) => void;
}) {
  // On a narrow phone the rings shrink to their column, so they never touch.
  const [column, setColumn] = useState(0);
  const ring = column ? Math.max(22, Math.min(size, Math.floor(column) - 6)) : size;
  return (
    <View
      testID="week-strip"
      accessible={!onOpenDay}
      accessibilityLabel={onOpenDay ? undefined : weekLabel(days)}
      onLayout={(e) => setColumn(e.nativeEvent.layout.width / 7)}
      style={{ flexDirection: 'row' }}>
      {days.map((d) => {
        const column = (
          <>
            <Text
              maxFontSizeMultiplier={1.3}
              style={{
                ...fonts.semibold,
                fontSize: 12,
                lineHeight: 16,
                color: d.today
                  ? d.mark === 'cleared'
                    ? palette.doneText
                    : palette.accentText
                  : palette.label2,
              }}>
              {d.letter}
            </Text>
            <DayMark day={d} size={ring} progress={todayProgress} />
          </>
        );
        const style = { alignItems: 'center', gap: 2, minHeight: 44 } as const;
        return onOpenDay ? (
          <PressableScale
            key={d.date}
            testID={`week-day:${d.date}`}
            accessibilityRole="button"
            accessibilityLabel={dayButtonLabel(d)}
            onPress={() => onOpenDay(d)}
            containerStyle={{ flex: 1, minWidth: 0 }}
            style={style}>
            {column}
          </PressableScale>
        ) : (
          <View key={d.date} style={[style, { flex: 1, minWidth: 0 }]}>
            {column}
          </View>
        );
      })}
    </View>
  );
}
