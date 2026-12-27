# Gym App

An installable web app for strength, running and cycling training. Built for Android, in kg, for two people.

- **Strength:** builds a program from your goal and equipment, logs sets, and adjusts weights and reps from what you log. Suggests warm-up sets, and starts lighter after three weeks or more without strength work.
- **Library:** 117 exercises in three categories (bodyweight, dumbbells and barbells, home gym machines) with animated figures and cues, and links to videos on YouTube for most of them, plus exercises of your own.
- **My workouts:** 21 single sessions of our own, filtered by goal, level, muscle, time and equipment, plus workouts you save yourself.
- **Video workouts:** workouts by Men's Health and Renshaw's Personal Training, opened on YouTube and logged here. The app only links to videos.
- **Programs:** US government programs and well-known methods with their sources. Add your own from text, a screenshot, a PDF or a program file, which is read on the phone and stays there.
- **Family programs:** private programs travel with the app as an encrypted file (`public/family.bin`). They open once per phone with a code that is not in this repository.
- **Lighter weeks:** half the sets and 10% less weight after a number of strength weeks, moved for main events, and yours to move or skip.
- **Running:** three kinds of runs (long runs, sprints and hills, laps and field), guided plans to a first 5 km and 10 km and to faster times, 10-20-30 runs, and distance, pace, map and elevation from the phone's GPS while the app is open.
- **My hills:** saved slopes with length, climb and gradient, for timed hill sprints of 30 to 400 m.
- **Field runs:** rugby field lines and figure eights, and eight cone drills on tennis or padel court sizes, each with a drawing.
- **Running coach:** a 12-minute test, a level on our own ten-step scale, target paces and four-week plans.
- **Plan my run:** draw a route on a map, see distance and climb, and save it as a GPX file.
- **From my watch:** reads Samsung Health screenshots and GPX files on the phone. Shows up in Android's share menu.
- **Cycling:** rides by effort and heart rate before a power test, a plan over several weeks that turns into watt targets after it, GCN rides on YouTube, zones, and resistance levels learned from your own bike.
- **Sport sessions:** golf, tennis and padel share one weekly strength program, with warm-ups and a match log (heart rate, steps, walk, cart or indoor).
- **My sporting calendar:** a month view of running races, padel, tennis, golf and rides, once or every week, with target times and results logged from the day itself. Hard sessions stay away from them, and a run or ride event gets phases, a rough finish time and a taper with sessions about half as long. A main run or ride event also gets a growing long session, at most one harder session a week, and lighter runs or rides every fourth week. A running or cycling plan you chose comes first.
- **Weekly review:** what improved, what is stuck, active minutes and what to change, with a warning when training load jumps.
- **Trends:** goal dates with a forecast, this month against last month, and pace or watts against heart rate.
- **Sets per muscle:** counts weekly sets for ten muscle groups, planned and done. With "Build muscle" as a focus, programs aim for around 10 each, within a limit per session.
- **Rest timer:** rest between sets follows the goal and experience, based on published reviews, with sound and a time of your own for each exercise.
- **Zones and fitness sessions:** zone 2, zone 3 and VO2 max work, hill repeats and track laps.
- **Tracking:** effort-based training load, morning check, and fitness tests every six weeks.
- **Equipment and weekly plan:** pick equipment from a drop-down list, including the HS Fitness Club Gym, or type it. Choose strength days and fitness days a week.
- **Own weights:** list your plates, bars, empty dumbbells, kettlebells and resistance bands by colour, and the trainer only suggests loads you can make.
- **Goals:** targets for running, tennis, padel, golf, cycling, fitness and strength, compared with published figures.
- **Body:** left and right tape measurements, calipers, BMI, lean mass and other calculated values with graphs, targets with dates, and progress photos.
- **Progress:** history, personal bests, tested and estimated one-rep max, and charts.

All training data stays in the browser on the phone. There is no server or account.

Online services are used only after the person agrees: OpenStreetMap for street maps, FOSSGIS routing for paths, and Terrain Tiles on Amazon for heights.

The backup button in Profiles hands a file to the phone's share menu, for example to Google Drive. Photos are left out unless ticked. "Save backup file" keeps everything, photos included, and the app reminds you after 30 days. Damaged records are left out when the app starts, and the original text is kept on the phone.

## Develop

```
npm install
npm run dev
npm test
npm run build
```

- `src/data`: exercises, equipment, plans, and figure poses
- `src/logic`: trainer rules, one-rep max, power, and storage
- `src/screens`, `src/ui`: the interface

A push to `main` runs the tests and publishes to GitHub Pages (Settings > Pages > Source: GitHub Actions).
