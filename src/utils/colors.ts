import { Alignment, Faction, Occupier } from '../types/ww2';

/**
 * Permanent, consistent base political-entity fill color for EVERY country on Earth (1931–1946).
 * Every political entity keeps ONE consistent color across all time periods; military occupation
 * is always layered cleanly on top with consistent power-specific diagonal hatching!
 */
export const COUNTRY_BASE_FILL: Record<string, string> = {
  // === AXIS CORE POWERS ===
  '276': '#6e2e33', // Germany — Iron Crimson
  '380': '#7c4a33', // Italy — Italian Terracotta
  '434': '#7c4a33', // Italian Libya
  '232': '#7c4a33', // Italian Eritrea
  '706': '#7c4a33', // Italian Somaliland
  '392': '#8f3b26', // Empire of Japan — Imperial Rising-Sun Rust

  // === SOVIET UNION (100% Unified Consistent Soviet Pine-Green across 1931–1946!) ===
  '643': '#2a6046', // Russia (USSR)
  '804': '#2a6046', // Ukrainian SSR (USSR)
  '112': '#2a6046', // Byelorussian SSR (USSR)
  '398': '#2a6046', // Kazakh SSR (USSR)
  '268': '#2a6046', // Georgian SSR
  '051': '#2a6046', // Armenian SSR
  '031': '#2a6046', // Azerbaijan SSR
  '860': '#2a6046', // Uzbek SSR
  '795': '#2a6046', // Turkmen SSR
  '417': '#2a6046', // Kirghiz SSR
  '762': '#2a6046', // Tajik SSR
  '496': '#396b54', // Mongolian People's Republic (Soviet Ally)

  // === UNITED STATES & WESTERN HEMISPHERE ===
  '840': '#27558a', // United States — American Navy Blue
  '608': '#366594', // Philippines (U.S. Commonwealth -> Independent 1946)
  '124': '#2c5f8a', // Canada (British Commonwealth)
  '484': '#4a606c', // Mexico
  '076': '#4c5c6e', // Brazil (Allied Expeditionary Force in Italy!)
  '591': '#446175', // Panama (Two-Ocean Canal Chokepoint)
  '862': '#4b6370', // Venezuela (Allied Oil Lifeline)
  '032': '#555d66', // Argentina

  // === BRITISH EMPIRE & COMMONWEALTH ===
  '826': '#2b5d87', // United Kingdom
  '470': '#2b5d87', // Malta
  '196': '#2b5d87', // Cyprus
  '818': '#2b5d87', // Egypt (British Suez Base)
  '729': '#316287', // Anglo-Egyptian Sudan
  '728': '#316287', // Anglo-Egyptian Sudan (South — unified prior to 2011)
  '404': '#316287', // British Kenya
  '710': '#316287', // South Africa
  '356': '#306587', // British India
  '586': '#306587', // British India (West / Pakistan)
  '050': '#306587', // British India (Bengal / Bangladesh)
  '144': '#306587', // Ceylon (Sri Lanka)
  '104': '#376c8c', // British Burma (Myanmar)
  '458': '#356a8a', // British Malaya (Malaysia)
  '702': '#356a8a', // Singapore
  '096': '#356a8a', // Brunei
  '036': '#2d628c', // Australia
  '554': '#2d628c', // New Zealand
  '598': '#356a8e', // Papua New Guinea (Australian Territory)
  '090': '#356a8e', // Solomon Islands (British Protectorate)
  '242': '#356a8e', // Fiji

  // === FRANCE & FRENCH EMPIRE ===
  '250': '#386a98', // France
  '012': '#386a98', // French Algeria
  '504': '#386a98', // French Morocco
  '788': '#386a98', // Tunisia
  '760': '#386a98', // French Syria
  '422': '#386a98', // French Lebanon
  '450': '#386a98', // French Madagascar
  '148': '#386a98', // Free French Equatorial Africa (Chad)
  '120': '#386a98', // Cameroon
  '178': '#386a98', // Congo
  '140': '#386a98', // Central African Republic
  '266': '#386a98', // Gabon
  '704': '#386a98', // French Indochina (Vietnam)
  '116': '#386a98', // French Indochina (Cambodia)
  '418': '#386a98', // French Indochina (Laos)
  '540': '#386a98', // New Caledonia (Free French Pacific Base!)
  '180': '#466a85', // Belgian Congo (Free Belgian Uranium & Minerals Hub)
  '626': '#5a5f66', // Portuguese Timor

  // === CHINA & EAST ASIA ===
  '156': '#6e6542', // Republic of China — Warm Chinese Ochre-Gold
  '158': '#6e6542', // Taiwan / Formosa (Japanese colony 1895–1945 -> China 1945)
  '408': '#556878', // Korea (North — Japanese Empire 1910–45 -> Soviet Zone 1945)
  '410': '#556878', // Korea (South — Japanese Empire 1910–45 -> U.S. Zone 1945)
  '764': '#6b5944', // Thailand (Siam)

  // === DUTCH EMPIRE ===
  '528': '#45708c', // Netherlands
  '360': '#45708c', // Dutch East Indies (Indonesia)

  // === EUROPE ===
  '616': '#4e6087', // Poland
  '040': '#5e504c', // Austria
  '203': '#426880', // Czechoslovakia (Bohemia-Moravia)
  '703': '#426880', // Czechoslovakia (Slovakia)
  '056': '#3d6884', // Belgium
  '442': '#497490', // Luxembourg
  '578': '#37617d', // Norway
  '208': '#406b87', // Denmark
  '352': '#3a6480', // Iceland
  '304': '#3a6480', // Greenland
  '246': '#4c6e87', // Finland
  '233': '#4a6b68', // Estonia
  '428': '#466663', // Latvia
  '440': '#4e706d', // Lithuania
  '348': '#6d5843', // Hungary
  '642': '#745d46', // Romania
  '498': '#745d46', // Bessarabia / Moldova
  '100': '#67523f', // Bulgaria
  '688': '#4b6672', // Yugoslavia (Unified consistent slate!)
  '191': '#4b6672',
  '070': '#4b6672',
  '705': '#4b6672',
  '499': '#4b6672',
  '807': '#4b6672',
  '300': '#3c6f8c', // Greece
  '008': '#576570', // Albania
  '231': '#665b45', // Ethiopia (Abyssinia)

  // === MIDDLE EAST ===
  '364': '#5a5a54', // Iran (Persian Corridor Lend-Lease!)
  '368': '#525b61', // Iraq

  // === PERMANENT NEUTRALS & REST OF WORLD ===
  '756': '#4e555e', // Switzerland
  '752': '#525963', // Sweden
  '724': '#5a5652', // Spain
  '620': '#525861', // Portugal
  '372': '#4d5861', // Ireland
  '792': '#595650', // Turkey
  '004': '#53585e', // Afghanistan
  '682': '#56595a', // Saudi Arabia
};

export type CartographicPalette = 'classic' | 'colorblind';

const COLORBLIND_POWER_SHADING: typeof POWER_SHADING = {
  germany: {
    fill: 'rgba(213, 94, 0, 0.46)',
    hatch: 'rgba(255, 136, 48, 0.68)',
    stroke: '#ff8a33',
    label: 'German Military Occupation / Control',
  },
  japan: {
    fill: 'rgba(230, 159, 0, 0.46)',
    hatch: 'rgba(255, 208, 72, 0.68)',
    stroke: '#ffd24d',
    label: 'Imperial Japanese Occupation / Conquest',
  },
  ussr: {
    fill: 'rgba(0, 158, 138, 0.46)',
    hatch: 'rgba(72, 232, 212, 0.62)',
    stroke: '#4de8d4',
    label: 'Soviet (USSR) Military Occupation / Control',
  },
  western_allies: {
    fill: 'rgba(0, 114, 178, 0.46)',
    hatch: 'rgba(86, 180, 233, 0.62)',
    stroke: '#5ec0f5',
    label: 'Western Allied Liberation / Control',
  },
  italy: {
    fill: 'rgba(204, 121, 167, 0.46)',
    hatch: 'rgba(240, 166, 206, 0.62)',
    stroke: '#f0a6ce',
    label: 'Italian Military Occupation',
  },
  vichy: {
    fill: 'rgba(122, 82, 168, 0.48)',
    hatch: 'rgba(202, 168, 240, 0.50)',
    stroke: '#d2b0f5',
    label: 'Vichy Regime Control (1940–1942)',
  },
  axis_ally: {
    fill: 'rgba(213, 94, 0, 0.28)',
    hatch: 'rgba(245, 146, 78, 0.45)',
    stroke: '#f29b5c',
    label: 'Axis Coalition Ally / Co-Belligerent',
  },
};

export function getPowerShading(palette: CartographicPalette = 'classic') {
  return palette === 'colorblind' ? COLORBLIND_POWER_SHADING : POWER_SHADING;
}

export interface StatusMeterColors {
  axisBar: string;
  axisText: string;
  alliedBar: string;
  alliedText: string;
  sovietBar: string;
  sovietText: string;
  neutralBar: string;
  neutralText: string;
}

/**
 * Palette-synchronized colors for the InspectorPanel Global Nations Status stacked bar and counts.
 */
export function getStatusMeterColors(palette: CartographicPalette = 'classic'): StatusMeterColors {
  if (palette === 'colorblind') {
    return {
      axisBar: '#d55e00',
      axisText: '#ff9b52',
      alliedBar: '#0072b2',
      alliedText: '#72c2f5',
      sovietBar: '#009e8a',
      sovietText: '#56ebd8',
      neutralBar: '#64707d',
      neutralText: '#a5b0bd',
    };
  }
  return {
    axisBar: '#c93b3e',
    axisText: '#ff8587',
    alliedBar: '#3b84c7',
    alliedText: '#7bc2ff',
    sovietBar: '#349467',
    sovietText: '#6be0a6',
    neutralBar: '#64707d',
    neutralText: '#a5b0bd',
  };
}

export function getCountryBaseFill(
  countryId: string,
  palette: CartographicPalette = 'classic'
): string {
  const classic = COUNTRY_BASE_FILL[countryId] || '#3d454f';
  if (palette === 'classic') return classic;
  // Okabe-Ito colorblind-safe base fills for key warring powers (high luminance & hue separation)
  if (countryId === '276') return '#8c420c'; // Germany (Vermilion-Brown)
  if (countryId === '392') return '#9c6e0a'; // Japan (Ochre-Gold)
  if (countryId === '380' || countryId === '434' || countryId === '232' || countryId === '706') {
    return '#7d4b6a'; // Italy (Rose-Plum)
  }
  if (
    ['643', '804', '112', '398', '268', '051', '031', '860', '795', '417', '762'].includes(countryId)
  ) {
    return '#156663'; // USSR (Deep Cyan-Teal)
  }
  return classic;
}

/**
 * Resolves a country polygon's base fill preferring its own explicit COUNTRY_BASE_FILL entry
 * (e.g. Italian Eritrea '232' or Somaliland '706') before falling back to an aliased profile.id.
 */
export function resolveCountryBaseFill(
  featureId: string,
  profileId?: string,
  palette: CartographicPalette = 'classic'
): string {
  const effectiveId =
    featureId && COUNTRY_BASE_FILL[featureId] ? featureId : profileId || featureId;
  return getCountryBaseFill(effectiveId, palette);
}

/**
 * Consistent military occupier & coalition shading palette used IDENTICALLY across ALL years
 * (1931–1946), every continent, every morphing frontline, and every post-war occupation zone.
 */
export const POWER_SHADING = {
  germany: {
    fill: 'rgba(196, 38, 44, 0.44)',
    hatch: 'rgba(248, 84, 90, 0.62)',
    stroke: '#ff666b',
    label: 'German Military Occupation / Control',
  },
  japan: {
    fill: 'rgba(212, 82, 34, 0.46)',
    hatch: 'rgba(255, 134, 70, 0.64)',
    stroke: '#ff9452',
    label: 'Imperial Japanese Occupation / Conquest',
  },
  ussr: {
    fill: 'rgba(38, 148, 96, 0.44)',
    hatch: 'rgba(84, 228, 156, 0.56)',
    stroke: '#5ee8a7',
    label: 'Soviet (USSR) Military Occupation / Control',
  },
  western_allies: {
    fill: 'rgba(46, 128, 210, 0.44)',
    hatch: 'rgba(110, 194, 255, 0.56)',
    stroke: '#78c4ff',
    label: 'Western Allied Liberation / Control',
  },
  italy: {
    fill: 'rgba(196, 102, 48, 0.44)',
    hatch: 'rgba(244, 150, 92, 0.60)',
    stroke: '#f09c66',
    label: 'Italian Military Occupation',
  },
  vichy: {
    fill: 'rgba(130, 72, 138, 0.48)',
    hatch: 'rgba(214, 154, 222, 0.45)',
    stroke: '#d8a4e0',
    label: 'Vichy Regime Control (1940–1942)',
  },
  axis_ally: {
    fill: 'rgba(182, 72, 48, 0.28)',
    hatch: 'rgba(232, 118, 86, 0.42)',
    stroke: '#de8062',
    label: 'Axis Coalition Ally / Co-Belligerent',
  },
};

export const ALIGNMENT_FILL: Record<Alignment, string> = {
  allied: '#2b5d87',
  axis: '#6e2e33',
  axis_cobelligerent: '#924b33',
  soviet: '#2a6046',
  neutral: '#4e555e',
  neutral_pro_axis: '#5a534d',
  neutral_pro_allied: '#435868',
  contested: '#734a5e',
  allied_zones: '#3c556e',
};

export const ALIGNMENT_LABEL: Record<Alignment, string> = {
  allied: 'Allied Power',
  axis: 'Axis Power',
  axis_cobelligerent: 'Axis Ally / Co-Belligerent',
  soviet: 'Soviet Union (USSR)',
  neutral: 'Neutral Nation',
  neutral_pro_axis: 'Neutral (Axis-Leaning)',
  neutral_pro_allied: 'Neutral (Allied-Leaning)',
  contested: 'Contested / Partitioned',
  allied_zones: 'Allied Occupation Zones',
};

export const OCCUPIER_HATCH: Record<Exclude<Occupier, null>, { color: string; stroke: string; label: string }> = {
  germany: { color: POWER_SHADING.germany.fill, stroke: POWER_SHADING.germany.stroke, label: POWER_SHADING.germany.label },
  japan: { color: POWER_SHADING.japan.fill, stroke: POWER_SHADING.japan.stroke, label: POWER_SHADING.japan.label },
  ussr: { color: POWER_SHADING.ussr.fill, stroke: POWER_SHADING.ussr.stroke, label: POWER_SHADING.ussr.label },
  italy: { color: POWER_SHADING.italy.fill, stroke: POWER_SHADING.italy.stroke, label: POWER_SHADING.italy.label },
  western_allies: { color: POWER_SHADING.western_allies.fill, stroke: POWER_SHADING.western_allies.stroke, label: POWER_SHADING.western_allies.label },
  allied_zones: { color: 'rgba(120, 145, 195, 0.42)', stroke: '#a0b8e6', label: 'Allied Occupation Administration' },
  vichy: { color: POWER_SHADING.vichy.fill, stroke: POWER_SHADING.vichy.stroke, label: POWER_SHADING.vichy.label },
  axis_minor: { color: POWER_SHADING.axis_ally.fill, stroke: POWER_SHADING.axis_ally.stroke, label: 'Axis Coalition Occupation' },
};

export const FACTION_COLORS: Record<Faction, { bg: string; border: string; text: string; arrow: string; name: string }> = {
  germany: { bg: '#7f1d20', border: '#f27477', text: '#fff0f0', arrow: '#e64548', name: 'Nazi Germany (Wehrmacht)' },
  japan: { bg: '#8f3416', border: '#ff9d66', text: '#fff4ec', arrow: '#ff7d3b', name: 'Empire of Japan (IJA / IJN)' },
  italy: { bg: '#7d4425', border: '#e89b6d', text: '#fff4eb', arrow: '#d97841', name: 'Kingdom of Italy' },
  usa: { bg: '#1e578c', border: '#7ec4ff', text: '#eef7ff', arrow: '#4ea7f5', name: 'United States' },
  uk: { bg: '#216178', border: '#7ee0f5', text: '#edfcff', arrow: '#3ec7e0', name: 'United Kingdom & British Empire' },
  canada: { bg: '#266b75', border: '#8ce6e0', text: '#effffe', arrow: '#48c9c0', name: 'Canada' },
  australia: { bg: '#24667d', border: '#80e0f0', text: '#effcff', arrow: '#45cbe0', name: 'Australia & ANZAC' },
  china: { bg: '#6b5e2e', border: '#f0da7d', text: '#fffbeb', arrow: '#e0c253', name: 'Republic of China' },
  france: { bg: '#2b548f', border: '#8cb8ff', text: '#f0f6ff', arrow: '#5b92eb', name: 'France' },
  free_france: { bg: '#2a4c96', border: '#85a8ff', text: '#f0f4ff', arrow: '#628af0', name: 'Free France' },
  poland: { bg: '#5a4375', border: '#cfa3e8', text: '#fcf0ff', arrow: '#b57fd1', name: 'Poland' },
  yugoslavia: { bg: '#2b5e63', border: '#80e3db', text: '#ecfffe', arrow: '#4cc9bf', name: 'Yugoslav Partisans (NOVJ)' },
  ussr: { bg: '#1e6343', border: '#6ae6ab', text: '#ecfff5', arrow: '#3cc784', name: 'Soviet Union (Red Army)' },
  finland: { bg: '#456380', border: '#9ec4e8', text: '#f0f7ff', arrow: '#76a5d1', name: 'Finland' },
  allies: { bg: '#22598a', border: '#78c0ff', text: '#eef7ff', arrow: '#4ba3f2', name: 'Allied Coalition' },
};

export const POSTWAR_ZONE_COLORS = {
  usa: { fill: 'rgba(46, 128, 210, 0.56)', stroke: '#7ec4ff', hatch: 'rgba(110, 194, 255, 0.52)', label: 'U.S. Occupation Zone' },
  uk: { fill: 'rgba(33, 128, 152, 0.56)', stroke: '#7ee0f5', hatch: 'rgba(110, 216, 236, 0.50)', label: 'British Occupation Zone' },
  france: { fill: 'rgba(72, 92, 184, 0.56)', stroke: '#9eb2ff', hatch: 'rgba(148, 166, 245, 0.50)', label: 'French Occupation Zone' },
  ussr: { fill: POWER_SHADING.ussr.fill, stroke: POWER_SHADING.ussr.stroke, hatch: POWER_SHADING.ussr.hatch, label: 'Soviet Occupation Zone' },
  poland_admin: { fill: 'rgba(78, 96, 135, 0.55)', stroke: '#9db4e6', hatch: 'rgba(130, 155, 210, 0.42)', label: 'Polish Administration (East of Oder-Neisse)' },
};

const COLORBLIND_FACTION_COLORS: typeof FACTION_COLORS = {
  ...FACTION_COLORS,
  germany: { bg: '#8a3908', border: '#ff9652', text: '#fff5ee', arrow: '#e66100', name: 'Nazi Germany (Wehrmacht)' },
  japan: { bg: '#7d5708', border: '#f5cb5c', text: '#fffbeb', arrow: '#e69f00', name: 'Empire of Japan (IJA / IJN)' },
  italy: { bg: '#6e3a59', border: '#f0a6ce', text: '#fff2fa', arrow: '#cc79a7', name: 'Kingdom of Italy' },
  yugoslavia: { bg: '#3b578c', border: '#99c8ff', text: '#f0f7ff', arrow: '#5ea4f5', name: 'Yugoslav Partisans (NOVJ)' },
  ussr: { bg: '#0c5c58', border: '#56ebd8', text: '#edfffe', arrow: '#009e8a', name: 'Soviet Union (Red Army)' },
};

const COLORBLIND_POSTWAR_ZONE_COLORS: typeof POSTWAR_ZONE_COLORS = {
  ...POSTWAR_ZONE_COLORS,
  ussr: {
    fill: COLORBLIND_POWER_SHADING.ussr.fill,
    stroke: COLORBLIND_POWER_SHADING.ussr.stroke,
    hatch: COLORBLIND_POWER_SHADING.ussr.hatch,
    label: 'Soviet Occupation Zone',
  },
};

export function getFactionColors(palette: CartographicPalette = 'classic'): typeof FACTION_COLORS {
  return palette === 'colorblind' ? COLORBLIND_FACTION_COLORS : FACTION_COLORS;
}

export function getPostWarZoneColors(
  palette: CartographicPalette = 'classic'
): typeof POSTWAR_ZONE_COLORS {
  return palette === 'colorblind' ? COLORBLIND_POSTWAR_ZONE_COLORS : POSTWAR_ZONE_COLORS;
}

export function getBattleVictorColors(palette: CartographicPalette = 'classic'): {
  axisFill: string;
  axisAura: string;
  axisPulseRgb: string;
  ussrFill: string;
  ussrAura: string;
  ussrPulseRgb: string;
  alliesFill: string;
  alliesAura: string;
  alliesPulseRgb: string;
} {
  if (palette === 'colorblind') {
    return {
      axisFill: '#e66100',
      axisAura: 'rgba(230, 97, 0, 0.44)',
      axisPulseRgb: '230, 97, 0',
      ussrFill: '#00a896',
      ussrAura: 'rgba(0, 168, 150, 0.40)',
      ussrPulseRgb: '0, 184, 162',
      alliesFill: '#4ea8f5',
      alliesAura: 'rgba(78, 168, 245, 0.38)',
      alliesPulseRgb: '86, 180, 233',
    };
  }
  return {
    axisFill: '#e64548',
    axisAura: 'rgba(235, 72, 72, 0.42)',
    axisPulseRgb: '255, 118, 72',
    ussrFill: '#3ec987',
    ussrAura: 'rgba(68, 215, 142, 0.38)',
    ussrPulseRgb: '68, 224, 152',
    alliesFill: '#4ea8f5',
    alliesAura: 'rgba(85, 175, 255, 0.38)',
    alliesPulseRgb: '92, 186, 255',
  };
}

export interface OverlayAccentPalette {
  uboatFillRgb: string;
  uboatStroke: string;
  blackPitHatch: string;
  blackPitLabel: string;
  blackPitSubLabel: string;
  raiderStroke: string;
  radarRgb: string;
  airVWeapon: string;
  airAirlift: string;
  airAxis: string;
  airRaf: string;
  airAllied: string;
  atlanticWallStroke: string;
  ironCurtainStroke: string;
  korea38Stroke: string;
  korea38Label: string;
  unitAttackPulseRgb: string;
}

/**
 * Palette-synchronized colors for tactical map overlays (U-boat zones, raider tracks,
 * radar waves, air corridors, fortifications, Cold War borders, and attacking unit rings).
 */
export function getOverlayAccentColors(
  palette: CartographicPalette = 'classic'
): OverlayAccentPalette {
  if (palette === 'colorblind') {
    return {
      uboatFillRgb: '213, 94, 0',
      uboatStroke: 'rgba(255, 138, 51, 0.80)',
      blackPitHatch: 'rgba(230, 120, 30, 0.28)',
      blackPitLabel: '#ffb066',
      blackPitSubLabel: 'rgba(255, 222, 188, 0.85)',
      raiderStroke: 'rgba(230, 159, 0, 0.92)',
      radarRgb: '86, 180, 233',
      airVWeapon: '#cc79a7',
      airAirlift: '#56ebd8',
      airAxis: '#e69f00',
      airRaf: '#a8bfff',
      airAllied: '#56b4e9',
      atlanticWallStroke: 'rgba(230, 110, 20, 0.88)',
      ironCurtainStroke: 'rgba(230, 97, 0, 0.95)',
      korea38Stroke: 'rgba(230, 97, 0, 0.95)',
      korea38Label: '#ffab5c',
      unitAttackPulseRgb: '230, 97, 0',
    };
  }
  return {
    uboatFillRgb: '215, 50, 56',
    uboatStroke: 'rgba(245, 92, 92, 0.72)',
    blackPitHatch: 'rgba(225, 65, 65, 0.25)',
    blackPitLabel: '#ff8c8c',
    blackPitSubLabel: 'rgba(255, 190, 190, 0.82)',
    raiderStroke: 'rgba(255, 118, 72, 0.88)',
    radarRgb: '82, 235, 175',
    airVWeapon: '#ff5ee2',
    airAirlift: '#6ef2d6',
    airAxis: '#ff7847',
    airRaf: '#9cb3ff',
    airAllied: '#6cd2ff',
    atlanticWallStroke: 'rgba(240, 102, 102, 0.85)',
    ironCurtainStroke: 'rgba(255, 85, 85, 0.92)',
    korea38Stroke: 'rgba(255, 95, 95, 0.95)',
    korea38Label: '#ff8c8c',
    unitAttackPulseRgb: '255, 92, 92',
  };
}

export interface IslandNodePalette {
  japan: string;
  contested: string;
  allies: string;
  contestedPulseRgb: string;
}

/**
 * Palette-synchronized colors for Pacific island-hopping control nodes
 * (Classic vs Okabe-Ito Colorblind-Safe).
 */
export function getIslandNodeColors(
  palette: CartographicPalette = 'classic'
): IslandNodePalette {
  if (palette === 'colorblind') {
    return {
      japan: '#ffd24d',
      contested: '#f0a6ce',
      allies: '#5ec0f5',
      contestedPulseRgb: '240, 166, 206',
    };
  }
  return {
    japan: '#f0863a',
    contested: '#ffcf48',
    allies: '#4da8ff',
    contestedPulseRgb: '255, 110, 64',
  };
}

export function getGhostOutlineColor(
  controller: 'germany' | 'japan' | 'ussr' | 'western_allies' | 'italy' | 'vichy',
  palette: CartographicPalette = 'classic'
): string {
  const ps = getPowerShading(palette);
  if (controller === 'japan') return ps.japan.stroke;
  if (controller === 'western_allies') return ps.western_allies.stroke;
  if (controller === 'ussr') return ps.ussr.stroke;
  if (controller === 'italy') return ps.italy.stroke;
  if (controller === 'vichy') return ps.vichy.stroke;
  return ps.germany.stroke;
}

const COLORBLIND_ALIGNMENT_FILL: Record<Alignment, string> = {
  allied: '#0072b2',
  axis: '#b84f00',
  axis_cobelligerent: '#c97e00',
  soviet: '#009e8a',
  neutral: '#58606b',
  neutral_pro_axis: '#7d6250',
  neutral_pro_allied: '#3a6c8c',
  contested: '#9b5c80',
  allied_zones: '#3c6e91',
};

export function getAlignmentFill(
  alignment: Alignment,
  palette: CartographicPalette = 'classic'
): string {
  return palette === 'colorblind' ? COLORBLIND_ALIGNMENT_FILL[alignment] : ALIGNMENT_FILL[alignment];
}

export interface TelemetryPaletteColors {
  usnCarriers: string;
  usnCarriersText: string;
  ijnCarriers: string;
  ijnCarriersText: string;
  atlanticBuilt: string;
  atlanticBuiltText: string;
  atlanticSunk: string;
  atlanticSunkText: string;
  atlanticSunkDash?: string;
  alliedAir: string;
  alliedAirText: string;
  axisAir: string;
  axisAirText: string;
  axisAirDash?: string;
  casualties: string;
}

export function getTelemetryPaletteColors(
  palette: CartographicPalette = 'classic'
): TelemetryPaletteColors {
  if (palette === 'colorblind') {
    return {
      usnCarriers: '#56b4e9',
      usnCarriersText: '#7ccbf7',
      ijnCarriers: '#e69f00',
      ijnCarriersText: '#ffd24d',
      atlanticBuilt: '#56b4e9',
      atlanticBuiltText: '#7ccbf7',
      atlanticSunk: '#e66100',
      atlanticSunkText: '#ff9652',
      atlanticSunkDash: '3 2',
      alliedAir: '#56b4e9',
      alliedAirText: '#7ccbf7',
      axisAir: '#e66100',
      axisAirText: '#ff9652',
      axisAirDash: '3 2',
      casualties: '#cc79a7',
    };
  }
  return {
    usnCarriers: '#3d9cf0',
    usnCarriersText: '#7ac8ff',
    ijnCarriers: '#e87932',
    ijnCarriersText: '#ff9c59',
    atlanticBuilt: '#44cf95',
    atlanticBuiltText: '#6fe8b6',
    atlanticSunk: '#e64b4e',
    atlanticSunkText: '#ff7878',
    alliedAir: '#4fa8f5',
    alliedAirText: '#7ec4ff',
    axisAir: '#cf3e44',
    axisAirText: '#f2787a',
    casualties: '#e06b52',
  };
}
