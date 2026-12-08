# Design system

The direction for every change to Today, workouts and Progress is [design/DIRECTION.md](design/DIRECTION.md). Where it disagrees with this document, it wins.

One visual system: warm paper in light and warm charcoal in dark, following the phone's appearance, with cards that have soft depth, one warm accent for what is happening now and one green for done. Type is the system's own. Tokens live in `src/ui/theme.ts`, motion in `src/ui/motion.tsx`, and shared components in `src/ui/components.tsx`, `src/ui/list.tsx` and `src/ui/mission.tsx`.

<p>
  <img src="images/today-light.png" alt="Today in light appearance" width="220">
  <img src="images/today-dark.png" alt="Today in dark appearance" width="220">
</p>

## Principles

- **Usability over decoration.** Where the two conflict, the clearer layout wins.
- **Show only what is in use.** The tab bar is Today, Programs and Progress. An optional area (study, trading, money, weight, timed blocks, circuits, career) draws nothing until an active routine uses it: screens ask `areasInUse` (`src/domain/features.ts`) and never check routine types themselves.
- **One meaning per color.** Ember (`accent`) means now: the next objective, today, the selected tab. Fern (`done`) means done. Gold (`best`) means a record or a milestone, and nothing else. They never swap. Red marks errors, a broken rule and the edge of a confirm before a saved record is deleted, nothing else; a missed day or a skip is never red. A past day that was not cleared is never Ember either: its line is secondary text on the quiet fill, and Not cleared in the streak details is faint and regular, quieter than a green Cleared.
- **Neutral primaries.** The primary button is filled in the text color, so green stays the reward and Ember stays "now".
- **Each figure once**, with its chart beside it.
- **Real targets.** Every control is at least 44 × 44 pt, except the days of the 28-day study and trading calendars: each is 44 pt tall and spans its whole column, which can be narrower than 44 pt (at least 32 pt) on the smallest phones. Today's week rings do the same under 375 pt (see Rings).
- **Motion follows state.** Nothing loops or animates for its own sake, and Reduce Motion shows final states directly.
- **The everyday view stays short.** Useful detail that is not daily is folded one tap away.

## Complexity budget

Life OS wins by staying calm and simple, and each added feature makes a screen a little busier. Three limits make that cost visible, and `e2e/complexity-budget.spec.ts` fails when one is passed, checked on the dense synthetic state:

| Limit                                  | Budget    |
| -------------------------------------- | --------- |
| Top-level sections on Today            | At most 7 |
| Tabs in the tab bar                    | Exactly 3 |
| Switches in Settings, folds all opened | At most 1 |

**A task that hits a limit folds or removes something. It does not raise the number.**

A section is any block drawn directly in Today's main column: the hero card, the list card, a labelled section such as Needs a time, a single line. Each one is wrapped in `TodaySection` (`src/ui/today-section.tsx`), and the spec also fails on a block that is not. Rest-day lines share one section however many rotations are resting.

## Tokens

Every color token has a light and a dark value (`tokens.light`, `tokens.dark`). Screens never branch on the appearance: `palette` holds one adaptive color per token.

- **iOS:** each color is a `DynamicColorIOS`, which UIKit resolves for the current appearance, including inside shadows and symbol tints.
- **Web:** each color is a CSS variable. `src/app/+html.tsx` writes both appearances into the page head under `prefers-color-scheme`, so the static prerender is the same for everyone and hydration never mismatches.

| Token     | Light     | Dark      | Use                                              |
| --------- | --------- | --------- | ------------------------------------------------ |
| `canvas`  | `#F7F4EF` | `#100F0E` | The page                                         |
| `surface` | `#FFFFFF` | `#1C1A18` | Cards and sheets                                 |
| `fill`    | `#EFEAE3` | `#2A2724` | Control tracks, secondary buttons                |
| `label`   | `#1D1B18` | `#F5F1EB` | Primary text and the primary button              |
| `label2`  | `#5C564F` | `#B8B0A6` | Secondary text                                   |
| `label3`  | `#6B645C` | `#9A9187` | Small labels                                     |
| `accent`  | `#AE4E18` | `#FF9A57` | Ember: the active check, today, the selected tab |
| `done`    | `#1C7A50` | `#5FD3A6` | Fern: done checks, progress fills                |
| `best`    | `#7F5F00` | `#EFC553` | Gold: a record or a milestone                    |
| `danger`  | `#B3412E` | `#E08A76` | Errors and a broken rule                         |
| `chart`   | `#4A7FB8` | `#6FA6DE` | The series color of Progress charts              |

Each accent also has text, tint and edge steps (`accentText`, `accentTint`, `accentEdge`, and the same for `done` and `best`). The trading screens have their own `market` palette (bull, bear, a neutral blue and amber), used nowhere else and never meaning done or now.

**Contrast** follows the WCAG 2.2 formula. `src/ui/__tests__/theme.test.ts` checks every text color at 4.5:1 and every mark at 3:1 on each ground it sits on, in both appearances, and a browser test reads the rendered colors.

## Typography

All type is the system's: SF Pro for text and SF Pro Rounded (`ui-rounded`) for figures, with tabular digits. No font is bundled for text, and Dynamic Type and Bold Text come from the system. Chromium has no rounded face, so the browser preview shows the plain system font for figures.

| Style        | Face and size           | Use                                 |
| ------------ | ----------------------- | ----------------------------------- |
| `title`      | SF Pro Bold 34/41       | Screen titles                       |
| `sheetTitle` | SF Pro Bold 22/28       | Sheet titles                        |
| `heading`    | SF Pro Semibold 17/22   | Card and item headings              |
| `item`       | SF Pro Medium 17/22     | Objective titles                    |
| `body`       | SF Pro Regular 17/23    | Reading text                        |
| `caption`    | SF Pro Regular 14/19    | Status lines ("Done · 8:00 AM")     |
| `tag`        | SF Pro Bold 11/14, caps | Word tags such as DEMO and PRACTICE |
| `hero`       | SF Rounded Heavy 44/50  | "Day cleared"                       |
| `count`      | SF Rounded Heavy 28/32  | The day's count and streak figures  |
| `value`      | SF Rounded Heavy 21/26  | Recorded figures                    |

Source strings stay in sentence case; uppercase is a style, so accessible names and tests read the original words. Under Dynamic Type everything scales and wraps, with caps on a few titles so the layout holds.

## Layout and components

- A 4 pt grid, 20 pt page margins, and content centered at most 720 pt wide.
- Concentric corners: cards 24, panels 20, rows inside a card 18, fields 14. Buttons, chips and the tab bar are capsules.
- Cards have two warm shadows in light, and no shadow but a faint inner edge in dark.
- Every sheet and full-screen view carries its own `SafeAreaProvider`, because a native modal does not inherit the app's.
- The round objective check is a 30 pt circle in a 44 pt target: an outline when open, Ember for the next thing to do, solid Fern when done, dashed when skipped.
- An on/off setting is always a switch row with a caption saying what the current state means, never a button.
- Deleting a saved record (and removing a recorded study session or circuit) takes one small confirm (`ConfirmRemove`, `src/ui/confirm-remove.tsx`): the Delete button turns into a card with a `danger` edge, one line saying what happens, then the choice. The card comes fully into view with focus on its line, the sheet's Save is hidden while it is open, and Keep it puts focus back on Delete. One filled button marks the recommended choice: Keep it for a plain delete. When the record completed an objective, the line names the objective and its day, and says when that day would no longer count as cleared; "Delete and undo Done" is recommended, except on a past day it would un-clear, where "Delete, keep Done" is. The other choices, Keep it included, are tonal. Plan changes never use it.

## Rings

The day is a picture first and numbers second. `Ring` (`src/ui/ring.tsx`) is drawn with views, no drawing library: a track, an arc with round caps (two arcs past 180 degrees, sharing the Day Cleared seal's technique), and whatever the caller puts in the middle. It takes `progress` from 0 to 1, a size, a stroke width and theme tokens for track and fill (`fill` and `done` by default), and is read by the label the caller gives it; without one it is decoration.

- **The day ring** leads Today: 180 pt on a 390 × 844 screen, scaling with it between 140 and 200 pt. Its progress is required Done of required due, from `dayProgress` only. The middle says "4 of 6" in SF Rounded over "to clear the day"; once cleared the ring is full Fern around the seal's tick. A day of only skips says so there, and a day with nothing required has no ring.
- **The week** is seven rings about 30 pt across under their weekday letters: a cleared day a full Fern ring, a protected day its date ringed on the Fern tint, today its own progress on an Ember track (`accentEdge`, which keeps the Fern fill at 3:1), and every other day its date, faint. Each is a button that opens its day; today's, already open, opens the month in the streak details. Each target is 44 pt, except under 375 pt wide, where the card cannot hold seven such columns and they are at least 36 pt wide.
- **Under the week**, the run and the best ("12 days in a row · Best 21"), or the next step when no run is going: a broken run is never shown. On a Monday or the 1st of a month, after three or more days without a cleared day and with no run going, that line reads "New week, clean page" or "New month, clean page" (`freshStart`, derived and never saved). A tap opens the streak details.
- The day ring and the run are one VoiceOver element: "4 of 6 done, 2 to clear the day. 12 days in a row, best 21."
- A ring opens settled and fills on `spring` only when its progress grows after a save. When that save clears the day, the ring closes first, stopping at full without a bounce, and the celebration starts when it says it has closed, not after a set time. Under Reduce Motion both show their final state at once.

## Charts

Charts are drawn with views (`line-chart.tsx`, `bar-chart.tsx`, `habit-bars.tsx`, `chart-scale.ts`), not a chart library.

<img src="images/progress-chart.png" alt="A Progress chart with its plain-sentence headline" width="390">

- A trend is a line, a weekly total a column, and habits a sorted bar list. Never a second y axis, a pie or a donut.
- The y axis is labeled at round values (`niceScale`). Lines are drawn between recorded points only; a gap stays a gap.
- Pressing and dragging snaps a readout to the nearest point, and **Show as list** swaps the plot for rows that VoiceOver reads as sentences.
- With fewer than two points a card shows its headline and one line, never an empty frame.
- A tile's sparkline of totals leaves out the span still in progress, so it never ends on a dip early in the week; the tile gives that span so far in words instead, unless it is the whole figure.
- The Day Clear and Study sparklines need three points: two are a comparison, and a streak's two would draw a broken run as a fall.
- **Day calendars** (`DayGrid` in `study-calendar.tsx`; the Day Clear month in `dot-calendar.tsx`) are Monday-first grids whose days are each their whole column, 44 pt tall and at least 32 pt wide. Every state has a shape as well as a color, and a day that did not go well is never red: on the month, a cleared day is a Fern seal, a protected day a ringed date, today an Ember ring, and anything else its date in faint text. Each day is one VoiceOver button ("November 3, cleared").

## Motion

| Token (`motion`)      | Value                     | Used for                                 |
| --------------------- | ------------------------- | ---------------------------------------- |
| `spring`              | damping 18, stiffness 260 | A check filling, a segment, the tab pill |
| `enter`               | 220 ms                    | Sheets, the count roll                   |
| `press`, `pressScale` | 90 ms, 0.97               | Press-in                                 |
| `reveal`              | 520 ms                    | The Day Cleared panel                    |

- Today opens settled: nothing animates on launch or on changing dates.
- A check draws its tick only after its save succeeds, so unsaved work never shows as done.
- The one celebration plays when a save on Today clears the day: the seal closes, the streak rolls up, today's progress moments are listed and about 30 pieces of confetti fall once. Its size follows the tier below.
- A light haptic confirms a saved Done, and the success pattern marks Day Cleared. A milestone has its own: two heavy taps, then success. A saved set that is a lift record has another: two medium taps, then a heavy one. Haptics stay under Reduce Motion.

## Celebration tiers

The tier is `celebrationTier` (`src/domain/moments.ts`), read from the records each time and never saved, so Undo and edits change it.

| Tier      | When                                                                                                                      | What plays                                                                                                                                                                                  |
| --------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Clear     | Any other cleared day                                                                                                     | The seal, the streak rolling up, the week, what was achieved, a sparse confetti                                                                                                             |
| Comeback  | The first cleared day after a day left open past finishing. Protected, Nothing due and unrecorded days are not misses     | The same, with "Back on track" under the heading                                                                                                                                            |
| Milestone | The Day Clear run reaches a number in `MILESTONES` (3, 7, 14, 30, 66, 100, 200, 365), or a multiple of 100 after the last | The run counting up in gold in the seal's place, on a gold wash, with a gold and Fern burst and its own haptic. Day 66 adds one line: "About how long a new habit takes to run on its own." |

On any tier, a lift best and a best week (this week's cleared days pass each of the four weeks before it) are listed with their symbol on `bestTint`. Reduce Motion shows the final state: no confetti, no count, no roll. The words never mention a broken run, a miss or a loss.

## Workouts

- **Target line.** Under each exercise's name, "Last 185 × 8 · Try 185 × 8" for the next open set, over the quieter line with that session's date and sets. With no earlier session, only "No earlier session".
- **Record row** (`record-row.tsx`). A set that is a record turns `bestTint` with "PR · heaviest yet" or "PR · best estimated 1RM" in `bestText` under its fields. A stronger gold fades once; Reduce Motion shows the tinted row at once. It plays once and is not shown again when the sheet is reopened.
- **Summary** (`workout-summary.tsx`). Finish workout ends the sheet on one card: the sets done as its figure, the records on `bestTint`, the total volume against the last time this workout was done, and one line for next time. A day the workout cleared is celebrated after the sheet closes.

## Accessibility

- Labels say what changes: "Mark Morning done", "Skip …", "Undo …".
- React Native Web ignores `accessibilityState`, so switches, chips, segments and calendar days also expose `aria-checked` or `aria-selected`, and charts `aria-valuetext`.
- Grouped content reads as one: the hero card reads the day's count, the run and the best as one heading.
- Announcements follow saves: Day cleared, or a save or load failure, is spoken only after the save settles.
- Decoration (confetti, the celebration's symbols) is hidden from VoiceOver.

## Widgets

The widgets use the same tokens, SF Pro for words and SF Pro Rounded for times, with a card that settles from `surface` into `canvas`. Every word meets 4.5:1 and every colored symbol 3:1 on its ground, and the widget tests compute this for every state. On tinted and clear Home Screens, in StandBy and on the Lock Screen the system recolors widgets, so they set no color there and let text and symbols carry the meaning. What each widget may show is in [DATA_PRIVACY.md](DATA_PRIVACY.md#home-screen-widgets).

## Copy

- Plain, short, sentence-case words that say what a control does or what happened.
- Facts without blame: a missed day is a faint dot (on Today's week, its faint date), and a celebration never mentions a day not cleared.
- Counts are pluralized ("1 habit due", "2 habits due").
- No XP, levels, badges, points, leaderboards or motivational feeds.
