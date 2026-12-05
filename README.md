# BELLUM — Global Interactive Atlas of World War II (1931–1946)

An interactive, classroom-ready animated historical atlas of World War II spanning **September 1, 1931** (the Mukden Incident in Manchuria) through **December 31, 1946** (Divided Germany, Divided Korea, Nuremberg/Tokyo Tribunals, Decolonization, and the dawn of the Cold War).

Engineered for teachers, students, and history enthusiasts to scrub day-by-day or play smoothly across every theater on Earth at locked 60 FPS with zero external runtime dependencies.

## Highlights & Capabilities

### High-Performance Cartographic Engine (`1931–1946`)
- **Seamless 60 FPS Global Canvas Pipeline**: World-space cached Natural Earth 50m vector base atlas (`4096×2520`), viewport-cached ocean bathymetry & 3-tier continental shelf halos, per-day/camera cached Catmull-Rom spline frontlines (52-vertex arc-length resampled with minimum-energy alignment), cached text measurement, RAF auto-pause on hidden tabs, and unbroken ±180° Pacific Date Line wrapping.
- **Modular Rendering Architecture**: Pure projection/geodesic math (`src/map/projection.ts`), pre-baked vector geometry (`src/map/bakedAtlas.ts`), world-base renderer (`src/map/drawWorldBase.ts`), NATO military unit badge renderer (`src/map/drawUnitBadge.ts`), and great-circle ruler renderer (`src/map/drawRuler.ts`).
- **Consistent Political & Occupation Color Language + Okabe-Ito Colorblind-Safe Mode**: Every nation retains one sovereign base color across all 15 years while military occupation overlays cleanly with power-specific diagonal hatching (`Germany`, `Imperial Japan`, `USSR`, `Western Allies`, `Italy`, `Vichy France`). Switch anytime to the **Colorblind-Safe** palette or **Reduced Motion** mode in the Layers panel.
- **Authentic Historical Borders & Seasonal Atmosphere**: Dissolved post-WWII borders (`British India`, `USSR`, `Yugoslavia`, `Czechoslovakia`, unified pre-1945 `Korea`), 1938 European borders (East Prussia, Silesia, Polish Kresy, Finnish Karelia), Japanese `Karafuto` & Kurils, Northern Transylvania, 22 Pacific island-by-island control nodes (`Pearl Harbor`, `Midway`, `Wake`, `Attu`, `Guam`, `Saipan/Tinian`, `Truk`, `Ulithi`, `Palembang`, `Bataan`, `Singapore`, `Rabaul`, `Guadalcanal`, `Tarawa`, `Kwajalein`, `Peleliu`, `Leyte`, `Iwo Jima`, `Okinawa`, `Bikini Atoll`), 31 zoom-in tactical battlefield landmarks, shaded mountain/marsh/desert relief, and dynamic Northern Hemisphere winter snow (Nov–Mar).

### Discovery, Analysis & Classroom Power Tools
- **Global Fuzzy Search & Direct Date Jump (`⌘K` or `/`)**: Instantly search 200+ battles, military units, commanders, countries, chapters, naval/air ops, fortifications, Pacific atolls, and tactical landmarks—or jump straight to any ISO date or wartime year (`1942-06-04`, `1944-06`, `1945`).
- **Clickable Cross-Linked Dossiers & Unit Camera Tracking**: Click any country, unit, battle, fortification, naval convoy, air raid, Pacific island, or zoom-in tactical landmark to inspect its dossier with automatic geodesic/temporal cross-links. Track any unit live (`Track Unit Camera` / `Play Odyssey`) along its glowing multi-year route with dated milestones.
- **Multi-Date Ghost Frontline Comparison (`G`)**: Overlay dashed historical benchmark outlines (`Dec ’41`, `Peak ’42`, `D-Day ’44`, `V-E ’45`) over any date to visually demonstrate territorial expansion and collapse.
- **Interactive Telemetry Sparklines (`S`)**: Live 1931–1946 dual-series SVG charts (`Pacific Carriers`, `Atlantic Shipping Built vs. Sunk`, `Annual Aircraft Production`, `Cumulative Human Toll`) with click/drag scrubbing and inflection quick-jumps.
- **Great-Circle Distance & WWII Range Ruler (`M`)**: Click multi-leg routes across the globe to measure geodesic km / mi / nmi and compare directly against operational combat radii (`Panzer IV`, `Spitfire`, `P-51D Mustang`, `B-17`, `B-29 Superfortress`, `Type VII U-Boat`).
- **Tactical Overview Minimap, Latitude-Accurate Scale Bar & Live Lat/Lon Readout**: Click/drag the collapsible minimap to navigate the globe while tracking exact scale and cursor coordinates.
- **Interactive Classroom WWII Strategy Quiz (`Q`)**: 16 Standard and AP History questions spanning 1931–1946 that automatically frame the live map onto each question's theater and date, with streaks, rank assessment, and best-score persistence.
- **Teacher Lesson Slide Deck (`B`), Annotated PNG Export & Full Deep-Link URLs**: Capture camera/date/overlay bookmarks into a steppable slide deck with validated JSON export/import, export high-resolution annotated PNG slides with cartouche & legend, or copy full share URLs (`?date=&lon=&lat=&z=&ghost=&stats=&palette=&entity=`).
- **War Diary Events Tab, Live Dispatch Ticker & Classroom-Safe Audio**: Filterable chronological Events index, live turning-point dispatch toasts during playback, Timeline Quick-Date Picker + Loop Active Chapter (`L`), First-Time Quick-Start Tour, optional muted-by-default Web Audio war-room cues, and a `Shift+D` Live Canvas Performance HUD.

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `⌘K` / `Ctrl+K` / `/` | Global Fuzzy Search & Direct Date Jump |
| `Space` | Play / Pause Timeline |
| `←` / `→` | Step Back / Forward 7 Days (`Shift` for 1 Day) |
| `[` / `]` | Previous / Next Guided Lesson Chapter |
| `1`–`9`, `0` | Jump to Theater Camera Preset |
| `F` | Toggle Classroom Presentation Mode |
| `G` | Toggle Multi-Date Ghost Outline Comparison |
| `S` | Toggle Interactive Strategic Telemetry HUD |
| `M` | Toggle Great-Circle Distance & WWII Range Ruler |
| `L` | Loop Active Lesson Chapter |
| `B` | Open Teacher Lesson Bookmarks & Slide Deck |
| `Q` | Launch Classroom WWII Strategy Quiz Mode |
| `Shift+D` | Toggle Live Canvas Performance HUD (FPS / ms / Cache %) |
| `?` | Open Teacher Guide & Shortcuts Modal |
| `Esc` | Close Active Modal / Ruler / Tracking / Selection |

## Tech Stack & Architecture

- **React 19** + **TypeScript 5.8** (`strict`, `noUnusedLocals`, `noUnusedParameters`) + **Vite 6** + **Tailwind CSS 4**
- **D3 Geo / Zoom / Transition** (`d3-geo`, `d3-zoom`, `d3-selection`, `d3-transition`, `d3-interpolate`)
- **TopoJSON / Natural Earth 50m** (`topojson-client`, `world-atlas`) + 1938 historical borders (`borders1938.json`)
- **Chunked Production Bundles**: Split across cached vendor, vector atlas, historical dataset, and app chunks with zero size warnings.
- **Zero-Dependency Test Suite**: Node 22 native test runner + `esbuild` validating historical dataset integrity, projection & geodesics, search index, entity cross-links, range ruler, bookmarks schema, quiz bank, sound engine, prototype-pollution-safe storage, and URL deep-link sanitization.

## Getting Started

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173/` in your browser.

### Verification & Production Build

```bash
npm test            # Run all unit & dataset integrity test suites
npm run typecheck   # Strict TypeScript validation
npm run build       # Typecheck + optimized multi-chunk production build
npm run preview     # Preview production bundle locally
```
