import type { AnimId } from './animations';
import type { EquipId } from './equipment';

export type Category = 'bodyweight' | 'free' | 'machine';
export type Pattern =
  | 'squat' | 'hinge' | 'lunge' | 'hpush' | 'vpush' | 'hpull' | 'vpull'
  | 'quads' | 'hams' | 'calves' | 'sidedelt' | 'reardelt' | 'chest' | 'biceps' | 'triceps' | 'core' | 'cardio' | 'hips';
export type LoadType = 'barbell' | 'dumbbell' | 'kettlebell' | 'machine' | 'body' | 'time';

export interface Exercise {
  id: string;
  name: string;
  category: Category;
  /** Every group must be satisfied; within a group any one item is enough. */
  needs: EquipId[][];
  pattern: Pattern;
  muscles: string[];
  load: LoadType;
  anim: AnimId;
  level: 1 | 2 | 3;
  cues: string[];
  avoid: string;
}

export const CATEGORY_NAMES: Record<Category, string> = {
  bodyweight: 'Bodyweight',
  free: 'Dumbbells and barbells',
  machine: 'Home gym machines',
};

const BENCH: EquipId[] = ['flatbench', 'adjbench'];

const x = (
  id: string, name: string, category: Category, needs: EquipId[][], pattern: Pattern, muscles: string,
  load: LoadType, anim: AnimId, level: 1 | 2 | 3, cues: string[], avoid: string,
): Exercise => ({ id, name, category, needs, pattern, muscles: muscles.split(', '), load, anim, level, cues, avoid });

export const EXERCISES: Exercise[] = [
  // Bodyweight
  x('bw-squat', 'Bodyweight squat', 'bodyweight', [], 'squat', 'Quads, Glutes', 'body', 'squatBody', 1,
    ['Stand with feet shoulder width, toes slightly out.', 'Sit down between your heels and keep your chest up.', 'Push the floor away to stand.'], 'Heels lifting or knees falling inward.'),
  x('reverse-lunge', 'Reverse lunge', 'bodyweight', [], 'lunge', 'Quads, Glutes', 'body', 'lunge', 1,
    ['Step one foot back and lower the back knee towards the floor.', 'Keep most of your weight on the front foot.', 'Drive through the front heel to return. Count reps per leg.'], 'Pushing off the back foot instead of the front.'),
  x('glute-bridge', 'Glute bridge', 'bodyweight', [], 'hinge', 'Glutes, Hamstrings', 'body', 'bridge', 1,
    ['Lie on your back with feet flat and close to your hips.', 'Squeeze your glutes and lift until shoulders, hips and knees line up.', 'Pause for a second, then lower slowly.'], 'Arching the lower back to get higher.'),
  x('single-leg-rdl', 'Single-leg hip hinge', 'bodyweight', [], 'hinge', 'Hamstrings, Glutes', 'body', 'hingeBody', 2,
    ['Balance on one leg with a soft knee.', 'Push your hips back and let your chest come forward.', 'Keep your back flat, then squeeze the glute to stand tall.'], 'Rounding the back to reach lower.'),
  x('incline-pushup', 'Hands-raised push-up', 'bodyweight', [], 'hpush', 'Chest, Triceps, Shoulders', 'body', 'inclinePushup', 1,
    ['Put your hands on a sturdy bench, step or table.', 'Keep a straight line from head to heels.', 'Lower your chest to the edge, then press away.'], 'Letting the hips sag.'),
  x('pushup', 'Push-up', 'bodyweight', [], 'hpush', 'Chest, Triceps, Shoulders', 'body', 'pushup', 2,
    ['Hands just wider than your shoulders.', 'Brace your stomach and glutes so your body stays straight.', 'Lower until your chest nearly touches, then press up.'], 'Elbows flaring straight out to the sides.'),
  x('pike-pushup', 'Pike push-up', 'bodyweight', [], 'vpush', 'Shoulders, Triceps', 'body', 'pike', 2,
    ['Start in a push-up position and lift your hips high.', 'Lower the top of your head towards the floor.', 'Press back up and keep your hips high.'], 'Turning it into a normal push-up by dropping the hips.'),
  x('prone-w', 'Prone W raise', 'bodyweight', [], 'hpull', 'Upper back, Rear shoulders', 'body', 'superman', 1,
    ['Lie face down with your arms bent beside you in a W shape.', 'Squeeze your shoulder blades and lift chest and hands.', 'Hold for a second and lower slowly.'], 'Cranking the neck up. Look at the floor.'),
  x('inverted-row', 'Inverted row', 'bodyweight', [['smith', 'rack', 'dipbars']], 'hpull', 'Upper back, Biceps', 'body', 'invertedRow', 2,
    ['Hang under a fixed bar with your heels on the floor.', 'Pull your chest to the bar with your body straight.', 'Lower until your arms are straight.'], 'Hips dropping as you pull.'),
  x('pullup', 'Pull-up', 'bodyweight', [['pullupbar']], 'vpull', 'Lats, Biceps', 'body', 'pullup', 3,
    ['Hang with hands a little wider than your shoulders.', 'Pull your elbows down towards your ribs.', 'Get your chin over the bar and lower with control.'], 'Swinging or cutting the bottom short.'),
  x('band-pulldown', 'Band-assisted pull-up', 'bodyweight', [['pullupbar'], ['bands']], 'vpull', 'Lats, Biceps', 'body', 'pullup', 1,
    ['Loop a strong band over the bar and put a knee or foot in it.', 'Pull your elbows down towards your ribs.', 'Use a thinner band as you get stronger.'], 'Bouncing out of the band at the bottom.'),
  x('dips', 'Dips', 'bodyweight', [['dipbars']], 'hpush', 'Chest, Triceps', 'body', 'dip', 3,
    ['Support yourself on straight arms.', 'Lower until your upper arms are about level with the floor.', 'Press up without shrugging.'], 'Going deeper than your shoulders are comfortable with.'),
  x('band-row', 'Band row', 'bodyweight', [['bands']], 'hpull', 'Upper back, Biceps', 'body', 'cableRow', 1,
    ['Sit tall with the band anchored in front of you.', 'Pull your hands to your lower ribs.', 'Squeeze your shoulder blades, then return slowly.'], 'Leaning back to finish the pull.'),
  x('band-pull-apart', 'Band pull-apart', 'bodyweight', [['bands']], 'reardelt', 'Rear shoulders, Upper back', 'body', 'openArms', 1,
    ['Hold the band at chest height with straight arms.', 'Pull it apart until your arms are out to the sides.', 'Return slowly and keep tension on the band.'], 'Shrugging your shoulders up.'),
  x('bw-calf', 'Standing calf raise', 'bodyweight', [], 'calves', 'Calves', 'body', 'calf', 1,
    ['Stand on the edge of a step with your heels free.', 'Rise as high as you can and pause.', 'Lower until you feel a stretch.'], 'Bouncing through quick half reps.'),
  x('plank', 'Plank', 'bodyweight', [], 'core', 'Core', 'time', 'plank', 1,
    ['Elbows under your shoulders.', 'Squeeze your glutes and pull your ribs down.', 'Breathe normally while you hold.'], 'Hips sagging or piking up.'),
  x('dead-bug', 'Dead bug', 'bodyweight', [], 'core', 'Core', 'body', 'deadbug', 1,
    ['Lie on your back with arms up and knees over hips.', 'Lower the opposite arm and leg slowly.', 'Keep your lower back pressed into the floor.'], 'The lower back lifting off the floor.'),
  x('crunch', 'Crunch', 'bodyweight', [], 'core', 'Abs', 'body', 'crunch', 1,
    ['Lie on your back with knees bent.', 'Curl your ribs towards your hips.', 'Lower one section of your back at a time.'], 'Pulling on your neck.'),
  x('leg-raise', 'Lying leg raise', 'bodyweight', [], 'core', 'Abs, Hip flexors', 'body', 'legRaise', 2,
    ['Lie flat with your hands by your sides.', 'Raise your legs until they point up.', 'Lower slowly and stop before your back arches.'], 'Dropping the legs quickly.'),
  x('mountain-climber', 'Mountain climber', 'bodyweight', [], 'cardio', 'Core, Whole body', 'time', 'climber', 1,
    ['Start at the top of a push-up.', 'Drive one knee towards your chest, then switch.', 'Keep your hips level and find a steady rhythm.'], 'Hips bouncing up and down.'),
  x('jumping-jack', 'Jumping jack', 'bodyweight', [], 'cardio', 'Whole body', 'time', 'jack', 1,
    ['Jump your feet out as your arms go overhead.', 'Land softly on the balls of your feet.', 'Step out one side at a time for a gentler version.'], 'Landing with stiff knees.'),

  // Dumbbells, barbells, kettlebells
  x('goblet-squat', 'Goblet squat', 'free', [['dumbbells', 'kettlebell']], 'squat', 'Quads, Glutes', 'dumbbell', 'goblet', 1,
    ['Hold one weight against your chest.', 'Sit down between your knees and keep your chest tall.', 'Stand up by pushing through your whole foot.'], 'Letting the weight pull you forward.'),
  x('back-squat', 'Barbell back squat', 'free', [['barbell'], ['rack']], 'squat', 'Quads, Glutes, Core', 'barbell', 'squatBar', 2,
    ['Set the bar on your upper back and brace your stomach.', 'Break at the hips and knees together.', 'Reach at least thigh level, then drive up.'], 'Lifting without safety arms set just below your lowest point.'),
  x('front-squat', 'Barbell front squat', 'free', [['barbell'], ['rack']], 'squat', 'Quads, Core', 'barbell', 'frontSquat', 3,
    ['Rest the bar on the front of your shoulders with elbows high.', 'Stay upright as you sit down.', 'Drive up and lead with your elbows.'], 'Elbows dropping, which tips the bar forward.'),
  x('deadlift', 'Barbell deadlift', 'free', [['barbell']], 'hinge', 'Glutes, Hamstrings, Back', 'barbell', 'deadlift', 2,
    ['Bar over the middle of your foot, shins close.', 'Take a big breath, flatten your back and pull the slack out.', 'Push the floor away and stand tall.'], 'Rounding your lower back or jerking the bar.'),
  x('barbell-rdl', 'Barbell Romanian deadlift', 'free', [['barbell']], 'hinge', 'Hamstrings, Glutes', 'barbell', 'rdlBar', 2,
    ['Start standing with the bar at your thighs.', 'Push your hips back and slide the bar down your legs.', 'Stop when your hamstrings are tight, then stand.'], 'Bending the knees more to reach the floor.'),
  x('dumbbell-rdl', 'Dumbbell Romanian deadlift', 'free', [['dumbbells']], 'hinge', 'Hamstrings, Glutes', 'dumbbell', 'rdlDb', 1,
    ['Hold the dumbbells in front of your thighs.', 'Push your hips back with a flat back.', 'Squeeze your glutes to stand.'], 'Letting the weights drift away from your legs.'),
  x('kb-swing', 'Kettlebell swing', 'free', [['kettlebell']], 'hinge', 'Glutes, Hamstrings', 'kettlebell', 'swing', 2,
    ['Hike the bell back between your legs.', 'Snap your hips forward and let the bell float to chest height.', 'Your arms only guide it.'], 'Squatting it or lifting with the arms.'),
  x('hip-thrust', 'Barbell hip thrust', 'free', [['barbell'], BENCH], 'hinge', 'Glutes', 'barbell', 'hipThrust', 2,
    ['Upper back on the bench, padded bar across your hips.', 'Drive up until your body is level from knees to shoulders.', 'Keep your chin tucked and pause at the top.'], 'Overarching the lower back at the top.'),
  x('db-lunge', 'Dumbbell lunge', 'free', [['dumbbells']], 'lunge', 'Quads, Glutes', 'dumbbell', 'lungeDb', 1,
    ['Hold a dumbbell in each hand.', 'Step back and lower the back knee with control.', 'Drive through the front heel. Count reps per leg.'], 'Taking a step so short that your front heel lifts.'),
  x('split-squat', 'Bulgarian split squat', 'free', [['dumbbells'], BENCH], 'lunge', 'Quads, Glutes', 'dumbbell', 'splitSquat', 2,
    ['Rest your back foot on the bench behind you.', 'Lower straight down over the front foot.', 'Drive up through the front heel. Count reps per leg.'], 'Standing so close that you lose balance.'),
  x('bench-press', 'Barbell bench press', 'free', [['barbell'], BENCH, ['rack']], 'hpush', 'Chest, Triceps, Shoulders', 'barbell', 'benchBar', 2,
    ['Squeeze your shoulder blades together on the bench.', 'Lower the bar to your mid chest.', 'Press up and slightly back over your shoulders.'], 'Benching heavy alone without safety arms or a spotter.'),
  x('db-bench', 'Dumbbell bench press', 'free', [['dumbbells'], BENCH], 'hpush', 'Chest, Triceps, Shoulders', 'dumbbell', 'benchDb', 1,
    ['Plant your feet and squeeze your shoulder blades.', 'Lower the dumbbells to the sides of your chest.', 'Press up until your arms are straight.'], 'Letting the elbows flare to shoulder height.'),
  x('db-floor-press', 'Dumbbell floor press', 'free', [['dumbbells']], 'hpush', 'Chest, Triceps', 'dumbbell', 'floorPress', 1,
    ['Lie on the floor with your knees bent.', 'Lower until your upper arms touch the floor softly.', 'Pause, then press.'], 'Bouncing the elbows off the floor.'),
  x('incline-db', 'Incline dumbbell press', 'free', [['dumbbells'], ['adjbench']], 'hpush', 'Upper chest, Shoulders, Triceps', 'dumbbell', 'incline', 2,
    ['Set the bench to about 30 degrees.', 'Lower the dumbbells to your upper chest.', 'Press up over your shoulders.'], 'A bench so steep that it becomes a shoulder press.'),
  x('db-fly', 'Dumbbell fly', 'free', [['dumbbells'], BENCH], 'chest', 'Chest', 'dumbbell', 'openArms', 2,
    ['Lie on the bench with a slight bend in your elbows.', 'Open your arms wide until you feel a stretch.', 'Hug the weights back together.'], 'Going too heavy and bending the elbows into a press.'),
  x('overhead-press', 'Barbell overhead press', 'free', [['barbell']], 'vpush', 'Shoulders, Triceps', 'barbell', 'ohpBar', 2,
    ['Start with the bar at your collarbones.', 'Squeeze your glutes and press straight up.', 'Finish with the bar over the middle of your foot.'], 'Leaning back to press.'),
  x('db-shoulder-press', 'Dumbbell shoulder press', 'free', [['dumbbells']], 'vpush', 'Shoulders, Triceps', 'dumbbell', 'ohpDb', 1,
    ['Hold the dumbbells at shoulder height.', 'Press up until your arms are straight.', 'Lower slowly to your shoulders.'], 'Arching your lower back.'),
  x('bent-row', 'Barbell bent-over row', 'free', [['barbell']], 'hpull', 'Upper back, Lats, Biceps', 'barbell', 'rowBar', 2,
    ['Hinge forward with a flat back.', 'Pull the bar to your lower ribs.', 'Lower it until your arms are straight.'], 'Standing up a little more on each rep.'),
  x('db-row', 'One-arm dumbbell row', 'free', [['dumbbells']], 'hpull', 'Lats, Upper back, Biceps', 'dumbbell', 'rowDb', 1,
    ['Support your free hand on a bench or your knee.', 'Pull your elbow towards your hip.', 'Lower with a full stretch. Count reps per arm.'], 'Twisting your body to lift the weight.'),
  x('db-pullover', 'Dumbbell pullover', 'free', [['dumbbells'], BENCH], 'vpull', 'Lats, Chest', 'dumbbell', 'pullover', 2,
    ['Lie on the bench and hold one dumbbell over your chest.', 'Lower it behind your head with nearly straight arms.', 'Pull it back over your chest.'], 'Ribs flaring as the weight goes back.'),
  x('lateral-raise', 'Dumbbell lateral raise', 'free', [['dumbbells']], 'sidedelt', 'Side shoulders', 'dumbbell', 'lateral', 1,
    ['Stand tall with a soft bend in your elbows.', 'Raise your arms out to shoulder height.', 'Lower for about two seconds.'], 'Swinging the weights up.'),
  x('rear-fly', 'Dumbbell rear fly', 'free', [['dumbbells']], 'reardelt', 'Rear shoulders, Upper back', 'dumbbell', 'openArms', 1,
    ['Hinge forward with a flat back.', 'Open your arms out to the sides.', 'Squeeze between your shoulder blades.'], 'Using weights that make you swing.'),
  x('db-curl', 'Dumbbell curl', 'free', [['dumbbells']], 'biceps', 'Biceps', 'dumbbell', 'curlDb', 1,
    ['Keep your elbows by your sides.', 'Curl up and turn your palms towards your shoulders.', 'Lower all the way down.'], 'Rocking your body to start the rep.'),
  x('ez-curl', 'EZ bar curl', 'free', [['ezbar', 'barbell']], 'biceps', 'Biceps', 'barbell', 'curlBar', 1,
    ['Take the angled grips just outside your hips.', 'Curl without moving your upper arms.', 'Lower for two to three seconds.'], 'Elbows drifting forward.'),
  x('db-triceps', 'Overhead triceps extension', 'free', [['dumbbells']], 'triceps', 'Triceps', 'dumbbell', 'ohTriceps', 1,
    ['Hold one dumbbell overhead with both hands.', 'Bend only at the elbows to lower it behind your head.', 'Straighten your arms fully.'], 'Elbows flaring wide.'),
  x('db-calf', 'Dumbbell calf raise', 'free', [['dumbbells']], 'calves', 'Calves', 'dumbbell', 'calfDb', 1,
    ['Hold a dumbbell in each hand.', 'Rise onto your toes and pause.', 'Lower slowly.'], 'Rushing the bottom of the movement.'),

  // Home gym machines
  x('smith-squat', 'Smith machine squat', 'machine', [['smith']], 'squat', 'Quads, Glutes', 'machine', 'smithSquat', 1,
    ['Stand with your feet slightly in front of the bar.', 'Unlock the bar and sit straight down.', 'Drive up and re-lock at the end.'], 'Forgetting to set the safety stops.'),
  x('smith-bench', 'Smith machine bench press', 'machine', [['smith'], BENCH], 'hpush', 'Chest, Triceps', 'machine', 'smithBench', 1,
    ['Line the bar up with your mid chest.', 'Lower under control to your chest.', 'Press up and re-lock at the end.'], 'Placing the bench so the bar meets your neck.'),
  x('smith-ohp', 'Smith machine shoulder press', 'machine', [['smith'], BENCH], 'vpush', 'Shoulders, Triceps', 'machine', 'machineOhp', 2,
    ['Sit so the bar passes just in front of your face.', 'Lower to chin height.', 'Press up without locking hard.'], 'Sitting too far back, which strains the shoulders.'),
  x('lat-pulldown', 'Lat pulldown', 'machine', [['latpulldown', 'cabletower']], 'vpull', 'Lats, Biceps', 'machine', 'pulldown', 1,
    ['Lock your thighs under the pad.', 'Pull the bar to your upper chest with your elbows down.', 'Let it rise until your arms are straight.'], 'Leaning far back to move more weight.'),
  x('cable-row', 'Seated cable row', 'machine', [['cablerow']], 'hpull', 'Upper back, Lats, Biceps', 'machine', 'cableRow', 1,
    ['Sit tall with a slight bend in your knees.', 'Pull the handle to your stomach.', 'Reach forward without rounding your lower back.'], 'Rocking back and forth.'),
  x('triceps-pushdown', 'Cable triceps pushdown', 'machine', [['cabletower', 'latpulldown']], 'triceps', 'Triceps', 'machine', 'pushdown', 1,
    ['Pin your elbows to your sides.', 'Push down until your arms are straight.', 'Let the handle rise to chest height.'], 'Leaning over the bar and using your shoulders.'),
  x('face-pull', 'Cable face pull', 'machine', [['cabletower']], 'reardelt', 'Rear shoulders, Upper back', 'machine', 'facePull', 1,
    ['Set the cable at face height with a rope.', 'Pull towards your forehead and spread the rope.', 'Finish with your hands beside your ears.'], 'Going heavy enough to lean back.'),
  x('cable-curl', 'Cable curl', 'machine', [['cabletower', 'cablerow']], 'biceps', 'Biceps', 'machine', 'cableCurl', 1,
    ['Set the pulley at the bottom.', 'Curl with your elbows still.', 'Lower slowly against the cable.'], 'Stepping so close that tension disappears.'),
  x('cable-crossover', 'Cable chest fly', 'machine', [['cabletower']], 'chest', 'Chest', 'machine', 'openArms', 2,
    ['Stand with one foot forward and arms open.', 'Bring your hands together in front of your chest.', 'Open again until you feel a stretch.'], 'Turning it into a press.'),
  x('leg-press', 'Leg press', 'machine', [['legpress']], 'squat', 'Quads, Glutes', 'machine', 'legPress', 1,
    ['Feet shoulder width in the middle of the plate.', 'Lower until your knees reach about 90 degrees.', 'Press through your whole foot.'], 'Locking the knees hard or letting your hips roll up.'),
  x('hack-squat', 'Hack squat', 'machine', [['hacksquat']], 'squat', 'Quads, Glutes', 'machine', 'smithSquat', 2,
    ['Press your back flat into the pad.', 'Lower slowly until your thighs are level.', 'Drive up without locking hard.'], 'Heels coming off the plate.'),
  x('leg-extension', 'Leg extension', 'machine', [['legext']], 'quads', 'Quads', 'machine', 'legExt', 1,
    ['Line your knees up with the pivot of the machine.', 'Straighten your legs and pause for a second.', 'Lower for two to three seconds.'], 'Kicking the weight up.'),
  x('leg-curl', 'Leg curl', 'machine', [['legcurl']], 'hams', 'Hamstrings', 'machine', 'legCurl', 1,
    ['Line your knees up with the pivot of the machine.', 'Curl your heels towards your body.', 'Return slowly.'], 'Hips lifting off the pad.'),
  x('chest-press-machine', 'Chest press machine', 'machine', [['chestpress']], 'hpush', 'Chest, Triceps, Shoulders', 'machine', 'chestPress', 1,
    ['Set the seat so the handles meet your mid chest.', 'Press forward with your shoulder blades back.', 'Return until you feel a light stretch.'], 'Shoulders rolling forward at the end.'),
  x('shoulder-press-machine', 'Shoulder press machine', 'machine', [['shoulderpress']], 'vpush', 'Shoulders, Triceps', 'machine', 'machineOhp', 1,
    ['Set the seat so the handles start at shoulder height.', 'Press up with your back against the pad.', 'Lower with control.'], 'Arching away from the pad.'),
  x('pec-deck', 'Pec deck fly', 'machine', [['pecdeck']], 'chest', 'Chest', 'machine', 'openArms', 1,
    ['Set the handles at chest height.', 'Bring them together and squeeze.', 'Open until you feel a comfortable stretch.'], 'Letting the weight yank your arms back.'),
  x('calf-machine', 'Machine calf raise', 'machine', [['calfmachine']], 'calves', 'Calves', 'machine', 'calf', 1,
    ['Balls of your feet on the plate.', 'Rise as high as you can and pause.', 'Lower into a full stretch.'], 'Short, bouncing reps.'),
  x('preacher-curl', 'Preacher curl', 'machine', [['preacher'], ['cablerow', 'cabletower']], 'biceps', 'Biceps', 'machine', 'preacher', 1,
    ['Rest the backs of your upper arms on the pad.', 'Curl the low pulley bar towards your shoulders.', 'Lower slowly and stop just before your elbows lock.'], 'Dropping the weight and jerking the elbows straight.'),
  x('cable-crunch', 'Cable crunch', 'machine', [['latpulldown', 'cabletower']], 'core', 'Abs', 'machine', 'cableCrunch', 1,
    ['Kneel facing the high pulley and hold the handle by your head.', 'Curl your ribs towards your hips.', 'Return slowly without letting the weight pull you up.'], 'Pulling with the arms or sitting back on your heels.'),
  x('hip-abduction', 'Cable outer thigh raise', 'machine', [['cablerow', 'cabletower']], 'hips', 'Outer hips, Glutes', 'machine', 'hipOut', 1,
    ['Strap the ankle that is further from the low pulley.', 'Stand tall and hold the frame.', 'Move your leg out to the side, then return slowly. Count reps per leg.'], 'Leaning away to lift the leg higher.'),
  x('hip-adduction', 'Cable inner thigh pull', 'machine', [['cablerow', 'cabletower']], 'hips', 'Inner thighs', 'machine', 'hipIn', 1,
    ['Strap the ankle that is nearer to the low pulley.', 'Start with that leg out to the side.', 'Pull it in to meet the other leg, then return slowly. Count reps per leg.'], 'Swinging the leg back in.'),
  x('back-extension', 'Back extension', 'machine', [['backext']], 'hinge', 'Lower back, Glutes, Hamstrings', 'body', 'backExt', 1,
    ['Set the pad just below your hip bones.', 'Fold at the hips with a flat back.', 'Rise until your body is straight.'], 'Bending backwards past straight.'),
];

export const exerciseById = new Map(EXERCISES.map((e) => [e.id, e]));

export function canDo(e: Exercise, owned: ReadonlySet<string>) {
  return e.needs.every((group) => group.some((id) => owned.has(id)));
}
