# Features

What the app does and the terms it uses. The rules behind them are in [decisions/](decisions/README.md), and the stored shapes are in [DATA_MODEL.md](DATA_MODEL.md). The domain tests in `src/domain/__tests__` hold the full behavior, edge cases included.

## The idea

Long-term goals are served by **programs** (strength training, a study plan, a morning routine). A program holds **routines**, each with its own schedule and way of recording. Each day, the routines that are due become **objectives** on Today. Done, Skip and Undo record what actually happened, and Progress reads those records back so the plan can be adjusted.

The app favors a few meaningful objectives over many checkboxes, keeps missing data missing (a blank is never zero), and treats rest days as part of the plan.

## Screens

Three tabs, each answering one question:

| Tab      | Question              | What it shows                                                                                                         |
| -------- | --------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Today    | What do I need to do? | A summary card (yesterday, the last seven days, how close today is to cleared), then one list in the order of the day |
| Programs | What am I following?  | Every program and routine, where objectives are created, edited and paused                                            |
| Progress | Am I improving?       | One time range for every chart, key figures, line and column charts of recorded values, and a weekly review           |

Week is a screen, not a tab: it opens from the "This week" link on Today's summary card. It is a read-only Monday to Sunday agenda, with each day's done count and projected workouts. Settings opens from the header. Trading opens as a page above the tabs.

## Only what you use

Today, habits, workouts and Progress are always on. Study, trading, money, weight, timed blocks (Generate day and Replan), circuits and career show only while an active (not paused) routine uses them, and come back by themselves when one is added. One rule decides it, `areasInUse` in `src/domain/features.ts`, and every screen asks it: Progress tiles and cards, the weigh-in and money check-in records, Today's Generate day and Replan, and the tomorrow preview's timed note. Nothing is deleted or changed in what is saved. Trading is the one area that stays while its routine is paused, so a paused practice keeps its page.

## Objective types

| Type                  | Completing it records                                  |
| --------------------- | ------------------------------------------------------ |
| Simple habit          | Done or Skip                                           |
| Alternating habit     | Done or Skip on the day's variant (A, B, A, B by date) |
| Timed session         | Done or Skip on a block placed on the clock            |
| Strength workout      | Working sets in a workout session                      |
| Timed circuit         | One session when an interval run reaches its end       |
| Study session         | One tap, or a timed session of stages                  |
| Body weight           | One measurement per date                               |
| Money review          | Three balances (cash, savings, debt)                   |
| Duration activity     | Activity type and actual minutes                       |
| Rule-adherence review | Checkpoints and any broken rule                        |
| Trading review        | Eight PASS or FAIL items and any hard violation        |

A record and the Done it earns are saved together, so neither exists without the other. Deleting a record asks once first. Deleting a weight or money review that completed its objective offers to undo that Done in the same save, or to keep it Done; the confirm names the objective and its day and says when that day would no longer count as cleared, and for a past day it recommends keeping the Done (`undoEffect` in `src/domain/objectives.ts`).

## Workout targets, records and summary

- **Target.** Each exercise with an earlier session shows "Last … · Try …" for the next open set: what that set was last time, and what it suggests now (`setSuggestion`, what one tap logs). Today's row for the workout shows the first exercise's target ("Bench press: try 185 × 8") until a set is logged.
- **Records** (`setRecord` in `src/domain/workouts.ts`). A set is a record when it beats every finished session before it, in load or in estimated one-rep max (Epley: load × (1 + reps / 30), to the nearest 0.5). A tie is not a record, bodyweight sets never count, an exercise's first session has nothing to beat, and loads in the other unit are converted first, without rounding. In the sheet it must also beat the sets already done that day, in this workout or another. It shows on the set once its save succeeds. The celebration's lift best compares loads the same way, against earlier days.
- **Summary.** Finishing shows the sets done, the records, the total volume (load × reps) with the change from the last finished session of the same workout, and the target for next time of the plan's first exercise. Nothing about records or the summary is saved: all are read from the sessions.

## Scheduling

- **Weekdays and repeats.** `onItsDays` in `src/domain/repeat.ts` is the one due-day rule: the date's weekday is one of the routine's weekdays, in one of its repeat weeks (weekly, or every 2 to 12 weeks). No default weekday is invented.
- **Rotations.** A program can rotate its workouts with rest weekdays. The next workout is derived from the latest completed one, never stored. Only the actual day gets its workout; later days show a projection. Skip on a rotation workout rests the program for the day, and the workout moves to the next training day. A rest day reads "Rest day · next up: …" on Today with a small Train anyway; once the day is cleared, Train anyway waits in More for today, so a finished day offers no more work above the fold.
- **Companions.** A routine can follow certain workouts (a stretch after leg day) and is due wherever they are.
- **Bundled steps.** A routine can appear as a step inside a session of its program. Day Cleared counts the steps, not the parent.
- **Optional objectives** are encouraged but never required.
- **Timed sessions.** A checklist item never holds a time. A timed session has a duration, a preferred start and an optional window. **Generate day** places sessions between the day's start and bedtime, around work hours and meetings. One that cannot be placed says why. **Replan** moves flexible blocks into free slots from now on.
- **Moving workouts.** A planned workout and the later ones in its program can move forward a day, with a preview. The move applies completely or not at all, and can be reversed exactly.
- **The order of the day.** One ordering rule (`dayListOrder` in `src/domain/day-order.ts`) sorts Today and the large widget. Changing the order rewrites no history.
- **Blocks added by hand** can be deleted on today or later, after one confirm; the plan they left is kept as a revision (`removeBlock` in `src/domain/planner.ts`). A routine's occurrence is skipped or paused instead.
- **Paused routines** wait behind a closed Paused fold in their program card, and a program with everything paused moves into a Paused programs fold at the foot of Programs. The folds close on every visit, a search shows everything, and with nothing active (a setup imported all paused) nothing is folded.
- **Browsing.** Opening a past date creates nothing, and routine edits apply to today and later only ([ADR 4](decisions/0004-history-is-never-rewritten.md)).

## Day Cleared and streaks

A day is **cleared** when at least one required objective is done, every other required objective that is not skipped is done, and no due timed session is unplaced. A day where every required objective was skipped stays open. One function decides it everywhere ([ADR 3](decisions/0003-one-rule-for-day-cleared.md)).

| Outcome      | When                                                              |
| ------------ | ----------------------------------------------------------------- |
| Cleared      | The rule above holds                                              |
| Protected    | Not cleared, and the day has an explicit excuse (illness, travel) |
| Nothing due  | The day is saved, but nothing required was due                    |
| Not recorded | A past date that was never opened                                 |
| Open         | Something is due and the day is not cleared                       |

- **Day Clear streak.** A cleared day adds one, a protected day holds the run, and Nothing due and Not recorded change nothing. An open day that can no longer be finished ends the run.
- **Finish yesterday.** While yesterday is saved, open and not protected, a line at the top of Today's hero card says how much is still open there and opens it, where ticks and Skip work as on Today. Clearing it keeps the run with no other step, since the streak is read from the days. Only yesterday is offered, never an older day or the demo, and an x hides the line until the app is next launched. On yesterday's page the morning anchor can be corrected too.
- **Month.** The streak details show a month of days, Monday first: a cleared day is a seal, a protected day a ringed date, and today is ringed. Every other day shows its date faintly, never as a miss. One line counts the days cleared in the month; arrows go back to the first recorded month, and tapping a day opens it.
- **Study streak.** Stricter and separate: a scheduled study day that was skipped or left open ends it. It is judged from the schedule the plan recorded for that date, never from today's settings.
- **Trading clean-session streak.** Counted from reviewed sessions only, never from profit.
- **Morning anchor.** One plain checklist routine can carry an "Up by" time. Progress shows how often it was ticked on time over the last seven mornings. The app never tracks or infers sleep.
- **A clean page.** On a Monday or the 1st of a month, after three or more days without a cleared day and with no run going, Today's summary card reads "New week, clean page" or "New month, clean page". It is one line, with no button.
- **Celebration.** One celebration plays when a save on Today clears the day, in one of three sizes read from the records. An ordinary clear is short and says what the run grew from. The first clear after a missed day says Back on track. When the Day Clear run reaches 3, 7, 14, 30, 66, 100, 200 or 365 days, or a later hundred, the number counts up in gold with its own burst and haptic, and day 66 notes that this is about how long a new habit takes to run on its own. A lift best or the best week in four is listed in gold. Nothing about it is saved, and there are no points, badges or leaderboards.

Streaks and progress moments are derived from records on every read, so Undo and edits to past days recalculate them.

## Progress

Charts plot recorded values only: no interpolation, no invented points and no scores. Each chart has a plain sentence above it ("95% of required objectives done in the last 4 weeks"), can be read by pressing and dragging, and has a list view for VoiceOver. A weekly review records one deliberate adjustment, or a choice to change nothing.

The key figures sit in tiles with a small sparkline. A tile that adds up days (Days cleared, Study days) ends its line on the last finished week, or over a year on the last finished four weeks, because the span in progress is only part of one, and says that span in words ("This week so far · 2", or "Last 4 weeks so far · 6" over a year) once it has something and is not the whole figure. The Day Clear streak's line ends on today. These three lines need three points; with fewer the tile shows its figure alone. The streak tile shows the run and the best run, never a change against a range ago, since a run that restarts would only ever count down. Other tiles compare with the previous range in the same units on both sides; over a year, a tile with nothing a year before shows its figure alone. Body weight says which way it moved since the first weigh-in, in the unit it is shown in ("Down 3.2 lb since Sep 30"), and never calls it progress or a setback.

### Routine history

One routine has its own page, `/routine?id=…`, opened from the History button in the routine's editor in Programs or by tapping its bar in the Habits card on Progress. It is read-only: opening it saves nothing, and it adds no streak, score or badge. It shows the routine's title, program and schedule in words, then a range (4 weeks, 12 weeks, 1 year, held on the page only) with one sentence in the habit bar's wording ("Done on 18 of 22 days in the last 12 weeks", or "Nothing recorded in the last 12 weeks") and "Last done Oct 20". Done and due are the Habits card's own counts (`habitCounts` in `src/domain/progress.ts`, reading `recordedDaysOf`, and the study calendar for required study routines), so the page can never count differently from the bar.

Below it is a month calendar, Monday first, built like the Day Clear month: done days filled, skipped days a ring, today ringed, every other day a faint date, never shown as a miss. Arrows go back month by month to the first month the routine was recorded, and tapping a day opens it on Today. Every day has a VoiceOver label ("November 3, done"). A required study routine shows done days only, since its calendar cannot tell a skip from a miss.

Routines that keep a record also list their last five, newest first, in the words used elsewhere: a strength workout's finished sets (`setsText`), a timed circuit, a study session, a duration activity, a weigh-in and a money check-in. A checklist keeps none, and trading reviews are left out: Trading has its own screens.

## Trading

A rules-based session checklist for a trader who wants to keep a written process. It never connects to a broker or reads a market, and every figure is the trader's own report.

The built-in rules (shown on **Rules & GEX**, from `src/domain/trading-rules.ts`) describe one higher-timeframe method, and the cockpit's typed checks follow them. The terms, as the app uses them:

- **HTF and LTF:** the higher and lower timeframe. The HTF candle sets the direction; the LTF only chooses the entry.
- **Daily candle:** the futures trading day, which opens at 6:00 PM New York time. A session belongs to its candle, never to the phone's date (`src/domain/market-clock.ts`).
- **GEX:** options gamma-exposure levels, which the trader reads from an outside source. The app stores no levels: it knows the two lock windows when a reading is valid (6:00 PM to 12:30 AM and 9:30 AM to 4:00 PM New York time) and records which one a plan was made under.
- **CISD:** a change in the state of delivery, a structure shift used to confirm an entry. A single wick or tap never confirms one.

**My Trading Strategy** is the trader's own method as text, started from five generic prompts. It is reference text, not rules the cockpit enforces; the one link is that Setup B cannot complete until its retake rule is written there.

- **Preparation**, before the session: the higher-timeframe bias, a one-line reason, a target and an invalidation price.
- **Your limits**, set outside the session: the instrument's point value and tick, a fixed dollar risk per trade, a thesis budget, a daily loss limit, a contract limit and a cooldown length. Position size is computed from the fixed risk and the structural stop.
- **The live screen** shows one status from `tradeStatus` ([ADR 10](decisions/0010-trading-status-table.md)): a wait, a restriction, a cooldown, a stop or "setup checks complete". It never says a trade is approved. **I FEEL RUSHED** starts a cooldown at any time.
- **At most two attempts per thesis** (two unless the trading profile sets one). A new thesis never resets losses, cooldowns or stops.
- **Practice only** until live trading is turned on in Your limits. A restore always turns it off again.
- **Review** after the session: eight PASS or FAIL items. A session is clean only with all eight and no hard violation.

These restrictions are app-level and tamper-evident, not a broker lockout. The broker's own daily loss limit and position limits are the controls that can stop an order.

## Widgets

- **Today** (small and medium): the current or next public timed objective, or the next open public objective on the list. Day Cleared status appears only if turned on in Settings, and a restore turns it off. On the Lock Screen (inline, rectangular and circular) it shows only the morning anchor's "Up by" time.
- **Today list** (large): up to seven public, required objectives in the order of the day. On iOS 17 or later a one-tap objective can be ticked there, and the app records it on the next open.

What each widget may show is in [DATA_PRIVACY.md](DATA_PRIVACY.md#home-screen-widgets).

## Data on the device

- **Backup and restore.** A versioned JSON file of the whole state, saved through the share sheet. Restore validates the file and previews, in counts and labels, what it would replace before anything changes.
- **Analysis export.** A CSV or JSON file of chosen categories and dates. It cannot be restored.
- **Setup import.** A `life-os-setup-v1` file merges programs and routines into the device, previewed from a dry run. It never touches recorded history.
- **One housekeeping line.** Today shows at most one quiet line, never a notification, in this order: the weekly review (from Sunday 3 PM through Monday, for a week with at least four recorded days and no review, never beside an open money review), a backup that is due, then a backup above 70% of its 20 MB limit. The backup line exports in one tap; on iPhone, Saved it records the backup and Not now hides the line until the next launch. The size is measured only when Backup or Settings opens.
- **Load my setup** on the empty Today opens Files and previews the setup in place: two taps from an empty device.
- **Study reminders** are the only notifications: local, opt-in and never naming a private objective.

## The demo

**Explore demo**, on the empty Today, loads six weeks of a fictional person's records: twelve goals, a strength rotation with companions, a timed circuit, study, a weigh-in, a weekly money review and paused trading practice. The data is built on the device by `src/domain/demo.ts` through the same functions the app uses when someone taps Done, so it is deterministic for a date. Every screen carries the tag "DEMO · fictional person and records".

Editing a program, routine or goal inside the demo keeps it the demo, tag and all (`nextSource` in `src/domain/model.ts`), so its fictional history is never relabeled as yours. To leave it, **Start tracking** keeps the demo's programs, with any edits, as your own and clears its history. Settings → Reset this device's plan returns to the empty app.

## Not built

- Sync, accounts, a backend, analytics or an AI service ([ADR 1](decisions/0001-local-first-no-backend.md)).
- External calendars, HealthKit, bank or broker connections, and market data.
- Android ([ADR 2](decisions/0002-ios-only-web-for-tests.md)).
- Sleep tracking, mood scores or trends, and engagement mechanics beyond the three streaks. A life-log entry can carry an optional self-rated mood and energy, but nothing charts or scores them.
