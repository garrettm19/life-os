import { recordedDayMarks } from './focus-evidence';
import { clockText } from './intervals';
import { Routine, State, dateObject, daysBetween, shiftDate } from './model';
import { formatMoney } from './money';
import { monthOf } from './objectives';
import {
  ProgressRange,
  dateText,
  habitCounts,
  rangeWindow,
  readByStreak,
  studyDays,
} from './progress';
import { rotationProgram } from './rotation';
import { routineSummary } from './routines';
import { studyCalendar } from './study-calendar';
import { setsText } from './workouts';

// One routine's history: how it is going in a range and which days it was done or skipped. Done and
// due are `habitCounts`, the very figures the Progress habit bars show, so the page can never count
// differently; the calendar's marks are read from the same recorded days (`recordedDayMarks`) and,
// for a required study routine, from the study calendar. The marks are the saved statuses of the
// routine's occurrences, whatever its optional flag is now, so an edit never hides history (ADR 4);
// only done and due follow the habit bars' rule. Nothing here is stored or scored, and a day with
// nothing recorded is never a miss.

export type RoutineMark = 'done' | 'skipped';

export type RoutineHistory = {
  routineId: string;
  title: string;
  /** The program the routine is in. */
  program: string;
  /** When it is due, in words: "Checklist · Mo, We, Fr". */
  schedule: string;
  range: ProgressRange;
  done: number;
  due: number;
  /**
   * "Done on 18 of 22 days in the last 12 weeks"; "All 3 recorded days were skipped in the last 4
   * weeks" when every day it was recorded done or skipped in the range was skipped; or "Nothing
   * recorded in the last 12 weeks".
   */
  sentence: string;
  /** The latest day it was done, ever; null when it never was. */
  lastDone: string | null;
  /** "Last done Oct 20"; null when it never was. */
  lastDoneText: string | null;
  /** Done and skipped days, by date; every other day has no entry. */
  marks: ReadonlyMap<string, RoutineMark>;
  /** The months the calendar can show, oldest first: the first recorded month through today's. */
  months: string[];
  /** The last records the routine keeps, newest first; empty for a routine that keeps none. */
  recent: RecentRecord[];
};

function monthsBetween(first: string, last: string): string[] {
  const out = [first];
  let month = first;
  while (month < last) {
    const [y, m] = month.split('-').map(Number);
    month = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
    out.push(month);
  }
  return out;
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** Where the routine is recorded: its marks, and the first date anything was recorded for it. */
function markDays(
  state: State,
  routine: Routine,
  days: ReturnType<typeof studyDays>,
  today: string,
): { marks: Map<string, RoutineMark>; first: string | null } {
  const marks = new Map<string, RoutineMark>();
  let first: string | null = null;
  const seen = (date: string) => {
    if (first === null || date < first) first = date;
  };
  const earliest = Object.keys(state.days).sort()[0];
  if (!earliest || earliest > today) return { marks, first };
  if (readByStreak(days, routine)) {
    // The study streak's calendar, over every day on record; a missed or held day is no mark.
    const span = daysBetween(earliest, today) + 1;
    for (const day of studyCalendar(state, routine, today, span).days)
      if (day.mark === 'completed') marks.set(day.date, 'done');
    // Its first month is the first saved day it is on, not the first date it was scheduled: a
    // tracking start before the routine was ever on a day would open on empty months.
    for (const [date, day] of Object.entries(state.days))
      if (
        date <= today &&
        day.blocks.some(
          (b) =>
            b.routineId === routine.id || b.bundledSteps?.some((s) => s.routineId === routine.id),
        )
      )
        seen(date);
    return { marks, first };
  }
  recordedDayMarks(
    state,
    [routine],
    earliest,
    today,
    today,
    // Every saved occurrence, whatever the routine's optional flag is now: an edit never hides one.
    new Set([routine.id]),
    true,
    (_id, date, mark) => {
      seen(date);
      if (mark.status === 'done') marks.set(date, 'done');
      else if (mark.status === 'skipped') marks.set(date, 'skipped');
    },
  );
  return { marks, first };
}

/** One recent record of a routine, in words. */
export type RecentRecord = { id: string; date: string; dateText: string; text: string };

/** How many records the page lists. */
export const RECENT_RECORDS = 5;

/**
 * The routine's last records, newest first, for the routines that keep one: a strength workout, a
 * timed circuit, a study session, a duration activity, body weight and a money review. Written with
 * the helpers that already say them elsewhere. A trading review is left out, and a routine that
 * keeps nothing (a checklist) has none.
 */
export function recentRecords(state: State, routine: Routine, today: string): RecentRecord[] {
  type Entry = RecentRecord & { at: string };
  const entries: Entry[] = [];
  const add = (id: string, date: string, at: string, text: string) => {
    if (date <= today) entries.push({ id, date, dateText: dateText(date, today), text, at });
  };
  for (const s of state.workoutSessions) {
    if (s.routineId !== routine.id || s.status !== 'completed') continue;
    const lifts = s.exercises.flatMap((e) => {
      const sets = e.sets.filter((x) => x.done);
      return sets.length ? [`${e.name} ${setsText(sets, e.unit)}`] : [];
    });
    add(
      s.id,
      s.date,
      s.finishedAt ?? s.startedAt,
      lifts.length ? lifts.join(' · ') : 'Workout finished',
    );
  }
  for (const s of state.intervalSessions) {
    if (s.routineId !== routine.id) continue;
    // The planned length is time done only when no interval was skipped.
    const length = clockText(s.plannedSeconds);
    add(
      s.id,
      s.date,
      s.finishedAt,
      s.skipped.length
        ? `Circuit ${length} planned · ${plural(s.skipped.length, 'interval')} skipped`
        : `Circuit ${length}`,
    );
  }
  for (const a of state.activitySessions) {
    if (a.routineId !== routine.id) continue;
    if (a.study) {
      const done = a.study.stages.filter((x) => x.done).length;
      add(
        a.id,
        a.date,
        a.at,
        `Study ${a.minutes} min · ${done} of ${plural(a.study.stages.length, 'stage')}`,
      );
    } else add(a.id, a.date, a.at, `${a.activity} · ${a.minutes} min`);
  }
  // A weigh-in or money review names no routine, only the occurrence it was logged from: it is this
  // routine's when that occurrence is one of its blocks or bundled steps, whatever the routine records
  // now. One logged without an occurrence is no routine's, so two weigh-in routines never list each
  // other's records.
  const owned = new Set<string>();
  for (const day of Object.values(state.days))
    for (const b of day.blocks) {
      if (b.routineId === routine.id) owned.add(b.id);
      for (const step of b.bundledSteps ?? [])
        if (step.routineId === routine.id) owned.add(step.id);
    }
  const ours = (occurrenceId: string | null) => occurrenceId !== null && owned.has(occurrenceId);
  for (const m of state.measurements)
    if (m.kind === 'body-weight' && ours(m.occurrenceId))
      add(m.id, m.date, m.at, `${m.entered.value} ${m.entered.unit}`);
  for (const r of state.moneyReviews) {
    if (!ours(r.occurrenceId)) continue;
    const parts = (['debt', 'savings', 'cash'] as const).flatMap((field) =>
      r[field] === null
        ? []
        : [`${field[0].toUpperCase()}${field.slice(1)} ${formatMoney(r[field]!, r.currency)}`],
    );
    add(r.id, r.date, r.at, parts.length ? parts.join(' · ') : 'Check-in');
  }
  return entries
    .sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at))
    .slice(0, RECENT_RECORDS)
    .map((e) => ({ id: e.id, date: e.date, dateText: e.dateText, text: e.text }));
}

/** The routine's page for one range, or null when no routine has this ID. */
export function routineHistory(
  state: State,
  routineId: string,
  range: ProgressRange,
  today: string,
): RoutineHistory | null {
  const program = state.programs.find((p) => p.routines.some((r) => r.id === routineId));
  const routine = program?.routines.find((r) => r.id === routineId);
  if (!program || !routine) return null;
  dateObject(today);
  const window = rangeWindow(range, today);
  const days = studyDays(state, window);
  const { done, due } = habitCounts(state, window, days).get(routine.id)!;
  const { marks, first } = markDays(state, routine, days, today);
  let lastDone: string | null = null;
  for (const [date, mark] of marks)
    if (mark === 'done' && (!lastDone || date > lastDone)) lastDone = date;
  const thisMonth = monthOf(today);
  // Skips are excused from due, so a range of only skips is 0 of 0; say what was recorded instead.
  let skipped = 0;
  let doneDays = 0;
  recordedDayMarks(
    state,
    [routine],
    window.from,
    today,
    window.to,
    new Set([routine.id]),
    true,
    (_id, _date, mark) => {
      if (mark.status === 'skipped') skipped++;
      else if (mark.status === 'done') doneDays++;
    },
  );
  const within = window.words.within;
  return {
    routineId: routine.id,
    title: routine.title,
    program: program.title,
    schedule: routineSummary(routine, !!rotationProgram(state.programs, routine.id)),
    range,
    done,
    due,
    sentence: due
      ? `Done on ${done} of ${plural(due, 'day')} ${within}`
      : skipped && !doneDays
        ? skipped === 1
          ? `The only recorded day was skipped ${within}`
          : `All ${skipped} recorded days were skipped ${within}`
        : `Nothing recorded ${within}`,
    lastDone,
    lastDoneText: lastDone ? `Last done ${dateText(lastDone, today)}` : null,
    marks,
    recent: recentRecords(state, routine, today),
    months: monthsBetween(
      first && monthOf(first) < thisMonth ? monthOf(first) : thisMonth,
      thisMonth,
    ),
  };
}

/** One day of the routine's month calendar. */
export type HistoryDay = {
  date: string;
  mark: RoutineMark | null;
  today: boolean;
  /** After today: nothing can be recorded yet. */
  later: boolean;
};

/** Every day of a month ("2026-11") with the routine's mark on it. */
export function historyMonth(history: RoutineHistory, month: string, today: string): HistoryDay[] {
  const days: HistoryDay[] = [];
  for (let date = `${month}-01`; monthOf(date) === month; date = shiftDate(date, 1))
    days.push({
      date,
      mark: history.marks.get(date) ?? null,
      today: date === today,
      later: date > today,
    });
  return days;
}

/** "November 3, done": one VoiceOver label per day. A day with no mark is never called a miss. */
export function historyDayLabel(day: HistoryDay): string {
  const d = dateObject(day.date);
  const name = `${d.toLocaleDateString('en-US', { month: 'long' })} ${d.getDate()}`;
  const words =
    day.mark ?? (day.later ? 'still to come' : day.today ? 'today' : 'nothing recorded');
  return `${name}, ${day.today && day.mark ? `today, ${words}` : words}`;
}
