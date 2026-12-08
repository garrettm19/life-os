import { test, expect, type Page } from '@playwright/test';
import type { State } from '../src/domain/model';
import { newSession } from '../src/domain/trading';
import { TODAY, almostCleared, runOf } from './support/celebration-state';
import { STATE_KEY, saved, seed } from './support/storage';
import { TRADING_ROUTINE, tradingState } from './support/trading-state';

// The Day Cleared celebration and the week on Today, on the fictional demo. The browser clock is
// Monday, November 9, 2026, 9:00. Everything due today is done except the morning walk, so one tap
// clears the day.

const NINE = new Date(2026, 10, 9, 9);

async function open(page: Page, state: State, reducedMotion: 'reduce' | 'no-preference') {
  await page.emulateMedia({ reducedMotion });
  await seed(page, state, { clock: NINE, route: '/' });
}

/** The day ring with one required objective left. */
const oneToGo = (page: Page) =>
  page.getByRole('heading', { name: /^\d+ of \d+ done, 1 to clear the day\./ });

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (error) => {
    throw error;
  });
});

test('clearing the day on screen celebrates once, with the streak, the week and real moments', async ({
  page,
}) => {
  await open(page, almostCleared(), 'no-preference');
  // Opening a day that is not yet cleared celebrates nothing; the week is in Today's hero card.
  await expect(page.getByTestId('celebration')).toHaveCount(0);
  await expect(
    page.getByTestId('today-hero').getByRole('button', { name: /^Last 7 days: \d cleared\./ }),
  ).toBeVisible();
  await expect(oneToGo(page)).toBeVisible();
  await page.screenshot({ path: 'test-results/celebration-before.png' });
  await page.getByRole('button', { name: /^Mark Morning done/ }).click();
  const party = page.getByTestId('celebration');
  await expect(party).toBeVisible();
  await expect(page.getByTestId('confetti')).toHaveCount(1);
  await expect(party.getByRole('heading', { name: 'Day cleared' })).toBeVisible();
  await expect(party.getByText(/^All \d+ done · Monday, November 9$/)).toBeVisible();
  // What it lists as done is what that count counts: the optional weigh-in is left out.
  await expect(party.getByText('Morning weigh-in', { exact: true })).toHaveCount(0);
  // The streak rolls up into today, never from 0; the week shows today cleared.
  const state = await saved(page);
  expect(state.days[TODAY].blocks.find((b) => b.routineId === 'demo-morning')!.status).toBe('done');
  await expect(party.getByLabel(/^Streak \d+ days?$/)).toBeVisible();
  await expect(
    party.getByText(/^(Up from \d+|A new run starts today|Back on track)$/),
  ).toBeVisible();
  await expect(party.getByTestId('week-strip')).toHaveAttribute(
    'aria-label',
    /^Last 7 days: \d cleared\. .* Mon, Nov 9 cleared\.$/,
  );
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/celebration.png' });
  // Closing returns to the cleared board, and the celebration does not come back on its own.
  // The day is finished, so its one button says so.
  await expect(page.getByRole('button', { name: 'Close the celebration', exact: true })).toHaveText(
    'Done',
  );
  await page.getByRole('button', { name: 'Close the celebration', exact: true }).click();
  await expect(party).toHaveCount(0);
  await expect(page.getByText('Day cleared', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('celebration')).toHaveCount(0);
  await expect(page.getByText('Day cleared', { exact: true })).toBeVisible();
});

/** Ticks the morning walk, which clears the day, and returns the celebration. */
async function clear(page: Page) {
  await page.getByRole('button', { name: /^Mark Morning done/ }).click();
  const party = page.getByTestId('celebration');
  await expect(party).toBeVisible();
  return party;
}

/** Copy never mentions a broken run, a miss or a loss. */
const BLAME = /miss|broke|lost|lose|fail/i;

test('an ordinary clear stays short: the seal, the run and plain confetti', async ({ page }) => {
  await open(page, runOf(4), 'no-preference');
  const party = await clear(page);
  await expect(party.getByLabel('Streak 5 days')).toBeVisible();
  await expect(party.getByText('Up from 4', { exact: true })).toBeVisible();
  await expect(page.getByTestId('confetti')).toHaveCount(1);
  await expect(page.getByTestId('confetti-burst')).toHaveCount(0);
  await expect(party.getByTestId('milestone-figure')).toHaveCount(0);
  await expect(party.getByText('Back on track')).toHaveCount(0);
});

test('the first clear after a missed day is Back on track, with the full celebration', async ({
  page,
}) => {
  await open(page, runOf(0), 'no-preference');
  const party = await clear(page);
  await expect(party.getByRole('heading', { name: 'Day cleared' })).toBeVisible();
  // Said once.
  await expect(party.getByText('Back on track', { exact: true })).toHaveCount(1);
  await expect(party.getByLabel('Streak 1 day')).toBeVisible();
  await expect(party.getByTestId('week-strip')).toBeVisible();
  await expect(page.getByTestId('confetti')).toHaveCount(1);
  await expect(party).not.toContainText(BLAME);
  await page.screenshot({ path: 'test-results/celebration-comeback.png' });
});

test('a milestone counts its run up in gold, with a burst', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await open(page, runOf(6), 'no-preference');
  const party = await clear(page);
  const figure = party.getByTestId('milestone-figure');
  await expect(figure).toHaveAttribute('aria-label', 'Streak 7 days');
  await expect(figure.getByText('7', { exact: true })).toBeVisible();
  // Gold in the light appearance (the `best` token).
  await expect(figure.getByText('7', { exact: true })).toHaveCSS('color', 'rgb(127, 95, 0)');
  await expect(page.getByTestId('confetti-burst')).toHaveCount(1);
  await expect(page.getByTestId('confetti')).toHaveCount(0);
  // The run is said once, and the day-66 line only on day 66.
  await expect(party.getByText('days in a row', { exact: true })).toHaveCount(1);
  await expect(party.getByText(/new habit/)).toHaveCount(0);
  await expect(party).not.toContainText(BLAME);
  await page.screenshot({ path: 'test-results/celebration-milestone.png' });
});

/** The confetti overlay's width and middle, and where each of its pieces starts across it. */
async function scatter(page: Page, id: 'confetti' | 'confetti-burst', pieces: number) {
  const overlay = page.getByTestId(id);
  await expect(overlay.locator(':scope > *')).toHaveCount(pieces);
  return overlay.evaluate((el) => ({
    width: el.clientWidth,
    middle: el.getBoundingClientRect().left + el.clientWidth / 2,
    starts: [...el.children].map((child) => parseFloat(getComputedStyle(child).left)),
  }));
}

test('on a wide window the burst starts over the milestone figure, not the window', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, runOf(6), 'no-preference');
  const party = await clear(page);
  const burst = await scatter(page, 'confetti-burst', 64);
  // The overlay is the modal's column, narrower than the window.
  expect(burst.width).toBe(640);
  expect(new Set(burst.starts)).toEqual(new Set([burst.width / 2]));
  const figure = (await party.getByTestId('milestone-figure').boundingBox())!;
  expect(Math.abs(burst.middle - (figure.x + figure.width / 2))).toBeLessThanOrEqual(1);
  await page.screenshot({ path: 'test-results/celebration-milestone-wide.png' });
});

test('on a wide window the plain confetti falls inside the modal', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, runOf(4), 'no-preference');
  await clear(page);
  const confetti = await scatter(page, 'confetti', 30);
  expect(confetti.width).toBe(640);
  expect(Math.max(...confetti.starts)).toBeLessThan(confetti.width);
  // Still spread across it, not bunched at one side.
  expect(Math.max(...confetti.starts)).toBeGreaterThan(confetti.width * 0.75);
});

test('day 66 says how long a habit takes, and Reduce Motion shows the final number', async ({
  page,
}) => {
  await open(page, runOf(65), 'reduce');
  const party = await clear(page);
  // No count and no waiting: the figure is already there.
  await expect(party.getByTestId('milestone-figure')).toContainText('66');
  await expect(
    party.getByText('About how long a new habit takes to run on its own.', { exact: true }),
  ).toBeVisible();
  await expect(page.getByTestId('confetti-burst')).toHaveCount(0);
});

test('a lift best is listed in gold', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  const state = runOf(4);
  // The demo's latest workout done again today, heavier than anything before.
  const last = state.workoutSessions
    .filter((s) => s.exercises.some((e) => e.sets.some((x) => x.load !== null)))
    .at(-1)!;
  const at = (hour: number) => new Date(2026, 10, 9, hour).toISOString();
  state.workoutSessions.push({
    ...last,
    id: `session:${TODAY}:heavier`,
    occurrenceId: `${TODAY}:heavier`,
    date: TODAY,
    startedAt: at(7),
    exercises: last.exercises.map((e) => ({
      ...e,
      sets: e.sets.map((x) => ({ ...x, load: x.load === null ? null : x.load + 100 })),
    })),
  });
  await open(page, state, 'reduce');
  const party = await clear(page);
  const row = party.getByTestId('achievement-lift').first();
  await expect(row).toHaveAttribute('aria-label', / lb\. Heaviest yet, up from \d+ lb$/);
  // The tile wears the `bestTint` token.
  await expect(row.getByTestId('achievement-tile')).toHaveCSS(
    'background-color',
    'rgb(251, 241, 204)',
  );
});

test('a Monday after days without a clear opens on a clean page, with no button', async ({
  page,
}) => {
  // The user's own records, so the open yesterday is offered above, with a best run to show: the
  // words stay all the same.
  const state: State = { ...runOf(0), source: 'personal' };
  const yesterday = state.days['2026-11-08'];
  const copy = (date: string, status: 'planned' | 'done') => ({
    date,
    revisions: [],
    blocks: yesterday.blocks.map((b, i) => ({
      ...b,
      id: `${date}:copy:${i}`,
      status,
      actualAt: status === 'done' ? new Date(`${date}T08:00:00`).toISOString() : null,
    })),
  });
  // One cleared day, then three left open.
  state.days['2026-11-05'] = copy('2026-11-05', 'done');
  for (const date of ['2026-11-06', '2026-11-07']) state.days[date] = copy(date, 'planned');
  await open(page, state, 'reduce');
  const hero = page.getByTestId('today-hero');
  await expect(hero.getByTestId('finish-yesterday')).toBeVisible();
  // The best run is joined with no-break spaces.
  await expect(hero.getByText(/New week, clean page\s·\sBest\s1$/)).toBeVisible();
  await expect(
    page.getByRole('heading', { name: /to clear the day\. New week, clean page\./ }),
  ).toBeVisible();
  await expect(hero.getByRole('button', { name: /clean page/ })).toHaveCount(0);
  // Clearing the day replaces it with the run.
  await clear(page);
  await page.getByRole('button', { name: 'Close the celebration', exact: true }).click();
  await expect(hero.getByText(/clean page/)).toHaveCount(0);
});

test('under Reduce Motion the celebration shows its final state with no confetti', async ({
  page,
}) => {
  await open(page, almostCleared(), 'reduce');
  await page.getByRole('button', { name: /^Mark Morning done/ }).click();
  await expect(page.getByTestId('celebration')).toBeVisible();
  await expect(page.getByTestId('confetti')).toHaveCount(0);
});

test('Undo takes the clear back, and nothing celebrates a day that is not cleared', async ({
  page,
}) => {
  await open(page, almostCleared(), 'reduce');
  await page.getByRole('button', { name: /^Mark Morning done/ }).click();
  await page.getByRole('button', { name: 'Close the celebration', exact: true }).click();
  await page
    .getByRole('button', { name: /^Undo Morning(?! weigh)|^Mark Morning not done/ })
    .click();
  await expect(oneToGo(page)).toBeVisible();
  await expect(page.getByTestId('celebration')).toHaveCount(0);
});

test('the day ring closes first, then the celebration plays, even when frames are late', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await seed(page, almostCleared(), { clock: NINE });
  // Once asked, each animation frame arrives 200 ms late, so the ring takes far longer to close.
  await page.addInitScript(() => {
    const frame = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) =>
      frame((time) => {
        if (!(window as Window & { lateFrames?: boolean }).lateFrames) callback(time);
        else setTimeout(() => callback(performance.now()), 200);
      });
  });
  await page.goto('/');
  await expect(oneToGo(page)).toBeVisible();
  // Records how far each half of the day ring is drawn at the moment the celebration appears.
  await page.evaluate(() => {
    const seen: { arcs?: string[] } = {};
    Object.assign(window, { seen, lateFrames: true });
    new MutationObserver(() => {
      if (!document.querySelector('[data-testid="celebration"]')) return;
      seen.arcs ??= [
        ...document.querySelectorAll('[data-testid="day-ring"] [data-testid="ring-arc"]'),
      ].map(
        (half) =>
          (half.firstElementChild!.firstElementChild!.firstElementChild as HTMLElement).style
            .transform,
      );
    }).observe(document.body, { childList: true, subtree: true });
  });
  await page.getByRole('button', { name: /^Mark Morning done/ }).click();
  await expect(page.getByTestId('celebration')).toBeVisible();
  const arcs = await page.evaluate(
    () => (window as Window & { seen?: { arcs?: string[] } }).seen!.arcs,
  );
  // Both halves turned all the way: the ring was closed before anything covered it.
  expect(arcs).toEqual(['rotate(180deg)', 'rotate(180deg)']);
});

test('a day cleared on another page is not celebrated there, or when Today comes back', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await seed(page, tradingState(), { clock: NINE, route: '/' });
  await expect(page.getByTestId('trading-caption')).toBeVisible();
  // Everything but the trading review is done, so saving the review on Trading clears the day.
  await page.evaluate(
    ({ key, date, routine, session }) => {
      const s = JSON.parse(localStorage.getItem(key)!);
      for (const b of s.days[date].blocks)
        if (b.routineId !== routine) {
          b.status = 'done';
          b.actualAt = new Date(2026, 10, 9, 8).toISOString();
          for (const step of b.bundledSteps ?? []) {
            step.status = 'done';
            step.actualAt = b.actualAt;
          }
        }
      // The day's bias is labeled Unclear.
      s.tradingSessions[date] = session;
      localStorage.setItem(key, JSON.stringify(s));
    },
    {
      key: STATE_KEY,
      date: TODAY,
      routine: TRADING_ROUTINE,
      session: { ...newSession(TODAY), bias: 'unclear' },
    },
  );
  await page.reload();
  await page.getByRole('button', { name: /^Open Follow my trading rules\./ }).click();
  await page.getByRole('button', { name: 'Review today', exact: true }).click();
  // Wait for the sheet's eight items and the one discipline answer the day cannot tell.
  await expect(page.getByText('9 left to answer', { exact: true })).toBeVisible();
  for (const radio of await page.getByRole('radio', { name: /: pass$/ }).all()) await radio.click();
  await page
    .getByRole('radio', {
      name: 'Avoided predicting and reacting emotionally to individual candles: yes',
      exact: true,
    })
    .click();
  await expect(page.getByRole('button', { name: /^Save review/ })).toBeEnabled();
  await page.getByRole('button', { name: /^Save review/ }).click();
  await expect(page.getByTestId('review-result')).toContainText('Clean session');
  await expect(page.getByTestId('celebration')).toHaveCount(0);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByText('Day cleared', { exact: true })).toBeVisible();
  await expect(page.getByTestId('celebration')).toHaveCount(0);
});
