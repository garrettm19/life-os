import { test, expect, type Page } from '@playwright/test';
import { probeLayout } from './support/layout-probe';
import { SAVE_FAILED_TEXT, failSaves, saved, seed } from './support/storage';
import { WINS_CLOCK, WINS_TODAY, winsState } from './support/workout-history';

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (error) => {
    throw error;
  });
});

async function openWorkout(page: Page) {
  await seed(page, winsState(), { clock: WINS_CLOCK, route: '/' });
  await page.getByRole('button', { name: 'Start Upper body', exact: true }).click();
}

/** Types a Bench press set and ticks it. */
async function bench(page: Page, set: number, load: string, reps: string) {
  await page.getByLabel(`Bench press set ${set} load in lb`, { exact: true }).fill(load);
  await page.getByLabel(`Bench press set ${set} reps`, { exact: true }).fill(reps);
  await page.getByRole('button', { name: `Log Bench press set ${set}`, exact: true }).click();
  await expect(
    page.getByRole('button', { name: `Undo Bench press set ${set}`, exact: true }),
  ).toBeVisible();
}

const heaviest = (page: Page) => page.getByText('PR · heaviest yet', { exact: true });

/**
 * The layout probe reads the whole document, so the page behind the open sheet is hidden first:
 * what is left to overlap, overflow or be too small to tap is the sheet's own.
 */
async function probeSheet(page: Page) {
  await page.evaluate(() => {
    let node: Element | null = document.querySelector('[aria-modal="true"]');
    if (!node) throw new Error('No sheet is open.');
    for (; node && node !== document.body; node = node.parentElement)
      for (const other of Array.from(node.parentElement!.children))
        if (other !== node) (other as HTMLElement).style.visibility = 'hidden';
  });
  return probeLayout(page);
}

test('each exercise shows last time and a target, and a record shows on its set once', async ({
  page,
}) => {
  await openWorkout(page);
  await expect(page.getByText('Last 185 × 8 · Try 185 × 8', { exact: true })).toBeVisible();
  await expect(page.getByText('Last 120 × 10 · Try 120 × 10', { exact: true })).toBeVisible();
  // Matching last time is a tie, not a record.
  await page.getByRole('button', { name: 'Log Bench press set 1', exact: true }).click();
  await expect(page.getByText('1 of 6 sets', { exact: true })).toBeVisible();
  await saved(page);
  await expect(page.getByTestId('record-set')).toHaveCount(0);
  await bench(page, 2, '190', '8');
  await expect(heaviest(page)).toBeVisible();
  // The record and its Done are saved together.
  expect((await saved(page)).workoutSessions[1].exercises[0].sets[1]).toEqual({
    load: 190,
    reps: 8,
    done: true,
  });
  // The same set again is not a second record.
  await bench(page, 3, '190', '8');
  await saved(page);
  await expect(page.getByTestId('record-set')).toHaveCount(1);
  // Unticked, the words go with it.
  await page.getByRole('button', { name: 'Undo Bench press set 2', exact: true }).click();
  await expect(heaviest(page)).toHaveCount(0);
  // Shown once: reopening the sheet does not replay it.
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: /^Open Upper body/ }).click();
  await expect(
    page.getByRole('button', { name: 'Undo Bench press set 3', exact: true }),
  ).toBeVisible();
  await expect(page.getByTestId('record-set')).toHaveCount(0);
});

test('a lighter set with more reps is a best estimated 1RM, within a 320 point screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openWorkout(page);
  await bench(page, 1, '175', '12');
  const words = page.getByText('PR · best estimated 1RM', { exact: true });
  await words.scrollIntoViewIfNeeded();
  await expect(words).toBeInViewport();
  expect(await probeSheet(page)).toEqual([]);
});

test("Today's row gives the top target, and finishing ends on the summary before Today", async ({
  page,
}) => {
  await seed(page, winsState(), { clock: WINS_CLOCK, route: '/' });
  await expect(page.getByText('Bench press: try 185 × 8', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Start Upper body', exact: true }).click();
  await bench(page, 1, '190', '8');
  await bench(page, 2, '190', '8');
  await page.getByRole('button', { name: 'Finish workout', exact: true }).click();

  const summary = page.getByTestId('workout-summary');
  await expect(summary.getByText('2', { exact: true })).toBeVisible();
  await expect(summary).toContainText('sets done · Upper body');
  await expect(summary).toContainText('PR · heaviest yet');
  await expect(summary).toContainText('Bench press · 190 lb × 8');
  // 3,040 lb now; 4,440 + 3,600 = 8,040 lb last time.
  await expect(summary).toContainText('3,040 lb total volume');
  await expect(summary).toContainText('−62% vs last Upper body');
  await expect(summary).toContainText('Next time, Bench press: try 190 × 8');
  const state = await saved(page);
  expect(state.days[WINS_TODAY].blocks.find((b) => b.routineId === 'upper')!.status).toBe('done');
  expect(state.workoutSessions[1].status).toBe('completed');
  // The workout cleared the day: the celebration waits for the summary to close.
  await expect(page.getByTestId('celebration')).toHaveCount(0);
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(summary).toHaveCount(0);
  await expect(page.getByTestId('celebration')).toBeVisible();
});

test('the summary stays within a 320 point screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  // Reduce Motion: the sheet is measured at rest.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openWorkout(page);
  await bench(page, 1, '190', '8');
  await bench(page, 2, '175', '14');
  await page.getByRole('button', { name: 'Finish workout', exact: true }).click();
  await expect(page.getByTestId('workout-summary')).toContainText('PR · best estimated 1RM');
  await expect(page.getByRole('button', { name: 'Close', exact: true })).toBeInViewport();
  expect(await probeSheet(page)).toEqual([]);
});

test('a set whose save fails shows no record', async ({ page }) => {
  await openWorkout(page);
  await failSaves(page, 'Synthetic set failure');
  await page.getByLabel('Bench press set 1 load in lb', { exact: true }).fill('190');
  await page.getByRole('button', { name: 'Log Bench press set 1', exact: true }).click();
  await expect(page.getByText(SAVE_FAILED_TEXT).first()).toBeVisible();
  await expect(page.getByTestId('record-set')).toHaveCount(0);
  expect((await saved(page)).workoutSessions).toHaveLength(1);
});
