import React, { useState } from 'react';
import {
  BarChart3,
  Bookmark,
  Camera,
  Check,
  Compass,
  HelpCircle,
  History,
  Link2,
  Maximize2,
  Minimize2,
  PanelLeft,
  PanelRight,
  Search,
  Video,
} from 'lucide-react';
import { CameraView } from '../types/ww2';
import { CAMERA_VIEWS } from '../data/operations';

interface TopBarProps {
  activeCameraId: string;
  onSelectCamera: (cam: CameraView) => void;
  autoFollow: boolean;
  onToggleAutoFollow: () => void;
  showAxisPeak: boolean;
  onToggleAxisPeak: () => void;
  showTelemetry: boolean;
  onToggleTelemetry: () => void;
  onCopyShareLink: () => void;
  presentationMode: boolean;
  onTogglePresentation: () => void;
  leftOpen: boolean;
  onToggleLeft: () => void;
  rightOpen: boolean;
  onToggleRight: () => void;
  onOpenSearch: () => void;
  onOpenBookmarks: () => void;
  bookmarkCount: number;
  onExportPng: () => void;
  onOpenHelp: () => void;
}

export const TopBar: React.FC<TopBarProps> = React.memo(({
  activeCameraId,
  onSelectCamera,
  autoFollow,
  onToggleAutoFollow,
  showAxisPeak,
  onToggleAxisPeak,
  showTelemetry,
  onToggleTelemetry,
  onCopyShareLink,
  presentationMode,
  onTogglePresentation,
  leftOpen,
  onToggleLeft,
  rightOpen,
  onToggleRight,
  onOpenSearch,
  onOpenBookmarks,
  bookmarkCount,
  onExportPng,
  onOpenHelp,
}) => {
  const [copied, setCopied] = useState(false);
  const [exported, setExported] = useState(false);

  const handleShare = () => {
    onCopyShareLink();
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleExport = () => {
    onExportPng();
    setExported(true);
    window.setTimeout(() => setExported(false), 1800);
  };
  return (
    <header className="war-panel absolute top-2.5 left-3 right-3 z-30 h-12 rounded-xl px-3 flex items-center justify-between gap-2">
      {/* Left: Brand & Sidebar Toggle */}
      <div className="flex items-center gap-2 shrink-0">
        {!presentationMode && (
          <button
            onClick={onToggleLeft}
            title="Toggle Chapters, Layers & Legend"
            className={`p-1.5 rounded-lg border transition cursor-pointer ${
              leftOpen
                ? 'border-[#d4a857]/50 bg-[#d4a857]/15 text-[#f6d58b]'
                : 'border-white/10 text-[#9aa6b5] hover:text-[#efeae0]'
            }`}
          >
            <PanelLeft className="w-4 h-4" />
          </button>
        )}

        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#e2b65e] to-[#8a6020] flex items-center justify-center shadow-inner border border-[#f8df9c]/50">
            <Compass className="w-4 h-4 text-[#0b1017]" />
          </div>
          <div className="leading-none">
            <div className="font-display text-sm font-bold tracking-widest text-[#f5eedc]">
              BELLUM
            </div>
            <div className="font-mono-tech text-[9px] text-[#c4a15a] tracking-wider uppercase hidden sm:block">
              Global WWII · 1931–1946
            </div>
          </div>
        </div>
      </div>

      {/* Center: Quick Theater Camera Focus Pills */}
      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-1 px-1">
        {CAMERA_VIEWS.map((cam) => {
          const isActive = activeCameraId === cam.id;
          return (
            <button
              key={cam.id}
              onClick={() => onSelectCamera(cam)}
              title={cam.name}
              className={`whitespace-nowrap px-2 py-1 rounded-md text-[10.5px] font-medium transition cursor-pointer ${
                isActive
                  ? 'bg-[#d4a857]/22 text-[#f8db93] border border-[#d4a857]/50'
                  : 'text-[#a5b0be] hover:text-[#f2ecdf] hover:bg-white/6 border border-transparent'
              }`}
            >
              {cam.shortName}
            </button>
          );
        })}
      </div>

      {/* Right: Classroom Controls */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          onClick={onOpenSearch}
          title="Search Battles, Units, Countries, Forts & Dates (⌘K or /)"
          className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg border border-white/12 bg-[#0d1521]/80 text-[11px] font-medium text-[#c5cfd9] hover:text-[#f8db93] hover:border-[#d4a857]/45 transition cursor-pointer"
        >
          <Search className="w-3.5 h-3.5 text-[#d4a857]" />
          <span className="hidden xl:inline">Search</span>
          <kbd className="hidden 2xl:inline font-mono-tech text-[9.5px] text-[#8d9aa9] bg-white/6 px-1 rounded">
            ⌘K
          </kbd>
        </button>

        <button
          onClick={onToggleAxisPeak}
          title="Compare current frontlines against dashed historical ghost outlines (Dec ’41, Peak ’42, D-Day ’44, V-E ’45 · Shortcut: G)"
          className={`hidden lg:flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-medium transition cursor-pointer ${
            showAxisPeak
              ? 'bg-[#c43b42]/28 border-[#ff7a7d]/60 text-[#ffd2d4]'
              : 'border-white/10 text-[#9aa6b5] hover:text-[#efeae0]'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>Compare</span>
        </button>

        <button
          onClick={onToggleTelemetry}
          title="Toggle Live Strategic Telemetry HUD (Carriers, Atlantic Tonnage & War Production)"
          className={`hidden lg:flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-medium transition cursor-pointer ${
            showTelemetry
              ? 'bg-[#d4a857]/22 border-[#f0c771]/55 text-[#fae0a2]'
              : 'border-white/10 text-[#9aa6b5] hover:text-[#efeae0]'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>Stats</span>
        </button>

        <button
          onClick={onToggleAutoFollow}
          title="Auto-Follow Camera tracks each chapter theater during playback"
          className={`hidden 2xl:flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-medium transition cursor-pointer ${
            autoFollow
              ? 'bg-[#3b82c4]/25 border-[#6cb8ff]/55 text-[#bce2ff]'
              : 'border-white/10 text-[#9aa6b5] hover:text-[#efeae0]'
          }`}
        >
          <Video className="w-3.5 h-3.5" />
          <span>Auto</span>
        </button>

        <button
          onClick={onOpenBookmarks}
          title="Classroom Lesson Bookmarks & Slide Deck"
          className="relative p-1.5 rounded-lg border border-white/10 text-[#9aa6b5] hover:text-[#f5cc74] hover:border-[#d4a857]/40 transition cursor-pointer"
        >
          <Bookmark className="w-4 h-4" />
          {bookmarkCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#d4a857] text-[#0c1118] font-mono-tech text-[9px] font-bold flex items-center justify-center">
              {bookmarkCount}
            </span>
          )}
        </button>

        <button
          onClick={handleExport}
          title="Export High-Resolution Annotated Slide PNG (with date, chapter & legend)"
          className={`hidden sm:flex p-1.5 rounded-lg border transition cursor-pointer ${
            exported
              ? 'border-[#44cf95]/60 bg-[#44cf95]/20 text-[#86f2c2]'
              : 'border-white/10 text-[#9aa6b5] hover:text-[#f5cc74] hover:border-[#d4a857]/40'
          }`}
        >
          {exported ? <Check className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
        </button>

        <button
          onClick={handleShare}
          title="Copy shareable lesson link to this exact date & theater!"
          className={`p-1.5 rounded-lg border transition cursor-pointer ${
            copied
              ? 'border-[#44cf95]/60 bg-[#44cf95]/20 text-[#86f2c2]'
              : 'border-white/10 text-[#9aa6b5] hover:text-[#f5cc74] hover:border-[#d4a857]/40'
          }`}
        >
          {copied ? <Check className="w-4 h-4" /> : <Link2 className="w-4 h-4" />}
        </button>

        <button
          onClick={onTogglePresentation}
          title="Classroom Presentation Mode (Shortcut: F)"
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
            presentationMode
              ? 'bg-[#d4a857] text-[#0c1118] border-[#f6d98c]'
              : 'border-[#d4a857]/35 bg-[#d4a857]/12 text-[#f3d186] hover:bg-[#d4a857]/22'
          }`}
        >
          {presentationMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          <span className="hidden md:inline">{presentationMode ? 'Exit Present' : 'Present'}</span>
        </button>

        <button
          onClick={onOpenHelp}
          title="Teacher Guide & Keyboard Shortcuts"
          className="p-1.5 rounded-lg border border-white/10 text-[#9aa6b5] hover:text-[#f5cc74] hover:border-[#d4a857]/40 transition cursor-pointer"
        >
          <HelpCircle className="w-4 h-4" />
        </button>

        {!presentationMode && (
          <button
            onClick={onToggleRight}
            title="Toggle Classroom Briefing & Inspector"
            className={`p-1.5 rounded-lg border transition cursor-pointer ${
              rightOpen
                ? 'border-[#d4a857]/50 bg-[#d4a857]/15 text-[#f6d58b]'
                : 'border-white/10 text-[#9aa6b5] hover:text-[#efeae0]'
            }`}
          >
            <PanelRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </header>
  );
});
