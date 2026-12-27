export type EquipId =
  | 'barbell' | 'ezbar' | 'dumbbells' | 'kettlebell' | 'flatbench' | 'adjbench' | 'rack'
  | 'pullupbar' | 'dipbars' | 'bands'
  | 'smith' | 'latpulldown' | 'cablerow' | 'cabletower' | 'legpress' | 'hacksquat' | 'legext' | 'legcurl'
  | 'chestpress' | 'shoulderpress' | 'pecdeck' | 'calfmachine' | 'backext' | 'preacher'
  | 'spinbike' | 'treadmill';

export interface EquipmentItem {
  id: EquipId;
  name: string;
  group: 'Free weights and benches' | 'Bodyweight aids' | 'Home gym machines' | 'Cardio';
}

export const EQUIPMENT: EquipmentItem[] = [
  { id: 'dumbbells', name: 'Dumbbells', group: 'Free weights and benches' },
  { id: 'barbell', name: 'Barbell and plates', group: 'Free weights and benches' },
  { id: 'ezbar', name: 'EZ curl bar', group: 'Free weights and benches' },
  { id: 'kettlebell', name: 'Kettlebell', group: 'Free weights and benches' },
  { id: 'flatbench', name: 'Flat bench', group: 'Free weights and benches' },
  { id: 'adjbench', name: 'Adjustable bench', group: 'Free weights and benches' },
  { id: 'rack', name: 'Squat rack or stands', group: 'Free weights and benches' },
  { id: 'pullupbar', name: 'Pull-up bar', group: 'Bodyweight aids' },
  { id: 'dipbars', name: 'Dip bars', group: 'Bodyweight aids' },
  { id: 'bands', name: 'Resistance bands', group: 'Bodyweight aids' },
  { id: 'smith', name: 'Smith machine', group: 'Home gym machines' },
  { id: 'latpulldown', name: 'Lat pulldown', group: 'Home gym machines' },
  { id: 'cablerow', name: 'Seated cable row', group: 'Home gym machines' },
  { id: 'cabletower', name: 'Cable tower', group: 'Home gym machines' },
  { id: 'legpress', name: 'Leg press', group: 'Home gym machines' },
  { id: 'hacksquat', name: 'Hack squat', group: 'Home gym machines' },
  { id: 'legext', name: 'Leg extension', group: 'Home gym machines' },
  { id: 'legcurl', name: 'Leg curl', group: 'Home gym machines' },
  { id: 'chestpress', name: 'Chest press', group: 'Home gym machines' },
  { id: 'shoulderpress', name: 'Shoulder press', group: 'Home gym machines' },
  { id: 'pecdeck', name: 'Pec deck', group: 'Home gym machines' },
  { id: 'calfmachine', name: 'Calf raise machine', group: 'Home gym machines' },
  { id: 'backext', name: 'Back extension bench', group: 'Home gym machines' },
  { id: 'preacher', name: 'Preacher curl pad', group: 'Home gym machines' },
  { id: 'spinbike', name: 'Reebok GSB One bike', group: 'Cardio' },
  { id: 'treadmill', name: 'Treadmill', group: 'Cardio' },
];

export const equipmentName = (id: EquipId) => EQUIPMENT.find((e) => e.id === id)?.name ?? id;

/** Home gyms with known stations, so that the name alone is enough. */
export const KNOWN_GYMS: { match: RegExp; name: string; unlocks: EquipId[]; stackKg: number; maxUserKg: number; source: string; url: string }[] = [
  {
    match: /\bhs\b.*(fitness|gym)|club gym|head ?start/i,
    name: 'HS Fitness Club Gym',
    unlocks: ['chestpress', 'pecdeck', 'latpulldown', 'cablerow', 'legext', 'legcurl', 'preacher'],
    stackKg: 60,
    maxUserKg: 110,
    source: 'PriceCheck listing',
    url: 'https://www.pricecheck.co.za/offers/150667637/HS+Fitness+Club+Gym',
  },
];
