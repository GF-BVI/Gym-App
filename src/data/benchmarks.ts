/** Published figures used to put a goal in context. Every number comes from the source beside it, or is labelled as calculated from it. */
export type Gender = 'male' | 'female' | 'other';
export interface Person { age?: number; gender?: Gender; weightKg?: number }
export interface Source { name: string; url: string }
export interface Row { label: string; value: number }
export interface Comparison { rows: Row[]; note: string; sources: Source[] }

const S = {
  mayo: { name: 'Mayo Clinic, push-up test', url: 'https://www.mayoclinic.org/healthy-lifestyle/fitness/in-depth/interval-training/art-20046429' },
  inactive: { name: 'Study of 30 inactive male students (Sports, 2025)', url: 'https://www.mdpi.com/2075-4663/13/12/433' },
  marines: { name: 'Fitness records of 19,678 male US Marines', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7745917' },
  marineWomen: { name: 'McGuire 2011, in a Naval Postgraduate School thesis', url: 'https://apps.dtic.mil/sti/pdfs/ADA607887.pdf' },
  plank: { name: 'Strand et al. 2014, Journal of Human Kinetics', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4096102' },
  bench: { name: 'Cooper Institute norms, published by ACE', url: 'https://contentcdn.eacefitness.com/assets/certification/ace-answers/forms/pt/38_Bench-Press_Assessment_Protocol.pdf' },
  lifting: { name: 'Normative powerlifting data, 809,986 entries', url: 'https://ro.ecu.edu.au/ecuworks2022-2026/4617' },
  five: { name: 'Healthline, IAAF and RunRepeat 2018 data', url: 'https://www.healthline.com/health/exercise-fitness/average-5k-time' },
  ten: { name: 'Medical News Today, RunRepeat 2019 data', url: 'https://www.medicalnewstoday.com/articles/average-10k-time' },
  ftp: { name: 'Allen and Coggan ratings, published by Garmin', url: 'https://www8.garmin.com/manuals/webhelp/GUID-EECCAC99-90D6-4AB1-9A3A-EC433D3365E2/EN-US/GUID-1F58FA8E-09FF-4E51-B9B4-C4B83ED1D6CE.html' },
  golf: { name: 'USGA 2025 figures, reported by TheGrint', url: 'https://thegrint.com/range/post/golfers-handicap-distribution-average-golf-handicap' },
  who: { name: 'World Health Organization, physical activity', url: 'https://www.who.int/News-Room/Fact-Sheets/Detail/Physical-Activity' },
  nice: { name: 'NICE guideline NG246', url: 'https://www.nice.org.uk/guidance/NG246/chapter/Identifying-and-assessing-overweight-obesity-and-central-adiposity' },
  navy: { name: 'US Navy formulas, LibreTexts', url: 'https://med.libretexts.org/Courses/Irvine_Valley_College/Physiology_Labs_at_Home/03:_Anthropometrics/3.02:_Part_B-_Circumference_Measures/3.2.04:_Part_B4-_The_U.S._Navy_body_fat_estimation_formula' },
  power: { name: 'Garmin, cycling training zones', url: 'https://www.garmin.com/en-GB/blog/cycling-training-zones-guide/' },
  oneRm: { name: 'Reynolds et al. 2006, Journal of Strength and Conditioning Research', url: 'https://www.unm.edu/~rrobergs/478RMStrengthPrediction.pdf' },
  tts: { name: '10-20-30 training in 160 recreational runners, 2015', url: 'https://pubmed.ncbi.nlm.nih.gov/25439558/' },
  ttsFirst: { name: 'Gunnarsson and Bangsbo 2012, 18 trained runners', url: 'https://pubmed.ncbi.nlm.nih.gov/22556401/' },
  couch: { name: 'NHS Couch to 5K', url: 'https://www.nhs.uk/better-health/get-active/get-running-with-couch-to-5k/couch-to-5k-running-plan' },
  couchStudy: { name: 'Relph et al. 2023, beginner running programmes', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10487403' },
  higdon: { name: 'Hal Higdon, Novice 10K', url: 'https://www.halhigdon.com/training-programs/10k-training/novice-10k/' },
  daniels: { name: 'Jack Daniels\' method, V.O2', url: 'https://vdoto2.com/LearnMore/TrainingDefinitions' },
  longRun: { name: 'Frandsen et al. 2025, British Journal of Sports Medicine', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12421110' },
  load: { name: 'Haddad et al. 2017, review of the session effort method', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5673663/' },
  golfSpeed: { name: 'Brennan et al. 2024, Sports Medicine', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11239735' },
  mcilroy: { name: 'Rory McIlroy in Golf Digest, 2025', url: 'https://www.golfdigest.com/story/golf-lifting-strength-training-benefits-tour-players-rory-mcilroy-explained' },
  scheffler: { name: "Scottie Scheffler's tournament week, ESPN, 2025", url: 'https://www.espn.com.au/golf/story/_/id/44503506/scottie-scheffler-work-course-masters-augusta-national' },
  tennisJumps: { name: 'Deng et al. 2022, Frontiers in Physiology', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9729950' },
  tennisShoulder: { name: 'Moreno-Pérez et al. 2018, shoulder study', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5808012' },
  nadal: { name: 'Rafael Nadal interview, BJSM blog, 2012', url: 'https://blogs.bmj.com/bjsm/2012/12/14/rafael-nadal-on-medical-treatment-travel-and-trust/' },
  padel: { name: 'Sánchez-Alcaraz and Courel-Ibáñez 2022, padel review', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9180804' },
  coello: { name: "Interview with Arturo Coello's trainer, HEAD", url: 'https://www.head.com/en_SE/rs/stories/interview-with-nacho-coque' },
  rpePower: { name: 'TrainerRoad, power zones with effort ratings', url: 'https://www.trainerroad.com/blog/cycling-power-zones-training-zones-explained/' },
  rpeKey: { name: 'TrainerRoad, effort from 1 to 10', url: 'https://support.trainerroad.com/hc/en-us/articles/360021324932-RPE-Key-Explained' },
  gcnEffort: { name: 'GCN, indoor workouts by perceived effort', url: 'https://www.globalcyclingnetwork.com/how-to/training/gcns-best-indoor-cycling-workouts-ftp-vo2-hiit-and-endurance' },
  ftpLimits: { name: 'TrainingPeaks, limits of the 95% rule', url: 'https://www.trainingpeaks.com/blog/the-physiology-of-ftp-and-new-testing-protocols/' },
  hrZones: { name: 'Cleveland Clinic, heart rate zones', url: 'https://health.clevelandclinic.org/exercise-heart-rate-zones-explained' },
  maxHr: { name: 'Shookster et al. 2020, accuracy of maximum heart rate formulas', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7523886' },
  zone2: { name: 'Meixner et al. 2025, study of zone 2 markers', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11986187/' },
  zone2Review: { name: 'Review of zone 2 training, Sports Medicine, 2025', url: 'https://pubmed.ncbi.nlm.nih.gov/40560504/' },
  vo2: { name: 'Helgerud et al. 2007, interval training study', url: 'https://scholars.duke.edu/individual/pub719238' },
  hills: { name: 'Barnes et al. 2013, uphill interval study', url: 'https://read.qxmd.com/read/23538293/effects-of-different-uphill-interval-training-programs-on-running-economy-and-performance' },
  tape: { name: 'US Marine Corps study of tape and DXA scans (2022)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9008774/' },
  rugbyField: { name: 'World Rugby, Law 1, the ground', url: 'https://passport.world.rugby/laws-of-the-game/laws-by-number/1-the-ground' },
  tennisCourt: { name: 'ITF Rules of Tennis 2026, Rule 1', url: 'https://www.itftennis.com/media/7221/2026-rules-of-tennis-english.pdf' },
  padelCourt: { name: 'FIP Rules of Padel', url: 'https://www.padelfip.com/wp-content/uploads/2025/12/FIP_Rules-of-Padel.pdf' },
  tennisRest: { name: 'Complete Conditioning for Tennis, tennis and energy systems', url: 'https://us.humankinetics.com/blogs/excerpt/tennis-and-energy-systems' },
  armyGuide: { name: 'US Army, fitness test training guide, version 1.2 (2018)', url: 'https://www.army.mil/e2/downloads/rv7/acft/acft_training_guide_final.pdf' },
  niaWorkout: { name: 'National Institute on Aging, Workout to Go', url: 'https://www.govinfo.gov/content/pkg/GOVPUB-HE20-PURL-gpo62941/pdf/GOVPUB-HE20-PURL-gpo62941.pdf' },
  fiveByFive: { name: 'StrongLifts, 5x5 program', url: 'https://stronglifts.com/stronglifts-5x5/workout-program/' },
  ppl: { name: 'PureGym, push pull legs', url: 'https://www.puregym.com/blog/push-pull-legs/' },
  splitReview: { name: 'Ramos-Campo et al. 2024, split and full-body training', url: 'https://pubmed.ncbi.nlm.nih.gov/38595233/' },
  repsAtLoad: { name: 'Nuzzo et al. 2024, repetitions at a share of the one-rep max, 269 studies', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10933212' },
  acsmLifting: { name: 'American College of Sports Medicine, resistance training guidelines 2026', url: 'https://acsm.org/resistance-training-guidelines-update-2026/' },
  timeReview: { name: 'Iversen et al. 2021, time-efficient strength training', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8449772' },
  deloadSurvey: { name: 'Rogerson et al. 2024, survey of 246 strength athletes', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10948666' },
  deloadPanel: { name: 'Bell et al. 2023, panel of coaches', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10511399/' },
  deloadTrial: { name: 'Coleman et al. 2024, trial of a week without training', url: 'https://peerj.com/articles/16777' },
  samsungRoutes: { name: 'Samsung, use GPX routes', url: 'https://www.samsung.com/us/support/answer/ANS10003407' },
  run12: { name: 'Cooper Institute, 12-minute run', url: 'https://www.cooperinstitute.org/blog/50-years-of-the-cooper-12-minute-run' },
  run12Formula: { name: 'Topend Sports, 12-minute run formula', url: 'https://new.topendsports.com/testing/tests/walk-run.htm' },
  run12Valid: { name: 'Mayorga-Vega et al. 2016, review of running tests', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4795745' },
  raceTimes: { name: 'Vickers and Vertosick 2016, race times of recreational runners', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5000509' },
  skinfoldMen: { name: 'Jackson and Pollock 1978, body density of men', url: 'https://pubmed.ncbi.nlm.nih.gov/718832/' },
  skinfoldWomen: { name: 'Jackson, Pollock and Ward 1980, body density of women', url: 'https://pubmed.ncbi.nlm.nih.gov/7402053/' },
  skinfoldCheck: { name: 'Study comparing caliper equations with DXA scans', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC2873181' },
  skinfoldSites: { name: 'Topend Sports, skinfold equations', url: 'https://www.topendsports.com/testing/density-jackson-pollock.htm' },
  restStrength: { name: 'Grgic et al. 2018, Sports Medicine', url: 'https://pubmed.ncbi.nlm.nih.gov/28933024/' },
  restMuscle: { name: 'Singer et al. 2024, Frontiers in Sports and Active Living', url: 'https://www.frontiersin.org/articles/10.3389/fspor.2024.1429789/full' },
  restReview: { name: 'de Salles et al. 2009, Sports Medicine', url: 'https://pubmed.ncbi.nlm.nih.gov/19691365/' },
  restAcsm: { name: 'ACSM position stand 2009', url: 'https://pubmed.ncbi.nlm.nih.gov/19204579/' },
  halfSets: { name: 'Pelland et al. 2024, weekly sets and frequency (preprint)', url: 'https://sportrxiv.org/index.php/server/preprint/view/460' },
  weeklySets: { name: 'ACSM resistance training guidelines 2026', url: 'https://acsm.org/resistance-training-guidelines-update-2026/' },
  taper: { name: 'Bosquet et al. 2007, review of tapering', url: 'https://pubmed.ncbi.nlm.nih.gov/17762369/' },
  loadRatio: { name: 'Impellizzeri et al. 2020, limits of load ratios', url: 'https://opus.lib.uts.edu.au/handle/10453/141898' },
  skinfoldHow: { name: 'University of New Mexico, body composition', url: 'https://www.unm.edu/~lkravitz/Article%20folder/bodycomp.html' },
} satisfies Record<string, Source>;
export const SOURCES = S;

type Pair = Record<'male' | 'female', number[]>;
const word = { male: 'men', female: 'women' };
const sexes = (g?: Gender): ('male' | 'female')[] => (g === 'male' || g === 'female' ? [g] : ['male', 'female']);
/** Index of the last band whose lower age is not above the person's age. */
const band = (from: number[], age: number) => Math.max(0, from.findLastIndex((a) => age >= a));

const PUSH_AGES = [25, 35, 45, 55, 65];
const PUSH: Pair = { male: [28, 21, 16, 12, 10], female: [20, 19, 14, 10, 10] };

const FIVE_FROM = [0, 20, 30, 40, 50, 60];
const FIVE_NAME = ['under 20', '20 to 29', '30 to 39', '40 to 49', '50 to 59', '60 and over'];
const FIVE: Pair = { // seconds
  male: [1888, 1999, 2076, 2124, 2194, 2442],
  female: [2318, 2324, 2413, 2500, 2637, 2921],
};

const TEN_FROM = [16, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65];
const TEN_NAME = ['16 to 19', '20 to 24', '25 to 29', '30 to 34', '35 to 39', '40 to 44', '45 to 49', '50 to 54', '55 to 59', '60 to 64', '65 and over'];
const TEN: Pair = {
  male: [2796, 3100, 3211, 3261, 3267, 3211, 3335, 3372, 3540, 3528, 3782],
  female: [3621, 3590, 3745, 3751, 3739, 3757, 3807, 3844, 4061, 4191, 4737],
};

const BENCH_FROM = [0, 20, 30, 40, 50, 60];
const BENCH_NAME = ['under 20', '20 to 29', '30 to 39', '40 to 49', '50 to 59', '60 and over'];
/** Share of body weight at the 40th, 60th and 80th percentile. */
const BENCH: Record<'male' | 'female', [number, number, number][]> = {
  male: [[1.06, 1.19, 1.34], [0.99, 1.14, 1.32], [0.88, 0.98, 1.12], [0.8, 0.88, 1.0], [0.71, 0.79, 0.9], [0.66, 0.72, 0.82]],
  female: [[0.58, 0.65, 0.77], [0.59, 0.7, 0.8], [0.53, 0.6, 0.7], [0.5, 0.54, 0.62], [0.44, 0.48, 0.55], [0.43, 0.47, 0.54]],
};

/** Lower edge of "fair", "good" and "excellent" in watts per kg. */
const FTP = { male: [2.23, 2.79, 3.93], female: [1.9, 2.36, 3.33] };

const TOP_LIFT = { squat: { male: 2.83, female: 2.26 }, deadlift: { male: 3.25, female: 2.66 } };

const kg = (n: number) => Math.round(n);
const adult = (p: Person) => p.age !== undefined && p.age >= 18;
const need = (note: string): Comparison => ({ rows: [], note, sources: [] });
const AGE = 'Add your age in your profile to compare this goal.';
const YOUNG = 'These figures are for adults, so there is no comparison for your age.';
const missingAge = (p: Person) => need(p.age === undefined ? AGE : YOUNG);

export type BenchmarkId = 'pushup' | 'pullup' | 'plank' | 'bench' | 'squat' | 'deadlift' | 'five' | 'ten' | 'distance' | 'ftp' | 'court' | 'handicap' | 'own';

export function compare(id: BenchmarkId, p: Person): Comparison {
  const both = sexes(p.gender);
  switch (id) {
    case 'pushup': {
      if (!adult(p)) return missingAge(p);
      const i = PUSH_AGES.reduce((b, a, j) => (Math.abs(a - p.age!) < Math.abs(PUSH_AGES[b] - p.age!) ? j : b), 0);
      return { rows: both.map((g) => ({ label: `Good level, ${word[g]} aged about ${PUSH_AGES[i]}`, value: PUSH[g][i] })), note: 'This is the count that marks a good fitness level for the age, done in one go.', sources: [S.mayo] };
    }
    case 'pullup': {
      if (!adult(p)) return missingAge(p);
      const rows: Row[] = [];
      if (both.includes('male')) rows.push({ label: 'Inactive male students, calculated average', value: 3.7 }, { label: 'Male US Marines aged 21 to 25, average', value: 18 });
      if (both.includes('female')) rows.push({ label: 'Female US Marine volunteers, calculated average', value: 1.6 });
      return { rows, note: `No published average for healthy adults by age was found. These studied groups are the closest, so treat them as reference points.${both.includes('male') ? ' The student figure is our average of the three groups in the study, before training.' : ''}${both.includes('female') ? ' The figure for women is our average of three groups of volunteers, weighted by size. They were fitter than the average female Marine.' : ''}`, sources: [...(both.includes('male') ? [S.inactive, S.marines] : []), ...(both.includes('female') ? [S.marineWomen] : [])] };
    }
    case 'plank':
      if (!adult(p)) return missingAge(p);
      return { rows: both.map((g) => ({ label: `Median, college-aged ${word[g]}`, value: g === 'male' ? 110 : 72 })), note: 'Measured in 471 college-aged people. If you are older, expect a lower typical time.', sources: [S.plank] };
    case 'bench': {
      if (!adult(p)) return missingAge(p);
      if (!p.weightKg) return need('Add your weight to compare this goal. The norms are a share of body weight.');
      const i = band(BENCH_FROM, p.age!);
      return {
        rows: both.flatMap((g) => [
          { label: `Fair (40th percentile), ${word[g]} ${BENCH_NAME[i]}`, value: kg(BENCH[g][i][0] * p.weightKg!) },
          { label: `Good (60th percentile), ${word[g]} ${BENCH_NAME[i]}`, value: kg(BENCH[g][i][1] * p.weightKg!) },
          { label: `Excellent (80th percentile), ${word[g]} ${BENCH_NAME[i]}`, value: kg(BENCH[g][i][2] * p.weightKg!) },
        ]),
        note: 'Scaled to your body weight. The middle of the range sits between fair and good.', sources: [S.bench],
      };
    }
    case 'squat':
    case 'deadlift': {
      if (!adult(p)) return missingAge(p);
      if (!p.weightKg) return need('Add your weight to compare this goal. The figures are a share of body weight.');
      if (p.age! > 35) return need('Published norms for everyday adults were found only for the bench press. The competition data covers ages 18 to 35, so there is no fair comparison for you here.');
      return { rows: both.map((g) => ({ label: `Top 10% of competing ${g} powerlifters, 18 to 35`, value: kg(TOP_LIFT[id][g] * p.weightKg!) })), note: 'This is an elite mark, not a healthy average. No published average for everyday adults was found.', sources: [S.lifting] };
    }
    case 'five': {
      if (p.age === undefined) return need(AGE);
      const i = band(FIVE_FROM, p.age);
      return { rows: both.map((g) => ({ label: `Average, ${word[g]} ${FIVE_NAME[i]}`, value: FIVE[g][i] })), note: 'Average 5 km times for 2018. The source does not describe who the runners were.', sources: [S.five] };
    }
    case 'ten': {
      if (p.age === undefined) return need(AGE);
      if (p.age < 16) return need(YOUNG);
      const i = band(TEN_FROM, p.age);
      return { rows: both.map((g) => ({ label: `Average, ${word[g]} ${TEN_NAME[i]}`, value: TEN[g][i] })), note: 'Averages from a 2019 analysis of recreational runners.', sources: [S.ten] };
    }
    case 'distance': {
      const i = p.age === undefined ? -1 : band(FIVE_FROM, p.age);
      const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      const five = i < 0 ? '' : `The average 5 km time is ${both.map((g) => `${clock(FIVE[g][i])} (${word[g]} ${FIVE_NAME[i]})`).join(' and ')}. `;
      return { rows: [], note: `${five}No published average distance for healthy adults was found. For scale, about 31% of adults worldwide do less than the recommended 150 minutes of moderate activity a week. Running for 150 minutes a week puts you ahead of that group.`, sources: [...(five ? [S.five] : []), S.who] };
    }
    case 'court':
      return { rows: [], note: 'Adults are advised to do at least 150 minutes of moderate activity a week. About 31% worldwide do less. Two games of 75 minutes, or a round of golf on foot, would go a long way.', sources: [S.who] };
    case 'own':
      return need('The app has no published average to compare this with, so it follows your own trend.');
    case 'handicap':
      return { rows: both.map((g) => ({ label: `Average, ${word[g]} in the US with a handicap`, value: g === 'male' ? 14 : 28.8 })), note: 'From about 3.68 million golfers who keep a handicap, so golfers without one are not counted. No figures by age were found.', sources: [S.golf] };
    case 'ftp':
      if (!adult(p)) return missingAge(p);
      if (!p.weightKg) return need('Add your weight to compare this goal. The ratings use watts per kg.');
      return {
        rows: both.flatMap((g) => ['Fair', 'Good', 'Excellent'].map((n, j) => ({ label: `${n} from, ${word[g]} who cycle`, value: Math.round(FTP[g][j] * p.weightKg!) }))),
        note: 'Ratings for cyclists, scaled to your body weight. They are not adjusted for age.', sources: [S.ftp],
      };
  }
}

export const bmi = (weightKg?: number, heightCm?: number) => (weightKg && heightCm ? weightKg / (heightCm / 100) ** 2 : null);

/** NICE classes for adults. */
export function bmiClass(value: number) {
  const v = Math.round(value * 10) / 10;
  return v < 18.5 ? 'Underweight' : v < 25 ? 'Healthy weight' : v < 30 ? 'Overweight' : v < 35 ? 'Obesity, class 1' : v < 40 ? 'Obesity, class 2' : 'Obesity, class 3';
}

/** NICE classes, given for adults with a BMI under 35. Null above that. */
export function waistClass(ratio: number, bmiValue?: number | null) {
  if (bmiValue && bmiValue >= 35) return null;
  const r = Math.round(ratio * 100) / 100;
  return r < 0.4 ? 'Below the healthy range' : r < 0.5 ? 'Healthy range' : r < 0.6 ? 'Increased health risk' : 'Further increased health risk';
}

export interface Tape { waist?: number; neck?: number; hips?: number }
/**
 * US Navy (Hodgdon and Beckett) body fat estimate, in percent. Measurements are in cm; the equations use inches.
 * Null when a measurement is missing or the result is not believable.
 */
export function navyBodyFat(sex: 'male' | 'female', { waist, neck, hips }: Tape, heightCm?: number) {
  if (!waist || !neck || !heightCm || (sex === 'female' && !hips)) return null;
  const inches = (cm: number) => Math.log10(cm / 2.54);
  const fat = sex === 'male'
    ? 86.01 * inches(waist - neck) - 70.041 * inches(heightCm) + 36.76
    : 163.205 * inches(waist + hips! - neck) - 97.684 * inches(heightCm) - 78.387;
  return fat >= 2 && fat <= 70 ? fat : null;
}
