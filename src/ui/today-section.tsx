import { View, ViewProps } from 'react-native';

/**
 * One top-level block of Today's main column, marked so the complexity budget
 * (e2e/complexity-budget.spec.ts) can count them. A plain View with no style of its own. Use it only
 * around something that draws: an empty one would still take the column's gap.
 */
export function TodaySection(props: Omit<ViewProps, 'testID'>) {
  return <View {...props} testID="today-section" />;
}
