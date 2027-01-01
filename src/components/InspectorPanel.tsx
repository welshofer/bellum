import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor,
  BookOpen,
  Check,
  Compass,
  Copy,
  Crosshair,
  Flame,
  GraduationCap,
  Link2,
  MapPin,
  Navigation,
  Plane,
  Play,
  Printer,
  Quote,
  RotateCcw,
  Shield,
  Sparkles,
  X,
} from 'lucide-react';
import {
  BattleEvent,
  ClassroomChapter,
  CountryPhase,
  PacificIslandNode,
  PostWarZone,
  SelectedEntity,
} from '../types/ww2';
import { getCountryPhaseAtDay } from '../data/countries';
import { AIR_OPERATIONS, BATTLE_EVENTS, CLASSROOM_CHAPTERS } from '../data/operations';
import { getPrimarySourceForChapter } from '../data/primarySources';
import { MILITARY_UNITS, sampleUnitAtDay } from '../data/units';
import { getIslandStateAtDay } from '../data/pacificIslands';
import { normalizeLon } from '../map/projection';
import { computeGlobalWarSnapshot, resolveOccupationStatDisplay } from '../utils/theaterStats';
import {
  RelatedLink,
  computeUnitItineraryState,
  getPolylineFocusCoords,
  getRelatedBattlesForAirOp,
  getRelatedBattlesForCountry,
  getRelatedBattlesForFortification,
  getRelatedBattlesForIsland,
  getRelatedBattlesForLandmark,
  getRelatedBattlesForNavalRoute,
  getRelatedBattlesForPostWarZone,
  getRelatedBattlesForUnit,
  getRelatedForBattle,
} from '../utils/relations';
import {
  ALIGNMENT_LABEL,
  CartographicPalette,
  getAlignmentFill,
  getFactionColors,
  getPostWarZoneColors,
  getPowerShading,
  getStatusMeterColors,
} from '../utils/colors';
import { MAX_DAY, MIN_DAY, TOTAL_DAYS, clamp, formatDayShort, parseDateToDay } from '../utils/time';

export function getPostWarZoneHistoryNote(zone: PostWarZone): string {
  const isAustria = zone.country === 'austria' || zone.id.includes('austria');
  if (isAustria) {
    return 'Unlike Germany, Austria retained a single unified democratic government under four-power supervision (with Vienna split into four sectors) until the May 1955 Austrian State Treaty restored full sovereignty and permanent neutrality.';
  }
  return 'In 1949, the American, British, and French zones merged into democratic West Germany, while the Soviet zone became Communist East Germany—cementing the Cold War division until 1989.';
}

export interface PhaseBarSegment {
  leftPct: number;
  widthPct: number;
}

/**
 * Computes contiguous, strictly non-overlapping [0..100%] Country Fate Bar segments
 * with a guaranteed minimum clickable visual width redistributed proportionally from longer phases.
 */
export function computePhaseBarLayout(
  phases: readonly CountryPhase[],
  minWidthPct = 1.8
): PhaseBarSegment[] {
  const n = phases.length;
  if (n === 0) return [];
  if (n === 1) return [{ leftPct: 0, widthPct: 100 }];

  const raw = phases.map((ph) => {
    const sDay = clamp(parseDateToDay(ph.start), MIN_DAY, MAX_DAY);
    const eDay = clamp(parseDateToDay(ph.end), MIN_DAY, MAX_DAY);
    return Math.max(0, ((Math.max(eDay, sDay) - sDay) / TOTAL_DAYS) * 100);
  });
  const rawTotal = raw.reduce((acc, v) => acc + v, 0);
  const widths = rawTotal > 0 ? raw.map((v) => (v / rawTotal) * 100) : raw.map(() => 100 / n);
  const effectiveMin = Math.min(minWidthPct, 100 / n);

  for (let iter = 0; iter < n; iter++) {
    let deficit = 0;
    let slack = 0;
    for (let i = 0; i < n; i++) {
      if (widths[i] < effectiveMin - 1e-9) {
        deficit += effectiveMin - widths[i];
        widths[i] = effectiveMin;
      } else if (widths[i] > effectiveMin + 1e-9) {
        slack += widths[i] - effectiveMin;
      }
    }
    if (deficit <= 1e-9 || slack <= 1e-9) break;
    for (let i = 0; i < n; i++) {
      if (widths[i] > effectiveMin + 1e-9) {
        const share = (widths[i] - effectiveMin) / slack;
        widths[i] = Math.max(effectiveMin, widths[i] - deficit * share);
      }
    }
  }

  let cursor = 0;
  return widths.map((w, i) => {
    const leftPct = cursor;
    const widthPct = i === n - 1 ? Math.max(0, 100 - leftPct) : w;
    cursor += widthPct;
    return { leftPct, widthPct };
  });
}

export function formatGeoCoordinates(lat: number, lon: number, decimals = 2): string {
  const normLon = normalizeLon(lon);
  const latHemi = lat >= 0 ? 'N' : 'S';
  const lonHemi = normLon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(decimals)}°${latHemi}, ${Math.abs(normLon).toFixed(decimals)}°${lonHemi}`;
}

/**
 * Synchronously pre-opens a blank tab inside a user gesture and clears `opener` in an
 * isolated try/catch so read-only `opener` frames never orphan the newly opened tab.
 */
export function preopenBlankTabSafely(openFn?: () => Window | null): Window | null {
  let preWin: Window | null = null;
  try {
    if (openFn) {
      preWin = openFn();
    } else {
      preWin = window.open('', '_blank');
    }
  } catch {
    return null;
  }
  if (preWin) {
    try {
      preWin.opener = null;
    } catch {
      // Preserve pre-opened tab when sandboxed frames disallow mutating opener
    }
  }
  return preWin;
}

export function resolveCopyCitationFeedback(
  state: 'idle' | 'copied' | 'unavailable'
): { label: string; announcement: string } {
  if (state === 'copied') {
    return {
      label: 'Copied',
      announcement: 'Dossier facts and citation copied to clipboard.',
    };
  }
  if (state === 'unavailable') {
    return {
      label: 'Blocked',
      announcement: 'Clipboard access blocked. Copy citation manually.',
    };
  }
  return { label: 'Copy', announcement: '' };
}

export function resolveIslandCta(island: PacificIslandNode): { date: string; label: string } {
  const contested = island.phases.find((p) => p.owner === 'contested');
  if (contested) {
    return { date: contested.startDate, label: `Zoom to Battle for ${island.name}` };
  }
  if (island.phases.length > 1) {
    return {
      date: island.phases[1].startDate,
      label: `Zoom to Turning Point (${island.name})`,
    };
  }
  return {
    date: island.phases[0]?.startDate || '1941-12-07',
    label: `Zoom to ${island.name}`,
  };
}

const PARSED_BATTLES = BATTLE_EVENTS.map((b) => ({
  battle: b,
  startDay: parseDateToDay(b.date) - 4,
  endDay: parseDateToDay(b.endDate) + 12,
}));
const PARSED_AIR_OPS = AIR_OPERATIONS.map((a) => ({
  op: a,
  startDay: parseDateToDay(a.startDate),
  endDay: parseDateToDay(a.endDate),
}));
const PACIFIC_WAR_DAY = parseDateToDay('1941-12-01');

/**
 * Pure gating guard: Global War Snapshot & Active Operations scans are only
 * rendered in the default Classroom Briefing view (panel open with no selected dossier).
 */
export function shouldComputeBriefingMetrics(
  isOpen: boolean,
  selected: SelectedEntity
): boolean {
  return isOpen && selected === null;
}

/**
 * Stable view identifier for InspectorPanel scroll-position resets.
 * Changes when switching dossiers or returning to Classroom Briefing, never on currentDay ticks.
 */
export function getInspectorViewKey(selected: SelectedEntity): string {
  return selected ? `${selected.kind}:${selected.data.id}` : 'briefing';
}

/**
 * Returns a stable sentinel (0) while InspectorPanel is closed so React.memo
 * skips 15Hz playback reconciliations when the right drawer is hidden.
 */
export function resolveInspectorDay(currentDay: number, isOpen: boolean): number {
  return isOpen ? currentDay : 0;
}

const ATLAS_CITATION_SOURCE = 'Source: BELLUM — Global Interactive Atlas of World War II (1931–1946)';

/**
 * Formats a clean plain-text study summary and citation for any selected dossier entity.
 * Returns an empty string when no entity is selected.
 */
export function formatDossierCitation(selected: SelectedEntity, currentDay: number): string {
  if (!selected) return '';
  const dateLabel = formatDayShort(currentDay);
  switch (selected.kind) {
    case 'country': {
      const c = selected.data;
      const ph = getCountryPhaseAtDay(c, currentDay);
      return [
        `${c.name} (${ph.officialName}) — ${dateLabel}`,
        `Status: ${ph.statusLabel} (${ALIGNMENT_LABEL[ph.alignment]}) · Leadership: ${ph.leader}`,
        ph.summary,
        `Key Takeaway: ${ph.keyFact}`,
        ATLAS_CITATION_SOURCE,
      ].join('\n');
    }
    case 'unit': {
      const u = selected.data;
      const sampled = sampleUnitAtDay(u, currentDay);
      const posture = sampled ? ` · Posture (${dateLabel}): ${sampled.status.replace('_', ' ')}` : '';
      return [
        `${u.name} [${u.shortCode} · ${u.echelon}] (${u.startDate} → ${u.endDate})`,
        `Commander: ${u.commander} · Strength: ${u.strength}${posture}`,
        u.description,
        `Classroom Note: ${u.classroomNote}`,
        ATLAS_CITATION_SOURCE,
      ].join('\n');
    }
    case 'battle': {
      const b = selected.data;
      const lines = [
        `${b.name} (${b.date} → ${b.endDate} · ${b.theater})`,
        `Commanders: ${b.commanders}`,
      ];
      if (b.casualties) lines.push(`Scale / Casualties: ${b.casualties}`);
      lines.push(b.summary, `Why It Matters: ${b.whyItMatters}`, ATLAS_CITATION_SOURCE);
      return lines.join('\n');
    }
    case 'fortification': {
      const f = selected.data;
      const breach = f.breachedDate ? ` · ${f.milestoneLabel || 'Breached'}: ${f.breachedDate}` : '';
      return [
        `${f.name} — ${f.subtitle} (${f.startDate} → ${f.endDate}${breach})`,
        f.description,
        `Classroom Insight: ${f.classroomNote}`,
        ATLAS_CITATION_SOURCE,
      ].join('\n');
    }
    case 'air': {
      const a = selected.data;
      return [
        `${a.name} (${a.startDate} → ${a.endDate})`,
        `Command: ${a.commander} · Aircraft/Weapons: ${a.aircraft}`,
        a.description,
        `Classroom Takeaway: ${a.classroomNote}`,
        ATLAS_CITATION_SOURCE,
      ].join('\n');
    }
    case 'naval': {
      const n = selected.data;
      return [
        `${n.name} (${n.startDate} → ${n.endDate})`,
        n.description,
        `Sea Power Takeaway: ${n.classroomNote}`,
        ATLAS_CITATION_SOURCE,
      ].join('\n');
    }
    case 'postwar_zone': {
      const z = selected.data;
      return [
        `${z.name}`,
        z.description,
        getPostWarZoneHistoryNote(z),
        ATLAS_CITATION_SOURCE,
      ].join('\n');
    }
    case 'island': {
      const isl = selected.data;
      const st = getIslandStateAtDay(isl, currentDay);
      return [
        `${isl.name} — ${isl.strategicRole}`,
        `Status (${dateLabel}): ${st.owner.toUpperCase()} — ${st.note}`,
        ATLAS_CITATION_SOURCE,
      ].join('\n');
    }
    case 'landmark': {
      const lm = selected.data;
      return [
        `${lm.name} (${lm.startDate} → ${lm.endDate})`,
        lm.subtitle,
        ATLAS_CITATION_SOURCE,
      ].join('\n');
    }
    default:
      return '';
  }
}

interface InspectorPanelProps {
  currentDay: number;
  selected: SelectedEntity;
  onSelect: (entity: SelectedEntity) => void;
  activeChapter: ClassroomChapter;
  onJumpToDate: (dateStr: string, focusCoords?: [number, number], zoom?: number) => void;
  isOpen: boolean;
  onClose: () => void;
  palette?: CartographicPalette;
  trackedUnitId?: string | null;
  onToggleTrackUnit?: (unitId: string) => void;
  onPlayUnitOdyssey?: (unitId: string) => void;
  onReplayBattle?: (battle: BattleEvent) => void;
  bottomClearancePx?: number;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = React.memo(({
  currentDay,
  selected,
  onSelect,
  activeChapter,
  onJumpToDate,
  isOpen,
  onClose,
  palette = 'classic',
  trackedUnitId = null,
  onToggleTrackUnit,
  onPlayUnitOdyssey,
  onReplayBattle,
  bottomClearancePx = 128,
}) => {
  const bodyScrollRef = useRef<HTMLDivElement>(null);
  const viewKey = getInspectorViewKey(selected);
  const [handoutNotice, setHandoutNotice] = useState<{ text: string; isError: boolean } | null>(null);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'unavailable'>('idle');
  const handoutNoticeTimerRef = useRef<number>(0);
  const copyTimerRef = useRef<number>(0);
  const isMountedRef = useRef<boolean>(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      window.clearTimeout(handoutNoticeTimerRef.current);
      window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (bodyScrollRef.current) {
      bodyScrollRef.current.scrollTop = 0;
    }
  }, [viewKey]);

  useEffect(() => {
    setCopyState('idle');
  }, [viewKey]);

  const handleCopyCitation = () => {
    const text = formatDossierCitation(selected, currentDay);
    if (!text) return;
    const setTransient = (next: 'copied' | 'unavailable') => {
      if (!isMountedRef.current) return;
      setCopyState(next);
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = 0;
        if (isMountedRef.current) setCopyState('idle');
      }, 2000);
    };
    const clipboard = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
    if (!clipboard || typeof clipboard.writeText !== 'function') {
      setTransient('unavailable');
      return;
    }
    void clipboard.writeText(text).then(
      () => setTransient('copied'),
      () => setTransient('unavailable')
    );
  };

  const statusColors = useMemo(() => getStatusMeterColors(palette), [palette]);
  const powerShading = useMemo(() => getPowerShading(palette), [palette]);
  const briefingActive = shouldComputeBriefingMetrics(isOpen, selected);

  // Real-time GLOBAL geopolitical balance, deployed units & Pacific atoll control
  const snapshot = useMemo(
    () => (briefingActive ? computeGlobalWarSnapshot(currentDay) : null),
    [briefingActive, currentDay]
  );

  // Active events & operations right now on the map (pre-parsed numeric bounds -> 0 date parses!)
  const activeNow = useMemo(() => {
    if (!briefingActive) {
      return { battles: [], units: [], air: [] };
    }
    const battles = PARSED_BATTLES
      .filter((item) => currentDay >= item.startDay && currentDay <= item.endDay)
      .map((item) => item.battle);
    const units = MILITARY_UNITS.map((u) => sampleUnitAtDay(u, currentDay)).filter(
      (s): s is NonNullable<typeof s> => s !== null && (s.status === 'attacking' || s.status === 'airborne_drop' || s.status === 'encircled')
    );
    const air = PARSED_AIR_OPS
      .filter((item) => currentDay >= item.startDay && currentDay <= item.endDay)
      .map((item) => item.op);
    return { battles, units, air };
  }, [briefingActive, currentDay]);

  const relatedLinks = useMemo<RelatedLink[]>(() => {
    if (!selected) return [];
    if (selected.kind === 'battle') return getRelatedForBattle(selected.data);
    if (selected.kind === 'unit') return getRelatedBattlesForUnit(selected.data);
    if (selected.kind === 'island') return getRelatedBattlesForIsland(selected.data);
    if (selected.kind === 'landmark') return getRelatedBattlesForLandmark(selected.data);
    if (selected.kind === 'country') return getRelatedBattlesForCountry(selected.data);
    if (selected.kind === 'fortification') return getRelatedBattlesForFortification(selected.data);
    if (selected.kind === 'air') return getRelatedBattlesForAirOp(selected.data);
    if (selected.kind === 'naval') return getRelatedBattlesForNavalRoute(selected.data);
    if (selected.kind === 'postwar_zone') return getRelatedBattlesForPostWarZone(selected.data);
    return [];
  }, [selected]);

  const renderRelatedSection = (heading: string) => {
    if (relatedLinks.length === 0) return null;
    return (
      <div className="pt-2 border-t border-white/10 space-y-1.5">
        <div className="flex items-center gap-1.5 font-mono-tech text-[10px] uppercase tracking-wider text-[#8d99a8]">
          <Link2 className="w-3 h-3 text-[#d4a857]" />
          <span>{heading}</span>
        </div>
        {relatedLinks.map((rl) => (
          <button
            key={rl.id}
            onClick={() => {
              onSelect(rl.entity);
              if (rl.jumpDate) onJumpToDate(rl.jumpDate, rl.coords, rl.zoom);
              else if (rl.coords) onJumpToDate('', rl.coords, rl.zoom);
            }}
            className="w-full text-left flex items-center justify-between gap-2 rounded-lg bg-[#111925]/85 hover:bg-[#192638] border border-white/8 hover:border-[#d4a857]/40 px-2.5 py-1.5 transition cursor-pointer"
          >
            <div className="min-w-0">
              <div className="text-[11.5px] font-medium text-[#ede8db] truncate">{rl.label}</div>
              <div className="text-[10px] text-[#8d9aa9] truncate">{rl.sub}</div>
            </div>
            <span className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded bg-white/8 text-[#f0c771] uppercase shrink-0">
              {rl.badge}
            </span>
          </button>
        ))}
      </div>
    );
  };

  if (!isOpen) return null;

  return (
    <aside
      style={{ bottom: `${bottomClearancePx}px` }}
      className="war-panel war-fade-in absolute top-16 right-3 z-20 w-[345px] max-w-[calc(100vw-24px)] rounded-xl flex flex-col overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#d4a857]/20 bg-[#0d141f]/90">
        <div className="flex items-center gap-2 min-w-0">
          {selected ? (
            <>
              <Crosshair className="w-4 h-4 text-[#d4a857] shrink-0" />
              <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-wider text-[#d4a857] truncate">
                {selected.kind.replace('_', ' ')} DOSSIER
              </span>
            </>
          ) : (
            <>
              <GraduationCap className="w-4 h-4 text-[#d4a857] shrink-0" />
              <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-wider text-[#d4a857] truncate">
                CLASSROOM BRIEFING
              </span>
            </>
          )}
        </div>
        <div className="flex items-center gap-1">
          <span role="status" aria-live="polite" className="sr-only">
            {selected ? resolveCopyCitationFeedback(copyState).announcement : ''}
          </span>
          {selected && (() => {
            const copyFeedback = resolveCopyCitationFeedback(copyState);
            return (
              <>
                <button
                  type="button"
                  onClick={handleCopyCitation}
                  aria-label="Copy dossier facts and citation"
                  title="Copy plain-text study facts & citation to clipboard"
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono-tech transition cursor-pointer ${
                    copyState === 'copied'
                      ? 'bg-[#2a6046]/45 text-[#86f2c2]'
                      : copyState === 'unavailable'
                      ? 'bg-[#7f1d20]/45 text-[#ffb4b6]'
                      : 'text-[#b4becb] hover:text-[#f5cc74] hover:bg-white/5'
                  }`}
                >
                  {copyState === 'copied' ? (
                    <Check className="w-3 h-3" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{copyFeedback.label}</span>
                </button>
                <button
                  onClick={() => onSelect(null)}
                  className="px-2 py-0.5 rounded text-[10px] font-mono-tech text-[#b4becb] hover:text-[#f5cc74] hover:bg-white/5 transition cursor-pointer"
                >
                  Briefing
                </button>
              </>
            );
          })()}
          <button
            onClick={onClose}
            aria-label="Collapse Inspector Panel"
            title="Collapse Panel"
            className="p-1 rounded text-[#8c98a8] hover:text-[#f5e7c6] hover:bg-white/5 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div ref={bodyScrollRef} className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4">
        {/* ================= SELECTED COUNTRY ================= */}
        {selected?.kind === 'country' && (() => {
          const c = selected.data;
          const phase = getCountryPhaseAtDay(c, currentDay);
          const col = getAlignmentFill(phase.alignment, palette);
          return (
            <div className="space-y-3.5">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="w-3 h-3 rounded-sm border border-white/30" style={{ backgroundColor: col }} />
                  <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[#d4a857]">
                    {ALIGNMENT_LABEL[phase.alignment]}
                  </span>
                </div>
                <h2 className="font-display text-xl font-bold text-[#f7f2e7] leading-tight">{c.name}</h2>
                <div className="text-xs text-[#b5c0ce] mt-0.5">{phase.officialName}</div>
              </div>

              <div className="rounded-lg bg-[#141e2c] border border-white/10 p-3 space-y-1.5 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-[#8895a6]">Status ({formatDayShort(currentDay)}):</span>
                  <span className="text-[#f4ebd8] font-semibold text-right">{phase.statusLabel}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#8895a6]">Leadership:</span>
                  <span className="text-[#d6dde6] text-right">{phase.leader}</span>
                </div>
                {phase.occupier && (
                  <div className="flex justify-between gap-2">
                    <span className="text-[#8895a6]">Military Occupier:</span>
                    <span className="text-[#ff8585] font-semibold uppercase font-mono-tech text-[11px]">
                      {phase.occupier.replace('_', ' ')}
                    </span>
                  </div>
                )}
              </div>

              <p className="font-editorial text-[14.5px] leading-relaxed text-[#e5e0d4]">
                {phase.summary}
              </p>

              <div className="rounded-lg border border-[#d4a857]/35 bg-[#d4a857]/10 p-3">
                <div className="flex items-center gap-1.5 text-[10px] font-mono-tech font-semibold uppercase tracking-wider text-[#f0c771] mb-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Key Classroom Takeaway</span>
                </div>
                <p className="text-xs leading-relaxed text-[#f2ebd9]">{phase.keyFact}</p>
              </div>

              {/* Interactive Visual 1931–1946 Fate Timeline Bar + Clickable Phase List */}
              <div>
                <div className="flex items-center justify-between font-mono-tech text-[10px] uppercase tracking-wider text-[#8d99a8] mb-1.5">
                  <span>{c.name} Fate (1931–1946)</span>
                  <span className="text-[#d4a857]">Click segment</span>
                </div>
                <div className="relative h-4 w-full rounded-md overflow-hidden bg-[#0a1018] border border-white/12 mb-2.5 flex">
                  {(() => {
                    const barLayout = computePhaseBarLayout(c.phases);
                    return c.phases.map((ph, idx) => {
                      const sDay = clamp(parseDateToDay(ph.start), MIN_DAY, MAX_DAY);
                      const eDay = clamp(parseDateToDay(ph.end), MIN_DAY, MAX_DAY);
                      const { leftPct, widthPct } = barLayout[idx] ?? { leftPct: 0, widthPct: 100 };
                      const isCur = currentDay >= sDay && currentDay <= eDay;
                      const segColor = ph.occupier === 'germany'
                        ? powerShading.germany.stroke
                        : ph.occupier === 'japan'
                        ? powerShading.japan.stroke
                        : ph.occupier === 'ussr'
                        ? powerShading.ussr.stroke
                        : ph.occupier === 'vichy'
                        ? powerShading.vichy.stroke
                        : ph.occupier === 'italy'
                        ? powerShading.italy.stroke
                        : ph.occupier === 'western_allies'
                        ? powerShading.western_allies.stroke
                        : getAlignmentFill(ph.alignment, palette);
                      return (
                        <button
                          key={idx}
                          onClick={() => onJumpToDate(ph.start, c.labelCoords, 2.3)}
                          aria-label={`${c.name} phase ${ph.start.slice(0, 7)} to ${ph.end.slice(0, 7)}: ${ph.statusLabel}`}
                          aria-current={isCur ? 'step' : undefined}
                          title={`${ph.start.slice(0, 7)} → ${ph.end.slice(0, 7)}: ${ph.statusLabel}`}
                          style={{
                            left: `${leftPct}%`,
                            width: `${widthPct}%`,
                            backgroundColor: segColor,
                          }}
                          className={`absolute top-0 bottom-0 border-r border-black/45 transition-opacity cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffe082] focus-visible:ring-inset focus-visible:z-20 ${
                            isCur ? 'opacity-100 ring-1 ring-inset ring-[#ffe082]' : 'opacity-75 hover:opacity-100'
                          }`}
                        />
                      );
                    });
                  })()}
                  <div
                    style={{ left: `${((clamp(currentDay, MIN_DAY, MAX_DAY) - MIN_DAY) / TOTAL_DAYS) * 100}%` }}
                    className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-[#ffe082] shadow-[0_0_6px_#ffe082] z-10"
                  />
                </div>
                <div className="flex justify-between font-mono-tech text-[10px] text-[#8d9bad] -mt-1.5 mb-1.5">
                  <span>1931</span>
                  <span>1939</span>
                  <span>1942</span>
                  <span>1946</span>
                </div>
                {(() => {
                  const activePhaseIdx = Math.max(
                    0,
                    c.phases.findIndex(
                      (ph) =>
                        currentDay >= parseDateToDay(ph.start) &&
                        currentDay <= parseDateToDay(ph.end)
                    )
                  );
                  return (
                    <div
                      aria-live="polite"
                      className="mb-2 rounded-md bg-[#0f1724] border border-white/8 px-2 py-1 font-mono-tech text-[10px] text-[#cfd8e3] flex items-center justify-between gap-2"
                    >
                      <span className="truncate">
                        Phase {activePhaseIdx + 1} of {c.phases.length} · {phase.statusLabel}
                      </span>
                      <span className="shrink-0 text-[#d4a857]">
                        {phase.start.slice(0, 7)} → {phase.end.slice(0, 7)}
                      </span>
                    </div>
                  );
                })()}
                <div className="space-y-1.5">
                  {c.phases.map((ph, idx) => {
                    const isCur =
                      currentDay >= parseDateToDay(ph.start) && currentDay <= parseDateToDay(ph.end);
                    return (
                      <button
                        key={idx}
                        onClick={() => onJumpToDate(ph.start, c.labelCoords, 2.3)}
                        aria-current={isCur ? 'step' : undefined}
                        className={`w-full text-left rounded-lg p-2 border transition cursor-pointer ${
                          isCur
                            ? 'bg-[#d4a857]/18 border-[#d4a857]/60'
                            : 'bg-[#111925]/80 border-white/8 hover:border-[#d4a857]/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-tech text-[10px] text-[#d4a857]">
                            {ph.start.slice(0, 7)} → {ph.end.slice(0, 7)}
                          </span>
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: getAlignmentFill(ph.alignment, palette) }}
                          />
                        </div>
                        <div className="text-[11.5px] font-medium text-[#ede7da] mt-0.5">{ph.statusLabel}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {renderRelatedSection(`Key Events in ${c.name}`)}
            </div>
          );
        })()}

        {/* ================= SELECTED MILITARY UNIT ================= */}
        {selected?.kind === 'unit' && (() => {
          const u = selected.data;
          const sampled = sampleUnitAtDay(u, currentDay);
          const fCol = getFactionColors(palette)[u.faction];
          return (
            <div className="space-y-3.5">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span
                    className="px-1.5 py-0.5 rounded font-mono-tech text-[10px] font-bold border"
                    style={{ backgroundColor: fCol.bg, borderColor: fCol.border, color: fCol.text }}
                  >
                    {u.shortCode} · {u.echelon}
                  </span>
                  <span className="font-mono-tech text-[10px] uppercase text-[#a3b0bf]">
                    {u.branch.replace('_', ' ')}
                  </span>
                </div>
                <h2 className="font-display text-lg font-bold text-[#f7f2e7] leading-snug">{u.name}</h2>
              </div>

              <div className="rounded-lg bg-[#141e2c] border border-white/10 p-3 space-y-1.5 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-[#8895a6]">Force:</span>
                  <span className="text-[#f0eadc] font-medium text-right">{fCol.name}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#8895a6]">Commander:</span>
                  <span className="text-[#d6dde6] text-right">{u.commander}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#8895a6]">Strength:</span>
                  <span className="text-[#d6dde6] text-right">{u.strength}</span>
                </div>
                {sampled && (
                  <div className="flex justify-between gap-2 pt-1 border-t border-white/10">
                    <span className="text-[#8895a6]">Current Posture:</span>
                    <span
                      className={`font-mono-tech text-[11px] font-semibold uppercase ${
                        sampled.status === 'sunk' ? 'text-[#ff8587]' : 'text-[#ffd375]'
                      }`}
                    >
                      {sampled.status.replace('_', ' ')}
                    </span>
                  </div>
                )}
              </div>

              {sampled?.note && (
                <div className="rounded-lg bg-[#1d2b3d] border-l-2 border-[#f0c771] px-3 py-2 text-xs text-[#f3ecd9]">
                  <span className="font-mono-tech text-[10px] text-[#f0c771] uppercase block mb-0.5">
                    Situation on {formatDayShort(currentDay)}
                  </span>
                  {sampled.note}
                </div>
              )}

              <p className="font-editorial text-[14.5px] leading-relaxed text-[#e5e0d4]">{u.description}</p>

              <div className="rounded-lg border border-[#d4a857]/35 bg-[#d4a857]/10 p-3">
                <div className="flex items-center gap-1.5 text-[10px] font-mono-tech font-semibold uppercase tracking-wider text-[#f0c771] mb-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Why Students Remember This Unit</span>
                </div>
                <p className="text-xs leading-relaxed text-[#f2ebd9]">{u.classroomNote}</p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {onToggleTrackUnit && (
                  <button
                    onClick={() => onToggleTrackUnit(u.id)}
                    aria-pressed={trackedUnitId === u.id}
                    className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                      trackedUnitId === u.id
                        ? 'bg-[#3b82c4]/30 border-[#78c4ff]/70 text-[#d8efff]'
                        : 'bg-[#141e2c] border-white/12 text-[#d4dde8] hover:border-[#d4a857]/45 hover:text-[#f8db93]'
                    }`}
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    <span>{trackedUnitId === u.id ? 'Tracking On' : 'Track Camera'}</span>
                  </button>
                )}
                {onPlayUnitOdyssey && (
                  <button
                    onClick={() => onPlayUnitOdyssey(u.id)}
                    className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg bg-[#d4a857]/20 border border-[#d4a857]/45 text-[11px] font-semibold text-[#f7d892] hover:bg-[#d4a857]/30 transition cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Play Odyssey</span>
                  </button>
                )}
              </div>

              {/* Interactive Campaign Waypoint Itinerary */}
              {(() => {
                const itin = computeUnitItineraryState(u, currentDay);
                return (
                  <div>
                    <div className="flex items-center justify-between font-mono-tech text-[10px] uppercase tracking-wider text-[#8d99a8] mb-1.5">
                      <span>Campaign Itinerary</span>
                      <span className="text-[#d4a857]">
                        {itin.completedCount}/{itin.totalCount} · {itin.progressPct}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#0a1018] border border-white/10 overflow-hidden mb-2.5">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${itin.progressPct}%`,
                          backgroundColor: fCol.border,
                        }}
                      />
                    </div>
                    <div className="relative pl-4 space-y-1.5">
                      <div className="pointer-events-none absolute left-[6px] top-2 bottom-2 w-px bg-white/15" />
                      {u.waypoints.map((wp, i) => {
                        const state = itin.statuses[i] ?? 'upcoming';
                        const isActive = state === 'active';
                        const isDone = state === 'completed';
                        return (
                          <button
                            key={i}
                            onClick={() => onJumpToDate(wp.date, [wp.lon, wp.lat], 3.3)}
                            className={`relative w-full text-left rounded-lg p-2 border transition cursor-pointer ${
                              isActive
                                ? 'bg-[#d4a857]/18 border-[#d4a857]/65 shadow-[0_0_12px_rgba(212,168,87,0.12)]'
                                : isDone
                                ? 'bg-[#111925]/85 border-white/10 hover:border-[#d4a857]/45'
                                : 'bg-[#0e1520]/70 border-white/6 opacity-80 hover:opacity-100 hover:border-[#d4a857]/40'
                            }`}
                          >
                            <span
                              className={`absolute -left-[15px] top-3 w-3 h-3 rounded-full flex items-center justify-center border ${
                                isActive
                                  ? 'bg-[#f5cc74] border-[#fff3d1] shadow-[0_0_8px_#f5cc74]'
                                  : isDone
                                  ? 'bg-[#2a7f58] border-[#6ee7b7]'
                                  : 'bg-[#16202f] border-white/30'
                              }`}
                            >
                              {isDone && <Check className="w-2 h-2 text-[#e8fff4] stroke-[3]" />}
                            </span>
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono-tech text-[10px] text-[#d4a857] flex items-center gap-1.5">
                                <span>{wp.date}</span>
                                {isActive && (
                                  <span className="px-1 py-px rounded bg-[#f5cc74]/25 text-[#ffe6a3] text-[10px] font-bold">
                                    HERE
                                  </span>
                                )}
                              </span>
                              <span
                                className={`font-mono-tech text-[10px] uppercase ${
                                  wp.status === 'sunk' ? 'text-[#ff8587] font-semibold' : 'text-[#9eb0c4]'
                                }`}
                              >
                                {wp.status.replace('_', ' ')}
                              </span>
                            </div>
                            {wp.note && <div className="text-[11px] text-[#e5dfd2] mt-0.5 leading-snug">{wp.note}</div>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {renderRelatedSection('Battles Along This Unit’s Path')}
            </div>
          );
        })()}

        {/* ================= SELECTED BATTLE / EVENT ================= */}
        {selected?.kind === 'battle' && (() => {
          const b = selected.data;
          return (
            <div className="space-y-3.5">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Flame className="w-3.5 h-3.5 text-[#ff8559]" />
                  <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[#f0c771]">
                    {b.theater} · {b.date} → {b.endDate}
                  </span>
                </div>
                <h2 className="font-display text-lg font-bold text-[#f7f2e7] leading-snug">{b.name}</h2>
              </div>

              <div className="rounded-lg bg-[#141e2c] border border-white/10 p-3 space-y-1.5 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-[#8895a6]">Commanders:</span>
                  <span className="text-[#ede7da] text-right">{b.commanders}</span>
                </div>
                {b.casualties && (
                  <div className="flex justify-between gap-2">
                    <span className="text-[#8895a6]">Scale / Impact:</span>
                    <span className="text-[#ffb499] font-medium text-right">{b.casualties}</span>
                  </div>
                )}
              </div>

              <p className="font-editorial text-[14.5px] leading-relaxed text-[#e5e0d4]">{b.summary}</p>

              <div className="rounded-lg border border-[#d4a857]/35 bg-[#d4a857]/10 p-3">
                <div className="flex items-center gap-1.5 text-[10px] font-mono-tech font-semibold uppercase tracking-wider text-[#f0c771] mb-1">
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>Why It Matters</span>
                </div>
                <p className="text-xs leading-relaxed text-[#f2ebd9]">{b.whyItMatters}</p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => onJumpToDate(b.date, [b.lon, b.lat], 3.4)}
                  className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg bg-[#141e2c] border border-white/14 text-[11px] font-semibold text-[#dce4ee] hover:border-[#d4a857]/50 hover:text-[#f8db93] transition cursor-pointer"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  <span>Jump to Start</span>
                </button>
                {onReplayBattle && (
                  <button
                    onClick={() => onReplayBattle(b)}
                    className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg bg-[#d4a857]/22 border border-[#d4a857]/55 text-[11px] font-semibold text-[#ffe094] hover:bg-[#d4a857]/32 transition cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Replay Campaign</span>
                  </button>
                )}
              </div>

              {renderRelatedSection('Forces, Sites & Atolls in This Battle')}
            </div>
          );
        })()}

        {/* ================= SELECTED FORTIFICATION ================= */}
        {selected?.kind === 'fortification' && (() => {
          const f = selected.data;
          const focusPt = getPolylineFocusCoords(f.coordinates);
          return (
            <div className="space-y-3.5">
              <div>
                <div className="flex items-center gap-1.5 text-[10px] font-mono-tech uppercase text-[#d4a857] mb-1">
                  <Shield className="w-3.5 h-3.5" />
                  <span>FORTIFICATION LINE</span>
                </div>
                <h2 className="font-display text-lg font-bold text-[#f7f2e7]">{f.name}</h2>
                <div className="text-xs text-[#a9b6c7]">{f.subtitle}</div>
              </div>
              <div className="rounded-lg bg-[#141e2c] border border-white/10 p-3 space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#8895a6]">Active Period:</span>
                  <span className="font-mono-tech text-[#e5dfd2]">{f.startDate} → {f.endDate}</span>
                </div>
                {f.breachedDate && (
                  <div className="flex justify-between">
                    <span className="text-[#8895a6]">{f.milestoneLabel || 'Breached / Bypassed'}:</span>
                    <span className="font-mono-tech text-[#ff9393]">{f.breachedDate}</span>
                  </div>
                )}
              </div>
              <p className="font-editorial text-[14.5px] leading-relaxed text-[#e5e0d4]">{f.description}</p>
              <div className="rounded-lg border border-[#d4a857]/35 bg-[#d4a857]/10 p-3">
                <div className="text-[10px] font-mono-tech font-semibold uppercase tracking-wider text-[#f0c771] mb-1">
                  Classroom Insight
                </div>
                <p className="text-xs leading-relaxed text-[#f2ebd9]">{f.classroomNote}</p>
              </div>
              <div className={f.breachedDate ? 'grid grid-cols-2 gap-2' : ''}>
                <button
                  onClick={() => onJumpToDate(f.startDate, focusPt, 3.6)}
                  className="w-full flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg bg-[#141e2c] border border-white/14 text-[11px] font-semibold text-[#dce4ee] hover:border-[#d4a857]/50 hover:text-[#f8db93] transition cursor-pointer"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  <span>Focus on Line</span>
                </button>
                {f.breachedDate && (
                  <button
                    onClick={() => onJumpToDate(f.breachedDate!, focusPt, 3.8)}
                    className="w-full flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg bg-[#d4a857]/20 border border-[#d4a857]/50 text-[11px] font-semibold text-[#ffe094] hover:bg-[#d4a857]/30 transition cursor-pointer"
                  >
                    <Flame className="w-3.5 h-3.5" />
                    <span>{f.milestoneLabel ? 'Jump to Milestone' : 'Jump to Breach'}</span>
                  </button>
                )}
              </div>
              {renderRelatedSection('Battles Along This Defensive Line')}
            </div>
          );
        })()}

        {/* ================= SELECTED AIR OPERATION ================= */}
        {selected?.kind === 'air' && (() => {
          const a = selected.data;
          const focusPt = a.targets[0]?.coords ?? a.origin;
          return (
            <div className="space-y-3.5">
              <div>
                <div className="flex items-center gap-1.5 text-[10px] font-mono-tech uppercase text-[#7bd3ff] mb-1">
                  <Plane className="w-3.5 h-3.5" />
                  <span>AERIAL CAMPAIGN</span>
                </div>
                <h2 className="font-display text-lg font-bold text-[#f7f2e7]">{a.name}</h2>
              </div>
              <div className="rounded-lg bg-[#141e2c] border border-white/10 p-3 space-y-1 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-[#8895a6]">Aircraft / Weapons:</span>
                  <span className="text-[#e8e2d5] text-right">{a.aircraft}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#8895a6]">Command:</span>
                  <span className="text-[#d6dde6] text-right">{a.commander}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#8895a6]">Dates:</span>
                  <span className="font-mono-tech text-[#d6dde6]">{a.startDate} → {a.endDate}</span>
                </div>
              </div>
              <p className="font-editorial text-[14.5px] leading-relaxed text-[#e5e0d4]">{a.description}</p>
              <div className="rounded-lg border border-[#d4a857]/35 bg-[#d4a857]/10 p-3">
                <div className="text-[10px] font-mono-tech font-semibold uppercase tracking-wider text-[#f0c771] mb-1">
                  Classroom Takeaway
                </div>
                <p className="text-xs leading-relaxed text-[#f2ebd9]">{a.classroomNote}</p>
              </div>
              {a.targets.length > 0 && (
                <div>
                  <div className="font-mono-tech text-[10px] uppercase tracking-wider text-[#8d99a8] mb-1.5">
                    Primary Air Targets (Click to Focus)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {a.targets.map((t) => (
                      <button
                        key={t.name}
                        onClick={() => onJumpToDate(a.startDate, t.coords, 3.8)}
                        className="px-2 py-1 rounded-md bg-[#111925] border border-white/12 hover:border-[#7bd3ff]/60 text-[10.5px] font-mono-tech text-[#d8e9f8] hover:text-[#9ee0ff] transition cursor-pointer"
                      >
                        {t.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <button
                onClick={() => onJumpToDate(a.startDate, focusPt, 3.4)}
                className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#d4a857]/20 border border-[#d4a857]/45 text-xs font-semibold text-[#f7d892] hover:bg-[#d4a857]/30 transition cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>Jump to Campaign Start &amp; Airspace</span>
              </button>
              {renderRelatedSection('Connected Campaigns & Battles')}
            </div>
          );
        })()}

        {/* ================= SELECTED NAVAL ROUTE ================= */}
        {selected?.kind === 'naval' && (() => {
          const n = selected.data;
          const focusPt = getPolylineFocusCoords(n.coordinates);
          return (
            <div className="space-y-3.5">
              <div>
                <div className="flex items-center gap-1.5 text-[10px] font-mono-tech uppercase text-[#7ee0f5] mb-1">
                  <Anchor className="w-3.5 h-3.5" />
                  <span>MARITIME THEATER</span>
                </div>
                <h2 className="font-display text-lg font-bold text-[#f7f2e7]">{n.name}</h2>
              </div>
              <div className="rounded-lg bg-[#141e2c] border border-white/10 p-3 space-y-1 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-[#8895a6]">Active Window:</span>
                  <span className="font-mono-tech text-[#e5dfd2]">{n.startDate} → {n.endDate}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#8895a6]">Route Type:</span>
                  <span className="font-mono-tech uppercase text-[#7ee0f5] text-[10.5px]">
                    {n.type.replace('_', ' ')}
                  </span>
                </div>
              </div>
              <p className="font-editorial text-[14.5px] leading-relaxed text-[#e5e0d4]">{n.description}</p>
              <div className="rounded-lg border border-[#d4a857]/35 bg-[#d4a857]/10 p-3">
                <div className="text-[10px] font-mono-tech font-semibold uppercase tracking-wider text-[#f0c771] mb-1">
                  Strategic Sea Power Takeaway
                </div>
                <p className="text-xs leading-relaxed text-[#f2ebd9]">{n.classroomNote}</p>
              </div>
              <button
                onClick={() => onJumpToDate(n.startDate, focusPt, 2.2)}
                className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#d4a857]/20 border border-[#d4a857]/45 text-xs font-semibold text-[#f7d892] hover:bg-[#d4a857]/30 transition cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>Focus Sea Corridor &amp; Start Date</span>
              </button>
              {renderRelatedSection('Connected Maritime & Theater Battles')}
            </div>
          );
        })()}

        {/* ================= SELECTED POST-WAR ZONE ================= */}
        {selected?.kind === 'postwar_zone' && (() => {
          const z = selected.data;
          const zCol = getPostWarZoneColors(palette)[z.power];
          const isAustria = z.country === 'austria' || z.id.includes('austria');
          const historyNote = getPostWarZoneHistoryNote(z);
          return (
            <div className="space-y-3.5">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="w-3 h-3 rounded-sm" style={{ backgroundColor: zCol.stroke }} />
                  <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[#d4a857]">
                    {isAustria ? 'FOUR-POWER AUSTRIA (1945–1955)' : 'POST-WAR GERMANY (1945–1949)'}
                  </span>
                </div>
                <h2 className="font-display text-lg font-bold text-[#f7f2e7]">{z.name}</h2>
              </div>
              <p className="font-editorial text-[14.5px] leading-relaxed text-[#e5e0d4]">{z.description}</p>
              <div className="rounded-lg border border-[#d4a857]/35 bg-[#d4a857]/10 p-3 text-xs text-[#f2ebd9]">
                {historyNote}
              </div>
              <button
                onClick={() => onJumpToDate('1945-07-17', z.labelCoords, isAustria ? 4.4 : 3.6)}
                className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#d4a857]/20 border border-[#d4a857]/45 text-xs font-semibold text-[#f7d892] hover:bg-[#d4a857]/30 transition cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>Focus Occupation Zone (Potsdam Era)</span>
              </button>
              {renderRelatedSection('Post-War Milestones & Conferences')}
            </div>
          );
        })()}

        {/* ================= SELECTED PACIFIC ISLAND NODE ================= */}
        {selected?.kind === 'island' && (() => {
          const isl = selected.data;
          const st = getIslandStateAtDay(isl, currentDay);
          const ownerBadge =
            st.owner === 'japan'
              ? { label: 'IMPERIAL JAPAN', color: powerShading.japan.stroke, bg: powerShading.japan.fill }
              : st.owner === 'contested'
              ? { label: 'ACTIVE BATTLE / CONTESTED', color: '#ffe082', bg: 'rgba(255, 196, 61, 0.22)' }
              : { label: 'ALLIED CONTROL', color: powerShading.western_allies.stroke, bg: powerShading.western_allies.fill };
          let activePhaseIdx = 0;
          for (let i = 0; i < isl.phases.length; i++) {
            if (currentDay >= parseDateToDay(isl.phases[i].startDate)) activePhaseIdx = i;
          }
          return (
            <div className="space-y-3.5">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span
                    className="px-1.5 py-0.5 rounded font-mono-tech text-[10px] font-bold border border-white/15"
                    style={{ backgroundColor: ownerBadge.bg, color: ownerBadge.color }}
                  >
                    {ownerBadge.label}
                  </span>
                  <span className="font-mono-tech text-[10px] text-[#8d9aa9]">
                    {formatGeoCoordinates(isl.lat, isl.lon, 2)}
                  </span>
                </div>
                <h2 className="font-display text-xl font-bold text-[#f7f2e7] leading-tight">{isl.name}</h2>
                <div className="text-xs text-[#b5c0ce] mt-0.5">{isl.strategicRole}</div>
              </div>

              <div className="rounded-lg bg-[#1d2b3d] border-l-2 border-[#f0c771] px-3 py-2 text-xs text-[#f3ecd9]">
                <span className="font-mono-tech text-[10px] text-[#f0c771] uppercase block mb-0.5">
                  Control Status ({formatDayShort(currentDay)})
                </span>
                {st.note}
              </div>

              <div>
                <div className="font-mono-tech text-[10px] uppercase tracking-wider text-[#8d99a8] mb-2">
                  Pacific Island Ownership History (Click to Jump)
                </div>
                <div className="space-y-1.5">
                  {isl.phases.map((ph, idx) => {
                    const dotColor =
                      ph.owner === 'japan'
                        ? powerShading.japan.stroke
                        : ph.owner === 'contested'
                        ? '#ffcf48'
                        : powerShading.western_allies.stroke;
                    const isCurPhase = idx === activePhaseIdx;
                    return (
                      <button
                        key={idx}
                        onClick={() => onJumpToDate(ph.startDate, [isl.lon, isl.lat], 3.4)}
                        className={`w-full text-left rounded-lg p-2 border transition cursor-pointer ${
                          isCurPhase
                            ? 'bg-[#d4a857]/18 border-[#d4a857]/60'
                            : 'bg-[#111925]/85 border-white/8 hover:border-[#d4a857]/45'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-tech text-[10px] text-[#d4a857] flex items-center gap-1.5">
                            <span>{ph.startDate}</span>
                            {isCurPhase && (
                              <span className="px-1 py-px rounded bg-[#f5cc74]/25 text-[#ffe6a3] text-[10px] font-bold">
                                ACTIVE
                              </span>
                            )}
                          </span>
                          <span className="flex items-center gap-1.5 font-mono-tech text-[10px] uppercase text-[#b8c4d4]">
                            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: dotColor }} />
                            {ph.owner}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#e5dfd2] mt-0.5 leading-snug">{ph.note}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {(() => {
                const cta = resolveIslandCta(isl);
                return (
                  <button
                    onClick={() => onJumpToDate(cta.date, [isl.lon, isl.lat], 4.2)}
                    className="w-full py-2 rounded-lg bg-[#d4a857]/20 border border-[#d4a857]/45 text-xs font-semibold text-[#f7d892] hover:bg-[#d4a857]/30 transition cursor-pointer"
                  >
                    {cta.label}
                  </button>
                );
              })()}

              {renderRelatedSection('Related Pacific Battles')}
            </div>
          );
        })()}

        {/* ================= SELECTED TACTICAL LANDMARK ================= */}
        {selected?.kind === 'landmark' && (() => {
          const lm = selected.data;
          const normLon = normalizeLon(lm.lon);
          const isMemorial = lm.kind === 'memorial';
          return (
            <div className="space-y-3.5">
              <div>
                <div
                  className={`flex items-center gap-1.5 text-[10px] font-mono-tech uppercase mb-1 ${
                    isMemorial ? 'text-[#d8c4a0]' : 'text-[#7ee4ff]'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>
                    {isMemorial
                      ? 'HOLOCAUST MEMORIAL & LIBERATION SITE'
                      : `TACTICAL BATTLEFIELD SITE · ${lm.kind.toUpperCase()}`}
                  </span>
                </div>
                <h2 className="font-display text-lg font-bold text-[#f7f2e7] leading-snug">{lm.name}</h2>
              </div>

              <div className="rounded-lg bg-[#141e2c] border border-white/10 p-3 space-y-1.5 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-[#8895a6]">
                    {isMemorial ? 'Liberation & Remembrance Window:' : 'Active Battle Window:'}
                  </span>
                  <span className="font-mono-tech text-[#e5dfd2]">{lm.startDate} → {lm.endDate}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#8895a6]">Coordinates:</span>
                  <span className="font-mono-tech text-[#d6dde6]">
                    {Math.abs(lm.lat).toFixed(3)}°{lm.lat >= 0 ? 'N' : 'S'}, {Math.abs(normLon).toFixed(3)}°{normLon >= 0 ? 'E' : 'W'}
                  </span>
                </div>
              </div>

              <p className="font-editorial text-[14.5px] leading-relaxed text-[#e5e0d4]">{lm.subtitle}</p>

              <div className="rounded-lg border border-[#d4a857]/35 bg-[#d4a857]/10 p-3">
                <div className="flex items-center gap-1.5 text-[10px] font-mono-tech font-semibold uppercase tracking-wider text-[#f0c771] mb-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{isMemorial ? 'Historical Remembrance' : 'Tactical Zoom Landmark'}</span>
                </div>
                <p className="text-xs leading-relaxed text-[#f2ebd9]">
                  {isMemorial
                    ? 'Site of Nazi Germany’s largest extermination and concentration camp complex, where more than 1.1 million people—overwhelmingly European Jews—were murdered during the Holocaust before Soviet forces liberated the camp on January 27, 1945.'
                    : `High-resolution ground-level objective revealed at tactical map zoom (${lm.minZoom.toFixed(1)}×+). Use this site to illustrate how local terrain—bridges, ridges, harbors, and road junctions—decided entire campaigns.`}
                </p>
              </div>

              <button
                onClick={() => onJumpToDate(lm.startDate, [lm.lon, lm.lat], Math.max(5.5, lm.minZoom + 0.6))}
                className="w-full py-2 rounded-lg bg-[#d4a857]/20 border border-[#d4a857]/45 text-xs font-semibold text-[#f7d892] hover:bg-[#d4a857]/30 transition cursor-pointer"
              >
                {isMemorial ? `Focus Map on ${lm.name}` : `Tactical Zoom to ${lm.name}`}
              </button>

              {renderRelatedSection('Connected Campaigns')}
            </div>
          );
        })()}

        {/* ================= DEFAULT CLASSROOM BRIEFING ================= */}
        {!selected && snapshot && (
          <div className="space-y-4">
            {/* Active Chapter Narrative */}
            <div>
              <div className="flex items-center justify-between text-[10px] font-mono-tech uppercase tracking-wider text-[#d4a857] mb-1">
                <span>CHAPTER {activeChapter.number} OF {CLASSROOM_CHAPTERS.length}</span>
                <span>{activeChapter.dateRange}</span>
              </div>
              <h2 className="font-display text-lg font-bold text-[#f7f2e7] leading-snug">
                {activeChapter.title}
              </h2>
              <p className="font-editorial text-[14.5px] leading-relaxed text-[#e5e0d4] mt-2">
                {activeChapter.summary}
              </p>
            </div>

            {/* Authentic Primary Source Historical Quote */}
            {(() => {
              const primaryQuote = getPrimarySourceForChapter(activeChapter.id);
              if (!primaryQuote) return null;
              return (
                <blockquote className="rounded-lg bg-[#111925]/90 border-l-2 border-[#d4a857] px-3 py-2.5 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-mono-tech text-[10px] uppercase tracking-wider text-[#d4a857]">
                    <Quote className="w-3 h-3" />
                    <span>Primary Source · {primaryQuote.date}</span>
                  </div>
                  <p className="font-editorial italic text-[13.5px] leading-relaxed text-[#f4ede0]">
                    “{primaryQuote.quote}”
                  </p>
                  <footer className="text-[10.5px] text-[#9eb0c4]">
                    <strong className="text-[#e7dfc9] font-medium">— {primaryQuote.speaker}</strong>
                    <span className="block text-[10px] text-[#8d9bad]">
                      {primaryQuote.role} · {primaryQuote.source}
                    </span>
                  </footer>
                </blockquote>
              );
            })()}

            {/* Live Global Political Control & Force Deployment Meter */}
            <div className="rounded-lg bg-[#121b27] border border-white/10 p-3 space-y-2.5">
              <div>
                <div className="flex items-center justify-between text-[10px] font-mono-tech uppercase text-[#98a6b8] mb-2">
                  <span>Global Nations Status</span>
                  <span>{formatDayShort(currentDay)}</span>
                </div>
                <div className="flex h-2.5 w-full rounded-full overflow-hidden bg-[#0a1018]">
                  <div
                    style={{
                      width: `${(snapshot.axis / snapshot.totalNations) * 100}%`,
                      backgroundColor: statusColors.axisBar,
                    }}
                    className="transition-all duration-300"
                    title="Axis / Occupied"
                  />
                  <div
                    style={{
                      width: `${(snapshot.allied / snapshot.totalNations) * 100}%`,
                      backgroundColor: statusColors.alliedBar,
                    }}
                    className="transition-all duration-300"
                    title="Western Allies"
                  />
                  <div
                    style={{
                      width: `${(snapshot.soviet / snapshot.totalNations) * 100}%`,
                      backgroundColor: statusColors.sovietBar,
                    }}
                    className="transition-all duration-300"
                    title="USSR / Soviet Sphere"
                  />
                  <div
                    style={{
                      width: `${(snapshot.neutral / snapshot.totalNations) * 100}%`,
                      backgroundColor: statusColors.neutralBar,
                    }}
                    className="transition-all duration-300"
                    title="Neutral"
                  />
                </div>
                <div className="grid grid-cols-4 gap-1 mt-2 text-[10px] font-mono-tech">
                  <div style={{ color: statusColors.axisText }}>Axis {snapshot.axis}</div>
                  <div style={{ color: statusColors.alliedText }}>Allies {snapshot.allied}</div>
                  <div style={{ color: statusColors.sovietText }}>USSR {snapshot.soviet}</div>
                  <div style={{ color: statusColors.neutralText }}>Neut {snapshot.neutral}</div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-white/8 text-center">
                <div className="rounded bg-[#0b121c]/80 px-1.5 py-1 border border-white/6">
                  <div className="font-mono-tech text-xs font-bold text-[#f5d58c]">
                    {snapshot.totalActiveUnits}
                  </div>
                  <div className="font-mono-tech text-[10px] text-[#8d9aa9] uppercase">
                    Active Units
                  </div>
                </div>
                {(() => {
                  const occDisplay = resolveOccupationStatDisplay(snapshot, currentDay);
                  return (
                    <div
                      className="rounded bg-[#0b121c]/80 px-1.5 py-1 border border-white/6"
                      title={occDisplay.tooltip}
                    >
                      <div
                        className={`font-mono-tech text-xs font-bold ${
                          occDisplay.tone === 'axis' ? 'text-[#ff8e90]' : 'text-[#8cc8ff]'
                        }`}
                      >
                        {occDisplay.count}
                      </div>
                      <div className="font-mono-tech text-[10px] text-[#8d9aa9] uppercase">
                        {occDisplay.label}
                      </div>
                    </div>
                  );
                })()}
                <div className="rounded bg-[#0b121c]/80 px-1.5 py-1 border border-white/6">
                  <div className="font-mono-tech text-xs font-bold text-[#7bc2ff]">
                    {currentDay >= PACIFIC_WAR_DAY
                      ? `${snapshot.pacificAllied}/${snapshot.pacificAllied + snapshot.pacificJapan + snapshot.pacificContested}`
                      : snapshot.activeBattles}
                  </div>
                  <div className="font-mono-tech text-[10px] text-[#8d9aa9] uppercase">
                    {currentDay >= PACIFIC_WAR_DAY ? 'Allied Atolls' : 'Active Clashes'}
                  </div>
                </div>
              </div>
            </div>

            {/* Key Takeaways for Students */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 font-mono-tech text-[10px] uppercase tracking-wider text-[#d4a857]">
                <BookOpen className="w-3.5 h-3.5" />
                <span>What To Watch On The Map</span>
              </div>
              <ul className="space-y-1.5">
                {activeChapter.keyTakeaways.map((item, i) => (
                  <li key={i} className="flex gap-2 text-xs leading-relaxed text-[#dbd6c8]">
                    <span className="text-[#d4a857] font-bold mt-0.5">▸</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Teacher Discussion Prompt + Print Handout Action */}
            <div className="rounded-lg border border-[#d4a857]/35 bg-[#d4a857]/10 p-3 space-y-2.5">
              <div>
                <div className="font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-[#f0c771] mb-1">
                  Classroom Discussion Question
                </div>
                <p className="font-editorial italic text-[13.5px] leading-snug text-[#f5eedc]">
                  “{activeChapter.discussionPrompt}”
                </p>
              </div>
              <button
                onClick={() => {
                  // Pre-open blank tab synchronously inside user click gesture so Safari/Firefox/Chrome popup blockers allow it
                  const preWin = preopenBlankTabSafely();
                  const showNotice = (text: string, isError = false) => {
                    setHandoutNotice({ text, isError });
                    window.clearTimeout(handoutNoticeTimerRef.current);
                    handoutNoticeTimerRef.current = window.setTimeout(() => setHandoutNotice(null), 3500);
                  };
                  void import('../utils/exportHandout')
                    .then(({ openPrintableChapterHandout }) => {
                      const mode = openPrintableChapterHandout(activeChapter, preWin);
                      if (mode === 'downloaded') {
                        showNotice('Popup blocked — saved printable study guide (.html)');
                      }
                    })
                    .catch(() => {
                      try {
                        preWin?.close();
                      } catch {
                        // Ignore close failures
                      }
                      showNotice('Could not generate study handout — try again', true);
                    });
                }}
                className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-[#0f1724]/85 hover:bg-[#162234] border border-[#d4a857]/40 hover:border-[#f5cc74]/75 font-mono-tech text-[10.5px] font-semibold text-[#f5d58c] transition cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Chapter {activeChapter.number} Study Handout</span>
              </button>
              {handoutNotice && (
                <div
                  role={handoutNotice.isError ? 'alert' : 'status'}
                  className={`text-[10.5px] font-mono-tech px-2 py-1 rounded border ${
                    handoutNotice.isError
                      ? 'border-[#ff7878]/50 bg-[#2a0f14]/85 text-[#ffd2d2]'
                      : 'border-[#d4a857]/40 bg-[#1a160c]/85 text-[#f5d58c]'
                  }`}
                >
                  {handoutNotice.text}
                </div>
              )}
            </div>

            {/* Active Right Now Feed */}
            {(activeNow.battles.length > 0 || activeNow.units.length > 0 || activeNow.air.length > 0) && (
              <div className="space-y-2 pt-1 border-t border-white/10">
                <div className="font-mono-tech text-[10px] uppercase tracking-wider text-[#8e9cac]">
                  Active Operations Right Now (Click to Inspect)
                </div>

                {activeNow.battles.map((b) => (
                  <button
                    key={b.id}
                    onClick={() => {
                      onSelect({ kind: 'battle', data: b });
                      onJumpToDate(b.date, [b.lon, b.lat], 2.8);
                    }}
                    className="w-full text-left flex items-center justify-between gap-2 rounded-lg bg-[#16202f] hover:bg-[#1e2c40] border border-[#ff8459]/30 px-2.5 py-2 transition cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#ffe2c4] truncate">{b.name}</div>
                      <div className="text-[10px] text-[#9aa8b8]">{b.theater} · {b.date}</div>
                    </div>
                    <Flame className="w-3.5 h-3.5 text-[#ff8459] shrink-0" />
                  </button>
                ))}

                {activeNow.units.slice(0, 5).map((su) => (
                  <button
                    key={su.unit.id}
                    onClick={() => {
                      onSelect({ kind: 'unit', data: su.unit });
                      onJumpToDate('', [su.lon, su.lat], 3.1);
                    }}
                    className="w-full text-left flex items-center justify-between gap-2 rounded-lg bg-[#121b27] hover:bg-[#192638] border border-white/8 px-2.5 py-1.5 transition cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-[11.5px] font-medium text-[#ede8db] truncate">{su.unit.name}</div>
                      <div className="text-[10px] text-[#94a2b3] truncate">{su.note || su.status}</div>
                    </div>
                    <span className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded bg-white/8 text-[#f0c771] uppercase shrink-0">
                      {su.status === 'airborne_drop' ? 'DROP' : su.status}
                    </span>
                  </button>
                ))}

                {activeNow.air.slice(0, 2).map((a) => (
                  <button
                    key={a.id}
                    onClick={() => {
                      onSelect({ kind: 'air', data: a });
                      onJumpToDate('', a.targets[0]?.coords ?? a.origin, 3.0);
                    }}
                    className="w-full text-left flex items-center justify-between gap-2 rounded-lg bg-[#121b27] hover:bg-[#192638] border border-[#6cd2ff]/20 px-2.5 py-1.5 transition cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-[11.5px] font-medium text-[#cfefff] truncate">{a.name}</div>
                      <div className="text-[10px] text-[#8da5ba] truncate">{a.aircraft}</div>
                    </div>
                    <Plane className="w-3.5 h-3.5 text-[#6cd2ff] shrink-0" />
                  </button>
                ))}
              </div>
            )}

            <div className="rounded-lg bg-[#0d141f] border border-white/8 p-2.5 text-[11px] text-[#909dad] flex items-start gap-2">
              <Compass className="w-4 h-4 text-[#d4a857] shrink-0 mt-0.5" />
              <span>
                Click <strong>any country</strong>, <strong>unit badge</strong>, <strong>fortification line</strong>,{' '}
                <strong>convoy</strong>, or <strong>battle starburst</strong> directly on the map to open its full historical dossier.
              </span>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
});
