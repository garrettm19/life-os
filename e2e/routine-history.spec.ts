import { test, expect, type Page } from '@playwright/test';
import { demoState } from '../src/domain/demo';
import { chooseRange } from './support/progress';
import { savedText, seed } from './support/storage';

// A routine's History page on the demo: from a Progress habit bar and from the routine's editor in
// Programs. The browser clock is Monday, November 9, 2026, 9:00, the demo's last day.

const TODAY = '2026-11-09';
const NINE = new Date(2026, 10, 9, 9);

test.use({ timezoneId: 'America/New_York' });

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (error) => {
    throw error;
  });
});

/** The top habit bar: its routine's title and the days it says, in the bar's own words. */
async function topBar(page: Page) {
  const bar = page.getByTestId('habit-bar').first();
  await bar.scrollIntoViewIfNeeded();
  const label = (await bar.getAttribute('aria-label'))!;
  const match = /^(.+?)(?:, optional)?: done on (\d+) of (\d+) days?, \d+%$/.exec(label)!;
  return { bar, title: match[1], done: Number(match[2]), due: Number(match[3]) };
}

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

test('a habit bar opens the routine page: its sentence, a month back, and a day opens on Today', async ({
  page,
}) => {
  await seed(page, demoState(TODAY), { clock: NINE, route: '/review' });
  const { bar, title, done, due } = await topBar(page);
  const before = await savedText(page);
  await bar.click();
  await expect(page).toHaveURL(/\/routine\?id=/);
  await expect(page.getByRole('heading', { name: title, exact: true }).first()).toBeVisible();
  // Progress stays mounted under the page, so the page's own tag is the top one.
  await expect(page.getByText('DEMO · fictional person and records').last()).toBeVisible();
  await expect(page.getByTestId('routine-program')).not.toBeEmpty();
  await expect(page.getByTestId('routine-schedule')).not.toBeEmpty();
  // The same count as the bar, in the bar's words; the range is held here, starting at 4 weeks.
  await expect(page.getByTestId('routine-sentence')).toHaveText(
    `Done on ${done} of ${days(due)} in the last 4 weeks`,
  );
  await expect(page.getByTestId('routine-last-done')).toHaveText(/^Last done [A-Z][a-z]{2} \d+/);
  await chooseRange(page, '12 weeks');
  await expect(page.getByTestId('routine-sentence')).toHaveText(/ in the last 12 weeks$/);
  // The calendar opens on this month; every day has its own VoiceOver label.
  await expect(page.getByTestId('routine-month')).toHaveText('November');
  await expect(page.getByTestId('routine-day:2026-11-09')).toHaveAttribute(
    'aria-label',
    /^November 9, (today|today, done|today, skipped)$/,
  );
  await expect(page.getByTestId('routine-day:2026-11-03')).toHaveAttribute(
    'aria-label',
    /^November 3, (done|skipped|nothing recorded)$/,
  );
  // Back a month, to the first month the routine was recorded.
  await page.getByRole('button', { name: 'Show October', exact: true }).click();
  await expect(page.getByTestId('routine-month')).toHaveText('October');
  await expect(page.getByTestId('routine-day:2026-10-15')).toHaveAttribute(
    'aria-label',
    /^October 15, (done|skipped|nothing recorded)$/,
  );
  await page.screenshot({ path: 'test-results/routine-history.png' });
  // Tapping a day opens it on Today, as Week does.
  await page.getByTestId('routine-day:2026-10-15').click();
  await expect(page).toHaveURL(/date=2026-10-15/);
  // Opening the page and a day saved nothing.
  expect(await savedText(page)).toBe(before);
});

test('a routine that keeps records lists its last five, newest first; a checklist lists none', async ({
  page,
}) => {
  const state = demoState(TODAY);
  const workout = state.workoutSessions
    .filter((s) => s.status === 'completed')
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const sessions = state.workoutSessions
    .filter((s) => s.routineId === workout.routineId && s.status === 'completed')
    .sort((a, b) => b.date.localeCompare(a.date));
  expect(sessions.length).toBeGreaterThan(0);
  const routines = state.programs.flatMap((p) => p.routines);
  const titleOf = (id: string) => routines.find((r) => r.id === id)!.title;
  // Opened from its habit bar, as a user does.
  const openFromProgress = async (title: string) => {
    await page.goto('/review');
    // The habit bars first, so the count below sees "Show all" when the card has one.
    await expect(page.getByTestId('habit-bar').first()).toBeAttached();
    const all = page.getByRole('button', { name: /^Show all \d+ habits$/ });
    if (await all.count()) await all.click();
    await page.getByRole('button', { name: new RegExp(`^${title}(, optional)?:`) }).click();
    await expect(page.getByTestId('routine-sentence')).toBeVisible();
  };
  await seed(page, state, { clock: NINE });
  await openFromProgress(titleOf(workout.routineId));
  const records = page.getByTestId('routine-record');
  await expect(records).toHaveCount(Math.min(5, sessions.length));
  // Newest first, each in words with its date.
  const lift = workout.exercises.find((e) => e.sets.some((s) => s.done))!;
  await expect(records.first()).toHaveAttribute('aria-label', /^[A-Z][a-z]{2} \d{1,2}: /);
  await expect(records.first()).toContainText(lift.name);
  const checklist = routines.find((r) => r.checklist && !r.capture && !r.study)!;
  await openFromProgress(checklist.title);
  await expect(page.getByTestId('routine-recent')).toHaveCount(0);
});

test('the routine editor in Programs has a History button that opens the same page', async ({
  page,
}) => {
  await seed(page, demoState(TODAY), { clock: NINE, route: '/review' });
  const { title } = await topBar(page);
  await page.goto('/programs');
  await page.getByRole('button', { name: `Configure ${title}`, exact: true }).click();
  await page.getByRole('button', { name: `History of ${title}`, exact: true }).click();
  await expect(page).toHaveURL(/\/routine\?id=/);
  await expect(page.getByRole('heading', { name: title, exact: true }).first()).toBeVisible();
  await expect(page.getByTestId('routine-sentence')).toBeVisible();
});

test('the page is its own address: opened directly and reloaded, it shows the same routine', async ({
  page,
}) => {
  const state = demoState(TODAY);
  const routine = state.programs.flatMap((p) => p.routines)[0];
  await seed(page, state, { clock: NINE });
  await page.goto(`/routine?id=${encodeURIComponent(routine.id)}`);
  const heading = page.getByRole('heading', { name: routine.title, exact: true }).first();
  await expect(heading).toBeVisible();
  await expect(page.getByTestId('routine-sentence')).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(new RegExp(`/routine\\?id=${routine.id}`));
  await expect(heading).toBeVisible();
  await expect(page.getByTestId('routine-sentence')).toBeVisible();
});

test('History with unsaved edits asks first, and opens the page once they are discarded', async ({
  page,
}) => {
  await seed(page, demoState(TODAY), { clock: NINE, route: '/review' });
  const { title } = await topBar(page);
  await page.goto('/programs');
  const before = await savedText(page);
  const name = page.getByLabel('Routine name', { exact: true });
  // History with an edit: the discard question, then the page.
  await page.getByRole('button', { name: `Configure ${title}`, exact: true }).click();
  await name.fill(`${title} renamed`);
  await page.getByRole('button', { name: `History of ${title}`, exact: true }).click();
  await expect(page.getByText('Discard your changes to this routine?')).toBeVisible();
  await page.getByRole('button', { name: 'Discard changes', exact: true }).click();
  await expect(page).toHaveURL(/\/routine\?id=/);
  await expect(page.getByRole('heading', { name: title, exact: true }).first()).toBeVisible();
  expect(await savedText(page)).toBe(before);
  // The ordinary Close still just closes, even after History asked once.
  await page.goto('/programs');
  await page.getByRole('button', { name: `Configure ${title}`, exact: true }).click();
  await name.fill(`${title} renamed`);
  await page.getByRole('button', { name: `History of ${title}`, exact: true }).click();
  await page.getByRole('button', { name: 'Keep editing', exact: true }).click();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: 'Discard changes', exact: true }).click();
  await expect(page.getByRole('button', { name: `Configure ${title}`, exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/programs$/);
  expect(await savedText(page)).toBe(before);
});

test('a day still to come shows its date but is not a button', async ({ page }) => {
  const state = demoState(TODAY);
  const routine = state.programs.flatMap((p) => p.routines)[0];
  await seed(page, state, { clock: NINE, route: `/routine?id=${routine.id}` });
  const later = page.getByTestId('routine-day:2026-11-20');
  await expect(later).toHaveAttribute('aria-label', 'November 20, still to come');
  await expect(later).toHaveText('20');
  await expect(later).not.toHaveAttribute('role', 'button');
  await expect(page.getByRole('button', { name: 'November 20, still to come' })).toHaveCount(0);
  await expect(page.getByText('Opens this day on Today.')).toHaveCount(0);
  await expect(later).not.toHaveAttribute('aria-describedby', /./);
  await later.click();
  await expect(page).toHaveURL(/\/routine\?id=/);
  // A past day is still a button that opens on Today.
  await expect(
    page.getByRole('button', { name: /^November 3, (done|skipped|nothing recorded)$/ }),
  ).toHaveCount(1);
});

test('a range of only skips says so in neutral words, and keeps its 0 of 0 tally', async ({
  page,
}) => {
  const state = demoState(TODAY);
  const id = 'demo-mobility';
  // Every Mobility occurrence in the last 4 weeks is gone except three past ones, all skipped.
  const from = '2026-10-13';
  let kept = 0;
  for (const date of Object.keys(state.days).sort().reverse()) {
    if (date < from || date > TODAY) continue;
    const day = state.days[date];
    const keep = date < TODAY && kept < 3 && day.blocks.some((b) => b.routineId === id);
    day.blocks = day.blocks.filter((b) => b.routineId !== id || keep);
    if (keep) {
      kept++;
      for (const b of day.blocks) if (b.routineId === id) b.status = 'skipped';
    }
  }
  expect(kept).toBe(3);
  await seed(page, state, { clock: NINE, route: `/routine?id=${id}` });
  await expect(page.getByTestId('routine-sentence')).toHaveText(
    'All 3 recorded days were skipped in the last 4 weeks',
  );
  await expect(page.getByText('Nothing recorded in the last 4 weeks')).toHaveCount(0);
});

test('a circuit with skipped intervals reads its length as planned, not as time done', async ({
  page,
}) => {
  const state = demoState(TODAY);
  const template = state.intervalSessions[0];
  state.intervalSessions.push({
    ...template,
    id: 'interval-skips',
    occurrenceId: null,
    date: TODAY,
    startedAt: '2026-11-09T13:16:00.000Z',
    finishedAt: '2026-11-09T13:30:00.000Z',
    plannedSeconds: 840,
    skipped: ['a', 'b'],
  });
  await seed(page, state, { clock: NINE, route: `/routine?id=${template.routineId}` });
  await expect(page.getByTestId('routine-record').first()).toContainText(
    'Circuit 14:00 planned · 2 intervals skipped',
  );
});
