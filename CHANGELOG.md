# Changelog

All notable changes to Life OS are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow [Semantic Versioning](https://semver.org/). The saved data format (state, SQLite schema and backup) is versioned separately; see [docs/DATA_MODEL.md](docs/DATA_MODEL.md).

## Unreleased

### Changed

- Three tabs: Today, Programs and Progress. Week opens from a "This week" link on Today's summary card. Study, trading, money, weight, timed blocks, circuits and career show only while an active routine uses them, and return when one is added; nothing saved changes.
- Progress no longer suggests career or study work for a program whose study and career routines are all paused. In the browser, a Cmd, Ctrl, Shift, Alt or middle click on the Today tab no longer resets the screens of the tab it was clicked in.
- When more than one workout rotation rests on a day, their rest-day lines sit together on Today.
- Today shows the day as a ring that fills with each required Done and closes with a tick when the day is cleared, with the last seven days as small rings that each open their day, and the run and best under them. It replaces the headline sentence and the segmented bar; the celebration now plays once the ring has closed.

### Fixed

- Today no longer says the streak is held once a protected day has been cleared after all.
- A lift best in the celebration now counts earlier lifts in either unit and from another plan, so it agrees with the workout's records. Records compare loads before rounding, include sets of a workout left unfinished that day, and are listed once per lift across units. The summary's next-time line follows the workout plan.

### Added

- Workout wins: each exercise shows last time and a target, a set that is a lift record (heaviest, or best estimated one-rep max) turns gold with its own haptic as soon as it is saved, and Finish workout ends on a summary of the sets, records, total volume against last time and a line for next time. Today's workout row shows the first exercise's target. Nothing new is saved.
- The celebration now fits what the day was. A Day Clear run reaching 3, 7, 14, 30, 66, 100, 200 or 365 days (then every 100 after) counts up in gold with its own burst and haptic; the first clear after a missed day says Back on track; and a lift best or the best week in four is listed in gold. Nothing about it is saved.
- On a Monday or the 1st of a month after three or more days without a cleared day, with no run going, Today reads "New week, clean page" or "New month, clean page".
- A History page for one routine, from the History button in its editor on Programs or by tapping its bar on Progress: its schedule, how many days it was done in the last 4 weeks, 12 weeks or year (the same count as the habit bar), and a month calendar of done and skipped days that opens any day on Today. It only reads; nothing is saved by opening it.

## 1.5.0 - 2026-11-21

A calmer, more forgiving daily loop: an open yesterday can be finished from Today, the Day Clear streak has a month calendar, times can be typed as they are said, backups and setup take one tap, Progress no longer dips mid-week or shows a miss louder than a win, paused routines fold away on Programs, and saved records stay true through edits, unit changes and deletions. The saved data format is unchanged (version 5).

### Added

- Finish yesterday: while yesterday is still open, a line in Today's hero card says how much is left and opens that day, where ticking the rest keeps the Day Clear run. An x hides it; only yesterday is offered, never an older day or the demo.
- The Day Clear streak details show a month calendar: cleared days as seals, protected days ringed, today ringed in orange, and a line with the days cleared that month. Arrows go back month by month, and tapping a day opens it.
- On Sunday afternoon and Monday, Today asks "Two minutes on your week?" when the week has at least four recorded days and no review, and opens the review editor. It never shows for the demo or beside an open money review.
- Backup, Settings and Today say when a backup passes 70% of its 20 MB limit, before an export would be refused, and say plainly when it is over the limit.
- A block added by hand on Today can be deleted from its sheet, after one confirm, on today or later. The plan it left is kept as a revision; a routine's occurrence and a past day still only skip.

### Changed

- Programs lists each program's active routines first, with paused ones behind a closed Paused fold, and moves programs whose routines are all paused into a Paused programs fold at the foot. The folds close on every visit, a search shows everything, and a routine paused during a visit stays in place.
- Today shows at most one housekeeping line: the weekly review, a backup that is due, or a large backup, in that order.
- The backup reminder on Today exports in one tap. On iPhone, Saved it records the backup and Not now hides the line until the next launch.
- Load my setup on the empty Today opens Files and previews the setup in place, so a setup is restored in two taps; on an empty device, Today no longer shows More for today under the welcome card.
- The first clear after a run ended says Back on track in the celebration, and with no run going and nothing cleared this week Today's hero names the next step ("Clear today to start a new run").
- The streak details no longer list the last 14 days as rows, open with a four-line explainer (now behind About streaks) or repeat the best run in words.
- Deleting a saved record (a log entry, weight, money review, skill checkpoint or weekly review) asks once with a small card first, so nothing disappears on one tap. The card comes fully into view with focus on its line, Save steps aside while it is open, and Keep it returns to Delete. Removing a recorded study session or circuit uses the same card.
- Deleting a weight or money review that completed its objective names the objective and its day, says when that day would no longer count as cleared, and for a past day recommends keeping the Done.
- A past day that was not cleared reads as a quiet fact: its "Not cleared" line is secondary text instead of the orange "now" color, and Not cleared in the streak details is faint and regular, never louder than a green Cleared. Today, still in progress, keeps primary text there.
- A rest day on Today reads "Rest day · next up: Chest / Triceps" with a small Train anyway button, which moves under the line when the line needs the width. Once the day is cleared, Train anyway moves into More for today as a quiet action like those beside it, so a finished day stops offering more work.
- An untouched day shows its count once: "0/5" no longer sits beside "5 to clear the day". The goal line appears with the first Done without moving the list below it, and "One more to clear the day" and "Not on the list yet" still show.
- The Day Clear streak tile on Progress shows the run and the best run, without a "−2 vs 4 weeks ago" change. Over a year, a tile with nothing recorded a year before shows its figure alone.
- A study week with every day kept reads "all 5 study days kept", on either side of a comparison ("down from all 5"). Up or down is said only when the days kept moved the same way as their share, as the bars show it; otherwise both weeks are given ("Last week all 5 study days kept; 5 of 6 the week before").
- Body weight in How far you've come says which way it moved since the first weigh-in, in its unit ("Down 3.2 lb since Sep 30"), instead of two weights side by side. Every "since" in that card gives the date the same way, without the weekday.
- Time fields take the time as you would say it: 7:30 AM, 7pm or 19:30. A line under the field says how it was read ("Reads as 7:00 PM"), so a wrong AM or PM shows before Save, and editing prefills the 12-hour form. Bare digits such as 730 are refused because they read two ways. For a bedtime or a latest finish, 12 AM means midnight at the end of the day. Trading time fields are unchanged.
- A workout card shows one load: once there is an earlier session the header gives the sets and reps, and the Last line and the prefilled sets give the load. A load of 0 reads Bodyweight.
- Settings: the widget card says what its switch does and that Day Cleared counts private objectives and shows to anyone who sees the Home Screen, with the rest of the widget details in About widgets, and once a plan exists the setup import keeps Choose setup file in view and puts the paste box behind Paste instead.
- One name per concept: Week says Not recorded for a day never opened, as Today and the streak details do; the streak details are titled Day Clear streak; with no run going they say "Clear a day to start a new run" instead of "New run started"; and the best run under Best reads "21 days".

### Fixed

- Editing a block no longer undoes a Done recorded while the editor was open.
- Switching a weight between lb and kg converts the number in the field, so 180 lb is never saved as 180 kg. Switching back shows the number as typed, a line under the field shows what it was converted from, and a saved weight only viewed in the other unit is saved unchanged.
- A weight at either end of the range stays valid when switched to the other unit: kg entries now run 9.1–317.5, the same 20–700 lb range.
- Editing a program, routine or goal inside the demo keeps the DEMO tag and Start tracking, so the demo's fictional history is never labeled as yours. Start tracking keeps the edits.
- Deleting a money review that completed its objective asks whether to undo that Done too, so a review never leaves behind a Done it no longer backs.
- The Days cleared and Study days sparklines on Progress end on the last finished week instead of dipping on the week in progress, and the tile says this week so far in words ("This week so far · 2"), unless this week holds the whole figure. Over a year, the four weeks in progress are left out the same way and the tile says "Last 4 weeks so far". A tile with no line leaves no gap above that caption.
- The Day Clear and Study sparklines on Progress need three points, so a Day Clear streak tile with only two no longer draws the earlier run falling to today's.

## 1.4.0 - 2026-11-04

### Changed

- The source is licensed under the MIT License.
- The demo's fictional person has generic goals (running a 10K, learning guitar, saving for a trip) and a weekday career step. It still shows every kind of objective, record and chart.
- The Progress card for career objectives is titled Career, and the fold under History and details is Study calendar and career.
- My Trading Strategy starts from a five-step template to rewrite in your own words. A strategy already edited keeps its wording.
- Trading wording is neutral: a lost account set pauses live trading for 30 days, and live trading can be turned on for one live account you already trade. The rules and saved data are unchanged.
- A new study plan starts with the stages Learn and implement, Algorithm-recognition practice and Review mistakes, and no links until you add one.
- The counts in Your limits take digits only, as the number pad types.
- Start tracking, on the demo, is a button under the DEMO tag.
- Settings → About shows the version and where your data lives, without a health note.
- The documentation is a shorter set: a README with screenshots of the demo, an architecture overview with a guide to where to start reading, the data model, design decision records, a testing guide, the known limitations and a demo walk-through.

### Fixed

- Each new goal gets a unique id, so two goals added in quick succession no longer fail with a storage error.
- The analysis CSV also writes text that starts with a tab or a carriage return with a leading apostrophe, so a spreadsheet never reads it as a formula.

## 1.3.0 - 2026-11-02

### Changed

- A new look that follows the iPhone's light or dark appearance: warm paper with white cards in light, warm charcoal in dark, one accent for what is next and one green for what is done.
- The system's own type: SF Pro for text and SF Pro Rounded for numbers, in sentence case. Larger Text and Bold Text come from the system, and no fonts are bundled.
- Capsule buttons, round checks that fill when ticked, a floating tab bar, and a real switch for every on/off setting.
- Today opens with a greeting and a card that leads with what went well: yesterday cleared and the current run, or the days cleared in the last week. It never leads with a broken run or a zero.
- The day's objectives sit in one card; the next thing to do is highlighted, and a done row stays in place, dimmed.
- The Day Cleared celebration rolls the streak up from yesterday's number and lists what was achieved. Reduce Motion shows it at once.
- Progress leads with how far you have come, and each tile shows its change against the previous weeks.
- Week shows its shape at a glance, with a column per day that fills as the day is cleared.
- Settings is shorter and grouped, with Back up and Restore as two cards and the last backup time beside them.
- The trading cockpit's status band is a solid color with a symbol, and its reason and next step always wrap instead of being cut off.
- The widgets match the app in light and dark. What each widget shows, and keeps private, is unchanged.

## 1.2.0 - 2026-10-31

### Added

- Progress replaces Review as the fourth tab. One range control (4 weeks, 12 weeks or a year) drives key figures with their change and one chart card per question: consistency, body weight, strength, study, cardio, career, money, trading and habits. A card appears only for what you track.
- Charts can be read by dragging across them, with VoiceOver, or as a list.
- A morning anchor: give one checklist routine an Up by time. Each morning is judged against the time in force that day, Progress gets a Mornings card, and the time can show on the Lock Screen widgets.
- Restore my backup on the first screen of a new phone, and a notice after any restore listing what a backup cannot bring back.
- Start tracking turns the demo into your own plan and clears its fictional history.
- The order of the day: one order for Today's list and the Large list widget, editable from Programs or Today.
- The trading cockpit: a preparation screen before the session and a live screen with one shared entry status, two attempts per thesis, cooldowns, session caps and stops that nothing in the app lifts early. An unknown loss is never counted as zero.
- Live trading is off until it is turned on in Your limits, and the number of copied accounts grows only after clean live sessions.
- A round Lock Screen widget, and widgets that render in light, dark, tinted and StandBy modes.

### Changed

- Skip excuses an objective for the day. It never counts as done, but it leaves the day's count; a day with everything skipped and nothing done is not cleared.
- Skip on a rotation workout is Rest today: the workout moves to the next training day and the day can still be cleared.
- A workout rotation no longer needs workout plans.
- Today is one list in the order of the day, with study and trading as rows in place and a shorter header, so more of the list fits on the first screen.
- A tick shows at once that it is saving and re-renders only its row, so Today stays quick as history grows.
- Trading sessions are saved with the rest of the data and in backups (data version 5). Sessions kept by earlier versions move in once, and version 1 to 4 backups still restore.
- A restore leaves live trading off, as it does the widget's Day Cleared status.
- Only a row's circle ticks on the list widget, so an accidental tick is harder.
- Backup files are named by date and time.

### Fixed

- A study day done while study is optional counts as kept in the study streak.
- The circuit timer's countdown always shows the whole time on a narrow screen.
- A sheet left open across midnight saves to the day it was opened on.
- Re-importing a setup keeps routines added in the app, and today's planned occurrences follow a routine the import changed.
- Opening a sheet no longer puts focus on a full-screen dismiss control.
- Habits and Cardio no longer count a skipped day, or the weeks before an activity was planned, as misses.
- The web export clears its build cache, so Settings always shows the current version.
- A failed save says plainly that the change was not made.

## 1.1.0 - 2026-10-17

### Added

- Repeat a routine every 2 to 4 weeks. A missed occurrence never shifts the pattern.
- A weekly backup reminder on Today and the last backup time in Settings.
- The bias board for trading.
- The Large Today list widget, ticked from the Home Screen and recorded when the app opens.
- The Day Cleared celebration, the last seven days and progress moments, all read from records.
- An app icon, a splash screen and the app version in Settings.

### Changed

- Today is a checklist first; the week, focus, tomorrow and planning fold into More for today.
- Saving validates only the days that changed, and the streak walks stored days only.

### Fixed

- A past day can no longer be regenerated or replanned from Today, so recorded history and the streak stay as they were.
- Widget publishes run one at a time, so a tick from the widget is never applied twice.
- A checklist item never holds a calendar slot.
- A form hint no longer crashes the native app.

### Removed

- Unused Expo packages and the template's leftover screens and Android configuration.

### Security

- `shell-quote` 1.12.0.

## 1.0.0 - 2026-10-15

The first release: Today, Week, Programs, Review and Settings; checklist and timed routines with Done, Skip and Undo; Day Cleared and its streak with Protected days; workouts with rotations, circuits with an interval timer, study plans with reminders, money reviews, weekly weight, a life log, trading discipline records, the 90-day focus and the weekly review; setup import, a fictional demo, versioned backup and restore, analysis exports, and the small and medium Today widget.
