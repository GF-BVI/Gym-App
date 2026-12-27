# Gym App

An installable web app for strength, running and cycling training. Built for Android, in kg, for two people.

- **Strength:** builds a program from your goal and equipment, logs sets, and adjusts weights and reps from what you log.
- **Library:** 88 exercises in three categories (bodyweight, dumbbells and barbells, home gym machines) with animated figures and cues.
- **Running:** guided plans to a first 5 km and a first 10 km.
- **Cycling:** power test, watt targets, zones, and resistance levels learned from your own bike.
- **Sport sessions:** golf, tennis and padel share one weekly strength program, with warm-ups and a match log (heart rate, steps, walk, cart or indoor).
- **Season planner:** match days and main events, with hard sessions kept away from them.
- **Zones and fitness sessions:** zone 2, zone 3 and VO2 max work, hill repeats and track laps.
- **Tracking:** effort-based training load, morning check, and fitness tests every six weeks.
- **Equipment and weekly plan:** pick equipment from a drop-down list, including the HS Fitness Club Gym, or type it. Choose strength days and fitness days a week.
- **Own weights:** list your plates, bars, empty dumbbells, kettlebells and resistance bands by colour, and the trainer only suggests loads you can make.
- **Goals:** targets for running, tennis, padel, golf, cycling, fitness and strength, compared with published figures.
- **Body:** BMI, waist-to-height ratio, a US Navy body fat estimate, and measurements over time.
- **Progress:** history, personal bests, tested and estimated one-rep max, and charts.

All training data stays in the browser on the phone. There is no server or account. Use the backup in Profiles to move it.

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
