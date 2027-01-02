import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor,
  BookMarked,
  Calendar,
  Compass,
  Flame,
  Globe2,
  MapPin,
  Search,
  Shield,
  X,
} from 'lucide-react';
import {
  SearchCategory,
  SearchEntry,
  parseDirectDateQueryWithMeta,
  searchAtlasWithMeta,
} from '../utils/searchIndex';
import { useFocusTrap } from '../hooks/useFocusTrap';

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectEntry: (entry: SearchEntry) => void;
  onJumpDirectDate: (isoDate: string) => void;
}

export function stepSearchActiveIndex(
  current: number,
  total: number,
  key: string
): number | null {
  if (total <= 0) return null;
  if (key === 'ArrowDown') return (current + 1) % total;
  if (key === 'ArrowUp') return (current - 1 + total) % total;
  if (key === 'Home') return 0;
  if (key === 'End') return total - 1;
  return null;
}

export type SearchModalKeyAction =
  | { type: 'none' }
  | { type: 'close' }
  | { type: 'move'; nextIndex: number }
  | { type: 'select_active' };

/**
 * Target-aware ARIA combobox keyboard router for SearchModal.
 * Escape closes from anywhere in the dialog; list navigation and Enter selection
 * only fire from the search combobox input (and never hijack Home/End while editing text).
 */
export function resolveSearchModalKeyAction(opts: {
  key: string;
  isInputTarget: boolean;
  queryLength: number;
  activeIdx: number;
  totalItems: number;
  isComposing?: boolean;
}): SearchModalKeyAction {
  if (opts.isComposing || opts.key === 'Process') return { type: 'none' };
  if (opts.key === 'Escape') return { type: 'close' };
  if (!opts.isInputTarget) return { type: 'none' };
  if ((opts.key === 'Home' || opts.key === 'End') && opts.queryLength > 0) {
    return { type: 'none' };
  }
  const stepped = stepSearchActiveIndex(opts.activeIdx, opts.totalItems, opts.key);
  if (stepped !== null) return { type: 'move', nextIndex: stepped };
  if (opts.key === 'Enter' && opts.totalItems > 0) return { type: 'select_active' };
  return { type: 'none' };
}

const CATEGORIES: { id: SearchCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'battle', label: 'Battles' },
  { id: 'unit', label: 'Units' },
  { id: 'country', label: 'Nations' },
  { id: 'chapter', label: 'Chapters' },
  { id: 'sea_air', label: 'Sea & Air' },
  { id: 'site', label: 'Sites & Forts' },
];

function renderCategoryIcon(cat: SearchEntry['category']) {
  switch (cat) {
    case 'battle':
      return <Flame className="w-3.5 h-3.5 text-[#ff8559]" />;
    case 'unit':
      return <Shield className="w-3.5 h-3.5 text-[#7ec4ff]" />;
    case 'country':
      return <Globe2 className="w-3.5 h-3.5 text-[#6be0a6]" />;
    case 'chapter':
      return <BookMarked className="w-3.5 h-3.5 text-[#f0c771]" />;
    case 'sea_air':
      return <Anchor className="w-3.5 h-3.5 text-[#7ee0f5]" />;
    default:
      return <MapPin className="w-3.5 h-3.5 text-[#ffe082]" />;
  }
}

export const SearchModal: React.FC<SearchModalProps> = ({
  isOpen,
  onClose,
  onSelectEntry,
  onJumpDirectDate,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<SearchCategory>('all');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogPanelRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useFocusTrap(isOpen, dialogPanelRef, inputRef);

  const directDateMeta = useMemo(() => parseDirectDateQueryWithMeta(query), [query]);
  const directDate = directDateMeta?.iso ?? null;
  const searchOutcome = useMemo(() => searchAtlasWithMeta(query, category, 20), [query, category]);
  const results = searchOutcome.items;
  const totalMatches = searchOutcome.totalMatches;
  const totalItems = results.length + (directDate ? 1 : 0);
  const safeActiveIdx = totalItems > 0 ? Math.min(activeIdx, totalItems - 1) : 0;

  useEffect(() => {
    if (isOpen) {
      setActiveIdx(0);
      return;
    }
    setQuery('');
    setCategory('all');
  }, [isOpen]);

  // Keep keyboard-selected result visible inside scrollable results container
  useEffect(() => {
    if (!isOpen || totalItems <= 0) return;
    const activeEl = itemRefs.current[safeActiveIdx];
    activeEl?.scrollIntoView?.({ block: 'nearest' });
  }, [isOpen, safeActiveIdx, totalItems]);

  if (!isOpen) return null;

  const activeOptionId = totalItems > 0 ? `atlas-search-option-${safeActiveIdx}` : undefined;

  const handleDialogKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing || e.key === 'Process') return;
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const action = resolveSearchModalKeyAction({
      key: e.key,
      isInputTarget: true,
      queryLength: query.length,
      activeIdx: safeActiveIdx,
      totalItems,
      isComposing: e.nativeEvent.isComposing || e.key === 'Process',
    });
    if (action.type === 'none') return;
    if (action.type === 'close') {
      e.preventDefault();
      onClose();
      return;
    }
    if (action.type === 'move') {
      e.preventDefault();
      setActiveIdx(action.nextIndex);
      return;
    }
    e.preventDefault();
    if (directDate && safeActiveIdx === 0) {
      onJumpDirectDate(directDate);
      onClose();
      return;
    }
    const entryIdx = directDate ? safeActiveIdx - 1 : safeActiveIdx;
    const hit = results[entryIdx];
    if (hit) {
      onSelectEntry(hit);
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global WWII Atlas Search"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 backdrop-blur-sm pt-[10vh] px-4"
      onClick={onClose}
    >
      <div
        ref={dialogPanelRef}
        tabIndex={-1}
        className="war-panel w-full max-w-2xl rounded-2xl border border-[#d4a857]/45 overflow-hidden shadow-2xl focus:outline-none"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleDialogKeyDown}
      >
        {/* Search Input Header */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-white/10 bg-[#0d1521]/95">
          <Search className="w-4 h-4 text-[#d4a857] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-label="Search battles, units, commanders, nations, forts, or jump to a WWII date"
            aria-autocomplete="list"
            aria-expanded={totalItems > 0}
            aria-controls="atlas-search-listbox"
            aria-activedescendant={activeOptionId}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="Search battles, units, commanders, nations, forts, or jump to date (e.g. 1944-06-06)…"
            className="flex-1 bg-transparent text-sm text-[#f7f2e7] placeholder-[#8d9bad] focus:outline-none"
          />
          {query && (
            <button
              onClick={() => {
                setQuery('');
                setActiveIdx(0);
                inputRef.current?.focus();
              }}
              className="p-1 text-[#8c98a8] hover:text-white cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <kbd className="hidden sm:inline-block rounded bg-white/8 border border-white/12 px-1.5 py-0.5 font-mono-tech text-[10px] text-[#a5b0be]">
            ESC
          </kbd>
        </div>

        {/* Category Filter Pills */}
        <div className="flex items-center gap-1.5 px-4 py-2 border-b border-white/8 bg-[#0b121c]/80 overflow-x-auto">
          {CATEGORIES.map((c) => {
            const active = category === c.id;
            return (
              <button
                key={c.id}
                aria-pressed={active}
                onClick={() => {
                  setCategory(c.id);
                  setActiveIdx(0);
                }}
                className={`whitespace-nowrap px-2.5 py-1 rounded-md text-[11px] font-medium transition cursor-pointer ${
                  active
                    ? 'bg-[#d4a857]/22 text-[#f8db93] border border-[#d4a857]/50'
                    : 'text-[#9aa6b5] hover:text-[#f2ecdf] hover:bg-white/6 border border-transparent'
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>

        {/* Results List */}
        <div
          id="atlas-search-listbox"
          role="listbox"
          aria-label="Matching atlas records"
          className="max-h-[54vh] overflow-y-auto p-2 space-y-1"
        >
          {directDate && directDateMeta && (
            <button
              ref={(el) => {
                itemRefs.current[0] = el;
              }}
              id="atlas-search-option-0"
              role="option"
              tabIndex={-1}
              aria-selected={safeActiveIdx === 0}
              onMouseEnter={() => setActiveIdx(0)}
              onClick={() => {
                onJumpDirectDate(directDate);
                onClose();
              }}
              className={`w-full text-left flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 border transition cursor-pointer ${
                safeActiveIdx === 0
                  ? 'bg-[#d4a857]/20 border-[#d4a857]/60'
                  : 'bg-[#111a28]/70 border-white/8 hover:border-[#d4a857]/40'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Calendar className="w-4 h-4 text-[#f5cc74] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#f7f2e7]">
                    Jump Timeline Directly to {directDate}
                  </div>
                  <div className="text-[11px] text-[#98a6b8]">
                    {directDateMeta.clamped
                      ? `Clamped from ${directDateMeta.rawInput} to BELLUM atlas range (1931–1946)`
                      : 'Set atlas date without changing camera view'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {directDateMeta.clamped && (
                  <span className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded bg-[#f5cc74]/20 border border-[#f5cc74]/45 text-[#ffe39c]">
                    CLAMPED
                  </span>
                )}
                <span className="font-mono-tech text-[10px] px-2 py-0.5 rounded bg-[#d4a857]/20 text-[#f5d58c]">
                  DATE JUMP
                </span>
              </div>
            </button>
          )}

          {results.map((entry, idx) => {
            const listIdx = directDate ? idx + 1 : idx;
            const isSelected = listIdx === safeActiveIdx;
            return (
              <button
                key={entry.id}
                ref={(el) => {
                  itemRefs.current[listIdx] = el;
                }}
                id={`atlas-search-option-${listIdx}`}
                role="option"
                tabIndex={-1}
                aria-selected={isSelected}
                onMouseEnter={() => setActiveIdx(listIdx)}
                onClick={() => {
                  onSelectEntry(entry);
                  onClose();
                }}
                className={`w-full text-left flex items-center justify-between gap-3 rounded-xl px-3 py-2 border transition cursor-pointer ${
                  isSelected
                    ? 'bg-[#d4a857]/18 border-[#d4a857]/55'
                    : 'bg-transparent border-transparent hover:bg-white/5'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-[#121c2a] border border-white/10 flex items-center justify-center shrink-0">
                    {renderCategoryIcon(entry.category)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#f4efe4] truncate">
                      {entry.title}
                    </div>
                    <div className="text-[11px] text-[#94a2b3] truncate">
                      {entry.subtitle}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {entry.dateHint && (
                    <span className="font-mono-tech text-[10px] text-[#8f9cab] hidden sm:inline">
                      {entry.dateHint}
                    </span>
                  )}
                  <span className="font-mono-tech text-[9.5px] px-1.5 py-0.5 rounded bg-white/8 text-[#d4a857] uppercase">
                    {entry.kindLabel}
                  </span>
                </div>
              </button>
            );
          })}

          {query.trim().length > 0 && totalMatches > results.length && (
            <div
              role="status"
              className="px-3 py-1.5 text-center font-mono-tech text-[10px] text-[#9aa8b8] border-t border-white/8"
            >
              Showing {results.length} of {totalMatches} matches — refine your search or filter by category
            </div>
          )}

          {totalItems === 0 && (
            <div className="py-10 text-center space-y-1.5">
              <Compass className="w-6 h-6 text-[#8d9bad] mx-auto" />
              <div className="text-xs text-[#c7d0dc]">No matching historical records found for “{query}”.</div>
              <div className="text-[11px] text-[#8d9bad]">
                Try searching a commander (“Rommel”, “Zhukov”), unit (“Enterprise”, “101st”), battle (“Midway”, “Kursk”), or date (“1944-06-06”).
              </div>
            </div>
          )}
        </div>

        {/* Footer Hint */}
        <div className="flex items-center justify-between px-4 py-2 border-t border-white/8 bg-[#0b121c]/90 text-[10px] font-mono-tech text-[#8995a5]">
          <span>↑↓ Navigate · Enter to Jump &amp; Inspect</span>
          <span>Shortcut: ⌘K / Ctrl+K or /</span>
        </div>
      </div>
    </div>
  );
};
