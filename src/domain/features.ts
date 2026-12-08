import { careerProgress, type CareerLine } from './career';
import { circuitFor } from './intervals';
import type { Day, Routine, State } from './model';
import { commitments, generateDay, movableBlocks } from './planner';
import { planKeep } from './rotation';
import { tradingBook } from './trading';

/**
 * The optional areas of the app. Today, habits, workouts and Progress are always on; each of these
 * shows only while the plan has something that uses it. Nothing is deleted when an area goes away:
 * its routines, records and history stay saved and the area returns as soon as a routine uses it.
 */
export type Area = 'study' | 'trading' | 'money' | 'weight' | 'timed' | 'circuits' | 'career';

export type AreasInUse = Record<Area, boolean>;

/** A routine that is part of the plan: on (not paused) and not a step inside another. */
function active(routine: Routine): boolean {
  return routine.enabled && !routine.bundledInto;
}

/**
 * Which optional areas have an active (not paused) routine. The one rule every screen asks; no
 * screen reads routine types for itself.
 *
 * - study: a routine with a study plan.
 * - money, weight: a routine that records a money review or a body weight.
 * - timed: a routine that sits on the clock (not a checklist item), which is what Generate day and
 *   Replan place.
 * - circuits: a routine with a timed circuit.
 * - career: a routine in the Career program.
 * - trading: the routine that carries the trading rule book. Trading is the one area that stays
 *   while its routine is paused: a paused practice still opens for planning, no-trade days and
 *   its pause notice, and the sessions it recorded stay readable.
 */
export function areasInUse(state: State): AreasInUse {
  const routines = state.programs.flatMap((p) => p.routines.map((routine) => ({ routine, p })));
  const some = (test: (routine: Routine, group: string) => boolean) =>
    routines.some(({ routine, p }) => active(routine) && test(routine, p.group));
  return {
    study: some((r) => !!r.study),
    trading: !!tradingBook(state),
    money: some((r) => r.capture === 'money'),
    weight: some((r) => r.capture === 'weight'),
    timed: some((r) => !r.checklist),
    circuits: some((r) => !!circuitFor(state, r.id)),
    career: some((_, group) => group === 'Career'),
  };
}

/**
 * Whether Generate day has anything to do on `date`: a timed routine, a work commitment set in
 * Settings (a weekday scrum, say) that a checklist-only plan can still have, or a saved block that
 * regenerating would now remove (a Scrum whose start was cleared, which the block editor cannot
 * delete).
 */
export function canGenerateDay(state: State, date: string): boolean {
  if (areasInUse(state).timed || commitments(date, state.settings).length > 0) return true;
  const saved = state.days[date];
  if (!saved) return false;
  const regenerated = generateDay(
    date,
    state.settings,
    state.programs,
    saved,
    undefined,
    planKeep(state, date),
  );
  const kept = new Set(regenerated.blocks.map((b) => b.id));
  return saved.blocks.some((b) => !kept.has(b.id));
}

/**
 * Whether Replan has anything to move in `day` from `from`: a timed routine, or a flexible block
 * added by hand.
 */
export function canReplanDay(state: State, day: Day, from: number): boolean {
  return areasInUse(state).timed || movableBlocks(day, from).length > 0;
}

/**
 * The program a career or study suggestion belongs to: the first of `ids`, in that order, with an
 * active study routine or an active routine in a Career program. A suggestion never adds work to a
 * paused program, even while the area is on because of a routine somewhere else.
 */
export function suggestionProgram(state: State, ids: string[]): string | undefined {
  return ids.find((id) =>
    state.programs.some(
      (p) =>
        p.id === id && p.routines.some((r) => active(r) && (!!r.study || p.group === 'Career')),
    ),
  );
}

/** The id of the block a suggestion adds to `date` for one program. */
export function suggestionBlockId(date: string, programId: string): string {
  return `${date}:proposal:${programId}`;
}

/**
 * Whether `day` already holds the suggestion that may go to any of `ids`. A suggestion is added once
 * a day, even when pausing a program has since moved it to another one.
 */
export function hasSuggestion(day: Day, ids: string[]): boolean {
  const taken = new Set(ids.map((id) => suggestionBlockId(day.date, id)));
  return day.blocks.some((b) => taken.has(b.id));
}

/**
 * The study and career lines for Progress: only routines that are in use, so a paused study routine
 * does not show its calendar beside an active career routine, nor the reverse. The areas stay
 * independent.
 */
export function careerLinesInUse(state: State, today: string, days?: number): CareerLine[] {
  const on = new Set(state.programs.flatMap((p) => p.routines.filter(active).map((r) => r.id)));
  return careerProgress(state, today, days).filter((line) => on.has(line.routineId));
}
