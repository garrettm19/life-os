import { Fragment, useEffect, useState } from 'react';
import { ColorValue, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { DayProgress } from '../domain/objectives';
import { CelebrationTier, Moment, WeekDayMark, growthCaption } from '../domain/moments';
import { Button } from './components';
import { feelCleared, feelMilestone } from './feel';
import { FullScreen } from './full-screen';
import { drive, motion } from './motion';
import { Seal } from './seal';
import { MomentIcon } from './settings-icon';
import { WeekStrip } from './week-strip';
import { depth, fonts, palette, radius, type, useWash } from './theme';

// The moment a day is cleared on screen: the seal closes, a sparse confetti
// falls once, the streak rolls up from the run held into the day, the week fills in, and what the
// records say was achieved fills the lower part. Its size follows `celebrationTier`: a comeback
// says Back on track, and a milestone replaces the seal with the run counting up in gold inside a
// gold and Fern burst. It plays once, only when the day turns cleared on this screen after a save;
// under Reduce Motion it shows the final state without the confetti, the seal's closing, the roll
// or the count.

const COLORS = [
  palette.done,
  palette.doneEdge,
  palette.accentSoft,
  palette.chart,
  palette.chartAlt,
];
const PIECES = 30;
const BURST_COLORS = [palette.best, palette.bestEdge, palette.done, palette.doneEdge];
const BURST_PIECES = 64;
/** How far down the screen a milestone's burst starts: the middle of its figure. */
const BURST_FROM = 0.16;

/** Deterministic scatter for the confetti, so the burst looks lively but never random in tests. */
function piece(i: number) {
  const r = (n: number) => (((Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1) + 1) % 1;
  const round = i % 3 === 0;
  return {
    x: r(1),
    drift: (r(2) - 0.5) * 90,
    delay: r(3) * 420,
    fall: 1500 + r(4) * 700,
    spin: (r(5) - 0.5) * 540,
    w: round ? 7 : 5 + r(6) * 4,
    h: round ? 7 : 9 + r(7) * 6,
    round,
    color: COLORS[i % COLORS.length],
  };
}

function ConfettiPiece({ i, width, height }: { i: number; width: number; height: number }) {
  const p = piece(i);
  const t = useSharedValue(0);
  useEffect(() => {
    drive(
      t,
      withDelay(
        p.delay,
        withTiming(1, { duration: p.fall, easing: Easing.out(Easing.quad) }),
      ) as never,
    );
  }, [t, p.delay, p.fall]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value < 0.7 ? 0.9 : 0.9 * (1 - (t.value - 0.7) / 0.3),
    transform: [
      { translateX: p.drift * t.value },
      { translateY: -30 + height * 0.62 * t.value },
      { rotate: `${p.spin * t.value}deg` },
    ],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          top: 0,
          left: p.x * width,
          width: p.w,
          height: p.h,
          borderRadius: p.round ? p.w / 2 : 2,
          backgroundColor: p.color,
        },
        style,
      ]}
    />
  );
}

/** A piece of the milestone burst: thrown out from the figure, then falling. */
function BurstPiece({ i, width, height }: { i: number; width: number; height: number }) {
  const p = piece(i);
  // Spread evenly around the circle, each at its own reach.
  const angle = (i / BURST_PIECES) * 2 * Math.PI + p.x;
  const reach = width * (0.2 + 0.38 * Math.abs(p.drift / 45));
  const dx = Math.cos(angle) * reach;
  const dy = Math.sin(angle) * reach;
  const t = useSharedValue(0);
  useEffect(() => {
    drive(
      t,
      withDelay(
        p.delay / 3,
        withTiming(1, { duration: p.fall, easing: Easing.out(Easing.quad) }),
      ) as never,
    );
  }, [t, p.delay, p.fall]);
  const style = useAnimatedStyle(() => {
    const out = 1 - (1 - t.value) ** 3;
    return {
      opacity: t.value < 0.7 ? 1 : (1 - t.value) / 0.3,
      transform: [
        { translateX: dx * out },
        { translateY: dy * out + height * 0.3 * t.value * t.value },
        { rotate: `${p.spin * t.value}deg` },
      ],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          top: height * BURST_FROM,
          left: width / 2,
          width: p.w + 1,
          height: p.h + 1,
          borderRadius: p.round ? (p.w + 1) / 2 : 2,
          backgroundColor: BURST_COLORS[i % BURST_COLORS.length],
        },
        style,
      ]}
    />
  );
}

function Confetti({ burst }: { burst: boolean }) {
  const { height } = useWindowDimensions();
  // The overlay's own width, which the modal caps below a wide window's. The pieces wait for it,
  // so none starts from the wrong place.
  const [width, setWidth] = useState(0);
  const Piece = burst ? BurstPiece : ConfettiPiece;
  return (
    <View
      testID={burst ? 'confetti-burst' : 'confetti'}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' }}>
      {width > 0 &&
        Array.from({ length: burst ? BURST_PIECES : PIECES }, (_, i) => (
          <Piece key={i} i={i} width={width} height={height} />
        ))}
    </View>
  );
}

const FIGURE = { size: 48, line: 54 };

/**
 * The streak figure rolling from the run held into the day up to the run through it: the old number
 * slides up and out as the new one arrives. A run that starts today shows its 1 at once, so the
 * figure never starts from 0.
 */
function StreakRoll({ from, to, play }: { from: number; to: number; play: boolean }) {
  const roll = from > 0 && from !== to && play;
  const y = useSharedValue(roll ? 0 : 1);
  useEffect(() => {
    if (roll) drive(y, withDelay(650, withSpring(1, motion.spring)) as never);
  }, [roll, y]);
  const column = useAnimatedStyle(() => ({ transform: [{ translateY: -FIGURE.line * y.value }] }));
  const figure = {
    ...fonts.figureHeavy,
    fontSize: FIGURE.size,
    lineHeight: FIGURE.line,
    height: FIGURE.line,
    color: palette.doneText,
  };
  return (
    <View
      accessible
      accessibilityLabel={`Streak ${to} ${to === 1 ? 'day' : 'days'}`}
      style={{ height: FIGURE.line, overflow: 'hidden' }}>
      <Animated.View style={column}>
        <Text maxFontSizeMultiplier={1} style={figure}>
          {from > 0 ? from : to}
        </Text>
        <Text maxFontSizeMultiplier={1} style={figure}>
          {to}
        </Text>
      </Animated.View>
    </View>
  );
}

/** How long a milestone's figure takes to count up. */
const COUNT_MS = 1100;

/**
 * A milestone's figure: the run counting up to its number in gold, never from 0. It is the hero in
 * the seal's place, so the run is not repeated in the card under it.
 */
function MilestoneFigure({ run, play }: { run: number; play: boolean }) {
  const [counted, setCounted] = useState(1);
  useEffect(() => {
    if (!play) return;
    const start = Date.now();
    const timer = setInterval(() => {
      const t = Math.min(1, (Date.now() - start) / COUNT_MS);
      setCounted(Math.max(1, Math.round(run * (1 - (1 - t) ** 3))));
      if (t === 1) clearInterval(timer);
    }, 32);
    return () => clearInterval(timer);
  }, [run, play]);
  return (
    <View
      testID="milestone-figure"
      accessible
      accessibilityLabel={`Streak ${run} days`}
      style={{ alignItems: 'center' }}>
      <Text
        maxFontSizeMultiplier={1}
        style={{
          ...fonts.figureHeavy,
          fontSize: 120,
          lineHeight: 132,
          color: palette.best,
        }}>
        {play ? counted : run}
      </Text>
      <Text
        maxFontSizeMultiplier={1.3}
        style={{ ...type.heading, ...fonts.bold, color: palette.bestText }}>
        days in a row
      </Text>
    </View>
  );
}

/** Said on day 66, the average time a habit takes to run by itself (docs/design/DIRECTION.md). */
const HABIT_DAY = 66;
const HABIT_LINE = 'About how long a new habit takes to run on its own.';

type Icon = 'lift' | 'morning' | 'up' | 'down' | 'done';

/** Which symbol and tint a moment wears: Ember for a morning, gold for a record, else Fern. */
function momentLook(m: Moment): { icon: Icon; tint: ColorValue; ink: ColorValue } {
  if (m.kind === 'morning')
    return { icon: 'morning', tint: palette.accentTint, ink: palette.accentText };
  const record = m.kind === 'lift' || m.kind === 'week';
  return {
    icon: m.kind === 'lift' ? 'lift' : m.direction === 'down' ? 'down' : 'up',
    tint: record ? palette.bestTint : palette.doneTint,
    ink: record ? palette.bestText : palette.doneText,
  };
}

/** One line of what the day achieved: a symbol in a tinted tile, the headline and its detail. */
function Achievement({
  kind,
  icon,
  tint,
  ink,
  title,
  detail,
}: {
  /** What the row reports, for tests: a moment's kind, or a Done. */
  kind: Moment['kind'] | 'done';
  icon: Icon;
  tint: ColorValue;
  ink: ColorValue;
  title: string;
  detail?: string;
}) {
  return (
    <View
      testID={`achievement-${kind}`}
      accessible
      accessibilityLabel={detail ? `${title}. ${detail}` : title}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 }}>
      <View
        testID="achievement-tile"
        style={{
          width: 40,
          height: 40,
          borderRadius: 12,
          backgroundColor: tint,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <MomentIcon name={icon} color={ink} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Text style={{ ...type.item, ...fonts.semibold }}>{title}</Text>
        {!!detail && <Text style={type.caption}>{detail}</Text>}
      </View>
    </View>
  );
}

/** At most this many lines fill the lower part when the day has few moments. */
const LINES = 4;

export function Celebration({
  tier,
  progress,
  streak,
  week,
  moments,
  done,
  dateLabel,
  close,
}: {
  /** From `celebrationTier`, read from the records. */
  tier: CelebrationTier;
  progress: DayProgress;
  streak: { before: number; after: number; bestBefore: number };
  week: WeekDayMark[];
  moments: Moment[];
  /** The titles of the required objectives done today (the ones `progress.done` counts), in order. */
  done: string[];
  /** "Monday, November 9". */
  dateLabel: string;
  close: () => void;
}) {
  const reduced = useReducedMotion();
  const milestone = tier === 'milestone';
  useEffect(() => {
    // A beat after the tap's own light haptic, so the two read as one tap, then the success.
    const timer = setTimeout(milestone ? feelMilestone : feelCleared, 220);
    return () => clearTimeout(timer);
  }, [milestone]);
  const enter = (delay: number) =>
    reduced ? undefined : FadeInDown.delay(delay).duration(motion.reveal).easing(motion.ease);
  const best = Math.max(streak.after, streak.bestBefore);
  const newBest = streak.after > streak.bestBefore && streak.bestBefore > 0;
  // A comeback says Back on track under the heading, so the card does not say it again.
  const growth = tier === 'comeback' ? null : growthCaption(streak);
  const wash = useWash(
    (c) =>
      `radial-gradient(circle at 50% 18%, ${milestone ? c.bestTint : c.washMint} 0%, ${c.canvas} 60%)`,
    'canvas',
  );
  // When the records hold few moments, what was done fills the lower part instead.
  const doneShown = moments.length < 2 ? done.slice(0, Math.max(0, LINES - moments.length)) : [];
  const more = moments.length < 2 ? done.length - doneShown.length : 0;
  const rows = [
    ...moments.map((m) => ({
      key: m.id,
      kind: m.kind,
      ...momentLook(m),
      title: m.title,
      detail: m.detail,
    })),
    ...doneShown.map((title, i) => ({
      key: `done:${i}`,
      kind: 'done' as const,
      icon: 'done' as const,
      tint: palette.doneTint,
      ink: palette.doneText,
      title,
      detail: undefined,
    })),
  ];
  return (
    <FullScreen close={close} animated={!reduced}>
      <View testID="celebration" style={[{ flex: 1 }, wash]}>
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: 'space-between',
            paddingHorizontal: 22,
            paddingTop: 28,
            paddingBottom: 24,
            gap: 20,
          }}>
          <View style={{ gap: 18 }}>
            <View style={{ alignItems: 'center', gap: 10 }}>
              {milestone ? (
                <MilestoneFigure run={streak.after} play={!reduced} />
              ) : (
                <Seal play={!reduced} />
              )}
              <Animated.View entering={enter(120)} style={{ alignItems: 'center', gap: 4 }}>
                <Text
                  accessibilityRole="header"
                  maxFontSizeMultiplier={1.5}
                  style={{ ...type.hero, textAlign: 'center' }}>
                  Day cleared
                </Text>
                {tier === 'comeback' && (
                  <Text
                    maxFontSizeMultiplier={1.3}
                    style={{ ...type.sheetTitle, color: palette.doneText, textAlign: 'center' }}>
                    Back on track
                  </Text>
                )}
                <Text
                  maxFontSizeMultiplier={1.3}
                  style={{
                    ...type.callout,
                    ...fonts.regular,
                    color: palette.label2,
                    textAlign: 'center',
                  }}>
                  {progress.done > 1 ? 'All ' : ''}
                  <Text style={{ ...fonts.figureHeavy, color: palette.label }}>
                    {progress.done}
                  </Text>{' '}
                  done · {dateLabel}
                </Text>
                {milestone && streak.after === HABIT_DAY && (
                  <Text
                    maxFontSizeMultiplier={1.3}
                    style={{ ...type.muted, textAlign: 'center', marginTop: 6 }}>
                    {HABIT_LINE}
                  </Text>
                )}
              </Animated.View>
            </View>

            <Animated.View
              entering={enter(260)}
              style={[
                {
                  backgroundColor: palette.surface,
                  borderRadius: radius.card,
                  paddingHorizontal: 18,
                  paddingTop: 14,
                  paddingBottom: 16,
                  gap: 12,
                },
                depth.card,
              ]}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: milestone ? 'center' : undefined,
                  gap: 10,
                }}>
                {/* A milestone's figure above already says the run. */}
                {!milestone && (
                  <>
                    <StreakRoll from={streak.before} to={streak.after} play={!reduced} />
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text maxFontSizeMultiplier={1.3} style={{ ...type.heading, fontSize: 18 }}>
                        {streak.after === 1 ? 'day in a row' : 'days in a row'}
                      </Text>
                      {growth && (
                        <Text
                          maxFontSizeMultiplier={1.3}
                          style={{ ...type.caption, ...fonts.semibold, color: palette.doneText }}>
                          {growth}
                        </Text>
                      )}
                    </View>
                  </>
                )}
                <Text
                  maxFontSizeMultiplier={1.3}
                  style={{
                    ...fonts.semibold,
                    fontSize: 15,
                    lineHeight: 20,
                    textAlign: 'right',
                    flexShrink: 1,
                    // On a milestone a new best is part of its gold.
                    color: newBest
                      ? milestone
                        ? palette.bestText
                        : palette.accentText
                      : palette.label2,
                  }}>
                  {newBest ? 'Your best run yet' : 'Best '}
                  {!newBest && <Text style={fonts.figure}>{best}</Text>}
                </Text>
              </View>
              <WeekStrip days={week} />
            </Animated.View>

            {rows.length > 0 && (
              <Animated.View
                entering={enter(400)}
                style={[
                  {
                    backgroundColor: palette.surface,
                    borderRadius: radius.card,
                    paddingHorizontal: 16,
                    paddingVertical: 4,
                  },
                  depth.card,
                ]}>
                {rows.map((row, i) => (
                  <Fragment key={row.key}>
                    {i > 0 && (
                      <View
                        style={{
                          height: StyleSheet.hairlineWidth,
                          backgroundColor: palette.separator,
                          marginLeft: 54,
                          marginRight: -16,
                        }}
                      />
                    )}
                    <Achievement {...row} />
                  </Fragment>
                ))}
                {more > 0 && (
                  <Text style={{ ...type.caption, paddingLeft: 54, paddingBottom: 10 }}>
                    and {more} more
                  </Text>
                )}
              </Animated.View>
            )}
          </View>

          <Animated.View entering={enter(540)}>
            <Button title="Done" label="Close the celebration" onPress={close} />
          </Animated.View>
        </ScrollView>
        {!reduced && <Confetti burst={milestone} />}
      </View>
    </FullScreen>
  );
}
