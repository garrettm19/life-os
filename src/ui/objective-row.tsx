import { Fragment, ReactNode, createContext, useContext, useRef, useState } from 'react';
import {
  AccessibilityActionEvent,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Block, displayTime } from '../domain/model';
import { useBusy, useSave } from '../state/app-state';
import { FoldToggle, InstructionLinks, InstructionsBody } from './instructions';
import { ActiveFrame, CheckSquare } from './mission';
import { PressableScale } from './motion';
import { usePendingPress } from './pending-press';
import { instructionsCaption, rowLabel, tickHint } from './row-label';
import { Glyph, type GlyphName } from './settings-icon';
import { depth, fonts, palette, radius, type } from './theme';

type Status = Block['status'];

/**
 * The program symbol of the row being drawn. A context rather than a prop, so every kind of row
 * (study, trading) shows it without passing it along. Null (a block added by hand) draws no column.
 */
export const RowSymbol = createContext<GlyphName | null>(null);

/** The icon column's width and its gap to the check. */
const ICON = 18;
const ICON_GAP = 4;

/** How far in from the row's edge the title starts, for what sits under a row. */
export function useRowIndent(): number {
  return useContext(RowSymbol) ? 56 + ICON + ICON_GAP : 56;
}

/**
 * The program's symbol at the start of a row, so the list scans by shape. Neutral: Ember and Fern
 * keep their meanings. Decorative: VoiceOver reads the row's words.
 */
export function ProgramIcon() {
  const symbol = useContext(RowSymbol);
  if (!symbol) return null;
  return (
    <View
      testID="program-icon"
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        minWidth: ICON,
        alignItems: 'center',
        flexShrink: 0,
        // The row's gap is 12; the icon sits close to its check, whose target has its own margin.
        marginRight: ICON_GAP - 12,
      }}>
      <Glyph name={symbol} color={palette.label3} size={14} />
    </View>
  );
}

/**
 * The time a completion was recorded, in the same format as planned times, joined to its AM or PM
 * with a no-break space so a wrapped caption never splits the time.
 */
export function doneAt(actualAt: string | null): string | null {
  if (!actualAt) return null;
  const at = new Date(actualAt);
  return Number.isNaN(at.getTime())
    ? null
    : displayTime(at.getHours() * 60 + at.getMinutes()).replace(' ', '\u00a0');
}

/**
 * Below 375 pt (a 320 pt phone) the rows give the title more room: the card's side padding narrows,
 * and the chevron's 44 pt target reaches back over the gap before it so it takes a 32 pt column.
 */
export function useNarrowRows(): boolean {
  return useWindowDimensions().width < 375;
}

/**
 * A row's quiet word action: Undo once skipped or the study row's Timer at its edge, and Skip in
 * its panel. A word in `label2` with a full 44 pt target that never shrinks; on the row in progress
 * an edge action sits in a capsule on the row's Ember tint.
 */
export function TrailingAction({
  title = 'Skip',
  label,
  onPress,
  raised = false,
  start = false,
}: {
  title?: string;
  label: string;
  onPress: () => void;
  /** In a panel: the word starts at the title's edge, not the row's. */
  start?: boolean;
  /** On the row in progress: drawn as a capsule on its tint. */
  raised?: boolean;
}) {
  const busy = useBusy();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: busy }}
      aria-disabled={busy}
      disabled={busy}
      onPress={onPress}
      style={{
        minHeight: 44,
        minWidth: 44,
        justifyContent: 'center',
        alignItems: start ? 'flex-start' : 'flex-end',
      }}>
      <Text
        style={[
          { ...fonts.medium, fontSize: 15, lineHeight: 20, color: palette.label2 },
          raised && {
            ...fonts.semibold,
            color: palette.label,
            backgroundColor: palette.surface,
            borderRadius: radius.capsule,
            overflow: 'hidden',
            paddingHorizontal: 14,
            paddingVertical: 7,
          },
        ]}>
        {title}
      </Text>
    </PressableScale>
  );
}

/**
 * One objective on Today, in three columns that never overlap at any width or text size: the 44 pt
 * square check; the title and its caption, which take the rest of the line and wrap; and the
 * trailing actions, fixed and never shrinking (the chevron when the row has something folded, then
 * the study row's Timer while open or Undo once skipped). What the chevron folds opens below the
 * row, indented to the title and inside the row's own space, so it pushes the next row down instead
 * of covering it. Skip is never on the row: it is in that panel, and a VoiceOver action.
 */
export function ObjectiveRow({
  title,
  status,
  sub,
  caption,
  active = false,
  next = false,
  editLabel,
  checkLabel,
  skipLabel,
  onEdit,
  onCheck,
  onSkip,
  testID,
  children,
  tickOnTap = false,
  instructions,
  trailing,
  details,
  actions,
}: {
  title: string;
  status: Status;
  /** One line under the title: a time, Now, Done at 7:12 AM. VoiceOver reads it with the title. */
  sub?: string | null;
  /** Drawn in place of `sub` when the caption needs more than one color; `sub` is still read. */
  caption?: ReactNode;
  /** Happening now: the Ember frame. */
  active?: boolean;
  /** The next thing to do: the Ember check outline. */
  next?: boolean;
  editLabel: string;
  checkLabel: string;
  skipLabel: string;
  onEdit: () => void;
  /** Return the save's promise, so the check shows the tap at once while it saves. */
  onCheck: () => unknown;
  /** Left out when the objective cannot be skipped from here. */
  onSkip?: () => void;
  testID?: string;
  /** Bundled steps, indented under the row. */
  children?: ReactNode;
  /**
   * A plain checklist item: a tap anywhere on the row ticks it, like the widget, and a long press
   * opens the editor.
   */
  tickOnTap?: boolean;
  /** Folded steps and links, behind the chevron. */
  instructions?: { steps: string[]; links: InstructionLinks };
  /** At the row's edge while the objective is open, like the study row's Timer. */
  trailing?: ReactNode;
  /** Other folded details behind the chevron, after the instructions when there are any. */
  details?: { what: string; body: ReactNode };
  /** Other actions in the panel, beside Skip. */
  actions?: ReactNode;
}) {
  // A repeat tap on the row is ignored while the first one's save is pending.
  const { isSaving } = useSave();
  const busy = useBusy();
  const { pending, run } = usePendingPress(status);
  const lastTap = useRef(0);
  const [tappedAt, setTappedAt] = useState(0);
  const [open, setOpen] = useState(false);
  const narrow = useNarrowRows();
  // A short screen (a 375 × 667 phone) gives Up next less air, so three rows still show.
  const { height, fontScale } = useWindowDimensions();
  const short = height < 700;
  const largeText = fontScale > 1.3;
  const tap = () => {
    const now = Date.now();
    if (pending || (isSaving() && now - lastTap.current < 5000)) return;
    lastTap.current = now;
    setTappedAt(now);
    run(onCheck);
  };
  const done = status === 'done';
  const skipped = status === 'skipped';
  // Up next is the largest row; a done one is a single dimmed line.
  const upNext = next && status === 'planned';
  // The row in progress (happening now, or the next thing to do) sits on the Ember tint.
  const framed = active || upNext;
  const indent = useRowIndent();
  const counted = instructions
    ? instructionsCaption(instructions.steps.length, instructions.links.length)
    : null;
  const skip = status === 'planned' ? onSkip : undefined;
  // A skip closes the panel, so Undo brings back a closed row.
  const [seen, setSeen] = useState(status);
  if (seen !== status) {
    setSeen(status);
    if (skipped) setOpen(false);
  }
  // The panel: steps and links, any other details (the morning anchor's correction), then Skip and
  // the row's other actions.
  const folds = !!(counted || details || actions || skip);
  const fold = folds
    ? {
        what: counted ?? details?.what ?? 'details',
        body: (
          <View style={{ gap: 8 }}>
            {instructions && counted && (
              <InstructionsBody steps={instructions.steps} links={instructions.links} />
            )}
            {details?.body}
            {(skip || actions) && (
              // One under another, so a long label wraps inside the row at large text.
              <View style={{ alignItems: 'flex-start' }}>
                {skip && <TrailingAction label={skipLabel} onPress={skip} start />}
                {actions}
              </View>
            )}
          </View>
        ),
      }
    : undefined;
  const voiceActions = [
    ...(tickOnTap ? [{ name: 'longpress', label: editLabel }] : []),
    ...(skip ? [{ name: 'skip', label: skipLabel }] : []),
  ];
  const heading = (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={rowLabel(tickOnTap ? title : editLabel, status, sub)}
      accessibilityHint={tickOnTap ? tickHint(status) : undefined}
      accessibilityActions={voiceActions.length ? voiceActions : undefined}
      onAccessibilityAction={
        voiceActions.length
          ? (event: AccessibilityActionEvent) => {
              if (event.nativeEvent.actionName === 'longpress') onEdit();
              else if (event.nativeEvent.actionName === 'skip' && !busy) skip?.();
            }
          : undefined
      }
      onPress={tickOnTap ? tap : onEdit}
      onLongPress={tickOnTap ? onEdit : undefined}
      containerStyle={{ flex: 1, minWidth: 0, alignSelf: 'stretch' }}
      style={{
        flex: 1,
        minHeight: 44,
        justifyContent: 'center',
        paddingVertical: done ? 2 : 6,
        gap: 2,
      }}>
      {done ? (
        // Done is one dimmed line: the title, then what was recorded. The Fern check and caption
        // say it; nothing is crossed out and nothing moves. A long title is cut short to keep the
        // line, except at large text, where it wraps. A record too long to share the line goes
        // under it, never cut.
        <View
          style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 }}>
          <Text
            numberOfLines={largeText ? undefined : 1}
            style={{
              ...type.small,
              ...fonts.regular,
              color: palette.label2,
              flexGrow: 1,
              flexShrink: 1,
              flexBasis: largeText ? 'auto' : 64,
            }}>
            {title}
          </Text>
          {!!sub && (
            <Text style={{ ...type.caption, color: palette.doneText, flexShrink: 1 }}>{sub}</Text>
          )}
        </View>
      ) : (
        <>
          <Text
            style={{
              ...type.item,
              ...(upNext && { fontSize: 20, lineHeight: 25 }),
              ...(framed ? fonts.semibold : skipped ? fonts.regular : fonts.medium),
              color: skipped ? palette.label3 : palette.label,
            }}>
            {title}
          </Text>
          {caption ??
            (!!sub && (
              <Text
                style={{ ...type.caption, color: active ? palette.accentText : palette.label2 }}>
                {sub}
              </Text>
            ))}
        </>
      )}
    </PressableScale>
  );
  const end =
    status === 'planned' ? (
      trailing
    ) : skipped ? (
      // Undo is the same as tapping the dashed check, said in words.
      <TrailingAction title="Undo" label={`Undo skipping ${title}`} onPress={onCheck} />
    ) : null;
  const row = (
    <View
      testID={testID}
      style={{ paddingVertical: upNext && short ? 2 : framed ? 6 : done ? 0 : 4 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          minHeight: upNext ? 60 : done ? 44 : 52,
        }}>
        <ProgramIcon />
        <CheckSquare
          status={status}
          tone={active || next ? 'active' : 'open'}
          label={checkLabel}
          onPress={() => run(onCheck)}
          tappedAt={tappedAt}
          pending={pending}
        />
        {heading}
        {(end || fold) && (
          <View style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 0 }}>
            {fold && (
              <FoldToggle
                title={title}
                what={fold.what}
                open={open}
                onPress={() => setOpen(!open)}
                narrow={narrow}
              />
            )}
            {end}
          </View>
        )}
      </View>
      {fold && open && <View style={{ paddingLeft: indent, paddingBottom: 8 }}>{fold.body}</View>}
      {children}
    </View>
  );
  return framed ? <ActiveFrame>{row}</ActiveFrame> : row;
}

/**
 * A bundled step under its parent session, with the same check. Its Skip is in the parent's panel,
 * and a VoiceOver action here.
 */
export function StepRow({
  title,
  status,
  onCheck,
  onSkip,
  next = false,
}: {
  title: string;
  status: Status;
  /** Return the save's promise, so the check shows the tap at once while it saves. */
  onCheck: () => unknown;
  onSkip: () => void;
  /** The next thing to do on the list: the Ember check outline. */
  next?: boolean;
}) {
  // The step's rail sits under its parent's check.
  const indent = useRowIndent();
  const busy = useBusy();
  const open = status === 'planned';
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 48,
        marginLeft: indent - 34,
        paddingLeft: 12,
        borderLeftWidth: 1,
        borderLeftColor: palette.separator,
      }}>
      <CheckSquare
        status={status}
        tone={next ? 'active' : 'open'}
        label={status === 'planned' ? `Mark ${title} done` : `Undo ${title}`}
        onPress={onCheck}
      />
      <Text
        accessible
        accessibilityActions={open ? [{ name: 'skip', label: `Skip ${title}` }] : undefined}
        onAccessibilityAction={
          open
            ? (event) => {
                if (event.nativeEvent.actionName === 'skip' && !busy) onSkip();
              }
            : undefined
        }
        style={{
          ...type.small,
          flex: 1,
          minWidth: 0,
          color:
            status === 'planned'
              ? palette.label
              : status === 'done'
                ? palette.label2
                : palette.label3,
        }}>
        {title}
      </Text>
    </View>
  );
}

/**
 * Rows grouped in one card, inset grouped: a hairline between rows, inset to the titles, and none
 * beside the row in progress, whose tint already sets it apart.
 */
export function RowList({
  items,
  testID,
}: {
  items: { key: string; framed: boolean; node: ReactNode; symbol?: GlyphName }[];
  testID?: string;
}) {
  const pad = useNarrowRows() ? 8 : 14;
  return (
    <View
      testID={testID}
      style={{
        backgroundColor: palette.surface,
        borderRadius: radius.card,
        paddingHorizontal: pad,
        paddingVertical: 6,
        ...depth.card,
      }}>
      {items.map((item, i) => (
        <Fragment key={item.key}>
          {i > 0 && !item.framed && !items[i - 1].framed && (
            <View
              style={{
                height: StyleSheet.hairlineWidth,
                backgroundColor: palette.separator,
                // Inset to the titles.
                marginLeft: item.symbol ? 56 + ICON + ICON_GAP : 56,
                marginRight: -pad,
              }}
            />
          )}
          <RowSymbol.Provider value={item.symbol ?? null}>{item.node}</RowSymbol.Provider>
        </Fragment>
      ))}
    </View>
  );
}
