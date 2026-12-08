import { ComponentProps, ReactNode, useCallback, useEffect, useRef } from 'react';
import { AccessibilityRole, ColorValue, View, ViewStyle } from 'react-native';
import Animated, {
  SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { drive, motion } from './motion';
import { palette } from './theme';

// Rings drawn with Views only (no SVG): an arc is a ring clipped to a sector by two half-plane
// masks, with round caps. One mask pair reaches 180 degrees, so a longer arc is two.

/** The progress a ring can draw: 0 to 1, and 0 for anything that is not a number. */
export function clampProgress(progress: number): number {
  return Number.isNaN(progress) ? 0 : Math.min(1, Math.max(0, progress));
}

/** The arcs that draw `progress`, in degrees clockwise from the top, none longer than 180. */
export function ringArcs(progress: number): { start: number; sweep: number }[] {
  const degrees = clampProgress(progress) * 360;
  return [0, 180]
    .map((start) => ({ start, sweep: Math.min(180, Math.max(0, degrees - start)) }))
    .filter((arc) => arc.sweep > 0);
}

/** A rotation: a static style, or an animated one. */
type Turn = ComponentProps<typeof Animated.View>['style'];

const fill = (size: number): ViewStyle => ({
  position: 'absolute',
  left: 0,
  top: 0,
  width: size,
  height: size,
});

/**
 * The sector of a ring from `start` degrees, up to 180 degrees long. Its length is the rotation in
 * `turn`.
 */
export function ArcSector({
  size,
  width,
  start,
  color,
  turn,
}: {
  size: number;
  width: number;
  start: number;
  color: ColorValue;
  turn: Turn;
}) {
  const half = size / 2;
  return (
    <View style={[fill(size), { transform: [{ rotate: `${start}deg` }] }]}>
      {/* The right half of the circle… */}
      <View
        style={{
          position: 'absolute',
          left: half,
          top: 0,
          width: half,
          height: size,
          overflow: 'hidden',
        }}>
        {/* …meets the left half turned by the sweep: their overlap is the arc. */}
        <Animated.View style={[fill(size), { left: -half }, turn]}>
          <View
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: half,
              height: size,
              overflow: 'hidden',
            }}>
            <View
              style={{
                width: size,
                height: size,
                borderRadius: half,
                borderWidth: width,
                borderColor: color,
              }}
            />
          </View>
        </Animated.View>
      </View>
    </View>
  );
}

/** A round cap on the ring at the top of its box; turning the box moves it around the ring. */
export function ArcCap({
  size,
  width,
  color,
  turn,
}: {
  size: number;
  width: number;
  color: ColorValue;
  turn?: Turn;
}) {
  return (
    <Animated.View style={[fill(size), turn]}>
      <View
        style={{
          position: 'absolute',
          left: size / 2 - width / 2,
          top: 0,
          width,
          height: width,
          borderRadius: width / 2,
          backgroundColor: color,
        }}
      />
    </Animated.View>
  );
}

type Drawn = { size: number; width: number; color: ColorValue; shown: SharedValue<number> };

/** One half of the filled arc, following the shown progress. */
function Half({ start, size, width, color, shown }: Drawn & { start: number }) {
  const turn = useAnimatedStyle(() => {
    // A spring overshoots, so the value is held to the circle here.
    const degrees = Math.min(1, Math.max(0, shown.value)) * 360;
    const sweep = Math.min(180, Math.max(0, degrees - start));
    return { opacity: sweep > 0 ? 1 : 0, transform: [{ rotate: `${sweep}deg` }] };
  });
  return (
    <View testID="ring-arc" style={fill(size)}>
      <ArcSector size={size} width={width} start={start} color={color} turn={turn} />
    </View>
  );
}

function Filled(props: Drawn) {
  const { size, width, color, shown } = props;
  const end = useAnimatedStyle(() => ({
    transform: [{ rotate: `${Math.min(1, Math.max(0, shown.value)) * 360}deg` }],
  }));
  return (
    <>
      <Half start={0} {...props} />
      <Half start={180} {...props} />
      <ArcCap size={size} width={width} color={color} />
      <ArcCap size={size} width={width} color={color} turn={end} />
    </>
  );
}

/**
 * A progress ring. It opens settled, fills on `motion.spring` when `progress` grows, and shows the
 * new state at once when it shrinks or under Reduce Motion. With an `accessibilityLabel` it is one
 * element read by that label; without one it is decoration. `onClosed` is called when a fill that
 * closes the ring has been drawn to the end, so never under Reduce Motion, where nothing moves.
 */
export function Ring({
  progress,
  size,
  width,
  track = palette.fill,
  color = palette.done,
  accessibilityLabel,
  accessibilityRole = 'image',
  testID,
  onClosed,
  children,
}: {
  /** From 0 to 1. */
  progress: number;
  size: number;
  /** The stroke width. */
  width: number;
  track?: ColorValue;
  color?: ColorValue;
  accessibilityLabel?: string;
  accessibilityRole?: AccessibilityRole;
  testID?: string;
  onClosed?: () => void;
  /** Drawn in the middle of the ring. */
  children?: ReactNode;
}) {
  const to = clampProgress(progress);
  const reduced = useReducedMotion();
  const shown = useSharedValue(to);
  const last = useRef(to);
  // Held in a ref, so a new callback never restarts the spring.
  const closed = useRef(onClosed);
  useEffect(() => {
    closed.current = onClosed;
  });
  const tellClosed = useCallback(() => closed.current?.(), []);
  useEffect(() => {
    const grew = to > last.current;
    last.current = to;
    if (!grew || reduced) drive(shown, to);
    else if (to < 1) drive(shown, withSpring(to, motion.spring) as never);
    else
      drive(
        shown,
        // The arc is held to the circle, so an unclamped spring would only swing back open after
        // reaching full, and report its end seconds later.
        withSpring(to, { ...motion.spring, overshootClamping: true }, (finished) => {
          'worklet';
          if (finished) scheduleOnRN(tellClosed);
        }) as never,
      );
  }, [to, reduced, shown, tellClosed]);
  const labelled = accessibilityLabel !== undefined;
  return (
    <View
      testID={testID}
      accessible={labelled}
      accessibilityRole={labelled ? accessibilityRole : undefined}
      accessibilityLabel={accessibilityLabel}
      aria-hidden={labelled ? undefined : true}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={[fill(size), { borderRadius: size / 2, borderWidth: width, borderColor: track }]}
      />
      {to > 0 && <Filled size={size} width={width} color={color} shown={shown} />}
      {children}
    </View>
  );
}
