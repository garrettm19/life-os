import { ReactNode, useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { RecordKind } from '../domain/workouts';
import { drive, motion } from './motion';
import { palette, radius, type } from './theme';

export const RECORD_WORDS: Record<RecordKind, string> = {
  heaviest: 'PR · heaviest yet',
  oneRepMax: 'PR · best estimated 1RM',
};

/** A stronger gold that fades once over the row. */
function Flash() {
  const opacity = useSharedValue(1);
  useEffect(() => {
    drive(opacity, withTiming(0, { duration: motion.reveal * 2 }) as never);
  }, [opacity]);
  const animated = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          borderRadius: radius.control,
          backgroundColor: palette.bestEdge,
        },
        animated,
      ]}
    />
  );
}

/**
 * One set's row. A record turns it gold with its words under the fields; the first time it also
 * flashes, except under Reduce Motion, which shows the gold row at once. The same view wraps a row
 * with and without a record, so what is typed in it is never lost.
 */
export function RecordRow({
  record,
  flash,
  children,
}: {
  record: RecordKind | null;
  flash: boolean;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  return (
    <View
      testID={record ? 'record-set' : undefined}
      style={{
        marginHorizontal: -6,
        paddingHorizontal: 6,
        borderRadius: radius.control,
        backgroundColor: record ? palette.bestTint : 'transparent',
      }}>
      {record && flash && !reduced && <Flash />}
      {children}
      {record && (
        <Text
          accessibilityLiveRegion="polite"
          style={{ ...type.meta, color: palette.bestText, paddingLeft: 30, paddingBottom: 6 }}>
          {RECORD_WORDS[record]}
        </Text>
      )}
    </View>
  );
}
