import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { getFactionColors, getPowerShading } from '../src/utils/colors';
import { getMapTheme, MapThemeId } from '../src/utils/mapThemes';
import {
  buildSnapshotCartoucheMeta,
  buildSnapshotLegendItems,
  exportAnnotatedMapPng,
  resolveSnapshotThemeStyle,
  traceRoundedRect,
} from '../src/utils/exportSnapshot';
import { parseDateToDay } from '../src/utils/time';

test('buildSnapshotLegendItems synchronizes exported PNG legend swatches with Classic and Colorblind-Safe palettes (Loop 209)', () => {
  const classic = buildSnapshotLegendItems('classic');
  const cb = buildSnapshotLegendItems('colorblind');
  assert.equal(classic.length, 8);
  assert.equal(cb.length, 8);

  const labels = classic.map((i) => i.label);
  assert.deepEqual(labels, [
    'Germany',
    'Italy',
    'Axis Ally',
    'Japan',
    'USSR',
    'Western Allies',
    'China',
    'Vichy',
  ]);

  const cbShading = getPowerShading('colorblind');
  const cbFactions = getFactionColors('colorblind');
  assert.equal(cb[0].color, cbShading.germany.stroke);
  assert.equal(cb[1].color, cbShading.italy.stroke);
  assert.equal(cb[2].color, cbShading.axis_ally.stroke);
  assert.equal(cb[3].color, cbShading.japan.stroke);
  assert.equal(cb[4].color, cbShading.ussr.stroke);
  assert.equal(cb[5].color, cbShading.western_allies.stroke);
  assert.equal(cb[6].color, cbFactions.china.border);
  assert.equal(cb[7].color, cbShading.vichy.stroke);

  // Negative control: colorblind swatches must NOT stay hardcoded to classic colors
  assert.notEqual(cb[0].color, classic[0].color);
  assert.notEqual(cb[1].color, classic[1].color);
  assert.notEqual(cb[2].color, classic[2].color);
  assert.notEqual(cb[4].color, classic[4].color);
});

test('buildSnapshotCartoucheMeta reflects Colorblind-Safe mode, Ghost Comparison, and Faction Spotlight', () => {
  const meta = buildSnapshotCartoucheMeta({
    day: parseDateToDay('1944-06-06'),
    chapterTitle: 'D-Day & Imphal-Kohima',
    chapterNumber: 10,
    ghostLabel: 'Peak Axis Empire (Nov 1942)',
    palette: 'colorblind',
    spotlightLabel: 'Western Allies',
  });
  assert.ok(meta.kicker.includes('CH. 10'));
  assert.ok(meta.kicker.includes('COLORBLIND-SAFE'));
  assert.equal(meta.dateLine, 'June 6, 1944');
  assert.equal(meta.badges.length, 2);
  assert.ok(meta.badges[0].text.includes('GHOST COMPARISON'));
  assert.equal(meta.badges[0].color, '#ffb878', 'Colorblind Ghost badge must use amber rather than crimson');
  assert.ok(meta.badges[1].text.includes('WESTERN ALLIES'));

  const classicMeta = buildSnapshotCartoucheMeta({
    day: parseDateToDay('1944-06-06'),
    chapterTitle: 'D-Day & Imphal-Kohima',
    chapterNumber: 10,
    ghostLabel: 'Peak Axis Empire (Nov 1942)',
    palette: 'classic',
  });
  assert.equal(classicMeta.badges[0].color, '#ff9ea2');
});

function runMockExport(opts: {
  width: number;
  height: number;
  chapterTitle: string;
  mapTheme?: MapThemeId;
  nullBlob?: boolean;
  throwDrawImage?: boolean;
  omitRoundRect?: boolean;
  throwOnClick?: boolean;
  nullCtx?: boolean;
}) {
  const origDocument = (globalThis as Record<string, unknown>).document;
  const origWindow = (globalThis as Record<string, unknown>).window;
  const origCreateObjectURL = URL.createObjectURL;
  const origRevokeObjectURL = URL.revokeObjectURL;

  const roundRects: { x: number; y: number; w: number; h: number }[] = [];
  const fillTexts: { text: string; x: number; y: number; maxWidth?: number; font: string }[] = [];
  const fillStyles: string[] = [];
  const strokeStyles: string[] = [];
  let clipCount = 0;
  let arcToCount = 0;
  let downloadClicked = false;
  let revokeMs = 0;
  const revokedUrls: string[] = [];

  const mockCtx: Record<string, unknown> = {
    font: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    textAlign: 'left',
    textBaseline: 'top',
    drawImage: () => {
      if (opts.throwDrawImage) throw new Error('SecurityError: tainted canvas');
    },
    strokeRect: () => {
      strokeStyles.push(String(mockCtx.strokeStyle));
    },
    save: () => {},
    restore: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    arcTo: () => {
      arcToCount++;
    },
    fill: () => {
      fillStyles.push(String(mockCtx.fillStyle));
    },
    stroke: () => {
      strokeStyles.push(String(mockCtx.strokeStyle));
    },
    fillRect: () => {},
    clip: () => {
      clipCount++;
    },
    measureText: (text: string) => ({ width: text.length * 10 }),
    fillText: (text: string, x: number, y: number, maxWidth?: number) => {
      fillTexts.push({ text, x, y, maxWidth, font: String(mockCtx.font) });
    },
  };
  if (!opts.omitRoundRect) {
    mockCtx.roundRect = (x: number, y: number, w: number, h: number) => {
      roundRects.push({ x, y, w, h });
    };
  }

  const outCanvas = {
    width: 0,
    height: 0,
    getContext: () => (opts.nullCtx ? null : mockCtx),
    toBlob: (cb: (b: Blob | null) => void) => {
      cb(opts.nullBlob ? null : new Blob(['png'], { type: 'image/png' }));
    },
  };

  (globalThis as Record<string, unknown>).document = {
    createElement: (tag: string) => {
      if (tag === 'canvas') return outCanvas;
      return {
        href: '',
        download: '',
        click: () => {
          if (opts.throwOnClick) throw new Error('DOMException: download blocked');
          downloadClicked = true;
        },
      };
    },
  };
  (globalThis as Record<string, unknown>).window = {
    setTimeout: (_fn: () => void, ms: number) => {
      revokeMs = ms;
      return 1;
    },
  };
  URL.createObjectURL = () => 'blob:mock-png';
  URL.revokeObjectURL = (url: string) => {
    revokedUrls.push(url);
  };

  const sourceCanvas = { width: opts.width, height: opts.height } as unknown as HTMLCanvasElement;
  return exportAnnotatedMapPng({
    sourceCanvas,
    day: parseDateToDay('1938-09-29'),
    chapterTitle: opts.chapterTitle,
    chapterNumber: 2,
    ghostLabel: 'Peak Axis Empire (Nov 1942)',
    palette: 'colorblind',
    mapTheme: opts.mapTheme,
    spotlightLabel: 'Western Allies',
  })
    .then((ok) => ({
      ok,
      roundRects,
      fillTexts,
      fillStyles,
      strokeStyles,
      clipCount,
      arcToCount,
      downloadClicked,
      revokeMs,
      revokedUrls,
      finalOutW: outCanvas.width,
      finalOutH: outCanvas.height,
    }))
    .finally(() => {
      (globalThis as Record<string, unknown>).document = origDocument;
      (globalThis as Record<string, unknown>).window = origWindow;
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
    });
}

test('exportAnnotatedMapPng sizes cartouche dynamically with clip/maxWidth and resolves false on null blob (ATTR-3)', async () => {
  const longTitle = 'Total War in China, Appeasement & Road to Global Conflict in Europe';

  // Wide 1920x1080 canvas: cartouche expands past 470*scale to fit long measured text
  const wide = await runMockExport({ width: 1920, height: 1080, chapterTitle: longTitle });
  assert.equal(wide.ok, true);
  assert.equal(wide.downloadClicked, true);
  assert.equal(wide.revokeMs, 5000);
  assert.equal(wide.clipCount, 2, 'Both cartouche and legend boxes must clip drawing');
  const scaleWide = 1920 / 1400;
  const padWide = Math.round(22 * scaleWide);
  const cartoucheWide = wide.roundRects[0];
  assert.ok(cartoucheWide.w > Math.round(470 * scaleWide), 'Cartouche should expand to fit long chapter line');
  assert.ok(cartoucheWide.w <= 1920 - padWide * 2);
  // Every cartouche fillText passes maxWidth <= boxW - 32 * scale
  const maxAllowedWide = cartoucheWide.w - Math.round(16 * scaleWide) * 2;
  for (const call of wide.fillTexts.slice(0, 5)) {
    assert.ok(
      typeof call.maxWidth === 'number' && call.maxWidth <= maxAllowedWide,
      `Expected maxWidth <= ${maxAllowedWide}, got ${call.maxWidth} for "${call.text}"`
    );
  }

  // Narrow 420x700 canvas: both boxes cap cleanly inside w - pad * 2 with maxWidth on all text
  const narrow = await runMockExport({ width: 420, height: 700, chapterTitle: longTitle });
  assert.equal(narrow.ok, true);
  assert.equal(narrow.clipCount, 2);
  const padNarrow = 22;
  assert.ok(narrow.roundRects[0].w <= 420 - padNarrow * 2);
  assert.ok(narrow.roundRects[1].w <= 420 - padNarrow * 2);
  for (const call of narrow.fillTexts) {
    assert.ok(typeof call.maxWidth === 'number' && call.maxWidth > 0);
  }

  // Null toBlob failure resolves false instead of silently succeeding
  const failed = await runMockExport({
    width: 1280,
    height: 720,
    chapterTitle: longTitle,
    nullBlob: true,
  });
  assert.equal(failed.ok, false);
  assert.equal(failed.downloadClicked, false);

  // SecurityError/InvalidStateError inside drawImage resolves false cleanly (REL-2)
  const tainted = await runMockExport({
    width: 1280,
    height: 720,
    chapterTitle: longTitle,
    throwDrawImage: true,
  });
  assert.equal(tainted.ok, false);
  assert.equal(tainted.downloadClicked, false);

  // TopBar awaits boolean result before flashing green check; App uses error tone + role=alert + live captureChapter
  const topBarSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TopBar.tsx'), 'utf8');
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.match(topBarSrc, /Promise\.resolve\(onExportPng\(\)\)\.then\(\(ok\)/);
  assert.match(topBarSrc, /if \(ok !== true\)/);
  assert.match(appSrc, /resolveChapterForDay\(Math\.floor\(captureDay\), CLASSROOM_CHAPTERS\)/);
  assert.match(appSrc, /role=\{shareToast\.tone === 'error' \? 'alert' : 'status'\}/);
});

test('exportAnnotatedMapPng falls back to arcTo without roundRect, releases canvas VRAM, and cleans up on click error (REL-7)', async () => {
  // 1. Context without roundRect falls back cleanly to arcTo and still exports
  const fallback = await runMockExport({
    width: 1280,
    height: 720,
    chapterTitle: 'D-Day & Imphal-Kohima',
    omitRoundRect: true,
  });
  assert.equal(fallback.ok, true);
  assert.equal(fallback.roundRects.length, 0);
  assert.equal(fallback.arcToCount, 8, 'Two rounded rects should draw 4 arcTo corners each');
  assert.equal(fallback.finalOutW, 0, 'Temporary canvas width must be released to 0 after export');
  assert.equal(fallback.finalOutH, 0, 'Temporary canvas height must be released to 0 after export');

  // 2. Direct unit check of traceRoundedRect radius clamping on tiny rects
  const arcRadii: number[] = [];
  traceRoundedRect(
    {
      beginPath: () => {},
      moveTo: () => {},
      arcTo: (_x1: number, _y1: number, _x2: number, _y2: number, r: number) => {
        arcRadii.push(r);
      },
      closePath: () => {},
    } as unknown as CanvasRenderingContext2D,
    0,
    0,
    10,
    6,
    20
  );
  assert.deepEqual(arcRadii, [3, 3, 3, 3], 'Fallback corner radius must clamp to min(w/2, h/2)');

  // 3. Throwing a.click() resolves false, revokes object URL immediately, and releases canvas VRAM
  const clickFail = await runMockExport({
    width: 1280,
    height: 720,
    chapterTitle: 'D-Day',
    throwOnClick: true,
  });
  assert.equal(clickFail.ok, false);
  assert.deepEqual(clickFail.revokedUrls, ['blob:mock-png']);
  assert.equal(clickFail.finalOutW, 0);
  assert.equal(clickFail.finalOutH, 0);

  // 4. Null context & drawImage errors also release temporary canvas backing store
  const nullCtxRes = await runMockExport({
    width: 1280,
    height: 720,
    chapterTitle: 'D-Day',
    nullCtx: true,
  });
  assert.equal(nullCtxRes.ok, false);
  assert.equal(nullCtxRes.finalOutW, 0);
  assert.equal(nullCtxRes.finalOutH, 0);

  const drawErr = await runMockExport({
    width: 1280,
    height: 720,
    chapterTitle: 'D-Day',
    throwDrawImage: true,
  });
  assert.equal(drawErr.ok, false);
  assert.equal(drawErr.finalOutW, 0);
  assert.equal(drawErr.finalOutH, 0);

  const snapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/utils/exportSnapshot.ts'), 'utf8');
  assert.match(snapSrc, /triggerBlobDownload\(blob, filename, 5_000\)/);
  const sidebarSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ClassroomSidebar.tsx'), 'utf8');
  assert.match(sidebarSrc, /buildEventsExportFilename\(/);
});

test('synchronizes PNG snapshot frame, cartouche, legend, and font scale with active MapTheme (Loop 293)', async () => {
  const obs = resolveSnapshotThemeStyle();
  const obsExplicit = resolveSnapshotThemeStyle('obsidian');
  assert.deepEqual(obs, obsExplicit, 'Omitting mapTheme must default cleanly to Obsidian');
  assert.equal(obs.labelFontScale, 1.0);
  assert.equal(obs.strokeBoost, 1.0);

  const parch = resolveSnapshotThemeStyle('parchment');
  const parchSpec = getMapTheme('parchment');
  assert.equal(parch.cartoucheFill, parchSpec.pillBg);
  assert.equal(parch.cartoucheBorder, parchSpec.pillBorder);
  assert.equal(parch.legendFill, parchSpec.pillBg);
  assert.notEqual(parch.cartoucheFill, obs.cartoucheFill);

  const proj = resolveSnapshotThemeStyle('projector');
  const projSpec = getMapTheme('projector');
  assert.equal(proj.cartoucheFill, projSpec.pillBg);
  assert.equal(proj.cartoucheBorder, projSpec.pillBorder);
  assert.equal(proj.labelFontScale, projSpec.labelFontScale);
  assert.equal(proj.strokeBoost, projSpec.strokeBoost);
  assert.ok(proj.labelFontScale > 1 && proj.strokeBoost > 1);

  const parchExport = await runMockExport({
    width: 1400,
    height: 900,
    chapterTitle: 'D-Day & Imphal-Kohima',
    mapTheme: 'parchment',
  });
  assert.equal(parchExport.ok, true);
  assert.equal(parchExport.fillStyles[0], parchSpec.pillBg);
  assert.equal(parchExport.strokeStyles[0], parchSpec.pillBorder);

  const projExport = await runMockExport({
    width: 1400,
    height: 900,
    chapterTitle: 'D-Day & Imphal-Kohima',
    mapTheme: 'projector',
  });
  const obsExport = await runMockExport({
    width: 1400,
    height: 900,
    chapterTitle: 'D-Day & Imphal-Kohima',
    mapTheme: 'obsidian',
  });
  assert.equal(projExport.ok, true);
  assert.equal(projExport.fillStyles[0], projSpec.pillBg);
  assert.ok(
    projExport.roundRects[0].h > obsExport.roundRects[0].h,
    'Projector cartouche box must scale vertically with labelFontScale so enlarged fonts never clip'
  );
  assert.ok(
    projExport.roundRects[1].h > obsExport.roundRects[1].h,
    'Projector legend strip must scale vertically with labelFontScale'
  );

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.match(appSrc, /mapTheme:\s*captureTheme/);
});
