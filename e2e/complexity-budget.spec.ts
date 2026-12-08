import { expect, test, type Page } from '@playwright/test';
import { withDay } from '../src/domain/data';
import type { State } from '../src/domain/model';
import { editBlock, makeBlock } from '../src/domain/planner';
import { setRotation } from '../src/domain/rotation';
import { DENSE_TODAY, denseState } from './support/dense-state';
import { seed } from './support/storage';
import { openMore } from './support/today';

// The complexity budget (docs/DESIGN_SYSTEM.md): limits that keep the app calm. A change that hits
// one folds or removes something; it does not raise the number.

/** The budget: the most top-level sections Today shows. */
const TODAY_SECTION_BUDGET = 7;
/** The budget: the tab bar has exactly these. */
const TAB_BUDGET = 3;
/** The budget: the most switches Settings holds, folded sections included. */
const SETTINGS_SWITCH_BUDGET = 1;

// 9:00 on Monday, November 9 in New York, whatever timezone the test runner is in.
const NINE = new Date('2026-11-09T09:00:00-05:00');

test.use({ timezoneId: 'America/New_York' });

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (error) => {
    throw error;
  });
});

/** Today's main column: the scroll view's content, which holds every top-level block. */
const column = (page: Page) => page.getByTestId('today-column').locator(':scope > div');

/** The column's own sections. One nested inside another (the Tomorrow preview) is not counted. */
const sections = (page: Page) => column(page).locator(':scope > [data-testid="today-section"]');

/**
 * The text of everything in Today's main column that lacks the section marker. A block without it
 * would not be counted, so there must be none. Loose text is listed too: native refuses it there.
 */
function unmarked(page: Page): Promise<string[]> {
  return column(page).evaluate((main) =>
    Array.from(main.childNodes)
      .filter(
        (node) =>
          !(node instanceof Element && node.getAttribute('data-testid') === 'today-section'),
      )
      .map((node) => node.textContent ?? ''),
  );
}

/** Waits for Today's last block, so everything above it has been drawn. */
async function openToday(page: Page, state: State) {
  await seed(page, state, { clock: NINE, route: '/' });
  await expect(page.getByTestId('today-list')).toBeVisible();
  await expect(page.getByRole('button', { name: /^More for today/ })).toBeVisible();
}

test('the seeded clock is Monday 9:00 in New York wherever the tests run', async ({ page }) => {
  expect(NINE.toISOString()).toBe('2026-11-09T14:00:00.000Z');
  await openToday(page, denseState());
  expect(await page.evaluate(() => [new Date().getDay(), new Date().getHours()])).toEqual([1, 9]);
});

test('Today stays within its section budget', async ({ page }) => {
  await openToday(page, denseState());
  expect(await unmarked(page)).toEqual([]);
  expect(await sections(page).count()).toBeLessThanOrEqual(TODAY_SECTION_BUDGET);
});

/** Adds a block that is still waiting for a time, which the dense day has none of. */
function withParcel(state: State): State {
  const day = editBlock(
    state.days[DENSE_TODAY],
    makeBlock(`${DENSE_TODAY}:manual:errand`, 'Pick up the parcel', null, 30),
    state.settings,
  );
  return withDay(state, day);
}

test('blocks added by hand are counted as sections too', async ({ page }) => {
  // With a block waiting for a time, that section is drawn too.
  await openToday(page, withParcel(denseState()));
  for (const name of ['Schedule', 'Needs a time'])
    await expect(sections(page).filter({ has: page.getByRole('heading', { name }) })).toHaveCount(
      1,
    );
  expect(await unmarked(page)).toEqual([]);
  expect(await sections(page).count()).toBeLessThanOrEqual(TODAY_SECTION_BUDGET);
});

test('two rotations resting on the busiest day stay within the budget', async ({ page }) => {
  // The dense day with a block waiting for a time, and two rotations that rest on Mondays.
  let state = withParcel(denseState());
  for (const [id, title] of [
    ['strength', 'Strength'],
    ['running', 'Running'],
  ]) {
    const workout = `${id}-a`;
    state = setRotation(
      {
        ...state,
        programs: [
          ...state.programs,
          {
            id,
            title,
            group: title,
            goalIds: [],
            routines: [
              {
                id: workout,
                title: `${title} session A`,
                duration: null,
                weekdays: [2],
                preferredStart: null,
                enabled: true,
                fixed: false,
                steps: [],
                bundledInto: null,
                checklist: true,
              },
            ],
          },
        ],
      },
      id,
      { order: [workout], restDays: [1], startWith: null },
      NINE.toISOString(),
    );
  }
  await openToday(page, state);
  // Each rotation still has its own line and its own way to train anyway.
  await expect(page.getByTestId('rest-day')).toHaveText([
    /^Strength · rest day · next up: Strength session A/,
    /^Running · rest day · next up: Running session A/,
  ]);
  for (const title of ['Strength', 'Running'])
    await expect(
      page.getByRole('button', { name: `Train ${title} today instead of resting` }),
    ).toBeVisible();
  await expect(page.getByTestId('housekeeping')).toBeVisible();
  expect(await unmarked(page)).toEqual([]);
  expect(await sections(page).count()).toBeLessThanOrEqual(TODAY_SECTION_BUDGET);
  await page.screenshot({ path: 'test-results/budget-two-rest-days.png' });
});

test('a wrapped section does not hide unmarked blocks elsewhere in the column', async ({
  page,
}) => {
  await openToday(page, denseState());
  // Stands in for a change that wraps the hero and adds a block without the marker.
  await sections(page)
    .first()
    .evaluate((hero) => {
      const column = hero.parentElement!;
      const wrapper = document.createElement('div');
      column.replaceChild(wrapper, hero);
      wrapper.appendChild(hero);
      const stray = document.createElement('div');
      stray.textContent = 'Stray block';
      column.appendChild(stray);
    });
  const found = await unmarked(page);
  expect(found).toHaveLength(2);
  expect(found).toContain('Stray block');
});

test('sections nested inside a section are not counted again', async ({ page }) => {
  await openToday(page, denseState());
  const closed = await sections(page).count();
  await openMore(page);
  // The Tomorrow preview is marked too, but it sits inside More, not in the column.
  await expect(page.getByRole('button', { name: /^Tomorrow, / })).toBeVisible();
  expect(await sections(page).count()).toBe(closed);
});

test('the welcome card on an empty device is a counted section', async ({ page }) => {
  // Nothing is seeded: a browser with nothing saved is an empty device.
  await page.goto('/');
  await expect(sections(page).filter({ has: page.getByTestId('welcome') })).toHaveCount(1);
  expect(await unmarked(page)).toEqual([]);
});

test('the tab bar keeps to its budget', async ({ page }) => {
  await openToday(page, denseState());
  await expect(page.getByTestId('tab-bar').getByRole('link')).toHaveCount(TAB_BUDGET);
});

test('Settings holds no more switches than its budget', async ({ page }) => {
  await seed(page, denseState(), { clock: NINE, route: '/settings' });
  await expect(page.getByTestId('about')).toBeVisible();
  // Every fold is opened, so a switch cannot hide in one.
  const folded = page.getByRole('button', { expanded: false });
  await expect(folded.first()).toBeVisible();
  while (await folded.count()) await folded.first().click();
  expect(await page.getByRole('switch').count()).toBeLessThanOrEqual(SETTINGS_SWITCH_BUDGET);
});
