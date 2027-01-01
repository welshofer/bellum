import { BattleEvent, Faction } from '../types/ww2';
import { parseDateToDay } from './time';

export type FactionSpotlight =
  | 'all'
  | 'axis_europe'
  | 'western_allies'
  | 'ussr'
  | 'japan'
  | 'china';

export interface FactionSpotlightOption {
  id: FactionSpotlight;
  label: string;
  shortLabel: string;
  accent: string;
}

export interface SpotlightContext {
  theater?: string;
  lon?: number;
  day?: number;
}

const FINLAND_CONTINUATION_START = parseDateToDay('1941-06-25');
const FINLAND_CONTINUATION_END = parseDateToDay('1944-09-18');
const ITALY_COBELLIGERENT_START = parseDateToDay('1943-10-13');

export const FACTION_SPOTLIGHTS: FactionSpotlightOption[] = [
  { id: 'all', label: 'All Belligerents', shortLabel: 'All', accent: '#d4a857' },
  { id: 'western_allies', label: 'Western Allies', shortLabel: 'Allies', accent: '#5db8ff' },
  { id: 'ussr', label: 'Soviet Union', shortLabel: 'USSR', accent: '#5ee8a7' },
  { id: 'axis_europe', label: 'Germany & Italy', shortLabel: 'Euro Axis', accent: '#ff7075' },
  { id: 'japan', label: 'Imperial Japan', shortLabel: 'Japan', accent: '#ff9c59' },
  { id: 'china', label: 'China & Allies Asia', shortLabel: 'China', accent: '#ebd07a' },
];

function isAsiaPacificSpotlightContext(ctx: SpotlightContext): boolean {
  if (typeof ctx.lon === 'number' && Number.isFinite(ctx.lon)) {
    const wrapped = ((((ctx.lon + 180) % 360) + 360) % 360) - 180;
    return wrapped >= 68 || wrapped <= -140;
  }
  if (ctx.theater) {
    const t = ctx.theater.toLowerCase();
    if (
      t.includes('china') ||
      t.includes('asia') ||
      t.includes('pacific') ||
      t.includes('burma') ||
      t.includes('india') ||
      t.includes('malaya') ||
      t.includes('japan') ||
      t.includes('manchuria')
    ) {
      return true;
    }
    if (
      t.includes('europe') ||
      t.includes('west') ||
      t.includes('east') ||
      t.includes('africa') ||
      t.includes('med') ||
      t.includes('atlantic') ||
      t.includes('normandy') ||
      t.includes('italy') ||
      t.includes('balkan')
    ) {
      return false;
    }
  }
  return true;
}

export function matchesFactionSpotlight(
  faction: Faction,
  spotlight: FactionSpotlight,
  ctx?: SpotlightContext
): boolean {
  if (spotlight === 'all') return true;
  if (spotlight === 'axis_europe') {
    if (faction === 'germany') return true;
    if (faction === 'italy') {
      if (ctx?.day !== undefined && Number.isFinite(ctx.day)) {
        return ctx.day < ITALY_COBELLIGERENT_START;
      }
      return true;
    }
    if (faction === 'finland') {
      if (ctx?.day !== undefined && Number.isFinite(ctx.day)) {
        return ctx.day >= FINLAND_CONTINUATION_START && ctx.day <= FINLAND_CONTINUATION_END;
      }
      return true;
    }
    return false;
  }
  if (spotlight === 'western_allies') {
    if (
      faction === 'italy' &&
      ctx?.day !== undefined &&
      Number.isFinite(ctx.day) &&
      ctx.day >= ITALY_COBELLIGERENT_START
    ) {
      return true;
    }
    if (
      faction === 'finland' &&
      ctx?.day !== undefined &&
      Number.isFinite(ctx.day) &&
      ctx.day > FINLAND_CONTINUATION_END
    ) {
      return true;
    }
    return (
      faction === 'usa' ||
      faction === 'uk' ||
      faction === 'canada' ||
      faction === 'australia' ||
      faction === 'france' ||
      faction === 'free_france' ||
      faction === 'poland' ||
      faction === 'yugoslavia' ||
      faction === 'allies'
    );
  }
  if (spotlight === 'ussr') return faction === 'ussr';
  if (spotlight === 'japan') return faction === 'japan';
  if (spotlight === 'china') {
    if (faction === 'china') return true;
    if (
      faction === 'usa' ||
      faction === 'uk' ||
      faction === 'canada' ||
      faction === 'australia' ||
      faction === 'allies'
    ) {
      return ctx ? isAsiaPacificSpotlightContext(ctx) : true;
    }
    return false;
  }
  return true;
}

/**
 * Returns opacity multiplier (1.0 when matching spotlight, 0.16 dimmed silhouette otherwise).
 */
export function getSpotlightAlpha(
  faction: Faction,
  spotlight: FactionSpotlight,
  ctx?: SpotlightContext
): number {
  return matchesFactionSpotlight(faction, spotlight, ctx) ? 1.0 : 0.16;
}

/**
 * Infers participating belligerent factions for a BattleEvent from its theater,
 * victor, name, and commanders so Faction Spotlight highlights both sides of relevant
 * engagements while cleanly dimming unrelated theaters.
 */
export function inferBattleFactions(
  ev: Pick<BattleEvent, 'victor' | 'theater' | 'lon' | 'type' | 'name' | 'commanders'>
): Faction[] {
  const out = new Set<Faction>();
  const t = ev.theater.toLowerCase();
  const blob = `${ev.name} ${ev.commanders}`.toLowerCase();

  const isAsiaPacific =
    t.includes('pacific') ||
    t.includes('china') ||
    t.includes('japan') ||
    t.includes('burma') ||
    t.includes('india') ||
    t.includes('manchuria') ||
    t.includes('mongolia') ||
    t.includes('se asia') ||
    t.includes('post-war asia') ||
    /hiroshima|nagasaki|tokyo|pearl harbor|midway|guadalcanal|okinawa|iwo jima|leyte|saipan|singapore|manila|kokoda|coral sea|yamamoto|macarthur|nimitz/.test(blob);

  if (isAsiaPacific) {
    if (
      !/indonesia|vietnam|chinese civil war|korea|38th parallel|republic of the philippines|philippine independence|crossroads|bikini atoll/.test(
        blob
      )
    ) {
      out.add('japan');
    }
    if (
      t.includes('china') ||
      t.includes('burma') ||
      t.includes('india') ||
      /shanghai|nanjing|wuhan|changsha|ichigo|marco polo|mukden|chiang|mao|stilwell/.test(blob)
    ) {
      out.add('china');
    }
    if (
      t.includes('pacific') ||
      t.includes('japan') ||
      t.includes('se asia') ||
      t.includes('burma') ||
      t.includes('india') ||
      t.includes('americas') ||
      /pearl harbor|midway|coral sea|guadalcanal|saipan|leyte|iwo jima|okinawa|hiroshima|nagasaki|tokyo|singapore|malaya|philippines|philippine independence|kokoda|imphal|kohima|macarthur|nimitz|slim|spruance|halsey|truman|usamgik|u\.s\.|south korea|crossroads|bikini/.test(
        blob
      )
    ) {
      out.add('usa');
      if (/singapore|malaya|burma|india|imphal|kohima|kokoda|hong kong|slim|percival|blamey|mountbatten/.test(blob)) {
        out.add('uk');
        out.add('australia');
      }
    }
    if (
      t.includes('manchuria') ||
      t.includes('mongolia') ||
      /manchuria|khalkhin|august storm|vasilevsky|zhukov|soviet|korea/.test(blob)
    ) {
      if (!/mukden/.test(blob)) {
        out.add('ussr');
      }
    }
  } else {
    // European, Mediterranean, North/East African, Atlantic, and Global theaters
    const isWinterWar = /winter war/.test(blob);
    if (
      t.includes('eastern') ||
      t.includes('poland') ||
      /stalingrad|kursk|moscow|leningrad|kiev|bagration|barbarossa|berlin|warsaw|winter war|yalta|potsdam|tehran|nuremberg|v-e|iron curtain|iran crisis|soviet|zhukov|rokossovsky|konev|chuikov|stalin|molotov/.test(
        blob
      )
    ) {
      out.add('ussr');
    }
    if (
      t.includes('eastern') ||
      t.includes('western') ||
      t.includes('normandy') ||
      t.includes('germany') ||
      t.includes('uk') ||
      t.includes('air war') ||
      t.includes('atlantic') ||
      (t.includes('north') && !isWinterWar) ||
      t.includes('balkan') ||
      t.includes('spain') ||
      t.includes('poland') ||
      t.includes('europe') ||
      t.includes('pre-war') ||
      /rommel|manstein|guderian|paulus|kesselring|model|rundstedt|dönitz|donitz|göring|goring|hitler|nuremberg|munich|dunkirk|arnhem|bulge|berlin|normandy|d-day|v-e|bismarck|black may|dresden|stalingrad|kursk|moscow/.test(blob)
    ) {
      out.add('germany');
    }
    if (
      t.includes('africa') ||
      t.includes('mediterranean') ||
      t.includes('balkan') ||
      /italy|sicily|cassino|anzio|alamein|tobruk|tunisia|torch|ethiopia|abyssinia|greece|crete|mussolini|graziani|badoglio|messe/.test(blob)
    ) {
      out.add('italy');
    }
    if (
      t.includes('western') ||
      t.includes('normandy') ||
      t.includes('uk') ||
      t.includes('air war') ||
      t.includes('atlantic') ||
      t.includes('africa') ||
      t.includes('mediterranean') ||
      (t.includes('north') && !isWinterWar) ||
      t.includes('americas') ||
      t.includes('post-war') ||
      t.includes('pre-war') ||
      /eisenhower|montgomery|patton|churchill|roosevelt|truman|dowding|harris|spaatz|de gaulle|clark|bradley|alexander|normandy|d-day|dunkirk|britain|atlantic|alamein|torch|sicily|cassino|bulge|arnhem|yalta|potsdam|tehran|casablanca|munich|trinity|nuremberg|iron curtain|v-e|v-j|united nations/.test(blob)
    ) {
      out.add('usa');
      out.add('uk');
    }
    if (t.includes('poland') || /warsaw|poland/.test(blob)) {
      out.add('poland');
    }
    if (/winter war|finland|mannerheim/.test(blob)) {
      out.add('finland');
    }
  }

  // Always honor explicit victor attribution as a floor
  if (ev.victor === 'ussr') out.add('ussr');
  else if (ev.victor === 'allies') out.add('allies');
  else if (ev.victor === 'axis') out.add(isAsiaPacific ? 'japan' : 'germany');

  if (out.size === 0) out.add('allies');
  return Array.from(out);
}

/**
 * Returns opacity multiplier for a battle/summit marker under the active Faction Spotlight.
 */
export function getBattleSpotlightAlpha(
  ev: Pick<BattleEvent, 'victor' | 'theater' | 'lon' | 'type' | 'name' | 'commanders'>,
  spotlight: FactionSpotlight = 'all',
  isSelected = false,
  day?: number
): number {
  if (spotlight === 'all' || isSelected) return 1.0;
  const ctx: SpotlightContext = { theater: ev.theater, lon: ev.lon, day };
  const factions = inferBattleFactions(ev);
  return factions.some((f) => matchesFactionSpotlight(f, spotlight, ctx)) ? 1.0 : 0.16;
}
