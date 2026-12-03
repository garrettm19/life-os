import { recordedDayMarks } from './focus-evidence';
import { Routine, State, dateObject, daysBetween, shiftDate } from './model';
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

// One routine's history: how it is going in a range and which days it was done or skipped. Done and
// due are `habitCounts`, the very figures the Progress habit bars show, so the page can never count
// differently; the calendar's marks are read from the same recorded days (`recordedDayMarks`) and,
// for a required study routine, from the study calendar. Nothing here is stored or scored, and a day
// with nothing recorded is never a miss.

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
  /** "Done on 18 of 22 days in the last 12 weeks", or "Nothing recorded in the last 12 weeks". */
  sentence: string;
  /** The latest day it was done, ever; null when it never was. */
  lastDone: string | null;
  /** "Last done Oct 20"; null when it never was. */
  lastDoneText: string | null;
  /** Done and skipped days, by date; every other day has no entry. */
  marks: ReadonlyMap<string, RoutineMark>;
  /** The months the calendar can show, oldest first: the first recorded month through today's. */
  months: string[];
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
    for (const day of studyCalendar(state, routine, today, span).days) {
      if (day.mark === 'before' || day.mark === 'none' || day.mark === 'open') continue;
      seen(day.date);
      if (day.mark === 'completed') marks.set(day.date, 'done');
    }
    return { marks, first };
  }
  recordedDayMarks(
    state,
    [routine],
    earliest,
    today,
    today,
    new Set(routine.optional ? [routine.id] : []),
    true,
    (_id, date, mark) => {
      seen(date);
      if (mark.status === 'done') marks.set(date, 'done');
      else if (mark.status === 'skipped') marks.set(date, 'skipped');
    },
  );
  return { marks, first };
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
  return {
    routineId: routine.id,
    title: routine.title,
    program: program.title,
    schedule: routineSummary(routine, !!rotationProgram(state.programs, routine.id)),
    range,
    done,
    due,
    sentence: due
      ? `Done on ${done} of ${plural(due, 'day')} ${window.words.within}`
      : `Nothing recorded ${window.words.within}`,
    lastDone,
    lastDoneText: lastDone ? `Last done ${dateText(lastDone, today)}` : null,
    marks,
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
