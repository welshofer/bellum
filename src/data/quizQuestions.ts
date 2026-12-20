export type QuizDifficulty = 'standard' | 'ap_history';
export type QuizTheaterBucket = 'all' | 'europe' | 'pacific' | 'global';

export interface QuizQuestion {
  id: string;
  difficulty: QuizDifficulty;
  theater: string;
  date: string;
  camera: { center: [number, number]; zoom: number };
  prompt: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
}

export function matchesQuizTheater(q: QuizQuestion, bucket: QuizTheaterBucket): boolean {
  if (bucket === 'all') return true;
  const t = q.theater.toLowerCase();
  if (bucket === 'pacific') {
    return t.includes('pacific') || t.includes('asia') || t.includes('burma') || t.includes('india');
  }
  if (bucket === 'europe') {
    return (
      t.includes('europe') ||
      t.includes('western') ||
      t.includes('eastern') ||
      t.includes('mediterranean') ||
      t.includes('africa') ||
      t.includes('spain')
    );
  }
  // global: Atlantic, Logistics, Intelligence, Post-War, International Law
  return (
    t.includes('atlantic') ||
    t.includes('post-war') ||
    t.includes('global') ||
    t.includes('intelligence') ||
    t.includes('logistics') ||
    t.includes('diplomacy')
  );
}

export const QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    id: 'q-01-mukden',
    difficulty: 'standard',
    theater: 'East Asia',
    date: '1931-09-18',
    camera: { center: [122.0, 41.0], zoom: 2.6 },
    prompt: 'Which 1931 event in northeastern China marked the first major territorial conquest by an Axis power?',
    options: [
      'The Mukden Incident & Japanese invasion of Manchuria',
      'The Marco Polo Bridge Incident near Beijing',
      'The Fall of Singapore',
      'The Soviet invasion of Hokkaido',
    ],
    correctIndex: 0,
    explanation: 'On September 18, 1931, Japan’s Kwantung Army staged an explosion on the South Manchuria Railway and rapidly conquered Manchuria, creating the puppet state Manchukuo.',
  },
  {
    id: 'q-02-munich',
    difficulty: 'standard',
    theater: 'Central Europe',
    date: '1938-10-01',
    camera: { center: [14.0, 50.0], zoom: 4.0 },
    prompt: 'What vital military advantage did Czechoslovakia lose immediately under the October 1938 Munich Agreement?',
    options: [
      'Its Baltic naval fleet',
      'Its fortified mountain border defenses in the Sudetenland',
      'Its oil refineries in Ploiești',
      'Its trans-Siberian railway link',
    ],
    correctIndex: 1,
    explanation: 'Handing the mountainous Sudetenland to Nazi Germany stripped Czechoslovakia of its Maginot-style border fortresses, leaving the rest of the country defenseless by March 1939.',
  },
  {
    id: 'q-03-maginot-bypass',
    difficulty: 'standard',
    theater: 'Western Front',
    date: '1940-05-14',
    camera: { center: [4.2, 49.9], zoom: 5.0 },
    prompt: 'How did German Panzer divisions overcome France’s heavily fortified Maginot Line in May 1940?',
    options: [
      'By demolishing its concrete bunkers with atomic weapons',
      'By landing an amphibious fleet near Marseille',
      'By attacking through the dense Ardennes Forest around its northern end',
      'By tunneling beneath the Swiss Alps',
    ],
    correctIndex: 2,
    explanation: 'Guderian and Rommel pushed Panzers through the wooded Ardennes at Sedan and Dinant—bypassing the Maginot Line entirely and slicing to the English Channel ("The Sickle Cut").',
  },
  {
    id: 'q-04-battle-britain',
    difficulty: 'standard',
    theater: 'Western Europe',
    date: '1940-09-15',
    camera: { center: [-0.5, 51.2], zoom: 4.5 },
    prompt: 'Which defensive technology gave RAF Fighter Command a decisive early-warning edge during the Battle of Britain?',
    options: [
      'Long-range ballistic V-2 rockets',
      'Jet-propelled strategic bombers',
      'Nuclear-powered aircraft carriers',
      'The Chain Home coastal radar network',
    ],
    correctIndex: 3,
    explanation: 'Chain Home radar let the RAF vector scarce Spitfires and Hurricanes directly onto incoming Luftwaffe formations instead of wasting fuel on blind standing patrols.',
  },
  {
    id: 'q-05-barbarossa-geography',
    difficulty: 'ap_history',
    theater: 'Eastern Front',
    date: '1941-07-15',
    camera: { center: [29.0, 52.5], zoom: 3.3 },
    prompt: 'Which major natural terrain barrier physically split German Army Group Center from Army Group South during Operation Barbarossa?',
    options: [
      'The Apennine Spine',
      'The Qattara Depression',
      'The Pyrenees Mountains',
      'The Pripyat Marshes',
    ],
    correctIndex: 3,
    explanation: 'The vast, roadless Pripyat Marshes on the Belarus–Ukraine border forced Germany to divide its 1941 invasion into separated northern and southern avenues.',
  },
  {
    id: 'q-06-pearl-harbor-miss',
    difficulty: 'standard',
    theater: 'Pacific Theater',
    date: '1941-12-07',
    camera: { center: [202.05, 21.35], zoom: 3.6 },
    prompt: 'Although Japan’s Pearl Harbor raid devastated Battleship Row, what crucial American naval assets escaped untouched?',
    options: [
      'British battleships Prince of Wales and Repulse',
      'The entire U.S. Asiatic Fleet in Manila',
      'All U.S. Pacific Fleet aircraft carriers (which were at sea)',
      'U.S. Arctic convoys at Murmansk',
    ],
    correctIndex: 2,
    explanation: 'USS Enterprise, Lexington, and Saratoga were away from Pearl Harbor on December 7—and Japan also left the drydocks and 4.5 million barrels of fuel oil intact.',
  },
  {
    id: 'q-07-midway',
    difficulty: 'standard',
    theater: 'Pacific Theater',
    date: '1942-06-04',
    camera: { center: [182.6, 27.5], zoom: 2.5 },
    prompt: 'What strategic intelligence breakthrough allowed an outnumbered U.S. carrier force to ambush Kido Butai at Midway?',
    options: [
      'Capturing an intact Japanese battleship off Hawaii',
      'Station HYPO breaking the Japanese JN-25 naval code and confirming target "AF"',
      'Aerial reconnaissance satellites over Tokyo Bay',
      'Soviet radar warnings from Vladivostok',
    ],
    correctIndex: 1,
    explanation: 'U.S. cryptanalysts tricked Japan by broadcasting a fake message that Midway’s water plant had failed; Japan’s coded reply confirmed "AF" was Midway.',
  },
  {
    id: 'q-08-el-alamein',
    difficulty: 'ap_history',
    theater: 'North Africa',
    date: '1942-10-23',
    camera: { center: [28.9, 30.3], zoom: 4.5 },
    prompt: 'Why could Erwin Rommel’s Afrika Korps NOT outflank Montgomery’s Eighth Army at El Alamein?',
    options: [
      'The Nile River ran west of El Alamein',
      'The Maginot Line extended into Egypt',
      'The impassable salt marshes and cliffs of the Qattara Depression blocked the southern flank',
      'Heavy Arctic blizzards froze the desert roads',
    ],
    correctIndex: 2,
    explanation: 'Just 40 miles wide between the Mediterranean and the Qattara Depression’s salt quicksand, El Alamein prevented Rommel’s famous desert flanking maneuvers.',
  },
  {
    id: 'q-09-stalingrad-uranus',
    difficulty: 'standard',
    theater: 'Eastern Front',
    date: '1942-11-23',
    camera: { center: [44.2, 48.7], zoom: 4.2 },
    prompt: 'In November 1942, how did Soviet Operation Uranus trap Germany’s entire 6th Army at Stalingrad?',
    options: [
      'By capturing Berlin from the north',
      'By signing an armistice with Finland',
      'By blowing up the Volga River bridges',
      'By launching twin armored pincers through weaker Romanian flanks north and south of the city',
    ],
    correctIndex: 3,
    explanation: 'Zhukov and Vasilevsky struck the overstretched Axis allied flanks outside Stalingrad, snapping a steel ring around 280,000 Axis troops in just four days.',
  },
  {
    id: 'q-10-black-may',
    difficulty: 'ap_history',
    theater: 'Battle of the Atlantic',
    date: '1943-05-24',
    camera: { center: [-28.0, 52.0], zoom: 1.8 },
    prompt: 'Why was May 1943 ("Black May") a prerequisite for the D-Day invasion of Europe a year later?',
    options: [
      'Allied long-range air cover, escort carriers & radar closed the Mid-Atlantic "Black Pit" U-Boat gap',
      'Germany surrendered its entire surface fleet at Scapa Flow',
      'The Panama Canal was widened for Liberty ships',
      'Italy joined the Atlantic convoy escort system',
    ],
    correctIndex: 0,
    explanation: 'After losing 41 U-boats in May 1943 alone, Admiral Dönitz pulled his wolfpacks out of the North Atlantic—allowing millions of U.S. troops and supplies to build up in Britain.',
  },
  {
    id: 'q-11-fortitude',
    difficulty: 'standard',
    theater: 'Western Front',
    date: '1944-06-05',
    camera: { center: [0.5, 50.6], zoom: 5.0 },
    prompt: 'Where did Allied Operation Fortitude’s inflatable "Ghost Army" trick Hitler into expecting the main D-Day invasion?',
    options: [
      'Pas-de-Calais (the narrowest part of the English Channel)',
      'The coast of Norway near Narvik',
      'The French Riviera near Marseille',
      'The island of Sicily',
    ],
    correctIndex: 0,
    explanation: 'Using fake radio traffic, Patton’s phantom FUSAG army in Kent, and dummy tanks, Operation Fortitude pinned down Germany’s 15th Army at Calais for weeks after June 6.',
  },
  {
    id: 'q-12-saipan-b29',
    difficulty: 'ap_history',
    theater: 'Pacific Theater',
    date: '1944-06-15',
    camera: { center: [143.0, 22.0], zoom: 2.3 },
    prompt: 'Why did the June–August 1944 capture of Saipan and Tinian in the Marianas force Japanese Prime Minister Tojo to resign?',
    options: [
      'It cut off Japanese oil from Siberia',
      'It placed Tokyo and Japan’s Home Islands within direct B-29 Superfortress bombing range',
      'It ended the war in Burma immediately',
      'It allowed Soviet troops to cross into Korea',
    ],
    correctIndex: 1,
    explanation: 'Located ~2,360 km south of Tokyo—just inside the B-29’s 2,600 km combat radius—Tinian and Saipan became the launchpad for strategic air raids across Japan.',
  },
  {
    id: 'q-13-imphal-kohima',
    difficulty: 'ap_history',
    theater: 'Burma / India',
    date: '1944-06-22',
    camera: { center: [95.0, 23.0], zoom: 3.4 },
    prompt: 'Which 1944 battles on the mountainous India–Burma border shattered Japan’s attempt to invade British India?',
    options: [
      'Guadalcanal and Tarawa',
      'Shanghai and Wuhan',
      'Imphal and Kohima',
      'Leyte Gulf and Peleliu',
    ],
    correctIndex: 2,
    explanation: 'Resupplied by Allied C-47 airlifts over the jungle hills, Slim’s British-Indian 14th Army inflicted Imperial Japan’s worst land defeat up to that point at Imphal and Kohima.',
  },
  {
    id: 'q-14-bulge-bastogne',
    difficulty: 'standard',
    theater: 'Western Front',
    date: '1944-12-22',
    camera: { center: [5.7, 50.1], zoom: 5.5 },
    prompt: 'During the December 1944 Battle of the Bulge, why was the surrounded Belgian town of Bastogne so strategically critical?',
    options: [
      'It was a major North Sea naval harbor',
      'Seven key Ardennes highway roads converged there, blocking German Panzer fuel supplies',
      'It housed Germany’s main V-2 rocket factory',
      'It sat directly on the Rhine River',
    ],
    correctIndex: 1,
    explanation: 'The 101st Airborne’s famous defense ("NUTS!") denied the Wehrmacht the Ardennes road hub, starving advancing Panzers of fuel before Patton’s Third Army broke the siege.',
  },
  {
    id: 'q-15-august-storm',
    difficulty: 'ap_history',
    theater: 'East Asia',
    date: '1945-08-09',
    camera: { center: [126.0, 42.0], zoom: 2.6 },
    prompt: 'What massive military offensive erupted on August 9, 1945—the very same day the atomic bomb fell on Nagasaki?',
    options: [
      'The Allied landing at Normandy',
      'The Battle of Okinawa',
      'The Battle of Leyte Gulf',
      'The Soviet invasion of Japanese-held Manchuria (Operation August Storm)',
    ],
    correctIndex: 3,
    explanation: 'Honoring Stalin’s Yalta promise 3 months after V-E Day, 1.5 million Red Army troops crushed Japan’s Kwantung Army in Manchuria—ending Tokyo’s last hope of Soviet mediation.',
  },
  {
    id: 'q-16-postwar-korea',
    difficulty: 'standard',
    theater: 'Post-War World',
    date: '1945-08-15',
    camera: { center: [127.5, 38.0], zoom: 3.6 },
    prompt: 'Which line of latitude hastily divided Soviet and U.S. occupation zones on the Korean Peninsula in August 1945?',
    options: [
      'The Equator (0°)',
      'The 38th Parallel North',
      'The Arctic Circle (66.5°N)',
      'The Oder-Neisse Line',
    ],
    correctIndex: 1,
    explanation: 'Originally drawn as a temporary line to accept Japanese surrenders in Korea, the 38th Parallel hardened into the Cold War border between North and South Korea.',
  },
  {
    id: 'q-17-rhineland',
    difficulty: 'standard',
    theater: 'Central Europe',
    date: '1936-03-07',
    camera: { center: [7.0, 50.4], zoom: 4.4 },
    prompt: 'What 1936 gamble saw Hitler march Wehrmacht troops into a demilitarized buffer zone in defiance of the Treaty of Versailles?',
    options: [
      'The Occupation of Iceland',
      'The Invasion of Finland',
      'The Remilitarization of the Rhineland',
      'The Blockade of Gibraltar',
    ],
    correctIndex: 2,
    explanation: 'Hitler ordered German troops to retreat immediately if France resisted—when Britain and France did nothing, Hitler concluded the democracies lacked the will to stop him.',
  },
  {
    id: 'q-18-guernica',
    difficulty: 'ap_history',
    theater: 'Western Europe / Spain',
    date: '1937-04-26',
    camera: { center: [-2.68, 43.32], zoom: 4.8 },
    prompt: 'Why is the April 1937 aerial bombing of Guernica during the Spanish Civil War considered a chilling preview of WWII?',
    options: [
      'It introduced atomic bombs to European warfare',
      'Germany’s Condor Legion tested terror bombing against a civilian town, inspiring Picasso’s anti-war masterpiece',
      'It marked the first Allied amphibious landing in Europe',
      'It destroyed the Spanish Navy in the Atlantic',
    ],
    correctIndex: 1,
    explanation: 'Nazi Germany and Fascist Italy used Spain as a live proving ground for Luftwaffe dive-bombers, tanks, and urban terror-bombing tactics later unleashed on Warsaw and Rotterdam.',
  },
  {
    id: 'q-19-khalkhin-gol',
    difficulty: 'ap_history',
    theater: 'East Asia',
    date: '1939-08-20',
    camera: { center: [118.6, 47.7], zoom: 3.1 },
    prompt: 'How did Georgy Zhukov’s decisive Soviet victory over Japan at Khalkhin Gol (August 1939) reshape global WWII strategy?',
    options: [
      'It brought Australia into the Axis alliance',
      'It forced the USSR to surrender Vladivostok',
      'It ended the Chinese Civil War permanently',
      'It convinced Japan to sign a neutrality pact with Moscow and pivot south toward Southeast Asia & Pearl Harbor',
    ],
    correctIndex: 3,
    explanation: 'Stunned by Soviet armored encirclement tactics, Tokyo abandoned its "Strike North" Siberia plan—allowing Stalin to transfer Siberian divisions west to save Moscow in December 1941!',
  },
  {
    id: 'q-20-molotov-ribbentrop',
    difficulty: 'standard',
    theater: 'Eastern Europe',
    date: '1939-08-23',
    camera: { center: [24.0, 52.5], zoom: 3.2 },
    prompt: 'What secret protocol was hidden inside the August 1939 Nazi–Soviet (Molotov–Ribbentrop) Non-Aggression Pact?',
    options: [
      'A plan to invade the United States together',
      'An alliance to free Czechoslovakia',
      'A secret agreement dividing Poland, the Baltic States, and Bessarabia into German and Soviet spheres',
      'A joint naval blockade of Japan',
    ],
    correctIndex: 2,
    explanation: 'Hitler secured his eastern flank to invade Poland on September 1, while Stalin seized eastern Poland on September 17 and annexed Estonia, Latvia, and Lithuania in 1940.',
  },
  {
    id: 'q-21-lend-lease',
    difficulty: 'standard',
    theater: 'Global Logistics',
    date: '1941-03-11',
    camera: { center: [-45.0, 44.0], zoom: 1.5 },
    prompt: 'How did the U.S. Lend-Lease Act (March 1941) transform the Allied war effort even before Pearl Harbor?',
    options: [
      'It shipped $50+ billion in trucks, planes, food, locomotives, and weapons to Britain, the USSR, and China',
      'It leased Hawaii to the Royal Navy',
      'It banned American factories from making tanks',
      'It forced neutral Sweden into the war',
    ],
    correctIndex: 0,
    explanation: 'Nicknamed the "Arsenal of Democracy," U.S. Lend-Lease supplied over 400,000 Studebaker trucks and millions of tons of aviation fuel & food that gave the Red Army strategic mobility.',
  },
  {
    id: 'q-22-singapore',
    difficulty: 'standard',
    theater: 'Southeast Asia',
    date: '1942-02-15',
    camera: { center: [103.8, 1.4], zoom: 3.5 },
    prompt: 'Why did "Fortress Singapore" collapse in just 7 days to an outnumbered Japanese army in February 1942?',
    options: [
      'Germany bombed Singapore from Greece',
      'A volcanic eruption destroyed the harbor',
      'British defenses anticipated a naval attack from the sea, while Yamashita’s bicycle troops swept overland down Malaya',
      'The British garrison ran out of rifles before the war started',
    ],
    correctIndex: 2,
    explanation: 'More than 80,000 British, Indian, and Australian troops surrendered—Churchill called it "the worst disaster and largest capitulation in British history," shattering European colonial prestige in Asia.',
  },
  {
    id: 'q-23-kursk',
    difficulty: 'ap_history',
    theater: 'Eastern Front',
    date: '1943-07-12',
    camera: { center: [36.2, 51.3], zoom: 4.3 },
    prompt: 'How did the Red Army defeat Germany’s elite Tiger and Panther tanks during the July 1943 Battle of Kursk?',
    options: [
      'Using Ultra & Lucy Ring intelligence to build 100-mile-deep minefields, anti-tank belts, and reserve armored armies',
      'Flooding the entire Ukraine with the Black Sea',
      'Waiting until December snow immobilized German armor',
      'Launching an airborne raid on Munich',
    ],
    correctIndex: 0,
    explanation: 'After Kursk, the Wehrmacht never launched another major strategic offensive on the Eastern Front—handing the initiative permanently to the Soviet Union.',
  },
  {
    id: 'q-24-enigma-bletchley',
    difficulty: 'standard',
    theater: 'Global Intelligence',
    date: '1943-05-01',
    camera: { center: [-0.74, 52.0], zoom: 4.6 },
    prompt: 'What breakthrough achieved by Polish mathematicians and Alan Turing’s team at Bletchley Park gave the Allies "Ultra" intelligence?',
    options: [
      'Capturing Tokyo’s diplomatic headquarters',
      'Inventing underwater fiber-optic cables',
      'Building the first supersonic spy jet',
      'Breaking Germany’s supposedly unbreakable Enigma cipher machine codes',
    ],
    correctIndex: 3,
    explanation: 'Building on pre-war Polish breakthroughs (Marian Rejewski), Bletchley Park’s electromechanical Bombes decrypted German U-boat and Wehrmacht messages—helping win the Atlantic, El Alamein, and D-Day.',
  },
  {
    id: 'q-25-red-ball-express',
    difficulty: 'ap_history',
    theater: 'Western Front / Logistics',
    date: '1944-09-05',
    camera: { center: [1.5, 48.6], zoom: 4.6 },
    prompt: 'What was the "Red Ball Express" that kept Patton’s and Hodges’s armies moving across France in autumn 1944?',
    options: [
      'A high-speed German railway across the Alps',
      'A round-the-clock Allied one-way truck highway (~75% African-American drivers) hauling 12,500 tons of fuel & ammo daily',
      'A British submarine supply line to Norway',
      'A Soviet river barge convoy on the Volga',
    ],
    correctIndex: 1,
    explanation: 'With French railways bombed to rubble, nearly 6,000 Red Ball Express trucks drove nonstop day and night from Normandy beaches to the German frontier—proving that logistics wins wars.',
  },
  {
    id: 'q-26-tuskegee',
    difficulty: 'standard',
    theater: 'Mediterranean',
    date: '1945-03-24',
    camera: { center: [15.1, 41.9], zoom: 4.0 },
    prompt: 'What long-term domestic impact did the combat record of the African-American Tuskegee Airmen ("Red Tails") help accelerate?',
    options: [
      'The immediate repeal of the Lend-Lease Act',
      'The creation of the Maginot Line',
      'The relocation of NATO headquarters to Italy',
      'President Truman’s 1948 Executive Order 9981 desegregating the U.S. Armed Forces',
    ],
    correctIndex: 3,
    explanation: 'Fighting for the "Double V" (Victory over Fascism abroad and Victory over racism at home), the 332nd Fighter Group’s stellar bomber-escort record helped dismantle military segregation.',
  },
  {
    id: 'q-27-nuremberg',
    difficulty: 'standard',
    theater: 'Post-War Diplomacy',
    date: '1945-11-20',
    camera: { center: [11.08, 49.45], zoom: 4.6 },
    prompt: 'What historic legal precedent did the 1945–1946 Nuremberg Trials establish after the horrors of the Holocaust?',
    options: [
      'National leaders cannot claim "just following orders" to escape prosecution for War Crimes and Crimes Against Humanity',
      'All defeated generals receive automatic diplomatic immunity',
      'Only neutral countries may hold military courts',
      'Treaties signed during wartime have no legal force',
    ],
    correctIndex: 0,
    explanation: 'By prosecuting top Nazi leaders for aggressive war and genocide, the Nuremberg Principles laid the legal foundation for modern international human rights law.',
  },
  {
    id: 'q-28-un-decolonization',
    difficulty: 'ap_history',
    theater: 'Post-War Global',
    date: '1945-10-24',
    camera: { center: [80.0, 20.0], zoom: 1.4 },
    prompt: 'Alongside founding the United Nations (1945), what sweeping global transformation accelerated across Asia and Africa right after WWII?',
    options: [
      'European colonial empires weakened rapidly, igniting independence movements from India and Indonesia to Vietnam and the Philippines',
      'Britain and France doubled the size of their colonial empires',
      'The League of Nations moved to Berlin',
      'Global maritime trade permanently ceased',
    ],
    correctIndex: 0,
    explanation: 'Bankrupted by total war and challenged by nationalist movements that fought for freedom, European empires dismantled rapidly—reshaping the modern world map within two decades.',
  },
];
