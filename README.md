# BELLUM — Global Interactive Atlas of World War II (1931–1946)

An interactive, classroom-ready animated historical atlas of World War II spanning **September 1, 1931** (the Mukden Incident in Manchuria) through **December 31, 1946** (Divided Germany, Divided Korea, Nuremberg/Tokyo Tribunals, Decolonization, and the dawn of the Cold War).

Engineered for teachers, students, and history enthusiasts to scrub day-by-day or play smoothly across every theater on Earth at locked 60 FPS with zero external runtime dependencies.

![BELLUM — D-Day (June 6, 1944) Normandy Overview & Classroom Briefing](docs/screenshots/dday-normandy-overview.png)
*June 6, 1944 (D-Day): Normandy landings, airborne parachute drops, Operation Neptune armada, Atlantic Wall, Eisenhower’s primary-source Order of the Day, live Global Nations Status, and the 1931–1946 War-Intensity Combat Heatmap.*

## Screenshots (D-Day · June 6, 1944)

### Tactical Zoom & Cinematic Documentary Story Mode
![BELLUM — D-Day Tactical Zoom & Documentary Story Mode](docs/screenshots/dday-tactical-story-mode.png)
*50 km tactical scale across the English Channel: airborne flight arcs (`82nd`, `101st`, `6th UK`), southern England Operation Bolero & Mulberry staging ports, Patton’s Fortitude decoy force pinning German 15th Army at Calais, and the lower-third Documentary Story Mode card (`T`).*

### Interactive Unit Odyssey & Campaign Itinerary
![BELLUM — U.S. 1st Infantry Division D-Day Odyssey & Itinerary](docs/screenshots/dday-unit-odyssey-itinerary.png)
*Selecting the U.S. 1st Infantry Division ("The Big Red One") reveals its glowing multi-year campaign trail from North Africa (Oran & Tunisia) → Sicily → England → Omaha Beach → Germany alongside an interactive waypoint itinerary with live `HERE` progress tracking.*

### Global Two-Front War, Peak ’42 Ghost Compare & Strategic Telemetry
![BELLUM — Global Two-Front War on D-Day with Peak '42 Ghost Outline & Telemetry](docs/screenshots/dday-global-ghost-telemetry.png)
*Full-globe D-Day view comparing June 6, 1944 against the dashed Peak ’42 Axis Empire outline (`G`), live Strategic Deltas (`Axis -3`, `USN CV +15`, `Air +64k/yr`, `IJN Atolls -4`), and four interactive 1931–1946 telemetry sparklines (`S`).*

### Okabe-Ito Colorblind-Safe Parity (Canvas + Telemetry + HUD)
![BELLUM — D-Day Normandy in Okabe-Ito Colorblind-Safe Mode with Ghost Compare & Telemetry](docs/screenshots/dday-colorblind-telemetry.png)
*End-to-end Okabe-Ito colorblind-safe mode: sky-blue Allied fronts & naval curves paired with vermilion/orange Axis territories, dashed Peak ’42 ghost comparison, and colorblind-matched Telemetry sparklines & Global Nations Status meter.*

### Eastern Front (Nov 19, 1942) — High-Contrast Projector Theme
![BELLUM — Eastern Front & Stalingrad in High-Contrast Projector Theme](docs/screenshots/stalingrad-projector-theme.png)
*Operation Uranus (November 19, 1942) rendered in the High-Contrast Projector theme with zoom-invariant diagonal occupation hatching, deconflicted city & relief labels (`Pripet Marshes`, `Carpathians`), and Churchill’s El Alamein primary-source briefing.*

## Highlights & Capabilities

### High-Performance Cartographic Engine (`1931–1946`)
- **Seamless 60 FPS Global Canvas Pipeline**: World-space cached Natural Earth 50m vector base atlas (`4096×2520`), half-resolution viewport-cached ocean bathymetry (`>93%` VRAM reduction on 4K DPR=2) with `contextrestored` recovery, per-day/camera cached Catmull-Rom spline frontlines (52-vertex arc-length resampled with minimum-energy alignment and world-bbox culling), cached battle aura sprites, per-day unit sampling & arc-length convoy interpolation, O(1) great-circle interpolation, zoom-invariant hatch patterns, priority-reserved screen-space label deconfliction (active turning-point battle pills & classroom annotation pins reserved ahead of cities, terrain zones, islands, and fortifications) with dark-halo italic terrain labels & fanned 2-row D-Day beach callouts, 1–5 km tactical scale bar, zero-work idle frame skipping in reduced-motion mode, priority spatial hit-testing (`pickBestHitTarget` across markers, polylines, and polygons including pre-V-E 1938 Germany/Poland borders with independent Austria exclusion clipping), inset-clamped tooltips, off-canvas pointer-drag recovery, smooth double-click zoom, RAF auto-pause on hidden tabs, and unbroken ±180° Pacific Date Line wrapping.
- **Modular Rendering, Hooks & Resilient Modal Architecture**: Cleanly decomposed rendering passes (`src/map/drawWorldBase.ts`, `drawOverlays.ts`, `drawEntities.ts`, `drawUnitBadge.ts`, `drawRuler.ts`, `drawAnnotations.ts`, `hitTest.ts`, `bakedAtlas.ts`, `projection.ts`), dedicated accessibility/interaction hooks (`src/hooks/useTimelinePlayback.ts`, `useAtlasHotkeys.ts`, `useFocusTrap.ts`, `useDismissablePopover.ts`), `ModalErrorBoundary` chunk isolation, dynamic `ResizeObserver` bottom-dock clearance, and lazy-loaded async chunks for modals and exporters.
- **3 Cartographic Map Surface Themes + End-to-End Colorblind Parity**: Switch seamlessly between **War Room Obsidian**, **Archival Parchment**, and **High-Contrast Projector** themes (with full stroke-boost, halo casing, and scaled canvas pill parity), plus full **Okabe-Ito Colorblind-Safe** parity across Canvas badges, battles, Pacific perimeter & island nodes, ghost outlines, post-war zones, `DispatchToast`, `TelemetryBar`, `InspectorPanel`, and `ClassroomSidebar`, alongside a CSS + Canvas **Reduced Motion** toggle.
- **Authentic Historical Borders & Seasonal Atmosphere**: Contiguous `1931–1946` historical coverage across **83** standalone country profiles, dissolved post-WWII borders (`British India`, `USSR`, `Yugoslavia`, `Czechoslovakia`, `Sudan`, pre-1940 `Romania`, unified pre-1945 `Korea`), canonical pre-war borders (Baltic annexation `1940-08-06`, Kosovo, Cyprus, Somaliland, Eritrea), Vichy North Africa & Indochina, Free French New Caledonia, Italy's Oct 13, 1943 co-belligerency transition, Austrian & German post-war four-power occupation zones (`1945–1946`), 1938 European borders, Japanese `Karafuto` & Kurils, Northern Transylvania, **100** WWII battle & turning-point events (100% verified casualty coverage), **22** Pacific island-by-island control nodes, **31** zoom-in tactical battlefield & Holocaust remembrance landmarks (solemn Auschwitz-Birkenau memorial framing), **13** global encirclement pockets (including Tobruk, Bataan, and Imphal), **20** strategic fortifications & logistics arteries (including Maginot, Siegfried, Atlantic Wall, Gustav, Gothic, Panther–Wotan, Kursk Defensive Belts, Mareth Line, Red Ball Express, Persian Corridor, Burma/Ledo Road, Kokoda Track, and Singapore), **16** shaded topographic relief regions (including Owen Stanley Range, Dinaric Alps, Greater Khingan Mountains, and Malayan Jungle), and dynamic Northern Hemisphere winter snow (Nov–Mar).

### Military Intelligence, Dossiers & Visual Analysis
- **Order of Battle (`OOB`) Browser & Expanded Global Formations**: Searchable, branch-filterable (`Armor`, `Infantry`, `Airborne`, `Naval`, `Air`, `Active Today Only`) directory of **91** historical divisions, armies, fleets, submarines, and air forces across every continent—including the Australian 9th Division ("Rats of Tobruk"), Indian 4th Division, Flying Tigers, Chinese 8th Route & New 1st Armies, Italian Regia Marina & Ariete Armored, Yugoslav Partisans, U.S. 1st Marine Division, British Pacific Fleet, Polish II Corps, Free French 2e DB, Canadian 3rd Division, Soviet 62nd/8th Guards Army, Brazilian Expeditionary Force ("Smoking Snakes"), and the Tuskegee Airmen ("Red Tails").
- **Faction Military Spotlight Filter**: Isolate **Western Allies**, **USSR**, **European Axis**, **Imperial Japan**, or **Republic of China** forces on the live Canvas while dimming other belligerents.
- **Interactive Dossiers, 1-Click Citations, Campaign Itineraries & Slow-Mo Battle Replay**:
  - **1-Click Formatted Dossier Citations**: Copy structured historical citations (`Copy`) directly from any of the 9 entity dossier headers.
  - **Country Dossiers**: Proportional **1931–1946 Country Fate Timeline Bar** with live `Phase X of Y` readout, playhead needle, clickable phase jump, and `Key Events` cross-links.
  - **Unit Dossiers**: Interactive **Campaign Waypoint Itinerary** with completion meter, vertical waypoint rail, live `HERE` indicator, `Track Camera`, and `Play Odyssey` (automatically activating required `navalWar`/`airWar` layers).
  - **Battle Dossiers**: 1-click **Replay Campaign** slow-motion (`1.5 d/s` starting 3 days before outbreak at `3.8×` zoom) plus zero-dead-end cross-links to units, islands, fortifications, air ops, naval routes, and landmarks.
- **Multi-Date Ghost Frontline Comparison (`G`) & Strategic Deltas**: Overlay dashed historical benchmarks (`Dec ’41`, `Peak ’42`, `D-Day ’44`, `V-E ’45`) with live **Then-vs-Now Strategic Deltas** (`Axis Nations`, `USN Carriers`, `Allied Aircraft/yr`, `IJN Atolls`).
- **War-Intensity Combat Heatmap, Chapter Quick-Jump & Interactive Telemetry (`S`)**: 64-bucket combat-intensity waveform, chapter boundary dividers, a 14-chapter **Quick-Jump** popover, and deconflicted, keyboard-navigable turning-point milestone pins embedded directly inside the Timeline scrubber alongside 4 live scrubbable SVG telemetry sparklines.
- **Global Fuzzy Search (`⌘K` / `/`) & Geodesic Range Ruler (`M`)**: Search **420+** indexed atlas entities (battles, units, countries, chapters, islands, forts, landmarks, air/naval ops, and glossary terms) or jump directly to ISO dates/years (`1942-06-04`, `1944-06`, `1945`); measure multi-leg great-circle routes compared against WWII operational combat radii.

### Classroom Presentation & Curriculum Studio
- **Cinematic Documentary Story Mode (`T`)**: Auto-plays all 14 guided WWII chapters in Presentation Mode with theater camera glides, dynamic per-chapter pacing, audio chimes, and a documentary lower-third caption card.
- **Primary Source Quotes & 24-Term Searchable WWII Key Terms Glossary**: Authentic verified primary-source quotes matched 1-to-1 to all 14 chapters (Haile Selassie, Chiang Kai-shek, Churchill, FDR, Nimitz, Zhukov, Eisenhower, MacArthur, Justice Jackson) plus a **24-Term Searchable WWII Key Terms Glossary** across 5 categories (`Doctrine`, `Diplomacy`, `Intel`, `Homefront`, `Post-War`) with live category counts, direct `Jump to Ch. N →` buttons, and automatic `<details>` expansion from Global Search (`⌘K`).
- **44-Question WWII Strategy Quiz (`Q`)**: Balanced Standard & AP History challenges (`[11, 11, 11, 11]` A/B/C/D answer distribution) with deterministic deck shuffling, a mutually exclusive 4-way **Theater Filter** (`All`, `Europe/Med`, `Pacific/Asia`, `Global`), optional **30-second Timed Blitz** countdown, completion-screen **Review Missed Questions** with 1-click `Show on Map`, automatic map framing, streaks, and persisted high scores.
- **Classroom Map Annotation Pins (`A`)**: Drop numbered, color-coded custom pins with inline editable labels directly onto the Canvas (persisted locally and included automatically in PNG slide exports).
- **Teacher Slide Deck (`B`) & Floating Live Presenter Bar**: Save map snapshots (including layers, spotlight, theme & palette), reorder slides up/down, edit teacher talking points inline, export/import validated JSON decks with Replace-vs-Append & Undo Delete, and step smoothly through slides via the compact top-center **Floating Slide Presenter Mini-Bar**.
- **Printable Chapter Handouts, Formula-Safe CSV/MD Exports, Annotated PNG Slides & Offline PWA**:
  - Generate XSS-safe, print-ready **Chapter Study Handouts** (overview, primary source, observation checklist, battles table, discussion prompt, student notes).
  - Export filtered War Diary events to **CWE-1236 formula-safe CSV** or **Markdown tables**.
  - Export high-resolution **Annotated PNG Slides**, copy full **Deep-Link URLs** (with Open Graph & Twitter Card metadata), or install as an offline-capable **PWA** (`public/manifest.json` with deep-link shortcuts & same-origin GET-only Service Worker `public/sw.js`).

### Accessibility, Resilience & Classroom Polish
- **Full Keyboard & Screen-Reader Accessibility**: Ancestor-aware modal focus traps with automatic focus restoration (`useFocusTrap`), mutual modal exclusion & obscured Quiz key suspension, WAI-ARIA TopBar overflow menu (`menuitemcheckbox`, `Arrow`/`Home`/`End`/`Tab` navigation, synchronous modal focus handback), WAI-ARIA sidebar tablist & combobox search, ArrowLeft/Right/Home/End timeline milestone pin navigation, Escape-contained inline Map Pin editor with Edit-button focus restoration, hover/focus-pausing Live War Dispatches (`DispatchToast`), Date Picker focus transfer & restoration, `Escape` exit for Presentation Mode, IME composition & key-repeat guards, accessible labels across every HUD control, Firefox & WebKit brass range sliders, copyable dossier/quote text, CSS + Canvas reduced motion (`[data-reduced-motion="true"]`), and clean `@media print` output.
- **Fault Tolerance & Multi-Viewport Responsive Ergonomics**: `ModalErrorBoundary` isolating every lazy modal chunk without tearing down the map canvas, branch-aware required-layer activation on Search/OOB/Replay/Odyssey jumps, honest PNG/Handout/CSV/Markdown export error handling with guaranteed Blob URL cleanup & accessible `role="alert"` status feedback, iOS Safari `'interrupted'` Web Audio recovery with coalesced `resume()` and mute `suspend()`, dynamic `ResizeObserver` bottom-dock & zero-occlusion sidebar clearance verified across Desktop (`1440×900`, `1280×720`), Compact Laptop (`1024×768`), Portrait Tablet (`768×1024`), and Mobile (`390×844`) viewports with single-sidebar mutual exclusion, crisp `non-scaling-stroke` SVG sparklines, smooth scroll-snap theater presets with 28px fade feathering, and explicit offscreen canvas cleanup on unmount.

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `⌘K` / `Ctrl+K` / `/` | Global Fuzzy Search & Direct Date Jump |
| `Space` | Play / Pause Timeline |
| `←` / `→` | Step Back / Forward 7 Days (`Shift` for 1 Day) |
| `[` / `]` | Previous / Next Guided Lesson Chapter |
| `1`–`9`, `0` | Jump to Theater Camera Preset |
| `+` / `−` / `Home` | Zoom In / Zoom Out / Reset Global View |
| `F` | Toggle Classroom Presentation Mode |
| `T` | Toggle Cinematic Documentary Story Mode |
| `A` | Toggle Classroom Map Annotation Pins |
| `M` | Toggle Great-Circle Distance & WWII Range Ruler |
| `G` | Toggle Multi-Date Ghost Outline Comparison |
| `S` | Toggle Interactive Strategic Telemetry HUD |
| `L` | Loop Active Lesson Chapter |
| `B` | Open Teacher Lesson Bookmarks & Slide Deck |
| `Q` | Launch 44-Question WWII Strategy Quiz |
| `R` | Reset All Map Layers & Filters |
| `Shift+D` | Toggle Live Canvas Performance HUD (FPS / ms / Cache %) |
| `?` | Open Teacher Guide & Shortcuts Modal |
| `Esc` | Close Active Modal / Presenter / Pins / Ruler / Tracking |

## Tech Stack, Security & Testing

- **React 19** + **TypeScript 5.8** (`strict`, `noUnusedLocals`, `noUnusedParameters`) + **Vite 6** + **Tailwind CSS 4**
- **D3 Geo / Zoom / Transition** (`d3-geo`, `d3-zoom`, `d3-selection`, `d3-transition`, `d3-interpolate`)
- **TopoJSON / Natural Earth 50m** (`topojson-client`, `world-atlas`) + 1938 historical borders (`borders1938.json`)
- **Hardened Input, Export & Header Security**: Zero `dangerouslySetInnerHTML`/`innerHTML`/`eval` sinks, `Content-Security-Policy` headers (strict `script-src 'self'` in production preview), same-origin GET-only offline Service Worker (`public/sw.js`), depth & size-guarded prototype-safe JSON storage, C0/DEL control-character stripping, `http:`/`https:` URL serialization allowlist, strict HTML escaping in handouts, UTF-8 BOM + CWE-1236 CSV formula neutralization, and separated `any`/`maskable` SVG + 192/512 PNG PWA icons.
- **34 Zero-Dependency Test Files (373 Tests)**: Node 22 native test runner + `esbuild` (with isolated sequential CPU-time benchmarks) validating historical dataset integrity, projections, search, cross-links, 44-question quiz bank, 24-term glossary & primary sources, annotations, bookmarks, sound engine, handouts, CSV/MD/PNG exports, hotkeys, focus traps, timeline playback, HUD layout, pointer/ARIA accessibility, PWA manifest/Service Worker/CSP, adversarial security fuzzing, and hot-path engine performance benchmarks.

## Getting Started

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173/` in your browser.

### Verification & Production Build

```bash
npm test            # Run all 34 unit, accessibility, security fuzz & benchmark test files
npm run typecheck   # Strict TypeScript validation
npm run build       # Typecheck + optimized multi-chunk production build
npm run preview     # Preview production bundle locally
```
