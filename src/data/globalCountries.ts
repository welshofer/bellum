import { CountryProfile } from '../types/ww2';

export const GLOBAL_COUNTRIES: CountryProfile[] = [
  {
    id: '840',
    iso3: 'USA',
    name: 'United States',
    labelCoords: [-98.0, 39.5],
    phases: [
      {
        start: '1931-09-01',
        end: '1939-08-31',
        alignment: 'neutral',
        occupier: null,
        officialName: 'United States of America (Isolationism)',
        statusLabel: 'Neutral Power (Great Depression & Neutrality Acts)',
        leader: 'Herbert Hoover -> Franklin D. Roosevelt (from 1933)',
        summary: 'Deep in the Great Depression and haunted by WWI, Congress passes Neutrality Acts forbidding arms sales to warring nations—even as Japan conquers Manchuria and China and Hitler rearms Germany.',
        keyFact: 'In 1939, the U.S. Army ranked just 19th in the world—smaller than Portugal’s—before America’s massive wartime mobilization.',
      },
      {
        start: '1939-09-01',
        end: '1941-12-06',
        alignment: 'neutral_pro_allied',
        occupier: null,
        officialName: 'United States ("Arsenal of Democracy")',
        statusLabel: 'Lend-Lease Supplier & Oil Embargo on Japan',
        leader: 'President Franklin D. Roosevelt',
        summary: 'FDR launches Lend-Lease (March 1941) shipping billions in weapons to Britain, China, and the USSR, garrisons Greenland and Iceland, and cuts off Japan’s oil supply in July 1941 after Japan seizes southern Indochina.',
        keyFact: 'Cutting off American oil left Japan with less than 18 months of fuel—pushing Tokyo toward its gamble at Pearl Harbor.',
      },
      {
        start: '1941-12-07',
        end: '1945-09-02',
        alignment: 'allied',
        occupier: null,
        officialName: 'United States of America (Global Allied Superpower)',
        statusLabel: 'Two-Ocean Total War (Atlantic & Pacific)',
        leader: 'Franklin D. Roosevelt -> Harry S. Truman (Apr 12, 1945)',
        summary: 'Shocked by Pearl Harbor (Dec 7, 1941) and Germany’s declaration of war (Dec 11), America transforms into an industrial juggernaut—launching convoys from New York, Norfolk, San Francisco, and San Diego to fight simultaneously across Europe, North Africa, and the Pacific.',
        keyFact: 'American factories built 300,000 aircraft, 88,000 tanks, 2,700 Liberty ships, and 140+ aircraft carriers—outproducing all Axis powers combined!',
      },
      {
        start: '1945-09-03',
        end: '1946-12-31',
        alignment: 'allied',
        occupier: null,
        officialName: 'United States of America',
        statusLabel: 'Victorious Nuclear Superpower',
        leader: 'President Harry S. Truman',
        summary: 'Emerges untouched by invasion with half the world’s industrial output, administering occupation zones in Germany, Austria, Japan, and South Korea while founding the United Nations.',
        keyFact: 'In 1945–46, the U.S. was the only nation on Earth possessing atomic weapons.',
      },
    ],
  },
  {
    id: '124',
    iso3: 'CAN',
    name: 'Canada',
    labelCoords: [-102.0, 56.0],
    phases: [
      {
        start: '1931-09-01',
        end: '1939-09-09',
        alignment: 'neutral_pro_allied',
        occupier: null,
        officialName: 'Dominion of Canada',
        statusLabel: 'British Commonwealth Dominion',
        leader: 'Prime Minister William Lyon Mackenzie King',
        summary: 'Independent British Commonwealth nation preparing for the looming European crisis.',
        keyFact: 'Canada waited 7 days after Britain to declare war independently on September 10, 1939.',
      },
      {
        start: '1939-09-10',
        end: '1945-09-02',
        alignment: 'allied',
        occupier: null,
        officialName: 'Dominion of Canada (At War)',
        statusLabel: 'Core Atlantic Convoy & D-Day Ally',
        leader: 'PM Mackenzie King',
        summary: 'Halifax, Nova Scotia launches the vital North Atlantic HX/SC convoys; the Royal Canadian Navy grows into the 3rd largest navy in the world! Canadian troops defend Hong Kong, fight in Italy, storm Juno Beach on D-Day, and liberate the Netherlands.',
        keyFact: 'Canada trained over 131,000 Allied pilots from across the Commonwealth under the British Commonwealth Air Training Plan.',
      },
      {
        start: '1945-09-03',
        end: '1946-12-31',
        alignment: 'allied',
        occupier: null,
        officialName: 'Canada',
        statusLabel: 'Victorious Allied Nation',
        leader: 'PM Mackenzie King',
        summary: 'Emerges as a major middle power and founding member of the United Nations.',
        keyFact: 'Over 1.1 million Canadians served out of a population of just 11 million.',
      },
    ],
  },
  {
    id: '392',
    iso3: 'JPN',
    name: 'Japan',
    labelCoords: [138.2, 36.2],
    phases: [
      {
        start: '1931-09-01',
        end: '1937-07-06',
        alignment: 'axis',
        occupier: null,
        officialName: 'Empire of Japan (Manchurian Expansion)',
        statusLabel: 'Militarist Empire (Invades Manchuria Sep 1931)',
        leader: 'Emperor Hirohito / Imperial Army Factions',
        summary: 'Seeking raw materials and empire during the Great Depression, Japan’s Kwantung Army stages the Mukden Incident (Sept 18, 1931), conquers Manchuria, sets up the puppet state Manchukuo, and walks out of the League of Nations.',
        keyFact: 'Many historians date the true opening shot of global WWII to September 18, 1931 in Manchuria—eight years before Poland!',
      },
      {
        start: '1937-07-07',
        end: '1941-12-06',
        alignment: 'axis',
        occupier: null,
        officialName: 'Empire of Japan (War in China & Tripartite Pact)',
        statusLabel: 'Full-Scale War in China & Axis Pact (Sep 1940)',
        leader: 'Emperor Hirohito / PM Fumimaro Konoe -> Hideki Tojo',
        summary: 'Launches full-scale invasion of China (July 1937), captures Beijing, Shanghai, Nanjing, and Wuhan, signs the Axis Tripartite Pact with Germany and Italy (Sept 1940), and occupies French Indochina—triggering a crippling U.S. oil embargo.',
        keyFact: 'Bogged down by millions of Chinese defenders, Japan looked south to Southeast Asia’s oil and rubber—bringing direct war with the U.S. and Britain.',
      },
      {
        start: '1941-12-07',
        end: '1945-09-02',
        alignment: 'axis',
        occupier: null,
        officialName: 'Empire of Japan (Pacific War)',
        statusLabel: 'Axis Power at Total War (Pearl Harbor -> Surrender)',
        leader: 'Emperor Hirohito / PMs Hideki Tojo -> Kuniaki Koiso -> Kantarō Suzuki',
        summary: 'Strikes Pearl Harbor, Malaya, Singapore, Hong Kong, the Philippines, Dutch East Indies, and Burma in a dazzling 6-month blitz—before carrier defeat at Midway (June 1942), U.S. island hopping, submarine blockade, B-29 firebombing, Hiroshima/Nagasaki, and the Soviet Manchuria invasion force surrender on Sept 2, 1945!',
        keyFact: 'U.S. submarines alone sank over 55% of Japan’s entire merchant fleet—starving the island empire of fuel and food before 1945.',
      },
      {
        start: '1945-09-03',
        end: '1946-12-31',
        alignment: 'allied_zones',
        occupier: 'western_allies',
        officialName: 'Allied-Occupied Japan (SCAP)',
        statusLabel: 'U.S. Military Occupation & Democratization',
        leader: 'Gen. Douglas MacArthur (SCAP) / Emperor Hirohito',
        summary: 'Disarmed and occupied by the United States under General MacArthur, Japan adopts a new pacifist democratic constitution (promulgated Nov 1946) while wartime leaders face the Tokyo War Crimes Tribunal.',
        keyFact: 'Japan’s 1946–47 constitution renounced war forever (Article 9) and granted women full voting rights.',
      },
    ],
  },
  {
    id: '156',
    iso3: 'CHN',
    name: 'China',
    labelCoords: [104.0, 35.0],
    phases: [
      {
        start: '1931-09-01',
        end: '1937-07-06',
        alignment: 'contested',
        occupier: null,
        officialName: 'Republic of China (Manchuria Lost)',
        statusLabel: 'Manchuria Seized by Japan (Sep 1931) & Civil Strife',
        leader: 'Generalissimo Chiang Kai-shek (KMT) / Mao Zedong (CCP)',
        summary: 'Torn between Nationalists and Communists, China loses resource-rich Manchuria to Japan’s Sept 1931 invasion. After the Dec 1936 Xi’an Incident, rivals form a fragile United Front to resist Japan.',
        keyFact: 'Japan installed China’s deposed last emperor, Puyi, as puppet ruler of "Manchukuo."',
      },
      {
        start: '1937-07-07',
        end: '1945-09-02',
        alignment: 'allied',
        occupier: null,
        officialName: 'Republic of China (War of Resistance)',
        statusLabel: 'Fighting Japan Across Mainland (1937–1945)',
        leader: 'Chiang Kai-shek (Chongqing) / Mao Zedong (Yan’an)',
        summary: 'Endures eight grueling years of total war: brutal defense of Shanghai, horror of the Nanjing Massacre, retreating inland to Chongqing, supplied over the Burma Road and "The Hump" airlift from India. Ties down over 1 million Japanese troops for the entire war!',
        keyFact: 'China suffered an estimated 14–20 million military and civilian deaths—second only to the Soviet Union—and tied down Japan’s main land army so Japan couldn’t reinforce the Pacific islands.',
      },
      {
        start: '1945-09-03',
        end: '1946-12-31',
        alignment: 'contested',
        occupier: null,
        officialName: 'Republic of China (Chinese Civil War Resumes)',
        statusLabel: 'Liberated from Japan — Nationalist vs Communist Civil War',
        leader: 'Chiang Kai-shek vs Mao Zedong',
        summary: 'Reclaims Manchuria and Taiwan after Japan’s surrender, yet peace vanishes immediately: full-scale civil war erupts between Chiang’s U.S.-backed Nationalists and Mao’s Soviet-aided Communists across Manchuria and northern China.',
        keyFact: 'This 1945–49 civil war led directly to the founding of the People’s Republic of China in 1949.',
      },
    ],
  },
  {
    id: '158',
    iso3: 'TWN',
    name: 'Taiwan (Formosa)',
    labelCoords: [121.0, 23.7],
    phases: [
      { start: '1931-09-01', end: '1945-09-02', alignment: 'axis', occupier: 'japan', officialName: 'Japanese Formosa (Taiwan)', statusLabel: 'Japanese Colony & Invasion Airbase', leader: 'Japanese Governor-General', summary: 'Ruled by Japan since 1895; served as the main Japanese air launchpad for the Dec 1941 invasion of the Philippines.', keyFact: 'Japanese bombers launched from Taiwan destroyed General MacArthur’s B-17 air force in the Philippines hours after Pearl Harbor.' },
      { start: '1945-09-03', end: '1946-12-31', alignment: 'allied', occupier: null, officialName: 'Taiwan Province (Republic of China)', statusLabel: 'Returned to Republic of China (Oct 1945)', leader: 'Republic of China Administration', summary: 'Transferred from defeated Japan back to the Republic of China on October 25, 1945.', keyFact: 'Became the Nationalist government’s refuge in 1949.' },
    ],
  },
  {
    id: '408',
    iso3: 'PRK',
    name: 'Korea (North)',
    labelCoords: [127.0, 40.0],
    phases: [
      { start: '1931-09-01', end: '1945-08-14', alignment: 'axis', occupier: 'japan', officialName: 'Japanese Korea (Chōsen)', statusLabel: 'Japanese Colonial Rule (1910–1945)', leader: 'Japanese Governor-General', summary: 'Annexed by Japan in 1910; Koreans endure harsh cultural suppression, forced labor, and wartime conscription.', keyFact: 'Millions of Koreans were conscripted as laborers across Japan’s war empire.' },
      { start: '1945-08-15', end: '1946-12-31', alignment: 'soviet', occupier: 'ussr', officialName: 'Soviet Civil Administration (North of 38th Parallel)', statusLabel: 'Divided at 38th Parallel — Soviet Zone', leader: 'Soviet Civil Admin (Chistiakov) / Kim Il-sung (from 1946)', summary: 'As Japan collapses in August 1945, the USSR occupies Korea north of the 38th Parallel and backs communist leader Kim Il-sung—creating the division that sparks the 1950 Korean War.', keyFact: 'The 38th Parallel was drawn hastily in a single night in August 1945 as a "temporary" surrender line.' },
    ],
  },
  {
    id: '410',
    iso3: 'KOR',
    name: 'Korea (South)',
    labelCoords: [127.8, 36.4],
    phases: [
      { start: '1931-09-01', end: '1945-08-14', alignment: 'axis', occupier: 'japan', officialName: 'Japanese Korea (Chōsen)', statusLabel: 'Japanese Colonial Rule (1910–1945)', leader: 'Japanese Governor-General', summary: 'Annexed by Imperial Japan since 1910 until Japan’s August 1945 surrender.', keyFact: 'Korea’s liberation in 1945 immediately turned into a Cold War partition.' },
      { start: '1945-08-15', end: '1946-12-31', alignment: 'allied_zones', occupier: 'western_allies', officialName: 'U.S. Army Military Government in Korea (South of 38th Parallel)', statusLabel: 'Divided at 38th Parallel — U.S. Zone', leader: 'Lt. Gen. John R. Hodge (USAMGIK)', summary: 'U.S. forces land at Incheon in September 1945 to administer southern Korea below the 38th Parallel—laying the geopolitical fault line of the Korean War.', keyFact: 'Both Germany and Korea were partitioned in 1945 between Western Allied and Soviet occupation zones.' },
    ],
  },
  {
    id: '356',
    iso3: 'IND',
    name: 'British India',
    labelCoords: [79.0, 22.5],
    phases: [
      {
        start: '1931-09-01',
        end: '1939-09-02',
        alignment: 'allied',
        occupier: null,
        officialName: 'British Raj (Indian Empire)',
        statusLabel: 'British Crown Colony & Independence Movement',
        leader: 'British Viceroy / Mahatma Gandhi & Indian National Congress',
        summary: 'Jewel of the British Empire amid Gandhi’s nonviolent independence movement (Salt March, 1930–31).',
        keyFact: 'In 1939, the British Viceroy declared India at war with Germany without consulting Indian leaders—sparking huge political controversy.',
      },
      {
        start: '1939-09-03',
        end: '1945-09-02',
        alignment: 'allied',
        occupier: null,
        officialName: 'British India (Allied Powerhouse & Hump Base)',
        statusLabel: '2.5M Volunteer Army — Halts Japan at Imphal & Kohima!',
        leader: 'Gen. William Slim (14th Army) / Viceroy Lord Wavell',
        summary: 'Raises the largest all-volunteer army in human history (2.5 million soldiers!) fighting at El Alamein, Monte Cassino, Singapore, and Burma. Assam airfields fly "The Hump" over the Himalayas to China, and Indian-British troops shatter Japan’s invasion of India at Imphal & Kohima (1944)!',
        keyFact: 'The 1943 Bengal Famine killed 2–3 million Indians amid wartime disruption, while Indian soldiers earned 30 Victoria Crosses fighting Axis forces worldwide.',
      },
      {
        start: '1945-09-03',
        end: '1946-12-31',
        alignment: 'allied',
        occupier: null,
        officialName: 'British India (Road to Independence)',
        statusLabel: 'Interim Government — Independence Imminent (1947)',
        leader: 'Jawaharlal Nehru / Muhammad Ali Jinnah / Viceroy Wavell',
        summary: 'Exhausted by WWII, Britain agrees to end colonial rule. In 1946, intense negotiations and communal tensions unfold ahead of the 1947 independence and partition into India and Pakistan.',
        keyFact: 'WWII fatally weakened European colonial empires across all of Asia.',
      },
    ],
  },
  {
    id: '104',
    iso3: 'MMR',
    name: 'Burma (Myanmar)',
    labelCoords: [96.2, 21.5],
    phases: [
      { start: '1931-09-01', end: '1942-01-14', alignment: 'allied', occupier: null, officialName: 'British Burma', statusLabel: 'British Colony & Burma Road Lifeline to China', leader: 'British Administration', summary: 'Rangoon and the mountain Burma Road carry vital Allied weapons and fuel overland into besieged China.', keyFact: 'Japan invaded Burma specifically to sever the Burma Road and strangle China.' },
      { start: '1942-01-15', end: '1942-05-20', alignment: 'contested', occupier: 'japan', officialName: 'British Burma (Japanese Invasion Campaign)', statusLabel: 'Contested — Japanese Conquest & Burma Road Severed', leader: 'Japanese 15th Army vs Gen. Alexander, Slim & Stilwell', summary: 'Japanese forces invade from Thailand in January 1942, capture Rangoon (Mar 8), sever the Burma Road at Lashio (Apr 29), and force British, Indian, and Chinese troops into the longest retreat in British Army history into India.', keyFact: 'Cutting the Burma Road in April 1942 forced the Allies to launch "The Hump" cargo airlift over the Himalayas.' },
      { start: '1942-05-21', end: '1945-05-02', alignment: 'axis', occupier: 'japan', officialName: 'Japanese-Occupied Burma (CBI Theater)', statusLabel: 'Japanese Occupation -> Jungle Liberation War', leader: 'Japanese Occupation vs Gen. Slim (14th Army) & Stilwell', summary: 'Under harsh Japanese rule, brutal monsoon jungle fighting erupts (Chindits, Merrill’s Marauders, Ledo Road), before Slim’s British-Indian 14th Army crushes Japan at Imphal/Kohima and retakes Mandalay and Rangoon (May 1945)!', keyFact: 'Burma was called "The Forgotten War," yet the 14th Army inflicted Japan’s largest land defeat before Manchuria.', },
      { start: '1945-05-03', end: '1946-12-31', alignment: 'allied', occupier: null, officialName: 'British Burma (Post-War)', statusLabel: 'Liberated — Moving Toward Independence (1948)', leader: 'Aung San / British Administration', summary: 'Devastated by three years of heavy fighting, Burma negotiates rapid post-war independence.', keyFact: 'Burma gained full independence in January 1948.' },
    ],
  },
  {
    id: '458',
    iso3: 'MYS',
    name: 'British Malaya (Malaysia)',
    labelCoords: [102.0, 4.2],
    phases: [
      { start: '1931-09-01', end: '1941-12-07', alignment: 'allied', occupier: null, officialName: 'British Malaya', statusLabel: 'British Colony (Tin & Rubber Riches)', leader: 'British Administration', summary: 'Produced 40% of the world’s rubber and 60% of its tin—vital war commodities coveted by Imperial Japan.', keyFact: 'Japanese forces actually landed at Kota Bharu, Malaya ~70 minutes BEFORE the first bombs hit Pearl Harbor!' },
      { start: '1941-12-08', end: '1942-01-31', alignment: 'contested', occupier: 'japan', officialName: 'Malayan Campaign ("Bicycle Blitzkrieg")', statusLabel: 'Contested — Japanese Drive Down Malay Peninsula', leader: 'Gen. Tomoyuki Yamashita vs Lt. Gen. Arthur Percival', summary: 'Using bicycles and jungle flanking maneuvers, outnumbered Japanese troops race 600 miles down the Malay Peninsula in 55 days—sinking HMS Prince of Wales & Repulse and forcing Commonwealth troops across the Causeway into Singapore on January 31!', keyFact: 'British commanders had assumed the Malayan jungle was "impassable" to armies—just like France assumed about the Ardennes!' },
      { start: '1942-02-01', end: '1945-09-02', alignment: 'axis', occupier: 'japan', officialName: 'Japanese-Occupied Malaya', statusLabel: 'Japanese Occupation & Malayan Resistance', leader: 'Imperial Japanese Military Administration / MPAJA', summary: 'Following the capture of the peninsula and Fortress Singapore, Imperial Japan exploits Malaya’s rubber and tin while brutalizing ethnic Chinese civilians and facing jungle guerrilla resistance until V-J Day.', keyFact: 'Malaya’s rubber and tin stocks fueled Japan’s war industry until Allied submarines severed shipping lanes back to Japan.' },
      { start: '1945-09-03', end: '1946-12-31', alignment: 'allied', occupier: null, officialName: 'Malayan Union (British)', statusLabel: 'Liberated After V-J Day', leader: 'British Administration', summary: 'Re-occupied by British forces in September 1945 after Japan’s surrender.', keyFact: 'Anti-colonial nationalism surged across Malaya right after the war.' },
    ],
  },
  {
    id: '702',
    iso3: 'SGP',
    name: 'Singapore',
    labelCoords: [103.82, 1.35],
    phases: [
      { start: '1931-09-01', end: '1941-12-07', alignment: 'allied', occupier: null, officialName: 'Straits Settlements — Fortress Singapore (British)', statusLabel: 'British Imperial Naval Fortress ("Gibraltar of the East")', leader: 'British Straits Settlements Governor / Far East Command', summary: 'Britain’s premier Asian naval base guarding the Malacca Strait, anchored by massive coastal artillery batteries built under the interwar Singapore Strategy.', keyFact: 'Completed in 1938, Singapore’s Sembawang Naval Base was the largest British dockyard east of Suez.' },
      { start: '1941-12-08', end: '1942-02-14', alignment: 'contested', occupier: null, officialName: 'Fortress Singapore (Under Japanese Assault)', statusLabel: 'Malayan Campaign & Siege of Singapore (Feb 1942)', leader: 'Lt. Gen. Arthur Percival', summary: 'As Japanese forces sweep down Malaya and cross the narrow Johor Strait from the north on Feb 8, 1942, Singapore’s overwhelmed garrison fights a desperate week-long defense as water supplies fail.', keyFact: 'Winston Churchill called the Fall of Singapore "the worst disaster and largest capitulation in British history."' },
      { start: '1942-02-15', end: '1945-09-11', alignment: 'axis', occupier: 'japan', officialName: 'Syonan-to (Japanese-Occupied Singapore)', statusLabel: 'Captured Feb 15, 1942 (80,000+ Allied POWs)', leader: 'Imperial Japanese Military Administration', summary: 'Over 80,000 British, Indian, and Australian troops surrender on Feb 15, 1942 (many marched to Changi Prison and the Burma-Siam Death Railway). Japanese forces massacre tens of thousands of ethnic Chinese civilians in the Sook Ching purge.', keyFact: 'The fall of Singapore permanently shattered the myth of European colonial invincibility in Asia.' },
      { start: '1945-09-12', end: '1946-12-31', alignment: 'allied', occupier: null, officialName: 'Crown Colony of Singapore', statusLabel: 'Japanese Surrender Signed Sept 12, 1945', leader: 'Lord Louis Mountbatten (SEAC)', summary: 'Lord Mountbatten accepts Japan’s Southeast Asian surrender at Singapore City Hall.', keyFact: 'Singapore became a separate Crown Colony in April 1946.' },
    ],
  },
  {
    id: '360',
    iso3: 'IDN',
    name: 'Dutch East Indies (Indonesia)',
    labelCoords: [113.5, -2.0],
    phases: [
      { start: '1931-09-01', end: '1942-03-08', alignment: 'allied', occupier: null, officialName: 'Dutch East Indies (Netherlands)', statusLabel: 'Oil-Rich Dutch Colony (Japan’s #1 Resource Target)', leader: 'Dutch Colonial Government', summary: 'Rich oil fields of Sumatra and Borneo supplied fuel across Asia; after the U.S. oil embargo, seizing these oil wells became Japan’s primary war goal.', keyFact: 'In Feb 1942, the joint Allied ABDA fleet was destroyed trying to defend Java in the Battle of the Java Sea.' },
      { start: '1942-03-09', end: '1945-08-16', alignment: 'axis', occupier: 'japan', officialName: 'Japanese-Occupied East Indies', statusLabel: 'Japanese Occupation (Oil & Forced Labor)', leader: 'Japanese Military Administration', summary: 'Overrun in March 1942 via paratrooper drops on Palembang oil refineries and landings on Java. Millions of Indonesians suffer harsh forced labor (romusha) and famine.', keyFact: 'U.S. submarines later cut off tankers carrying East Indies oil back to Japan, leaving Japan’s battleships stranded without fuel!' },
      { start: '1945-08-17', end: '1946-12-31', alignment: 'contested', occupier: null, officialName: 'Indonesian Independence Revolution', statusLabel: 'Independence Proclaimed Aug 17, 1945', leader: 'Sukarno & Mohammad Hatta', summary: 'Two days after Japan surrenders, Sukarno proclaims Indonesian independence—fighting Dutch attempts to reassert colonial control until 1949.', keyFact: 'Indonesia was the first major Southeast Asian colony to declare independence after WWII.' },
    ],
  },
  {
    id: '608',
    iso3: 'PHL',
    name: 'Philippines',
    labelCoords: [122.0, 12.5],
    phases: [
      { start: '1931-09-01', end: '1941-12-07', alignment: 'allied', occupier: null, officialName: 'U.S. Territory -> Commonwealth of the Philippines (1935)', statusLabel: 'U.S. Commonwealth & Western Pacific Outpost', leader: 'U.S. Gov.-Gen. -> Pres. Manuel Quezon (from Nov 1935)', summary: 'Transitioning toward promised independence under the 1934 Tydings–McDuffie Act, the Philippine Commonwealth builds a Filipino defense force and hosts U.S. Asiatic Fleet and Clark Field air bases as tensions with Japan mount.', keyFact: 'In July 1941, President Roosevelt recalled Douglas MacArthur to active duty to command U.S. and Philippine forces (USAFFE).' },
      { start: '1941-12-08', end: '1942-05-05', alignment: 'contested', occupier: null, officialName: 'Commonwealth of the Philippines (Under Japanese Invasion)', statusLabel: 'Defense of Bataan & Corregidor (Dec 1941 – May 1942)', leader: 'Pres. Manuel Quezon / Gen. Douglas MacArthur -> Gen. Jonathan Wainwright', summary: 'Struck hours after Pearl Harbor on Dec 8, 1941. Outnumbered Filipino and American troops fight a heroic delaying defense on the Bataan Peninsula and Corregidor Island until May 1942.', keyFact: 'Ordered to evacuate to Australia, Gen. MacArthur made his immortal vow: "I came through and I shall return."' },
      { start: '1942-05-06', end: '1944-10-19', alignment: 'axis', occupier: 'japan', officialName: 'Japanese-Occupied Philippines', statusLabel: 'Japanese Occupation & Guerrilla Resistance', leader: 'Japanese Occupation / Filipino-U.S. Guerrillas', summary: 'Over 75,000 captured Filipino and American soldiers endure the brutal 65-mile Bataan Death March. Meanwhile, 250,000+ Filipino guerrillas wage relentless resistance across the islands.', keyFact: 'Filipino guerrillas kept U.S. intelligence informed of Japanese ship movements right up to MacArthur’s return.' },
      { start: '1944-10-20', end: '1946-07-03', alignment: 'allied', occupier: null, officialName: 'Liberated Philippines (Leyte & Manila)', statusLabel: 'MacArthur Returns (Oct 1944) — Fierce Liberation', leader: 'Gen. Douglas MacArthur / Pres. Sergio Osmeña', summary: 'MacArthur wades ashore at Leyte on Oct 20, 1944 as the Battle of Leyte Gulf destroys the Japanese Navy. The brutal Battle of Manila (Feb 1945) leaves the capital in ruins and costs ~100,000 Filipino civilian lives.', keyFact: 'The Battle of Leyte Gulf (Oct 1944) was the largest naval battle in human history—and saw the first organized Japanese Kamikaze attacks.' },
      { start: '1946-07-04', end: '1946-12-31', alignment: 'allied', occupier: null, officialName: 'Republic of the Philippines', statusLabel: 'Independent Republic (July 4, 1946)', leader: 'President Manuel Roxas', summary: 'The United States formally grants full independence to the Republic of the Philippines on July 4, 1946.', keyFact: 'July 4, 1946 marked the birth of the independent Philippine Republic.' },
    ],
  },
  {
    id: '704',
    iso3: 'VNM',
    name: 'French Indochina (Vietnam)',
    labelCoords: [106.5, 16.0],
    phases: [
      { start: '1931-09-01', end: '1940-06-21', alignment: 'allied', occupier: null, officialName: 'French Indochina', statusLabel: 'French Colonial Federation', leader: 'French Governor-General', summary: 'French colonial empire in Southeast Asia (Vietnam, Laos, Cambodia).', keyFact: 'Railways through northern Vietnam carried supplies into southern China.' },
      { start: '1940-06-22', end: '1940-09-21', alignment: 'contested', occupier: 'vichy', officialName: 'Vichy French Indochina', statusLabel: 'Vichy Colonial Control (Under Japanese Ultimatum)', leader: 'Adm. Jean Decoux (Vichy Governor-General)', summary: 'After the Fall of France, isolated Indochina aligns with Marshal Pétain’s Vichy regime and closes the Haiphong–Kunming supply rail to China under intense Imperial Japanese diplomatic and military pressure.', keyFact: 'France’s June 1940 defeat immediately exposed French Indochina to Japanese demands for northern airfields and ports.' },
      { start: '1940-09-22', end: '1945-08-31', alignment: 'axis', occupier: 'japan', officialName: 'Japanese-Occupied Indochina', statusLabel: 'Japanese Bases (Trigger of U.S. Oil Embargo!)', leader: 'Japanese Imperial Army / Vichy Admin', summary: 'Japan occupies northern Indochina in Sept 1940 and southern Indochina in July 1941—directly triggering FDR’s oil embargo! Serves as Japan’s launchpad against Malaya and Singapore.', keyFact: 'Vietnam’s Viet Minh guerrillas (led by Ho Chi Minh) actually worked with American OSS officers rescuing downed U.S. pilots during WWII!' },
      { start: '1945-09-01', end: '1946-12-31', alignment: 'contested', occupier: null, officialName: 'Vietnam (First Indochina War Begins 1946)', statusLabel: 'Independence Declared -> Clash With Returning France', leader: 'Ho Chi Minh vs Returning French Forces', summary: 'Ho Chi Minh declares Vietnamese independence on Sept 2, 1945 (quoting the U.S. Declaration of Independence!). Fighting breaks out with returning French colonial forces in Dec 1946—planting the seeds of the Vietnam War.', keyFact: 'The 20-year conflict in Vietnam grew directly out of the power vacuum left by Japan’s 1945 surrender.' },
    ],
  },
  {
    id: '764',
    iso3: 'THA',
    name: 'Thailand (Siam)',
    labelCoords: [101.0, 15.2],
    phases: [
      { start: '1931-09-01', end: '1941-12-07', alignment: 'neutral', occupier: null, officialName: 'Kingdom of Siam / Thailand', statusLabel: 'Only Independent Southeast Asian Nation', leader: 'PM Plaek Phibunsongkhram', summary: 'The only Southeast Asian nation never colonized by Europeans.', keyFact: 'Changed its official English name from Siam to Thailand in 1939.' },
      { start: '1941-12-08', end: '1945-08-15', alignment: 'axis_cobelligerent', occupier: 'japan', officialName: 'Kingdom of Thailand (Allied with Japan)', statusLabel: 'Japanese Transit Base & Burma-Siam Railway', leader: 'PM Phibunsongkhram / Free Thai Underground', summary: 'After brief clashes on Dec 8, 1941, Thailand signs an alliance allowing Japanese armies to march into Malaya and Burma. Allied POWs and Asian laborers are forced to build the deadly Burma-Siam Railway ("Bridge on the River Kwai").', keyFact: 'Thailand’s ambassador in Washington refused to deliver the declaration of war—helping Thailand avoid harsh post-war penalties.' },
      { start: '1945-08-16', end: '1946-12-31', alignment: 'neutral', occupier: null, officialName: 'Kingdom of Thailand', statusLabel: 'Post-War Independence Preserved', leader: 'Free Thai Government', summary: 'Repudiates wartime Axis alliance and joins the United Nations in December 1946.', keyFact: 'Maintained sovereignty into the post-war era.' },
    ],
  },
  {
    id: '036',
    iso3: 'AUS',
    name: 'Australia',
    labelCoords: [134.0, -25.0],
    phases: [
      { start: '1931-09-01', end: '1939-09-02', alignment: 'allied', occupier: null, officialName: 'Commonwealth of Australia', statusLabel: 'British Commonwealth Dominion', leader: 'PM Joseph Lyons / Robert Menzies', summary: 'Pacific British Dominion closely tied to Britain’s Singapore defense strategy.', keyFact: 'Australia sent its best volunteer divisions to North Africa and the Mediterranean in 1940.' },
      { start: '1939-09-03', end: '1945-09-02', alignment: 'allied', occupier: null, officialName: 'Commonwealth of Australia (SW Pacific Base)', statusLabel: 'Key Allied Power (Tobruk, Darwin, Kokoda & MacArthur HQ)', leader: 'PM John Curtin (from Oct 1941)', summary: 'Australian "Rats of Tobruk" hold Rommel in North Africa! After Singapore falls and Japan bombs Darwin (Feb 1942), Australia turns to the U.S.—becoming Gen. MacArthur’s Southwest Pacific HQ while Australian soldiers stop Japan on New Guinea’s Kokoda Track!', keyFact: 'Nearly 1 million American servicemen passed through Australia during the Pacific War.' },
      { start: '1945-09-03', end: '1946-12-31', alignment: 'allied', occupier: null, officialName: 'Commonwealth of Australia', statusLabel: 'Victorious Allied Nation', leader: 'PM Ben Chifley', summary: 'Participates in the Allied occupation of Japan and emerges as a close Pacific partner of the United States.', keyFact: 'WWII permanently shifted Australia’s core security alliance from Britain toward the United States.' },
    ],
  },
  {
    id: '554',
    iso3: 'NZL',
    name: 'New Zealand',
    labelCoords: [172.5, -42.0],
    phases: [
      { start: '1931-09-01', end: '1939-09-02', alignment: 'allied', occupier: null, officialName: 'Dominion of New Zealand', statusLabel: 'British Commonwealth Dominion', leader: 'PM Michael Joseph Savage', summary: 'Stanch democratic Commonwealth nation in the South Pacific.', keyFact: 'First country in the Pacific to declare war on Germany in Sept 1939.' },
      { start: '1939-09-03', end: '1946-12-31', alignment: 'allied', occupier: null, officialName: 'New Zealand', statusLabel: 'Allied Power (Crete, El Alamein, Cassino & Pacific Staging)', leader: 'PM Peter Fraser', summary: 'Fought heroically in Greece, Crete, North Africa (El Alamein), Monte Cassino, and the Solomon Islands, while Auckland and Wellington staged U.S. Marines for Guadalcanal and Tarawa!', keyFact: 'Per capita, New Zealand mobilized one of the highest percentages of its population of any Allied nation.' },
    ],
  },
  {
    id: '598',
    iso3: 'PNG',
    name: 'Papua New Guinea',
    labelCoords: [145.0, -6.2],
    phases: [
      { start: '1931-09-01', end: '1942-01-22', alignment: 'allied', occupier: null, officialName: 'Australian Papua & New Guinea', statusLabel: 'Australian Territory Guarding Coral Sea', leader: 'Australian Administration', summary: 'Mountainous jungle island directly north of Australia with the strategic harbor of Rabaul.', keyFact: 'Controlling Port Moresby would have put Japanese bombers in easy range of northern Australia.' },
      { start: '1942-01-23', end: '1944-08-31', alignment: 'contested', occupier: 'japan', officialName: 'New Guinea Campaign (Kokoda, Milne Bay & MacArthur Leapfrog)', statusLabel: 'Japanese Rabaul Fortress & Brutal Jungle Front', leader: 'Australian & U.S. Forces vs Japanese 18th Army', summary: 'Japan seizes Rabaul and pushes over the steep Owen Stanley mountains toward Port Moresby—stopped in mud and jungle by Australian troops on the Kokoda Track & Milne Bay, before MacArthur’s leapfrogging coastal landings isolate Rabaul!', keyFact: 'At Milne Bay (Aug 1942), Australian troops inflicted the VERY FIRST land defeat on a Japanese amphibious invasion in WWII.' },
      { start: '1944-09-01', end: '1946-12-31', alignment: 'allied', occupier: null, officialName: 'Papua New Guinea (Liberated)', statusLabel: 'Allied Staging Base for Philippines', leader: 'Australian Administration', summary: 'By late 1944, 100,000+ Japanese troops at Rabaul are bypassed and left "withering on the vine" while Allies surge toward the Philippines.', keyFact: 'Bypassing heavily fortified Rabaul instead of assaulting it became the blueprint of Allied "Island Hopping."' },
    ],
  },
  {
    id: '090',
    iso3: 'SLB',
    name: 'Solomon Islands (Guadalcanal)',
    labelCoords: [160.2, -9.5],
    phases: [
      { start: '1931-09-01', end: '1942-05-02', alignment: 'allied', occupier: null, officialName: 'British Solomon Islands', statusLabel: 'British South Pacific Protectorate', leader: 'British Administration', summary: 'Jungle archipelago astride the shipping lifeline between the United States and Australia.', keyFact: 'When Japan began building an airstrip on Guadalcanal in July 1942, the U.S. had to strike immediately.' },
      { start: '1942-05-03', end: '1943-02-09', alignment: 'contested', occupier: 'japan', officialName: 'Battle of Guadalcanal (Aug 1942 – Feb 1943)', statusLabel: 'First Major U.S. Pacific Land Offensive!', leader: 'U.S. 1st Marine Div (Vandegrift) & Adm. Halsey vs IJN/IJA', summary: 'On August 7, 1942, U.S. Marines storm Guadalcanal and seize Henderson Field—sparking 6 months of ferocious jungle combat, 7 major night naval battles ("Ironbottom Sound"), and the permanent end of Japanese expansion in the South Pacific!', keyFact: 'So many American and Japanese warships sank off Guadalcanal that sailors renamed the channel "Ironbottom Sound."' },
      { start: '1943-02-10', end: '1946-12-31', alignment: 'allied', occupier: null, officialName: 'Solomon Islands (Allied Launchpad)', statusLabel: 'Liberated — Stepping Stone Up the Solomons Ladder', leader: 'Allied South Pacific Force', summary: 'Transformed into a massive U.S. air and naval base pushing up the Solomons chain to Bougainville and neutralizing Rabaul.', keyFact: 'Future President John F. Kennedy’s PT-109 was rammed by a Japanese destroyer right here in the Solomon Islands in Aug 1943.' },
    ],
  },
  {
    id: '231',
    iso3: 'ETH',
    name: 'Ethiopia (Abyssinia)',
    labelCoords: [39.5, 9.0],
    phases: [
      { start: '1931-09-01', end: '1935-10-02', alignment: 'neutral', occupier: null, officialName: 'Ethiopian Empire', statusLabel: 'Independent African Empire', leader: 'Emperor Haile Selassie I', summary: 'One of only two fully independent African nations, standing as a symbol of sovereignty while Mussolini plans colonial conquest.', keyFact: 'Ethiopia was a member of the League of Nations.' },
      { start: '1935-10-03', end: '1941-05-04', alignment: 'axis', occupier: 'italy', officialName: 'Italian East Africa (Occupied Ethiopia)', statusLabel: 'Invaded & Occupied by Fascist Italy (1935–41)', leader: 'Mussolini / Italian Viceroy vs Ethiopian Patriots', summary: 'Fascist Italy invades in October 1935 using aircraft and mustard gas against poorly armed Ethiopian defenders while the League of Nations fails to act. Emperor Haile Selassie warns the League: "It is us today. It will be you tomorrow."', keyFact: 'The League of Nations’ failure over Ethiopia and Manchuria proved to Hitler that democracies would not stop aggression.' },
      { start: '1941-05-05', end: '1946-12-31', alignment: 'allied', occupier: null, officialName: 'Ethiopian Empire (First Liberated Nation!)', statusLabel: 'Liberated May 1941 (East African Campaign)', leader: 'Emperor Haile Selassie I', summary: 'Ethiopian Patriot fighters alongside British, Indian, South African, and East African troops crush Italian East Africa—restoring Emperor Haile Selassie to Addis Ababa on May 5, 1941!', keyFact: 'Ethiopia was the VERY FIRST Axis-occupied country liberated during World War II.' },
    ],
  },
  {
    id: '364',
    iso3: 'IRN',
    name: 'Iran (Persian Corridor)',
    labelCoords: [53.5, 32.5],
    phases: [
      { start: '1931-09-01', end: '1941-08-24', alignment: 'neutral', occupier: null, officialName: 'Imperial State of Iran', statusLabel: 'Neutral Oil-Producing Kingdom', leader: 'Reza Shah Pahlavi', summary: 'Possessed giant British-run Abadan oil refineries and key railways connecting the Persian Gulf to the Soviet Caucasus.', keyFact: 'Once Hitler invaded Russia in June 1941, Iran became the safest year-round supply route to Stalin.' },
      { start: '1941-08-25', end: '1946-05-09', alignment: 'allied', occupier: 'allied_zones', officialName: 'Iran — The Persian Corridor (Anglo-Soviet Lifeline)', statusLabel: 'Anglo-Soviet Supply Corridor & Tehran Summit (1943)', leader: 'Shah Mohammad Reza Pahlavi (Anglo-Soviet Corridor)', summary: 'Britain and the USSR jointly secure Iran in Aug 1941 to protect Abadan oil and pump over 4 MILLION tons of U.S. Lend-Lease trucks, planes, and fuel straight into the USSR! Hosted the historic Nov 1943 Tehran Conference (FDR, Churchill, Stalin planning D-Day).', keyFact: 'In spring 1946, Stalin’s refusal to withdraw Soviet troops from northern Iran sparked the very first crisis of the Cold War!' },
      { start: '1946-05-10', end: '1946-12-31', alignment: 'neutral', occupier: null, officialName: 'Imperial State of Iran', statusLabel: 'Soviet Troops Withdraw (May 1946)', leader: 'Shah Mohammad Reza Pahlavi', summary: 'Following fierce U.S. and UN diplomatic pressure, Soviet forces withdraw from Iranian Azerbaijan in May 1946.', keyFact: 'Demonstrated that the new U.S.-Soviet rivalry stretched from Europe straight into the Middle East.' },
    ],
  },
  {
    id: '496',
    iso3: 'MNG',
    name: 'Mongolia',
    labelCoords: [103.8, 46.8],
    phases: [
      { start: '1931-09-01', end: '1946-12-31', alignment: 'soviet', occupier: null, officialName: 'Mongolian People’s Republic', statusLabel: 'Soviet Ally (Battle of Khalkhin Gol 1939)', leader: 'Khorloogiin Choibalsan', summary: 'Site of the pivotal August 1939 Battle of Khalkhin Gol where young General Georgy Zhukov crushed Japan’s Kwantung Army—convincing Japan to sign a neutrality pact with the USSR and strike south toward Pearl Harbor instead!', keyFact: 'Because Japan lost at Khalkhin Gol, Stalin felt safe pulling fresh Siberian divisions west to save Moscow in December 1941!' },
    ],
  },
  {
    id: '076',
    iso3: 'BRA',
    name: 'Brazil',
    labelCoords: [-51.9, -14.2],
    phases: [
      { start: '1931-09-01', end: '1942-08-21', alignment: 'neutral', occupier: null, officialName: 'United States of Brazil', statusLabel: 'Neutral (Strategic Natal Air Bridge)', leader: 'President Getúlio Vargas', summary: 'Northeastern Brazil’s airfields at Natal became the vital South Atlantic stepping stone ferrying U.S. aircraft to North Africa and Europe.', keyFact: 'German U-boats torpedoed Brazilian merchant ships off Brazil’s coast in August 1942, bringing Brazil into the war.' },
      { start: '1942-08-22', end: '1946-12-31', alignment: 'allied', occupier: null, officialName: 'Brazil (Allied Power)', statusLabel: 'Only South American Army Fighting in Europe!', leader: 'President Getúlio Vargas', summary: 'Declares war on Germany and Italy in Aug 1942 and sends the 25,000-man Brazilian Expeditionary Force ("The Smoking Snakes") to fight alongside the U.S. Fifth Army in Italy!', keyFact: 'Critics joked it was more likely for a snake to smoke than for Brazil to fight in Europe—so Brazilian soldiers proudly wore a smoking cobra patch!' },
    ],
  },
  {
    id: '484',
    iso3: 'MEX',
    name: 'Mexico',
    labelCoords: [-102.5, 23.6],
    phases: [
      { start: '1931-09-01', end: '1942-05-21', alignment: 'neutral', occupier: null, officialName: 'United Mexican States', statusLabel: 'Neutral (Anti-Fascist Diplomacy)', leader: 'Lázaro Cárdenas -> Manuel Ávila Camacho', summary: 'Strongly condemned Italy’s invasion of Ethiopia and Germany’s Anschluss; sheltered refugees from the Spanish Civil War.', keyFact: 'After German U-boats sank two Mexican oil tankers in the Gulf of Mexico in May 1942, Mexico declared war on the Axis.' },
      { start: '1942-05-22', end: '1946-12-31', alignment: 'allied', occupier: null, officialName: 'Mexico (Allied Power)', statusLabel: 'Allied Power (201st "Aztec Eagles" in Pacific)', leader: 'President Manuel Ávila Camacho', summary: 'Supplied vital raw materials and Bracero agricultural workers to the U.S., and deployed the 201st Fighter Squadron ("Aztec Eagles") flying P-47 Thunderbolts in the liberation of the Philippines!', keyFact: 'Mexico’s 201st Fighter Squadron flew 59 combat missions in the Pacific War.' },
    ],
  },
  {
    id: '710',
    iso3: 'ZAF',
    name: 'South Africa',
    labelCoords: [24.0, -29.0],
    phases: [
      { start: '1931-09-01', end: '1939-09-05', alignment: 'allied', occupier: null, officialName: 'Union of South Africa', statusLabel: 'British Commonwealth Dominion', leader: 'PM J. B. M. Hertzog -> Jan Smuts', summary: 'Controlled the vital Cape of Good Hope sea route around Africa—essential once Axis airpower closed the Mediterranean in 1940–42.', keyFact: 'When the Mediterranean was blocked, British convoys for Egypt and India sailed 12,000 miles all the way around South Africa!' },
      { start: '1939-09-06', end: '1946-12-31', alignment: 'allied', occupier: null, officialName: 'Union of South Africa', statusLabel: 'Allied Power (East Africa, North Africa & Italy)', leader: 'Field Marshal Jan Smuts', summary: 'Fielded over 330,000 volunteers fighting in the liberation of Ethiopia, El Alamein, Madagascar, and the Italian Gothic Line.', keyFact: 'Jan Smuts later helped draft the Preamble to the United Nations Charter.' },
    ],
  },
  {
    id: '760',
    iso3: 'SYR',
    name: 'Syria & Lebanon',
    labelCoords: [38.5, 35.0],
    phases: [
      { start: '1931-09-01', end: '1940-06-21', alignment: 'allied', occupier: null, officialName: 'French Mandate of Syria & Lebanon', statusLabel: 'French Levant Mandate', leader: 'French High Commission', summary: 'Strategic Levantine corridor linking the Mediterranean to Iraq’s oil fields and Suez.', keyFact: 'When France fell in 1940, Syria’s French garrison declared loyalty to Vichy.' },
      { start: '1940-06-22', end: '1941-07-13', alignment: 'neutral_pro_axis', occupier: 'vichy', officialName: 'Vichy French Levant', statusLabel: 'Vichy-Controlled (Axis Staging Airfields)', leader: 'Gen. Henri Dentz', summary: 'Allowed German Luftwaffe aircraft to refuel en route to pro-Axis rebels in Iraq—triggering Operation Exporter!', keyFact: 'In June–July 1941, Australian, British, Indian, and Free French troops fought a fierce 5-week campaign to capture Damascus and Beirut.' },
      { start: '1941-07-14', end: '1946-04-16', alignment: 'allied', occupier: 'western_allies', officialName: 'Free French Levant (Syria & Lebanon)', statusLabel: 'Allied / Free French Liberated Mandate', leader: 'Free France / Shukri al-Quwatli', summary: 'Secured Britain’s Middle Eastern flank and paved the way for Syrian and Lebanese self-rule under Allied wartime administration.', keyFact: 'Operation Exporter secured the Levant and denied Nazi Germany air bases in the Middle East.' },
      { start: '1946-04-17', end: '1946-12-31', alignment: 'neutral', occupier: null, officialName: 'Syrian Republic & Republic of Lebanon', statusLabel: 'Independent Republics (French Evacuation)', leader: 'Pres. Shukri al-Quwatli / Bechara El Khoury', summary: 'With the final departure of French troops on April 17, 1946 (Evacuation Day), Syria and Lebanon achieve full post-war sovereignty.', keyFact: 'April 17 is still celebrated annually in Syria as Evacuation Day marking the end of mandate rule.' },
    ],
  },
  {
    id: '450',
    iso3: 'MDG',
    name: 'Madagascar',
    labelCoords: [46.8, -19.0],
    phases: [
      { start: '1931-09-01', end: '1940-06-21', alignment: 'allied', occupier: null, officialName: 'French Madagascar', statusLabel: 'French Indian Ocean Colony', leader: 'French Colonial Administration', summary: 'Commanded the vital deep-water harbor of Diego Suarez guarding the Cape-to-India shipping lane.', keyFact: 'After Pearl Harbor, Britain feared Vichy would hand Madagascar to Japanese submarines.' },
      { start: '1940-06-22', end: '1942-11-05', alignment: 'neutral_pro_axis', occupier: 'vichy', officialName: 'Vichy French Madagascar', statusLabel: 'Vichy-Held -> Operation Ironclad (May–Nov 1942)', leader: 'Gov. Armand Annet', summary: 'In May 1942, British, South African, and East African forces launched Operation Ironclad—Britain’s first large-scale amphibious assault of WWII—to block Japanese naval access to the Indian Ocean!', keyFact: 'Japanese midget submarines actually penetrated Diego Suarez harbor and torpedoed HMS Ramillies in May 1942!' },
      { start: '1942-11-06', end: '1946-12-31', alignment: 'allied', occupier: null, officialName: 'Free French Madagascar', statusLabel: 'Secured for Free France & Allied Convoys', leader: 'Free French Administration', summary: 'Handed to de Gaulle’s Free French forces, protecting Allied shipping around Africa to Egypt, India, and the Persian Corridor.', keyFact: 'Secured the Indian Ocean highway for the remainder of the war.' },
    ],
  },
  {
    id: '148',
    iso3: 'TCD',
    name: 'Free French Equatorial Africa',
    labelCoords: [18.5, 15.0],
    phases: [
      { start: '1931-09-01', end: '1940-08-25', alignment: 'allied', occupier: null, officialName: 'French Equatorial Africa (Chad / Cameroon / Congo)', statusLabel: 'French Equatorial Colony', leader: 'French Colonial Governors -> Gov. Félix Éboué (Chad, from 1939)', summary: 'Spanned central Africa from the Sahara to the Congo River.', keyFact: 'In August 1940, French Guianese-born governor Félix Éboué became the FIRST French colonial governor to defy Vichy and rally Chad to General de Gaulle!' },
      { start: '1940-08-26', end: '1946-12-31', alignment: 'allied', occupier: null, officialName: 'Free France (Brazzaville & Chad)', statusLabel: 'First Sovereign Territory of Free France!', leader: 'Félix Éboué & Gen. Philippe Leclerc', summary: 'Brazzaville became the capital of Free France, while Gen. Leclerc’s famous Sahara column marched 1,500 miles north from Chad across the desert to join Montgomery in Tripoli!', keyFact: 'Without African territories rallying in 1940, de Gaulle’s Free France would have had no sovereign land or army base.' },
    ],
  },
  {
    id: '540',
    iso3: 'NCL',
    name: 'New Caledonia',
    labelCoords: [165.6, -21.2],
    phases: [
      { start: '1931-09-01', end: '1940-09-18', alignment: 'allied', occupier: null, officialName: 'French New Caledonia', statusLabel: 'French South Pacific Colony', leader: 'French Colonial Administration', summary: 'Nickel-rich French South Pacific island positioned directly across the vital shipping lane between the United States and Australia.', keyFact: 'New Caledonia held some of the world’s largest nickel deposits—essential for armor plate.' },
      { start: '1940-09-19', end: '1946-12-31', alignment: 'allied', occupier: null, officialName: 'Free French New Caledonia (COMSOPAC HQ)', statusLabel: 'Free French & U.S. South Pacific Fleet Base', leader: 'Free France / Adm. William Halsey (Nouméa HQ)', summary: 'Rallied decisively to General de Gaulle’s Free France in September 1940—never occupied by Germany or Japan—and served as Admiral Halsey’s main South Pacific Command headquarters during the Guadalcanal and Solomons campaigns!', keyFact: 'More than 1 million U.S. and Allied personnel staged through Free French New Caledonia during the Pacific War.' },
    ],
  },
  {
    id: '368',
    iso3: 'IRQ',
    name: 'Iraq',
    labelCoords: [43.7, 33.2],
    phases: [
      { start: '1931-09-01', end: '1941-04-01', alignment: 'neutral_pro_allied', occupier: null, officialName: 'Kingdom of Iraq', statusLabel: 'Independent Kingdom (Anglo-Iraqi Treaty & Kirkuk Oil)', leader: 'King Faisal I -> King Ghazi -> Regent Abd al-Ilah', summary: 'Gaining formal independence from Britain in October 1932, Iraq hosts vital RAF bases at Habbaniya and Basra plus the Kirkuk-to-Haifa oil pipeline supplying Britain’s Mediterranean Fleet.', keyFact: 'Iraqi crude oil pumped through the Kirkuk pipeline fueled Royal Navy ships guarding Suez and Malta.' },
      { start: '1941-04-02', end: '1941-05-31', alignment: 'contested', occupier: null, officialName: 'Kingdom of Iraq (Anglo-Iraqi War)', statusLabel: 'Pro-Axis Golden Square Coup & May 1941 Fighting', leader: 'Rashid Ali al-Gaylani vs British Habforce & RAF Habbaniya', summary: 'Pro-Axis nationalist officers seize Baghdad and besiege RAF Habbaniya while Luftwaffe aircraft stage through Vichy Syria—before British, Indian, and Arab Legion columns relieve Habbaniya and secure Baghdad on May 31!', keyFact: 'Securing Iraq in May 1941 prevented Germany from linking up with Middle Eastern oil fields and opened the back door to the Persian Corridor.' },
      { start: '1941-06-01', end: '1945-09-02', alignment: 'allied', occupier: 'western_allies', officialName: 'Kingdom of Iraq (Allied Paiforce Supply Corridor)', statusLabel: 'Allied Oil & Basra Lend-Lease Corridor (War Declared Jan 1943)', leader: 'Regent Abd al-Ilah / PM Nuri al-Said', summary: 'British Paiforce guards Iraq’s oilfields and port of Basra as a vital Lend-Lease gateway to the USSR; Iraq formally declares war on the Axis on January 16, 1943.', keyFact: 'Iraq was the first independent Arab nation to declare war on the Axis powers.' },
      { start: '1945-09-03', end: '1946-12-31', alignment: 'allied', occupier: null, officialName: 'Kingdom of Iraq', statusLabel: 'Post-War Sovereign Kingdom & UN Founder', leader: 'Regent Abd al-Ilah', summary: 'Emerges as a founding member of both the Arab League (1945) and the United Nations as British wartime garrisons draw down.', keyFact: 'Basra and Kirkuk remained linchpins of post-war Middle Eastern geopolitics.' },
    ],
  },
  {
    id: '626',
    iso3: 'TLS',
    name: 'Portuguese Timor',
    labelCoords: [125.7, -8.8],
    phases: [
      { start: '1931-09-01', end: '1941-12-16', alignment: 'neutral', occupier: null, officialName: 'Portuguese Timor', statusLabel: 'Neutral Portuguese Colony', leader: 'Portuguese Governor Manuel de Abreu Ferreira de Carvalho', summary: 'Eastern half of Timor island governed by neutral Portugal barely 450 miles north of Darwin, Australia.', keyFact: 'Despite Portuguese neutrality, Timor’s proximity to northern Australia made it a flashpoint immediately after Pearl Harbor.' },
      { start: '1941-12-17', end: '1942-02-19', alignment: 'contested', occupier: null, officialName: 'Portuguese Timor (Allied Pre-emptive Landing)', statusLabel: 'Australian-Dutch Sparrow Force Deployed', leader: 'Allied Sparrow Force / Portuguese Administration', summary: 'Over Lisbon’s diplomatic protest, Australian and Dutch troops land at Dili to deny Timor’s airfields to advancing Japanese forces.', keyFact: 'Set the stage for one of the most remarkable jungle guerrilla campaigns of the Pacific War.' },
      { start: '1942-02-20', end: '1945-09-10', alignment: 'axis', occupier: 'japan', officialName: 'Japanese-Occupied Timor', statusLabel: 'Japanese Occupation & Sparrow Force Guerrilla War', leader: 'Imperial Japanese Army vs Australian & Timorese Guerrillas', summary: 'Japan invades on February 20, 1942, yet ~400 Australian commandos aided heroically by Timorese civilians wage a year-long mountain guerrilla war tying down an entire Japanese division—at catastrophic civilian cost.', keyFact: 'Between 40,000 and 70,000 East Timorese civilians perished during Japanese occupation and reprisals.' },
      { start: '1945-09-11', end: '1946-12-31', alignment: 'neutral', occupier: null, officialName: 'Portuguese Timor', statusLabel: 'Returned to Portuguese Administration', leader: 'Portuguese Colonial Administration', summary: 'Following Japan’s surrender to Australian forces at Kupang on September 11, 1945, eastern Timor reverts to Portuguese colonial rule.', keyFact: 'Devastated Dili required years of post-war reconstruction.' },
    ],
  },
  {
    id: '180',
    iso3: 'COD',
    name: 'Belgian Congo',
    labelCoords: [23.6, -2.9],
    phases: [
      { start: '1931-09-01', end: '1940-05-09', alignment: 'neutral', occupier: null, officialName: 'Belgian Congo', statusLabel: 'Mineral-Rich Belgian Colony (Katanga)', leader: 'Gov.-Gen. Pierre Ryckmans', summary: 'Vast central African colony holding rich Katanga copper, tin, cobalt, rubber, and the world’s highest-grade uranium deposit at Shinkolobwe.', keyFact: 'In 1939, Belgian mining director Edgar Sengier quietly stockpiled 1,200 tons of Congolese uranium ore in Staten Island, New York—keeping it out of Nazi hands!' },
      { start: '1940-05-10', end: '1945-09-02', alignment: 'allied', occupier: null, officialName: 'Belgian Congo (Free Belgian Allied Arsenal)', statusLabel: 'Manhattan Project Uranium & Allied Raw Materials Hub', leader: 'Gov.-Gen. Pierre Ryckmans / Belgian Government-in-Exile', summary: 'Staying loyal to the Belgian government-in-exile after Germany occupies Brussels, the Belgian Congo supplies the majority of the uranium ore powering the Manhattan Project alongside critical rubber, copper, and tin—while its Force Publique fights in East Africa!', keyFact: 'High-grade uranium ore mined at Shinkolobwe in Katanga was used in the atomic bombs built by the Manhattan Project.' },
      { start: '1945-09-03', end: '1946-12-31', alignment: 'allied', occupier: null, officialName: 'Belgian Congo', statusLabel: 'Post-War Colony & Strategic Uranium Source', leader: 'Belgian Colonial Administration', summary: 'Enters the post-war era as a closely guarded Cold War supplier of nuclear uranium while wartime forced-labor strains fuel rising Congolese nationalism.', keyFact: 'Wartime industrialization rapidly expanded urban centers like Léopoldville and Élisabethville.' },
    ],
  },
  {
    id: '591',
    iso3: 'PAN',
    name: 'Panama',
    labelCoords: [-80.1, 8.6],
    phases: [
      { start: '1931-09-01', end: '1941-12-06', alignment: 'neutral_pro_allied', occupier: null, officialName: 'Republic of Panama & U.S. Canal Zone', statusLabel: 'Hemispheric Two-Ocean Chokepoint', leader: 'Panamanian Republic / U.S. Panama Canal Department', summary: 'Home to the U.S.-operated Panama Canal linking the Atlantic and Pacific oceans—heavily fortified with anti-aircraft batteries, radar, and barrage balloons as global war looms.', keyFact: 'Without the Panama Canal, warships shifting from New York to Pearl Harbor had to sail an extra 13,000 kilometers around Cape Horn.' },
      { start: '1941-12-07', end: '1945-09-02', alignment: 'allied', occupier: null, officialName: 'Republic of Panama (Allied Canal Artery)', statusLabel: 'Vital Two-Ocean Naval & Supply Lifeline', leader: 'Pres. Ricardo Adolfo de la Guardia / U.S. Caribbean Defense Cmd', summary: 'Declares war immediately after Pearl Harbor and leases 130+ defense sites to the U.S. Over 5,300 Allied warships and 8,500 troop and supply ships transit the Canal—making it a top target of planned Japanese submarine-launched aircraft raids!', keyFact: 'Every U.S. Essex-class aircraft carrier was specifically designed narrow enough ("Panamax") to squeeze through the Panama Canal locks with inches to spare.' },
      { start: '1945-09-03', end: '1946-12-31', alignment: 'allied', occupier: null, officialName: 'Republic of Panama', statusLabel: 'Post-War Republic & UN Founding Member', leader: 'Pres. Enrique A. Jiménez', summary: 'Joins the United Nations as a founding member while negotiating the return of temporary wartime U.S. defense bases outside the Canal Zone.', keyFact: 'Over 100,000 U.S. troops passed through or guarded the Canal corridor during WWII.' },
    ],
  },
  {
    id: '032',
    iso3: 'ARG',
    name: 'Argentina',
    labelCoords: [-64.0, -34.6],
    phases: [
      { start: '1931-09-01', end: '1945-03-26', alignment: 'neutral', occupier: null, officialName: 'Argentine Republic', statusLabel: 'Neutral Agricultural Exporter (River Plate Theater)', leader: 'Pres. Roberto Ortiz -> Ramón Castillo -> Military Junta', summary: 'Maintains official neutrality through most of WWII despite intense U.S. diplomatic pressure, yet feeds Britain with millions of tons of chilled beef and wheat while the German pocket battleship Admiral Graf Spee is scuttled right off the River Plate in Dec 1939.', keyFact: 'Over 4,000 Argentine volunteers served in the British RAF and Royal Navy (including No. 164 Argentine-British Squadron) despite official neutrality.' },
      { start: '1945-03-27', end: '1946-12-31', alignment: 'allied', occupier: null, officialName: 'Argentine Republic', statusLabel: 'Declared War on Axis (Mar 1945) — UN Founder', leader: 'Gen. Edelmiro Farrell -> Pres. Juan Perón (from June 1946)', summary: 'Declares war on Germany and Japan on March 27, 1945 to join the United Nations; emerges economically prosperous from wartime food exports as Juan Perón wins the 1946 presidential election.', keyFact: 'Argentina’s post-war wealth made it a major destination for European migrants—and controversially sheltered fleeing Nazi fugitives.' },
    ],
  },
  {
    id: '862',
    iso3: 'VEN',
    name: 'Venezuela',
    labelCoords: [-66.6, 7.1],
    phases: [
      { start: '1931-09-01', end: '1942-02-15', alignment: 'neutral_pro_allied', occupier: null, officialName: 'United States of Venezuela', statusLabel: 'Top Allied Petroleum Exporter (Lake Maracaibo)', leader: 'Gen. Eleazar López Contreras -> Isaías Medina Angarita', summary: 'World’s largest oil exporter during WWII: Lake Maracaibo crude refined on nearby Aruba and Curaçao supplies roughly 60% of the fuel powering Britain’s Royal Navy, RAF, and North African forces!', keyFact: 'Without Venezuelan oil, Britain’s military machines could not have kept fighting after 1940.' },
      { start: '1942-02-16', end: '1945-02-14', alignment: 'neutral_pro_allied', occupier: null, officialName: 'Venezuela (Battle of the Caribbean Oil Lifeline)', statusLabel: 'Targeted by U-Boat Operation Neuland (1942)', leader: 'President Isaías Medina Angarita', summary: 'On February 16, 1942, German U-boats strike the Caribbean in Operation Neuland—sinking Venezuelan tankers and shelling Aruba’s refineries! Venezuela cooperates closely with U.S. Caribbean patrols to keep Allied fuel flowing.', keyFact: 'The 1943 Hydrocarbons Law gave Venezuela a landmark 50–50 share of its wartime oil boom revenues.' },
      { start: '1945-02-15', end: '1946-12-31', alignment: 'allied', occupier: null, officialName: 'Venezuela', statusLabel: 'Declared War on Axis (Feb 1945) — UN Founder', leader: 'Isaías Medina Angarita -> Rómulo Betancourt', summary: 'Declares a state of belligerency against Germany and Japan in February 1945 and becomes a founding member of the United Nations.', keyFact: 'Venezuelan petroleum production surged past 1 million barrels per day by the war’s end.' },
    ],
  },
  {
    id: '682',
    iso3: 'SAU',
    name: 'Saudi Arabia',
    labelCoords: [45.0, 24.0],
    phases: [
      { start: '1931-09-01', end: '1945-02-28', alignment: 'neutral', occupier: null, officialName: 'Kingdom of Saudi Arabia', statusLabel: 'Neutral Desert Kingdom & Emerging Oil Partner', leader: 'King Abdulaziz (Ibn Saud)', summary: 'Unified as a kingdom in 1932 and discovering vast commercial oil at Dammam in 1938, Saudi Arabia stays neutral during wartime before King Ibn Saud meets President Roosevelt aboard USS Quincy in Egypt’s Great Bitter Lake on February 14, 1945.', keyFact: 'The February 1945 FDR–Ibn Saud meeting aboard USS Quincy laid the foundation for the modern U.S.–Saudi strategic oil partnership.' },
      { start: '1945-03-01', end: '1946-12-31', alignment: 'allied', occupier: null, officialName: 'Kingdom of Saudi Arabia', statusLabel: 'Declared War on Axis (Mar 1945) — UN Founder', leader: 'King Abdulaziz (Ibn Saud)', summary: 'Declares war on Germany and Japan on March 1, 1945 (excluding the holy cities of Mecca and Medina), signs the United Nations Charter in San Francisco, and expands oil production with Aramco.', keyFact: 'Saudi Arabia was one of the 50 original signatories of the United Nations Charter in June 1945.' },
    ],
  },
];

// Global colonial / regional aliases mapped to parent profiles so every major WWII landmass is richly inspectable!
export const GLOBAL_COUNTRY_ALIASES: Record<string, string> = {
  '586': '356', // Pakistan -> British India (1931-1946)
  '050': '356', // Bangladesh -> British India (1931-1946)
  '144': '356', // Ceylon -> British India / Indian Ocean theater
  '116': '704', // Cambodia -> French Indochina
  '418': '704', // Laos -> French Indochina
  '096': '458', // Brunei -> British Malaya/Borneo
  '232': '231', // Eritrea -> East Africa theater
  '706': '231', // Somalia -> East Africa theater
  '422': '760', // Lebanon -> Syria & Lebanon Levant theater
  '120': '148', // Cameroon -> Free French Equatorial Africa
  '178': '148', // Congo -> Free French Equatorial Africa
  '140': '148', // Central African Republic -> Free French Equatorial Africa
  '266': '148', // Gabon -> Free French Equatorial Africa
  '729': '818', // Anglo-Egyptian Sudan -> Egypt/Suez theater
  '728': '818', // South Sudan (part of Anglo-Egyptian Sudan 1899-1956) -> Egypt/Suez theater
  '404': '826', // Kenya (British East Africa Crown Colony) -> British Empire
  '242': '826', // Fiji (British Crown Colony & Allied South Pacific base) -> British Empire
  '548': '540', // New Hebrides / Vanuatu (Anglo-French Condominium / Espiritu Santo) -> Free French South Pacific
  '860': '643', // Uzbek SSR -> USSR
  '795': '643', // Turkmen SSR -> USSR
  '417': '643', // Kirghiz SSR -> USSR
  '762': '643', // Tajik SSR -> USSR
};
