import { test, expect, type Page } from '@playwright/test';
import { demoState } from '../src/domain/demo';
import { startFocus } from '../src/domain/focus';
import { Program, Routine, State, emptyState } from '../src/domain/model';
import { saved, seed } from './support/storage';
import { openMore } from './support/today';

// Only what you use: a synthetic plan of habits and a strength rotation shows three tabs and none of
// the optional areas, and an area comes back as soon as a routine of that kind is added.

const NOW = new Date(2026, 10, 9, 9);

function routine(id: string, title: string, extra: Partial<Routine> = {}): Routine {
  return {
    id,
    title,
    duration: null,
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    preferredStart: null,
    enabled: true,
    fixed: false,
    steps: [],
    bundledInto: null,
    checklist: true,
    ...extra,
  };
}

function state(): State {
  const habits: Program = {
    id: 'habits',
    title: 'Habits',
    group: 'Daily',
    goalIds: [],
    routines: [routine('water', 'Drink water'), routine('read', 'Stretch')],
  };
  const strength: Program = {
    id: 'strength',
    title: 'Strength',
    group: 'Training',
    goalIds: [],
    routines: [
      routine('push', 'Push day', { weekdays: null }),
      routine('pull', 'Pull day', { weekdays: null }),
    ],
    rotation: { order: ['push', 'pull'], restDays: [0], startWith: null },
  };
  return { ...emptyState(), source: 'personal', programs: [habits, strength] };
}

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (error) => {
    throw error;
  });
});

test('three tabs, and Week opens from This week on Today', async ({ page }) => {
  await seed(page, state(), { clock: NOW, route: '/' });
  const bar = page.getByTestId('tab-bar');
  await expect(bar.getByRole('link')).toHaveCount(3);
  await expect(bar.getByRole('link', { name: 'Today', exact: true })).toBeVisible();
  await expect(bar.getByRole('link', { name: 'Programs', exact: true })).toBeVisible();
  await expect(bar.getByRole('link', { name: 'Progress', exact: true })).toBeVisible();
  await expect(bar.getByRole('link', { name: 'Week', exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: 'This week', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'This week', exact: true })).toBeVisible();
});

test('Week opens on top of Today and Back returns to it', async ({ page }) => {
  await seed(page, state(), { clock: NOW, route: '/' });
  await page.getByRole('link', { name: 'This week', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'This week', exact: true })).toBeVisible();
  // Opened from a tab's screen, Week is a page on top of it: Back, not Settings.
  await expect(page.getByRole('link', { name: 'Settings', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('link', { name: 'This week', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'This week', exact: true })).toHaveCount(0);
});

test('reopening Week from a day opened out of it keeps one Week', async ({ page }) => {
  await seed(page, state(), { clock: NOW, route: '/' });
  const copies = () =>
    page.getByRole('heading', { name: 'This week', exact: true, includeHidden: true }).count();
  const todayRow = page.getByRole('link', { name: /^Mon, Nov 9, today\..*Open day$/ });
  const week = page.getByRole('heading', { name: 'This week', exact: true });
  await page.getByRole('link', { name: 'This week', exact: true }).click();
  // Both ways into Week from the Today it opens: the week strip's link and tomorrow's preview.
  await todayRow.click();
  await page.getByRole('link', { name: 'This week', exact: true }).click();
  await expect(week).toBeVisible();
  expect(await copies()).toBe(1);
  await todayRow.click();
  await openMore(page);
  await page.getByRole('button', { name: /^Tomorrow, Tue, Nov 10/ }).click();
  await page.getByRole('link', { name: 'Open the week', exact: true }).click();
  await expect(week).toBeVisible();
  expect(await copies()).toBe(1);
  // One Back leaves Week for the first Today.
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('link', { name: 'This week', exact: true })).toBeVisible();
  await expect(week).toHaveCount(0);
});

/** Ctrl-clicks (Cmd on macOS) the Today tab, waits for the new tab to open, then closes it. */
async function ctrlClickToday(page: Page) {
  const opened = page.context().waitForEvent('page');
  await page
    .getByTestId('tab-bar')
    .getByRole('link', { name: 'Today', exact: true })
    .click({ modifiers: ['ControlOrMeta'] });
  await (await opened).close();
}

test('Ctrl-clicking Today from Week leaves Week and Back in the original tab', async ({ page }) => {
  await seed(page, state(), { clock: NOW, route: '/' });
  const week = page.getByRole('heading', { name: 'This week', exact: true });
  const back = page.getByRole('button', { name: 'Back', exact: true });
  await page.getByRole('link', { name: 'This week', exact: true }).click();
  await expect(week).toBeVisible();
  await ctrlClickToday(page);
  await expect(week).toBeVisible();
  await expect(back).toBeVisible();
});

// A day opened from Week sits on top of it in the same page, so there is a stack to lose.
test('Ctrl-clicking Today keeps a day opened from Week in the original tab', async ({ page }) => {
  await seed(page, state(), { clock: NOW, route: '/week' });
  const week = page.getByRole('heading', { name: 'This week', exact: true });
  const back = page.getByRole('button', { name: 'Back', exact: true });
  await page.getByRole('link', { name: /^Wed, Nov 11.*Open day$/ }).click();
  await expect(week).toHaveCount(0);
  await ctrlClickToday(page);
  await expect(page).toHaveURL(/date=2026-11-11/);
  await expect(week).toHaveCount(0);
  await back.click();
  await expect(week).toBeVisible();
});

test('a day opened from Week has a Back control that returns to Week', async ({ page }) => {
  await seed(page, state(), { clock: NOW, route: '/' });
  const week = page.getByRole('heading', { name: 'This week', exact: true });
  const back = page.getByRole('button', { name: 'Back', exact: true });
  await page.getByRole('link', { name: 'This week', exact: true }).click();
  // A later day, and today itself, each opened from Week.
  for (const row of [/^Wed, Nov 11.*Open day$/, /^Mon, Nov 9, today\..*Open day$/]) {
    await page.getByRole('link', { name: row }).click();
    await expect(week).toHaveCount(0);
    await back.click();
    await expect(week).toBeVisible();
  }
  // Back from Week reaches the first Today, which has Settings and nothing to go back to.
  await back.click();
  await expect(page.getByRole('link', { name: 'Settings', exact: true })).toBeVisible();
  await expect(back).toHaveCount(0);
});

for (const paused of [false, true])
  test(`weekly focus evidence ${paused ? 'hides' : 'shows'} balances with money ${paused ? 'paused' : 'in use'}`, async ({
    page,
  }) => {
    const demo = demoState('2026-11-09');
    const focused = startFocus(
      { ...demo, source: 'personal', focuses: [] },
      {
        title: 'Pay down debt',
        goalId: null,
        outcome: '',
        evidence: 'money',
        routineIds: [],
        leadRoutineId: null,
        cue: '',
        baseline: '',
        target: '',
        reviewDate: '2027-02-07',
      },
      'focus',
      NOW.toISOString(),
    );
    const programs = focused.programs.map((p) => ({
      ...p,
      routines: p.routines.map((r) =>
        paused && r.capture === 'money' ? { ...r, enabled: false } : r,
      ),
    }));
    await seed(page, { ...focused, programs }, { clock: NOW, route: '/review' });
    // The review itself stays either way.
    await expect(page.getByText('Focus · Pay down debt · last 7 days')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Review / })).toBeVisible();
    for (const label of ['Debt', 'Savings'])
      await expect(
        page.getByTestId('course-correction').getByText(label, { exact: true }),
      ).toHaveCount(paused ? 0 : 1);
  });

test('with only habits and a rotation, no optional area shows', async ({ page }) => {
  await seed(page, state(), { clock: NOW, route: '/review' });
  await expect(page.getByRole('heading', { name: 'Progress', exact: true })).toBeVisible();
  for (const id of ['card-study', 'card-trading', 'card-money', 'card-weight', 'card-jobs']) {
    await expect(page.getByTestId(id)).toHaveCount(0);
  }
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
  await expect(page.getByText(/trading/i)).toHaveCount(0);
  await page.goto('/');
  // The controls live under More for today: open it, or their absence proves nothing.
  await openMore(page);
  await expect(page.getByRole('button', { name: 'Add block', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Generate day', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Replan', exact: true })).toHaveCount(0);
});

test('a configured commitment keeps Generate day for a checklist-only plan', async ({ page }) => {
  const base = state();
  const settings = { ...base.settings, scrumStart: 9 * 60 + 30, scrumDuration: 15 };
  await seed(page, { ...base, settings }, { clock: NOW, route: '/' });
  await openMore(page);
  await expect(page.getByRole('button', { name: 'Generate day', exact: true })).toBeVisible();
  // Nothing flexible to move yet, so Replan stays away.
  await expect(page.getByRole('button', { name: 'Replan', exact: true })).toHaveCount(0);
});

for (const studying of [true, false])
  test(`a paused Career program gets no suggestion, with study ${studying ? 'active' : 'paused'}`, async ({
    page,
  }) => {
    const base = state();
    const pipeline: Program = {
      id: 'career-pipeline',
      title: 'Career pipeline',
      group: 'Career',
      goalIds: [],
      routines: [routine('apply', 'Send an application', { enabled: false })],
    };
    const study: Program = {
      id: 'study',
      title: 'Interview study',
      group: 'Career',
      goalIds: [],
      routines: [routine('drill', 'Practice problems', { enabled: studying })],
    };
    // An active Career routine in a program with no suggestion keeps the area on either way.
    const other: Program = {
      id: 'network',
      title: 'Network',
      group: 'Career',
      goalIds: [],
      routines: [routine('hello', 'Say hello')],
    };
    // A second suggestion, so the fold is there to open even when the career one is not.
    const admin: Program = {
      id: 'life-admin',
      title: 'Life admin',
      group: 'Daily',
      goalIds: [],
      routines: [routine('post', 'Open the post')],
    };
    const programs = [...base.programs, pipeline, study, other, admin];
    await seed(page, { ...base, programs }, { clock: NOW, route: '/review' });
    await page.getByRole('button', { name: /^Suggested extra tasks/ }).click();
    await expect(page.getByRole('button', { name: 'Add Clear one admin task' })).toBeVisible();
    await expect(page.getByText(/min · Career pipeline$/)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add Review one target role' })).toHaveCount(
      studying ? 1 : 0,
    );
    await expect(page.getByText(/min · Interview study$/)).toHaveCount(studying ? 1 : 0);
  });

test('a suggestion moved to another program is still added only once a day', async ({ page }) => {
  const career = (id: string, title: string): Program => ({
    id,
    title,
    group: 'Career',
    goalIds: [],
    routines: [routine(`${id}-routine`, `${title} routine`)],
  });
  const programs = [career('career-pipeline', 'Career pipeline'), career('study', 'Study')];
  await seed(page, { ...state(), programs }, { clock: NOW, route: '/review' });
  const fold = page.getByRole('button', { name: /^Suggested extra tasks/ });
  const add = page.getByRole('button', { name: 'Add Review one target role' });
  const added = async () =>
    (await saved(page)).days['2026-11-09']?.blocks.filter(
      (b) => b.title === 'Review one target role',
    ) ?? [];
  await fold.click();
  await add.click();
  await expect.poll(async () => (await added()).length).toBe(1);

  // Pause the program that received it, so the same suggestion now belongs to the other one.
  const before = await saved(page);
  const paused = before.programs.map((p) =>
    p.id === 'career-pipeline'
      ? { ...p, routines: p.routines.map((r) => ({ ...r, enabled: false })) }
      : p,
  );
  await seed(page, { ...before, programs: paused }, { route: '/review' });
  await fold.click();
  await expect(page.getByText(/min · Study$/)).toBeVisible();
  await add.click();
  await expect(page.getByText('This proposal is already in today’s plan.')).toBeVisible();
  expect(await added()).toHaveLength(1);
});

test('adding a study routine in Programs brings the study card to Progress', async ({ page }) => {
  await seed(page, state(), { clock: NOW, route: '/programs' });
  await page.getByRole('button', { name: 'Add objective', exact: true }).click();
  await page.getByRole('radio', { name: 'Study session', exact: true }).click();
  await page.getByRole('radio', { name: 'New program…', exact: true }).click();
  await page.getByLabel('Program name', { exact: true }).fill('Learning');
  await page.getByRole('button', { name: 'Every day', exact: true }).click();
  await page.getByRole('button', { name: 'Save routine', exact: true }).click();
  // A new study objective opens its plan next: keep the default stages.
  await page.getByRole('button', { name: 'Save study plan', exact: true }).click();
  await page.getByRole('link', { name: 'Progress', exact: true }).click();
  await expect(page.getByTestId('card-study')).toBeVisible();
});
