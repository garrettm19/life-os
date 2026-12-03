import { useMemo, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { DEFAULT_PROGRESS_RANGE, PROGRESS_RANGES, ProgressRange } from '../../domain/progress';
import { routineHistory } from '../../domain/routine-history';
import { useApp } from '../../state/app-state';
import { Page, styles } from '../../ui/components';
import { Segmented } from '../../ui/controls';
import { RoutineCalendar } from '../../ui/routine-calendar';
import { palette, type } from '../../ui/theme';
import { useToday } from '../../ui/use-today';

const RANGE_OPTIONS = PROGRESS_RANGES.map((r) => [r.value, r.label] as const);

/**
 * One routine's history: how it is going in a range (the habit bar's own count), its month
 * calendar and, for routines that keep one, its latest records. Read-only: opening it saves
 * nothing. The range is held here only, as on Progress.
 */
export default function RoutineHistoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state } = useApp();
  const today = useToday();
  const [range, setRange] = useState<ProgressRange>(DEFAULT_PROGRESS_RANGE);
  const history = useMemo(
    () => routineHistory(state, String(id), range, today),
    [state, id, range, today],
  );
  if (!history)
    return (
      <Page title="History" back>
        <Text style={styles.body}>This routine is no longer in your plan.</Text>
      </Page>
    );
  return (
    <Page title={history.title} subtitle="History" back>
      <View style={{ gap: 4 }}>
        <Text testID="routine-program" style={{ ...type.caption, color: palette.label2 }}>
          {history.program}
        </Text>
        <Text testID="routine-schedule" style={styles.body}>
          {history.schedule}
        </Text>
      </View>
      <View style={{ gap: 8 }}>
        <Segmented label="Time range" options={RANGE_OPTIONS} value={range} onChange={setRange} />
        <Text testID="routine-sentence" style={styles.body}>
          {history.sentence}
        </Text>
        {history.lastDoneText && (
          <Text testID="routine-last-done" style={{ ...type.caption, color: palette.label2 }}>
            {history.lastDoneText}
          </Text>
        )}
      </View>
      <View style={styles.card}>
        <RoutineCalendar
          history={history}
          today={today}
          onOpenDay={(date) => router.push({ pathname: '/', params: { date } })}
        />
      </View>
      {history.recent.length > 0 && (
        <View testID="routine-recent" style={[styles.card, { gap: 8 }]}>
          <Text accessibilityRole="header" style={type.item}>
            Recent records
          </Text>
          {history.recent.map((record) => (
            <View
              key={record.id}
              testID="routine-record"
              accessible
              accessibilityLabel={`${record.dateText}: ${record.text}`}
              style={{ gap: 2, paddingVertical: 4 }}>
              <Text style={{ ...type.caption, color: palette.label2 }}>{record.dateText}</Text>
              <Text style={styles.body}>{record.text}</Text>
            </View>
          ))}
        </View>
      )}
    </Page>
  );
}
