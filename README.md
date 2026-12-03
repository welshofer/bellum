# BELLUM — Global Interactive Atlas of World War II (1931–1946)

An interactive, classroom-ready animated historical map of World War II spanning **September 1, 1931** (the Mukden Incident in Manchuria) through **December 31, 1946** (Divided Germany, Divided Korea, and the dawn of the Cold War).

Built for teachers and students to scrub day-by-day or play smoothly across every major theater of the war at 60 FPS.

## Highlights

- **Global Seamless Projection (`1931–1946`)**: Pre-baked Natural Earth 50m vector geometry rendered via Canvas `Path2D` with offscreen layer caching and seamless horizontal wrapping across the ±180° Pacific International Date Line (San Francisco → Pearl Harbor → Midway → Australia → Japan stays completely unbroken).
- **Consistent Political & Occupation Color Language**: Every nation keeps one consistent base political color across all 15 years; military occupation and frontlines layer cleanly on top with power-specific diagonal hatching (`Germany`, `Imperial Japan`, `USSR`, `Western Allies`, `Italy`, `Vichy France`).
- **Authentic Pre-War & Post-War Borders**: Includes 1938 European borders (East Prussia, Silesia, Pomerania, Polish Corridor & Kresy, Greater Romania), Sudetenland, May 1945–1946 4 Allied Occupation Zones in Germany & Austria, Korea's 38th Parallel, and the Iron Curtain.
- **Every Major Theater & Campaign**:
  - **East Asia & China (1931–1945)**: Mukden Incident & Manchukuo, Marco Polo Bridge, Shanghai/Nanjing/Wuhan, Operation Ichi-Go, and Soviet Operation August Storm.
  - **Europe (1938–1945)**: Anschluss, Munich, Poland (Molotov-Ribbentrop), Blitzkrieg through the Low Countries & France, Maginot Line, Dunkirk, Battle of Britain (Chain Home radar), Operation Barbarossa, Stalingrad, Kursk, UK Bolero/Fortitude build-up, D-Day Normandy (5 beaches & airborne drops), Market Garden, Siegfried Line, Battle of the Bulge, and Berlin.
  - **North Africa & Mediterranean (1940–1945)**: Operation Compass, Rommel's Afrika Korps, El Alamein, Operation Torch pincer, Sicily, Monte Cassino, and Rome.
  - **Southeast Asia, Burma & India (1941–1945)**: Malaya bicycle blitzkrieg, Fall of Singapore, Burma Road, Imphal & Kohima, "The Hump" Himalayan airlift, and Slim's 14th Army liberation of Burma.
  - **Atlantic & Pacific Naval/Air Wars**: U.S. East & West Coast supply/troopship sources (`New York`, `Norfolk`, `Halifax`, `San Francisco`, `San Diego`), Mid-Atlantic U-Boat "Black Pit", *Bismarck*, Arctic & Persian Corridor convoys, *Kido Butai*'s secret northern strike to Pearl Harbor, Doolittle Raid, Midway, Guadalcanal, dual Nimitz & MacArthur island-hopping prongs, expanding/shrinking Japanese Pacific defensive perimeter, B-29 raids, and Hiroshima/Nagasaki.
- **Classroom Teaching Tools**:
  - **14 Guided Classroom Chapters (1931–1946)** with key takeaways, discussion prompts, and auto-camera framing.
  - **10 Quick Theater Camera Presets**: `Global`, `Europe`, `West & UK`, `USA & Atlantic`, `North Africa`, `Eastern Front`, `China / Japan`, `Burma / India`, `Pacific`, `Post-War 45–46`.
  - **Clickable Historical Dossiers** for 60+ countries, military units, battles, fortifications, naval convoys, and air operations.
  - **Presentation Mode (`F`)** and keyboard shortcuts (`Space` Play/Pause, `←`/`→` step ±7 days, `Shift+←`/`→` step ±1 day, `[`/`]` prev/next chapter).

## Tech Stack

- **React 19** + **TypeScript 5.8** + **Vite 6** + **Tailwind CSS 4**
- **D3 Geo / Zoom / Transition** (`d3-geo`, `d3-zoom`, `d3-selection`, `d3-transition`, `d3-interpolate`)
- **TopoJSON / Natural Earth 50m** (`topojson-client`, `world-atlas`) + 1938 historical borders (`borders1938.json`)
- **HTML5 Canvas** multi-layer offscreen caching + `Path2D` rendering engine

## Getting Started

```bash
npm install
npm run dev
```

Open http://127.0.0.1:5173/ in your browser.

### Production Build

```bash
npm run build
npm run preview
```
