import { describe, expect, it } from '@jest/globals';
import { demoState } from '../demo';
import {
  PROGRESS_RANGES,
  ProgressRange,
  habitsCard,
  rangeWindow,
  readByStreak,
  studyDays,
} from '../progress';
import { historyDayLabel, historyMonth, routineHistory } from '../routine-history';
import { studyCalendar } from '../study-calendar';

const TODAY = '2026-11-11';
const state = demoState(TODAY);
const routines = state.programs.flatMap((p) => p.routines);
const RANGES = PROGRESS_RANGES.map((r) => r.value);

function history(id: string, range: ProgressRange = '12w') {
  const h = routineHistory(state, id, range, TODAY);
  if (!h) throw new Error(`no routine ${id}`);
  return h;
}

describe('routine history', () => {
  it('has the same done and due as the Progress habit bars for every routine and range', () => {
    expect(routines.length).toBeGreaterThan(5);
    let withRows = 0;
    for (const range of RANGES) {
      const window = rangeWindow(range, TODAY);
      const rows = habitsCard(state, window, studyDays(state, window)).rows;
      for (const routine of routines) {
        const row = rows.find((r) => r.routineId === routine.id);
        const h = history(routine.id, range);
        expect({ id: routine.id, range, done: h.done, due: h.due }).toEqual({
          id: routine.id,
          range,
          done: row?.done ?? 0,
          due: row?.due ?? 0,
        });
        if (row) withRows++;
      }
    }
    expect(withRows).toBeGreaterThan(10);
  });

  it('says the habit bar sentence, or that nothing was recorded', () => {
    const window = rangeWindow('12w', TODAY);
    const row = habitsCard(state, window, studyDays(state, window)).rows[0];
    const h = history(row.routineId);
    expect(h.sentence).toBe(
      `Done on ${row.done} of ${row.due} ${row.due === 1 ? 'day' : 'days'} in the last 12 weeks`,
    );
    const quiet = { ...state, days: {} };
    const none = routineHistory(quiet, row.routineId, '4w', TODAY)!;
    expect(none.sentence).toBe('Nothing recorded in the last 4 weeks');
    expect(none.lastDoneText).toBeNull();
    expect(none.marks.size).toBe(0);
    expect(none.months).toEqual(['2026-11']);
  });

  it('has no page for an unknown routine', () => {
    expect(routineHistory(state, 'nope', '4w', TODAY)).toBeNull();
  });

  it('marks done and skipped days, and says when it was last done', () => {
    // The first routine that was both done and skipped somewhere in the demo.
    const found = routines
      .map((r) => history(r.id, '1y'))
      .find(
        (h) => [...h.marks.values()].includes('skipped') && [...h.marks.values()].includes('done'),
      );
    expect(found).toBeDefined();
    const h = found!;
    const done = [...h.marks].filter(([, m]) => m === 'done').map(([d]) => d);
    expect(h.lastDone).toBe(done.sort().at(-1));
    expect(h.lastDoneText).toMatch(/^Last done [A-Z][a-z]{2} \d{1,2}/);
    const month = h.months.at(-1)!;
    const days = historyMonth(h, month, TODAY);
    expect(days[0].date).toBe(`${month}-01`);
    expect(days.every((d) => d.later === d.date > TODAY)).toBe(true);
    const skipped = [...h.marks].find(([, m]) => m === 'skipped')!;
    const label = historyDayLabel({
      date: skipped[0],
      mark: 'skipped',
      today: false,
      later: false,
    });
    expect(label).toMatch(/^[A-Z][a-z]+ \d{1,2}, skipped$/);
  });

  it('counts the marks in a range the way it counts done and due', () => {
    for (const routine of routines) {
      const h = history(routine.id, '1y');
      const from = rangeWindow('1y', TODAY).from;
      const doneMarks = [...h.marks].filter(([d, m]) => m === 'done' && d >= from).length;
      // Every counted done day is a mark; study routines read by the streak calendar agree too.
      expect(doneMarks).toBe(h.done);
    }
  });

  it('starts the calendar at the first month the routine was recorded', () => {
    for (const routine of routines) {
      const h = history(routine.id, '1y');
      expect(h.months.at(-1)).toBe('2026-11');
      const first = [...h.marks.keys()].sort()[0];
      if (first) expect(h.months[0] <= first.slice(0, 7)).toBe(true);
      expect(h.months).toEqual([...h.months].sort());
    }
  });

  it('labels an unmarked day neutrally, never as a miss', () => {
    const plain = { date: '2026-11-03', mark: null, today: false, later: false } as const;
    expect(historyDayLabel(plain)).toBe('November 3, nothing recorded');
    expect(historyDayLabel({ ...plain, mark: 'done' })).toBe('November 3, done');
    expect(historyDayLabel({ ...plain, date: '2026-11-11', today: true })).toBe(
      'November 11, today',
    );
    expect(historyDayLabel({ ...plain, date: '2026-11-20', later: true })).toBe(
      'November 20, still to come',
    );
  });

  it('never changes the saved state', () => {
    const before = JSON.stringify(state);
    for (const routine of routines) history(routine.id, '1y');
    expect(JSON.stringify(state)).toBe(before);
  });

  it('reads the schedule and program in words', () => {
    const h = history(routines[0].id);
    expect(h.title).toBe(routines[0].title);
    expect(h.program).toBe(state.programs.find((p) => p.routines.includes(routines[0]))!.title);
    expect(h.schedule.length).toBeGreaterThan(0);
  });
});

describe('recent records', () => {
  const recent = (id: string) => history(id, '4w').recent;
  const idsOf = (ids: (string | null)[]) => [...new Set(ids.filter((i): i is string => !!i))];

  it('lists at most the last 5, newest first, none after today', () => {
    let listed = 0;
    for (const routine of routines) {
      const records = recent(routine.id);
      expect(records.length).toBeLessThanOrEqual(5);
      expect(records.map((r) => r.date)).toEqual([...records.map((r) => r.date)].sort().reverse());
      expect(records.every((r) => r.date <= TODAY && r.text.length > 0)).toBe(true);
      if (records.length) listed++;
    }
    expect(listed).toBeGreaterThan(4);
  });

  it('reads a strength workout by its date and a lift it finished', () => {
    const [id] = idsOf(state.workoutSessions.map((s) => s.routineId));
    const sessions = state.workoutSessions
      .filter((s) => s.routineId === id && s.status === 'completed')
      .sort((a, b) => b.date.localeCompare(a.date));
    const records = recent(id);
    expect(records[0].date).toBe(sessions[0].date);
    const lift = sessions[0].exercises.find((e) => e.sets.some((x) => x.done))!;
    expect(records[0].text).toContain(lift.name);
    expect(records[0].dateText).toMatch(/^[A-Z][a-z]{2} \d{1,2}$/);
  });

  it('has records for a circuit, a study session, an activity, a weigh-in and a money review', () => {
    const kinds = {
      circuit: idsOf(state.intervalSessions.map((s) => s.routineId)),
      study: idsOf(state.activitySessions.filter((a) => a.study).map((a) => a.routineId)),
      activity: idsOf(state.activitySessions.filter((a) => !a.study).map((a) => a.routineId)),
      weight: routines.filter((r) => r.capture === 'weight').map((r) => r.id),
      money: routines.filter((r) => r.capture === 'money').map((r) => r.id),
    };
    for (const [kind, ids] of Object.entries(kinds)) {
      expect({ kind, found: ids.length > 0 }).toEqual({ kind, found: true });
      const records = ids.flatMap((id) => recent(id));
      expect({ kind, found: records.length > 0 }).toEqual({ kind, found: true });
    }
    const study = recent(kinds.study[0])[0].text;
    expect(study).toMatch(/^Study \d+ min · \d+ of \d+ stages?$/);
    expect(recent(kinds.circuit[0])[0].text).toMatch(/^Circuit \d+:\d{2}/);
    expect(recent(kinds.activity[0])[0].text).toMatch(/ · \d+ min$/);
    expect(recent(kinds.weight[0])[0].text).toMatch(/^\d+(\.\d+)? (lb|kg)$/);
    expect(recent(kinds.money[0])[0].text).toMatch(/\$|USD|\d/);
  });

  it('leaves trading reviews out and gives a checklist none', () => {
    const rules = routines.filter((r) => r.capture === 'rules');
    expect(state.ruleReviews.length + Object.keys(state.tradingSessions).length).toBeGreaterThan(0);
    for (const r of rules) expect(recent(r.id)).toEqual([]);
    const checklist = routines.find((r) => r.checklist && !r.capture && !r.study)!;
    expect(recent(checklist.id)).toEqual([]);
  });

  it('keeps only the five newest of many', () => {
    const [id] = idsOf(state.workoutSessions.map((s) => s.routineId));
    const sessions = state.workoutSessions.filter(
      (s) => s.routineId === id && s.status === 'completed',
    );
    const records = recent(id);
    expect(records.length).toBe(Math.min(5, sessions.length));
    expect(new Set(records.map((r) => r.id)).size).toBe(records.length);
  });
});

describe('recent records of two routines that record the same kind', () => {
  // Two weigh-in routines (and two money routines): each page lists the records logged from its own
  // occurrences, and a record logged without a routine is on neither.
  function twoOf(capture: 'weight' | 'money') {
    const s = structuredClone(state);
    const program = s.programs.find((p) => p.routines.some((r) => r.capture === capture))!;
    const first = program.routines.find((r) => r.capture === capture)!;
    const second = { ...first, id: `${first.id}-second`, title: `${first.title} again` };
    program.routines.push(second);
    const date = '2026-11-11';
    const day = s.days[date];
    const template = day.blocks[0];
    const block = (id: string, routineId: string) => ({
      ...template,
      id,
      routineId,
      programId: program.id,
      title: id,
      status: 'done' as const,
    });
    day.blocks.push(block('block-first', first.id), block('block-second', second.id));
    return { s, first, second, date };
  }
  const ids = (s: typeof state, id: string) =>
    routineHistory(s, id, '4w', TODAY)!.recent.map((r) => r.id);

  it('lists each weigh-in on its own routine only', () => {
    const { s, first, second, date } = twoOf('weight');
    const weighIn = (id: string, occurrenceId: string | null, minute: number) => ({
      ...s.measurements[0],
      id,
      date,
      at: `${date}T23:${minute}:00.000Z`,
      occurrenceId,
    });
    s.measurements.push(
      weighIn('w-first', 'block-first', 10),
      weighIn('w-second', 'block-second', 20),
      weighIn('w-loose', null, 30),
    );
    expect(ids(s, second.id)).toEqual(['w-second']);
    const own = ids(s, first.id);
    expect(own[0]).toBe('w-first');
    expect(own).not.toContain('w-second');
    expect(own).not.toContain('w-loose');
  });

  it('lists each money review on its own routine only', () => {
    const { s, first, second, date } = twoOf('money');
    const review = (id: string, occurrenceId: string | null, minute: number) => ({
      ...s.moneyReviews[0],
      id,
      date,
      at: `${date}T23:${minute}:00.000Z`,
      occurrenceId,
    });
    s.moneyReviews.push(
      review('m-first', 'block-first', 10),
      review('m-second', 'block-second', 20),
      review('m-loose', null, 30),
    );
    expect(ids(s, second.id)).toEqual(['m-second']);
    const own = ids(s, first.id);
    expect(own[0]).toBe('m-first');
    expect(own).not.toContain('m-second');
    expect(own).not.toContain('m-loose');
  });
});

describe('a required study routine', () => {
  it('starts its calendar at the first saved day it is on, keeping the study calendar marks', () => {
    const window = rangeWindow('1y', TODAY);
    const study = routines.find((r) => readByStreak(studyDays(state, window), r))!;
    expect(study).toBeDefined();
    const s = structuredClone(state);
    const routine = s.programs.flatMap((p) => p.routines).find((r) => r.id === study.id)!;
    // Tracked since July, with a saved July day it is not on (protected, so the streak holds).
    routine.study = { ...routine.study!, trackFrom: '2026-07-01' };
    s.days['2026-07-06'] = {
      date: '2026-07-06',
      blocks: [],
      revisions: [],
      protection: {
        reason: 'travel',
        at: '2026-07-06T12:00:00.000Z',
      },
    };
    const firstOn = Object.keys(s.days)
      .filter((date) => s.days[date].blocks.some((b) => b.routineId === study.id))
      .sort()[0];
    const h = routineHistory(s, study.id, '1y', TODAY)!;
    expect(h.months[0]).toBe(firstOn.slice(0, 7));
    expect(h.months[0] > '2026-07').toBe(true);
    // Every mark is the study calendar's completed day, and every completed day is marked.
    const completed = studyCalendar(s, routine, TODAY, 200)
      .days.filter((d) => d.mark === 'completed')
      .map((d) => d.date);
    expect([...h.marks.keys()].sort()).toEqual(completed);
    expect([...h.marks.values()].every((m) => m === 'done')).toBe(true);
  });
});

describe('a routine made required after it was optional', () => {
  // Edits never hide history (ADR 4): the marks are the saved statuses of its occurrences, whatever
  // the routine's optional flag is now. Only done and due follow the habit bars' rule.
  it('keeps its earlier months, marks and Last done', () => {
    const s = structuredClone(state);
    const routine = s.programs.flatMap((p) => p.routines).find((r) => r.id === 'demo-weigh-in')!;
    expect(routine.optional).toBe(true);
    const dates = Object.keys(s.days)
      .filter((d) => d < TODAY && s.days[d].blocks.some((b) => b.routineId === routine.id))
      .sort();
    const [skippedOn, doneOn] = [dates[0], dates.at(-1)!];
    for (const [date, status] of [
      [skippedOn, 'skipped'],
      [doneOn, 'done'],
    ] as const) {
      const block = s.days[date].blocks.find((b) => b.routineId === routine.id)!;
      block.optional = true;
      block.status = status;
    }
    const before = routineHistory(s, routine.id, '1y', TODAY)!;
    expect(before.marks.get(skippedOn)).toBe('skipped');
    expect(before.marks.get(doneOn)).toBe('done');
    expect(before.lastDone).toBe(doneOn);
    expect(before.months[0]).toBe(skippedOn.slice(0, 7));

    routine.optional = false;
    const after = routineHistory(s, routine.id, '1y', TODAY)!;
    expect([...after.marks].sort()).toEqual([...before.marks].sort());
    expect(after.months).toEqual(before.months);
    expect(after.lastDone).toBe(before.lastDone);
    expect(after.lastDoneText).toBe(before.lastDoneText);
  });
});

describe('a routine whose recording type changed', () => {
  // Weigh-ins and money reviews belong to a routine by their saved occurrence links, as workouts,
  // circuits and activities do by theirs, not by what the routine records now.
  it.each(['weight', 'money'] as const)(
    'still lists its old %s records as a checklist',
    (capture) => {
      const s = structuredClone(state);
      const routine = s.programs.flatMap((p) => p.routines).find((r) => r.capture === capture)!;
      const before = routineHistory(s, routine.id, '4w', TODAY)!.recent;
      expect(before.length).toBeGreaterThan(0);
      delete routine.capture;
      expect(routineHistory(s, routine.id, '4w', TODAY)!.recent).toEqual(before);
    },
  );
});

describe('a range where every recorded day was skipped', () => {
  // Skips are excused like Day Cleared, so done and due are 0 of 0; the sentence still says what was
  // recorded, in neutral words, instead of "Nothing recorded".
  function skippedOnly(count: number) {
    const s = structuredClone(state);
    const id = 'demo-mobility';
    const window = rangeWindow('4w', TODAY);
    let kept = 0;
    for (const date of Object.keys(s.days).sort().reverse()) {
      if (date < window.from || date > TODAY) continue;
      const day = s.days[date];
      const keep = date < TODAY && kept < count && day.blocks.some((b) => b.routineId === id);
      day.blocks = day.blocks.filter((b) => b.routineId !== id || keep);
      if (keep) {
        kept++;
        for (const b of day.blocks) if (b.routineId === id) b.status = 'skipped';
      }
    }
    expect(kept).toBe(count);
    const row = habitsCard(s, window, studyDays(s, window)).rows.find((r) => r.routineId === id);
    const h = routineHistory(s, id, '4w', TODAY)!;
    expect({ done: h.done, due: h.due }).toEqual({ done: row?.done ?? 0, due: row?.due ?? 0 });
    expect({ done: h.done, due: h.due }).toEqual({ done: 0, due: 0 });
    return h.sentence;
  }

  it('says all of them were skipped', () => {
    expect(skippedOnly(3)).toBe('All 3 recorded days were skipped in the last 4 weeks');
  });

  it('says the only one was skipped', () => {
    expect(skippedOnly(1)).toBe('The only recorded day was skipped in the last 4 weeks');
  });
});

describe('a circuit in recent records', () => {
  // The planned length is never presented as time done: it says "planned" when an interval was
  // skipped, and the full time only when none was.
  function circuitText(skipped: string[]) {
    const s = structuredClone(state);
    const template = s.intervalSessions[0];
    s.intervalSessions.push({
      ...template,
      id: 'interval-newest',
      occurrenceId: null,
      date: TODAY,
      startedAt: `${TODAY}T23:45:00.000Z`,
      finishedAt: `${TODAY}T23:59:00.000Z`,
      plannedSeconds: 840,
      skipped,
    });
    const recent = routineHistory(s, template.routineId, '4w', TODAY)!.recent;
    expect(recent[0].id).toBe('interval-newest');
    return recent[0].text;
  }

  it('labels its length as planned when intervals were skipped', () => {
    expect(circuitText(['a', 'b'])).toBe('Circuit 14:00 planned · 2 intervals skipped');
    expect(circuitText(['a'])).toBe('Circuit 14:00 planned · 1 interval skipped');
  });

  it('shows the full time when none was skipped', () => {
    expect(circuitText([])).toBe('Circuit 14:00');
  });
});
