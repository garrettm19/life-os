import { test, expect, type Page } from '@playwright/test';
import type { State } from '../src/domain/model';
import { studyState } from '../src/test-support/fixtures';
import { withDay } from '../src/domain/data';
import { ensureChecklistDay, generateDay, setStatus } from '../src/domain/planner';
import { denseState } from './support/dense-state';
import { saveMoneyReview } from '../src/domain/money';
import { todayList } from '../src/domain/day-order';
import { scaleText, scrollMain } from './support/layout-probe';
import { SAVE_FAILED_TEXT, STATE_KEY, saved, seed } from './support/storage';
import { openMore } from './support/today';

// The browser clock is pinned to Monday, November 9, 2026 at 9:00.
const MON = '2026-11-09';
const TUE = '2026-11-10';

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (error) => {
    throw error;
  });
});

const open = (page: Page, state: State = studyState()) =>
  seed(page, state, { clock: new Date(2026, 10, 9, 9), route: '/' });

// Dark tokens from src/ui/theme.ts (which the browser suite cannot import: it loads React
// Native); the suite runs in dark.
const palette = { accent: '#FF9A57', checkEdge: '#7E766D' };
const rgb = (hex: string) =>
  `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
/** The outline of a row's check: drawn by the pressable's animated view inside the button. */
const outline = (row: ReturnType<Page['getByTestId']>) =>
  row.getByRole('button').first().locator('> div').first();

/** Study plus daily checklist items with steps, `count` of them, the first with a long title. */
function withEssentials(count: number): State {
  const state = studyState();
  const titles = ['Morning mobility and stretching routine', 'Plan tomorrow'];
  state.programs.push({
    id: 'essentials',
    title: 'Daily essentials',
    group: 'Daily essentials',
    goalIds: [],
    routines: Array.from({ length: count }, (_, i) => ({
      id: `essential-${i + 1}`,
      title: titles[i] ?? `Essential ${i + 1}`,
      duration: null,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      preferredStart: null,
      enabled: true,
      fixed: false,
      steps: ['Start slowly', 'Keep going', 'Finish'],
      bundledInto: null,
      checklist: true,
    })),
  });
  return state;
}

test("Today is one list in the order of the day, and tomorrow's preview is read-only", async ({
  page,
}) => {
  // The job search is set first in the order of the day; the rest keep Programs order.
  const state = studyState();
  for (const program of state.programs)
    for (const routine of program.routines) if (routine.id === 'job-search') routine.dayOrder = 0;
  await open(page, state);
  const list = page.getByTestId('today-list');
  const rows = list.locator('[data-testid^="row:"]');
  await expect(rows.first()).toHaveAttribute('data-testid', 'row:Job search');
  const ids = () => rows.evaluateAll((els) => els.map((el) => el.getAttribute('data-testid')));
  const day = (await saved(page)).days[MON];
  const order = todayList(day.blocks, state.programs).map((b) => `row:${b.title}`);
  expect(await ids()).toEqual(order);
  // No headed groups or per-group counts, and no card above the list: study is a row in it.
  await expect(
    page.getByText(/^(Career|Daily essentials|Training today|Specific-day habits|Optional)/),
  ).toHaveCount(0);
  await expect(page.getByTestId('study-card')).toHaveCount(0);
  await expect(page.getByTestId('row:Daily study')).toHaveCount(1);
  // The day's count is said once, in the ring: no goal line beside it repeats it.
  await expect(page.getByText(/^\d+ of \d+$/)).toHaveCount(1);
  await expect(page.getByTestId('day-ring').getByText(/^0 of \d+$/)).toBeVisible();
  await expect(page.getByText(/to clear the day|to go$/i)).toHaveCount(1);
  // The next thing to do has the Ember outline; ticking it passes that on, and the done row
  // stays where it was.
  await expect(outline(rows.nth(0))).toHaveCSS('border-top-color', rgb(palette.accent));
  await expect(outline(rows.nth(1))).toHaveCSS('border-top-color', rgb(palette.checkEdge));
  await page.getByRole('button', { name: 'Mark Job search done', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Undo Job search', exact: true })).toBeVisible();
  await expect(page.getByTestId('day-ring').getByText(/^1 of \d+$/)).toBeVisible();
  await expect(page.getByText(/to clear the day|to go$/i)).toHaveCount(1);
  await expect(outline(rows.nth(1))).toHaveCSS('border-top-color', rgb(palette.accent));
  expect(await ids()).toEqual(order);
  const preview = page.getByRole('button', { name: /^Tomorrow, Tue, Nov 10: \d+ due/ });
  await openMore(page);
  await expect(preview).toBeVisible();
  await expect(page.getByText('Job search', { exact: true })).toHaveCount(1);
  await preview.click();
  await expect(page.getByLabel('Daily study', { exact: true })).toBeVisible();
  // The preview lists it; the row on Today underneath has the same name.
  await expect(page.getByLabel('Job search', { exact: true }).last()).toBeVisible();
  // No routine here sits on the clock, so the preview says nothing about timed sessions.
  await expect(page.getByText(/Timed sessions appear once tomorrow is planned/)).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Open the week', exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/today-preview.png', fullPage: true });
  // Opening and closing it twice saves nothing for tomorrow and changes nothing today.
  const before = await saved(page);
  await preview.click();
  await page.getByRole('button', { name: /^Tomorrow, Tue, Nov 10/ }).click();
  const after = await saved(page);
  expect(after.days[TUE]).toBeUndefined();
  expect(after.days[MON]).toEqual(before.days[MON]);
});

test('Up next is the largest row, a done row is one dimmed line in place, and each row starts with its program symbol', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // A plain item first in the order of the day, so Up next ticks with one tap.
  const state = withEssentials(2);
  for (const program of state.programs)
    for (const routine of program.routines) if (routine.id === 'job-search') routine.dayOrder = 0;
  await open(page, state);
  const list = page.getByTestId('today-list');
  const rows = list.locator('[data-testid^="row:"]');
  await expect(rows.first()).toBeVisible();
  const titles = await rows.evaluateAll((els) =>
    els.map((el) => el.getAttribute('data-testid')!.slice('row:'.length)),
  );
  // One symbol per row, left of its check, and none of them is read out.
  await expect(list.getByTestId('program-icon')).toHaveCount(titles.length);
  for (const [i, title] of titles.entries()) {
    const icon = rows.nth(i).getByTestId('program-icon');
    await expect(icon).toHaveAttribute('aria-hidden', 'true');
    const check = rows.nth(i).getByRole('button', { name: new RegExp(`${title}( done)?$`) });
    expect((await icon.boundingBox())!.x).toBeLessThan((await check.first().boundingBox())!.x);
  }
  const height = async (i: number) => (await rows.nth(i).boundingBox())!.height;
  const first = await height(0);
  for (let i = 1; i < titles.length; i++) expect(first).toBeGreaterThan(await height(i));
  const place = (await rows.nth(1).boundingBox())!;
  // Done: the title and its record share one line, and the row is shorter than it was open.
  await page.getByRole('button', { name: `Mark ${titles[0]} done`, exact: true }).click();
  const done = rows.first();
  const undo = done.getByRole('button', { name: `Undo ${titles[0]}`, exact: true });
  await expect(undo).toBeVisible();
  const title = (await done.getByText(titles[0]).last().boundingBox())!;
  const record = (await done.getByText(/^Done · /).boundingBox())!;
  expect(Math.abs(title.y + title.height - (record.y + record.height))).toBeLessThan(4);
  expect(await height(0)).toBeLessThanOrEqual(46);
  expect(await rows.nth(0).getAttribute('data-testid')).toBe(`row:${titles[0]}`);
  // The next row took over as the largest.
  expect(await height(1)).toBeGreaterThan(place.height);
  const box = (await undo.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.width).toBeGreaterThanOrEqual(44);
  await undo.click();
  await expect(
    page.getByRole('button', { name: `Mark ${titles[0]} done`, exact: true }),
  ).toBeVisible();
  // A long title is cut short rather than taking a second line once done.
  const long = 'Morning mobility and stretching routine';
  await page.getByRole('button', { name: `Mark ${long} done`, exact: true }).click();
  await expect(page.getByRole('button', { name: `Undo ${long}`, exact: true })).toBeVisible();
  expect((await page.getByTestId(`row:${long}`).boundingBox())!.height).toBeLessThanOrEqual(46);
});

test("Up next says one thing: its time, or its workout's target from the last session", async ({
  page,
}) => {
  await seed(page, denseState(), { clock: new Date(2026, 10, 9, 9), route: '/' });
  await expect(
    page.getByTestId('row:Upper body').getByText('Bench press · 150 lb × 8', { exact: true }),
  ).toBeVisible();

  // A timed workout first in the order of the day: its time alone, not its exercise count too.
  const state = studyState();
  const workout = state.programs.flatMap((p) => p.routines).find((r) => r.title === 'Upper body')!;
  Object.assign(workout, {
    checklist: false,
    // 8 PM, clear of the other timed work.
    preferredStart: 1200,
    duration: 30,
    fixed: false,
    dayOrder: 0,
  });
  state.days[MON] = generateDay(MON, state.settings, state.programs);
  await open(page, state);
  const row = page.getByTestId('row:Upper body');
  await expect(row.getByText(/^8:00–.8:30.PM$/)).toBeVisible();
  await expect(row.getByText(/exercise/)).toHaveCount(0);
});

test('after a missed study day the next Done starts a new run, kept on Progress, not Today', async ({
  page,
}) => {
  // Saturday Nov 7 done; Sunday Nov 8 never opened; today is Monday Nov 9.
  let state = studyState();
  const day = ensureChecklistDay(
    '2026-11-07',
    state.settings,
    state.programs,
    undefined,
    new Date(2026, 10, 7, 8).toISOString(),
  );
  state = withDay(
    state,
    setStatus(day, '2026-11-07:routine:study', 'done', new Date(2026, 10, 7, 20).toISOString()),
  );
  await open(page, state);
  // Today reads the study row like any other: no streak line gives it more weight.
  await expect(page.getByText(/streak starts today/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Mark Daily study done', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Undo Daily study', exact: true })).toBeVisible();
  await expect(page.getByText(/^Study streak/)).toHaveCount(0);
  // Nothing was backfilled for the missed Sunday.
  expect((await saved(page)).days['2026-11-08']).toBeUndefined();
  await page.goto('/review');
  await expect(page.getByText('Study streak 1 · best 1', { exact: true }).first()).toBeVisible();
});

test('study can be skipped from its row; the skip is excused, never completion, and Undo reopens it in place', async ({
  page,
}) => {
  await open(page);
  const board = page.getByRole('heading', { name: /^0 of \d+ done, / });
  const before = Number(/0 of (\d+)/.exec((await board.getAttribute('aria-label'))!)![1]);
  const row = page.getByTestId('row:Daily study');
  // Skip sits in the row's details, as on every row.
  await row.getByRole('button', { name: 'Show details for Daily study', exact: true }).click();
  await row.getByRole('button', { name: 'Skip Daily study', exact: true }).click();
  const state = await saved(page);
  expect(state.days[MON].blocks.find((b) => b.routineId === 'study')!.status).toBe('skipped');
  // The skip leaves the day's count, so the rest alone clears the day; no line asks to undo it.
  const fewer = page.getByRole('heading', {
    name: new RegExp(`^0 of ${before - 1} done, `),
  });
  await expect(fewer).toBeVisible();
  await expect(page.getByText(/undo the skip/i)).toHaveCount(0);
  // The skipped objective stays in the list, once, with Undo where the Timer was.
  await expect(row).toHaveCount(1);
  await expect(row.getByRole('button', { name: /^Use the timer/ })).toHaveCount(0);
  await row.getByRole('button', { name: 'Undo skipping Daily study', exact: true }).click();
  await expect(
    row.getByRole('button', { name: 'Use the timer for Daily study', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: new RegExp(`^0 of ${before} done, `) }),
  ).toBeVisible();
});

test('a checklist item edits without a start time, and saving it clears a stored one', async ({
  page,
}) => {
  // A checklist block carrying a start, as a stored day can hold one.
  const state = studyState();
  const day = ensureChecklistDay(
    MON,
    state.settings,
    state.programs,
    undefined,
    new Date(2026, 10, 9, 8).toISOString(),
  );
  const id = `${MON}:routine:job-search`;
  const seeded = withDay(state, {
    ...day,
    blocks: day.blocks.map((b) => (b.id === id ? { ...b, start: 600, duration: 15 } : b)),
  });
  await open(page, seeded);
  // A long press on the row opens its editor; a tap would tick it.
  await page
    .getByTestId('row:Job search')
    .getByRole('button', { name: /^Job search(\.|$)/ })
    .click({ delay: 900 });
  await expect(page.getByLabel('Block name', { exact: true })).toHaveValue('Job search');
  await expect(page.getByLabel('Start time')).toHaveCount(0);
  await expect(page.getByLabel('Fixed time', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Save block', exact: true }).click();
  await expect(page.getByLabel('Block name', { exact: true })).toHaveCount(0);
  const block = (await saved(page)).days[MON].blocks.find((b) => b.id === id)!;
  expect(block).toMatchObject({ checklist: true, start: null, reason: null, status: 'planned' });
});

test('a day not saved yet never reads as empty while Today prepares it', async ({ page }) => {
  await seed(page, studyState(), { clock: new Date(2026, 10, 9, 9) });
  // Watches every change to the page from the first render of the next load.
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as Window & { emptySeen?: string[] }).emptySeen = seen;
    new MutationObserver(() => {
      const text = document.body?.textContent ?? '';
      for (const copy of ['Nothing due today', 'No objectives yet'])
        if (text.includes(copy) && !seen.includes(copy)) seen.push(copy);
    }).observe(document, { childList: true, subtree: true, characterData: true });
  });
  await page.goto('/');
  await expect(
    page.getByRole('button', { name: 'Mark Job search done', exact: true }),
  ).toBeVisible();
  expect((await saved(page)).days[MON]).toBeDefined();
  expect(
    await page.evaluate(() => (window as Window & { emptySeen?: string[] }).emptySeen),
  ).toEqual([]);
});

test('folded steps open below their row from a trailing chevron, and a skipped row says Undo', async ({
  page,
}) => {
  await open(page);
  const row = page.getByTestId('row:Job search');
  // VoiceOver hears what the chevron holds; it sits on the row's line with the check.
  const toggle = row.getByRole('button', { name: 'Show 1 step for Job search', exact: true });
  const check = (await row
    .getByRole('button', { name: 'Mark Job search done', exact: true })
    .boundingBox())!;
  const box = (await toggle.boundingBox())!;
  expect(Math.abs(box.y + box.height / 2 - (check.y + check.height / 2))).toBeLessThan(2);
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect((await row.boundingBox())!.height).toBeLessThan(64);
  await toggle.click();
  // The step opens below the row, indented to the title, and the row grows to hold it.
  const step = row.getByText(/Apply, tailor a resume/);
  await expect(step).toBeVisible();
  const stepBox = (await step.boundingBox())!;
  const title = (await row.getByText('Job search', { exact: true }).boundingBox())!;
  expect(stepBox.y).toBeGreaterThanOrEqual(check.y + check.height - 1);
  expect(stepBox.x).toBeGreaterThanOrEqual(title.x - 1);
  await expect(
    row.getByRole('button', { name: 'Hide 1 step for Job search', exact: true }),
  ).toHaveAttribute('aria-expanded', 'true');
  // Skip is in the opened panel. Skipping shows Undo in words on the row; it reopens the item.
  await row.getByRole('button', { name: 'Skip Job search', exact: true }).click();
  await row.getByRole('button', { name: 'Undo skipping Job search', exact: true }).click();
  await expect(
    row.getByRole('button', { name: 'Mark Job search done', exact: true }),
  ).toBeVisible();
  const block = (await saved(page)).days[MON].blocks.find((b) => b.routineId === 'job-search')!;
  expect(block.status).toBe('planned');
});

test('the header greets the time of day over the date; the thin bar appears once the card scrolls away', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 500 });
  await open(page, withEssentials(6));
  const header = page.getByTestId('page-header');
  // A greeting over the date, and no streak; VoiceOver reads it as Today with the date.
  await expect(page.getByRole('heading', { name: 'Today, Monday, November 9' })).toHaveText(
    'Good morning',
  );
  await expect(header.getByText('Monday, November 9', { exact: true })).toBeVisible();
  await expect(header.getByText(/streak/i)).toHaveCount(0);
  const edge = () => header.evaluate((el) => getComputedStyle(el).borderBottomColor);
  expect(await edge()).toBe('rgba(0, 0, 0, 0)');
  // While the board is on screen the bar would repeat it, so it waits.
  await expect(page.getByTestId('pinned-progress')).toHaveCount(0);
  const headerBox = (await header.boundingBox())!;
  await scrollMain(page, 300);
  await expect.poll(edge).not.toBe('rgba(0, 0, 0, 0)');
  const pinned = page.getByTestId('pinned-progress');
  await expect(pinned).toBeVisible();
  expect((await pinned.boundingBox())!.height).toBeLessThanOrEqual(4);
  // It sits inside the header's own padding, so the page never moves when it appears.
  expect((await header.boundingBox())!.height).toBe(headerBox.height);
  await scrollMain(page, 0);
  await expect(pinned).toHaveCount(0);
});

test('the hero card opens the streak details; other days are in More for today', async ({
  page,
}) => {
  await open(page);
  // The last seven days in the hero card open the streak details and Protect this day.
  await page
    .getByTestId('today-hero')
    .getByRole('button', { name: /^Last 7 days: .*Streak details\.$/ })
    .click();
  await expect(page.getByText('Day Clear streak', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Close', exact: true }).last().click();
  await openMore(page);
  await expect(page.getByRole('button', { name: 'Mon, Nov 9, today', exact: true })).toBeVisible();
  // The hero card holds the streak on today, so More does not repeat it.
  await expect(page.getByRole('button', { name: /^Streak details/ })).toHaveCount(0);
  // Another day is titled with its date, and a quiet link goes back.
  await page.getByRole('button', { name: 'Next day', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Tuesday, November 10' })).toHaveText(
    /Tue, Nov 10/i,
  );
  // There, More holds the streak beside the date.
  await expect(page.getByRole('button', { name: /^Streak details/ })).toBeVisible();
  await page.getByRole('button', { name: 'Back to today', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Today, Monday, November 9' })).toBeVisible();
});

test('the day ring scales with the screen, and each of the week rings opens its day', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  const ring = page.getByTestId('day-ring');
  expect((await ring.boundingBox())!.width).toBe(180);
  const days = page.locator('[data-testid^="week-day:"]');
  await expect(days).toHaveCount(7);
  for (const width of [375, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const day of await days.all()) {
      const box = (await day.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
  }
  // A day never opened is its date, faint; today, open, has its ring.
  await expect(page.getByTestId('week-day:2026-11-08')).toContainText('8');
  await expect(page.getByTestId(`week-day:${MON}`)).not.toContainText('9');
  // Today's ring opens the month; an earlier one opens that day, which saves nothing.
  await page
    .getByRole('button', { name: 'Mon, Nov 9, today, in progress. Open the month.', exact: true })
    .click();
  await expect(page.getByTestId('month-calendar')).toBeVisible();
  await page.getByRole('button', { name: 'Close', exact: true }).last().click();
  await expect(page.getByTestId('month-calendar')).toHaveCount(0);
  await page.getByTestId('week-day:2026-11-08').click();
  await expect(page.getByRole('heading', { name: 'Sunday, November 8' })).toBeVisible();
  expect((await saved(page)).days['2026-11-08']).toBeUndefined();
  await page.getByRole('button', { name: 'Back to today', exact: true }).click();
  await page.setViewportSize({ width: 320, height: 568 });
  await expect.poll(async () => (await ring.boundingBox())!.width).toBe(140);
});

test('More for today keeps the log apart from planning and lists only what it holds', async ({
  page,
}) => {
  await open(page);
  // No 90-day focus here, so the summary never promises one.
  await expect(
    page.getByRole('button', {
      name: 'More for today, tomorrow, log, plan. Show',
      exact: true,
    }),
  ).toBeVisible();
  await openMore(page);
  const add = page.getByRole('button', { name: "Add to today's log", exact: true });
  const plan = page.getByText('Plan this day', { exact: true });
  await expect(add).toHaveText('Add');
  expect((await add.boundingBox())!.y).toBeLessThan((await plan.boundingBox())!.y);
  await add.click();
  await expect(page.getByRole('button', { name: 'Save to log', exact: true })).toBeVisible();
});

test('the chevron keeps its own column beside a long title at large text, and once done', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await open(page, withEssentials(2));
  const title = 'Morning mobility and stretching routine';
  const row = page.getByTestId(`row:${title}`);
  const heading = row.getByRole('button', { name: new RegExp(`^${title}`) });
  const toggle = row.getByRole('button', { name: `Show 3 steps for ${title}` });
  const check = row.getByRole('button', { name: `Mark ${title} done`, exact: true });
  await row.scrollIntoViewIfNeeded();
  const mid = (b: { y: number; height: number }) => b.y + b.height / 2;
  const box = (await toggle.boundingBox())!;
  expect(Math.abs(mid(box) - mid((await check.boundingBox())!))).toBeLessThan(2);
  // Done leaves the chevron where it was, so it never moves under a quick second tap.
  await check.click();
  await expect(row.getByRole('button', { name: `Undo ${title}`, exact: true })).toBeVisible();
  expect(Math.abs((await toggle.boundingBox())!.x - box.x)).toBeLessThan(1);
  // Larger text: the title wraps in its own column and never reaches under the chevron.
  const before = (await heading.boundingBox())!;
  await scaleText(page, 2);
  const after = (await heading.boundingBox())!;
  const chevron = (await toggle.boundingBox())!;
  expect(after.x + after.width).toBeLessThanOrEqual(chevron.x + 0.5);
  expect(after.height).toBeGreaterThan(before.height);
  expect(chevron.width).toBeGreaterThanOrEqual(44);
});

test("a long day's count fits inside the day ring, with no bar under it; the pinned bar is thin", async ({
  page,
}) => {
  await open(page, withEssentials(30));
  const ring = page.getByTestId('day-ring');
  const count = ring.getByText(/^0 of 3\d$/);
  await expect(count).toBeVisible();
  const outer = (await ring.boundingBox())!;
  const inner = (await count.boundingBox())!;
  // Inside the stroke on both sides.
  expect(inner.x).toBeGreaterThan(outer.x + outer.width * 0.1);
  expect(inner.x + inner.width).toBeLessThan(outer.x + outer.width * 0.9);
  await expect(page.getByTestId('today-hero').getByTestId('charge-bar')).toHaveCount(0);
  await scrollMain(page, 700);
  const pinned = page.getByTestId('pinned-progress').getByTestId('charge-bar');
  await expect(pinned).toBeVisible();
  expect((await pinned.boundingBox())!.height).toBeLessThanOrEqual(4);
});

test('when the new day cannot be saved, Today says what to do instead of going blank', async ({
  page,
}) => {
  await seed(page, studyState(), { clock: new Date(2026, 10, 9, 9) });
  await page.addInitScript((key) => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === key) throw new Error('Quota exceeded (synthetic)');
      original.call(this, name, value);
    };
  }, STATE_KEY);
  await page.goto('/');
  // The storage's own error text stays out: the message says the change was not made.
  await expect(page.getByText(SAVE_FAILED_TEXT)).toBeVisible();
  await expect(page.getByText('Quota exceeded (synthetic)')).toHaveCount(0);
  await page.getByRole('button', { name: 'Dismiss', exact: true }).click();
  await expect(page.getByText(/^No objectives yet\. Open More for today/)).toBeVisible();
  expect((await saved(page)).days[MON]).toBeUndefined();
});

test('the More for today summary names the money priority when one is set', async ({ page }) => {
  const state = saveMoneyReview(
    studyState(),
    {
      date: '2026-11-08',
      currency: 'USD',
      cash: 1200_00,
      savings: null,
      debt: null,
      upcoming: null,
      contributed: null,
      savingsTarget: null,
      nextAction: 'Move $50 to savings',
      note: '',
      goalId: null,
    },
    'm1',
    new Date(2026, 10, 8, 12).toISOString(),
  );
  await open(page, state);
  await expect(
    page.getByRole('button', {
      name: 'More for today, money, tomorrow, log, plan. Show',
      exact: true,
    }),
  ).toBeVisible();
  await openMore(page);
  await expect(page.getByText('Move $50 to savings')).toBeVisible();
});
