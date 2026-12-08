import { Text, View } from 'react-native';
import { WorkoutSummary } from '../domain/workouts';
import { styles } from './components';
import { RECORD_WORDS } from './record-row';
import { palette, radius, type } from './theme';

/** "+5% vs last Upper body", or that it was the same. */
function against(change: number, title: string): string {
  if (change === 0) return `Same volume as last ${title}`;
  return `${change > 0 ? '+' : '−'}${Math.abs(change)}% vs last ${title}`;
}

/**
 * The end of a workout: the sets done as its one figure, the records in gold, the volume against the
 * last time this workout was done, and one line for next time.
 */
export function WorkoutSummaryCard({ summary }: { summary: WorkoutSummary }) {
  const { sets, records, volume, next, title } = summary;
  return (
    <View testID="workout-summary" style={{ gap: 14 }}>
      <View accessible style={{ alignItems: 'center', gap: 2 }}>
        <Text style={type.hero}>{sets}</Text>
        <Text style={styles.muted}>
          {sets === 1 ? 'set' : 'sets'} done · {title}
        </Text>
      </View>
      {records.length > 0 && (
        <View
          style={{
            gap: 10,
            padding: 14,
            borderRadius: radius.row,
            backgroundColor: palette.bestTint,
          }}>
          {records.map((r) => (
            <View accessible key={`${r.exercise}:${r.unit}:${r.kind}`} style={{ gap: 2 }}>
              <Text style={{ ...type.meta, color: palette.bestText }}>{RECORD_WORDS[r.kind]}</Text>
              <Text style={type.heading}>
                {r.exercise} · {r.load} {r.unit} × {r.reps}
              </Text>
            </View>
          ))}
        </View>
      )}
      {volume && (
        <View accessible style={{ gap: 2 }}>
          <Text style={type.heading}>
            {volume.total.toLocaleString('en-US')} {volume.unit} total volume
          </Text>
          {volume.change !== null && (
            <Text style={styles.muted}>{against(volume.change, title)}</Text>
          )}
        </View>
      )}
      {next && <Text style={type.callout}>Next time, {next}</Text>}
    </View>
  );
}
