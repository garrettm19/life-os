import { useEffect } from 'react';
import { ColorValue, View } from 'react-native';
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
} from 'react-native-reanimated';
import { drive, motion } from './motion';
import { ArcCap, ArcSector } from './ring';
import { glow, palette } from './theme';

// The Day Cleared seal: a Fern disc with a tick inside a ring of six arcs, drawn with the ring's
// Views-only arcs.

const SEGMENTS = 6;
const GAP = 12;

const turned = (deg: number) => ({ transform: [{ rotate: `${deg}deg` }] });

/** One arc of the ring, from `start` degrees clockwise from the top, `sweep` degrees long. */
function Arc({
  size,
  width,
  start,
  sweep,
}: {
  size: number;
  width: number;
  start: number;
  sweep: number;
}) {
  return (
    <View style={{ position: 'absolute', width: size, height: size }}>
      <ArcSector
        size={size}
        width={width}
        start={start}
        color={palette.done}
        turn={turned(sweep)}
      />
      <ArcCap size={size} width={width} color={palette.done} turn={turned(start)} />
      <ArcCap size={size} width={width} color={palette.done} turn={turned(start + sweep)} />
    </View>
  );
}

/** The seal's tick, drawn with two strokes, sized to a disc `size` across. */
export function SealTick({ size, color }: { size: number; color: ColorValue }) {
  return (
    <View
      testID="seal-tick"
      style={{
        width: size * 0.24,
        height: size * 0.46,
        marginTop: -size * 0.1,
        borderRightWidth: size * 0.09,
        borderBottomWidth: size * 0.09,
        borderColor: color,
        borderBottomRightRadius: size * 0.03,
        transform: [{ rotate: '45deg' }],
      }}
    />
  );
}

/**
 * The seal at the top of Day Cleared. When `play`, the six arcs close in turn over about 600 ms and
 * the disc settles from 0.92; otherwise (Reduce Motion) it is drawn whole. Decorative: the heading
 * under it says Day cleared.
 */
export function Seal({ size = 148, play }: { size?: number; play: boolean }) {
  const ring = Math.round(size * 0.065);
  const disc = Math.round(size * 0.68);
  const settle = useSharedValue(play ? 0.92 : 1);
  useEffect(() => {
    if (play) drive(settle, withDelay(560, withSpring(1, motion.spring)) as never);
  }, [play, settle]);
  const discStyle = useAnimatedStyle(() => ({ transform: [{ scale: settle.value }] }));
  const sweep = 360 / SEGMENTS - GAP;
  return (
    <View
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {Array.from({ length: SEGMENTS }, (_, i) => (
        <Animated.View
          key={i}
          entering={play ? FadeIn.delay(80 + i * 90).duration(220) : undefined}
          style={{ position: 'absolute', left: 0, top: 0, width: size, height: size }}>
          <Arc size={size} width={ring} start={i * (360 / SEGMENTS) + GAP / 2} sweep={sweep} />
        </Animated.View>
      ))}
      <Animated.View
        style={[
          {
            width: disc,
            height: disc,
            borderRadius: disc / 2,
            backgroundColor: palette.done,
            alignItems: 'center',
            justifyContent: 'center',
          },
          glow(palette.doneEdge, 36),
          discStyle,
        ]}>
        <SealTick size={disc} color={palette.onDone} />
      </Animated.View>
    </View>
  );
}
