/**
 * Exercise figures. Each animation is two poses of a jointed figure; elbows and
 * knees are solved from the hand and foot positions, so a pose stays short.
 * Drawing space is 200 x 160 with the floor at y = 140, figure facing right.
 */
export type P = [number, number];

export interface Pose {
  hip: P;
  sh: P;
  hand: P;
  foot: P;
  /** Second arm or leg when it differs from the first. */
  hand2?: P;
  foot2?: P;
}

export type Prop =
  | { t: 'plate' | 'dumbbell' | 'bell'; at: 'hand' | 'sh' | 'hip' }
  | { t: 'cable'; from: P }
  | { t: 'box'; x: number; y: number; w: number; h: number }
  | { t: 'line'; a: P; b: P }
  | { t: 'pad'; at: 'foot' };

export interface Anim {
  a: Pose;
  b: Pose;
  /** Which way the joint bends: 1 or -1. */
  knee?: 1 | -1;
  elbow?: 1 | -1;
  front?: boolean;
  props?: Prop[];
  /** Seconds for one full repetition. */
  secs?: number;
}

const FOOT: P = [98, 138];
const stand = (hand: P, extra: Partial<Pose> = {}): Pose => ({ hip: [98, 87], sh: [100, 55], hand, foot: FOOT, ...extra });
const deep = (hand: P): Pose => ({ hip: [78, 115], sh: [97, 89], hand, foot: FOOT });
const bent = (hand: P): Pose => ({ hip: [82, 92], sh: [110, 76], hand, foot: FOOT });
const seated = (hand: P, foot: P = [116, 138]): Pose => ({ hip: [84, 104], sh: [84, 72], hand, foot });
const lying = (hand: P): Pose => ({ hip: [84, 103], sh: [116, 103], hand, foot: [54, 138] });
const front = (hand: P, foot: P = [108, 138]): Pose => ({ hip: [100, 87], sh: [100, 55], hand, foot });
const flat = (hand: P, foot: P): Pose => ({ hip: [92, 134], sh: [60, 134], hand, foot });

const bench: Prop[] = [{ t: 'box', x: 72, y: 109, w: 66, h: 5 }, { t: 'line', a: [80, 114], b: [80, 140] }, { t: 'line', a: [130, 114], b: [130, 140] }];
const seat: Prop[] = [{ t: 'box', x: 70, y: 109, w: 32, h: 5 }, { t: 'box', x: 72, y: 66, w: 5, h: 42 }, { t: 'line', a: [84, 114], b: [84, 140] }];
/** A sloped bench to lie on, chest down. */
const slope: Prop[] = [{ t: 'line', a: [80, 120], b: [118, 82] }, { t: 'line', a: [100, 100], b: [100, 140] }, { t: 'line', a: [84, 140], b: [116, 140] }];
const plate: Prop = { t: 'plate', at: 'hand' };
const db: Prop = { t: 'dumbbell', at: 'hand' };

export const ANIMATIONS = {
  squatBody: { a: stand([130, 62]), b: deep([128, 86]) },
  goblet: { a: stand([114, 68]), b: deep([112, 100]), elbow: -1, props: [db] },
  squatBar: { a: stand([95, 60]), b: deep([92, 94]), elbow: -1, props: [{ t: 'plate', at: 'sh' }] },
  frontSquat: { a: stand([112, 54]), b: { ...deep([112, 86]), sh: [99, 90] }, elbow: -1, props: [plate] },
  smithSquat: { a: stand([95, 60]), b: { ...deep([95, 90]), sh: [97, 88] }, elbow: -1, props: [{ t: 'line', a: [98, 16], b: [98, 140] }, { t: 'plate', at: 'sh' }] },
  lunge: {
    a: stand([102, 88], { foot2: [94, 138] }),
    b: { hip: [92, 110], sh: [94, 78], hand: [96, 110], foot: [116, 138], foot2: [58, 136] },
  },
  lungeDb: {
    a: stand([102, 88], { foot2: [94, 138] }),
    b: { hip: [92, 110], sh: [94, 78], hand: [96, 110], foot: [116, 138], foot2: [58, 136] }, props: [db],
  },
  splitSquat: {
    a: { hip: [92, 90], sh: [95, 58], hand: [97, 90], foot: [106, 138], foot2: [54, 106] },
    b: { hip: [86, 112], sh: [92, 81], hand: [94, 113], foot: [106, 138], foot2: [54, 106] },
    props: [{ t: 'box', x: 34, y: 109, w: 30, h: 5 }, { t: 'line', a: [49, 114], b: [49, 140] }, db],
  },
  hingeBody: {
    a: stand([102, 88], { foot2: [94, 138] }),
    b: { hip: [90, 88], sh: [120, 78], hand: [120, 110], foot: FOOT, foot2: [40, 82] },
  },
  rdlBar: { a: stand([106, 87]), b: bent([108, 108]), props: [plate] },
  rdlDb: { a: stand([106, 87]), b: bent([108, 108]), props: [db] },
  deadlift: { a: { hip: [76, 106], sh: [103, 88], hand: [105, 120], foot: FOOT }, b: stand([106, 87]), props: [plate] },
  swing: { a: { hip: [80, 96], sh: [108, 80], hand: [84, 100], foot: FOOT }, b: stand([131, 62]), secs: 1.8, elbow: -1, props: [{ t: 'bell', at: 'hand' }] },
  bridge: { a: flat([88, 137], [126, 138]), b: { hip: [88, 117], sh: [60, 133], hand: [88, 137], foot: [126, 138] }, knee: 1 },
  hipThrust: {
    a: { hip: [90, 126], sh: [66, 106], hand: [88, 118], foot: [130, 138] },
    b: { hip: [97, 106], sh: [65, 104], hand: [94, 98], foot: [130, 138] },
    props: [{ t: 'box', x: 40, y: 109, w: 28, h: 5 }, { t: 'line', a: [52, 114], b: [52, 140] }, { t: 'plate', at: 'hip' }],
  },
  pushup: {
    a: { hip: [88, 116], sh: [118, 105], hand: [120, 138], foot: [40, 135] },
    b: { hip: [90, 129], sh: [122, 125], hand: [120, 138], foot: [40, 135] },
    elbow: -1,
  },
  inclinePushup: {
    a: { hip: [84, 102], sh: [111, 85], hand: [128, 113], foot: [42, 135] },
    b: { hip: [88, 109], sh: [118, 97], hand: [128, 113], foot: [42, 135] },
    elbow: -1, props: [{ t: 'box', x: 116, y: 114, w: 40, h: 26 }],
  },
  pike: {
    a: { hip: [88, 88], sh: [108, 110], hand: [124, 138], foot: [66, 135] },
    b: { hip: [92, 92], sh: [111, 117], hand: [124, 138], foot: [66, 135] },
    elbow: -1,
  },
  superman: {
    a: { hip: [88, 134], sh: [120, 133], hand: [134, 137], foot: [36, 137] },
    b: { hip: [88, 134], sh: [118, 122], hand: [132, 112], foot: [36, 130] },
  },
  invertedRow: {
    a: { hip: [88, 118], sh: [116, 104], hand: [122, 72], foot: [42, 136] },
    b: { hip: [86, 106], sh: [114, 91], hand: [122, 72], foot: [42, 136] },
    elbow: 1, props: [{ t: 'line', a: [150, 72], b: [150, 140] }, { t: 'line', a: [118, 72], b: [150, 72] }],
  },
  pullup: {
    a: { hip: [100, 88], sh: [100, 56], hand: [104, 23], foot: [84, 134] },
    b: { hip: [98, 65], sh: [100, 33], hand: [104, 23], foot: [80, 110] },
    elbow: -1, props: [{ t: 'line', a: [70, 22], b: [138, 22] }],
  },
  pulldown: { a: seated([100, 43]), b: seated([99, 78]), elbow: -1, props: [...seat.slice(0, 1), seat[2], { t: 'cable', from: [102, 12] }, { t: 'box', x: 100, y: 96, w: 14, h: 5 }] },
  dip: {
    a: { hip: [96, 82], sh: [98, 50], hand: [100, 83], foot: [78, 126] },
    b: { hip: [90, 98], sh: [106, 71], hand: [100, 83], foot: [70, 134] },
    elbow: -1, props: [{ t: 'line', a: [78, 85], b: [124, 85] }, { t: 'line', a: [122, 85], b: [122, 140] }],
  },
  benchBar: { a: lying([117, 70]), b: lying([112, 93]), elbow: 1, props: [...bench, plate] },
  benchDb: { a: lying([117, 70]), b: lying([112, 93]), elbow: 1, props: [...bench, db] },
  smithBench: { a: lying([114, 70]), b: lying([114, 93]), elbow: 1, props: [...bench, { t: 'line', a: [114, 20], b: [114, 140] }, plate] },
  floorPress: {
    a: { hip: [84, 134], sh: [116, 134], hand: [117, 101], foot: [52, 138] },
    b: { hip: [84, 134], sh: [116, 134], hand: [112, 119], foot: [52, 138] }, knee: -1, elbow: 1, props: [db],
  },
  incline: {
    a: { hip: [84, 106], sh: [108, 85], hand: [113, 53], foot: [54, 138] },
    b: { hip: [84, 106], sh: [108, 85], hand: [100, 76], foot: [54, 138] },
    elbow: 1, props: [{ t: 'line', a: [70, 114], b: [94, 114] }, { t: 'line', a: [92, 114], b: [124, 84] }, { t: 'line', a: [92, 114], b: [92, 140] }, db],
  },
  pullover: { a: lying([114, 71]), b: lying([146, 92]), elbow: -1, props: [...bench, db] },
  ohpBar: { a: stand([108, 56]), b: stand([101, 22]), elbow: -1, props: [plate] },
  ohpDb: { a: stand([108, 56]), b: stand([101, 22]), elbow: -1, props: [db] },
  machineOhp: { a: seated([95, 70]), b: seated([87, 39]), elbow: -1, props: [...seat, plate] },
  chestPress: { a: seated([97, 84]), b: seated([116, 80]), elbow: -1, props: [...seat, plate] },
  rowBar: { a: bent([110, 108]), b: bent([98, 90]), elbow: -1, props: [plate] },
  rowDb: { a: bent([110, 108]), b: bent([96, 90]), elbow: -1, props: [db] },
  cableRow: {
    a: { hip: [76, 116], sh: [80, 84], hand: [112, 92], foot: [126, 122] },
    b: { hip: [76, 116], sh: [76, 84], hand: [86, 104], foot: [126, 122] },
    elbow: -1, props: [{ t: 'box', x: 56, y: 121, w: 46, h: 5 }, { t: 'box', x: 128, y: 106, w: 5, h: 34 }, { t: 'cable', from: [160, 104] }],
  },
  facePull: { a: stand([132, 50]), b: stand([108, 44]), elbow: -1, props: [{ t: 'cable', from: [178, 44] }] },
  curlDb: { a: stand([103, 88]), b: stand([113, 62]), elbow: -1, props: [db] },
  curlBar: { a: stand([103, 88]), b: stand([113, 62]), elbow: -1, props: [plate] },
  cableCurl: { a: stand([104, 88]), b: stand([113, 62]), elbow: -1, props: [{ t: 'cable', from: [150, 136] }] },
  pushdown: { a: stand([113, 64]), b: stand([106, 88]), elbow: -1, props: [{ t: 'cable', from: [120, 12] }] },
  ohTriceps: { a: stand([101, 22]), b: stand([86, 46]), elbow: 1, props: [db] },
  lateral: { a: front([114, 88]), b: front([142, 56]), front: true, props: [db] },
  openArms: { a: front([104, 68]), b: front([142, 57]), front: true, props: [db] },
  jack: { a: front([116, 87], [104, 138]), b: front([112, 22], [126, 134]), front: true, secs: 1.2 },
  legPress: {
    a: { hip: [68, 122], sh: [44, 101], hand: [66, 124], foot: [104, 86] },
    b: { hip: [68, 122], sh: [44, 101], hand: [66, 124], foot: [88, 98] },
    knee: 1, props: [{ t: 'line', a: [34, 100], b: [64, 130] }, { t: 'line', a: [64, 130], b: [86, 130] }, { t: 'line', a: [80, 136], b: [150, 56] }, { t: 'pad', at: 'foot' }],
  },
  legExt: { a: seated([88, 103], [111, 130]), b: seated([88, 103], [135, 104]), props: [...seat, { t: 'pad', at: 'foot' }] },
  legCurl: { a: seated([88, 103], [135, 107]), b: seated([88, 103], [100, 129]), props: [...seat, { t: 'pad', at: 'foot' }] },
  calf: { a: stand([102, 88]), b: { hip: [98, 78], sh: [100, 46], hand: [102, 79], foot: [98, 129] }, props: [{ t: 'box', x: 100, y: 134, w: 26, h: 6 }] },
  calfDb: { a: stand([102, 88]), b: { hip: [98, 78], sh: [100, 46], hand: [102, 79], foot: [98, 129] }, props: [db] },
  plank: {
    a: { hip: [84, 119], sh: [114, 115], hand: [130, 137], foot: [34, 135] },
    b: { hip: [84, 118], sh: [114, 114], hand: [130, 137], foot: [34, 135] }, elbow: -1, secs: 4,
  },
  climber: {
    a: { hip: [86, 112], sh: [116, 105], hand: [120, 138], foot: [38, 135], foot2: [96, 134] },
    b: { hip: [86, 112], sh: [116, 105], hand: [120, 138], foot: [96, 134], foot2: [38, 135] }, elbow: -1, secs: 1,
  },
  deadbug: {
    a: { hip: [92, 134], sh: [60, 134], hand: [60, 101], foot: [120, 110], hand2: [62, 101], foot2: [118, 110] },
    b: { hip: [92, 134], sh: [60, 134], hand: [32, 118], foot: [142, 130], hand2: [62, 101], foot2: [118, 110] }, knee: -1, secs: 4,
  },
  birdDog: {
    a: { hip: [78, 112], sh: [110, 108], hand: [110, 138], foot: [53, 137], hand2: [112, 138], foot2: [55, 137] },
    b: { hip: [78, 112], sh: [110, 108], hand: [110, 138], foot: [53, 137], hand2: [142, 100], foot2: [28, 108] }, knee: -1, elbow: -1, secs: 5,
  },
  legHold: { a: flat([88, 137], [118, 110]), b: flat([88, 137], [140, 116]), knee: -1, secs: 5 },
  tuckTwist: { a: { hip: [92, 134], sh: [69, 111], hand: [50, 137], foot: [141, 121] }, b: { hip: [92, 134], sh: [70, 110], hand: [50, 137], foot: [114, 106] }, knee: -1, elbow: 1 },
  sumo: { a: { hip: [100, 88], sh: [100, 56], hand: [101, 90], foot: [122, 138] }, b: { hip: [100, 108], sh: [100, 76], hand: [101, 110], foot: [126, 138] }, front: true, props: [{ t: 'bell', at: 'hand' }] },
  burpee: { a: { hip: [88, 116], sh: [118, 105], hand: [120, 138], foot: [40, 135] }, b: { hip: [98, 70], sh: [100, 38], hand: [116, 10], foot: [96, 122] }, elbow: -1 },
  wallSit: { a: { hip: [72, 110], sh: [72, 78], hand: [84, 108], foot: [99, 138] }, b: { hip: [72, 111], sh: [72, 79], hand: [84, 109], foot: [99, 138] }, secs: 4, props: [{ t: 'line', a: [62, 30], b: [62, 140] }] },
  sideLeg: { a: front([112, 88], [108, 138]), b: { hip: [100, 87], sh: [100, 55], hand: [112, 88], foot: [138, 126], foot2: [108, 138] }, front: true },
  backLeg: { a: stand([112, 86], { foot2: [94, 138] }), b: stand([112, 86], { foot2: [58, 121] }) },
  shrug: { a: { ...front([114, 90]), sh: [100, 57] }, b: { ...front([114, 86]), sh: [100, 53] }, front: true, secs: 2.4, props: [db] },
  seatedCalf: { a: seated([106, 100], [116, 138]), b: { ...seated([106, 96], [114, 132]) }, props: [seat[0], seat[2], db] },
  kickback: { a: bent([110, 98]), b: bent([78, 82]), elbow: -1, props: [db] },
  skull: { a: lying([117, 70]), b: lying([134, 90]), elbow: -1, props: [...bench, plate] },
  uprightRow: { a: front([106, 88]), b: front([106, 62]), front: true, props: [db] },
  frontRaise: { a: stand([104, 88]), b: stand([133, 57]), props: [db] },
  inclineBar: {
    a: { hip: [84, 106], sh: [108, 85], hand: [113, 53], foot: [54, 138] },
    b: { hip: [84, 106], sh: [108, 85], hand: [100, 76], foot: [54, 138] },
    elbow: 1, props: [{ t: 'line', a: [70, 114], b: [94, 114] }, { t: 'line', a: [92, 114], b: [124, 84] }, { t: 'line', a: [92, 114], b: [92, 140] }, plate],
  },
  hold: { a: stand([104, 88]), b: { hip: [98, 87], sh: [100, 54.5], hand: [104, 87.5], foot: FOOT }, secs: 4, props: [db] },
  hipThrustDb: {
    a: { hip: [90, 126], sh: [66, 106], hand: [88, 118], foot: [130, 138] },
    b: { hip: [97, 106], sh: [65, 104], hand: [94, 98], foot: [130, 138] },
    props: [{ t: 'box', x: 40, y: 109, w: 28, h: 5 }, { t: 'line', a: [52, 114], b: [52, 140] }, { t: 'dumbbell', at: 'hip' }],
  },
  deadliftDb: { a: { hip: [76, 106], sh: [103, 88], hand: [105, 120], foot: FOOT }, b: stand([106, 87]), props: [db] },
  straightArm: { a: stand([131, 47]), b: stand([108, 88]), elbow: -1, props: [{ t: 'cable', from: [136, 12] }] },
  crunch: { a: flat([48, 126], [126, 138]), b: { hip: [92, 134], sh: [65, 118], hand: [58, 105], foot: [126, 138] } },
  legRaise: { a: flat([88, 137], [143, 134]), b: flat([88, 137], [98, 83]), knee: -1 },
  preacher: {
    a: seated([110, 94]), b: seated([100, 66]), elbow: -1,
    props: [seat[0], seat[2], { t: 'line', a: [88, 90], b: [106, 102] }, { t: 'line', a: [104, 101], b: [104, 140] }, { t: 'cable', from: [150, 136] }],
  },
  cableCrunch: {
    a: { hip: [96, 112], sh: [98, 80], hand: [108, 64], foot: [70, 137] },
    b: { hip: [94, 113], sh: [117, 91], hand: [130, 110], foot: [70, 137] },
    elbow: -1, props: [{ t: 'cable', from: [138, 14] }],
  },
  hipOut: { a: front([114, 87], [106, 138]), b: { ...front([114, 87], [130, 129]), foot2: [106, 138] }, front: true, props: [{ t: 'line', a: [40, 20], b: [40, 140] }] },
  hipIn: { a: { ...front([114, 87], [130, 129]), foot2: [106, 138] }, b: front([114, 87], [106, 138]), front: true, props: [{ t: 'line', a: [160, 20], b: [160, 140] }] },
  squatJump: { a: { hip: [84, 104], sh: [104, 79], hand: [84, 102], foot: FOOT }, b: { hip: [98, 70], sh: [100, 38], hand: [116, 10], foot: [96, 122] }, secs: 1.8 },
  stepUp: {
    a: { hip: [98, 90], sh: [104, 59], hand: [106, 91], foot: [124, 116], foot2: [88, 138] },
    b: { hip: [122, 67], sh: [122, 35], hand: [126, 67], foot: [124, 116], foot2: [114, 114] },
    props: [{ t: 'box', x: 108, y: 118, w: 44, h: 22 }],
  },
  sideHop: {
    a: { ...front([124, 78], [106, 138]), foot2: [128, 122] },
    b: { ...front([124, 78], [128, 122]), foot2: [106, 138] }, front: true, secs: 1.6,
  },
  shuffle: {
    a: { hip: [100, 98], sh: [100, 66], hand: [128, 84], foot: [114, 138], foot2: [138, 134] },
    b: { hip: [100, 98], sh: [100, 66], hand: [128, 84], foot: [138, 134], foot2: [114, 138] }, front: true, secs: 0.9,
  },
  lateralLunge: {
    a: front([104, 72], [110, 138]),
    b: { hip: [100, 106], sh: [100, 74], hand: [104, 90], foot: [142, 138], foot2: [120, 138] }, front: true,
  },
  skaterSquat: {
    a: stand([128, 68], { foot2: [80, 126] }),
    b: { hip: [80, 112], sh: [102, 89], hand: [134, 92], foot: FOOT, foot2: [44, 134] },
  },
  sidePlank: {
    a: { hip: [84, 128], sh: [114, 117], hand: [122, 137], foot: [34, 137], hand2: [112, 84] },
    b: { hip: [84, 121], sh: [113, 108], hand: [122, 137], foot: [34, 137], hand2: [112, 75] }, secs: 4,
  },
  cableSquat: { a: stand([116, 72]), b: deep([115, 102]), elbow: -1, props: [{ t: 'cable', from: [172, 136] }] },
  pullThrough: { a: { hip: [78, 92], sh: [106, 77], hand: [84, 102], foot: FOOT }, b: stand([106, 88]), props: [{ t: 'cable', from: [28, 134] }] },
  cableSplit: {
    a: { hip: [90, 91], sh: [92, 59], hand: [108, 78], foot: [114, 138], foot2: [66, 136] },
    b: { hip: [90, 112], sh: [92, 80], hand: [108, 99], foot: [114, 138], foot2: [66, 136] }, elbow: -1, props: [{ t: 'cable', from: [172, 136] }],
  },
  liftRotation: { a: { ...front([113, 84]), hand2: [87, 84] }, b: { ...front([86, 38]), hand2: [114, 38] }, front: true, props: [{ t: 'cable', from: [178, 134] }] },
  chop: { a: { ...front([114, 38]), hand2: [86, 38] }, b: { ...front([87, 84]), hand2: [113, 84] }, front: true, props: [{ t: 'cable', from: [178, 14] }] },
  antiRotation: { a: { ...front([103, 70]), hand2: [97, 70] }, b: { ...front([103, 76]), hand2: [97, 76] }, front: true, secs: 4, props: [{ t: 'cable', from: [178, 104] }] },
  cuff: { a: { ...front([96, 76]), hand2: [116, 88] }, b: { ...front([129, 78]), hand2: [116, 88] }, front: true, props: [{ t: 'cable', from: [26, 84] }] },
  wrist: { a: { hip: [84, 104], sh: [92, 73], hand: [116, 98], foot: [116, 138] }, b: { hip: [84, 104], sh: [92, 73], hand: [117, 91], foot: [116, 138] }, elbow: -1, props: [seat[0], seat[2], db] },
  wristCable: { a: { hip: [84, 104], sh: [92, 73], hand: [116, 98], foot: [116, 138] }, b: { hip: [84, 104], sh: [92, 73], hand: [117, 91], foot: [116, 138] }, elbow: -1, props: [seat[0], seat[2], { t: 'cable', from: [160, 136] }] },
  backExt: {
    a: { hip: [96, 92], sh: [120, 113], hand: [112, 126], foot: [58, 128] },
    b: { hip: [96, 92], sh: [124, 77], hand: [116, 94], foot: [58, 128] },
    knee: -1, props: [{ t: 'line', a: [88, 100], b: [88, 140] }, { t: 'box', x: 78, y: 98, w: 24, h: 5 }],
  },
  spiderCurl: {
    a: { hip: [82, 108], sh: [105, 85], hand: [107, 118], foot: [42, 138] },
    b: { hip: [82, 108], sh: [105, 85], hand: [121, 91], foot: [42, 138] },
    elbow: -1, props: [...slope, db],
  },
  inclineRow: {
    a: { hip: [82, 108], sh: [105, 85], hand: [107, 118], foot: [42, 138] },
    b: { hip: [82, 108], sh: [105, 85], hand: [96, 106], foot: [42, 138] },
    elbow: -1, props: [...slope, db],
  },
  concentration: {
    a: { hip: [84, 104], sh: [103, 78], hand: [113, 110], foot: [116, 138] },
    b: { hip: [84, 104], sh: [103, 78], hand: [116, 80], foot: [116, 138] },
    elbow: -1, props: [seat[0], seat[2], db],
  },
  dragCurl: { a: stand([103, 88]), b: stand([105, 70]), elbow: -1, props: [plate] },
  lowFly: { a: { ...front([128, 82]), hand2: [87, 86] }, b: { ...front([101, 58]), hand2: [87, 86] }, front: true, props: [{ t: 'cable', from: [178, 134] }] },
} satisfies Record<string, Anim>;

export type AnimId = keyof typeof ANIMATIONS;
