export interface PrimarySourceQuote {
  chapterId: string;
  quote: string;
  speaker: string;
  role: string;
  date: string;
  source: string;
}

export interface GlossaryEntry {
  term: string;
  category: 'doctrine' | 'diplomacy' | 'intelligence' | 'homefront' | 'postwar';
  chapterId: string;
  definition: string;
}

export const CHAPTER_PRIMARY_SOURCES: Record<string, PrimarySourceQuote> = {
  'ch-01-manchuria': {
    chapterId: 'ch-01-manchuria',
    quote: 'It is us today. It will be you tomorrow.',
    speaker: 'Emperor Haile Selassie I',
    role: 'Emperor of Ethiopia',
    date: 'June 30, 1936',
    source: 'Address to the League of Nations, Geneva',
  },
  'ch-02-china-1937': {
    chapterId: 'ch-02-china-1937',
    quote: 'Once war begins, there is no distinction between north and south, old or young—everyone bears the responsibility to defend the land and resist to the end.',
    speaker: 'Generalissimo Chiang Kai-shek',
    role: 'Leader of the Republic of China',
    date: 'July 17, 1937',
    source: 'Lushan Declaration after Marco Polo Bridge',
  },
  'ch-03-poland': {
    chapterId: 'ch-03-poland',
    quote: 'I have to tell you now that no such undertaking has been received, and that consequently this country is at war with Germany.',
    speaker: 'Neville Chamberlain',
    role: 'Prime Minister of the United Kingdom',
    date: 'September 3, 1939',
    source: 'BBC Radio Broadcast from 10 Downing Street',
  },
  'ch-04-blitzkrieg-britain': {
    chapterId: 'ch-04-blitzkrieg-britain',
    quote: 'We shall fight on the beaches, we shall fight on the landing grounds, we shall fight in the fields and in the streets, we shall fight in the hills; we shall never surrender.',
    speaker: 'Winston S. Churchill',
    role: 'Prime Minister of the United Kingdom',
    date: 'June 4, 1940',
    source: 'House of Commons after Dunkirk',
  },
  'ch-05-north-africa-barbarossa': {
    chapterId: 'ch-05-north-africa-barbarossa',
    quote: 'We must be the great arsenal of democracy. For us this is an emergency as serious as war itself.',
    speaker: 'Franklin D. Roosevelt',
    role: 'President of the United States',
    date: 'December 29, 1940',
    source: 'Fireside Chat on National Security',
  },
  'ch-06-pearl-harbor-singapore': {
    chapterId: 'ch-06-pearl-harbor-singapore',
    quote: 'Yesterday, December 7, 1941—a date which will live in infamy—the United States of America was suddenly and deliberately attacked by naval and air forces of the Empire of Japan.',
    speaker: 'Franklin D. Roosevelt',
    role: 'President of the United States',
    date: 'December 8, 1941',
    source: 'Joint Session of the U.S. Congress',
  },
  'ch-07-midway-guadalcanal': {
    chapterId: 'ch-07-midway-guadalcanal',
    quote: 'Pearl Harbor has now been partially avenged. Vengeance will not be complete until Japanese sea power is reduced to impotence.',
    speaker: 'Adm. Chester W. Nimitz',
    role: 'Commander-in-Chief, U.S. Pacific Fleet',
    date: 'June 6, 1942',
    source: 'CINCPAC Communiqué following the Battle of Midway',
  },
  'ch-08-alamein-stalingrad-torch': {
    chapterId: 'ch-08-alamein-stalingrad-torch',
    quote: 'Now this is not the end. It is not even the beginning of the end. But it is, perhaps, the end of the beginning.',
    speaker: 'Winston S. Churchill',
    role: 'Prime Minister of the United Kingdom',
    date: 'November 10, 1942',
    source: 'Mansion House Speech after El Alamein',
  },
  'ch-09-kursk-italy-tarawa': {
    chapterId: 'ch-09-kursk-italy-tarawa',
    quote: 'We came here with hope and determination. We leave here, friends in fact, in spirit and in purpose.',
    speaker: 'Franklin D. Roosevelt, Joseph Stalin & Winston S. Churchill',
    role: 'Leaders of the Allied "Big Three"',
    date: 'December 1, 1943',
    source: 'Declaration of the Three Powers (Tehran Conference)',
  },
  'ch-10-imphal-saipan-dday': {
    chapterId: 'ch-10-imphal-saipan-dday',
    quote: 'The eyes of the world are upon you. The hopes and prayers of liberty-loving people everywhere march with you.',
    speaker: 'Gen. Dwight D. Eisenhower',
    role: 'Supreme Commander, Allied Expeditionary Force',
    date: 'June 6, 1944',
    source: 'Order of the Day for Operation Overlord (D-Day)',
  },
  'ch-11-leyte-bulge': {
    chapterId: 'ch-11-leyte-bulge',
    quote: 'People of the Philippines: I have returned. By the grace of Almighty God our forces stand again on Philippine soil.',
    speaker: 'Gen. Douglas MacArthur',
    role: 'Commander, Southwest Pacific Area',
    date: 'October 20, 1944',
    source: 'Radio Broadcast from Red Beach, Leyte',
  },
  'ch-12-iwo-okinawa-berlin': {
    chapterId: 'ch-12-iwo-okinawa-berlin',
    quote: 'Among the men who fought on Iwo Jima, uncommon valor was a common virtue.',
    speaker: 'Fleet Adm. Chester W. Nimitz',
    role: 'Commander-in-Chief, U.S. Pacific Fleet',
    date: 'March 16, 1945',
    source: 'Official Fleet Communiqué on Iwo Jima',
  },
  'ch-13-atomic-manchuria-vj': {
    chapterId: 'ch-13-atomic-manchuria-vj',
    quote: 'Let us pray that peace be now restored to the world, and that God will preserve it always. These proceedings are closed.',
    speaker: 'Gen. Douglas MacArthur',
    role: 'Supreme Commander for the Allied Powers',
    date: 'September 2, 1945',
    source: 'Japanese Surrender Ceremony aboard USS Missouri, Tokyo Bay',
  },
  'ch-14-postwar-global': {
    chapterId: 'ch-14-postwar-global',
    quote: 'That four great nations, flushed with victory and stung with injury, stay the hand of vengeance and voluntarily submit their captive enemies to the judgment of the law is one of the most significant tributes that Power has ever paid to Reason.',
    speaker: 'Justice Robert H. Jackson',
    role: 'Chief U.S. Prosecutor, International Military Tribunal',
    date: 'November 21, 1945',
    source: 'Opening Statement at the Nuremberg Trials',
  },
};

export function getPrimarySourceForChapter(chapterId: string): PrimarySourceQuote | null {
  return CHAPTER_PRIMARY_SOURCES[chapterId] ?? null;
}

export const WWII_GLOSSARY: GlossaryEntry[] = [
  {
    term: 'Blitzkrieg',
    category: 'doctrine',
    chapterId: 'ch-04-blitzkrieg-britain',
    definition: 'German "Lightning War" combining radio-linked Panzer tank thrusts, motorized infantry, and Stuka close-air support to pierce and encircle enemy armies before they can react.',
  },
  {
    term: 'Appeasement',
    category: 'diplomacy',
    chapterId: 'ch-02-china-1937',
    definition: '1930s British and French policy of granting territorial concessions (like Czechoslovakia’s Sudetenland at Munich in 1938) hoping to avoid another world war.',
  },
  {
    term: 'Lend-Lease',
    category: 'homefront',
    chapterId: 'ch-05-north-africa-barbarossa',
    definition: '1941 U.S. program supplying over $50 billion in ships, trucks, planes, food, and weapons to Britain, the USSR, China, and Free France—making America the "Arsenal of Democracy."',
  },
  {
    term: 'Enigma / Ultra',
    category: 'intelligence',
    chapterId: 'ch-08-alamein-stalingrad-torch',
    definition: 'Allied codebreaking intelligence produced at Bletchley Park (building on pre-war Polish breakthroughs) by decrypting Germany’s Enigma cipher machine.',
  },
  {
    term: 'Kessel (Cauldron)',
    category: 'doctrine',
    chapterId: 'ch-08-alamein-stalingrad-torch',
    definition: 'A double-pincer military encirclement trapping entire armies inside a shrinking pocket—used by Germany at Kiev (1941) and turned against Germany at Stalingrad (1942) and Falaise (1944).',
  },
  {
    term: 'Island Hopping (Leapfrogging)',
    category: 'doctrine',
    chapterId: 'ch-09-kursk-italy-tarawa',
    definition: 'Allied Pacific strategy of capturing strategic airstrip islands while bypassing heavily fortified Japanese garrisons like Rabaul and Truk to wither without supplies.',
  },
  {
    term: 'Vichy France',
    category: 'diplomacy',
    chapterId: 'ch-04-blitzkrieg-britain',
    definition: 'Collaborationist French regime led by Marshal Philippe Pétain (1940–1944) governing southern France and overseas colonies after France’s surrender to Nazi Germany.',
  },
  {
    term: 'Double V Campaign',
    category: 'homefront',
    chapterId: 'ch-09-kursk-italy-tarawa',
    definition: 'African-American civil rights campaign calling for "Victory over Fascism abroad, and Victory over racial discrimination at home"—exemplified by the Tuskegee Airmen.',
  },
  {
    term: 'Kamikaze ("Divine Wind")',
    category: 'doctrine',
    chapterId: 'ch-11-leyte-bulge',
    definition: 'Desperate Imperial Japanese Special Attack Corps suicide air strikes against Allied warships starting at Leyte Gulf (Oct 1944) and peaking at Okinawa (1945).',
  },
  {
    term: 'Nuremberg Principles',
    category: 'postwar',
    chapterId: 'ch-14-postwar-global',
    definition: 'Landmark 1945–1946 international law standards holding leaders individually accountable for War Crimes and Crimes Against Humanity—rejecting "just following orders."',
  },
  {
    term: 'Iron Curtain',
    category: 'postwar',
    chapterId: 'ch-14-postwar-global',
    definition: 'Term popularized by Winston Churchill (March 1946) describing the ideological and military divide separating Soviet-controlled Eastern Europe from Western democracies.',
  },
  {
    term: 'Total War',
    category: 'homefront',
    chapterId: 'ch-06-pearl-harbor-singapore',
    definition: 'Complete mobilization of a nation’s factories, science, agriculture, civilian workforce, and propaganda toward military victory—blurring the line between battlefield and home front.',
  },
  {
    term: 'The Holocaust (Shoah)',
    category: 'postwar',
    chapterId: 'ch-12-iwo-okinawa-berlin',
    definition: 'Nazi Germany’s systematic, state-sponsored genocide murdering six million European Jews alongside millions of Roma, Soviet POWs, disabled people, Poles, and political prisoners.',
  },
  {
    term: 'Atlantic Charter',
    category: 'diplomacy',
    chapterId: 'ch-05-north-africa-barbarossa',
    definition: 'August 1941 joint declaration by Roosevelt and Churchill aboard HMS Prince of Wales defining Allied post-war goals: self-determination, free seas, economic cooperation, and no territorial aggrandizement.',
  },
  {
    term: 'Unconditional Surrender',
    category: 'diplomacy',
    chapterId: 'ch-08-alamein-stalingrad-torch',
    definition: 'Policy announced by Roosevelt and Churchill at the January 1943 Casablanca Conference requiring Axis powers to capitulate without negotiated terms to prevent a repeat of 1918’s "stab-in-the-back" myth.',
  },
  {
    term: 'Potsdam Declaration',
    category: 'diplomacy',
    chapterId: 'ch-13-atomic-manchuria-vj',
    definition: 'July 26, 1945 ultimatum issued by the U.S., UK, and China (later joined by the USSR on Aug 8) demanding the unconditional surrender of all Japanese armed forces or facing "prompt and utter destruction."',
  },
  {
    term: 'Manhattan Project',
    category: 'homefront',
    chapterId: 'ch-13-atomic-manchuria-vj',
    definition: 'Top-secret Allied wartime scientific program led by Gen. Leslie Groves and J. Robert Oppenheimer across Los Alamos, Oak Ridge, and Hanford that developed the first nuclear weapons.',
  },
  {
    term: 'Magic / JN-25',
    category: 'intelligence',
    chapterId: 'ch-07-midway-guadalcanal',
    definition: 'Allied cryptanalysis breakthroughs cracking Japan’s Purple diplomatic cipher (Magic) and JN-25 naval fleet code—enabling the decisive U.S. ambush at the Battle of Midway.',
  },
  {
    term: 'Chain Home Radar',
    category: 'intelligence',
    chapterId: 'ch-04-blitzkrieg-britain',
    definition: 'Britain’s pioneering coastal early-warning radar network integrated with the Dowding fighter-control system, allowing RAF Spitfires and Hurricanes to intercept Luftwaffe raids efficiently.',
  },
  {
    term: 'Operation Fortitude',
    category: 'intelligence',
    chapterId: 'ch-10-imphal-saipan-dday',
    definition: 'Allied D-Day deception campaign combining phantom radio nets, double agents, and Patton’s fictional FUSAG army to convince Hitler the main invasion would strike Pas-de-Calais instead of Normandy.',
  },
  {
    term: 'Mulberry Harbors',
    category: 'doctrine',
    chapterId: 'ch-10-imphal-saipan-dday',
    definition: 'Two colossal prefabricated concrete-and-steel artificial ports towed across the English Channel after D-Day so Allied armies could land millions of tons of supplies without capturing a French port first.',
  },
  {
    term: 'Rationing & Rosie the Riveter',
    category: 'homefront',
    chapterId: 'ch-06-pearl-harbor-singapore',
    definition: 'Home-front conservation of fuel, rubber, and food paired with millions of women entering shipyards, aircraft plants, and munitions factories—powering Allied industrial supremacy.',
  },
  {
    term: 'United Nations',
    category: 'postwar',
    chapterId: 'ch-14-postwar-global',
    definition: 'Global intergovernmental organization chartered by 50 nations in San Francisco on June 26, 1945 (with Poland signing later as the 51st original founding member; entered into force October 24, 1945) to replace the League of Nations and uphold collective security.',
  },
  {
    term: 'Marshall Plan',
    category: 'postwar',
    chapterId: 'ch-14-postwar-global',
    definition: 'Post-war U.S. economic recovery initiative (European Recovery Program, 1948–1951) investing over $13 billion to rebuild war-shattered Western European economies and stabilize democracies.',
  },
];
