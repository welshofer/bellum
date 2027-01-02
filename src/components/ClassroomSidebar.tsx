import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  ChevronLeft,
  ChevronRight,
  Download,
  Flame,
  Info,
  Layers,
  Navigation,
  Search,
  Shield,
  Star,
  X,
} from 'lucide-react';
import { BattleEvent, ClassroomChapter, LayerVisibility, MilitaryUnit, UnitBranch } from '../types/ww2';
import { BATTLE_EVENTS, CLASSROOM_CHAPTERS } from '../data/operations';
import { GlossaryEntry, WWII_GLOSSARY } from '../data/primarySources';
import { MILITARY_UNITS, SampledUnitState, sampleUnitAtDay } from '../data/units';
import {
  CartographicPalette,
  getBattleVictorColors,
  getCountryBaseFill,
  getFactionColors,
  getPowerShading,
} from '../utils/colors';
import {
  FACTION_SPOTLIGHTS,
  FactionSpotlight,
  matchesFactionSpotlight,
} from '../utils/factionFilter';
import { MAP_THEME_LIST, MapThemeId } from '../utils/mapThemes';
import { normalizeSearchText } from '../utils/searchIndex';
import { parseDateToDay } from '../utils/time';

export type SidebarTabId = 'chapters' | 'events' | 'units' | 'layers' | 'legend';

export const SIDEBAR_TAB_ORDER: readonly SidebarTabId[] = [
  'chapters',
  'events',
  'units',
  'layers',
  'legend',
];

/**
 * Pure gating guard: OOB unit sampling/filtering/sorting is only needed when
 * the ClassroomSidebar is open and actively displaying the OOB (`units`) tab.
 */
export function shouldComputeSidebarUnits(isOpen: boolean, tab: SidebarTabId): boolean {
  return isOpen && tab === 'units';
}

/**
 * Returns live timeline day only when ClassroomSidebar is open on the OOB (`units`) tab,
 * otherwise returning a stable sentinel (0) so React.memo skips 15Hz reconciliation on static tabs.
 */
export function resolveSidebarOobDay(
  currentDay: number,
  isOpen: boolean,
  tab: SidebarTabId
): number {
  return shouldComputeSidebarUnits(isOpen, tab) ? currentDay : 0;
}

/**
 * Resolves WAI-ARIA roving keyboard navigation for the horizontal sidebar tablist.
 */
export function resolveSidebarTabForKey(
  currentTab: SidebarTabId,
  key: string
): SidebarTabId | null {
  const idx = SIDEBAR_TAB_ORDER.indexOf(currentTab);
  if (idx < 0) return null;
  if (key === 'ArrowRight') {
    return SIDEBAR_TAB_ORDER[(idx + 1) % SIDEBAR_TAB_ORDER.length];
  }
  if (key === 'ArrowLeft') {
    return SIDEBAR_TAB_ORDER[(idx - 1 + SIDEBAR_TAB_ORDER.length) % SIDEBAR_TAB_ORDER.length];
  }
  if (key === 'Home') {
    return SIDEBAR_TAB_ORDER[0];
  }
  if (key === 'End') {
    return SIDEBAR_TAB_ORDER[SIDEBAR_TAB_ORDER.length - 1];
  }
  return null;
}

const BRANCH_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'armor', label: 'Armor' },
  { id: 'infantry', label: 'Infantry' },
  { id: 'airborne', label: 'Airborne' },
  { id: 'naval', label: 'Naval' },
  { id: 'air', label: 'Air' },
] as const;

function matchesBranchFilter(branch: UnitBranch, filterId: string): boolean {
  if (filterId === 'all') return true;
  if (filterId === 'armor') return branch === 'panzer' || branch === 'mechanized';
  if (filterId === 'infantry') return branch === 'infantry' || branch === 'mountain' || branch === 'fortress' || branch === 'partisan';
  if (filterId === 'airborne') return branch === 'airborne';
  if (filterId === 'naval') return branch === 'carrier' || branch === 'battleship' || branch === 'naval_fleet' || branch === 'uboat' || branch === 'submarine' || branch === 'convoy' || branch === 'troopship';
  if (filterId === 'air') return branch === 'bomber' || branch === 'fighter';
  return true;
}

const CHRONO_BATTLES = [...BATTLE_EVENTS]
  .map((b) => ({ b, day: parseDateToDay(b.date) }))
  .sort((a, b) => a.day - b.day);

export const EVENT_THEATER_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'europe', label: 'Europe' },
  { id: 'east', label: 'East Front' },
  { id: 'pacific', label: 'Pacific' },
  { id: 'asia', label: 'China/Asia' },
  { id: 'africa', label: 'Africa/Med' },
  { id: 'atlantic', label: 'Atlantic' },
  { id: 'global', label: 'Global' },
] as const;

const CANONICAL_THEATER_FILTERS: Record<string, readonly string[]> = {
  'air war': ['europe'],
  americas: ['pacific', 'global'],
  atlantic: ['atlantic', 'global'],
  balkans: ['europe'],
  'burma / india': ['asia'],
  china: ['asia'],
  'china / manchuria': ['asia'],
  'east africa': ['africa'],
  'eastern front': ['east', 'europe'],
  europe: ['europe'],
  germany: ['europe'],
  'india / burma': ['asia'],
  japan: ['pacific'],
  manchuria: ['asia'],
  mediterranean: ['africa'],
  'mongolia / manchuria': ['asia'],
  normandy: ['europe'],
  north: ['europe'],
  'north africa': ['africa'],
  pacific: ['pacific'],
  poland: ['europe', 'east'],
  'post-war': ['europe', 'global'],
  'post-war asia': ['asia', 'global'],
  'pre-war': ['europe', 'global'],
  'se asia': ['asia'],
  'se asia / pacific': ['asia', 'pacific'],
  spain: ['europe'],
  uk: ['europe'],
  'western front': ['europe'],
};

export function matchesTheaterFilter(theater: string, filterId: string): boolean {
  if (filterId === 'all') return true;
  const normalized = theater.trim().toLowerCase();
  const mapped = CANONICAL_THEATER_FILTERS[normalized];
  if (mapped) return mapped.includes(filterId);

  // Safe fallback for any future theater labels without substring collisions (e.g. East Africa ≠ East Front)
  if (filterId === 'africa') {
    return normalized.includes('africa') || normalized.includes('med') || normalized.includes('italy') || normalized.includes('egypt') || normalized.includes('sicily') || normalized.includes('ethiopia');
  }
  if (filterId === 'east') {
    return (normalized.includes('eastern') || normalized.includes('soviet') || normalized.includes('russia') || normalized.includes('stalingrad') || normalized.includes('poland') || normalized.includes('finland')) && !normalized.includes('africa') && !normalized.includes('asia');
  }
  if (filterId === 'europe') {
    return normalized.includes('west') || normalized.includes('eastern') || normalized.includes('europe') || normalized.includes('france') || normalized.includes('britain') || normalized.includes('uk') || normalized.includes('germany') || normalized.includes('normandy') || normalized.includes('poland') || normalized.includes('nordic') || normalized.includes('balkan') || normalized.includes('spain') || normalized.includes('air war');
  }
  if (filterId === 'pacific') {
    return normalized.includes('pacific') || normalized.includes('japan') || normalized.includes('philippines') || normalized.includes('midway') || normalized.includes('guadalcanal');
  }
  if (filterId === 'asia') {
    return normalized.includes('china') || normalized.includes('asia') || normalized.includes('burma') || normalized.includes('india') || normalized.includes('manchuria') || normalized.includes('malaya');
  }
  if (filterId === 'atlantic') return normalized.includes('atlantic');
  if (filterId === 'global') {
    return normalized.includes('global') || normalized.includes('post-war') || normalized.includes('pre-war') || normalized.includes('americas') || normalized.includes('atlantic');
  }
  return true;
}

export const GLOSSARY_CATEGORY_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'doctrine', label: 'Doctrine' },
  { id: 'diplomacy', label: 'Diplomacy' },
  { id: 'intelligence', label: 'Intel' },
  { id: 'homefront', label: 'Homefront' },
  { id: 'postwar', label: 'Post-War' },
] as const;

const UNICODE_DASH_RE = /[\u2010-\u2015\u2212]/g;
const WRAPPER_PUNCT_RE = /^[,.;:()[\]"'’`·/]+|[,.;:()[\]"'’`·/]+$/g;

/**
 * Evaluates whitespace-tokenized, diacritic-insensitive multi-word queries across
 * multiple item fields (e.g. "Patton 3A", "Normandy 1944", "Enigma intelligence"),
 * folding Unicode dashes and preserving exact hyphenated numeric/ISO date tokens such as "1944-06".
 */
export function matchesTokenizedQuery(
  query: string,
  fields: readonly (string | null | undefined)[]
): boolean {
  const rawTrimmed = query.trim();
  if (!rawTrimmed) return true;
  const rawTokens = rawTrimmed.split(/\s+/);
  const rawHaystack = fields
    .filter((f): f is string => typeof f === 'string' && f.length > 0)
    .join(' ')
    .toLowerCase()
    .replace(UNICODE_DASH_RE, '-');
  const normHaystack = normalizeSearchText(rawHaystack);

  for (let i = 0; i < rawTokens.length; i++) {
    const rawTok = rawTokens[i];
    const dashFoldedTok = rawTok
      .toLowerCase()
      .replace(UNICODE_DASH_RE, '-')
      .replace(WRAPPER_PUNCT_RE, '');
    if (/\d-\d/.test(dashFoldedTok)) {
      if (!rawHaystack.includes(dashFoldedTok)) return false;
      continue;
    }
    const normTok = normalizeSearchText(rawTok);
    if (!normTok) {
      continue;
    }
    if (!normHaystack.includes(normTok)) {
      const subParts = normTok.split(' ');
      if (subParts.length <= 1 || !subParts.every((p) => normHaystack.includes(p))) {
        return false;
      }
    }
  }
  return true;
}

export function filterGlossaryEntries(
  entries: readonly GlossaryEntry[],
  query: string,
  category: string
): GlossaryEntry[] {
  return entries.filter((entry) => {
    if (category !== 'all' && entry.category !== category) return false;
    return matchesTokenizedQuery(query, [entry.term, entry.definition, entry.category]);
  });
}

export type GlossaryCategoryCounts = Record<'all' | GlossaryEntry['category'], number>;

/**
 * Computes per-category glossary match counts for the active search query so filter
 * pills display accurate live totals (all === sum of the 5 categories).
 */
export function computeGlossaryCategoryCounts(
  entries: readonly GlossaryEntry[],
  query: string
): GlossaryCategoryCounts {
  const matched = filterGlossaryEntries(entries, query, 'all');
  const counts: GlossaryCategoryCounts = {
    all: matched.length,
    doctrine: 0,
    diplomacy: 0,
    intelligence: 0,
    homefront: 0,
    postwar: 0,
  };
  for (const entry of matched) {
    counts[entry.category] += 1;
  }
  return counts;
}

export interface SidebarUnitEntry {
  u: MilitaryUnit;
  sampled: ReturnType<typeof sampleUnitAtDay>;
}

/**
 * Pure diacritic-insensitive Order of Battle filter supporting branch, active-today,
 * and optional faction spotlight synchronization.
 */
export function filterSidebarUnits(
  entries: readonly SidebarUnitEntry[],
  opts: {
    query: string;
    branch: string;
    onlyActive: boolean;
    factionSpotlight?: FactionSpotlight;
    matchSpotlight?: boolean;
    currentDay?: number;
  }
): SidebarUnitEntry[] {
  const spotlight = opts.matchSpotlight && opts.factionSpotlight ? opts.factionSpotlight : 'all';
  return entries
    .filter(({ u, sampled }) => {
      if (opts.onlyActive && !sampled) return false;
      if (!matchesBranchFilter(u.branch, opts.branch)) return false;
      if (spotlight !== 'all') {
        const liveLon = sampled?.lon ?? u.waypoints[0]?.lon;
        if (
          !matchesFactionSpotlight(u.faction, spotlight, {
            theater: u.theater,
            lon: liveLon,
            day: opts.currentDay,
          })
        ) {
          return false;
        }
      }
      return matchesTokenizedQuery(opts.query, [
        u.name,
        u.shortCode,
        u.commander,
        u.faction,
        u.theater,
      ]);
    })
    .sort((a, b) => Number(Boolean(b.sampled)) - Number(Boolean(a.sampled)));
}

/**
 * Pure diacritic-insensitive War Diary event filter supporting theater chips and Turning Points.
 */
export function filterSidebarEvents(
  entries: readonly { b: BattleEvent; day: number }[],
  opts: {
    query: string;
    theater: string;
    onlyMajor: boolean;
  }
): { b: BattleEvent; day: number }[] {
  return entries.filter(({ b }) => {
    if (opts.onlyMajor && b.importance < 3) return false;
    if (!matchesTheaterFilter(b.theater, opts.theater)) return false;
    return matchesTokenizedQuery(opts.query, [
      b.date,
      b.name,
      b.shortName,
      b.theater,
      b.commanders,
    ]);
  });
}

export function resolveSidebarScrollBehavior(reducedMotion: boolean): ScrollBehavior {
  return reducedMotion ? 'auto' : 'smooth';
}

export function computeOobBreakdown(
  entries: readonly { sampled: SampledUnitState | null }[]
): { active: number; total: number } {
  let active = 0;
  for (let i = 0; i < entries.length; i++) {
    if (entries[i].sampled !== null) active += 1;
  }
  return { active, total: entries.length };
}

interface ClassroomSidebarProps {
  currentDay: number;
  activeChapter: ClassroomChapter;
  onSelectChapter: (ch: ClassroomChapter) => void;
  onSelectBattle?: (battle: BattleEvent) => void;
  onSelectUnit?: (unit: MilitaryUnit, track?: boolean) => void;
  selectedUnitId?: string | null;
  layers: LayerVisibility;
  onToggleLayer: (key: keyof LayerVisibility) => void;
  onApplyLayerPreset: (preset: 'all' | 'political' | 'sea_air' | 'land_tactical') => void;
  palette: CartographicPalette;
  onTogglePalette: () => void;
  reducedMotion: boolean;
  onToggleReducedMotion: () => void;
  factionSpotlight: FactionSpotlight;
  onChangeFactionSpotlight: (next: FactionSpotlight) => void;
  mapTheme: MapThemeId;
  onChangeMapTheme: (next: MapThemeId) => void;
  isOpen: boolean;
  onClose: () => void;
  activeTab?: SidebarTabId;
  onTabChange?: (tab: SidebarTabId) => void;
  focusedGlossaryTerm?: { term: string; seq: number } | null;
  bottomClearancePx?: number;
}

export interface LayerToggleItemSpec {
  key: keyof LayerVisibility;
  label: string;
  desc: string;
}

export const LAYER_ITEMS: LayerToggleItemSpec[] = [
  { key: 'political', label: 'Political Borders (1931–46)', desc: 'Consistent sovereign colors, 1938 & post-war borders' },
  { key: 'occupationShading', label: 'Military Occupation Shading', desc: 'Diagonal stripes for German, Japanese, Soviet & Allied control' },
  { key: 'frontlines', label: 'Morphing Frontlines & Perimeters', desc: 'Europe, Africa, China, Burma & Pacific Island Perimeter' },
  { key: 'units', label: 'Military Units, Carriers & Chutes', desc: 'Panzers, armies, carriers, airborne drops, fleets & subs' },
  { key: 'arrows', label: 'Operational & Island-Hop Arrows', desc: 'Blitzkrieg, Africa, Normandy, Bulge & Pacific Island Hopping' },
  { key: 'fortifications', label: 'Fortifications & Supply Roads', desc: 'Maginot, Siegfried, Atlantic Wall, El Alamein, Burma Road' },
  { key: 'airWar', label: 'Air War, B-29s, Hump & Atomic', desc: 'Battle of Britain, 8th AF/RAF, Hump airlift, B-29s & V-rockets' },
  { key: 'navalWar', label: 'Global Convoys, Subs & Navies', desc: 'US NY/SF sources, Atlantic Black Pit, Pearl Harbor & Pacific' },
  { key: 'ukBuildup', label: 'UK Build-Up & Fortitude Decoy', desc: 'Operation Bolero camps, airfields & ghost army' },
  { key: 'battles', label: 'Battles & Turning Points', desc: 'Clickable global battle, naval & summit starbursts' },
  { key: 'geography', label: 'Topographic Relief & Rivers', desc: 'Alps, Carpathians, Himalayas, Pripyat Marshes, Qattara & rivers' },
  { key: 'seasons', label: 'Dynamic Winter Snow & Weather', desc: 'Seasonal northern frost (Nov–Mar: Finland, Moscow, Bulge)' },
  { key: 'labels', label: 'Cities, Tactical Sites & Zones', desc: 'Global hubs, D-Day beaches, zoom-in landmarks & zones' },
];

export function LayerToggleItem({
  item,
  checked,
  onToggle,
}: {
  item: LayerToggleItemSpec;
  checked: boolean;
  onToggle: (key: keyof LayerVisibility) => void;
}) {
  return (
    <label className="flex items-start gap-2.5 rounded-lg p-2 bg-[#101824]/75 border border-white/6 hover:border-[#d4a857]/30 transition cursor-pointer">
      <input
        type="checkbox"
        checked={checked}
        onChange={() => onToggle(item.key)}
        className="mt-0.5 accent-[#d4a857] cursor-pointer"
      />
      <div className="min-w-0">
        <div className="text-xs font-medium text-[#efe9dc] leading-tight">{item.label}</div>
        <div className="text-[10.5px] text-[#8d9aa9] leading-snug mt-0.5">{item.desc}</div>
      </div>
    </label>
  );
}

export const ClassroomSidebar: React.FC<ClassroomSidebarProps> = React.memo(({
  currentDay,
  activeChapter,
  onSelectChapter,
  onSelectBattle,
  onSelectUnit,
  selectedUnitId = null,
  layers,
  onToggleLayer,
  onApplyLayerPreset,
  palette,
  onTogglePalette,
  reducedMotion,
  onToggleReducedMotion,
  factionSpotlight,
  onChangeFactionSpotlight,
  mapTheme,
  onChangeMapTheme,
  isOpen,
  onClose,
  activeTab,
  onTabChange,
  focusedGlossaryTerm,
  bottomClearancePx = 128,
}) => {
  const [internalTab, setInternalTab] = useState<SidebarTabId>('chapters');
  const tab = activeTab ?? internalTab;
  const setTab = (next: SidebarTabId) => {
    if (onTabChange) onTabChange(next);
    else setInternalTab(next);
  };
  const tabRefs = useRef<Partial<Record<SidebarTabId, HTMLButtonElement | null>>>({});
  const chapterBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [eventQuery, setEventQuery] = useState('');
  const [eventTheater, setEventTheater] = useState('all');
  const [onlyMajorEvents, setOnlyMajorEvents] = useState(false);
  const [unitQuery, setUnitQuery] = useState('');
  const [unitBranch, setUnitBranch] = useState<string>('all');
  const [onlyActiveUnits, setOnlyActiveUnits] = useState(false);
  const [matchSpotlight, setMatchSpotlight] = useState(false);
  const [glossaryQuery, setGlossaryQuery] = useState('');
  const [glossaryCategory, setGlossaryCategory] = useState<string>('all');
  const [expandedGlossaryTerm, setExpandedGlossaryTerm] = useState<string | null>(null);
  const glossarySectionRef = useRef<HTMLDivElement>(null);
  const reducedMotionRef = useRef<boolean>(reducedMotion);
  reducedMotionRef.current = reducedMotion;
  const [exportNotice, setExportNotice] = useState<{ text: string; isError: boolean } | null>(null);

  useEffect(() => {
    if (!focusedGlossaryTerm) return;
    setGlossaryQuery(focusedGlossaryTerm.term);
    setGlossaryCategory('all');
    setExpandedGlossaryTerm(focusedGlossaryTerm.term);
    const rafId = window.requestAnimationFrame(() => {
      glossarySectionRef.current?.scrollIntoView?.({
        behavior: resolveSidebarScrollBehavior(reducedMotionRef.current),
        block: 'start',
      });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [focusedGlossaryTerm]);
  const exportNoticeTimerRef = useRef<number>(0);
  const factionColors = useMemo(() => getFactionColors(palette), [palette]);

  useEffect(() => {
    return () => {
      window.clearTimeout(exportNoticeTimerRef.current);
    };
  }, []);

  const flashExportNotice = (text: string, isError = false) => {
    setExportNotice({ text, isError });
    window.clearTimeout(exportNoticeTimerRef.current);
    exportNoticeTimerRef.current = window.setTimeout(() => setExportNotice(null), 3200);
  };

  useEffect(() => {
    if (!isOpen || tab !== 'chapters') return;
    const rafId = window.requestAnimationFrame(() => {
      chapterBtnRefs.current[activeChapter.id]?.scrollIntoView?.({
        block: 'nearest',
        behavior: reducedMotion ? 'auto' : 'smooth',
      });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [activeChapter.id, isOpen, reducedMotion, tab]);

  const filteredUnits = useMemo(() => {
    if (!shouldComputeSidebarUnits(isOpen, tab)) return [];
    return filterSidebarUnits(
      MILITARY_UNITS.map((u) => ({
        u,
        sampled: sampleUnitAtDay(u, currentDay),
      })),
      {
        query: unitQuery,
        branch: unitBranch,
        onlyActive: onlyActiveUnits,
        factionSpotlight,
        matchSpotlight,
        currentDay,
      }
    );
  }, [currentDay, factionSpotlight, isOpen, matchSpotlight, onlyActiveUnits, tab, unitBranch, unitQuery]);

  const oobBreakdown = useMemo(() => computeOobBreakdown(filteredUnits), [filteredUnits]);

  const filteredEvents = useMemo(
    () =>
      filterSidebarEvents(CHRONO_BATTLES, {
        query: eventQuery,
        theater: eventTheater,
        onlyMajor: onlyMajorEvents,
      }),
    [eventQuery, eventTheater, onlyMajorEvents]
  );

  const filteredGlossary = useMemo(
    () => filterGlossaryEntries(WWII_GLOSSARY, glossaryQuery, glossaryCategory),
    [glossaryCategory, glossaryQuery]
  );

  const glossaryCounts = useMemo(
    () => computeGlossaryCategoryCounts(WWII_GLOSSARY, glossaryQuery),
    [glossaryQuery]
  );

  const chapterById = useMemo(
    () => new Map(CLASSROOM_CHAPTERS.map((c) => [c.id, c])),
    []
  );

  if (!isOpen) return null;

  const chIdx = CLASSROOM_CHAPTERS.findIndex((c) => c.id === activeChapter.id);

  const handleTabListKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const nextTab = resolveSidebarTabForKey(tab, e.key);
    if (!nextTab) return;
    e.preventDefault();
    e.stopPropagation();
    setTab(nextTab);
    tabRefs.current[nextTab]?.focus();
  };

  return (
    <aside
      style={{ bottom: `${bottomClearancePx}px` }}
      className="war-panel war-fade-in absolute top-16 left-3 z-20 w-[305px] max-w-[calc(100vw-24px)] rounded-xl flex flex-col overflow-hidden"
    >
      {/* Tab Bar */}
      <div className="flex items-center justify-between gap-1 border-b border-[#d4a857]/20 bg-[#0d141f]/90 px-1.5 py-2">
        <div
          role="tablist"
          aria-label="Classroom sidebar sections"
          onKeyDown={handleTabListKeyDown}
          className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto no-scrollbar"
        >
          <button
            ref={(el) => {
              tabRefs.current.chapters = el;
            }}
            id="sidebar-tab-chapters"
            role="tab"
            tabIndex={tab === 'chapters' ? 0 : -1}
            aria-selected={tab === 'chapters'}
            aria-controls="sidebar-panel-chapters"
            onClick={() => setTab('chapters')}
            className={`flex items-center gap-0.5 px-1 py-1.5 rounded-md text-[10px] font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
              tab === 'chapters'
                ? 'bg-[#d4a857]/22 text-[#f6d58b] border border-[#d4a857]/45'
                : 'text-[#9aa6b5] hover:text-[#ece6d8] border border-transparent'
            }`}
          >
            <BookMarked className="w-2.5 h-2.5 shrink-0" />
            <span>Lessons</span>
          </button>
          <button
            ref={(el) => {
              tabRefs.current.events = el;
            }}
            id="sidebar-tab-events"
            role="tab"
            tabIndex={tab === 'events' ? 0 : -1}
            aria-selected={tab === 'events'}
            aria-controls="sidebar-panel-events"
            onClick={() => setTab('events')}
            className={`flex items-center gap-0.5 px-1 py-1.5 rounded-md text-[10px] font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
              tab === 'events'
                ? 'bg-[#d4a857]/22 text-[#f6d58b] border border-[#d4a857]/45'
                : 'text-[#9aa6b5] hover:text-[#ece6d8] border border-transparent'
            }`}
          >
            <Flame className="w-2.5 h-2.5 shrink-0" />
            <span>Events</span>
          </button>
          <button
            ref={(el) => {
              tabRefs.current.units = el;
            }}
            id="sidebar-tab-units"
            role="tab"
            tabIndex={tab === 'units' ? 0 : -1}
            aria-selected={tab === 'units'}
            aria-controls="sidebar-panel-units"
            onClick={() => setTab('units')}
            title="Order of Battle — Military Divisions, Fleets & Commanders"
            className={`flex items-center gap-0.5 px-1 py-1.5 rounded-md text-[10px] font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
              tab === 'units'
                ? 'bg-[#d4a857]/22 text-[#f6d58b] border border-[#d4a857]/45'
                : 'text-[#9aa6b5] hover:text-[#ece6d8] border border-transparent'
            }`}
          >
            <Shield className="w-2.5 h-2.5 shrink-0" />
            <span>OOB</span>
          </button>
          <button
            ref={(el) => {
              tabRefs.current.layers = el;
            }}
            id="sidebar-tab-layers"
            role="tab"
            tabIndex={tab === 'layers' ? 0 : -1}
            aria-selected={tab === 'layers'}
            aria-controls="sidebar-panel-layers"
            onClick={() => setTab('layers')}
            className={`flex items-center gap-0.5 px-1 py-1.5 rounded-md text-[10px] font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
              tab === 'layers'
                ? 'bg-[#d4a857]/22 text-[#f6d58b] border border-[#d4a857]/45'
                : 'text-[#9aa6b5] hover:text-[#ece6d8] border border-transparent'
            }`}
          >
            <Layers className="w-2.5 h-2.5 shrink-0" />
            <span>Layers</span>
          </button>
          <button
            ref={(el) => {
              tabRefs.current.legend = el;
            }}
            id="sidebar-tab-legend"
            role="tab"
            tabIndex={tab === 'legend' ? 0 : -1}
            aria-selected={tab === 'legend'}
            aria-controls="sidebar-panel-legend"
            onClick={() => setTab('legend')}
            className={`flex items-center gap-0.5 px-1 py-1.5 rounded-md text-[10px] font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
              tab === 'legend'
                ? 'bg-[#d4a857]/22 text-[#f6d58b] border border-[#d4a857]/45'
                : 'text-[#9aa6b5] hover:text-[#ece6d8] border border-transparent'
            }`}
          >
            <Info className="w-2.5 h-2.5 shrink-0" />
            <span>Key</span>
          </button>
        </div>
        <button
          onClick={onClose}
          aria-label="Hide Sidebar"
          title="Hide Sidebar"
          className="shrink-0 p-1 text-[#8995a5] hover:text-[#f4e4bf] transition cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* TAB 1: 14 GUIDED CLASSROOM CHAPTERS */}
      {tab === 'chapters' && (
        <div
          id="sidebar-panel-chapters"
          role="tabpanel"
          aria-labelledby="sidebar-tab-chapters"
          className="flex-1 flex flex-col overflow-hidden"
        >
          <div className="flex items-center justify-between px-3 py-2 border-b border-white/8 bg-[#111925]/70">
            <button
              disabled={chIdx <= 0}
              onClick={() => chIdx > 0 && onSelectChapter(CLASSROOM_CHAPTERS[chIdx - 1])}
              title="Previous Lesson Chapter (Shortcut: [)"
              className="flex items-center gap-1 text-[11px] text-[#c7cfda] hover:text-[#f5cc74] disabled:opacity-30 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Prev Lesson
            </button>
            <span className="font-mono-tech text-[10px] text-[#d4a857]">
              {activeChapter.number} / {CLASSROOM_CHAPTERS.length}
            </span>
            <button
              disabled={chIdx >= CLASSROOM_CHAPTERS.length - 1}
              onClick={() =>
                chIdx < CLASSROOM_CHAPTERS.length - 1 &&
                onSelectChapter(CLASSROOM_CHAPTERS[chIdx + 1])
              }
              title="Next Lesson Chapter (Shortcut: ])"
              className="flex items-center gap-1 text-[11px] text-[#c7cfda] hover:text-[#f5cc74] disabled:opacity-30 cursor-pointer"
            >
              Next Lesson <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
            {CLASSROOM_CHAPTERS.map((ch) => {
              const isActive = ch.id === activeChapter.id;
              return (
                <button
                  key={ch.id}
                  ref={(el) => {
                    chapterBtnRefs.current[ch.id] = el;
                  }}
                  onClick={() => onSelectChapter(ch)}
                  aria-current={isActive ? 'step' : undefined}
                  className={`w-full text-left rounded-lg p-2.5 border transition cursor-pointer ${
                    isActive
                      ? 'bg-[#d4a857]/18 border-[#d4a857]/60 shadow-md'
                      : 'bg-[#101824]/70 border-white/6 hover:border-[#d4a857]/35 hover:bg-[#162233]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tech text-[10px] font-semibold text-[#d4a857] uppercase tracking-wider">
                      {String(ch.number).padStart(2, '0')} · {ch.eraTag}
                    </span>
                    <span className="font-mono-tech text-[10px] text-[#8d9aa9]">{ch.dateRange}</span>
                  </div>
                  <div className="text-[12.5px] font-semibold text-[#f3eee2] mt-0.5 leading-snug">
                    {ch.title}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: FILTERABLE BATTLES & TURNING POINTS WAR DIARY */}
      {tab === 'events' && (
        <div
          id="sidebar-panel-events"
          role="tabpanel"
          aria-labelledby="sidebar-tab-events"
          className="flex-1 flex flex-col overflow-hidden"
        >
          <div className="p-2.5 border-b border-white/8 bg-[#101824]/80 space-y-2">
            <div className="flex items-center gap-1.5 rounded-lg bg-[#0a111a] border border-white/10 px-2 py-1">
              <Search className="w-3.5 h-3.5 text-[#8d9aa9] shrink-0" />
              <input
                type="text"
                aria-label="Filter battles, years, and commanders"
                value={eventQuery}
                onChange={(e) => setEventQuery(e.target.value)}
                placeholder="Filter battles, years, commanders…"
                className="flex-1 bg-transparent text-[11px] text-[#f4efe4] placeholder-[#8d9bad] focus:outline-none"
              />
              {eventQuery && (
                <button
                  onClick={() => setEventQuery('')}
                  aria-label="Clear event search"
                  className="text-[#8d9aa9] hover:text-white cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1">
              {EVENT_THEATER_FILTERS.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setEventTheater(f.id)}
                  aria-pressed={eventTheater === f.id}
                  className={`px-1.5 py-0.5 rounded font-mono-tech text-[10px] transition cursor-pointer ${
                    eventTheater === f.id
                      ? 'bg-[#d4a857]/25 text-[#f7d892] border border-[#d4a857]/50'
                      : 'bg-[#131d2b] text-[#96a4b5] border border-white/8 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono-tech text-[#8d9aa9]">
              <span>{filteredEvents.length} events shown</span>
              <button
                onClick={() => setOnlyMajorEvents((v) => !v)}
                aria-pressed={onlyMajorEvents}
                className={`flex items-center gap-1 px-1.5 py-0.5 rounded border transition cursor-pointer ${
                  onlyMajorEvents
                    ? 'border-[#ffe082]/55 bg-[#ffe082]/15 text-[#ffe082]'
                    : 'border-white/10 text-[#96a4b5] hover:text-white'
                }`}
              >
                <Star className="w-2.5 h-2.5" />
                <span>Turning Points</span>
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {filteredEvents.length === 0 ? (
              <div className="rounded-lg border border-dashed border-white/12 bg-[#0d1521]/60 p-4 text-center space-y-2 my-2">
                <div className="text-[11px] text-[#c7d0dc]">
                  No battles or events match your active filters.
                </div>
                <button
                  onClick={() => {
                    setEventQuery('');
                    setEventTheater('all');
                    setOnlyMajorEvents(false);
                  }}
                  className="px-2.5 py-1 rounded-md bg-[#d4a857]/20 border border-[#d4a857]/45 font-mono-tech text-[10px] text-[#f8db93] hover:bg-[#d4a857]/30 transition cursor-pointer"
                >
                  Reset Event Filters
                </button>
              </div>
            ) : (
              filteredEvents.map(({ b }) => {
                const victorPalette = getBattleVictorColors(palette);
                const dotCol =
                  b.type === 'atomic'
                    ? '#fff099'
                    : b.victor === 'axis'
                    ? victorPalette.axisFill
                    : b.victor === 'ussr'
                    ? victorPalette.ussrFill
                    : b.victor === 'political'
                    ? '#d4a857'
                    : victorPalette.alliesFill;
                return (
                  <button
                    key={b.id}
                    onClick={() => onSelectBattle?.(b)}
                    className="w-full text-left rounded-lg p-2 bg-[#101824]/75 hover:bg-[#172334] border border-white/6 hover:border-[#d4a857]/40 transition cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-mono-tech text-[10px] text-[#d4a857]">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: dotCol }} />
                        {b.date}
                      </span>
                      <span className="font-mono-tech text-[10px] text-[#8d9aa9] truncate">
                        {b.theater}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1 mt-0.5">
                      <span className="text-[11.5px] font-semibold text-[#f3eee2] truncate">
                        {b.name}
                      </span>
                      {b.importance === 3 && (
                        <Star className="w-3 h-3 text-[#ffe082] fill-[#ffe082]/40 shrink-0" />
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="border-t border-white/10 bg-[#0c131d]/90">
            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5">
              <span className="font-mono-tech text-[10px] text-[#8d9aa9] uppercase">
                Export Filtered ({filteredEvents.length})
              </span>
              <div className="flex items-center gap-1">
                <button
                  disabled={filteredEvents.length === 0}
                  onClick={() => {
                    const list = filteredEvents.map((x) => x.b);
                    void import('../utils/exportData')
                      .then(({ buildEventsExportFilename, downloadTextFile, eventsToCsv }) => {
                        downloadTextFile(
                          eventsToCsv(list),
                          buildEventsExportFilename({
                            theater: eventTheater,
                            query: eventQuery,
                            count: list.length,
                            dateISO: activeChapter.startDate,
                            ext: 'csv',
                          }),
                          'text/csv;charset=utf-8'
                        );
                        flashExportNotice(`Exported ${list.length} events (CSV)`);
                      })
                      .catch(() => {
                        flashExportNotice('CSV export failed — try again', true);
                      });
                  }}
                  title="Export filtered events as spreadsheet-safe CSV"
                  className="flex items-center gap-1 px-2 py-0.5 rounded border border-white/12 bg-[#131d2b] hover:border-[#d4a857]/55 hover:text-[#f7d892] font-mono-tech text-[10px] text-[#ced6e0] disabled:opacity-35 transition cursor-pointer"
                >
                  <Download className="w-2.5 h-2.5" /> CSV
                </button>
                <button
                  disabled={filteredEvents.length === 0}
                  onClick={() => {
                    const list = filteredEvents.map((x) => x.b);
                    const theaterLabel = EVENT_THEATER_FILTERS.find(
                      (f) => f.id === eventTheater
                    )?.label;
                    void import('../utils/exportData')
                      .then(
                        ({
                          buildEventsExportFilename,
                          buildEventsExportHeading,
                          downloadTextFile,
                          eventsToMarkdown,
                        }) => {
                          const heading = buildEventsExportHeading({
                            theaterLabel,
                            query: eventQuery,
                            turningPointsOnly: onlyMajorEvents,
                          });
                          downloadTextFile(
                            eventsToMarkdown(list, heading),
                            buildEventsExportFilename({
                              theater: eventTheater,
                              query: eventQuery,
                              count: list.length,
                              dateISO: activeChapter.startDate,
                              ext: 'md',
                            }),
                            'text/markdown;charset=utf-8'
                          );
                          flashExportNotice(`Exported ${list.length} events (Markdown)`);
                        }
                      )
                      .catch(() => {
                        flashExportNotice('Markdown export failed — try again', true);
                      });
                  }}
                  title="Export filtered events as Markdown study table"
                  className="flex items-center gap-1 px-2 py-0.5 rounded border border-white/12 bg-[#131d2b] hover:border-[#d4a857]/55 hover:text-[#f7d892] font-mono-tech text-[10px] text-[#ced6e0] disabled:opacity-35 transition cursor-pointer"
                >
                  <Download className="w-2.5 h-2.5" /> MD
                </button>
              </div>
            </div>
            {exportNotice && (
              <div
                role={exportNotice.isError ? 'alert' : 'status'}
                className={`px-2.5 pb-1.5 font-mono-tech text-[10px] ${
                  exportNotice.isError ? 'text-[#ff9c9c]' : 'text-[#8eeec2]'
                }`}
              >
                {exportNotice.text}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: ORDER OF BATTLE (UNITS & COMMANDERS BROWSER) */}
      {tab === 'units' && (
        <div
          id="sidebar-panel-units"
          role="tabpanel"
          aria-labelledby="sidebar-tab-units"
          className="flex-1 flex flex-col overflow-hidden"
        >
          <div className="p-2.5 border-b border-white/8 bg-[#101824]/80 space-y-2">
            <div className="flex items-center gap-1.5 rounded-lg bg-[#0a111a] border border-white/10 px-2 py-1">
              <Search className="w-3.5 h-3.5 text-[#8d9aa9] shrink-0" />
              <input
                type="text"
                aria-label="Search military units and commanders"
                value={unitQuery}
                onChange={(e) => setUnitQuery(e.target.value)}
                placeholder="Search divisions, carriers, generals…"
                className="flex-1 bg-transparent text-[11px] text-[#f4efe4] placeholder-[#8d9bad] focus:outline-none"
              />
              {unitQuery && (
                <button
                  onClick={() => setUnitQuery('')}
                  aria-label="Clear unit search"
                  className="text-[#8d9aa9] hover:text-white cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1">
              {BRANCH_FILTERS.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setUnitBranch(f.id)}
                  aria-pressed={unitBranch === f.id}
                  className={`px-1.5 py-0.5 rounded font-mono-tech text-[10px] transition cursor-pointer ${
                    unitBranch === f.id
                      ? 'bg-[#d4a857]/25 text-[#f7d892] border border-[#d4a857]/50'
                      : 'bg-[#131d2b] text-[#96a4b5] border border-white/8 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between gap-1 text-[10px] font-mono-tech text-[#8d9aa9]">
              <span>
                <strong className="text-[#90f2c4]">{oobBreakdown.active}</strong> active / {oobBreakdown.total} total
              </span>
              <div className="flex items-center gap-1">
                {factionSpotlight !== 'all' && (
                  <button
                    onClick={() => setMatchSpotlight((v) => !v)}
                    aria-pressed={matchSpotlight}
                    title="Filter Order of Battle list to match active Faction Spotlight"
                    className={`px-1.5 py-0.5 rounded border transition cursor-pointer ${
                      matchSpotlight
                        ? 'border-[#d4a857]/60 bg-[#d4a857]/20 text-[#f8db93]'
                        : 'border-white/10 text-[#96a4b5] hover:text-white'
                    }`}
                  >
                    Match Spotlight
                  </button>
                )}
                <button
                  onClick={() => setOnlyActiveUnits((v) => !v)}
                  aria-pressed={onlyActiveUnits}
                  className={`px-1.5 py-0.5 rounded border transition cursor-pointer ${
                    onlyActiveUnits
                      ? 'border-[#5ee8a7]/55 bg-[#5ee8a7]/15 text-[#90f2c4]'
                      : 'border-white/10 text-[#96a4b5] hover:text-white'
                  }`}
                >
                  Active Today Only
                </button>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {filteredUnits.length === 0 ? (
              <div className="rounded-lg border border-dashed border-white/12 bg-[#0d1521]/60 p-4 text-center space-y-2 my-2">
                <div className="text-[11px] text-[#c7d0dc]">
                  No formations match your active Order of Battle filters.
                </div>
                <button
                  onClick={() => {
                    setUnitQuery('');
                    setUnitBranch('all');
                    setOnlyActiveUnits(false);
                    setMatchSpotlight(false);
                  }}
                  className="px-2.5 py-1 rounded-md bg-[#d4a857]/20 border border-[#d4a857]/45 font-mono-tech text-[10px] text-[#f8db93] hover:bg-[#d4a857]/30 transition cursor-pointer"
                >
                  Reset OOB Filters
                </button>
              </div>
            ) : (
              filteredUnits.map(({ u, sampled }) => {
                const fCol = factionColors[u.faction] || factionColors.allies;
                const isUnitSelected = selectedUnitId === u.id;
                return (
                  <div
                    key={u.id}
                    className={`flex items-center gap-1.5 rounded-lg p-2 border transition ${
                      isUnitSelected
                        ? 'bg-[#d4a857]/16 border-[#d4a857]/75 shadow'
                        : 'bg-[#101824]/75 hover:bg-[#172334] border-white/6 hover:border-[#d4a857]/40'
                    }`}
                  >
                    <button
                      onClick={() => onSelectUnit?.(u, false)}
                      aria-current={isUnitSelected ? 'true' : undefined}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className="px-1 py-0.2 rounded font-mono-tech text-[10px] font-bold border shrink-0"
                          style={{ backgroundColor: fCol.bg, borderColor: fCol.border, color: fCol.text }}
                        >
                          {u.shortCode}
                        </span>
                        <span className="text-[11px] font-semibold text-[#f3eee2] truncate">
                          {u.name}
                        </span>
                        {sampled && (
                          <span
                            title={`Deployed today (${sampled.status})`}
                            className="w-1.5 h-1.5 rounded-full bg-[#5ee8a7] shrink-0"
                          />
                        )}
                      </div>
                      <div className="text-[10px] text-[#8d9aa9] truncate mt-0.5 font-mono-tech">
                        {u.commander} · {u.startDate.slice(0, 4)}–{u.endDate.slice(0, 4)}
                      </div>
                    </button>
                    <button
                      onClick={() => onSelectUnit?.(u, true)}
                      title={`Follow & Track ${u.name} camera`}
                      aria-label={`Track ${u.name}`}
                      className="p-1.5 rounded-md border border-white/10 text-[#8fb8e6] hover:text-[#ffe082] hover:border-[#d4a857]/50 transition shrink-0 cursor-pointer"
                    >
                      <Navigation className="w-3 h-3" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 4: LAYER CONTROLS */}
      {tab === 'layers' && (
        <div
          id="sidebar-panel-layers"
          role="tabpanel"
          aria-labelledby="sidebar-tab-layers"
          className="flex-1 overflow-y-auto p-3 space-y-3"
        >
          {/* Accessibility & Theme Controls */}
          <div className="rounded-lg bg-[#0d1521]/85 border border-[#d4a857]/25 p-2 space-y-1.5">
            <div className="font-mono-tech text-[10px] uppercase tracking-wider text-[#d4a857]">
              Accessibility &amp; Classroom Display
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={onTogglePalette}
                aria-pressed={palette === 'colorblind'}
                className={`px-2 py-1.5 rounded-md border text-[10px] font-semibold transition cursor-pointer ${
                  palette === 'colorblind'
                    ? 'bg-[#009e73]/25 border-[#4de8d4]/60 text-[#bdfbf2]'
                    : 'bg-[#141e2c] border-white/10 text-[#cdd5e0] hover:border-[#d4a857]/40'
                }`}
              >
                {palette === 'colorblind' ? 'Colorblind: ON' : 'Colorblind Safe'}
              </button>
              <button
                onClick={onToggleReducedMotion}
                aria-pressed={reducedMotion}
                className={`px-2 py-1.5 rounded-md border text-[10px] font-semibold transition cursor-pointer ${
                  reducedMotion
                    ? 'bg-[#d4a857]/25 border-[#f0c771]/60 text-[#fae0a2]'
                    : 'bg-[#141e2c] border-white/10 text-[#cdd5e0] hover:border-[#d4a857]/40'
                }`}
              >
                {reducedMotion ? 'Motion: Reduced' : 'Reduce Motion'}
              </button>
            </div>
            <div className="pt-1 border-t border-white/8">
              <div className="font-mono-tech text-[10px] uppercase tracking-wider text-[#95a4b5] mb-1">
                Cartographic Map Theme
              </div>
              <div className="grid grid-cols-3 gap-1">
                {MAP_THEME_LIST.map((t) => {
                  const active = mapTheme === t.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => onChangeMapTheme(t.id)}
                      aria-pressed={active}
                      title={t.description}
                      className={`px-1.5 py-1 rounded border font-mono-tech text-[10px] transition cursor-pointer ${
                        active
                          ? 'bg-[#d4a857]/24 border-[#f0c771]/60 text-[#fff0be] font-semibold'
                          : 'bg-[#141e2c] border-white/10 text-[#a6b2c0] hover:text-white'
                      }`}
                    >
                      {t.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Faction Focus / Spotlight Filter */}
          <div className="rounded-lg bg-[#0d1521]/85 border border-white/10 p-2 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[#d4a857]">
                Faction Military Spotlight
              </span>
              {factionSpotlight !== 'all' && (
                <button
                  onClick={() => onChangeFactionSpotlight('all')}
                  className="font-mono-tech text-[10px] text-[#7ec4ff] hover:underline cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1">
              {FACTION_SPOTLIGHTS.map((opt) => {
                const active = factionSpotlight === opt.id;
                return (
                  <button
                    key={opt.id}
                    onClick={() => onChangeFactionSpotlight(opt.id)}
                    aria-pressed={active}
                    title={opt.label}
                    className={`px-1.5 py-1 rounded border font-mono-tech text-[10px] transition cursor-pointer ${
                      active
                        ? 'bg-[#d4a857]/22 border-[#f0c771]/60 text-[#fff0be] font-semibold'
                        : 'bg-[#141e2c] border-white/8 text-[#a6b2c0] hover:text-white hover:border-white/20'
                    }`}
                  >
                    {opt.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => onApplyLayerPreset('all')}
              className="px-2 py-1.5 rounded-lg bg-[#d4a857]/15 border border-[#d4a857]/35 text-[10.5px] font-semibold text-[#f5d58c] hover:bg-[#d4a857]/25 transition cursor-pointer"
            >
              Full War Room
            </button>
            <button
              onClick={() => onApplyLayerPreset('political')}
              className="px-2 py-1.5 rounded-lg bg-[#141e2c] border border-white/10 text-[10.5px] font-medium text-[#cdd5e0] hover:border-[#d4a857]/40 transition cursor-pointer"
            >
              Political Only
            </button>
            <button
              onClick={() => onApplyLayerPreset('sea_air')}
              className="px-2 py-1.5 rounded-lg bg-[#141e2c] border border-white/10 text-[10.5px] font-medium text-[#cdd5e0] hover:border-[#d4a857]/40 transition cursor-pointer"
            >
              Air & Atlantic Sea
            </button>
            <button
              onClick={() => onApplyLayerPreset('land_tactical')}
              className="px-2 py-1.5 rounded-lg bg-[#141e2c] border border-white/10 text-[10.5px] font-medium text-[#cdd5e0] hover:border-[#d4a857]/40 transition cursor-pointer"
            >
              Land & Fortifications
            </button>
          </div>

          <div className="space-y-1.5">
            {LAYER_ITEMS.map((item) => (
              <LayerToggleItem
                key={item.key}
                item={item}
                checked={layers[item.key]}
                onToggle={onToggleLayer}
              />
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: VISUAL CARTOGRAPHIC LEGEND */}
      {tab === 'legend' && (
        <div
          id="sidebar-panel-legend"
          role="tabpanel"
          aria-labelledby="sidebar-tab-legend"
          className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs"
        >
          <div>
            <div className="font-mono-tech text-[10px] uppercase tracking-wider text-[#d4a857] mb-2">
              Consistent Political Base Colors ({palette === 'colorblind' ? 'Colorblind-Safe' : 'Classic'} · 1931–1946)
            </div>
            <p className="text-[10.5px] text-[#95a4b5] mb-2 leading-snug">
              Every nation keeps one permanent base color across all 15 years; military occupation is always layered cleanly on top with diagonal stripes.
            </p>
            <div className="space-y-1.5">
              {[
                {
                  color: getCountryBaseFill('276', palette),
                  label: palette === 'colorblind' ? 'Germany (Vermilion-Brown)' : 'Germany (Iron Crimson)',
                },
                {
                  color: getCountryBaseFill('392', palette),
                  label: palette === 'colorblind' ? 'Empire of Japan (Ochre-Gold)' : 'Empire of Japan (Imperial Rust)',
                },
                {
                  color: getCountryBaseFill('380', palette),
                  label: palette === 'colorblind' ? 'Italy (Rose-Plum)' : 'Italy (Terracotta)',
                },
                { color: getCountryBaseFill('840', palette), label: 'United States, UK, France & Commonwealth' },
                {
                  color: getCountryBaseFill('643', palette),
                  label: palette === 'colorblind' ? 'Soviet Union (USSR — Cyan-Teal)' : 'Soviet Union (USSR — Unified)',
                },
                { color: getCountryBaseFill('156', palette), label: 'Republic of China' },
                { color: getCountryBaseFill('756', palette), label: 'Neutral Nations' },
              ].map((row) => (
                <div key={row.label} className="flex items-center gap-2.5">
                  <span className="w-4 h-3 rounded-sm border border-white/25 shrink-0" style={{ backgroundColor: row.color }} />
                  <span className="text-[#ddd7ca]">{row.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="font-mono-tech text-[10px] uppercase tracking-wider text-[#d4a857] mb-2">
              Consistent Military Occupier Shading ({palette === 'colorblind' ? 'Colorblind-Safe' : 'Classic'})
            </div>
            <div className="space-y-1.5">
              {(() => {
                const ps = getPowerShading(palette);
                return [
                  { stripe: ps.germany.hatch, border: ps.germany.stroke, label: 'German Occupation / Front' },
                  { stripe: ps.japan.hatch, border: ps.japan.stroke, label: 'Japanese Conquest & Pacific Perimeter' },
                  { stripe: ps.ussr.hatch, border: ps.ussr.stroke, label: 'Soviet (USSR) Control / Zone' },
                  { stripe: ps.western_allies.hatch, border: ps.western_allies.stroke, label: 'Western Allied Liberation / Zones' },
                  { stripe: ps.italy.hatch, border: ps.italy.stroke, label: 'Italian Occupation (Ethiopia / Balkans)' },
                ];
              })().map((row) => (
                <div key={row.label} className="flex items-center gap-2.5">
                  <span
                    className="w-4 h-3 rounded-sm shrink-0"
                    style={{
                      border: `1px solid ${row.border}`,
                      backgroundImage: `repeating-linear-gradient(-45deg, ${row.stripe} 0 2px, transparent 2px 5px)`,
                    }}
                  />
                  <span className="text-[#ddd7ca]">{row.label}</span>
                </div>
              ))}
              {(() => {
                const vichyStyle = getPowerShading(palette).vichy;
                return (
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-4 h-3 rounded-sm border border-dashed shrink-0"
                      style={{ borderColor: vichyStyle.stroke, backgroundColor: vichyStyle.fill }}
                    />
                    <span className="text-[#ddd7ca]">Vichy Regime Control (1940–42)</span>
                  </div>
                );
              })()}
            </div>
          </div>

          <div>
            <div className="font-mono-tech text-[10px] uppercase tracking-wider text-[#d4a857] mb-2">
              Fortifications & Lines
            </div>
            <div className="space-y-1.5 text-[11.5px] text-[#d6d0c4]">
              <div className="flex items-center gap-2.5">
                <span className="w-6 h-1 bg-[#63b7ff] rounded-full shrink-0" />
                <span>Maginot Line (Concrete Bastions)</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="w-6 h-1 bg-[#f59f45] rounded-full shrink-0" />
                <span>Siegfried Line / Westwall (Dragon’s Teeth)</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="w-6 h-0.5 border-t-2 border-dashed border-[#f06666] shrink-0" />
                <span>Atlantic Wall Coastal Defenses</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="w-6 h-0.5 border-t-2 border-dashed border-[#ff5555] shrink-0" />
                <span>Iron Curtain (Emerging 1946)</span>
              </div>
            </div>
          </div>

          <div>
            <div className="font-mono-tech text-[10px] uppercase tracking-wider text-[#d4a857] mb-2">
              WWII NATO Unit Counters
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px] text-[#d9d3c6]">
              <div className="rounded bg-[#121b27] p-1.5 border border-white/8">
                <span className="font-mono-tech text-[#f5cc74] font-bold mr-1.5">⬭</span> Panzer / Armor
              </div>
              <div className="rounded bg-[#121b27] p-1.5 border border-white/8">
                <span className="font-mono-tech text-[#f5cc74] font-bold mr-1.5">✕</span> Infantry Army
              </div>
              <div className="rounded bg-[#121b27] p-1.5 border border-white/8">
                <span className="font-mono-tech text-[#f5cc74] font-bold mr-1.5">⌒⌒</span> Airborne / Chute
              </div>
              <div className="rounded bg-[#121b27] p-1.5 border border-white/8">
                <span className="font-mono-tech text-[#f5cc74] font-bold mr-1.5">▬</span> U-Boat Wolfpack
              </div>
              <div className="rounded bg-[#121b27] p-1.5 border border-white/8">
                <span className="font-mono-tech text-[#f5cc74] font-bold mr-1.5">⛴</span> Fleet / Convoy
              </div>
              <div className="rounded bg-[#121b27] p-1.5 border border-white/8">
                <span className="font-mono-tech text-[#f5cc74] font-bold mr-1.5">✈</span> Air Force / Bombers
              </div>
            </div>
            <div className="text-[10.5px] text-[#95a3b4] mt-2 leading-relaxed">
              <strong>Echelons:</strong> <code className="text-[#e6c477]">AG</code> Army Group ·{' '}
              <code className="text-[#e6c477]">XXXX</code> Field Army ·{' '}
              <code className="text-[#e6c477]">XXX</code> Corps ·{' '}
              <code className="text-[#e6c477]">XX</code> Division
            </div>
          </div>

          <div>
            <div className="font-mono-tech text-[10px] uppercase tracking-wider text-[#d4a857] mb-2">
              Air War & Missile Arcs
            </div>
            <div className="space-y-1 text-[11px] text-[#d6d0c4]">
              <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-[#6cd2ff]" /> USAAF Daylight Bombers (8th & 15th AF)</div>
              <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-[#9cb3ff]" /> RAF Night Bomber Command</div>
              <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-[#ff7847]" /> Luftwaffe Raids & The Blitz</div>
              <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-[#ff5ee2]" /> German V-1 & V-2 Rocket Strikes</div>
            </div>
          </div>

          <div ref={glossarySectionRef} className="pt-2 border-t border-white/10 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[#d4a857]">
                WWII Key Terms Glossary
              </span>
              <span className="font-mono-tech text-[10px] text-[#8d9aa9]">
                {filteredGlossary.length}/{WWII_GLOSSARY.length}
              </span>
            </div>
            <div className="flex items-center gap-1.5 rounded-lg bg-[#0a111a] border border-white/10 px-2 py-1">
              <Search className="w-3 h-3 text-[#8d9aa9] shrink-0" />
              <input
                type="text"
                value={glossaryQuery}
                onChange={(e) => setGlossaryQuery(e.target.value)}
                aria-label="Filter WWII glossary terms"
                placeholder="Search terms (e.g. Ultra, Manhattan)…"
                className="flex-1 bg-transparent text-[10.5px] text-[#f4efe4] placeholder-[#8d9bad] focus:outline-none"
              />
              {glossaryQuery && (
                <button
                  onClick={() => setGlossaryQuery('')}
                  aria-label="Clear glossary search"
                  className="text-[#8d9aa9] hover:text-white cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1">
              {GLOSSARY_CATEGORY_FILTERS.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setGlossaryCategory(cat.id)}
                  aria-pressed={glossaryCategory === cat.id}
                  className={`px-1.5 py-0.5 rounded font-mono-tech text-[10px] transition cursor-pointer ${
                    glossaryCategory === cat.id
                      ? 'bg-[#d4a857]/25 text-[#f7d892] border border-[#d4a857]/50'
                      : 'bg-[#131d2b] text-[#96a4b5] border border-white/8 hover:text-white'
                  }`}
                >
                  {cat.label} ({glossaryCounts[cat.id]})
                </button>
              ))}
            </div>
            <div className="space-y-1.5">
              {filteredGlossary.length === 0 ? (
                <div className="rounded-lg border border-dashed border-white/12 bg-[#0d1521]/60 p-3 text-center space-y-1.5">
                  <div className="text-[10.5px] text-[#c7d0dc]">No glossary terms match your filter.</div>
                  <button
                    onClick={() => {
                      setGlossaryQuery('');
                      setGlossaryCategory('all');
                    }}
                    className="px-2 py-0.5 rounded bg-[#d4a857]/20 border border-[#d4a857]/45 font-mono-tech text-[10px] text-[#f8db93] hover:bg-[#d4a857]/30 transition cursor-pointer"
                  >
                    Reset Glossary Filters
                  </button>
                </div>
              ) : (
                filteredGlossary.map((entry) => {
                  const linkedCh = chapterById.get(entry.chapterId);
                  return (
                    <details
                      key={entry.term}
                      open={expandedGlossaryTerm === entry.term}
                      onToggle={(e) => {
                        const isOpen = e.currentTarget.open;
                        setExpandedGlossaryTerm((prev) =>
                          isOpen ? entry.term : prev === entry.term ? null : prev
                        );
                      }}
                      className="group rounded-lg bg-[#101824]/85 border border-white/8 px-2.5 py-1.5"
                    >
                      <summary className="list-none flex items-center justify-between gap-2 cursor-pointer text-[11.5px] font-semibold text-[#f1eadc] select-none">
                        <span>{entry.term}</span>
                        <span className="font-mono-tech text-[10px] uppercase text-[#8fa1b5] group-open:text-[#f0c771]">
                          {entry.category}
                        </span>
                      </summary>
                      <p className="mt-1.5 pt-1.5 border-t border-white/6 text-[11px] leading-relaxed text-[#cfd6e0]">
                        {entry.definition}
                      </p>
                      {linkedCh && (
                        <button
                          type="button"
                          onClick={() => onSelectChapter(linkedCh)}
                          className="mt-2 inline-flex items-center gap-1 rounded px-2 py-0.5 bg-[#d4a857]/16 border border-[#d4a857]/40 font-mono-tech text-[10px] text-[#f6d58b] hover:bg-[#d4a857]/26 transition cursor-pointer"
                        >
                          <BookMarked className="w-3 h-3 shrink-0" />
                          <span>Jump to Ch. {linkedCh.number} →</span>
                        </button>
                      )}
                    </details>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
});
