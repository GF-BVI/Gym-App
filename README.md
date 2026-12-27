# Gym App

An installable web app for strength, running and cycling training. Built for Android, in kg, for two people.

- **Strength:** builds a program from your goal and equipment, logs sets, and adjusts weights and reps from what you log.
- **Library:** 88 exercises in three categories (bodyweight, dumbbells and barbells, home gym machines) with animated figures and cues.
- **Running:** three kinds of runs (long runs, sprints and hills, laps and field), guided plans to a first 5 km and 10 km, and distance, pace, map and elevation from the phone's GPS while the app is open.
- **My hills:** saved slopes with length, climb and gradient, for timed hill sprints of 30 to 400 m.
- **Field runs:** rugby field lines and figure eights, and eight cone drills on tennis or padel court sizes, each with a drawing.
- **Running coach:** a 12-minute test, a level on our own ten-step scale, target paces and four-week plans.
- **Plan my run:** draw a route on a map, see distance and climb, and save it as a GPX file.
- **From my watch:** reads Samsung Health screenshots and GPX files on the phone. Shows up in Android's share menu.
- **Cycling:** power test, watt targets, zones, and resistance levels learned from your own bike.
- **Sport sessions:** golf, tennis and padel share one weekly strength program, with warm-ups and a match log (heart rate, steps, walk, cart or indoor).
- **Season planner:** match days and main events, with hard sessions kept away from them.
- **Zones and fitness sessions:** zone 2, zone 3 and VO2 max work, hill repeats and track laps.
- **Tracking:** effort-based training load, morning check, and fitness tests every six weeks.
- **Equipment and weekly plan:** pick equipment from a drop-down list, including the HS Fitness Club Gym, or type it. Choose strength days and fitness days a week.
- **Own weights:** list your plates, bars, empty dumbbells, kettlebells and resistance bands by colour, and the trainer only suggests loads you can make.
- **Goals:** targets for running, tennis, padel, golf, cycling, fitness and strength, compared with published figures.
- **Body:** left and right tape measurements, calipers, BMI, lean mass and other calculated values with graphs, targets with dates, and progress photos.
- **Progress:** history, personal bests, tested and estimated one-rep max, and charts.

All training data stays in the browser on the phone. There is no server or account. Progress photos have their own backup file.

Online services are used only after the person agrees: OpenStreetMap for street maps, FOSSGIS routing for paths, and Terrain Tiles on Amazon for heights.

To back up everything else, use the backup in Profiles.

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
