import { withDay } from './data';
import {
  Block,
  LoggedSet,
  PlannedExercise,
  Routine,
  SessionExercise,
  State,
  WorkoutSession,
  WorkoutTemplate,
} from './model';
import { setStatus } from './planner';
import {
  exactWeight,
  fromGrams,
  toGrams,
  validateWorkoutSessions,
  validateWorkoutTemplates,
} from './records';

export function templateFor(state: State, routineId: string | null): WorkoutTemplate | undefined {
  return routineId ? state.workoutTemplates.find((t) => t.routineId === routineId) : undefined;
}

export function routineOf(state: State, routineId: string | null): Routine | undefined {
  return state.programs.flatMap((p) => p.routines).find((r) => r.id === routineId);
}

export function sessionFor(state: State, occurrenceId: string): WorkoutSession | undefined {
  return state.workoutSessions.find((s) => s.occurrenceId === occurrenceId);
}

/** Creates or replaces the plan for one routine. Recorded sessions keep their own snapshot. */
export function saveTemplate(state: State, template: WorkoutTemplate): State {
  if (!routineOf(state, template.routineId)) throw new Error('Choose an existing routine.');
  const clash = state.workoutTemplates.find(
    (t) => t.routineId === template.routineId && t.id !== template.id,
  );
  if (clash) throw new Error('This routine already has a workout plan.');
  const exists = state.workoutTemplates.some((t) => t.id === template.id);
  const workoutTemplates = exists
    ? state.workoutTemplates.map((t) => (t.id === template.id ? template : t))
    : [...state.workoutTemplates, template];
  validateWorkoutTemplates(workoutTemplates);
  return { ...state, workoutTemplates };
}

/** Turns a workout routine back into a plain objective. Logged sessions keep their own copy. */
export function removeTemplate(state: State, routineId: string): State {
  return {
    ...state,
    workoutTemplates: state.workoutTemplates.filter((t) => t.routineId !== routineId),
  };
}

/** "45 s", "5 min" or "2:30". */
function secondsText(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  if (seconds % 60 === 0) return `${seconds / 60} min`;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** "8 reps" or "8–10 reps". */
export function repsText(e: { repsMin: number; repsMax: number | null }): string {
  return e.repsMax && e.repsMax !== e.repsMin
    ? `${e.repsMin}–${e.repsMax} reps`
    : `${e.repsMin} reps`;
}

/**
 * "3 × 8–10 · 135 lb", or "3 × 8–10 · Bodyweight" for a load of 0. With an earlier session the
 * load is left out: the "Last" line and the prefilled sets already give it, so the card shows one
 * load, not three.
 */
export function planText(
  e: PlannedExercise | SessionExercise,
  { previous = false }: { previous?: boolean } = {},
): string {
  const plan = 'plan' in e ? e.plan : e;
  if (e.kind === 'time')
    return `${plan.sets} × ${plan.seconds ? secondsText(plan.seconds) : 'timed'}`;
  const reps = `${plan.sets} × ${repsText(plan).replace(' reps', '')}`;
  if (plan.load === null || previous) return reps;
  return `${reps} · ${plan.load === 0 ? 'Bodyweight' : `${plan.load} ${e.unit}`}`;
}

function snapshot(e: PlannedExercise): SessionExercise {
  const timed = e.kind === 'time';
  return {
    exerciseId: e.id,
    name: e.name,
    unit: e.unit,
    plan: {
      sets: e.sets,
      repsMin: e.repsMin,
      repsMax: e.repsMax,
      load: e.load,
      ...(timed && { seconds: e.seconds ?? null }),
    },
    sets: Array.from({ length: e.sets }, () =>
      timed
        ? { reps: null, load: null, done: false, seconds: null }
        : { reps: null, load: null, done: false },
    ),
    ...(timed && { kind: 'time' as const }),
  };
}

/**
 * Starts the session for a workout occurrence, or returns the state unchanged when one exists, so
 * reopening a workout resumes it. The plan is copied in: later template edits leave it alone.
 */
export function startSession(state: State, date: string, block: Block, now: string): State {
  if (sessionFor(state, block.id)) return state;
  const template = templateFor(state, block.routineId);
  if (!template) throw new Error('This workout has no plan yet. Add one in Programs.');
  const session: WorkoutSession = {
    id: `session:${block.id}`,
    templateId: template.id,
    routineId: template.routineId,
    occurrenceId: block.id,
    scheduledDate: block.movedFrom ?? date,
    date,
    startedAt: now,
    finishedAt: null,
    status: 'active',
    exercises: template.exercises.map(snapshot),
    note: '',
  };
  const workoutSessions = [...state.workoutSessions, session];
  validateWorkoutSessions(workoutSessions);
  return { ...state, workoutSessions };
}

/** Saves partial progress on an active session; a finished one changes only through Undo. */
export function saveSession(state: State, session: WorkoutSession): State {
  const current = state.workoutSessions.find((s) => s.id === session.id);
  if (!current) throw new Error('This workout session no longer exists.');
  if (current.status !== 'active' || session.status !== 'active')
    throw new Error('This workout is already finished. Undo it on Today to change it.');
  const workoutSessions = state.workoutSessions.map((s) => (s.id === session.id ? session : s));
  validateWorkoutSessions(workoutSessions);
  return { ...state, workoutSessions };
}

/** Sets that were actually performed. */
export function doneSets(session: WorkoutSession): number {
  return session.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);
}

/**
 * Finish Workout: the session becomes completed and the linked objective Done in one state
 * change, so one save commits both or neither. A session with no performed set is not a workout.
 */
export function finishSession(
  state: State,
  date: string,
  blockId: string,
  session: WorkoutSession,
  now: string,
): State {
  const day = state.days[date];
  const block = day?.blocks.find((b) => b.id === blockId);
  if (!day || !block || block.id !== session.occurrenceId)
    throw new Error('This workout is no longer on the plan.');
  if (doneSets(session) === 0) throw new Error('Log at least one set, or use Done without a log.');
  const finished: WorkoutSession = { ...session, status: 'completed', finishedAt: now, date };
  const workoutSessions = state.workoutSessions.map((s) => (s.id === session.id ? finished : s));
  if (!state.workoutSessions.some((s) => s.id === session.id))
    throw new Error('This workout session no longer exists.');
  validateWorkoutSessions(workoutSessions);
  const next = { ...state, workoutSessions };
  return block.status === 'done' ? next : withDay(next, setStatus(day, blockId, 'done', now));
}

/**
 * Undo on a workout objective: the objective returns to planned and a finished session reopens,
 * keeping every logged set, so finishing again never creates a second completion.
 */
export function undoWorkout(state: State, date: string, blockId: string): State {
  const day = state.days[date];
  if (!day) throw new Error('This workout is no longer on the plan.');
  const next = withDay(state, setStatus(day, blockId, 'planned'));
  return {
    ...next,
    workoutSessions: next.workoutSessions.map((s) =>
      s.occurrenceId === blockId && s.status === 'completed'
        ? { ...s, status: 'active', finishedAt: null }
        : s,
    ),
  };
}

/**
 * Completes the workout objective without a performance record. Allowed only while no set is
 * logged: once sets exist, Finish Workout keeps them with the objective, so recorded sets are
 * never left behind under a Done that claims no log.
 */
export function markDoneWithoutLog(
  state: State,
  date: string,
  blockId: string,
  now: string,
): State {
  const day = state.days[date];
  if (!day?.blocks.some((b) => b.id === blockId))
    throw new Error('This workout is no longer on the plan.');
  const session = sessionFor(state, blockId);
  const logged = session && session.status === 'active' ? doneSets(session) : 0;
  if (logged > 0)
    throw new Error(
      `You logged ${logged} set${logged === 1 ? '' : 's'}. Finish the workout to keep ${logged === 1 ? 'it' : 'them'} with this objective.`,
    );
  return withDay(state, setStatus(day, blockId, 'done', now));
}

/**
 * Sessions with logged sets that were never finished and are no longer in progress: their day has
 * passed, or their objective was recorded another way. Their sets are kept and never counted as a
 * completed workout.
 */
export function unfinishedSessions(state: State, today: string): WorkoutSession[] {
  return state.workoutSessions.filter((s) => {
    if (s.status !== 'active' || doneSets(s) === 0) return false;
    // Found by occurrence, wherever a shift has placed it.
    const day = Object.values(state.days).find((d) =>
      d.blocks.some((b) => b.id === s.occurrenceId),
    );
    const block = day?.blocks.find((b) => b.id === s.occurrenceId);
    return !day || day.date < today || !block || block.status !== 'planned';
  });
}

/**
 * Occurrences whose workout session has logged sets but is not finished. Generation, the Today
 * ensure and routine edits keep these blocks, so logged sets always stay reachable.
 */
export function loggedBlockIds(state: State): Set<string> {
  return new Set(
    state.workoutSessions
      .filter((s) => s.status === 'active' && doneSets(s) > 0)
      .map((s) => s.occurrenceId),
  );
}

/** The most recent completed performance of an exercise before this session. */
export function previousPerformance(
  state: State,
  exercise: { exerciseId: string; name: string; unit: SessionExercise['unit'] },
  before: Pick<WorkoutSession, 'id' | 'date' | 'startedAt'>,
): { date: string; sets: LoggedSet[]; unit: SessionExercise['unit'] } | null {
  const name = exercise.name.trim().toLowerCase();
  const earlier = state.workoutSessions
    .filter(
      (s) =>
        s.status === 'completed' &&
        s.id !== before.id &&
        (s.date < before.date || (s.date === before.date && s.finishedAt! < before.startedAt)),
    )
    .sort((a, b) => b.date.localeCompare(a.date) || b.finishedAt!.localeCompare(a.finishedAt!));
  for (const s of earlier) {
    // The same exercise (by plan ID, or by name from another plan) counts only in the same unit, so
    // pounds are never compared with, or suggested as, kilograms.
    const match =
      s.exercises.find((e) => e.exerciseId === exercise.exerciseId && e.unit === exercise.unit) ??
      s.exercises.find((e) => e.name.trim().toLowerCase() === name && e.unit === exercise.unit);
    const sets = match?.sets.filter((set) => set.done) ?? [];
    if (match && sets.length) return { date: s.date, sets, unit: match.unit };
  }
  return null;
}

/**
 * What a set shows and logs when nothing is typed: the same set last session, else the set above
 * in this session (what was typed or logged there, or its own suggestion), else the plan. A load
 * typed on set 1 therefore carries down, so each later set is one tap.
 */
export function setSuggestion(
  exercise: SessionExercise,
  previous: LoggedSet[] | undefined,
  index: number,
): { reps: number; load: number | null; seconds: number | null } {
  const before = previous?.[index] ?? previous?.at(-1);
  const set = index > 0 ? exercise.sets[index - 1] : undefined;
  const hint = set && setSuggestion(exercise, previous, index - 1);
  const above = set &&
    hint && {
      reps: set.reps ?? hint.reps,
      load: set.load ?? hint.load,
      seconds: set.seconds ?? hint.seconds,
    };
  return {
    reps: before?.reps ?? above?.reps ?? exercise.plan.repsMin,
    load: before?.load ?? above?.load ?? exercise.plan.load,
    seconds: before?.seconds ?? above?.seconds ?? exercise.plan.seconds ?? null,
  };
}

/** "135 lb × 8, 8, 7" when the load is constant, else "135 × 8, 140 × 6 lb". */
export function setsText(sets: LoggedSet[], unit: string): string {
  if (!sets.length) return '';
  // Timed sets read as their durations.
  if (sets.every((s) => s.reps === null && s.seconds != null))
    return sets.map((s) => secondsText(s.seconds!)).join(', ');
  const loads = new Set(sets.map((s) => s.load));
  if (loads.size === 1) {
    const load = sets[0].load;
    const reps = sets.map((s) => s.reps ?? 0).join(', ');
    if (load === null) return `${reps} reps`;
    return load === 0 ? `Bodyweight × ${reps}` : `${load} ${unit} × ${reps}`;
  }
  return `${sets.map((s) => `${s.load ?? 0} × ${s.reps ?? 0}`).join(', ')} ${unit}`;
}

/** Which kinds of record one set is. */
export type SetRecord = { heaviest: boolean; oneRepMax: boolean };

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** A set that can hold or beat a record: performed, with at least one rep of a real load. */
export const weighted = (set: LoggedSet): set is LoggedSet & { load: number; reps: number } =>
  set.done && !!set.load && !!set.reps;

/** Epley's estimate of a one-rep max, to the nearest 0.5 of the load's unit. */
function oneRepMax(load: number, reps: number): number {
  return Math.round(load * (1 + reps / 30) * 2) / 2;
}

/**
 * Every weighted set of one lift in these sessions: the same exercise by ID, or by name from another
 * plan, in either unit. `load` is read in the asking exercise's unit, unrounded; `set` and `unit` are
 * as logged. Every "heaviest" claim compares with these, so no two screens can disagree.
 */
export function liftSets(
  sessions: WorkoutSession[],
  exercise: Pick<SessionExercise, 'exerciseId' | 'name' | 'unit'>,
) {
  return sessions.flatMap((s) =>
    s.exercises
      .filter(
        (e) =>
          e.kind !== 'time' &&
          (e.exerciseId === exercise.exerciseId || sameName(e.name, exercise.name)),
      )
      .flatMap((e) =>
        e.sets.filter(weighted).map((set) => ({
          set,
          unit: e.unit,
          load: exactWeight(set.load, e.unit, exercise.unit),
          reps: set.reps,
        })),
      ),
  );
}

type Best = { load: number; oneRepMax: number };

/**
 * The best load and estimated one-rep max of an exercise in the sessions finished before this one,
 * in this session's unit; null when there is nothing to beat. An unfinished session never counts.
 */
function bestBefore(state: State, session: WorkoutSession, exercise: SessionExercise): Best | null {
  const earlier = state.workoutSessions.filter(
    (s) =>
      s.status === 'completed' &&
      s.id !== session.id &&
      s.date <= session.date &&
      !(s.date === session.date && session.finishedAt && s.finishedAt! >= session.finishedAt),
  );
  const found = liftSets(earlier, exercise);
  return found.length
    ? {
        load: Math.max(...found.map((b) => b.load)),
        oneRepMax: Math.max(...found.map((b) => oneRepMax(b.load, b.reps))),
      }
    : null;
}

/**
 * Whether a completed set beats the best before it for that exercise, across finished sessions:
 * the heaviest load, and the best estimated one-rep max. A tie is not a record, a bodyweight set
 * (load 0) never counts, and the first session of an exercise has nothing to beat. Loads logged in
 * the other unit are converted first.
 */
export function setRecord(
  state: State,
  sessionId: string,
  exerciseName: string,
  set: LoggedSet,
): SetRecord {
  const session = state.workoutSessions.find((s) => s.id === sessionId);
  const exercise = session?.exercises.find((e) => sameName(e.name, exerciseName));
  return session && exercise
    ? recordFor(state, session, exercise, set)
    : { heaviest: false, oneRepMax: false };
}

function recordFor(
  state: State,
  session: WorkoutSession,
  exercise: SessionExercise,
  set: LoggedSet,
): SetRecord {
  const none = { heaviest: false, oneRepMax: false };
  if (exercise.kind === 'time' || !weighted(set)) return none;
  const best = bestBefore(state, session, exercise);
  if (!best) return none;
  return {
    heaviest: set.load > best.load,
    oneRepMax: oneRepMax(set.load, set.reps) > best.oneRepMax,
  };
}

export type RecordKind = keyof SetRecord;

/**
 * The record a set just logged in this session is, if any: it must beat the finished sessions
 * (`setRecord`) and every other set of that lift already done that day, in this workout or another,
 * so repeating a record set is not a second record. A set that is both is the heaviest. The exercise
 * is found by its ID, since a plan may name one twice.
 */
export function liveRecord(
  state: State,
  sessionId: string,
  exerciseId: string,
  index: number,
): RecordKind | null {
  const session = state.workoutSessions.find((s) => s.id === sessionId);
  const exercise = session?.exercises.find((e) => e.exerciseId === exerciseId);
  const set = exercise?.sets[index];
  if (!session || !exercise || !set) return null;
  const record = recordFor(state, session, exercise, set);
  if (!record.heaviest && !record.oneRepMax) return null;
  // A record set is weighted, or `recordFor` would have refused it.
  const { load, reps } = set as { load: number; reps: number };
  // The whole day's sets: a workout left unfinished this morning was still lifted.
  const sameDay = state.workoutSessions.filter((s) => s.date === session.date);
  const others = liftSets(sameDay, exercise).filter((o) => o.set !== set);
  if (record.heaviest && others.every((o) => load > o.load)) return 'heaviest';
  const estimate = oneRepMax(load, reps);
  if (record.oneRepMax && others.every((o) => estimate > oneRepMax(o.load, o.reps)))
    return 'oneRepMax';
  return null;
}

/** "185 × 8", "Bodyweight × 12", "8 reps" with no load, or a timed set's duration. */
function targetText(
  set: { reps: number | null; load: number | null; seconds?: number | null },
  timed: boolean,
): string | null {
  if (timed) return set.seconds ? secondsText(set.seconds) : null;
  if (set.load === null) return `${set.reps ?? 0} reps`;
  return `${set.load === 0 ? 'Bodyweight' : set.load} × ${set.reps ?? 0}`;
}

/**
 * Last time and the target for the next open set: what was done at that set last session, and what
 * the set suggests now (`setSuggestion`, which one tap logs). Null with no earlier session, or once
 * every set is done.
 */
export function exerciseTarget(
  exercise: SessionExercise,
  previous: LoggedSet[] | undefined,
): { last: string; next: string } | null {
  const index = exercise.sets.findIndex((s) => !s.done);
  const before = previous?.[index] ?? previous?.at(-1);
  if (index < 0 || !before) return null;
  const timed = exercise.kind === 'time';
  const last = targetText(before, timed);
  const next = targetText(setSuggestion(exercise, previous, index), timed);
  return last && next ? { last, next } : null;
}

/**
 * The one line for a workout not yet done: its first exercise's target, "Bench press: try 185 × 8".
 * Null with no plan or no earlier session of that exercise.
 */
export function topTarget(state: State, date: string, block: Block): string | null {
  const session = sessionFor(state, block.id);
  const planned = templateFor(state, block.routineId)?.exercises[0];
  const exercise = session?.exercises[0] ?? (planned && snapshot(planned));
  if (!exercise) return null;
  return targetLine(state, exercise, session ?? { id: '', date, startedAt: '' });
}

/** "Bench press: try 185 × 8", from the exercise's last session before this point; null with none. */
function targetLine(
  state: State,
  exercise: SessionExercise,
  before: Pick<WorkoutSession, 'id' | 'date' | 'startedAt'>,
): string | null {
  const goal = exerciseTarget(exercise, previousPerformance(state, exercise, before)?.sets);
  return goal && `${exercise.name}: try ${goal.next}`;
}

export type WorkoutSummary = {
  title: string;
  sets: number;
  records: {
    exercise: string;
    kind: RecordKind;
    load: number;
    reps: number;
    unit: SessionExercise['unit'];
  }[];
  /**
   * Load × reps over every set, and the change in percent from the last finished session of the same
   * workout; null when nothing was lifted.
   */
  volume: { total: number; unit: SessionExercise['unit']; change: number | null } | null;
  /** The plan's first exercise, and what its first set will suggest next time. */
  next: string | null;
};

/** Everything lifted in a session, in grams × reps, so pounds and kilograms add up. */
function volumeGrams(session: WorkoutSession): number {
  return session.exercises.reduce(
    (total, e) =>
      total + e.sets.filter(weighted).reduce((n, s) => n + toGrams(s.load, e.unit) * s.reps, 0),
    0,
  );
}

/** What a finished workout amounted to. Derived from the records every time, never saved. */
export function workoutSummary(state: State, sessionId: string): WorkoutSummary | null {
  const session = state.workoutSessions.find((s) => s.id === sessionId);
  if (!session || session.status !== 'completed') return null;
  const title =
    state.workoutTemplates.find((t) => t.id === session.templateId)?.title ??
    routineOf(state, session.routineId)?.title ??
    'workout';

  const records: WorkoutSummary['records'] = [];
  // Blocks under one name are one lift here, whatever their units, so its record is named once.
  const names = new Set(session.exercises.map((e) => e.name.trim().toLowerCase()));
  for (const name of names) {
    const sets = session.exercises
      .filter((e) => e.kind !== 'time' && sameName(e.name, name))
      .flatMap((exercise) => exercise.sets.filter(weighted).map((set) => ({ exercise, set })));
    if (!sets.length) continue;
    type Lifted = (typeof sets)[number];
    /** An earlier set's load in the unit of the set challenging it, as the live record reads it. */
    const loadFor = (s: Lifted, other: Lifted) =>
      exactWeight(s.set.load, s.exercise.unit, other.exercise.unit);
    // Of the sets at the top load, the one with the most reps.
    const heaviest = sets.reduce((best, s) => {
      const bar = loadFor(best, s);
      return s.set.load > bar || (s.set.load === bar && s.set.reps > best.set.reps) ? s : best;
    });
    const strongest = sets.reduce((best, s) =>
      oneRepMax(s.set.load, s.set.reps) > oneRepMax(loadFor(best, s), best.set.reps) ? s : best,
    );
    const add = (kind: RecordKind, { exercise, set }: Lifted) =>
      records.push({
        exercise: exercise.name,
        kind,
        load: set.load,
        reps: set.reps,
        unit: exercise.unit,
      });
    const recordOf = (s: Lifted) => recordFor(state, session, s.exercise, s.set);
    const loadRecord = recordOf(heaviest).heaviest;
    if (loadRecord) add('heaviest', heaviest);
    // One set is named once: as the heaviest when it is both.
    if (recordOf(strongest).oneRepMax && !(loadRecord && strongest === heaviest))
      add('oneRepMax', strongest);
  }

  const lifted = volumeGrams(session);
  const unit = session.exercises.find((e) => e.sets.some(weighted))?.unit;
  const last = state.workoutSessions
    .filter(
      (s) =>
        s.status === 'completed' &&
        s.id !== session.id &&
        s.templateId === session.templateId &&
        (s.date < session.date || (s.date === session.date && s.finishedAt! < session.finishedAt!)),
    )
    .sort((a, b) => b.date.localeCompare(a.date) || b.finishedAt!.localeCompare(a.finishedAt!))[0];
  const earlier = last ? volumeGrams(last) : 0;

  // The next workout starts from the plan as it is now, not from today's swaps or what was left out.
  const planned = templateFor(state, session.routineId)?.exercises[0];

  return {
    title,
    sets: doneSets(session),
    records,
    volume:
      lifted > 0 && unit
        ? {
            total: Math.round(fromGrams(lifted, unit)),
            unit,
            change: earlier > 0 ? Math.round(((lifted - earlier) / earlier) * 100) : null,
          }
        : null,
    // A date after every session, so this one is part of the history the next workout reads.
    next: planned
      ? targetLine(state, snapshot(planned), { id: '', date: '9999-12-31', startedAt: '' })
      : null,
  };
}

/** Sessions completed in a date range (inclusive), by date. */
export function completedSessions(state: State, from: string, to: string): WorkoutSession[] {
  return state.workoutSessions
    .filter((s) => s.status === 'completed' && s.date >= from && s.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export type LibraryExercise = {
  id: string;
  name: string;
  unit: SessionExercise['unit'];
  kind?: 'time';
  /** Workouts whose plan uses this exercise. */
  workouts: string[];
};

/**
 * Every exercise in the user's plans, once per exercise ID. The same ID in two plans is one
 * exercise with one history (for example a movement done in two different workouts).
 */
export function exerciseLibrary(state: State): LibraryExercise[] {
  const found = new Map<string, LibraryExercise>();
  for (const t of state.workoutTemplates)
    for (const e of t.exercises) {
      const prior = found.get(e.id);
      found.set(e.id, {
        id: e.id,
        name: prior?.name ?? e.name,
        unit: e.unit,
        ...(e.kind && { kind: e.kind }),
        workouts: [...(prior?.workouts ?? []), t.title],
      });
    }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Replaces one exercise for this session only (a same-day substitution). The replacement uses its
 * own history; the original keeps its own. Allowed only before any set of it is logged. With
 * `alsoPlan`, the workout plan swaps the exercise too, for future sessions.
 */
export function substituteExercise(
  state: State,
  sessionId: string,
  index: number,
  replacement: { exerciseId: string; name: string; unit: SessionExercise['unit']; kind?: 'time' },
  alsoPlan: boolean,
  now: string,
): State {
  const session = state.workoutSessions.find((s) => s.id === sessionId);
  if (!session || session.status !== 'active')
    throw new Error('Only a workout in progress can swap an exercise.');
  const current = session.exercises[index];
  if (!current) throw new Error('This exercise is no longer in the workout.');
  if (current.sets.some((set) => set.done))
    throw new Error('Sets are already logged for this exercise. Undo them before swapping it.');
  const name = replacement.name.trim();
  if (!name) throw new Error('Name the exercise to do instead.');
  if (session.exercises.some((e, i) => i !== index && e.exerciseId === replacement.exerciseId))
    throw new Error('That exercise is already in this workout.');
  const timed = replacement.kind === 'time';
  const swapped: SessionExercise = {
    exerciseId: replacement.exerciseId,
    name,
    unit: replacement.unit,
    plan: {
      sets: current.plan.sets,
      repsMin: current.plan.repsMin,
      repsMax: current.plan.repsMax,
      // A target load belongs to the original exercise.
      load: null,
      ...(timed && { seconds: null }),
    },
    sets: current.sets.map(() =>
      timed
        ? { reps: null, load: null, done: false, seconds: null }
        : { reps: null, load: null, done: false },
    ),
    ...(timed && { kind: 'time' as const }),
  };
  // Swapping back to the planned exercise clears the substitution.
  const original = current.substitutedFor ?? { exerciseId: current.exerciseId, name: current.name };
  if (original.exerciseId !== replacement.exerciseId) swapped.substitutedFor = original;
  let next = saveSession(state, {
    ...session,
    exercises: session.exercises.map((e, i) => (i === index ? swapped : e)),
  });
  if (alsoPlan) {
    const template = next.workoutTemplates.find((t) => t.id === session.templateId);
    if (!template) throw new Error('This workout no longer has a plan.');
    if (
      template.exercises.some(
        (e) => e.id === replacement.exerciseId && e.id !== original.exerciseId,
      )
    )
      throw new Error('The plan already has that exercise.');
    next = saveTemplate(next, {
      ...template,
      updatedAt: now,
      exercises: template.exercises.map((e) => {
        if (e.id !== original.exerciseId) return e;
        // Same sets, rep target, rest and note; a new identity, and no target load of the old one.
        const planned: PlannedExercise = {
          id: replacement.exerciseId,
          name,
          sets: e.sets,
          repsMin: e.repsMin,
          repsMax: e.repsMax,
          load: null,
          unit: replacement.unit,
          restSeconds: e.restSeconds,
          note: e.note,
        };
        return timed ? { ...planned, kind: 'time', seconds: e.seconds ?? null } : planned;
      }),
    });
  }
  return next;
}
