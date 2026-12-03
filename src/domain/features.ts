import { circuitFor } from './intervals';
import type { Routine, State } from './model';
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
