/** Colours to choose from. What a colour means differs by brand, so each band has its own resistance. */
export const BAND_COLORS: [string, string][] = [
  ['Yellow', '#f2c40f'], ['Red', '#d0202f'], ['Green', '#2e9e4f'], ['Blue', '#2563c9'], ['Black', '#1a1a1a'], ['Purple', '#7b3fb5'], ['Orange', '#ef7d1a'],
  ['Pink', '#ee7fae'], ['White', '#ffffff'], ['Grey', '#8d8d8d'], ['Silver', '#c4c8cc'], ['Gold', '#bf9b30'], ['Brown', '#7a4b2a'], ['Turquoise', '#22b3b0'],
];
export const swatch = (color: string) => BAND_COLORS.find(([n]) => n === color)?.[1] ?? 'transparent';
