import { Link } from 'expo-router';
import { Text, View, useWindowDimensions } from 'react-native';
import { DayOutcome, DayProgress } from '../domain/objectives';
import { DayProtection } from '../domain/model';
import { WeekDayMark } from '../domain/moments';
import { ClearedTitle } from './mission';
import { PressableScale } from './motion';
import { MissingNote, ProtectedNote } from './objective-board';
import { Ring } from './ring';
import { SealTick } from './seal';
import { Glyph } from './settings-icon';
import { WeekStrip, weekLabel } from './week-strip';
import { depth, fonts, palette, radius, type, useWash } from './theme';
import type { useReuseWeek } from './use-reuse-week';

/** A no-break space. */
const NBSP = String.fromCharCode(0xa0);

/** The line under the week: the run and the best. */
export type Lead = {
  /** The Day Clear streak, or null when no run is going. */
  figure: number | null;
  /** The words after the figure: "days in a row". */
  unit: string;
  /** The best run, once there is one. */
  best: number | null;
  /** The current run is the best one. */
  atBest: boolean;
  /** The next step, said when there is no figure. */
  note: string | null;
};

/**
 * What the hero says under the week, read from the Day Clear streak and the last seven days (the
 * one rule, `dayOutcome`). With a run going it gives the run. Without one it counts what was
 * cleared or names the next step, never what was missed: a broken run is never shown. On a new week
 * or month after days off, `freshStart`'s line takes that place.
 */
export function heroLead(
  streak: { current: number; best: number },
  week: WeekDayMark[],
  cleared: boolean,
  fresh: string | null = null,
): Lead {
  const best = streak.best > 0 ? streak.best : null;
  if (cleared || streak.current > 0)
    return {
      figure: streak.current,
      unit: streak.current === 1 ? 'day in a row' : 'days in a row',
      best,
      atBest: streak.current > 1 && streak.current >= streak.best,
      note: null,
    };
  const recent = week.filter((d) => d.mark === 'cleared').length;
  return {
    figure: null,
    unit: '',
    best,
    atBest: false,
    // A next step, never "missed": the best run already sits beside it.
    note:
      fresh ??
      (recent > 0
        ? `${recent} cleared in the last 7 days`
        : best
          ? 'Clear today to start a new run'
          : 'Clear today to start a run'),
  };
}

/** The run and the best, as spoken. */
export function leadLabel(lead: Lead): string {
  const best = lead.best === null ? null : lead.atBest ? 'your best run' : `best ${lead.best}`;
  if (lead.figure !== null) return `${lead.figure} ${lead.unit}${best ? `, ${best}` : ''}.`;
  return `${lead.note}.${lead.best !== null ? ` Best ${lead.best}.` : ''}`;
}

/** The whole hero as VoiceOver reads it: the day, then the run. Counts are `dayProgress`'s. */
export function heroLabel(progress: DayProgress, lead: Lead): string {
  const day =
    progress.total === 0
      ? 'All skipped, not cleared'
      : `${progress.done} of ${progress.total} done, ${
          progress.cleared ? 'day cleared' : `${progress.remaining} to clear the day`
        }`;
  return `${day}. ${leadLabel(lead)}`;
}

/**
 * The day ring across: 180 pt on a 390 × 844 screen, scaling with it between 140 and 200. A short
 * screen gets a smaller one, so the list still starts on the first screen.
 */
export function dayRingSize(width: number, height: number): number {
  return Math.round(Math.min(200, Math.max(140, Math.min((width * 180) / 390, height * 0.22))));
}

/** What the middle of the day ring holds: the count, or the seal's tick once cleared. */
function RingCenter({ progress, size }: { progress: DayProgress; size: number }) {
  if (progress.cleared) return <SealTick size={size * 0.6} color={palette.done} />;
  const inside = { width: size * 0.72, textAlign: 'center' } as const;
  // Everything required was skipped: excused, but nothing was done.
  if (progress.total === 0)
    return (
      <Text maxFontSizeMultiplier={1.2} style={{ ...type.callout, ...inside }}>
        All skipped · not cleared
      </Text>
    );
  const count = `${progress.done} of ${progress.total}`;
  // A long day's count steps down, so it stays inside the ring.
  const fontSize = Math.round(size * (count.length > 6 ? 0.17 : 0.21));
  return (
    <>
      <Text
        maxFontSizeMultiplier={1.2}
        style={{
          ...fonts.figureHeavy,
          fontSize,
          lineHeight: Math.round(fontSize * 1.2),
          color: palette.label,
        }}>
        {count}
      </Text>
      <Text maxFontSizeMultiplier={1.2} style={{ ...type.caption, ...inside }}>
        to clear the day
      </Text>
    </>
  );
}

/**
 * Today's hero card, a picture first: the day ring with its count, the last seven days as small
 * rings (each opens its day), then the run and the best (a tap opens the streak details). It sits
 * on a soft sunrise wash; once the day is cleared the wash turns mint and the ring closes.
 */
export function TodayHero({
  progress,
  streak,
  week,
  outcome,
  protection,
  celebrate,
  onRingClosed,
  onOpenStreak,
  onOpenDay,
  finish,
  fresh,
  onWeek,
}: {
  progress: DayProgress;
  /** The Day Clear streak through today: an open today holds the run into it. */
  streak: { current: number; best: number };
  week: WeekDayMark[];
  outcome: DayOutcome;
  protection?: DayProtection;
  /** The day was just cleared on this screen: the headline rises in once. */
  celebrate: boolean;
  /** The day ring has finished closing on screen (not called under Reduce Motion). */
  onRingClosed?: () => void;
  onOpenStreak: () => void;
  /** An earlier day's ring was tapped. */
  onOpenDay: (date: string) => void;
  /** Yesterday can still be finished (`yesterdayOpen`): its line heads the card. */
  finish?: { remaining: number; onOpen: () => void; onDismiss: () => void };
  /** `freshStart`'s line for today, or null. */
  fresh?: string | null;
  /** The screen's `useReuseWeek`, passed in so the card renders without a navigator. */
  onWeek?: ReturnType<typeof useReuseWeek>;
}) {
  const cleared = progress.cleared;
  const lead = heroLead(streak, week, cleared, fresh);
  const screen = useWindowDimensions();
  const size = dayRingSize(screen.width, screen.height);
  const sunrise = useWash(
    (c) =>
      `radial-gradient(ellipse at 0% 0%, ${c.washWarm} 0%, ${c.washRose} 30%, ${c.surface} 72%)`,
    'surface',
  );
  const mint = useWash(
    (c) => `radial-gradient(ellipse at 50% 0%, ${c.washMint} 0%, ${c.surface} 70%)`,
    'surface',
  );
  // Nothing counted and nothing skipped (only optional objectives): no day ring.
  const ringed = progress.total > 0 || progress.skipped > 0;
  // With yesterday to finish, the next step gives way to the best run. A clean page is not a next
  // step, so its words stay.
  const note = finish && lead.best !== null && !fresh ? null : lead.note;
  const recent = `${weekLabel(week).split('.')[0]}. Streak details.`;
  return (
    <View
      testID="today-hero"
      style={[
        {
          borderRadius: radius.card,
          paddingHorizontal: 18,
          paddingTop: 14,
          paddingBottom: 2,
          gap: 8,
          overflow: 'hidden',
        },
        depth.card,
        cleared ? mint : sunrise,
      ]}>
      {finish && (
        <View
          testID="finish-yesterday"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            // The 44 pt targets reach into the card's padding, so the line takes little height.
            marginTop: -14,
            marginBottom: -12,
            marginRight: -12,
          }}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={`Finish yesterday: ${finish.remaining} still open`}
            onPress={finish.onOpen}
            containerStyle={{ flex: 1 }}
            style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text maxFontSizeMultiplier={1.4} style={{ ...type.meta, color: palette.label2 }}>
              Yesterday · {finish.remaining} still open ·{' '}
              <Text style={{ ...fonts.semibold, color: palette.label }}>Finish ›</Text>
            </Text>
          </PressableScale>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Hide Finish yesterday"
            onPress={finish.onDismiss}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Glyph name="close" color={palette.label3} size={12} />
          </PressableScale>
        </View>
      )}
      {/* By the outcome: a protected day cleared after all advances the run, so nothing is held. */}
      {outcome === 'protected' && protection && <ProtectedNote protection={protection} />}
      {ringed && (
        <View style={{ alignItems: 'center', gap: 6 }}>
          <Ring
            testID="day-ring"
            onClosed={onRingClosed}
            progress={progress.total > 0 ? progress.done / progress.total : 0}
            size={size}
            width={Math.round(size * 0.1)}
            accessibilityRole="header"
            accessibilityLabel={heroLabel(progress, lead)}>
            <RingCenter progress={progress} size={size} />
          </Ring>
          {cleared && (
            // The ring's label already says the day is cleared, with its count.
            <View
              aria-hidden
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{ alignItems: 'center' }}>
              <ClearedTitle animate={celebrate} align="left">
                Day cleared
              </ClearedTitle>
              <Text style={{ ...type.caption, ...fonts.semibold, color: palette.doneText }}>
                All <Text style={fonts.figure}>{progress.done}</Text> done
              </Text>
            </View>
          )}
        </View>
      )}
      <MissingNote progress={progress} isToday />
      {!ringed && (outcome === 'empty' || outcome === 'absent') && !progress.protected && (
        <Text style={type.caption}>Nothing due today.</Text>
      )}
      {/* Wider than the card's padding, so each day keeps its 44 pt target. */}
      <View style={{ marginHorizontal: -12 }}>
        <WeekStrip
          days={week}
          todayProgress={progress.total > 0 ? progress.done / progress.total : 0}
          onOpenDay={(day) => (day.today ? onOpenStreak() : onOpenDay(day.date))}
        />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', columnGap: 8, marginTop: -6 }}>
        <PressableScale
          accessibilityRole="button"
          // The day ring reads the run; without a ring, this button does.
          accessibilityLabel={ringed ? recent : `${leadLabel(lead)} ${recent}`}
          onPress={onOpenStreak}
          containerStyle={{ flex: 1 }}
          style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text
            maxFontSizeMultiplier={1.4}
            style={{ ...fonts.semibold, fontSize: 15, lineHeight: 20, color: palette.label2 }}>
            {lead.figure !== null && (
              <Text style={{ ...fonts.figureHeavy, color: palette.doneText }}>{lead.figure}</Text>
            )}
            {lead.figure !== null ? ` ${lead.unit}` : note}
            {/* The best run wraps as one piece: a breaking space before it, none inside it. */}
            {lead.best !== null && (lead.figure !== null || note) ? ' ' : ''}
            {lead.best !== null && (
              <Text style={{ color: lead.atBest ? palette.doneText : palette.label2 }}>
                {lead.figure !== null || note ? `·${NBSP}` : ''}
                {lead.atBest ? `Your${NBSP}best` : `Best${NBSP}`}
                {!lead.atBest && <Text style={fonts.figure}>{lead.best}</Text>}
              </Text>
            )}
          </Text>
        </PressableScale>
        {/* Week is a screen, not a tab: this opens it on top of Today, so Back returns here. */}
        <Link href="/week" asChild accessibilityLabel="This week" onPress={onWeek}>
          <PressableScale
            accessibilityRole="link"
            style={{ minHeight: 44, paddingLeft: 8, justifyContent: 'center' }}>
            <Text maxFontSizeMultiplier={1.15} style={{ ...type.meta, ...fonts.semibold }}>
              This week ›
            </Text>
          </PressableScale>
        </Link>
      </View>
    </View>
  );
}
