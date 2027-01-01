import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Film, Pause, Play, X } from 'lucide-react';
import { ClassroomChapter } from '../types/ww2';
import { CLASSROOM_CHAPTERS } from '../data/operations';

/**
 * Determines whether a Story Mode chapter summary is long enough to exceed the compact
 * 2-line clamp on desktop or mobile viewports and therefore warrants a More/Less toggle.
 */
export function shouldOfferSummaryExpand(summary: string, minChars = 100): boolean {
  return summary.trim().length > minChars;
}

interface StoryCaptionCardProps {
  chapter: ClassroomChapter;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onPrevChapter: () => void;
  onNextChapter: () => void;
  onExit: () => void;
  leftPx?: number;
  rightPx?: number;
  bottomPx?: number;
}

export const StoryCaptionCard: React.FC<StoryCaptionCardProps> = React.memo(({
  chapter,
  isPlaying,
  onTogglePlay,
  onPrevChapter,
  onNextChapter,
  onExit,
  leftPx = 16,
  rightPx = 16,
  bottomPx = 128,
}) => {
  const idx = CLASSROOM_CHAPTERS.findIndex((c) => c.id === chapter.id);
  const [expanded, setExpanded] = useState(false);
  const canExpand = shouldOfferSummaryExpand(chapter.summary);

  useEffect(() => {
    setExpanded(false);
  }, [chapter.id]);

  return (
    <div
      style={{ left: `${leftPx}px`, right: `${rightPx}px`, bottom: `${bottomPx}px` }}
      className="pointer-events-none absolute z-30 flex justify-center transition-all"
    >
      <aside
        role="region"
        aria-label="Cinematic WWII Documentary Story Mode"
        className="pointer-events-auto war-panel war-fade-in w-full max-w-[560px] rounded-2xl border border-[#d4a857]/50 px-4 py-3 shadow-2xl"
      >
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <Film className="w-3.5 h-3.5 text-[#f5cc74] shrink-0" />
          <span className="font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#f5cc74] truncate">
            Story Mode · Ch. {chapter.number}/{CLASSROOM_CHAPTERS.length} · {chapter.eraTag}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            disabled={idx <= 0}
            onClick={onPrevChapter}
            aria-label="Previous documentary chapter"
            title="Previous Chapter ([)"
            className="p-1 rounded border border-white/10 text-[#b8c4d4] hover:text-[#f8db93] disabled:opacity-30 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause Story Mode' : 'Resume Story Mode'}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#d4a857] text-[#0c1118] font-mono-tech text-[10px] font-bold hover:brightness-110 transition cursor-pointer"
          >
            {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span>{isPlaying ? 'PAUSE' : 'PLAY'}</span>
          </button>
          <button
            disabled={idx >= CLASSROOM_CHAPTERS.length - 1}
            onClick={onNextChapter}
            aria-label="Next documentary chapter"
            title="Next Chapter (])"
            className="p-1 rounded border border-white/10 text-[#b8c4d4] hover:text-[#f8db93] disabled:opacity-30 cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onExit}
            aria-label="Exit Documentary Story Mode"
            title="Exit Story Mode (Esc)"
            className="ml-1 p-1 rounded text-[#9aa6b5] hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <h3 className="font-display text-sm sm:text-base font-bold text-[#f8f3e8] leading-tight">
        {chapter.title}
        <span className="ml-2 font-mono-tech text-[10px] font-normal text-[#c8a968]">
          ({chapter.dateRange})
        </span>
      </h3>
      <p
        id="story-caption-summary"
        className={`font-editorial text-[13px] leading-snug text-[#dcd6c8] mt-1 ${
          expanded ? 'max-h-36 overflow-y-auto pr-1' : 'line-clamp-2'
        }`}
      >
        {chapter.summary}
      </p>
      {canExpand && (
        <div className="mt-1 flex justify-end">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            aria-controls="story-caption-summary"
            aria-label={expanded ? 'Show less chapter narration' : 'Read full chapter narration'}
            className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-[#f5cc74] hover:bg-[#d4a857]/15 transition cursor-pointer"
          >
            <span>{expanded ? 'Less' : 'More'}</span>
            {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>
      )}
      </aside>
    </div>
  );
});
