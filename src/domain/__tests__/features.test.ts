import { describe, expect, it } from '@jest/globals';
import {
  areasInUse,
  canGenerateDay,
  canReplanDay,
  careerLinesInUse,
  hasSuggestion,
  suggestionBlockId,
  suggestionProgram,
  type Area,
} from '../features';
import { demoState } from '../demo';
import { focusEvidence } from '../focus-evidence';
import { newCircuit } from '../intervals';
import { generateDay } from '../planner';
import { Program, Routine, State, emptyState } from '../model';
import { rangeWindow, studyDays } from '../progress';
import { defaultTradingProfile } from '../trading';

const NOW = new Date(2026, 10, 9, 12).toISOString();
const AREAS: Area[] = ['study', 'trading', 'money', 'weight', 'timed', 'circuits', 'career'];

function routine(id: string, extra: Partial<Routine> = {}): Routine {
  return {
    id,
    title: id,
    duration: null,
    weekdays: [1, 2, 3, 4, 5],
    preferredStart: null,
    enabled: true,
    fixed: false,
    steps: [],
    bundledInto: null,
    checklist: true,
    ...extra,
  };
}

function withRoutine(extra: Partial<Routine>, group = 'Daily', base = emptyState()): State {
  const program: Program = {
    id: 'p',
    title: 'Program',
    group,
    goalIds: [],
    routines: [routine('r', extra)],
  };
  return { ...base, programs: [...base.programs, program] };
}

function onlyOn(state: State): Area[] {
  const on = areasInUse(state);
  return AREAS.filter((area) => on[area]);
}

describe('areasInUse', () => {
  it('has no optional area for habits and a strength rotation alone', () => {
    const state = withRoutine({});
    state.programs.push({
      id: 'strength',
      title: 'Strength',
      group: 'Training',
      goalIds: [],
      routines: [routine('upper'), routine('lower')],
      rotation: { order: ['upper', 'lower'], restDays: [0, 6], startWith: null },
    });
    expect(onlyOn(state)).toEqual([]);
    expect(onlyOn(emptyState())).toEqual([]);
  });

  it('turns study on for a study routine', () => {
    const state = withRoutine({
      study: { stages: [], at: null, reminders: { start: false, evening: null, stageEnd: false } },
    });
    expect(onlyOn(state)).toEqual(['study']);
  });

  it('turns money and weight on for the routines that record them', () => {
    expect(onlyOn(withRoutine({ capture: 'money' }))).toEqual(['money']);
    expect(onlyOn(withRoutine({ capture: 'weight' }))).toEqual(['weight']);
  });

  it('turns timed blocks on for a routine on the clock, not for a checklist item', () => {
    expect(onlyOn(withRoutine({ checklist: false, duration: 30 }))).toEqual(['timed']);
    expect(onlyOn(withRoutine({ checklist: true }))).toEqual([]);
  });

  it('turns circuits on for a routine with a circuit', () => {
    const state = withRoutine({});
    state.intervalRoutines = [newCircuit('r', 'Circuit', { prepSeconds: 5, steps: [] }, 'c', NOW)];
    expect(onlyOn(state)).toEqual(['circuits']);
  });

  it('turns career on for a routine in the Career program', () => {
    expect(onlyOn(withRoutine({}, 'Career'))).toEqual(['career']);
  });

  it('turns trading on for the routine that carries the trading rule book', () => {
    const state = withRoutine({ capture: 'rules' });
    state.ruleBooks = [
      {
        id: 'book',
        routineId: 'r',
        title: 'Rules',
        checkpoints: [],
        rules: [],
        updatedAt: NOW,
        trading: defaultTradingProfile('2026-11-01'),
      },
    ];
    expect(onlyOn(state)).toEqual(['trading']);
    // A rule book that is not the trading process is not trading.
    state.ruleBooks = [{ ...state.ruleBooks[0], trading: undefined }];
    expect(onlyOn(state)).toEqual([]);
  });

  it('does not count a paused routine', () => {
    const paused = (extra: Partial<Routine>, group?: string) =>
      onlyOn(withRoutine({ ...extra, enabled: false }, group));
    expect(
      paused({
        study: {
          stages: [],
          at: null,
          reminders: { start: false, evening: null, stageEnd: false },
        },
      }),
    ).toEqual([]);
    expect(paused({ capture: 'money' })).toEqual([]);
    expect(paused({ capture: 'weight' })).toEqual([]);
    expect(paused({ checklist: false, duration: 30 })).toEqual([]);
    expect(paused({}, 'Career')).toEqual([]);
    const circuit = withRoutine({ enabled: false });
    circuit.intervalRoutines = [newCircuit('r', 'C', { prepSeconds: 5, steps: [] }, 'c', NOW)];
    expect(onlyOn(circuit)).toEqual([]);
  });

  it('does not count a step bundled inside another routine', () => {
    expect(onlyOn(withRoutine({ capture: 'weight', bundledInto: 'parent' }))).toEqual([]);
  });

  it('brings an area back as soon as a routine uses it', () => {
    const before = withRoutine({});
    expect(areasInUse(before).study).toBe(false);
    const after = withRoutine({
      study: { stages: [], at: null, reminders: { start: false, evening: null, stageEnd: false } },
    });
    expect(areasInUse(after).study).toBe(true);
  });

  it('has every area on in the demo that a routine of the demo uses', () => {
    const on = areasInUse(demoState('2026-11-09'));
    for (const area of AREAS.filter((a) => a !== 'timed')) {
      expect([area, on[area]]).toEqual([area, true]);
    }
  });

  it('has no timed block in the demo: every demo routine is a checklist item', () => {
    // Generate day and Replan place routines on the clock. The demo has none to place, so they
    // follow the rule and stay hidden there; the rule is not bent to show them.
    expect(areasInUse(demoState('2026-11-09')).timed).toBe(false);
  });

  describe('planning controls', () => {
    const SETTINGS = {
      ...emptyState().settings,
      scrumStart: 9 * 60 + 30,
      scrumDuration: 15,
    };
    const WEDNESDAY = '2026-11-11';
    const SUNDAY = '2026-11-15';
    const flexible = {
      id: 'b',
      title: 'Errand',
      start: null,
      duration: 30,
      fixed: false,
      routineId: null,
      programId: null,
      status: 'planned' as const,
      actualAt: null,
      steps: [],
      reason: null,
    };

    it('offers neither action to a checklist-only plan with nothing to place', () => {
      const state = withRoutine({});
      expect(canGenerateDay(state, WEDNESDAY)).toBe(false);
      expect(canReplanDay(state, { date: WEDNESDAY, blocks: [], revisions: [] }, 0)).toBe(false);
    });

    it('offers Generate day for a configured commitment even with no timed routine', () => {
      const state = { ...withRoutine({}), settings: SETTINGS };
      expect(canGenerateDay(state, WEDNESDAY)).toBe(true);
      // The weekday scrum is not on a Sunday.
      expect(canGenerateDay(state, SUNDAY)).toBe(false);
    });

    it('keeps Generate day while it would remove an obsolete commitment', () => {
      const configured = { ...withRoutine({}), settings: SETTINGS };
      const generated = generateDay(WEDNESDAY, SETTINGS, configured.programs);
      expect(generated.blocks.some((b) => b.id === `${WEDNESDAY}:scrum`)).toBe(true);
      // The Scrum start is cleared in Settings; the saved block is still on the day.
      const cleared = {
        ...configured,
        settings: { ...SETTINGS, scrumStart: null },
        days: { [WEDNESDAY]: generated },
      };
      expect(canGenerateDay(cleared, WEDNESDAY)).toBe(true);
      // Once regenerated nothing is left to remove, so the action goes away again.
      const regenerated = generateDay(WEDNESDAY, cleared.settings, cleared.programs, generated);
      expect(canGenerateDay({ ...cleared, days: { [WEDNESDAY]: regenerated } }, WEDNESDAY)).toBe(
        false,
      );
    });

    it('offers Replan for a flexible block added by hand', () => {
      const state = withRoutine({});
      const day = { date: WEDNESDAY, blocks: [flexible], revisions: [] };
      expect(canReplanDay(state, day, 0)).toBe(true);
      // Nothing left to move once its time has passed.
      expect(canReplanDay(state, { ...day, blocks: [{ ...flexible, start: 100 }] }, 600)).toBe(
        false,
      );
    });

    it('offers both for a plan with a timed routine', () => {
      const state = withRoutine({ checklist: false, duration: 30 });
      expect(canGenerateDay(state, WEDNESDAY)).toBe(true);
      expect(canReplanDay(state, { date: WEDNESDAY, blocks: [], revisions: [] }, 0)).toBe(true);
    });
  });

  it('leaves money and weight records out of focus evidence for an area not in use', () => {
    const state = demoState('2026-11-09');
    const labels = (evidence: 'money' | 'training', on: boolean) =>
      focusEvidence(
        state,
        {
          id: 'f',
          title: 'Focus',
          goalId: null,
          outcome: '',
          evidence,
          routineIds: [],
          leadRoutineId: null,
          cue: '',
          baseline: '',
          target: '',
          startDate: '2026-10-01',
          reviewDate: '2027-01-01',
          status: 'active',
          endedAt: null,
          createdAt: NOW,
          updatedAt: NOW,
        },
        '2026-11-09',
        undefined,
        undefined,
        { money: on, weight: on },
      ).map((line) => line.label);
    expect(labels('money', true)).toEqual(['Debt', 'Savings']);
    expect(labels('money', false)).toEqual([]);
    expect(labels('training', true)).toContain('Body weight');
    expect(labels('training', false)).not.toContain('Body weight');
    expect(labels('training', false)).toContain('Workouts finished');
  });

  describe('careerLinesInUse', () => {
    const STUDY = {
      stages: [],
      at: null,
      reminders: { start: false, evening: null, stageEnd: false },
    };
    const TODAY = '2026-11-09';
    function both(studyOn: boolean, careerOn: boolean): State {
      const state = emptyState();
      state.programs = [
        {
          id: 'learn',
          title: 'Learn',
          group: 'Daily',
          goalIds: [],
          routines: [routine('study', { study: STUDY, enabled: studyOn })],
        },
        {
          id: 'jobs',
          title: 'Jobs',
          group: 'Career',
          goalIds: [],
          routines: [routine('apply', { enabled: careerOn })],
        },
      ];
      return state;
    }
    const ids = (state: State) => careerLinesInUse(state, TODAY, 7).map((l) => l.routineId);

    it('lists each area on its own', () => {
      expect(ids(both(true, true))).toEqual(['study', 'apply']);
      expect(ids(both(true, false))).toEqual(['study']);
      expect(ids(both(false, true))).toEqual(['apply']);
      expect(ids(both(false, false))).toEqual([]);
    });
  });

  describe('suggestionProgram', () => {
    const IDS = ['career-pipeline', 'study'];
    const STUDY = {
      stages: [],
      at: null,
      reminders: { start: false, evening: null, stageEnd: false },
    };
    function plan(career: Partial<Routine>, study: Partial<Routine>): State {
      const state = emptyState();
      state.programs = [
        {
          id: 'study',
          title: 'Study',
          group: 'Daily',
          goalIds: [],
          routines: [routine('learn', { study: STUDY, ...study })],
        },
        {
          id: 'career-pipeline',
          title: 'Pipeline',
          group: 'Career',
          goalIds: [],
          routines: [routine('apply', career)],
        },
      ];
      return state;
    }

    it('takes the career program while its routine is active, in the order asked', () => {
      expect(suggestionProgram(plan({}, {}), IDS)).toBe('career-pipeline');
    });

    it('falls back to the active study program when the career one is paused', () => {
      expect(suggestionProgram(plan({ enabled: false }, {}), IDS)).toBe('study');
      expect(suggestionProgram(plan({ bundledInto: 'learn' }, {}), IDS)).toBe('study');
    });

    it('offers none when neither is active', () => {
      const state = plan({ enabled: false }, { enabled: false });
      expect(suggestionProgram(state, IDS)).toBeUndefined();
    });

    it('does not take a program whose active routines are neither study nor career', () => {
      const state = plan({ enabled: false }, { study: undefined });
      expect(suggestionProgram(state, IDS)).toBeUndefined();
    });
  });

  it('finds a suggestion already on the day under any of its programs', () => {
    const date = '2026-11-09';
    const block = {
      id: suggestionBlockId(date, 'career-pipeline'),
      title: 'Review one target role',
      start: null,
      duration: 30,
      fixed: false,
      routineId: null,
      programId: 'career-pipeline',
      status: 'planned' as const,
      actualAt: null,
      steps: [],
      reason: null,
    };
    const day = { date, blocks: [block], revisions: [] };
    expect(block.id).toBe('2026-11-09:proposal:career-pipeline');
    expect(hasSuggestion(day, ['career-pipeline', 'study'])).toBe(true);
    expect(hasSuggestion(day, ['study', 'career-pipeline'])).toBe(true);
    // Another suggestion, or an empty day, does not count.
    expect(hasSuggestion(day, ['money'])).toBe(false);
    expect(hasSuggestion({ ...day, blocks: [] }, ['career-pipeline'])).toBe(false);
  });

  it('reads the Study tile streak from an active routine, not a paused one before it', () => {
    const study = {
      stages: [],
      at: null,
      trackFrom: '2026-11-02',
      reminders: { start: false, evening: null, stageEnd: false },
    };
    const state = emptyState();
    state.programs = [
      {
        id: 'learn',
        title: 'Learn',
        group: 'Daily',
        goalIds: [],
        routines: [routine('old', { study, enabled: false }), routine('new', { study })],
      },
    ];
    state.days['2026-11-06'] = {
      date: '2026-11-06',
      blocks: [
        {
          id: '2026-11-06:new',
          title: 'new',
          start: null,
          duration: null,
          fixed: false,
          routineId: 'new',
          programId: 'learn',
          status: 'done',
          actualAt: NOW,
          steps: [],
          reason: null,
        },
      ],
      revisions: [],
    };
    const days = studyDays(state, rangeWindow('4w', '2026-11-07'));
    expect(days.streak).toEqual(days.calendars.get('new')!.streak);
    expect(days.streak).not.toEqual(days.calendars.get('old')!.streak);
  });

  it('keeps trading on in the demo while its routine is paused', () => {
    const state = demoState('2026-11-09');
    const trading = state.programs.flatMap((p) => p.routines).find((r) => r.capture === 'rules');
    expect(trading?.enabled).toBe(false);
    expect(areasInUse(state).trading).toBe(true);
  });
});
