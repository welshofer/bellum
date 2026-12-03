# BELLUM — Global Interactive Atlas of World War II (1931–1946)

An interactive, classroom-ready animated historical map of World War II spanning **September 1, 1931** (the Mukden Incident in Manchuria) through **December 31, 1946** (Divided Germany, Divided Korea, and the dawn of the Cold War).

Built for teachers and students to scrub day-by-day or play smoothly across every major theater of the war at 60 FPS.

## Highlights

- **Global Seamless Projection & Cinema-Grade 60 FPS Engine (`1931–1946`)**: World-space cached Natural Earth 50m vector base atlas (`4096×2520`) with continuous sub-day Catmull-Rom spline frontlines (52-vertex arc-length resampled with minimum-energy twist-free alignment), curved spline unit trajectories with wake trails and directional headings, damped zero-overlap spring label solver, and seamless ±180° Pacific Date Line wrapping.
- **Consistent Political & Occupation Color Language**: Every nation keeps one consistent base political color across all 15 years; military occupation and frontlines layer cleanly on top with power-specific diagonal hatching (`Germany`, `Imperial Japan`, `USSR`, `Western Allies`, `Italy`, `Vichy France`).
- **Authentic Historical Borders & Campaigns**: Dissolved post-WWII internal borders (`British India`, `USSR`, `Yugoslavia`, pre-1939 `Czechoslovakia`, pre-Aug 1945 unified `Korea`), authentic 1938 European borders (East Prussia, Silesia, Polish Corridor/Kresy, Finnish Karelia), Japanese South Sakhalin (`Karafuto`) & Kurils, Northern Transylvania, 18 island-by-island Pacific control nodes (`Wake`, `Guam`, `Bataan`, `Midway`, `Attu`, `Guadalcanal`, `Tarawa`, `Saipan`, `Peleliu`, `Leyte`, `Iwo Jima`, `Okinawa`), Winter/Continuation Wars, East African Campaign, Vichy Syria/Madagascar, Free French Equatorial Africa, Warsaw Uprising, Yugoslav Partisans, 4 Allied Occupation Zones, Korea's 38th Parallel, and the Iron Curtain.
- **Shaded Topographic Relief, Dynamic Winter Snow & Tactical Zoom**: Baked terrain barriers (`Alps`, `Carpathians`, `Caucasus`, `Urals`, `Himalayas / The Hump`, `Ardennes`, `Pripyat Marshes`, `Qattara Depression`, `Sahara`), dynamic Northern Hemisphere winter frost veil (Nov–Mar: Finland, Moscow, Stalingrad, Ardennes), and zoom-in tactical landmarks (`Pegasus Bridge`, `Pointe du Hoc`, `Bastogne`, `Celles`, `Remagen`, `Mamayev Kurgan`, `Battleship Row`, `Mt. Suribachi`).
- **Classroom Teaching Power Tools**:
  - **Interactive Unit Journey Trails**: Click any unit (including *USS Enterprise CV-6* or *1st Infantry "Big Red One"*) to display its complete 1931–1946 glowing route with dated milestone pins.
  - **Live Strategic Telemetry HUD (`Stats`)**: Timeline-synced `Pacific Fleet Carriers (USN vs. IJN)`, `Atlantic Shipping Built vs. Sunk`, `Annual Warplane Output`, and toggleable cumulative human toll.
  - **Ghost Axis Peak Comparison (`Peak ’42`)**: Overlay dashed Nov 18, 1942 maximum Axis extent outlines over any later date.
  - **Shareable URL Deep-Links (`Link` button)**: Direct links (`?date=1944-06-06&cam=west-uk&peak=1&stats=1`) for lesson slides and Google Classroom.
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
