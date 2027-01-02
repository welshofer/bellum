import { FortificationLine } from '../types/ww2';

export const FORTIFICATIONS: FortificationLine[] = [
  {
    id: 'maginot-main',
    name: 'Maginot Line (Main Fortresses)',
    subtitle: 'French Heavy Concrete Super-Fortifications',
    builtBy: 'france',
    style: 'maginot',
    startDate: '1935-01-01',
    breachedDate: '1940-06-14',
    endDate: '1940-06-25',
    coordinates: [
      [5.55, 49.55], // Longuyon / Montmédy
      [6.15, 49.45], // Thionville / Hackenberg
      [6.85, 49.20], // Boulay / Saint-Avold
      [7.45, 49.05], // Bitche
      [7.92, 49.03], // Schoenenbourg / Haguenau
      [7.80, 48.58], // Strasbourg / Rhine
      [7.58, 48.10], // Colmar / Rhine
      [7.55, 47.60], // Mulhouse / Basel (Swiss Border)
    ],
    description:
      'An immense chain of underground concrete forts, retractable artillery turrets, subterranean railways, and anti-tank obstacles built by France in the 1930s along the German border.',
    classroomNote:
      'Common Myth: "The Maginot Line failed." Actually, it worked exactly as intended—the Germans did NOT attack it head-on! Instead, German Panzers went AROUND its northern end through the hilly Ardennes Forest and Belgium, trapping the French and British armies from behind.',
  },
  {
    id: 'maginot-alpine',
    name: 'Alpine Line (Little Maginot)',
    subtitle: 'French-Italian Mountain Fortifications',
    builtBy: 'france',
    style: 'maginot',
    startDate: '1935-01-01',
    endDate: '1940-06-25',
    coordinates: [
      [6.85, 45.90], // Mont Blanc / Chamonix
      [6.75, 45.25], // Modane
      [6.70, 44.80], // Briançon
      [7.15, 44.30], // Mercantour
      [7.50, 43.78], // Menton (Mediterranean)
    ],
    description:
      'High-altitude Alpine concrete bunkers guarding mountain passes against Fascist Italy. When Mussolini attacked in June 1940, tiny French garrisons easily stopped 300,000 Italian troops cold.',
    classroomNote:
      'Even as France collapsed in the north, the Alpine Line held off Italy’s entire invasion force with almost no ground lost.',
  },
  {
    id: 'siegfried-line',
    name: 'Siegfried Line (Westwall)',
    subtitle: 'German Western Border Defenses (630 km)',
    builtBy: 'germany',
    style: 'siegfried',
    startDate: '1938-05-01',
    breachedDate: '1945-03-07',
    endDate: '1945-03-31',
    coordinates: [
      [6.14, 51.79], // Kleve (Dutch Border)
      [6.18, 51.15], // Venlo / Roermond sector
      [6.16, 50.76], // Aachen / Hürtgen Forest
      [6.41, 50.34], // Eifel / Hallschlag (Dragon's Teeth)
      [6.35, 49.85], // Bitburg / Trier
      [6.75, 49.30], // Saarbrücken
      [7.75, 49.10], // Pirmasens / Karlsruhe
      [7.95, 48.60], // Rhine East Bank
      [7.65, 47.62], // Weil am Rhein (Swiss Border)
    ],
    description:
      'Over 18,000 concrete bunkers, tunnels, and concrete "dragon’s teeth" tank traps built along Germany’s western frontier. It deterred a French invasion in 1939 and later slowed Allied armies to a bloody crawl in the Hürtgen Forest and Aachen in late 1944.',
    classroomNote:
      'Allied soldiers sang "We’re going to hang out the washing on the Siegfried Line" in 1939, yet breaching its dragon’s teeth and pillboxes in autumn 1944–early 1945 took months of brutal combat.',
  },
  {
    id: 'atlantic-wall',
    name: 'The Atlantic Wall',
    subtitle: 'Hitler’s 2,600-Mile Coastal Fortress (Norway to Spain)',
    builtBy: 'germany',
    style: 'atlantic_wall',
    startDate: '1942-03-23',
    breachedDate: '1944-06-06',
    endDate: '1944-09-15',
    coordinates: [
      [5.30, 60.40], // Bergen, Norway
      [5.70, 58.95], // Stavanger
      [8.20, 56.90], // Jutland, Denmark
      [8.40, 55.50], // Esbjerg
      [5.10, 53.15], // Texel, Netherlands
      [4.25, 52.08], // The Hague
      [3.15, 51.30], // Zeebrugge / Ostend
      [1.85, 50.96], // Calais (Heaviest batteries!)
      [1.58, 50.72], // Boulogne
      [1.08, 49.93], // Dieppe
      [0.10, 49.50], // Le Havre
      [-0.68, 49.34], // Normandy (Longues-sur-Mer / Omaha / Utah)
      [-1.62, 49.65], // Cherbourg
      [-2.02, 48.65], // Saint-Malo
      [-4.48, 48.39], // Brest (U-Boat Fortress)
      [-3.37, 47.74], // Lorient
      [-2.21, 47.27], // Saint-Nazaire
      [-1.16, 46.15], // La Rochelle
      [-1.15, 44.65], // Bordeaux coast
      [-1.78, 43.38], // Hendaye (Spanish Border)
    ],
    description:
      'Constructed by forced labor under Organisation Todt and reinforced by Field Marshal Rommel in 1944 with millions of mines, "Rommel’s asparagus" anti-glider poles, steel beach obstacles, and coastal gun casemates.',
    classroomNote:
      'Hitler built the strongest part of the Atlantic Wall at Pas-de-Calais (where the English Channel is narrowest)—and Allied Operation Fortitude tricked him into expecting D-Day there instead of Normandy!',
  },
  {
    id: 'czech-fortifications',
    name: 'Czechoslovak Border Fortifications',
    subtitle: 'Sudetenland Mountain Bunkers (Surrendered at Munich)',
    builtBy: 'allies',
    style: 'field_line',
    startDate: '1936-01-01',
    breachedDate: '1938-10-01',
    milestoneLabel: 'Surrendered at Munich',
    endDate: '1938-10-15',
    coordinates: [
      [12.40, 50.15], // Cheb
      [13.60, 50.62], // Ore Mountains
      [14.80, 50.85], // Liberec
      [16.20, 50.55], // Náchod
      [17.60, 50.05], // Opava / Ostrava
    ],
    description:
      'Modern reinforced concrete mountain fortresses modeled on the Maginot Line protecting Czechoslovakia’s natural mountain perimeter.',
    classroomNote:
      'Hitler’s generals admitted they could not easily break these forts by force—so Britain and France handing over the Sudetenland at Munich gave Germany Czechoslovakia’s defenses without a shot!',
  },
  {
    id: 'mannerheim-line',
    name: 'Mannerheim Line',
    subtitle: 'Finnish Karelian Isthmus Winter War Defense Line',
    builtBy: 'finland',
    style: 'field_line',
    startDate: '1939-11-30',
    breachedDate: '1940-02-11',
    endDate: '1940-03-13',
    coordinates: [
      [28.80, 60.35], // Gulf of Finland
      [29.35, 60.50], // Summa sector
      [29.85, 60.58], // Muolaa / Lake Suvanto
      [30.48, 60.62], // Taipale / Lake Ladoga
    ],
    description:
      'A 135-km defensive belt of concrete pillboxes, trenches, and frozen lakes across the narrow Karelian Isthmus where vastly outnumbered Finnish ski troops held off the Red Army for over two months in -40°C Arctic cold during the Winter War.',
    classroomNote:
      'Although the Soviets eventually broke through in February 1940, Finland’s fierce defense preserved its independence—and misled Hitler into fatally underestimating the Red Army in 1941.',
  },
  {
    id: 'stalin-line',
    name: 'Stalin Line & Molotov Line',
    subtitle: 'Pre-1939 Soviet Western Fortified Regions',
    builtBy: 'ussr',
    style: 'field_line',
    startDate: '1935-01-01',
    breachedDate: '1941-07-10',
    endDate: '1941-09-01',
    coordinates: [
      [28.30, 57.80], // Pskov
      [28.60, 55.50], // Polotsk
      [27.55, 53.90], // Minsk Fortified Region
      [29.30, 51.80], // Mozyr
      [28.65, 50.25], // Korosten / Kiev approach
      [27.80, 48.50], // Mogilev-Podolsky / Dniester
    ],
    description:
      'Bunkers built along the pre-1939 Soviet frontier that Stalin partially dismantled in 1940 to build a new "Molotov Line" farther west in annexed Poland—leaving BOTH lines half-finished when Barbarossa struck!',
    classroomNote:
      'Stalin’s 1939–40 border grab actually left the USSR MORE vulnerable in June 1941 because the old Stalin Line was stripped while the new border forts were incomplete.',
  },
  {
    id: 'metaxas-line',
    name: 'Metaxas Line',
    subtitle: 'Greek Mountain Fortresses on Bulgarian Border',
    builtBy: 'allies',
    style: 'field_line',
    startDate: '1940-10-28',
    breachedDate: '1941-04-09',
    endDate: '1941-04-12',
    coordinates: [
      [22.90, 41.32], // Beles / Rupel Pass
      [23.75, 41.35], // Fort Roupel
      [24.60, 41.28], // Xanthi mountain border
    ],
    description:
      'Tunnel fortresses carved into Greek mountains along the Bulgarian frontier. Greek defenders fought so heroically at Fort Roupel in April 1941 that German troops bypassed them through Yugoslavia instead.',
    classroomNote:
      'Just like the Maginot Line, the Metaxas Line held frontally until German Panzers outflanked it through neighboring Yugoslavia.',
  },
  {
    id: 'gustav-line',
    name: 'Gustav Line (Monte Cassino)',
    subtitle: 'German Mountain Barrier Across Central Italy',
    builtBy: 'germany',
    style: 'field_line',
    startDate: '1943-10-15',
    breachedDate: '1944-05-18',
    endDate: '1944-05-25',
    coordinates: [
      [13.76, 41.22], // Garigliano Mouth (Tyrrhenian)
      [13.82, 41.49], // Monte Cassino Abbey
      [14.15, 41.78], // Apennine Peaks
      [14.54, 42.24], // Sangro / Ortona (Adriatic)
    ],
    description:
      'Anchored on the towering mountain monastery of Monte Cassino, Field Marshal Kesselring’s Gustav Line stalled Allied armies in freezing winter mud for six months despite the amphibious end-run at Anzio.',
    classroomNote:
      'Polish, British, American, French, Canadian, Indian, and New Zealand soldiers all fought together to finally storm Monte Cassino in May 1944, opening the road to Rome.',
  },
  {
    id: 'gothic-line',
    name: 'Gothic Line',
    subtitle: 'Final German Apennine Defense in Northern Italy',
    builtBy: 'germany',
    style: 'field_line',
    startDate: '1944-08-15',
    breachedDate: '1945-04-14',
    endDate: '1945-04-28',
    coordinates: [
      [10.05, 44.08], // Massa / Carrara (Tyrrhenian)
      [10.85, 44.15], // Apennine Ridge
      [11.45, 44.12], // Futa Pass (North of Florence)
      [12.57, 44.06], // Rimini / Pesaro (Adriatic)
    ],
    description:
      'Over 2,300 machine-gun nests and 479 anti-tank gun positions built along the northern Apennines, locking the Italian campaign in stalemate through the winter of 1944–45 until the final spring breakthrough into the Po Valley.',
    classroomNote:
      'Because Italy is mostly steep mountains and narrow rivers, German defenders held off superior Allied armies there for nearly two full years.',
  },
  {
    id: 'el-alamein-line',
    name: 'El Alamein Defense Line (Egypt)',
    subtitle: '40-Mile Bottleneck Between Sea & Qattara Depression',
    builtBy: 'uk',
    style: 'field_line',
    startDate: '1942-07-01',
    breachedDate: '1942-11-04',
    endDate: '1942-11-12',
    coordinates: [
      [28.95, 30.84], // El Alamein (Mediterranean coast)
      [28.92, 30.40], // Ruweisat / Alam el Halfa Ridge
      [28.80, 29.85], // Qattara Depression (impassable salt marsh!)
    ],
    description:
      'The one spot in the Western Desert Rommel could NOT outflank: pinned between the Mediterranean Sea and the impassable Qattara Depression, mined deeply by both sides before Montgomery’s Eighth Army shattered Axis lines in Oct–Nov 1942.',
    classroomNote:
      'Because tanks could not cross the Qattara Depression’s quicksand, El Alamein became a head-on slugfest that Montgomery’s superior supply and artillery won.',
  },
  {
    id: 'burma-ledo-road',
    name: 'The Burma Road (Lashio → Kunming)',
    subtitle: 'Original Mountain Lifeline Carrying Lend-Lease Into China',
    builtBy: 'allies',
    style: 'field_line',
    startDate: '1938-12-01',
    breachedDate: '1942-04-29',
    milestoneLabel: 'Severed by Japan',
    endDate: '1942-04-29',
    coordinates: [
      [97.75, 22.95], // Lashio (Burma railhead)
      [98.07, 24.08], // Wanding / Wanting (China border)
      [100.22, 25.60], // Dali / Mekong Gorge
      [102.71, 25.04], // Kunming, China
    ],
    description:
      'Hand-carved across sheer Yunnan mountain gorges by 200,000 Chinese laborers to funnel weapons and fuel from Rangoon into besieged China until Japanese troops severed the road at Lashio on April 29, 1942.',
    classroomNote:
      'When Japan cut the Burma Road in April 1942, Allied C-47 cargo planes began flying "The Hump" over the Himalayas while engineers carved a new road from Assam, India.',
  },
  {
    id: 'ledo-stilwell-road',
    name: 'The Ledo / Stilwell Road (India → China)',
    subtitle: 'Replacement Jungle-Mountain Supply Highway Opened Jan 1945',
    builtBy: 'allies',
    style: 'field_line',
    startDate: '1943-01-01',
    breachedDate: '1945-01-28',
    milestoneLabel: 'Opened to China',
    endDate: '1945-09-02',
    coordinates: [
      [95.70, 27.30], // Ledo, Assam (India)
      [97.40, 25.38], // Myitkyina (Northern Burma)
      [98.07, 24.08], // Wanding / Wanting (China border)
      [102.71, 25.04], // Kunming, China
    ],
    description:
      'Carved through malaria-ridden Burmese jungles under U.S. General Joseph Stilwell by American (including segregated African-American), Indian, and Chinese engineers; the first truck convoy reached Kunming on January 28, 1945.',
    classroomNote:
      'Keeping China supplied and in the war tied down over 1 million Japanese troops on the Asian mainland.',
  },
  {
    id: 'panther-wotan-line',
    name: 'Panther–Wotan Line (Ostwall / Dnieper Wall)',
    subtitle: 'Hitler’s "Eastern Wall" Along the Dnieper River',
    builtBy: 'germany',
    style: 'siegfried',
    startDate: '1943-08-11',
    breachedDate: '1943-11-06',
    endDate: '1944-02-28',
    coordinates: [
      [28.19, 59.38], // Narva (Gulf of Finland)
      [28.33, 57.82], // Pskov / Lake Peipus
      [30.20, 55.19], // Vitebsk
      [30.97, 52.43], // Gomel / Upper Dnieper
      [30.52, 50.45], // Kiev (Dnieper West Bank)
      [33.42, 49.06], // Kremenchuk
      [35.14, 47.84], // Zaporizhzhia
      [35.37, 46.84], // Melitopol (Sea of Azov)
    ],
    description:
      'Ordered by Hitler after defeat at Kursk, this 1,400-km defensive belt anchored on the massive Dnieper River was meant to freeze the Eastern Front permanently—yet Red Army storm-crossings shattered it across multiple bridgeheads within weeks, liberating Kiev in November 1943!',
    classroomNote:
      'Hitler initially resisted building defensive lines in the East fearing they would sap German offensive spirit—so when the Wehrmacht retreated to the Dnieper in autumn 1943, most Panther–Wotan bunkers existed only on paper!',
  },
  {
    id: 'red-ball-express',
    name: 'The Red Ball Express (Allied Truck Highway)',
    subtitle: 'Nonstop One-Way Logistics Loop: Normandy → Frontlines',
    builtBy: 'allies',
    style: 'field_line',
    startDate: '1944-08-25',
    breachedDate: undefined,
    endDate: '1944-11-16',
    coordinates: [
      [-1.62, 49.64], // Cherbourg Port
      [-1.09, 49.12], // Saint-Lô (Normandy depot)
      [0.09, 48.43],  // Alençon
      [1.49, 48.45],  // Chartres
      [2.13, 48.80],  // Versailles / Paris bypass
      [3.32, 49.38],  // Soissons (Northern branch)
      [4.03, 49.26],  // Reims
      [5.39, 49.16],  // Verdun (Patton's Third Army depot)
    ],
    description:
      'With French railways destroyed by pre-D-Day bombing, nearly 6,000 cargo trucks drove 24/7 along closed one-way loop roads marked with red balls—hauling 412,000 tons of gasoline, rations, and ammunition to keep Allied armored spearheads rolling toward Germany.',
    classroomNote:
      'Roughly 75% of Red Ball Express drivers were African-American soldiers serving in segregated Quartermaster Truck Companies—performing one of the war’s most decisive logistical feats.',
  },
  {
    id: 'persian-corridor',
    name: 'The Persian Corridor (U.S. → USSR Lend-Lease Artery)',
    subtitle: 'Rail & Truck Supply Lifeline Across Iran to the Caspian Sea',
    builtBy: 'allies',
    style: 'field_line',
    startDate: '1941-10-01',
    endDate: '1945-05-08',
    coordinates: [
      [48.27, 30.34], // Abadan / Khorramshahr (Persian Gulf)
      [48.67, 31.32], // Ahvaz
      [49.69, 34.09], // Arak / Zagros Mountains
      [51.39, 35.69], // Tehran
      [53.06, 36.56], // Sari / Trans-Iranian Railway
      [54.07, 36.90], // Bandar-e Shah (Caspian Sea port to USSR!)
    ],
    description:
      'Following the August 1941 Anglo-Soviet securing of Iran, U.S. and British engineers expanded ports, highways, and the Trans-Iranian Railway to move over 4.1 million tons of Studebaker trucks, Bell P-39 fighters, locomotives, and Spam straight into the Soviet Union!',
    classroomNote:
      'Unlike the deadly Arctic Murmansk convoys hunted by U-boats, the Persian Corridor was ice-free and safe from Axis attacks—delivering over a quarter of all U.S. Lend-Lease aid to the USSR!',
  },
  {
    id: 'kokoda-track-line',
    name: 'Kokoda Track & Owen Stanley Defense Line',
    subtitle: 'Mountain Jungle Spine Guarding Port Moresby, Papua',
    builtBy: 'australia',
    style: 'field_line',
    startDate: '1942-07-21',
    endDate: '1942-11-16',
    coordinates: [
      [148.40, -8.67], // Buna / Gona (Japanese north coast landing)
      [147.74, -8.88], // Kokoda Plateau
      [147.73, -8.98], // Isurava Ridge
      [147.55, -9.23], // Imita Ridge (Japan's furthest advance!)
      [147.18, -9.44], // Port Moresby
    ],
    description:
      'A razor-thin mud footpath winding 96 km over 7,000-foot rainforest peaks across Papua. Outnumbered young Australian militia ("Chocos") and veteran AIF troops—assisted by heroic Papuan stretcher-bearers ("Fuzzy Wuzzy Angels")—halted Japan within 30 miles of Port Moresby!',
    classroomNote:
      'Together with Guadalcanal, the Kokoda Track marked the absolute southernmost limit of Imperial Japan’s land advance toward Australia.',
  },
  {
    id: 'singapore-johore-defenses',
    name: 'Fortress Singapore & Johore Strait Defenses',
    subtitle: 'British Coastal Naval Bastion & Malaya Jungle Approaches',
    builtBy: 'uk',
    style: 'atlantic_wall',
    startDate: '1938-02-14',
    breachedDate: '1942-02-08',
    endDate: '1942-02-15',
    coordinates: [
      [103.65, 1.44], // Kranji / Sarimbun (NW Johore Strait)
      [103.77, 1.45], // Woodlands Causeway
      [103.99, 1.38], // Changi Naval Battery
      [103.83, 1.25], // Fort Siloso / Sentosa 15-inch Coast Guns
    ],
    description:
      'Built as the "Gibraltar of the East" with giant 15-inch coastal guns pointing out to sea to protect the Royal Navy’s Far East dockyard—yet left lightly fortified along the narrow northern Johore Strait where Yamashita’s Japanese troops crossed in assault boats in Feb 1942.',
    classroomNote:
      'Mythbuster: Singapore’s big coastal guns COULD actually turn 360° inland—but they mainly had armor-piercing shells built for battleships rather than high-explosive shells needed against jungle infantry!',
  },
  {
    id: 'kursk-defensive-belts',
    name: 'Kursk Deep Defensive Belts (Soviet Bulge)',
    subtitle: 'Six Layered Anti-Tank, Trench & Minefield Belts (~5,000 km)',
    builtBy: 'ussr',
    style: 'field_line',
    startDate: '1943-04-01',
    breachedDate: undefined,
    endDate: '1943-08-23',
    coordinates: [
      [36.35, 52.38], // Ponyri / Northern shoulder
      [35.42, 52.28], // Dmitrovsk / NW flank
      [34.68, 51.85], // Sevsk / Western face
      [34.82, 51.28], // Rylsk / Sudzha
      [35.65, 50.85], // Tomarovka / Oboyan approach
      [36.58, 50.62], // Belgorod / Southern shoulder
      [37.15, 50.95], // Korocha / Prokhorovka flank
    ],
    description:
      'Forewarned of Hitler’s Operation Citadel by Soviet scouts and British Ultra intelligence, 300,000 civilians and Red Army engineers dug over 5,000 km of trenches and laid nearly one million anti-tank and anti-personnel mines up to 100 miles deep around the Kursk salient.',
    classroomNote:
      'Unlike static concrete walls meant to stop enemies at a single border, Kursk’s defense-in-depth belts intentionally absorbed and bled Germany’s Tiger and Panther spearheads before fresh Soviet armored reserves counterattacked!',
  },
  {
    id: 'mareth-line',
    name: 'Mareth Line (Southern Tunisia)',
    subtitle: 'Pre-War French Coastal & Wadi Zigzaou Bunkers',
    builtBy: 'france',
    style: 'field_line',
    startDate: '1938-01-01',
    breachedDate: '1943-03-27',
    milestoneLabel: 'Outflanked (Tebaga Gap)',
    endDate: '1943-04-05',
    coordinates: [
      [10.35, 33.68], // Zarat (Gulf of Gabès coast)
      [10.28, 33.62], // Mareth / Wadi Zigzaou bunkers
      [10.12, 33.54], // Toujane / Matmata Hills
      [9.95, 33.56],  // Matmata desert flank
      [9.75, 33.70],  // Tebaga Gap (left-hook outflanking corridor)
    ],
    description:
      'Built by France in the late 1930s to defend Tunisia from Italian Libya ("Little Maginot of Africa"), Axis forces occupied its concrete pillboxes along Wadi Zigzaou in 1943 until Montgomery’s Eighth Army—spearheaded by the New Zealand Corps and RAF Desert Air Force—outflanked it through the desert Tebaga Gap.',
    classroomNote:
      'French engineers who originally designed the Mareth Line gave Allied commanders its blueprints—yet the decisive breakthrough still came from a daring 150-mile desert "left hook" around the Matmata Hills!',
  },
];

export interface RiverFeature {
  name: string;
  coordinates: [number, number][];
}

export const MAJOR_RIVERS: RiverFeature[] = [
  {
    name: 'Rhine',
    coordinates: [
      [7.60, 47.56], [7.80, 48.58], [8.40, 49.49], [8.25, 50.00],
      [7.59, 50.36], [7.24, 50.58], [6.96, 50.94], [6.77, 51.23],
      [6.15, 51.84], [5.90, 51.98], [4.50, 51.92],
    ],
  },
  {
    name: 'Seine',
    coordinates: [
      [4.72, 47.50], [3.28, 48.35], [2.35, 48.86], [1.48, 49.10],
      [1.10, 49.44], [0.15, 49.45],
    ],
  },
  {
    name: 'Loire',
    coordinates: [
      [3.90, 45.80], [3.16, 46.99], [1.90, 47.90], [0.69, 47.39],
      [-0.55, 47.42], [-2.18, 47.27],
    ],
  },
  {
    name: 'Meuse',
    coordinates: [
      [5.60, 48.20], [5.38, 49.16], [4.95, 49.70], [4.87, 50.46],
      [5.57, 50.63], [5.85, 51.20], [5.15, 51.72],
    ],
  },
  {
    name: 'Elbe',
    coordinates: [
      [14.20, 50.78], [13.74, 51.05], [13.00, 51.56], [11.63, 52.13],
      [11.35, 53.05], [10.00, 53.55], [8.70, 53.88],
    ],
  },
  {
    name: 'Oder',
    coordinates: [
      [18.10, 49.95], [17.03, 51.11], [15.50, 51.95], [14.55, 52.35],
      [14.55, 53.43],
    ],
  },
  {
    name: 'Vistula',
    coordinates: [
      [19.94, 50.06], [21.75, 50.68], [21.01, 52.23], [18.60, 53.01],
      [18.95, 54.35],
    ],
  },
  {
    name: 'Danube',
    coordinates: [
      [9.99, 48.40], [12.10, 49.02], [14.29, 48.31], [16.37, 48.21],
      [17.11, 48.14], [19.04, 47.50], [19.00, 45.80], [20.45, 44.82],
      [22.65, 44.20], [25.00, 43.75], [27.95, 44.50], [29.60, 45.25],
    ],
  },
  {
    name: 'Dnieper',
    coordinates: [
      [32.04, 54.78], [30.34, 53.90], [30.52, 50.45], [32.60, 49.08],
      [35.04, 48.46], [35.15, 47.84], [32.60, 46.63],
    ],
  },
  {
    name: 'Don',
    coordinates: [
      [39.20, 51.67], [40.20, 50.20], [43.50, 49.00], [42.10, 47.60],
      [39.70, 47.22],
    ],
  },
  {
    name: 'Volga',
    coordinates: [
      [37.20, 56.85], [40.90, 57.75], [44.00, 56.33], [49.10, 55.79],
      [48.40, 53.50], [46.00, 51.53], [44.51, 48.71], [48.03, 46.35],
    ],
  },
  {
    name: 'Po',
    coordinates: [
      [7.69, 45.07], [9.20, 45.10], [10.80, 45.05], [12.35, 44.95],
    ],
  },
  {
    name: 'Nile',
    coordinates: [
      [31.23, 30.05], [31.20, 27.18], [32.64, 25.68], [32.89, 24.09], [32.55, 15.60],
    ],
  },
  {
    name: 'Yangtze',
    coordinates: [
      [104.60, 28.75], [106.55, 29.56], [111.30, 30.70], [114.30, 30.58], [118.78, 32.06], [121.50, 31.25],
    ],
  },
  {
    name: 'Yellow River',
    coordinates: [
      [103.80, 36.06], [110.30, 34.60], [113.65, 34.90], [117.00, 36.70], [119.00, 37.75],
    ],
  },
  {
    name: 'Irrawaddy',
    coordinates: [
      [97.40, 25.40], [96.08, 21.96], [95.22, 18.82], [95.40, 16.00],
    ],
  },
];

export interface TerrainZone {
  name: string;
  subtitle: string;
  lon: number;
  lat: number;
  kind: 'mountains' | 'forest' | 'marsh';
}

export const TERRAIN_ZONES: TerrainZone[] = [
  { name: 'THE ALPS', subtitle: 'Natural Barrier', lon: 9.8, lat: 46.4, kind: 'mountains' },
  { name: 'ARDENNES', subtitle: '1940 & 1944 Panzer Route', lon: 5.55, lat: 50.05, kind: 'forest' },
  { name: 'PRIPET MARSHES', subtitle: 'Split Barbarossa', lon: 27.6, lat: 51.7, kind: 'marsh' },
  { name: 'CARPATHIANS', subtitle: 'Eastern Mountain Arc', lon: 24.4, lat: 47.5, kind: 'mountains' },
  { name: 'PYRENEES', subtitle: 'Franco-Spanish Barrier', lon: 0.5, lat: 42.7, kind: 'mountains' },
  { name: 'APENNINES', subtitle: 'Italian Mountain Spine', lon: 12.7, lat: 43.3, kind: 'mountains' },
];

export interface CityMarker {
  name: string;
  lon: number;
  lat: number;
  tier: 1 | 2; // 1 = always visible major capital/city, 2 = visible on zoom
}

export const KEY_CITIES: CityMarker[] = [
  { name: 'London', lon: -0.13, lat: 51.51, tier: 1 },
  { name: 'Paris', lon: 2.35, lat: 48.86, tier: 1 },
  { name: 'Berlin', lon: 13.40, lat: 52.52, tier: 1 },
  { name: 'Moscow', lon: 37.62, lat: 55.76, tier: 1 },
  { name: 'Rome', lon: 12.50, lat: 41.90, tier: 1 },
  { name: 'Warsaw', lon: 21.01, lat: 52.23, tier: 1 },
  { name: 'Leningrad', lon: 30.31, lat: 59.93, tier: 1 },
  { name: 'Stalingrad', lon: 44.51, lat: 48.71, tier: 1 },
  { name: 'Kiev', lon: 30.52, lat: 50.45, tier: 1 },
  { name: 'Vienna', lon: 16.37, lat: 48.21, tier: 1 },
  { name: 'Prague', lon: 14.44, lat: 50.08, tier: 1 },
  { name: 'Madrid', lon: -3.70, lat: 40.42, tier: 1 },
  { name: 'Oslo', lon: 10.75, lat: 59.91, tier: 1 },
  { name: 'Stockholm', lon: 18.07, lat: 59.33, tier: 1 },
  { name: 'Athens', lon: 23.73, lat: 37.98, tier: 1 },
  { name: 'Belgrade', lon: 20.45, lat: 44.82, tier: 1 },
  { name: 'Bucharest', lon: 26.10, lat: 44.43, tier: 1 },
  { name: 'Budapest', lon: 19.04, lat: 47.50, tier: 1 },
  { name: 'Brussels', lon: 4.35, lat: 50.85, tier: 2 },
  { name: 'Amsterdam', lon: 4.90, lat: 52.37, tier: 2 },
  { name: 'Antwerp', lon: 4.40, lat: 51.22, tier: 2 },
  { name: 'Dunkirk', lon: 2.38, lat: 51.03, tier: 2 },
  { name: 'Caen', lon: -0.37, lat: 49.18, tier: 2 },
  { name: 'Cherbourg', lon: -1.62, lat: 49.64, tier: 2 },
  { name: 'Calais', lon: 1.85, lat: 50.95, tier: 2 },
  { name: 'Bastogne', lon: 5.72, lat: 50.00, tier: 2 },
  { name: 'Arnhem', lon: 5.91, lat: 51.98, tier: 2 },
  { name: 'Hamburg', lon: 9.99, lat: 53.55, tier: 2 },
  { name: 'Cologne', lon: 6.96, lat: 50.94, tier: 2 },
  { name: 'Munich', lon: 11.58, lat: 48.14, tier: 2 },
  { name: 'Dresden', lon: 13.74, lat: 51.05, tier: 2 },
  { name: 'Nuremberg', lon: 11.08, lat: 49.45, tier: 2 },
  { name: 'Königsberg', lon: 20.51, lat: 54.71, tier: 2 },
  { name: 'Danzig', lon: 18.65, lat: 54.35, tier: 2 },
  { name: 'Minsk', lon: 27.57, lat: 53.90, tier: 2 },
  { name: 'Smolensk', lon: 32.04, lat: 54.78, tier: 2 },
  { name: 'Kursk', lon: 36.19, lat: 51.73, tier: 2 },
  { name: 'Kharkov', lon: 36.23, lat: 49.99, tier: 2 },
  { name: 'Sevastopol', lon: 33.52, lat: 44.62, tier: 2 },
  { name: 'Murmansk', lon: 33.08, lat: 68.97, tier: 1 },
  { name: 'Narvik', lon: 17.43, lat: 68.44, tier: 2 },
  { name: 'Scapa Flow', lon: -3.05, lat: 58.90, tier: 2 },
  { name: 'Liverpool', lon: -2.99, lat: 53.41, tier: 2 },
  { name: 'Portsmouth', lon: -1.09, lat: 50.80, tier: 2 },
  { name: 'Plymouth', lon: -4.14, lat: 50.37, tier: 2 },
  { name: 'Brest', lon: -4.49, lat: 48.39, tier: 2 },
  { name: 'Vichy', lon: 3.43, lat: 46.13, tier: 2 },
  { name: 'Marseille', lon: 5.37, lat: 43.30, tier: 2 },
  { name: 'Naples', lon: 14.27, lat: 40.85, tier: 2 },
  { name: 'Reykjavik', lon: -21.90, lat: 64.15, tier: 1 },
  { name: 'Gibraltar', lon: -5.35, lat: 36.14, tier: 2 },
  { name: 'Lisbon', lon: -9.14, lat: 38.72, tier: 1 },
  { name: 'Dublin', lon: -6.26, lat: 53.35, tier: 2 },
  { name: 'Helsinki', lon: 24.94, lat: 60.17, tier: 2 },
  { name: 'Copenhagen', lon: 12.57, lat: 55.68, tier: 2 },
  { name: 'Ploiești', lon: 26.02, lat: 44.94, tier: 2 },

  // === GLOBAL WWII STRATEGIC CITIES, BASES & ISLANDS ===
  // Americas (Arsenal of Democracy & Convoy Ports!)
  { name: 'Washington D.C.', lon: -77.04, lat: 38.90, tier: 1 },
  { name: 'New York', lon: -74.01, lat: 40.71, tier: 1 },
  { name: 'Norfolk', lon: -76.29, lat: 36.85, tier: 2 },
  { name: 'Halifax', lon: -63.57, lat: 44.65, tier: 1 },
  { name: 'San Francisco', lon: -122.42, lat: 37.77, tier: 1 },
  { name: 'San Diego', lon: -117.16, lat: 32.72, tier: 2 },
  { name: 'Seattle', lon: -122.33, lat: 47.61, tier: 2 },
  { name: 'Panama Canal', lon: -79.92, lat: 9.08, tier: 2 },
  { name: 'Rio de Janeiro', lon: -43.17, lat: -22.91, tier: 2 },

  // North & East Africa & Middle East
  { name: 'Cairo', lon: 31.24, lat: 30.04, tier: 1 },
  { name: 'El Alamein', lon: 28.95, lat: 30.84, tier: 2 },
  { name: 'Tobruk', lon: 23.96, lat: 32.08, tier: 2 },
  { name: 'Tripoli', lon: 13.19, lat: 32.89, tier: 2 },
  { name: 'Tunis', lon: 10.18, lat: 36.81, tier: 2 },
  { name: 'Algiers', lon: 3.06, lat: 36.75, tier: 2 },
  { name: 'Casablanca', lon: -7.59, lat: 33.57, tier: 2 },
  { name: 'Addis Ababa', lon: 38.75, lat: 9.03, tier: 2 },
  { name: 'Tehran', lon: 51.39, lat: 35.69, tier: 1 },

  // China, Manchuria, Japan, Korea, India, Burma & Southeast Asia
  { name: 'Tokyo', lon: 139.69, lat: 35.69, tier: 1 },
  { name: 'Hiroshima', lon: 132.46, lat: 34.39, tier: 2 },
  { name: 'Nagasaki', lon: 129.87, lat: 32.75, tier: 2 },
  { name: 'Seoul', lon: 126.98, lat: 37.57, tier: 2 },
  { name: 'Mukden (Shenyang)', lon: 123.43, lat: 41.80, tier: 1 },
  { name: 'Harbin', lon: 126.64, lat: 45.75, tier: 2 },
  { name: 'Beijing', lon: 116.41, lat: 39.90, tier: 1 },
  { name: 'Shanghai', lon: 121.47, lat: 31.23, tier: 1 },
  { name: 'Nanjing', lon: 118.80, lat: 32.06, tier: 2 },
  { name: 'Wuhan', lon: 114.30, lat: 30.59, tier: 2 },
  { name: 'Chongqing', lon: 106.55, lat: 29.56, tier: 1 },
  { name: 'Hong Kong', lon: 114.17, lat: 22.32, tier: 2 },
  { name: 'New Delhi', lon: 77.21, lat: 28.61, tier: 1 },
  { name: 'Calcutta', lon: 88.36, lat: 22.57, tier: 2 },
  { name: 'Imphal', lon: 93.94, lat: 24.82, tier: 2 },
  { name: 'Mandalay', lon: 96.09, lat: 21.96, tier: 2 },
  { name: 'Rangoon', lon: 96.17, lat: 16.84, tier: 1 },
  { name: 'Bangkok', lon: 100.50, lat: 13.76, tier: 2 },
  { name: 'Saigon', lon: 106.70, lat: 10.78, tier: 2 },
  { name: 'Singapore', lon: 103.82, lat: 1.35, tier: 1 },
  { name: 'Batavia (Jakarta)', lon: 106.85, lat: -6.21, tier: 2 },
  { name: 'Manila', lon: 120.98, lat: 14.60, tier: 1 },

  // Pacific Island-Hopping Bases & ANZAC
  { name: 'Pearl Harbor', lon: -157.95, lat: 21.35, tier: 1 },
  { name: 'Midway', lon: -177.37, lat: 28.21, tier: 1 },
  { name: 'Wake Is.', lon: 166.65, lat: 19.28, tier: 2 },
  { name: 'Tarawa', lon: 172.98, lat: 1.42, tier: 2 },
  { name: 'Kwajalein', lon: 167.73, lat: 8.72, tier: 2 },
  { name: 'Saipan', lon: 145.75, lat: 15.19, tier: 2 },
  { name: 'Guam', lon: 144.79, lat: 13.44, tier: 2 },
  { name: 'Iwo Jima', lon: 141.31, lat: 24.78, tier: 2 },
  { name: 'Okinawa', lon: 127.80, lat: 26.33, tier: 2 },
  { name: 'Guadalcanal', lon: 160.20, lat: -9.55, tier: 1 },
  { name: 'Rabaul', lon: 152.17, lat: -4.20, tier: 2 },
  { name: 'Port Moresby', lon: 147.18, lat: -9.44, tier: 2 },
  { name: 'Darwin', lon: 130.84, lat: -12.46, tier: 2 },
  { name: 'Sydney', lon: 151.21, lat: -33.87, tier: 1 },
  { name: 'Auckland', lon: 174.76, lat: -36.85, tier: 2 },
  { name: 'Vladivostok', lon: 131.89, lat: 43.12, tier: 2 },
];
