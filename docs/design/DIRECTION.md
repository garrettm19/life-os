# Design direction: simpler, more visual, built for habits

This is the direction for every change to Today, workouts and Progress, and the evidence behind it. Where it disagrees with [DESIGN_SYSTEM.md](../DESIGN_SYSTEM.md), this document wins, and DESIGN_SYSTEM.md is updated in the change that applies it. The non-negotiables in AGENTS.md still hold: Day Cleared and the streaks come only from `dayOutcome` and `dayProgress`, history is never rewritten, and nothing private reaches a widget.

## Who it is for

One person, who uses three parts of Life OS every week: the Today list and its streak, workout logging, and Progress. Study, trading, money, weight, the Week tab and Generate day stay in the app, but appear only while an active routine uses them.

## The loop

**Cue → one tap → progress you can see → a reward you earned → the same cue tomorrow.**

Every screen change is judged by whether it makes this loop faster, clearer or more rewarding.

## Principles

### 1. One tap for the daily loop

Marking an objective done is one tap on a large target, with no confirm. Skip, notes and details sit one level down: in the row's expanded panel, and as an accessibility action.

Evidence:

- Duolingo found that lowering the barrier to keep a streak mattered more early on than how much a learner did. Separating the streak from the daily XP goal raised day-14 retention by 3.3% ([Duolingo, Improving the streak](https://blog.duolingo.com/improving-the-streak)).
- Apple designed Activity around something "really simple to do" so that it becomes a ritual, "like brushing your teeth" ([Jay Blahnik, MobiHealthNews](https://www.mobihealthnews.com/content/jay-blahnik-what-separates-apple-watch-other-fitness-trackers)).
- Streaks, an Apple Design Award winner, makes each habit one big button ([App Store](https://apps.apple.com/us/ipad/story/id1872537819)).
- In user write-ups about quitting habit trackers, tedious or complicated logging comes up again and again ([example](https://habitlyweb.vercel.app/blog/why-you-quit-habit-tracking-after-2-weeks)).

### 2. A picture first, numbers second

The day is a ring that fills with each required Done and closes when the day is cleared. The week is seven small rings. Figures sit under the picture, each once.

Evidence:

- Apple's fitness team "built our entire design around a visual" instead of numbers ([Blahnik](https://www.mobihealthnews.com/news/jay-blahnik-what-separates-apple-watch-other-fitness-trackers)).
- **Goal-gradient effect:** people speed up as they near a goal ([Kivetz, Urminsky & Zheng 2006](https://business.columbia.edu/faculty/research/goal-gradient-hypothesis-resurrected-purchase-acceleration-illusionary-goal)).
- **Endowed progress:** car-wash cards that showed two of ten stamps already filled were redeemed 34% of the time, against 19% for an empty eight-stamp card ([Nunes & Drèze 2006](https://msbfile03.usc.edu/digitalmeasures/jnunes/intellcont/Endowed%20Progress%20Effect-1.pdf)).

A ring that visibly fills is that effect, used honestly: the progress is real.

### 3. Keep the streak. Make a miss quiet and survivable.

- Never show a broken run, a zero, a red day or the word "lost".
- Protected days hold the run.
- After a miss, Today leads with today's ring and the next step, never with what broke.

Evidence:

- A streak shown intact increases the chance people keep doing the behavior. Showing it broken lowers the chance, even when the break was not their fault. The drop shrinks as time passes after the break ([Silverman & Barasch 2023, Journal of Consumer Research](https://www.colorado.edu/business/faculty-research/2023/04/19/or-track-how-broken-streaks-affect-consumer-decisions); [dissertation summary](https://bakerretail.wharton.upenn.edu/?p=122)).
- Missing one day did not materially affect how a habit formed ([Lally et al. 2010](https://api.crossref.org/works/10.1002/ejsp.674)).
- Duolingo applies a streak freeze silently and shows it later as a snowflake on the missed day ([Deconstructor of Fun](https://duolingo.deconstructoroffun.com/mechanics/streaks)).
- Users repeatedly report quitting an app after losing a long streak ([case study](https://jiwonvyoo.github.io/portfolio/case/duolingo/duo.html); [Product Hunt thread](https://www.producthunt.com/p/general/do-streaks-build-habits-or-just-delay-churn)).

### 4. Reward the comeback

The first cleared day after a missed day gets its own celebration, at least as big as an ordinary clear.

Evidence: a megastudy tested 54 four-week programs on 61,293 gym members. The best one gave small rewards for returning after a missed workout ([Milkman et al. 2021, Nature](https://Www.Gwern.net/doc/statistics/prediction/2021-milkman.pdf)).

### 5. Celebrations are earned, varied, and big only when they mean something

There are three tiers:

- **An ordinary clear:** short and satisfying. The ring closes, with the success haptic.
- **A milestone:** day 3, 7, 14, 30, 66, 100, 200 or 365 of the Day Clear run, then every 100. It gets a bigger, distinct celebration. On day 66 it says that this is about how long a new habit takes, on average, to run by itself.
- **A real surprise** found in the records: a lift PR, the best week in a while, a comeback.

The same moment never plays twice for the same record.

Evidence:

- **Why surprise matters (the "dopamine" part).** Dopamine neurons respond to a reward that is better than predicted, and stay at baseline for a reward that was fully predicted ([Schultz 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC4826767)). The same confetti every day stops landing. Milestones and real surprises keep it working.
- Duolingo plays special streak animations only on milestone days. A redesign of the milestone animation alone was reported to move day-7 retention by 1.7%; this is an unsourced figure ([Deconstructor of Fun](https://duolingo.deconstructoroffun.com/mechanics/streaks)).
- Day 66 is the average time to reach peak automaticity, with a range of 18 to 254 days ([Lally et al. 2010](https://www.ucl.ac.uk/news/2009/aug/how-long-does-it-take-form-habit)).

### 6. Praise and information, never points or prizes

There are no XP, coins, levels, shops, badge shelves or leaderboards. A milestone is a moment, not a collectible. Copy states the fact and the progress.

Evidence:

- Expected tangible rewards undermine intrinsic motivation. Positive feedback raises it, with d = 0.33 for choosing the activity freely ([Deci, Koestner & Ryan 1999](https://leeds-faculty.colorado.edu/dahe7472/deci%201999.pdf)).
- Across studies, gamification's effect on behavior is small, with g = 0.25 ([Sailer & Homner 2020](https://opus.bibliothek.uni-augsburg.de/opus4/files/109056/109056.pdf)).

### 7. Cues build habits; reminders are only a safety net

- The order of the day follows the real day.
- Later, as a Careful change: each routine can name its cue ("After coffee").
- There is at most one reminder a day, opt-in, sent in the evening and only while the day is still open. Never a guilt message.

Evidence:

- In a four-week study, reminders helped people remember but held back automaticity, while cues from their daily context supported it ([Stawarz, Cox & Blandford 2015](https://discovery.ucl.ac.uk/id/eprint/1468224/); [follow-up](https://frontiersin.org/10.3389/conf.fpubh.2016.01.00066/event_abstract)).
- If-then plans had a medium-to-large effect on reaching goals, d = 0.65 across 94 tests ([Gollwitzer & Sheeran 2006](https://kops.uni-konstanz.de/entities/publication/2e749bfb-8533-437c-8203-7e788c910c5f)).

### 8. Flexible beats rigid for exercise

Never treat a workout done at an unusual time as lesser. A rotation workout counts whenever it is done that day.

Evidence: paying people for gym visits inside a fixed daily window produced fewer visits than paying for any visit, both during the study and after it ([Beshears et al. 2021, Management Science](https://econpapers.repec.org/RePEc:inm:ormnsc:v:67:y:2021:i:7:p:4139-4171)).

### 9. Workouts: last time, a target, and PRs the moment they happen

- Each set shows last time and a target.
- A personal record shows on the set as soon as it is done, with a haptic.
- A workout ends on a summary card: PRs, then how it compares with the last time this workout was done.

Evidence:

- Prefilling the last session is the feature lifters value most in logging apps ([Hevy review](https://repreturn.com/hevy-app-review/)).
- Hevy shows a banner the moment a set is a PR ([Hevy help](https://help.hevyapp.com/hc/en-us/articles/36012016405655)).
- **Peak-end:** the end of a session is what gets remembered, so the summary is where the payoff goes.

### 10. Fewer things on screen. Beautiful, but usability wins.

- Each screen has one hero.
- A feature shows only while it is in use.
- Detail that is not daily sits one tap away.
- Motion follows state. Reduce Motion, VoiceOver, Dynamic Type and the contrast tests stay as they are.

Evidence:

- Attractive designs are perceived as easier to use, and users forgive minor problems in them, but not major ones ([Nielsen Norman Group](https://www.nngroup.com/articles/aesthetic-usability-effect/)).
- Gentler Streak won a 2024 Apple Design Award with delightful charts and rest days that keep the streak ([Apple](https://developer.apple.com/news/?id=3m0ht22s)).
- Finch avoids guilt and keeps a living widget, with reported day-1 and day-7 retention of 54% and 37% ([Deconstructor of Fun](https://www.deconstructoroffun.com/blog/x0hd2ssr80y5n7gv0w967pg7hwd7tl)).
- Half of Duolingo's widget users have a streak of at least six months ([Duolingo](https://blog.duolingo.com/widget-feature)). This is a correlation, not proof that the widget caused it.

## What changes

| Area           | Now                                   | Direction                                                                                                                             |
| -------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Navigation     | Today · Week · Programs · Progress    | Today · Programs · Progress. Week is reached from Today's week strip.                                                                 |
| Optional areas | Always visible                        | Shown only while an active routine uses them (one rule, `src/domain/features.ts`)                                                     |
| Today hero     | Sentence, figure, dots, segmented bar | A day ring with the count in the middle, seven small rings for the week, and the run and best under them                              |
| Today list     | Rows with Skip on each                | Calm rows: the check, the title, one line. Skip and details in the expanded panel. Up next is the largest row. Done rows are compact. |
| Celebration    | One celebration for every clear       | Three tiers: clear, milestone or comeback, and records found that day                                                                 |
| Workout        | Last time and a suggested load        | A target line, a live PR on the set, a summary card at the end                                                                        |
| Progress       | Many tiles and cards                  | Three heroes (a month of rings, strength, habits), then More, which holds only areas in use                                           |

## Visual language

- **Rings.** Drawn with views and no new dependency. Reuse the arc technique in `src/ui/seal.tsx`. Round caps. The track is the `fill` token and the progress is `done` (Fern). The ring for today is the only `accent` (Ember) on screen. The day ring is about 180 pt across at 390 pt width and scales with the screen. Week rings are about 30 pt across, inside 44 pt targets.
- **A record color.** Add one token, `best` (warm gold), with text, tint and edge steps in light and dark. It means only "a record or a milestone": PR flashes, milestone celebrations, best-week moments. Add it to the contrast tests.
- **Type.** One big figure per hero, in SF Rounded. Fewer captions. Sentence case.
- **Motion.** A ring fills on a spring when a save succeeds. A milestone gets a longer celebration, and an ordinary clear stays short. Nothing loops. Reduce Motion shows the final state at once.
- **Haptics.** Light on Done, success on a clear, and a distinct pattern for a PR or milestone.

## Not doing

- Points, currencies, levels, shops, leaderboards, social feeds or streak repair for a price.
- Guilt or loss framing, such as "Your 84-day streak ends in 10 minutes", or a mascot that gets "desperate".
- Red for a missed day, or any count of misses.
- More notifications than one opt-in evening safety net.

## Open decisions for Mason

- **Minimum day.** Duolingo found a lower bar keeps the habit alive. Should a lighter "minimum" version of the day count as cleared? This changes [ADR 3](../decisions/0003-one-rule-for-day-cleared.md), so it is not decided here.
- **Cues per routine** ("After coffee") and the **evening safety net**. Both need a state version step, so they are Careful and done in the daytime.
- **Day ring on the widget.** Careful (`src/widget`), daytime.
