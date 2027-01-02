import { MilitaryUnit, UnitStatus } from '../types/ww2';
import { lerp, parseDateToDay } from '../utils/time';
import { GLOBAL_MILITARY_UNITS } from './globalUnits';

const EUROPEAN_MILITARY_UNITS: MilitaryUnit[] = [
  // =========================================================================
  // GERMAN PANZER, ARMY GROUPS & FIELD ARMIES
  // =========================================================================
  {
    id: 'ger-xix-panzer',
    name: 'XIX Panzer Corps / 2nd Panzer Group (Guderian)',
    shortCode: '2. PzGr',
    faction: 'germany',
    branch: 'panzer',
    echelon: 'XXX',
    commander: 'Gen. Heinz Guderian',
    strength: '~1,000 tanks (3 Panzer + Motorized Divs)',
    theater: 'west',
    startDate: '1939-09-01',
    endDate: '1942-02-01',
    description: 'The spearhead of German Blitzkrieg doctrine: crushed Polish defenses in the Corridor, crossed the Meuse at Sedan, raced 200 miles to the English Channel in 10 days, then drove through Minsk and Smolensk toward Moscow.',
    classroomNote: 'Guderian pioneered radio-coordinated tank thrusts supported by Stuka dive-bombers, moving so fast that French generals’ paper orders were obsolete before they arrived.',
    waypoints: [
      { date: '1939-09-01', lon: 16.8, lat: 53.6, status: 'attacking', note: 'Cutting Polish Corridor' },
      { date: '1939-09-17', lon: 23.6, lat: 52.1, status: 'attacking', note: 'Brest-Litovsk linkup with Red Army' },
      { date: '1939-11-15', lon: 7.4, lat: 50.3, status: 'staging', note: 'Redeployed to Eifel / Ardennes' },
      { date: '1940-05-10', lon: 6.1, lat: 49.9, status: 'attacking', note: 'Entering Ardennes Forest' },
      { date: '1940-05-14', lon: 4.94, lat: 49.70, status: 'attacking', note: 'Breakthrough across Meuse at Sedan!' },
      { date: '1940-05-20', lon: 1.83, lat: 50.10, status: 'attacking', note: 'Reaches English Channel at Abbeville — Allies cut in half!' },
      { date: '1940-05-25', lon: 2.10, lat: 50.85, status: 'attacking', note: 'Halted outside Dunkirk by Hitler’s Stop Order' },
      { date: '1940-06-17', lon: 6.3, lat: 47.0, status: 'attacking', note: 'Reaches Swiss border trapping Maginot Line from behind!' },
      { date: '1941-05-15', lon: 23.1, lat: 52.0, status: 'staging', note: 'Staging on Bug River for Barbarossa' },
      { date: '1941-06-28', lon: 27.6, lat: 53.9, status: 'attacking', note: 'Encircles Minsk' },
      { date: '1941-07-16', lon: 32.0, lat: 54.8, status: 'attacking', note: 'Captures Smolensk' },
      { date: '1941-09-15', lon: 33.1, lat: 50.4, status: 'attacking', note: 'Pivots south to close giant Kiev encirclement' },
      { date: '1941-11-28', lon: 37.6, lat: 54.2, status: 'attacking', note: 'Frozen outside Tula south of Moscow' },
      { date: '1942-01-25', lon: 35.4, lat: 53.4, status: 'retreating', note: 'Driven back in Moscow winter counteroffensive' },
    ],
  },
  {
    id: 'ger-7-panzer',
    name: '7th Panzer "Ghost Division" (Rommel)',
    shortCode: '7. PzD',
    faction: 'germany',
    branch: 'panzer',
    echelon: 'XX',
    commander: 'Maj. Gen. Erwin Rommel',
    strength: '~225 tanks (incl. Czech Pz 38t)',
    theater: 'west',
    startDate: '1940-05-01',
    endDate: '1940-07-15',
    description: 'Nicknamed the "Ghost Division" because it drove so fast that neither Allied intelligence nor German High Command knew where it was—crossing the Meuse at Dinant and racing to Cherbourg.',
    classroomNote: 'Many of Rommel’s tanks in France were actually Czech-built Panzer 38(t) tanks seized after Germany occupied Prague in March 1939.',
    waypoints: [
      { date: '1940-05-01', lon: 6.6, lat: 50.4, status: 'staging' },
      { date: '1940-05-13', lon: 4.91, lat: 50.26, status: 'attacking', note: 'Crosses Meuse at Dinant' },
      { date: '1940-05-21', lon: 2.77, lat: 50.29, status: 'attacking', note: 'Repels British tank counterattack at Arras' },
      { date: '1940-06-10', lon: 1.09, lat: 49.44, status: 'attacking', note: 'Crosses Seine near Rouen' },
      { date: '1940-06-19', lon: -1.62, lat: 49.64, status: 'attacking', note: 'Captures port of Cherbourg!' },
      { date: '1940-07-15', lon: -0.5, lat: 45.0, status: 'defending' },
    ],
  },
  {
    id: 'ger-6-army',
    name: 'German 6th Army (Paulus)',
    shortCode: '6. Armee',
    faction: 'germany',
    branch: 'infantry',
    echelon: 'XXXX',
    commander: 'Gen. Walter von Reichenau -> FM Friedrich Paulus',
    strength: '~280,000 troops',
    theater: 'east',
    startDate: '1940-05-01',
    endDate: '1943-02-02',
    description: 'Fought in Belgium, Ukraine, and Kharkov before marching into the meat-grinder of Stalingrad—where Soviet Operation Uranus encircled and destroyed the entire army.',
    classroomNote: 'The surrender of Field Marshal Paulus and 91,000 starving survivors at Stalingrad on Feb 2, 1943 shattered the myth of German invincibility.',
    waypoints: [
      { date: '1940-05-01', lon: 6.2, lat: 51.1, status: 'staging' },
      { date: '1940-05-18', lon: 4.35, lat: 50.85, status: 'attacking', note: 'Captures Brussels' },
      { date: '1940-06-20', lon: 1.8, lat: 47.9, status: 'moving' },
      { date: '1941-06-22', lon: 24.0, lat: 50.8, status: 'attacking', note: 'Barbarossa — Army Group South' },
      { date: '1941-09-19', lon: 30.52, lat: 50.45, status: 'attacking', note: 'Captures Kiev' },
      { date: '1942-05-25', lon: 36.2, lat: 49.9, status: 'attacking', note: 'Wins Second Battle of Kharkov' },
      { date: '1942-08-23', lon: 44.3, lat: 48.8, status: 'attacking', note: 'Reaches Volga River at Stalingrad' },
      { date: '1942-11-23', lon: 44.51, lat: 48.71, status: 'encircled', note: 'ENCIRCLED inside Stalingrad by Operation Uranus!' },
      { date: '1943-02-02', lon: 44.51, lat: 48.71, status: 'surrendered', note: '6th Army surrenders — turning point of WWII!' },
    ],
  },
  {
    id: 'ger-1-panzer-army',
    name: '1st Panzer Group / Army (Kleist -> Hube)',
    shortCode: '1. PzArm',
    faction: 'germany',
    branch: 'panzer',
    echelon: 'XXXX',
    commander: 'FM Ewald von Kleist -> Gen. Eberhard von Mackensen -> Gen. Hans-Valentin Hube -> Gen. Gotthard Heinrici',
    strength: '~800 tanks',
    theater: 'east',
    startDate: '1941-04-06',
    endDate: '1944-09-01',
    description: 'Spearheaded the invasion of Yugoslavia, conquered southern Ukraine and Rostov, drove all the way to the Caucasus oil fields in 1942, then fought desperate retreats across Ukraine.',
    classroomNote: 'Hitler’s 1942 Case Blue split German forces toward BOTH Stalingrad and the Caucasus oil fields—stretching Axis supply lines past the breaking point.',
    waypoints: [
      { date: '1941-04-06', lon: 22.8, lat: 43.0, status: 'attacking', note: 'Invades Yugoslavia toward Belgrade' },
      { date: '1941-04-12', lon: 20.45, lat: 44.82, status: 'attacking', note: 'Captures Belgrade' },
      { date: '1941-06-22', lon: 24.1, lat: 50.3, status: 'attacking', note: 'Barbarossa Southern Spearhead' },
      { date: '1941-09-16', lon: 33.4, lat: 49.6, status: 'attacking', note: 'Closes Kiev encirclement from the south' },
      { date: '1941-11-20', lon: 39.7, lat: 47.2, status: 'attacking', note: 'Reaches Rostov-on-Don' },
      { date: '1942-08-25', lon: 43.2, lat: 44.2, status: 'attacking', note: 'Deepest Axis push into Caucasus foothills!' },
      { date: '1943-02-15', lon: 37.8, lat: 48.0, status: 'retreating', note: 'Escapes Caucasus trap after Stalingrad' },
      { date: '1944-03-28', lon: 26.6, lat: 48.8, status: 'encircled', note: 'Escapes Kamenets-Podolsky pocket' },
      { date: '1944-08-20', lon: 22.0, lat: 49.7, status: 'defending', note: 'Carpathian defenses' },
    ],
  },
  {
    id: 'ger-4-panzer-army',
    name: '4th Panzer Group / Army (Hoepner / Hoth / Raus)',
    shortCode: '4. PzArm',
    faction: 'germany',
    branch: 'panzer',
    echelon: 'XXXX',
    commander: 'Gen. Erich Hoepner -> Gen. Hermann Hoth -> Gen. Erhard Raus -> Gen. Fritz-Hubert Gräser',
    strength: '~900 tanks (peak Kursk)',
    theater: 'east',
    startDate: '1941-06-22',
    endDate: '1945-04-30',
    description: 'Drove through the Baltics to Leningrad, shifted to Moscow, led the failed attempt to relieve Stalingrad, and spearheaded the massive southern armored clash at Kursk (Prokhorovka).',
    classroomNote: 'At the Battle of Kursk (July 1943), 4th Panzer Army collided with Soviet tank armies in the largest armored battle in human history.',
    waypoints: [
      { date: '1941-06-22', lon: 22.5, lat: 55.2, status: 'attacking', note: 'Barbarossa North — Baltics' },
      { date: '1941-09-08', lon: 30.1, lat: 59.7, status: 'attacking', note: 'Reaches outskirts of Leningrad' },
      { date: '1941-11-25', lon: 36.8, lat: 56.1, status: 'attacking', note: '20 miles from Moscow in -30°C frost!' },
      { date: '1942-08-15', lon: 43.8, lat: 48.3, status: 'attacking', note: 'Approaches Stalingrad from southwest' },
      { date: '1942-12-20', lon: 43.6, lat: 47.9, status: 'attacking', note: 'Winter Storm relief attempt halted 30 miles from Stalingrad' },
      { date: '1943-07-12', lon: 36.7, lat: 51.0, status: 'attacking', note: 'Battle of Kursk / Prokhorovka tank clash!' },
      { date: '1943-11-06', lon: 29.8, lat: 50.3, status: 'retreating', note: 'Driven west of Kiev' },
      { date: '1945-01-12', lon: 20.6, lat: 50.8, status: 'defending', note: 'Shattered by Vistula-Oder Offensive' },
      { date: '1945-04-20', lon: 14.3, lat: 51.5, status: 'retreating', note: 'Final retreat toward Dresden' },
    ],
  },
  {
    id: 'ger-ag-center',
    name: 'Army Group Center (Bock -> Kluge -> Busch -> Model)',
    shortCode: 'HG Mitte',
    faction: 'germany',
    branch: 'infantry',
    echelon: 'AG',
    commander: 'FM Fedor von Bock -> FM Günther von Kluge -> FM Ernst Busch -> FM Walter Model -> FM Ferdinand Schörner',
    strength: '~800,000 troops (shattered June 1944)',
    theater: 'east',
    startDate: '1941-06-22',
    endDate: '1945-05-08',
    description: 'Germany’s main Eastern Front force aimed at Moscow. In June 1944, Soviet Operation Bagration obliterated 28 of its 34 divisions in just five weeks.',
    classroomNote: 'While American students focus on D-Day (June 6, 1944), Operation Bagration launched 16 days later destroyed an entire German Army Group—killing or capturing ~400,000 troops.',
    waypoints: [
      { date: '1941-06-22', lon: 23.8, lat: 52.7, status: 'attacking' },
      { date: '1941-11-20', lon: 35.8, lat: 55.6, status: 'attacking', note: 'Operation Typhoon toward Moscow' },
      { date: '1942-06-01', lon: 34.0, lat: 55.9, status: 'defending', note: 'Rzhev "Meat Grinder" salient' },
      { date: '1943-07-05', lon: 35.8, lat: 52.4, status: 'attacking', note: 'Northern pincer at Kursk' },
      { date: '1944-06-22', lon: 29.8, lat: 54.4, status: 'defending', note: 'Struck by Soviet Operation Bagration!' },
      { date: '1944-07-05', lon: 27.6, lat: 53.9, status: 'encircled', note: 'Encircled east of Minsk — catastrophic collapse!' },
      { date: '1944-08-15', lon: 21.3, lat: 52.4, status: 'retreating', note: 'Rebuilds line along Vistula near Warsaw' },
      { date: '1945-02-15', lon: 16.5, lat: 51.0, status: 'retreating', note: 'Silesia retreat' },
      { date: '1945-05-05', lon: 14.9, lat: 50.1, status: 'surrendered', note: 'Final holdouts in Bohemia' },
    ],
  },
  {
    id: 'ger-ag-north',
    name: 'Army Group North / Courland (Leeb -> Schörner)',
    shortCode: 'HG Nord',
    faction: 'germany',
    branch: 'infantry',
    echelon: 'AG',
    commander: 'FM Wilhelm von Leeb -> Gen. Ferdinand Schörner',
    strength: '~450,000 -> 200,000 trapped in Courland',
    theater: 'east',
    startDate: '1941-06-22',
    endDate: '1945-05-08',
    description: 'Conquered the Baltic states and besieged Leningrad for 872 days before being pushed back and cut off in Latvia’s Courland Peninsula for the final 7 months of the war.',
    classroomNote: 'Hitler refused to evacuate 200,000 troops trapped in Courland even when Berlin itself was being stormed!',
    waypoints: [
      { date: '1941-06-22', lon: 21.8, lat: 55.4, status: 'attacking' },
      { date: '1941-09-10', lon: 30.2, lat: 59.5, status: 'attacking', note: 'Locks Leningrad in 872-day siege' },
      { date: '1944-01-27', lon: 28.5, lat: 58.6, status: 'retreating', note: 'Leningrad siege finally broken' },
      { date: '1944-10-12', lon: 21.8, lat: 56.8, status: 'encircled', note: 'Cut off in Courland Pocket (Latvia) until V-E Day!' },
      { date: '1945-05-08', lon: 21.8, lat: 56.8, status: 'surrendered' },
    ],
  },
  {
    id: 'ger-15-army',
    name: 'German 15th Army (Pinned at Pas-de-Calais)',
    shortCode: '15. Armee',
    faction: 'germany',
    branch: 'fortress',
    echelon: 'XXXX',
    commander: 'Gen. Hans von Salmuth',
    strength: '19 Divisions (Deceived by Fortitude!)',
    theater: 'west',
    startDate: '1943-06-01',
    endDate: '1944-11-15',
    description: 'Hitler’s strongest coastal defense army in Western Europe—kept frozen around Pas-de-Calais for 7 crucial weeks AFTER D-Day because Allied Operation Fortitude fooled Germany into thinking Normandy was just a decoy!',
    classroomNote: 'Compare 15th Army’s position at Calais with Patton’s phantom FUSAG army right across the Channel in Kent—one of history’s greatest intelligence triumphs.',
    waypoints: [
      { date: '1943-06-01', lon: 2.1, lat: 50.85, status: 'defending', note: 'Guarding Pas-de-Calais Atlantic Wall' },
      { date: '1944-06-06', lon: 2.0, lat: 50.88, status: 'defending', note: 'Held at Calais — fooled by Operation Fortitude!' },
      { date: '1944-07-28', lon: 1.9, lat: 50.7, status: 'defending', note: 'Finally allowed to send divisions too late' },
      { date: '1944-09-12', lon: 4.1, lat: 51.5, status: 'retreating', note: 'Retreats across Scheldt estuary into Holland' },
      { date: '1944-11-10', lon: 5.2, lat: 51.7, status: 'defending' },
    ],
  },
  {
    id: 'ger-panzer-normandy',
    name: 'Panzer Group West (21st & 12th SS Panzer)',
    shortCode: 'PzGr West',
    faction: 'germany',
    branch: 'panzer',
    echelon: 'XXX',
    commander: 'FM Erwin Rommel / Gen. Heinrich Eberbach',
    strength: '~700 tanks (crushed at Falaise)',
    theater: 'west',
    startDate: '1944-05-01',
    endDate: '1944-08-25',
    description: 'German armored reserves counterattacking the Normandy beaches around Caen, locked in grinding combat before being largely encircled and wrecked in the Falaise Pocket.',
    classroomNote: 'Because Hitler personally controlled key Panzer reserves—and was asleep on D-Day morning—vital tanks were delayed during the critical first hours.',
    waypoints: [
      { date: '1944-05-01', lon: 0.4, lat: 49.0, status: 'staging', note: 'Waiting in Normandy reserve' },
      { date: '1944-06-07', lon: -0.37, lat: 49.18, status: 'attacking', note: 'Counterattacking British/Canadians near Caen' },
      { date: '1944-08-07', lon: -0.94, lat: 48.65, status: 'attacking', note: 'Mortain counterattack fails under Allied fighter-bombers' },
      { date: '1944-08-18', lon: -0.15, lat: 48.85, status: 'encircled', note: 'Trapped and shattered in the Falaise Pocket!' },
      { date: '1944-08-25', lon: 1.3, lat: 49.3, status: 'retreating' },
    ],
  },
  {
    id: 'ger-5-6-panzer-bulge',
    name: '5th & 6th Panzer Armies (Ardennes / Bulge)',
    shortCode: '5/6 PzArm',
    faction: 'germany',
    branch: 'panzer',
    echelon: 'XXXX',
    commander: 'Gen. Hasso von Manteuffel & Sepp Dietrich',
    strength: '250,000 troops, ~1,000 tanks (King Tigers)',
    theater: 'west',
    startDate: '1944-12-01',
    endDate: '1945-04-20',
    description: 'Hitler’s last desperate gamble in the West: striking silently through the fog-bound Ardennes Forest on Dec 16, 1944 to split the US and British armies and seize Antwerp. Halted at Elsenborn Ridge, Bastogne, and Celles when fuel ran dry and skies cleared.',
    classroomNote: 'Germany stripped its last strategic fuel and tank reserves for the Battle of the Bulge—leaving the Eastern Front wide open for the Soviet Vistula-Oder steamroller in Jan 1945.',
    waypoints: [
      { date: '1944-12-01', lon: 6.7, lat: 50.35, status: 'staging', note: 'Secretly massing in Eifel forests under radio silence' },
      { date: '1944-12-16', lon: 6.2, lat: 50.20, status: 'attacking', note: 'WATCH ON THE RHINE — Battle of the Bulge erupts!' },
      { date: '1944-12-24', lon: 5.05, lat: 50.22, status: 'attacking', note: 'Deepest point of the Bulge (4 miles from Meuse River) — out of fuel!' },
      { date: '1945-01-16', lon: 6.1, lat: 50.15, status: 'retreating', note: 'Driven back across the Siegfried Line' },
      { date: '1945-04-05', lon: 7.45, lat: 51.45, status: 'encircled', note: 'Trapped in the Ruhr Pocket — 317,000 surrender!' },
      { date: '1945-04-20', lon: 7.45, lat: 51.45, status: 'surrendered' },
    ],
  },
  {
    id: 'ger-10-army-italy',
    name: 'German 10th Army (Vietinghoff / under Kesselring)',
    shortCode: '10. Armee',
    faction: 'germany',
    branch: 'mountain',
    echelon: 'XXXX',
    commander: 'Gen. Heinrich von Vietinghoff -> Gen. Traugott Herr (under FM Albert Kesselring)',
    strength: '~200,000 troops',
    theater: 'mediterranean',
    startDate: '1943-09-08',
    endDate: '1945-05-02',
    description: 'Masterfully exploited Italy’s steep mountains and narrow rivers along the Gustav Line (Monte Cassino) and Gothic Line to tie down massive Allied forces until May 1945.',
    classroomNote: 'Winston Churchill called Italy the "soft underbelly" of Europe, but American soldiers joked it turned out to be a "tough old gut."',
    waypoints: [
      { date: '1943-09-08', lon: 14.8, lat: 40.7, status: 'defending', note: 'Counterattacks Salerno beachhead' },
      { date: '1943-11-15', lon: 13.82, lat: 41.49, status: 'defending', note: 'Fortifies Monte Cassino / Gustav Line' },
      { date: '1944-05-20', lon: 13.4, lat: 41.7, status: 'retreating', note: 'Gustav Line finally breached' },
      { date: '1944-09-10', lon: 11.4, lat: 44.1, status: 'defending', note: 'Holds Gothic Line through winter 1944-45' },
      { date: '1945-05-02', lon: 11.3, lat: 46.2, status: 'surrendered', note: 'Surrenders in Northern Italy' },
    ],
  },
  {
    id: 'ger-7-flieger-airborne',
    name: 'German 7th Flieger Division (Fallschirmjäger)',
    shortCode: '7. Flg',
    faction: 'germany',
    branch: 'airborne',
    echelon: 'XX',
    commander: 'Gen. Kurt Student',
    strength: '~10,000 elite paratroopers & glider troops',
    theater: 'mediterranean',
    startDate: '1940-05-09',
    endDate: '1941-06-15',
    description: 'Pioneered combat parachute and glider warfare at Fort Eben-Emael, Rotterdam, and the massive airborne conquest of Crete (Operation Merkur).',
    classroomNote: 'Germany’s shocking airborne drops in 1940–41 directly inspired the United States to create the 82nd and 101st Airborne Divisions!',
    waypoints: [
      { date: '1940-05-09', lon: 6.9, lat: 50.9, status: 'staging' },
      { date: '1940-05-10', lon: 5.68, lat: 50.80, status: 'airborne_drop', dropOrigin: [6.96, 50.94], note: 'Glider coup de main captures Fort Eben-Emael!' },
      { date: '1940-05-14', lon: 4.48, lat: 51.92, status: 'attacking', note: 'Rotterdam bridges' },
      { date: '1941-05-10', lon: 23.7, lat: 37.9, status: 'staging', note: 'Airfields around Athens staging for Crete' },
      { date: '1941-05-20', lon: 24.02, lat: 35.51, status: 'airborne_drop', dropOrigin: [23.73, 37.98], note: 'OPERATION MERKUR — Largest German paratrooper drop at Crete (Maleme)!' },
      { date: '1941-06-05', lon: 24.8, lat: 35.3, status: 'defending', note: 'Crete won, but heavy casualties end major German drops' },
    ],
  },
  {
    id: 'ger-weserubung',
    name: 'German XXI Corps (Norway Invasion)',
    shortCode: 'XXI. AK',
    faction: 'germany',
    branch: 'mountain',
    echelon: 'XXX',
    commander: 'Gen. Nikolaus von Falkenhorst',
    strength: '~100,000 troops',
    theater: 'north',
    startDate: '1940-04-08',
    endDate: '1940-06-15',
    description: 'Executed Operation Weserübung—simultaneous surprise amphibious and airborne assaults seizing Denmark and every key Norwegian port from Oslo to Narvik.',
    classroomNote: 'Germany struck Norway just hours before British ships planned to mine Norwegian waters.',
    waypoints: [
      { date: '1940-04-08', lon: 10.0, lat: 54.0, status: 'staging' },
      { date: '1940-04-09', lon: 10.75, lat: 59.91, status: 'airborne_drop', dropOrigin: [10.0, 54.0], note: 'Seizes Oslo airport & Norwegian ports!' },
      { date: '1940-05-10', lon: 10.4, lat: 63.4, status: 'attacking', note: 'Trondheim secured' },
      { date: '1940-06-10', lon: 17.43, lat: 68.44, status: 'defending', note: 'Narvik secured — Norway occupied until 1945' },
    ],
  },

  // =========================================================================
  // EARLY WAR ALLIES (POLAND, FRANCE, BEF)
  // =========================================================================
  {
    id: 'pol-armia-poznan',
    name: 'Polish Armia Poznań & Warsaw Defense',
    shortCode: 'Arm.Poz',
    faction: 'poland',
    branch: 'infantry',
    echelon: 'XXXX',
    commander: 'Gen. Tadeusz Kutrzeba',
    strength: '~170,000 troops',
    theater: 'east',
    startDate: '1939-08-25',
    endDate: '1939-10-05',
    description: 'Launched Poland’s daring Bzura counteroffensive—temporarily halting German forces before fighting a heroic siege defense of Warsaw against overwhelming German and Soviet invasions.',
    classroomNote: 'Contrary to Nazi propaganda, Polish cavalry did NOT charge tanks with lances—they fought fiercely as mobile infantry with anti-tank rifles.',
    waypoints: [
      { date: '1939-08-25', lon: 16.9, lat: 52.4, status: 'defending' },
      { date: '1939-09-10', lon: 19.4, lat: 52.1, status: 'attacking', note: 'Battle of the Bzura counterattack' },
      { date: '1939-09-20', lon: 21.01, lat: 52.23, status: 'encircled', note: 'Heroic Siege of Warsaw' },
      { date: '1939-09-28', lon: 21.01, lat: 52.23, status: 'surrendered' },
    ],
  },
  {
    id: 'uk-bef-1940',
    name: 'British Expeditionary Force (BEF)',
    shortCode: 'BEF',
    faction: 'uk',
    branch: 'infantry',
    echelon: 'XXXX',
    commander: 'Gen. Lord Gort',
    strength: '~390,000 troops',
    theater: 'west',
    startDate: '1939-09-10',
    endDate: '1940-06-12',
    description: 'Britain’s entire professional army deployed to northern France. Racing into Belgium on May 10, it was cut off from behind by German Panzers—and miraculously evacuated from Dunkirk beaches.',
    classroomNote: 'Leaving behind almost all its tanks and artillery, the BEF rescued 338,000 trained soldiers at Dunkirk who kept Britain in the war and formed the nucleus of D-Day’s army.',
    waypoints: [
      { date: '1939-09-10', lon: -1.1, lat: 50.8, status: 'staging', note: 'Embarking from southern England' },
      { date: '1939-10-15', lon: 3.06, lat: 50.63, status: 'defending', note: 'Deploying along Franco-Belgian border (Lille)' },
      { date: '1940-05-12', lon: 4.55, lat: 50.82, status: 'moving', note: 'Advances into Belgium (Dyle Plan trap!)' },
      { date: '1940-05-21', lon: 2.77, lat: 50.29, status: 'attacking', note: 'Counterattack at Arras briefly alarms German command' },
      { date: '1940-05-27', lon: 2.38, lat: 51.03, status: 'encircled', note: 'Trapped in Dunkirk Pocket — Operation Dynamo rescue!' },
      { date: '1940-06-05', lon: 1.31, lat: 51.13, status: 'retreating', note: 'Evacuated back to Dover, England!' },
    ],
  },
  {
    id: 'fra-1-army-1940',
    name: 'French 1st & 9th Armies',
    shortCode: '1e Armée',
    faction: 'france',
    branch: 'infantry',
    echelon: 'XXXX',
    commander: 'Gen. Georges Blanchard / Gen. Maurice Gamelin',
    strength: '~600,000 troops',
    theater: 'west',
    startDate: '1939-09-03',
    endDate: '1940-06-22',
    description: 'France’s best mobile forces rushed north into Belgium while weaker reserve units held the Ardennes around Sedan—allowing Guderian’s Panzers to slice behind them.',
    classroomNote: 'French soldiers actually fought heroically—40,000 French troops held the perimeter at Lille and Dunkirk so the British could escape by sea.',
    waypoints: [
      { date: '1939-09-03', lon: 3.8, lat: 50.1, status: 'defending' },
      { date: '1940-05-12', lon: 4.7, lat: 50.5, status: 'moving', note: 'Gembloux Gap tank battle' },
      { date: '1940-05-28', lon: 3.05, lat: 50.62, status: 'encircled', note: 'Heroic Siege of Lille buys 4 days for Dunkirk!' },
      { date: '1940-06-14', lon: 2.35, lat: 48.86, status: 'retreating', note: 'Paris declared open city & occupied' },
      { date: '1940-06-22', lon: 2.0, lat: 47.0, status: 'surrendered', note: 'Armistice signed at Compiègne' },
    ],
  },

  // =========================================================================
  // UK BUILD-UP (OPERATION BOLERO), FORTITUDE DECEPTION & WESTERN LIBERATION
  // =========================================================================
  {
    id: 'us-1-army',
    name: 'U.S. First Army (Bradley -> Hodges)',
    shortCode: '1st US',
    faction: 'usa',
    branch: 'infantry',
    echelon: 'XXXX',
    commander: 'Lt. Gen. Omar Bradley -> Gen. Courtney Hodges',
    strength: '~400,000 troops (Utah & Omaha Beaches)',
    theater: 'west',
    startDate: '1943-09-01',
    endDate: '1945-06-30',
    description: 'Staged across southwestern England during Operation Bolero, stormed Utah and Omaha beaches on D-Day, launched Operation Cobra, liberated Paris, held the northern shoulder of the Bulge, and captured the Remagen Rhine bridge intact!',
    classroomNote: 'Watch US First Army build up in England from late 1943 to June 1944 before leaping across the Channel on D-Day!',
    waypoints: [
      { date: '1943-09-01', lon: -2.6, lat: 51.45, status: 'staging', note: 'Operation Bolero — HQ established in Bristol, England' },
      { date: '1944-05-15', lon: -2.9, lat: 50.70, status: 'staging', note: 'Sealed marshalling camps in Devon & Dorset for D-Day' },
      { date: '1944-06-06', lon: -0.89, lat: 49.37, status: 'attacking', note: 'D-DAY! Storms Omaha & Utah Beaches!' },
      { date: '1944-07-25', lon: -1.10, lat: 49.11, status: 'attacking', note: 'Operation Cobra breakout at Saint-Lô!' },
      { date: '1944-08-25', lon: 2.35, lat: 48.86, status: 'attacking', note: 'Paris Liberated!' },
      { date: '1944-10-21', lon: 6.08, lat: 50.77, status: 'attacking', note: 'Captures Aachen — first German city taken by Allies!' },
      { date: '1944-12-20', lon: 6.05, lat: 50.45, status: 'defending', note: 'Holds northern shoulder of Battle of the Bulge (Elsenborn)' },
      { date: '1945-03-07', lon: 7.24, lat: 50.58, status: 'attacking', note: 'Captures Ludendorff Bridge at Remagen across the Rhine!' },
      { date: '1945-04-01', lon: 8.8, lat: 51.4, status: 'attacking', note: 'Seals Ruhr Pocket from the south' },
      { date: '1945-04-25', lon: 13.00, lat: 51.56, status: 'moving', note: 'ELBE DAY! Links up with Soviet Red Army at Torgau!' },
      { date: '1945-06-15', lon: 10.5, lat: 50.1, status: 'defending', note: 'Transitions to U.S. Occupation Zone duties' },
    ],
  },
  {
    id: 'us-3-army-patton',
    name: 'U.S. Third Army (Patton / Truscott)',
    shortCode: '3rd US',
    faction: 'usa',
    branch: 'panzer',
    echelon: 'XXXX',
    commander: 'Gen. George S. Patton Jr. (to Oct 1945) / Gen. Lucian Truscott',
    strength: '~350,000 troops & Armored Divisions',
    theater: 'west',
    startDate: '1944-01-26',
    endDate: '1946-12-31',
    description: 'Trained in England, broke loose through Avranches in August 1944 to race across France, executed a legendary 90-degree winter pivot in 48 hours to relieve encircled Bastogne, and drove deep into Bavaria, Austria, and Bohemia.',
    classroomNote: 'Watch Patton’s sudden sharp turn NORTH on December 22, 1944—one of the most famous operational maneuvers in U.S. military history!',
    waypoints: [
      { date: '1944-01-26', lon: -2.37, lat: 53.30, status: 'staging', note: 'HQ at Peover Hall, Cheshire (Operation Bolero)' },
      { date: '1944-07-15', lon: -1.65, lat: 50.90, status: 'staging', note: 'Crossing Channel secretly into Normandy' },
      { date: '1944-08-01', lon: -1.36, lat: 48.68, status: 'attacking', note: 'Activated at Avranches — armored breakout into Brittany & Loire!' },
      { date: '1944-08-19', lon: 0.15, lat: 48.55, status: 'attacking', note: 'Southern jaw of Falaise Pocket' },
      { date: '1944-09-10', lon: 6.18, lat: 49.12, status: 'attacking', note: 'Reaches Metz & Moselle River — runs low on gasoline' },
      { date: '1944-12-18', lon: 6.60, lat: 49.25, status: 'moving', note: 'Fighting in Saar when Bulge hits to his north!' },
      { date: '1944-12-26', lon: 5.72, lat: 50.00, status: 'attacking', note: '90° PIVOT NORTH! 4th Armored breaks siege of Bastogne!' },
      { date: '1945-03-22', lon: 8.35, lat: 49.85, status: 'attacking', note: 'Surprise night crossing of the Rhine at Oppenheim!' },
      { date: '1945-05-06', lon: 13.38, lat: 49.74, status: 'moving', note: 'Liberates Plzeň, Czechoslovakia & Upper Austria' },
      { date: '1945-07-01', lon: 11.58, lat: 48.14, status: 'defending', note: 'U.S. Occupation Zone HQ in Bavaria (Munich)' },
      { date: '1945-10-07', lon: 11.58, lat: 48.14, status: 'defending', note: 'Gen. Lucian Truscott succeeds Patton in Bavaria occupation command' },
      { date: '1946-12-31', lon: 11.58, lat: 48.14, status: 'defending', note: 'U.S. Constabulary / Occupation Force (Bavaria)' },
    ],
  },
  {
    id: 'uk-2-army',
    name: 'British Second Army (Dempsey)',
    shortCode: '2nd UK',
    faction: 'uk',
    branch: 'panzer',
    echelon: 'XXXX',
    commander: 'Lt. Gen. Sir Miles Dempsey (under FM Montgomery)',
    strength: '~320,000 British & Allied troops (Gold & Sword)',
    theater: 'west',
    startDate: '1943-07-01',
    endDate: '1945-06-25',
    description: 'Staged in Hampshire/Sussex, landed on Gold & Sword beaches, tied down most German Panzer divisions around Caen so Americans could break out, liberated Brussels & Antwerp, drove XXX Corps up Hell’s Highway during Market Garden, and crossed the Rhine in Operation Plunder.',
    classroomNote: 'Montgomery’s strategy around Caen absorbed 7 German Panzer divisions—paying a steep British cost so Bradley and Patton could shatter the weaker western front!',
    waypoints: [
      { date: '1943-07-01', lon: -1.2, lat: 51.05, status: 'staging', note: 'Assembling in Hampshire & Sussex for Overlord' },
      { date: '1944-06-06', lon: -0.45, lat: 49.33, status: 'attacking', note: 'D-DAY! Storms Gold & Sword Beaches!' },
      { date: '1944-07-09', lon: -0.37, lat: 49.18, status: 'attacking', note: 'Captures shattered city of Caen after intense Panzer battles' },
      { date: '1944-09-04', lon: 4.40, lat: 51.22, status: 'attacking', note: 'Blitz pursuit liberates Brussels & Antwerp!' },
      { date: '1944-09-20', lon: 5.85, lat: 51.84, status: 'attacking', note: 'XXX Corps drives up Hell’s Highway to Nijmegen (Market Garden)' },
      { date: '1945-03-24', lon: 6.50, lat: 51.66, status: 'attacking', note: 'Operation Plunder — massive Rhine crossing near Wesel!' },
      { date: '1945-05-03', lon: 10.00, lat: 53.55, status: 'moving', note: 'Captures Hamburg & Lübeck — seals off Denmark' },
      { date: '1945-06-25', lon: 9.2, lat: 52.4, status: 'defending', note: 'Second Army disbanded June 25, 1945 — transitions to British Army of the Rhine' },
    ],
  },
  {
    id: 'can-1-army',
    name: 'Canadian First Army (Crerar)',
    shortCode: '1st CAN',
    faction: 'canada',
    branch: 'infantry',
    echelon: 'XXXX',
    commander: 'Gen. Harry Crerar (incl. Polish 1st Armored)',
    strength: '~200,000 Canadian, British & Polish troops',
    theater: 'west',
    startDate: '1942-05-01',
    endDate: '1945-07-01',
    description: 'Defended southern England since 1940, stormed Juno Beach on D-Day (penetrating farthest inland!), closed the northern jaw of the Falaise Pocket, cleared the vital Scheldt approaches to Antwerp, and liberated the Netherlands.',
    classroomNote: 'The Dutch still send tens of thousands of tulips to Canada every year to thank Canadian soldiers for liberating the Netherlands in May 1945.',
    waypoints: [
      { date: '1942-05-01', lon: -0.3, lat: 51.0, status: 'staging', note: 'Garrisoning Sussex coast & staging for Dieppe / Overlord' },
      { date: '1944-06-06', lon: -0.45, lat: 49.33, status: 'attacking', note: 'D-DAY! Canadian 3rd Division storms Juno Beach!' },
      { date: '1944-08-19', lon: -0.20, lat: 48.90, status: 'attacking', note: 'Closes northern jaw of Falaise Pocket with Polish 1st Armored' },
      { date: '1944-10-20', lon: 3.75, lat: 51.45, status: 'attacking', note: 'Battle of the Scheldt opens Antwerp port to Allied convoys!' },
      { date: '1945-05-05', lon: 5.5, lat: 52.2, status: 'moving', note: 'Liberates the Netherlands!' },
    ],
  },
  {
    id: 'allied-fusag-fortitude',
    name: 'FUSAG — Ghost Army (Operation Fortitude)',
    shortCode: 'FUSAG*',
    faction: 'allies',
    branch: 'panzer',
    echelon: 'AG',
    commander: 'Gen. George S. Patton (Decoy Commander)',
    strength: 'PHANTOM FORCE (Inflatable tanks & fake radio traffic!)',
    theater: 'uk',
    startDate: '1944-03-01',
    endDate: '1944-07-28',
    description: 'First U.S. Army Group—a brilliant Allied deception! Dummy rubber tanks, wooden landing craft, fake radio networks, and British "Double-Cross" double agents (especially Garbo) convinced Hitler that Patton was invading Pas-de-Calais!',
    classroomNote: 'Notice the dashed gold border! FUSAG wasn’t real—yet it pinned down 19 real German divisions at Calais for nearly two months after D-Day!',
    waypoints: [
      { date: '1944-03-01', lon: 1.05, lat: 51.30, status: 'deception', note: 'Dummy camps & fake radio signals radiating from Kent & East Anglia!' },
      { date: '1944-06-06', lon: 1.15, lat: 51.25, status: 'deception', note: 'Still fooling Hitler: Germany thinks Normandy is only a diversion!' },
      { date: '1944-07-28', lon: 1.15, lat: 51.25, status: 'deception', note: 'Deception winds down as Patton enters combat in Normandy' },
    ],
  },
  {
    id: 'us-7-fr-1-dragoon',
    name: 'U.S. Seventh & French First Armies (Dragoon)',
    shortCode: '7US/1FR',
    faction: 'free_france',
    branch: 'mechanized',
    echelon: 'XXXX',
    commander: 'Gen. Alexander Patch & Gen. Jean de Lattre',
    strength: '~350,000 US & Free French troops',
    theater: 'mediterranean',
    startDate: '1944-07-15',
    endDate: '1945-07-24',
    description: 'Launched Operation Dragoon in southern France (Aug 15, 1944), liberating Marseille, Toulon, Lyon, and Alsace before crossing the Rhine into southern Germany and Austria.',
    classroomNote: 'Operation Dragoon captured the giant ports of Marseille and Toulon—which soon supplied a third of all Allied fuel and ammo in France!',
    waypoints: [
      { date: '1944-07-15', lon: 9.0, lat: 42.1, status: 'staging', note: 'Staging in Corsica & Naples for Southern France' },
      { date: '1944-08-15', lon: 6.50, lat: 43.30, status: 'attacking', note: 'OPERATION DRAGOON amphibious landings on French Riviera!' },
      { date: '1944-09-03', lon: 4.83, lat: 45.76, status: 'attacking', note: 'Liberates Lyon — racing up Rhône Valley' },
      { date: '1944-11-23', lon: 7.75, lat: 48.58, status: 'attacking', note: 'Free French liberate Strasbourg on the Rhine!' },
      { date: '1945-04-30', lon: 11.58, lat: 48.14, status: 'attacking', note: 'Captures Munich & Berchtesgaden' },
      { date: '1945-07-01', lon: 7.8, lat: 49.0, status: 'defending', note: 'Initial Allied occupation duties in Rhineland & Bavaria' },
      { date: '1945-07-24', lon: 7.8, lat: 49.0, status: 'defending', note: 'French First Army disbanded July 24, 1945 — transitions to French & U.S. occupation commands' },
    ],
  },
  {
    id: 'allies-italy-5-8',
    name: 'U.S. Fifth & British Eighth Armies (Italy)',
    shortCode: '5US/8UK',
    faction: 'allies',
    branch: 'infantry',
    echelon: 'AG',
    commander: 'Gen. Mark Clark & Gen. Bernard Montgomery / Leese',
    strength: '~450,000 multinational Allied troops',
    theater: 'mediterranean',
    startDate: '1943-06-15',
    endDate: '1945-05-15',
    description: 'Conquered Sicily (Operation Husky), landed at Salerno and Calabria, endured months of grueling winter battles at Monte Cassino and Anzio, liberated Rome on June 4, 1944, and forced German surrender in Italy.',
    classroomNote: 'Rome was liberated on June 4, 1944—just 48 hours before D-Day pushed it off the front page of American newspapers!',
    waypoints: [
      { date: '1943-06-15', lon: 10.6, lat: 35.8, status: 'staging', note: 'Staging in Tunisia after Afrika Korps surrender' },
      { date: '1943-07-10', lon: 14.5, lat: 37.0, status: 'attacking', note: 'OPERATION HUSKY — Invasion of Sicily!' },
      { date: '1943-09-09', lon: 14.8, lat: 40.6, status: 'attacking', note: 'Operation Avalanche landing at Salerno!' },
      { date: '1944-01-22', lon: 12.63, lat: 41.45, status: 'attacking', note: 'Anzio amphibious landing behind Gustav Line' },
      { date: '1944-05-18', lon: 13.82, lat: 41.49, status: 'attacking', note: 'Monte Cassino finally stormed!' },
      { date: '1944-06-04', lon: 12.50, lat: 41.90, status: 'attacking', note: 'ROME LIBERATED — First Axis capital to fall!' },
      { date: '1944-10-01', lon: 11.4, lat: 44.0, status: 'attacking', note: 'Grinding winter fight along Gothic Line' },
      { date: '1945-05-02', lon: 10.9, lat: 45.4, status: 'moving', note: 'Breakout across Po Valley — German forces in Italy surrender!' },
    ],
  },

  // =========================================================================
  // ALLIED PARATROOPER / AIRBORNE DIVISIONS (WITH ANIMATED DROPS!)
  // =========================================================================
  {
    id: 'us-82-airborne',
    name: 'U.S. 82nd Airborne Division ("All-American")',
    shortCode: '82 AB',
    faction: 'usa',
    branch: 'airborne',
    echelon: 'XX',
    commander: 'Maj. Gen. Matthew Ridgway -> James Gavin',
    strength: '~12,000 paratroopers & glider infantry',
    theater: 'west',
    startDate: '1943-07-01',
    endDate: '1945-06-01',
    description: 'America’s premier combat airborne division: dropped into Sicily, jumped to save the Salerno beachhead, dropped into Normandy at Sainte-Mère-Église on D-Day, seized Nijmegen bridge in Market Garden, and stopped SS Panzers in the Battle of the Bulge.',
    classroomNote: 'Watch the animated parachute drops in Sicily (1943), Normandy (June 6, 1944), and Nijmegen (Sept 17, 1944)!',
    waypoints: [
      { date: '1943-07-01', lon: 10.2, lat: 35.6, status: 'staging', note: 'Airfields in Tunisia' },
      { date: '1943-07-09', lon: 14.25, lat: 37.08, status: 'airborne_drop', dropOrigin: [10.2, 35.6], note: 'Night combat jump into Sicily (Operation Husky)!' },
      { date: '1943-11-18', lon: -5.8, lat: 36.0, status: 'moving', note: 'Sea transit past Gibraltar out of the Mediterranean' },
      { date: '1943-12-01', lon: -11.2, lat: 46.5, status: 'moving', note: 'North Atlantic troop convoy bound for Northern Ireland & England' },
      { date: '1943-12-15', lon: -1.13, lat: 52.63, status: 'staging', note: 'Redeployed to Leicester, England for D-Day!' },
      { date: '1944-06-06', lon: -1.32, lat: 49.41, status: 'airborne_drop', dropOrigin: [-0.7, 52.1], note: 'D-DAY JUMP! Captures Sainte-Mère-Église & Merderet bridges!' },
      { date: '1944-08-01', lon: -1.13, lat: 52.63, status: 'staging', note: 'Refitting in England for Market Garden' },
      { date: '1944-09-17', lon: 5.86, lat: 51.84, status: 'airborne_drop', dropOrigin: [-0.8, 52.5], note: 'MARKET GARDEN! Daylight drop & Waal River crossing at Nijmegen!' },
      { date: '1944-12-21', lon: 5.85, lat: 50.30, status: 'defending', note: 'Rushed by truck to halt Kampfgruppe Peiper in the Bulge' },
      { date: '1945-05-02', lon: 11.4, lat: 53.3, status: 'moving', note: 'Accepts surrender of entire German 21st Army' },
    ],
  },
  {
    id: 'us-101-airborne',
    name: 'U.S. 101st Airborne ("Screaming Eagles")',
    shortCode: '101 AB',
    faction: 'usa',
    branch: 'airborne',
    echelon: 'XX',
    commander: 'Maj. Gen. Maxwell Taylor / Brig. Gen. Anthony McAuliffe',
    strength: '~12,000 paratroopers (incl. Easy Company / Band of Brothers)',
    theater: 'west',
    startDate: '1943-09-15',
    endDate: '1945-06-01',
    description: 'Staged in southern England, jumped behind Utah Beach on D-Day night to secure vital causeways, dropped into Eindhoven for Market Garden, and famously held encircled Bastogne in the Battle of the Bulge!',
    classroomNote: 'When surrounded at Bastogne in Dec 1944 and ordered to surrender, 101st commander Gen. McAuliffe sent a one-word reply: "NUTS!"',
    waypoints: [
      { date: '1943-09-15', lon: -1.32, lat: 51.40, status: 'staging', note: 'Training around Newbury & Greenham Common, England' },
      { date: '1944-06-06', lon: -1.24, lat: 49.31, status: 'airborne_drop', dropOrigin: [-1.32, 51.40], note: 'D-DAY NIGHT DROP! Secures Utah Beach causeways & Carentan!' },
      { date: '1944-08-01', lon: -1.32, lat: 51.40, status: 'staging', note: 'Refitting in England' },
      { date: '1944-09-17', lon: 5.47, lat: 51.44, status: 'airborne_drop', dropOrigin: [-1.32, 51.40], note: 'MARKET GARDEN! Drops to capture Eindhoven & "Hell’s Highway"!' },
      { date: '1944-12-19', lon: 5.72, lat: 50.00, status: 'encircled', note: 'SIEGE OF BASTOGNE! Surrounded in freezing fog — "NUTS!"' },
      { date: '1944-12-27', lon: 5.72, lat: 50.00, status: 'attacking', note: 'Relieved by Patton’s Third Army — counterattacks!' },
      { date: '1945-05-05', lon: 13.00, lat: 47.63, status: 'moving', note: 'Captures Hitler’s Eagle’s Nest at Berchtesgaden!' },
    ],
  },
  {
    id: 'uk-6-airborne',
    name: 'British 6th Airborne Division (Pegasus Bridge)',
    shortCode: '6 AB UK',
    faction: 'uk',
    branch: 'airborne',
    echelon: 'XX',
    commander: 'Maj. Gen. Richard Gale',
    strength: '~8,500 paratroopers & Horsa glider troops',
    theater: 'west',
    startDate: '1944-01-01',
    endDate: '1945-05-15',
    description: 'First Allied unit in action on D-Day: Horsa gliders landed yards from Pegasus Bridge at 00:16 AM June 6 to guard Normandy’s eastern flank; later jumped across the Rhine in Operation Varsity.',
    classroomNote: 'Major John Howard’s glider troops captured Pegasus Bridge in 10 minutes—becoming the very first liberated spot in France on D-Day!',
    waypoints: [
      { date: '1944-01-01', lon: -1.78, lat: 51.20, status: 'staging', note: 'Salisbury Plain / Hampshire airfields' },
      { date: '1944-06-06', lon: -0.27, lat: 49.24, status: 'airborne_drop', dropOrigin: [-1.4, 51.1], note: 'D-DAY 00:16 AM! Glider coup captures Pegasus Bridge & Merville Battery!' },
      { date: '1944-10-01', lon: -1.78, lat: 51.20, status: 'staging', note: 'Preparing in England for Rhine drop' },
      { date: '1945-03-24', lon: 6.62, lat: 51.68, status: 'airborne_drop', dropOrigin: [0.4, 51.9], note: 'OPERATION VARSITY! Largest single-day airborne drop across the Rhine (with US 17th AB)!' },
      { date: '1945-05-02', lon: 11.46, lat: 53.89, status: 'moving', note: 'Meets Red Army on Baltic coast at Wismar' },
    ],
  },
  {
    id: 'uk-1-airborne-arnhem',
    name: 'British 1st Airborne & Polish Parachute Brigade',
    shortCode: '1 AB/POL',
    faction: 'uk',
    branch: 'airborne',
    echelon: 'XX',
    commander: 'Maj. Gen. Roy Urquhart & Gen. Sosabowski',
    strength: '~10,500 British & Polish paratroopers',
    theater: 'west',
    startDate: '1944-08-15',
    endDate: '1944-09-28',
    description: 'Dropped at Arnhem to seize the farthest bridge over the Lower Rhine during Operation Market Garden. Unexpectedly landing atop two refitting SS Panzer divisions, they fought heroically for 9 days in "A Bridge Too Far."',
    classroomNote: 'Operation Market Garden’s failure at Arnhem meant the war would NOT be "over by Christmas 1944."',
    waypoints: [
      { date: '1944-08-15', lon: -0.64, lat: 52.91, status: 'staging', note: 'Grantham / Lincolnshire airfields' },
      { date: '1944-09-17', lon: 5.91, lat: 51.98, status: 'airborne_drop', dropOrigin: [-0.5, 52.9], note: 'MARKET GARDEN! Drops at Arnhem — "A Bridge Too Far"!' },
      { date: '1944-09-21', lon: 5.84, lat: 51.98, status: 'encircled', note: 'Encircled at Oosterbeek perimeter against SS Panzers' },
      { date: '1944-09-26', lon: 5.82, lat: 51.90, status: 'retreating', note: '2,400 survivors evacuated across Rhine by night' },
    ],
  },

  // =========================================================================
  // SOVIET RED ARMY FRONTS & PARTISANS
  // =========================================================================
  {
    id: 'ussr-zhukov-1belo',
    name: 'Soviet 1st Belorussian Front (Zhukov / Rokossovsky)',
    shortCode: '1st BEL',
    faction: 'ussr',
    branch: 'panzer',
    echelon: 'AG',
    commander: 'Marshal Georgy Zhukov / Konstantin Rokossovsky',
    strength: '~1,200,000+ troops & 3,000+ T-34/IS-2 tanks',
    theater: 'east',
    startDate: '1941-10-10',
    endDate: '1946-12-31',
    description: 'The Red Army’s decisive sledgehammer: saved Moscow (Dec 1941), closed the northern Stalingrad pincer (Operation Uranus), shattered Army Group Center in Bagration, swept across Poland in Vistula-Oder, and raised the Victory Banner over the Berlin Reichstag!',
    classroomNote: 'Marshal Georgy Zhukov accepted Germany’s final ratification of unconditional surrender in Berlin on May 8, 1945.',
    waypoints: [
      { date: '1941-10-10', lon: 37.5, lat: 55.7, status: 'defending', note: 'Zhukov takes command of Moscow Defense!' },
      { date: '1941-12-06', lon: 36.4, lat: 55.9, status: 'attacking', note: 'Moscow Winter Counteroffensive throws Germans back!' },
      { date: '1942-11-19', lon: 43.2, lat: 49.4, status: 'attacking', note: 'OPERATION URANUS — Northern pincer traps Stalingrad!' },
      { date: '1943-07-12', lon: 36.1, lat: 52.3, status: 'attacking', note: 'Kursk northern defense & Orel counterattack' },
      { date: '1944-06-24', lon: 29.8, lat: 53.0, status: 'attacking', note: 'OPERATION BAGRATION — Bobruisk & Minsk encirclements!' },
      { date: '1944-08-05', lon: 21.3, lat: 52.2, status: 'defending', note: 'Halts across Vistula River opposite Warsaw Uprising' },
      { date: '1945-01-14', lon: 21.1, lat: 51.8, status: 'attacking', note: 'VISTULA-ODER OFFENSIVE — 300 miles in 3 weeks!' },
      { date: '1945-02-04', lon: 14.55, lat: 52.55, status: 'staging', note: 'Bridgeheads on Oder River 40 miles from Berlin' },
      { date: '1945-04-16', lon: 14.35, lat: 52.53, status: 'attacking', note: 'Battle of Seelow Heights — final assault on Berlin!' },
      { date: '1945-05-02', lon: 13.40, lat: 52.52, status: 'attacking', note: 'BERLIN CAPTURED! Victory Banner raised over Reichstag!' },
      { date: '1945-07-01', lon: 13.1, lat: 52.4, status: 'defending', note: 'Group of Soviet Occupation Forces in East Germany' },
      { date: '1946-12-31', lon: 13.1, lat: 52.4, status: 'defending' },
    ],
  },
  {
    id: 'ussr-konev-1ukr',
    name: 'Soviet 1st Ukrainian Front (Vatutin -> Konev)',
    shortCode: '1st UKR',
    faction: 'ussr',
    branch: 'panzer',
    echelon: 'AG',
    commander: 'Gen. Nikolai Vatutin -> Marshal Ivan Konev',
    strength: '~1,000,000+ troops & Guards Tank Armies',
    theater: 'east',
    startDate: '1942-11-19',
    endDate: '1945-07-01',
    description: 'Closed the southern pincer at Stalingrad, stopped German armor at Prokhorovka (Kursk), liberated Kiev and Auschwitz, raced to Berlin’s southern flank, met U.S. troops at the Elbe River, and freed Prague!',
    classroomNote: 'Soldiers of Konev’s 1st Ukrainian Front liberated Auschwitz-Birkenau on January 27, 1945—now International Holocaust Remembrance Day.',
    waypoints: [
      { date: '1942-11-19', lon: 44.3, lat: 48.2, status: 'attacking', note: 'Operation Uranus southern pincer at Stalingrad!' },
      { date: '1943-07-12', lon: 36.7, lat: 51.0, status: 'defending', note: '5th Guards Tank Army clashes at Kursk / Prokhorovka!' },
      { date: '1943-11-06', lon: 30.52, lat: 50.45, status: 'attacking', note: 'Liberates Kiev across the Dnieper!' },
      { date: '1944-07-27', lon: 24.03, lat: 49.84, status: 'attacking', note: 'Lvov-Sandomierz Offensive reaches Vistula' },
      { date: '1945-01-27', lon: 19.20, lat: 50.03, status: 'attacking', note: 'Liberates Auschwitz-Birkenau & Upper Silesia' },
      { date: '1945-04-25', lon: 13.00, lat: 51.56, status: 'attacking', note: 'Encircles Berlin from south & links with US 1st Army at Torgau!' },
      { date: '1945-05-09', lon: 14.44, lat: 50.08, status: 'moving', note: 'Enters Prague — final major operation in Europe!' },
    ],
  },
  {
    id: 'ussr-leningrad-front',
    name: 'Soviet Leningrad Front (Govorov)',
    shortCode: 'LEN Frt',
    faction: 'ussr',
    branch: 'infantry',
    echelon: 'AG',
    commander: 'Marshal Leonid Govorov',
    strength: '~600,000 troops',
    theater: 'east',
    startDate: '1941-08-20',
    endDate: '1945-05-08',
    description: 'Endured the horrific 872-day Siege of Leningrad—supplied only via trucks crossing frozen Lake Ladoga ("The Road of Life")—before breaking the blockade in Jan 1944 and driving into Estonia and Latvia.',
    classroomNote: 'During the winter of 1941–42, Leningrad’s bread ration fell to just 125 grams (about 4 slices) per day.',
    waypoints: [
      { date: '1941-08-20', lon: 30.31, lat: 59.93, status: 'defending' },
      { date: '1941-09-08', lon: 30.31, lat: 59.93, status: 'encircled', note: '872-day Siege of Leningrad begins!' },
      { date: '1944-01-27', lon: 29.8, lat: 59.4, status: 'attacking', note: 'Siege of Leningrad permanently lifted!' },
      { date: '1944-09-22', lon: 24.75, lat: 59.44, status: 'attacking', note: 'Liberates Tallinn, Estonia' },
      { date: '1945-03-01', lon: 23.0, lat: 56.9, status: 'attacking', note: 'Pinning German forces in Courland Pocket' },
    ],
  },
  {
    id: 'ussr-south-balkans',
    name: 'Soviet 2nd & 3rd Ukrainian Fronts (Malinovsky / Tolbukhin)',
    shortCode: '2/3 UKR',
    faction: 'ussr',
    branch: 'mechanized',
    echelon: 'AG',
    commander: 'Marshals Rodion Malinovsky & Fyodor Tolbukhin',
    strength: '~1,100,000 troops',
    theater: 'east',
    startDate: '1944-03-01',
    endDate: '1946-12-31',
    description: 'Swept through Ukraine, knocked Romania and Bulgaria out of the Axis in August–September 1944, linked up with Tito’s Partisans at Belgrade, besieged Budapest, and captured Vienna.',
    classroomNote: 'This southern Soviet sweep put Eastern Europe and the Balkans under Soviet military control by V-E Day.',
    waypoints: [
      { date: '1944-03-01', lon: 32.0, lat: 48.0, status: 'attacking', note: 'Mud-season Uman-Botoșani advance' },
      { date: '1944-08-24', lon: 27.6, lat: 46.8, status: 'attacking', note: 'Jassy-Kishinev Offensive — Romania switches sides!' },
      { date: '1944-10-20', lon: 20.45, lat: 44.82, status: 'attacking', note: 'Liberates Belgrade with Yugoslav Partisans' },
      { date: '1945-02-13', lon: 19.04, lat: 47.50, status: 'attacking', note: 'Captures Budapest after 50-day siege' },
      { date: '1945-04-13', lon: 16.37, lat: 48.21, status: 'attacking', note: 'Captures Vienna!' },
      { date: '1945-07-01', lon: 16.6, lat: 48.1, status: 'defending', note: 'Soviet Occupation Forces in Eastern Austria & Hungary' },
      { date: '1946-12-31', lon: 16.6, lat: 48.1, status: 'defending' },
    ],
  },
  {
    id: 'fin-army-mannerheim',
    name: 'Finnish Army (Marshal Mannerheim)',
    shortCode: 'FIN Army',
    faction: 'finland',
    branch: 'mountain',
    echelon: 'XXXX',
    commander: 'Marshal Carl Gustaf Emil Mannerheim',
    strength: '~300,000 ski & forest troops',
    theater: 'north',
    startDate: '1939-11-30',
    endDate: '1944-10-15',
    description: 'Defied a giant Soviet invasion in the 1939–40 Winter War using mobile white-clad ski units and "Motti" encirclements, reclaimed Karelia in 1941, and stopped a huge 1944 Red Army offensive at Tali-Ihantala to preserve Finnish independence.',
    classroomNote: 'Finnish troops invented the term "Molotov Cocktail" during the Winter War to mock Soviet foreign minister Vyacheslav Molotov.',
    waypoints: [
      { date: '1939-11-30', lon: 29.4, lat: 60.5, status: 'defending', note: 'Holding Mannerheim Line in Winter War!' },
      { date: '1940-03-13', lon: 28.0, lat: 60.8, status: 'defending', note: 'Moscow Peace — independence preserved' },
      { date: '1941-08-30', lon: 29.6, lat: 60.5, status: 'attacking', note: 'Continuation War — reclaims Karelia' },
      { date: '1944-07-05', lon: 28.9, lat: 60.7, status: 'defending', note: 'Halts Red Army at Tali-Ihantala!' },
      { date: '1944-10-05', lon: 25.7, lat: 66.5, status: 'attacking', note: 'Lapland War — expels German troops from northern Finland' },
    ],
  },
  {
    id: 'yug-tito-partisans',
    name: 'Yugoslav Partisan Liberation Army (Tito)',
    shortCode: 'PARTISAN',
    faction: 'yugoslavia',
    branch: 'partisan',
    echelon: 'AG',
    commander: 'Marshal Josip Broz Tito',
    strength: '800,000 guerrilla & regular fighters by 1945',
    theater: 'mediterranean',
    startDate: '1941-07-04',
    endDate: '1945-05-15',
    description: 'Europe’s largest and most effective anti-Nazi resistance movement—tying down over 20 Axis divisions across mountainous Yugoslavia and liberating most of the country themselves.',
    classroomNote: 'Tito’s Partisans survived 7 massive Axis encirclement offensives—including carrying 4,000 wounded across the icy Neretva River.',
    waypoints: [
      { date: '1941-07-04', lon: 19.8, lat: 43.9, status: 'attacking', note: 'Užice Republic uprising begins' },
      { date: '1943-06-05', lon: 18.7, lat: 43.3, status: 'encircled', note: 'Breaks out of Axis encirclement at Battle of Sutjeska!' },
      { date: '1944-10-20', lon: 20.45, lat: 44.82, status: 'attacking', note: 'Liberates Belgrade with Red Army' },
      { date: '1945-05-01', lon: 13.78, lat: 45.65, status: 'attacking', note: 'Enters Trieste & liberates all of Yugoslavia' },
    ],
  },

  // =========================================================================
  // NAVAL UNITS, U-BOAT WOLFPACKS, BATTLESHIPS, CONVOYS & TROOPSHIPS
  // =========================================================================
  {
    id: 'ger-uboat-pack-1',
    name: 'U-Boat Wolfpack "Prien" / North Atlantic Patrol',
    shortCode: 'U-BOAT',
    faction: 'germany',
    branch: 'uboat',
    echelon: 'SUB',
    commander: 'Adm. Karl Dönitz (BdU — Lorient HQ)',
    strength: '12–25 Type VIIC U-Boats per Wolfpack',
    theater: 'atlantic',
    startDate: '1939-09-03',
    endDate: '1943-06-15',
    description: 'Surfaced at night in coordinated "Rudeltaktik" (Wolfpacks) to torpedo Allied merchant ships carrying food, oil, and tanks from America to Britain—concentrating in the Mid-Atlantic "Black Pit" beyond aircraft range until Allied radar and VLR bombers shattered them in May 1943!',
    classroomNote: 'Winston Churchill wrote: "The only thing that ever really frightened me during the war was the U-boat peril." If Britain starved, D-Day could never happen!',
    waypoints: [
      { date: '1939-09-03', lon: -10.0, lat: 55.5, status: 'patrolling', note: 'Early solo U-boat patrols west of Britain' },
      { date: '1940-08-15', lon: -15.5, lat: 56.5, status: 'attacking', note: '"First Happy Time" operating from captured French ports!' },
      { date: '1941-05-15', lon: -28.0, lat: 58.0, status: 'attacking', note: 'Moving west into Mid-Atlantic "Black Pit" Air Gap!' },
      { date: '1942-10-15', lon: -32.0, lat: 54.0, status: 'attacking', note: 'Peak Wolfpack crisis — sinking over 600,000 tons/month!' },
      { date: '1943-03-18', lon: -29.0, lat: 53.5, status: 'attacking', note: 'Largest convoy battle of war (HX 229 / SC 122) — 22 ships sunk!' },
      { date: '1943-05-24', lon: -25.0, lat: 55.0, status: 'retreating', note: '"BLACK MAY" — 41–43 U-boats lost! Dönitz withdraws from North Atlantic!' },
    ],
  },
  {
    id: 'ger-uboat-biscay',
    name: 'Kriegsmarine Biscay U-Boat Flotillas (Lorient / Brest)',
    shortCode: 'BdU SUB',
    faction: 'germany',
    branch: 'uboat',
    echelon: 'SUB',
    commander: 'Adm. Karl Dönitz',
    strength: 'Concrete U-Boat Bunkers (Brest, Lorient, St-Nazaire)',
    theater: 'atlantic',
    startDate: '1940-07-01',
    endDate: '1944-08-20',
    description: 'Protected under 20-foot-thick bombproof concrete submarine pens along France’s Bay of Biscay, German U-boats sailed straight into the Atlantic until RAF Coastal Command turned the Bay of Biscay into a U-boat graveyard in 1943.',
    classroomNote: 'Those massive concrete U-boat bunkers in France were so indestructible that they still stand today!',
    waypoints: [
      { date: '1940-07-01', lon: -5.5, lat: 47.4, status: 'patrolling', note: 'First U-boats arrive at Lorient, France' },
      { date: '1941-06-01', lon: -8.5, lat: 46.8, status: 'attacking', note: 'Transiting Bay of Biscay to Atlantic & Gibraltar' },
      { date: '1943-07-15', lon: -7.5, lat: 46.5, status: 'defending', note: 'Bay of Biscay RAF radar offensive sinks dozens of U-boats' },
      { date: '1944-06-10', lon: -5.8, lat: 48.6, status: 'attacking', note: 'Desperate snorkel U-boat attacks near English Channel' },
      { date: '1944-08-20', lon: -4.5, lat: 47.8, status: 'retreating', note: 'Evacuated to Norway as US troops cut off Brittany' },
    ],
  },
  {
    id: 'ger-bismarck',
    name: 'Battleship Bismarck & Cruiser Prinz Eugen',
    shortCode: 'BISMARCK',
    faction: 'germany',
    branch: 'battleship',
    echelon: 'TF',
    commander: 'Adm. Günther Lütjens',
    strength: '50,000-ton Super-Battleship (8× 15-inch guns)',
    theater: 'atlantic',
    startDate: '1941-05-18',
    endDate: '1941-05-28',
    description: 'Germany’s mightiest battleship broke out into the North Atlantic to raid convoys, blew up Britain’s pride HMS Hood in 8 minutes in the Denmark Strait, and was hunted down by the entire Royal Navy—crippled by a canvas-winged Swordfish biplane torpedo and sunk May 27, 1941!',
    classroomNote: 'An antique 1930s biplane jammed Bismarck’s rudder so she could only steam in circles until British battleships caught up!',
    waypoints: [
      { date: '1941-05-18', lon: 18.6, lat: 54.6, status: 'moving', note: 'Departs Gdynia for Operation Rheinübung' },
      { date: '1941-05-21', lon: 5.1, lat: 60.4, status: 'staging', note: 'Spotted by RAF reconnaissance near Bergen, Norway' },
      { date: '1941-05-23', lon: -14.5, lat: 67.2, status: 'moving', note: 'Steams north of Iceland through Norwegian Sea fog toward Denmark Strait' },
      { date: '1941-05-24', lon: -27.8, lat: 63.3, status: 'attacking', note: 'BATTLE OF DENMARK STRAIT! Sinks HMS Hood in 8 minutes!' },
      { date: '1941-05-26', lon: -19.5, lat: 50.0, status: 'retreating', note: 'Rudder jammed by HMS Ark Royal Swordfish biplane torpedo!' },
      { date: '1941-05-27', lon: -16.2, lat: 48.17, status: 'sunk', note: 'SUNK by HMS King George V, Rodney & Dorsetshire!' },
    ],
  },
  {
    id: 'ger-tirpitz',
    name: 'Battleship Tirpitz ("Lone Queen of the North")',
    shortCode: 'TIRPITZ',
    faction: 'germany',
    branch: 'battleship',
    echelon: 'TF',
    commander: 'Kriegsmarine Northern Group',
    strength: '52,600-ton Sister Ship of Bismarck',
    theater: 'north',
    startDate: '1942-01-16',
    endDate: '1944-11-12',
    description: 'Lurking inside fortified Norwegian fjords, Tirpitz barely fired her guns in anger—yet her mere threat forced the disastrous scattering of Arctic Convoy PQ-17 and tied down Royal Navy battleships until RAF Lancasters capsized her with 12,000-lb Tallboy bombs.',
    classroomNote: 'Tirpitz is the textbook naval example of a "Fleet in Being": just existing forced the Allies to commit massive ships and bombers to contain her.',
    waypoints: [
      { date: '1942-01-16', lon: 8.5, lat: 64.2, status: 'defending', note: 'Trondheim Fjord offshore approaches' },
      { date: '1942-05-01', lon: 11.5, lat: 67.5, status: 'moving', note: 'Steams north through open Norwegian Sea clear of Lofoten' },
      { date: '1942-06-15', lon: 14.5, lat: 69.7, status: 'moving', note: 'Approaches northern Norwegian fjords to threaten Arctic convoys' },
      { date: '1942-07-05', lon: 22.0, lat: 70.8, status: 'attacking', note: 'Brief sortie triggers panic & scattering of Convoy PQ-17!' },
      { date: '1943-09-22', lon: 22.0, lat: 70.8, status: 'defending', note: 'Damaged by British X-Craft midget submarines off Kaafjord' },
      { date: '1944-11-12', lon: 18.5, lat: 70.3, status: 'sunk', note: 'CAPSIZED at Tromsø by RAF Lancaster 12,000-lb Tallboy bombs!' },
    ],
  },
  {
    id: 'ger-scharnhorst',
    name: 'Battleship Scharnhorst',
    shortCode: 'SCHARN.',
    faction: 'germany',
    branch: 'battleship',
    echelon: 'TF',
    commander: 'Rear Adm. Erich Bey',
    strength: '38,000-ton Battleship',
    theater: 'north',
    startDate: '1941-03-22',
    endDate: '1943-12-27',
    description: 'Raided Atlantic convoys, escaped Brest right through the English Channel in broad daylight ("The Channel Dash", Feb 1942), and was finally sunk by HMS Duke of York in polar darkness at the Battle of the North Cape.',
    classroomNote: 'The Channel Dash humiliated Britain—yet moving Scharnhorst away from France actually freed Atlantic convoys from surface raider danger.',
    waypoints: [
      { date: '1941-03-22', lon: -5.2, lat: 48.2, status: 'staging', note: 'Based offshore Brest, France under RAF bombardment' },
      { date: '1942-02-11', lon: -4.5, lat: 49.5, status: 'moving', note: 'Slips out of Brest into the English Channel under darkness' },
      { date: '1942-02-12', lon: 1.5, lat: 50.9, status: 'moving', note: 'THE CHANNEL DASH! Races right past Dover cliffs to Germany!' },
      { date: '1942-02-13', lon: 4.5, lat: 54.0, status: 'moving', note: 'Reaches open North Sea approaches to German bases' },
      { date: '1943-03-08', lon: 3.5, lat: 61.5, status: 'moving', note: 'Steams north through North Sea toward Norway' },
      { date: '1943-03-14', lon: 10.5, lat: 66.5, status: 'moving', note: 'Transits Norwegian Sea west of Trondheim' },
      { date: '1943-03-18', lon: 16.5, lat: 70.2, status: 'moving', note: 'Rounds Lofoten Islands through open Norwegian Sea' },
      { date: '1943-03-20', lon: 22.0, lat: 70.8, status: 'staging', note: 'Based in northern Norway offshore Altenfjord to hunt Arctic convoys' },
      { date: '1943-12-26', lon: 28.25, lat: 72.27, status: 'sunk', note: 'SUNK at Battle of North Cape by HMS Duke of York!' },
    ],
  },
  {
    id: 'allied-atlantic-convoy',
    name: 'North Atlantic Supply Convoys (HX / SC / ON)',
    shortCode: 'CONVOY HX',
    faction: 'allies',
    branch: 'convoy',
    echelon: 'TF',
    commander: 'Western Approaches Command (Liverpool) & U.S. Navy',
    strength: '40–60 Merchant Ships + Destroyer & Escort Carrier Screen',
    theater: 'atlantic',
    startDate: '1939-09-16',
    endDate: '1945-05-08',
    description: 'The pulsing logistical artery of the entire war: hundreds of slow and fast merchant convoys sailing continuously from Halifax and New York across U-boat-infested waters to Liverpool and the Clyde—delivering food, fuel, Sherman tanks, and Lend-Lease aid.',
    classroomNote: 'Over 3,500 Allied merchant ships and 70,000+ Allied sailors and merchant mariners were lost keeping this bridge across the Atlantic open.',
    waypoints: [
      { date: '1939-09-16', lon: -33.0, lat: 52.0, status: 'convoy', note: 'First Halifax-UK HX-1 convoy crosses Atlantic' },
      { date: '1940-09-15', lon: -19.0, lat: 55.5, status: 'convoy', note: 'Dodging U-boats in Western Approaches' },
      { date: '1941-09-15', lon: -26.0, lat: 58.0, status: 'convoy', note: 'Escorted by Royal Canadian & U.S. Navy destroyers past Iceland' },
      { date: '1942-08-15', lon: -30.0, lat: 55.0, status: 'convoy', note: 'Running the gauntlet of the Mid-Atlantic "Black Pit"' },
      { date: '1943-05-05', lon: -24.0, lat: 55.5, status: 'attacking', note: 'Convoy ONS 5 — Escorts sink 7 U-boats, turning the Battle of the Atlantic!' },
      { date: '1944-03-01', lon: -14.0, lat: 54.5, status: 'convoy', note: 'Atlantic won — massive flood of D-Day tanks & supplies into Liverpool!' },
      { date: '1945-04-01', lon: -12.0, lat: 53.5, status: 'convoy', note: 'Uninterrupted supply flow supporting victory in Europe' },
    ],
  },
  {
    id: 'allied-troopships-bolero',
    name: 'Express Troopships (RMS Queen Mary & Queen Elizabeth)',
    shortCode: 'TROOPSHIP',
    faction: 'usa',
    branch: 'troopship',
    echelon: 'TF',
    commander: 'Allied Combined Shipping / Operation Bolero',
    strength: '15,000 U.S. Troops per 5-day crossing (30+ knots!)',
    theater: 'atlantic',
    startDate: '1942-01-26',
    endDate: '1945-04-01',
    description: 'Converted luxury ocean liners so fast (30+ knots) that no U-boat could catch them! Sailing unescorted in zig-zag patterns from New York to Gourock (Scotland), the "Two Queens" alone carried over 1.5 million Allied soldiers across the ocean for the UK D-Day build-up!',
    classroomNote: 'Hitler offered the Iron Cross and $250,000 to any U-boat captain who sank the Queen Mary—none ever caught her!',
    waypoints: [
      { date: '1942-01-26', lon: -10.5, lat: 55.2, status: 'convoy', note: 'First U.S. troops arrive in Northern Ireland (Operation Magnet)' },
      { date: '1942-10-01', lon: -22.0, lat: 53.0, status: 'convoy', note: 'Operation Bolero ramping up — tens of thousands arriving monthly' },
      { date: '1943-07-01', lon: -16.0, lat: 54.8, status: 'convoy', note: 'Peak express crossings into the Firth of Clyde (Scotland)' },
      { date: '1944-01-15', lon: -8.5, lat: 55.6, status: 'convoy', note: '1.5 Million+ American GIs now packed onto British soil!' },
      { date: '1944-05-20', lon: -5.2, lat: 55.8, status: 'staging', note: 'Troops disembarking for Normandy reinforcement waves' },
      { date: '1945-03-01', lon: -18.0, lat: 51.0, status: 'convoy', note: 'Direct troopships now steaming straight to Le Havre & Cherbourg!' },
    ],
  },
  {
    id: 'allied-arctic-convoy',
    name: 'Arctic Convoys (PQ-17 / JW-55B to Murmansk)',
    shortCode: 'ARCTIC PQ',
    faction: 'uk',
    branch: 'convoy',
    echelon: 'TF',
    commander: 'Royal Navy Home Fleet Escorts',
    strength: 'Lend-Lease Tanks, Trucks & Planes for USSR',
    theater: 'north',
    startDate: '1941-08-21',
    endDate: '1945-05-01',
    description: 'Churchill called it "the worst journey in the world": sailing past Iceland through freezing Arctic gales, German U-boats, Luftwaffe torpedo bombers, and the threat of Tirpitz to deliver 4 million tons of Allied Lend-Lease trucks, fighters, and supplies to Murmansk.',
    classroomNote: 'In July 1942, Convoy PQ-17 lost 24 of 35 ships after scattering under threat from the battleship Tirpitz.',
    waypoints: [
      { date: '1941-08-21', lon: -22.5, lat: 64.1, status: 'convoy', note: 'First Arctic Lend-Lease convoy departs Hvalfjörður, Iceland for USSR' },
      { date: '1941-10-01', lon: -25.0, lat: 64.5, status: 'convoy', note: 'Clears western Iceland into Denmark Strait' },
      { date: '1941-12-01', lon: -24.8, lat: 66.3, status: 'convoy', note: 'Rounds northwest Iceland clear of the Westfjords' },
      { date: '1942-03-01', lon: -10.0, lat: 68.5, status: 'convoy', note: 'Crosses open Norwegian Sea north of Iceland' },
      { date: '1942-05-15', lon: 10.0, lat: 72.0, status: 'convoy', note: 'Steams northeast through Arctic waters toward Barents Sea' },
      { date: '1942-07-04', lon: 25.0, lat: 73.2, status: 'encircled', note: 'CONVOY PQ-17 DISASTER — 24 of 35 ships sunk in Barents Sea!' },
      { date: '1943-12-26', lon: 24.0, lat: 72.8, status: 'convoy', note: 'JW-55B safely reaches Murmansk as Royal Navy sinks Scharnhorst!' },
      { date: '1944-11-01', lon: 15.0, lat: 71.5, status: 'convoy', note: 'Steady flow of Lend-Lease aid to Soviet ports' },
    ],
  },
  {
    id: 'uk-home-fleet',
    name: 'Royal Navy Home Fleet (Scapa Flow)',
    shortCode: 'HOME FLT',
    faction: 'uk',
    branch: 'naval_fleet',
    echelon: 'TF',
    commander: 'Adm. Sir John Tovey -> Bruce Fraser',
    strength: 'Battleships (King George V, Rodney, Duke of York) & Carriers',
    theater: 'north',
    startDate: '1938-09-01',
    endDate: '1945-05-08',
    description: 'Anchored at Scapa Flow in Scotland’s Orkney Islands, the Home Fleet enforced the naval blockade of Germany, fought at Narvik, hunted down the Bismarck, and guarded the Arctic convoys.',
    classroomNote: 'In Oct 1939, U-47 crept right into Scapa Flow and sank HMS Royal Oak—proving early on how deadly U-boats could be.',
    waypoints: [
      { date: '1938-09-01', lon: -3.05, lat: 58.90, status: 'staging', note: 'Scapa Flow anchorage, Scotland' },
      { date: '1940-04-13', lon: 13.0, lat: 67.5, status: 'attacking', note: 'Battles of Narvik — sinks 10 German destroyers!' },
      { date: '1941-05-26', lon: -17.0, lat: 49.5, status: 'attacking', note: 'Hunting down Battleship Bismarck in the Atlantic!' },
      { date: '1942-05-01', lon: -3.05, lat: 58.90, status: 'patrolling', note: 'Scapa Flow blockade & Arctic watch' },
      { date: '1943-12-26', lon: 27.5, lat: 72.1, status: 'attacking', note: 'HMS Duke of York sinks Scharnhorst at North Cape!' },
      { date: '1944-07-01', lon: -3.05, lat: 58.90, status: 'patrolling', note: 'North Sea dominance' },
    ],
  },
  {
    id: 'uk-dynamo-fleet',
    name: 'Operation Dynamo Armada (Dunkirk Rescue)',
    shortCode: 'DYNAMO',
    faction: 'uk',
    branch: 'naval_fleet',
    echelon: 'TF',
    commander: 'Vice Adm. Bertram Ramsay',
    strength: '860+ Royal Navy Destroyers & Civilian "Little Ships"',
    theater: 'west',
    startDate: '1940-05-26',
    endDate: '1940-06-04',
    description: 'An improvised rescue armada of destroyers, ferries, trawlers, yachts, and fishing boats sailing across the English Channel under Stuka dive-bomber attack to pull 338,226 trapped soldiers off Dunkirk’s beaches!',
    classroomNote: 'British planners hoped to save 45,000 men—instead they saved over 338,000 in 9 days!',
    waypoints: [
      { date: '1940-05-26', lon: 1.50, lat: 51.20, status: 'moving', note: 'Dover & Ramsgate armada launches!' },
      { date: '1940-05-30', lon: 2.15, lat: 51.12, status: 'attacking', note: 'Peak evacuation — 68,000 soldiers rescued in a single day!' },
      { date: '1940-06-04', lon: 1.45, lat: 51.15, status: 'moving', note: '338,226 Allied soldiers brought safely to England!' },
    ],
  },
  {
    id: 'allied-neptune-armada',
    name: 'Operation Neptune — D-Day Invasion Armada',
    shortCode: 'NEPTUNE',
    faction: 'allies',
    branch: 'naval_fleet',
    echelon: 'TF',
    commander: 'Adm. Sir Bertram Ramsay',
    strength: '6,939 Ships (1,213 Warships, 4,126 Landing Craft, 2 Mulberry Harbors)',
    theater: 'west',
    startDate: '1944-05-15',
    endDate: '1944-07-05',
    description: 'The largest amphibious armada in human history! Assembled in southern British ports, converged south of the Isle of Wight ("Piccadilly Circus"), bombarded Atlantic Wall bunkers with battleships, landed 156,000 troops on June 6, and towed entire prefabricated concrete Mulberry Harbors across the Channel!',
    classroomNote: 'Look at the sea between Portsmouth and Normandy on June 6, 1944: nearly 7,000 Allied ships crossed those 100 miles of rough water in a single night!',
    waypoints: [
      { date: '1944-05-15', lon: -1.4, lat: 50.65, status: 'staging', note: 'Packing Plymouth, Weymouth, Portsmouth & Solent harbors' },
      { date: '1944-06-05', lon: -1.1, lat: 50.35, status: 'moving', note: 'Converging on "Piccadilly Circus" — Eisenhower says "OK, let’s go!"' },
      { date: '1944-06-06', lon: -0.75, lat: 49.55, status: 'attacking', note: 'D-DAY! Naval gunfire & landings across Utah, Omaha, Gold, Juno & Sword!' },
      { date: '1944-06-18', lon: -0.65, lat: 49.42, status: 'convoy', note: 'Mulberry artificial harbors unloading 10,000 tons/day onto Normandy!' },
      { date: '1944-07-05', lon: -0.80, lat: 49.55, status: 'convoy', note: '1 MILLION Allied troops safely landed in France!' },
    ],
  },
  {
    id: 'uk-force-h-med',
    name: 'Royal Navy Force H (Gibraltar & Malta)',
    shortCode: 'FORCE H',
    faction: 'uk',
    branch: 'naval_fleet',
    echelon: 'TF',
    commander: 'Adm. Sir James Somerville',
    strength: 'Carriers (Ark Royal) & Capital Ships',
    theater: 'mediterranean',
    startDate: '1940-06-28',
    endDate: '1943-10-01',
    description: 'Guarded the Strait of Gibraltar, helped cripple the Bismarck, fought through deadly Axis air/submarine attacks to save starving Malta (Operation Pedestal, Aug 1942), and covered the Torch & Sicily landings.',
    classroomNote: 'When the crippled oil tanker SS Ohio limped into Malta lashed between two destroyers in Aug 1942, she saved the island from surrendering!',
    waypoints: [
      { date: '1940-06-28', lon: -5.35, lat: 35.98, status: 'patrolling', note: 'Gibraltar naval fortress approaches' },
      { date: '1941-05-20', lon: -6.2, lat: 35.9, status: 'moving', note: 'Exits Strait of Gibraltar into Atlantic to intercept Bismarck' },
      { date: '1941-05-21', lon: -9.6, lat: 36.8, status: 'moving', note: 'Rounds Cape St. Vincent clear of southern Portugal' },
      { date: '1941-05-23', lon: -10.5, lat: 43.0, status: 'moving', note: 'Steams north off western Iberia into North Atlantic' },
      { date: '1941-05-26', lon: -17.5, lat: 48.8, status: 'attacking', note: 'Ark Royal Swordfish cripple Bismarck!' },
      { date: '1941-06-05', lon: -10.5, lat: 43.0, status: 'moving', note: 'Returns south through Eastern Atlantic west of Iberia' },
      { date: '1941-06-10', lon: -9.6, lat: 36.8, status: 'moving', note: 'Rounds Cape St. Vincent toward Strait of Gibraltar' },
      { date: '1941-06-15', lon: -6.2, lat: 35.9, status: 'moving', note: 'Approaches Strait of Gibraltar' },
      { date: '1941-06-20', lon: -5.35, lat: 35.98, status: 'patrolling', note: 'Returns to Gibraltar base guarding Western Mediterranean' },
      { date: '1942-08-09', lon: -2.0, lat: 36.0, status: 'moving', note: 'Transits Alboran Sea escorting Operation Pedestal convoy' },
      { date: '1942-08-10', lon: 2.5, lat: 37.8, status: 'moving', note: 'Crosses open Western Mediterranean north of Algiers' },
      { date: '1942-08-11', lon: 7.5, lat: 37.8, status: 'moving', note: 'Steams east north of Tunisia toward Strait of Sicily' },
      { date: '1942-08-13', lon: 11.2, lat: 37.3, status: 'attacking', note: 'OPERATION PEDESTAL — heroic convoy saves Malta!' },
      { date: '1942-10-01', lon: 7.5, lat: 37.8, status: 'patrolling', note: 'Patrols open Western Mediterranean north of North Africa' },
      { date: '1942-11-08', lon: 2.5, lat: 37.8, status: 'attacking', note: 'Covering Operation Torch landings in North Africa' },
      { date: '1943-05-01', lon: 7.5, lat: 37.8, status: 'patrolling', note: 'Supports final Tunisia blockade in open Western Mediterranean' },
      { date: '1943-07-05', lon: 11.2, lat: 37.3, status: 'moving', note: 'Deploys east through Strait of Sicily for Operation Husky' },
      { date: '1943-07-10', lon: 14.0, lat: 36.2, status: 'attacking', note: 'Covering Sicily & Salerno landings' },
    ],
  },

  // =========================================================================
  // UK & ALLIED AIR COMMANDS (VISIBLE BASES IN BRITAIN & ITALY!)
  // =========================================================================
  {
    id: 'uk-raf-fighter-cmd',
    name: 'RAF Fighter Command (11 Group — Dowding System)',
    shortCode: 'RAF FTR',
    faction: 'uk',
    branch: 'fighter',
    echelon: 'AF',
    commander: 'ACM Hugh Dowding & AVM Keith Park -> AM Sholto Douglas (from Nov 1940)',
    strength: 'Spitfires, Hurricanes & Chain Home Radar Network',
    theater: 'uk',
    startDate: '1940-06-25',
    endDate: '1941-06-01',
    description: 'Britain’s high-tech radar-guided air defense shield! Outnumbered RAF pilots (including British, Polish, Czech, Canadian, NZ & volunteer American pilots) defeated the Luftwaffe in the Battle of Britain, forcing Hitler to cancel Operation Sea Lion.',
    classroomNote: 'Churchill immortalized RAF Fighter Command: "Never in the field of human conflict was so much owed by so many to so few."',
    waypoints: [
      { date: '1940-06-25', lon: -0.45, lat: 51.55, status: 'defending', note: 'Uxbridge 11 Group Bunker & Chain Home Radar active' },
      { date: '1940-09-15', lon: 0.20, lat: 51.35, status: 'attacking', note: 'BATTLE OF BRITAIN DAY! Luftwaffe shattered over Kent & London!' },
      { date: '1941-05-15', lon: -0.30, lat: 51.50, status: 'defending', note: 'Night fighters defending against The Blitz' },
    ],
  },
  {
    id: 'us-8-air-force',
    name: 'USAAF 8th Air Force ("The Mighty Eighth")',
    shortCode: '8th AF',
    faction: 'usa',
    branch: 'bomber',
    echelon: 'AF',
    commander: 'Gen. Ira Eaker -> Gen. Jimmy Doolittle',
    strength: '2,000+ B-17 & B-24 Heavy Bombers + P-51 Mustang Escorts',
    theater: 'uk',
    startDate: '1942-07-01',
    endDate: '1945-05-08',
    description: 'Packed over 100 airfields across East Anglia (England), launching thousand-bomber daylight formations deep into Nazi Germany. After devastating 1943 losses at Schweinfurt, the arrival of long-range P-51 Mustang escorts in early 1944 broke the Luftwaffe’s back before D-Day!',
    classroomNote: 'More American airmen died in the 8th Air Force (26,000+ KIA) than in the entire U.S. Marine Corps in the Pacific War!',
    waypoints: [
      { date: '1942-07-01', lon: 0.70, lat: 52.35, status: 'staging', note: 'First U.S. bomber bases built across East Anglia!' },
      { date: '1943-08-17', lon: 0.85, lat: 52.40, status: 'attacking', note: 'Daylight precision raids (Schweinfurt-Regensburg) — brutal losses' },
      { date: '1944-02-20', lon: 0.90, lat: 52.45, status: 'attacking', note: '"BIG WEEK" with P-51 Mustangs — destroys Luftwaffe air superiority!' },
      { date: '1944-06-06', lon: 0.65, lat: 52.20, status: 'attacking', note: 'Total air supremacy over Normandy — German tanks cannot move by day!' },
      { date: '1945-03-01', lon: 0.75, lat: 52.35, status: 'attacking', note: 'Crushing German synthetic oil & rail networks' },
    ],
  },
  {
    id: 'uk-raf-bomber-cmd',
    name: 'RAF Bomber Command (Arthur Harris)',
    shortCode: 'RAF BMB',
    faction: 'uk',
    branch: 'bomber',
    echelon: 'AF',
    commander: 'Air Chief Marshal Sir Arthur Harris',
    strength: 'Avro Lancaster & Halifax Night Heavy Bombers',
    theater: 'uk',
    startDate: '1940-05-15',
    endDate: '1945-05-08',
    description: 'Operated from airfields across Lincolnshire and Yorkshire, conducting relentless night area-bombing raids on German industrial cities (Cologne, Ruhr dams, Hamburg, Berlin, Dresden) and forcing Germany to divert 2 million personnel and thousands of 88mm guns to home air defense.',
    classroomNote: 'Notice the Allied division of labor: RAF bombed by NIGHT, while the U.S. 8th Air Force bombed by DAY—"round-the-clock bombing."',
    waypoints: [
      { date: '1940-05-15', lon: -0.55, lat: 53.25, status: 'staging', note: 'Lincolnshire & Yorkshire bomber airfields' },
      { date: '1942-05-30', lon: -0.50, lat: 53.30, status: 'attacking', note: 'First 1,000-Bomber Raid strikes Cologne!' },
      { date: '1943-07-24', lon: -0.45, lat: 53.25, status: 'attacking', note: 'Operation Gomorrah — Hamburg firestorm' },
      { date: '1945-02-13', lon: -0.50, lat: 53.25, status: 'attacking', note: 'Dresden raid & final offensive' },
    ],
  },
  {
    id: 'us-15-air-force',
    name: 'USAAF 15th Air Force (Foggia, Italy)',
    shortCode: '15th AF',
    faction: 'usa',
    branch: 'bomber',
    echelon: 'AF',
    commander: 'Gen. Nathan Twining (incl. Tuskegee Airmen 332nd FG!)',
    strength: 'B-17/B-24 Heavy Bombers & Red-Tail P-51 Escorts',
    theater: 'mediterranean',
    startDate: '1943-11-01',
    endDate: '1945-05-08',
    description: 'Operating from southern Italy’s Foggia airbase complex, struck Axis oil refineries at Ploiești (Romania), aircraft factories in Austria, and German rail hubs—escorted by the legendary African-American Tuskegee Airmen ("Red Tails")!',
    classroomNote: 'From Italy, U.S. bombers could finally hit Nazi Germany’s vital Romanian oil refineries at Ploiești and industrial targets in southern Germany.',
    waypoints: [
      { date: '1943-11-01', lon: 15.55, lat: 41.46, status: 'staging', note: 'Foggia Airfield Complex, Southern Italy' },
      { date: '1944-04-15', lon: 15.55, lat: 41.46, status: 'attacking', note: 'Systematic destruction of Ploiești oil refineries!' },
      { date: '1945-03-24', lon: 15.55, lat: 41.46, status: 'attacking', note: 'Tuskegee Airmen escort 1,600-mile round-trip raid to Berlin!' },
    ],
  },
  // =========================================================================
  // COALITION, MEDITERRANEAN & EASTERN FRONT ICONIC FORMATIONS
  // =========================================================================
  {
    id: 'pol-2-corps-anders',
    name: 'Polish II Corps (Gen. Władysław Anders — Monte Cassino)',
    shortCode: 'II POL',
    faction: 'poland',
    branch: 'infantry',
    echelon: 'XXX',
    commander: 'Lt. Gen. Władysław Anders',
    strength: '~50,000 Polish soldiers evacuated from Soviet camps via Iran',
    theater: 'mediterranean',
    startDate: '1943-08-01',
    endDate: '1945-05-02',
    description: 'Formed largely from Polish prisoners released from Soviet Gulags after Hitler invaded the USSR, marched out through Iran and Palestine to Italy—where they stormed the fortified Abbey of Monte Cassino in May 1944 after three previous Allied assaults failed!',
    classroomNote: 'Even after Poland was conquered in 1939, Polish forces became the 4th-largest Allied military in Europe—fighting in Britain’s skies, Normandy, Arnhem, and Monte Cassino (accompanied by Wojtek, their famous artillery-carrying Syrian brown bear!).',
    waypoints: [
      { date: '1943-08-01', lon: 34.80, lat: 31.80, status: 'staging', note: 'Training in Palestine & Egypt after epic evacuation via Iran' },
      { date: '1944-05-18', lon: 13.81, lat: 41.49, status: 'attacking', note: 'MONTE CASSINO! Hoists Polish flag over the shattered Abbey!' },
      { date: '1944-07-18', lon: 13.52, lat: 43.62, status: 'attacking', note: 'Captures strategic Adriatic port of Ancona' },
      { date: '1945-04-21', lon: 11.34, lat: 44.49, status: 'attacking', note: 'Breaks Gothic Line & liberates Bologna in Po Valley offensive!' },
    ],
  },
  {
    id: 'fra-2-armored-leclerc',
    name: 'Free French 2nd Armored Division ("2e DB" — Gen. Leclerc)',
    shortCode: '2e DB FR',
    faction: 'free_france',
    branch: 'panzer',
    echelon: 'XX',
    commander: 'Gen. Philippe Leclerc de Hauteclocque',
    strength: '~14,500 Free French & colonial troops + Spanish Republican veterans',
    theater: 'west',
    startDate: '1941-03-01',
    endDate: '1945-05-08',
    description: 'Born from a tiny Free French desert column in Chad that swore the "Oath of Kufra" not to lay down arms until France’s flag flew over Strasbourg again—crossed the Sahara, landed in Normandy, spearheaded the Liberation of Paris, fulfilled their oath at Strasbourg, and reached Hitler’s Eagle’s Nest!',
    classroomNote: 'The very first Allied halftracks to reach Paris City Hall on August 24, 1944 ("La Nueve") were Spanish anti-fascist exiles fighting inside Leclerc’s Free French armored division!',
    waypoints: [
      { date: '1941-03-01', lon: 23.29, lat: 24.18, status: 'attacking', note: 'Captures Kufra Oasis in Sahara — swears Oath to liberate Strasbourg!' },
      { date: '1943-01-26', lon: 13.19, lat: 32.89, status: 'moving', note: 'Completes 1,500-mile Sahara march to link up with 8th Army in Tripoli' },
      { date: '1943-09-15', lon: -6.9, lat: 33.9, status: 'staging', note: 'Re-equipped with American M4 Sherman tanks in Temara, Morocco' },
      { date: '1944-04-20', lon: -0.8, lat: 53.7, status: 'staging', note: 'Sails past Gibraltar & North Atlantic to Yorkshire, England for Overlord' },
      { date: '1944-08-01', lon: -1.17, lat: 49.41, status: 'staging', note: 'Lands on Utah Beach, Normandy with American Sherman tanks' },
      { date: '1944-08-25', lon: 2.35, lat: 48.86, status: 'attacking', note: 'LIBERATION OF PARIS! German garrison surrenders to Gen. Leclerc!' },
      { date: '1944-11-23', lon: 7.75, lat: 48.58, status: 'attacking', note: 'Liberates Strasbourg — Oath of Kufra fulfilled!' },
      { date: '1945-05-04', lon: 13.00, lat: 47.63, status: 'attacking', note: 'Reaches Hitler’s alpine retreat at Berchtesgaden, Bavaria' },
    ],
  },
  {
    id: 'can-3-inf-juno',
    name: 'Canadian 3rd Infantry Division ("Water Rats" — Juno Beach)',
    shortCode: '3rd CAN',
    faction: 'canada',
    branch: 'infantry',
    echelon: 'XX',
    commander: 'Maj. Gen. Rod Keller -> Maj. Gen. Daniel Spry',
    strength: '~17,500 Canadian infantry & armored support',
    theater: 'west',
    startDate: '1944-01-15',
    endDate: '1945-05-08',
    description: 'Stormed Juno Beach on D-Day against heavy seawall defenses and pushed farther inland than any other Allied division on June 6! Later fought bitter urban battles in Caen, cleared the flooded Scheldt Estuary to open Antwerp’s port, and liberated the starving Netherlands.',
    classroomNote: 'Canada—a country of just 11 million people—mobilized over 1.1 million volunteers, ran its own D-Day beach (Juno), and is still honored every spring in the Netherlands with the Ottawa Tulip Festival.',
    waypoints: [
      { date: '1944-01-15', lon: -1.40, lat: 50.90, status: 'staging', note: 'Amphibious assault training near Southampton, England' },
      { date: '1944-06-06', lon: -0.45, lat: 49.33, status: 'attacking', note: 'D-DAY JUNO BEACH! Achieves deepest Allied penetration on June 6!' },
      { date: '1944-07-09', lon: -0.37, lat: 49.18, status: 'attacking', note: 'Fights through ruins to liberate northern Caen' },
      { date: '1944-10-25', lon: 3.70, lat: 51.35, status: 'attacking', note: 'Battle of the Scheldt — clears flooded dikes to open Antwerp port!' },
      { date: '1945-04-15', lon: 6.16, lat: 52.51, status: 'attacking', note: 'Liberates northeastern Netherlands & drives into northern Germany' },
    ],
  },
  {
    id: 'ussr-62-8-guards-chuikov',
    name: 'Soviet 62nd / 8th Guards Army (Gen. Vasily Chuikov)',
    shortCode: '8th GDS RU',
    faction: 'ussr',
    branch: 'infantry',
    echelon: 'XXXX',
    commander: 'Col. Gen. Vasily Chuikov',
    strength: 'Defenders of Stalingrad -> Storming Seelow Heights & Berlin',
    theater: 'east',
    startDate: '1942-09-12',
    endDate: '1945-05-08',
    description: 'Clung to a 200-yard strip of shattered concrete along the Volga River in Stalingrad by inventing "hugging" urban tactics (staying within grenade throw so Luftwaffe bombers could not strike), was honored as the 8th Guards Army, and fought 1,300 miles west all the way to accept Berlin’s surrender!',
    classroomNote: 'Chuikov ordered his troops in Stalingrad to "hug" German lines so closely that Luftwaffe dive-bombers risked hitting their own soldiers—turning blitzkrieg into brutal room-to-room "Rattenkrieg" (Rat War).',
    waypoints: [
      { date: '1942-09-12', lon: 44.52, lat: 48.72, status: 'defending', note: 'STALINGRAD! "There is no land beyond the Volga!" Holds ruined factories!' },
      { date: '1943-02-02', lon: 44.52, lat: 48.72, status: 'attacking', note: 'German 6th Army surrenders — renamed elite 8th Guards Army!' },
      { date: '1944-04-10', lon: 30.72, lat: 46.48, status: 'attacking', note: 'Liberates Odessa on the Black Sea in Ukrainian spring offensive' },
      { date: '1944-08-01', lon: 21.30, lat: 51.77, status: 'attacking', note: 'Seizes vital Magnuszew bridgehead across the Vistula River, Poland' },
      { date: '1945-04-16', lon: 14.38, lat: 52.53, status: 'attacking', note: 'Storms heavily fortified Seelow Heights guarding Berlin!' },
      { date: '1945-05-02', lon: 13.40, lat: 52.52, status: 'attacking', note: 'Accepts unconditional surrender of the Berlin garrison in person!' },
    ],
  },
  {
    id: 'allies-brazil-feb',
    name: 'Brazilian Expeditionary Force — FEB ("The Smoking Snakes")',
    shortCode: 'FEB BRA',
    faction: 'allies',
    branch: 'mountain',
    echelon: 'XX',
    commander: 'Maj. Gen. João Baptista Mascarenhas de Morais',
    strength: '~25,700 Brazilian soldiers & fighter pilots in Italy',
    theater: 'mediterranean',
    startDate: '1944-07-02',
    endDate: '1945-05-02',
    description: 'The ONLY independent South American ground combat force to fight in Europe: crossed the Atlantic after German U-boats sank Brazilian ships, braved freezing Apennine mountain winters to capture Monte Castello, and forced the surrender of an entire German infantry division in the Po Valley!',
    classroomNote: 'Skeptics joked "it is more likely for a snake to smoke a pipe than for Brazil to go to war"—so Brazilian soldiers proudly sewed a pipe-smoking cobra patch ("A Cobra Vai Fumar!") onto their uniforms!',
    waypoints: [
      { date: '1944-07-02', lon: -43.17, lat: -22.91, status: 'staging', note: 'Sails from Rio de Janeiro across U-boat-hunted South Atlantic!' },
      { date: '1944-07-08', lon: -24.5, lat: 11.5, status: 'moving', note: 'USS General Mann convoy crosses Central Atlantic under destroyer escort' },
      { date: '1944-07-12', lon: -5.6, lat: 36.0, status: 'moving', note: 'Passes Strait of Gibraltar into the Mediterranean' },
      { date: '1944-07-16', lon: 14.26, lat: 40.85, status: 'staging', note: 'Arrives in Naples, Italy — joins U.S. Fifth Army' },
      { date: '1945-02-21', lon: 10.95, lat: 44.22, status: 'attacking', note: 'BATTLE OF MONTE CASTELLO! Breaches frozen Apennine Gothic Line!' },
      { date: '1945-04-29', lon: 10.22, lat: 44.75, status: 'attacking', note: 'Encircles & captures entire German 148th Division (14,700 POWs) near Parma!' },
    ],
  },
  {
    id: 'us-332-tuskegee-red-tails',
    name: 'USAAF 332nd Fighter Group — Tuskegee Airmen ("Red Tails")',
    shortCode: '332nd RED',
    faction: 'usa',
    branch: 'fighter',
    echelon: 'AF',
    commander: 'Col. Benjamin O. Davis Jr.',
    strength: 'P-40 / P-47 / Red-Tailed P-51 Mustang Fighter Escorts',
    theater: 'mediterranean',
    startDate: '1943-06-02',
    endDate: '1945-05-08',
    description: 'America’s pioneering African-American military aviators who fought racism at home and the Luftwaffe abroad ("Double V" campaign): flew over 15,000 combat sorties from North Africa and Ramitelli, Italy, earning a legendary bomber-escort record and downing three German Me 262 jets over Berlin!',
    classroomNote: 'Their extraordinary combat record directly accelerated President Truman’s 1948 Executive Order 9981 desegregating the entire U.S. Armed Forces.',
    waypoints: [
      { date: '1943-06-02', lon: 11.99, lat: 36.79, status: 'attacking', note: '99th Fighter Squadron flies first combat missions over Pantelleria & Sicily!' },
      { date: '1944-01-27', lon: 12.63, lat: 41.45, status: 'attacking', note: 'Downs 12 Luftwaffe fighters in 2 days protecting Anzio beachhead!' },
      { date: '1944-05-15', lon: 15.06, lat: 41.93, status: 'staging', note: 'Deploys to Ramitelli Airfield, Italy — paints P-51 tails iconic crimson!' },
      { date: '1944-08-18', lon: 26.02, lat: 44.94, status: 'attacking', note: 'Deep strategic bomber escorts over Ploiești oil refineries & Vienna' },
      { date: '1945-03-24', lon: 13.40, lat: 52.52, status: 'attacking', note: '1,600-mile escort raid to Berlin — shoots down 3 German Me 262 jets!' },
    ],
  },
  {
    id: 'ita-8-army-armir',
    name: 'Italian 8th Army (ARMIR — Eastern Front Don Sector)',
    shortCode: '8th ITA',
    faction: 'italy',
    branch: 'infantry',
    echelon: 'XXXX',
    commander: 'Gen. Italo Gariboldi',
    strength: '~235,000 troops (incl. elite Alpini Mountain Corps — thinly stretched on Don steppe)',
    theater: 'east',
    startDate: '1942-07-09',
    endDate: '1943-02-15',
    description: 'Mussolini’s expeditionary army guarding 170 miles of the frozen Don River flank north of Stalingrad with weak anti-tank guns and summer boots. Shattered by Soviet Operation Little Saturn in December 1942, its Alpini divisions fought a harrowing sub-zero breakout at Nikolayevka.',
    classroomNote: 'Nearly half of ARMIR’s 235,000 soldiers were killed, frostbitten, or captured on the Don River—devastating Italian public morale and accelerating Mussolini’s downfall in 1943.',
    waypoints: [
      { date: '1942-07-09', lon: 37.80, lat: 48.02, status: 'staging', note: 'Concentrates near Stalino (Donetsk) before marching to the Don River' },
      { date: '1942-08-20', lon: 40.60, lat: 49.95, status: 'defending', note: 'Holds 170-mile Don River flank guarding Army Group B north of Stalingrad' },
      { date: '1942-12-16', lon: 40.50, lat: 49.85, status: 'encircled', note: 'Soviet Operation Little Saturn smashes through thinly held Don defenses!' },
      { date: '1943-01-26', lon: 38.55, lat: 50.62, status: 'retreating', note: 'Battle of Nikolayevka — Alpini survivors punch through Soviet ring in -35°C frost' },
      { date: '1943-02-15', lon: 30.98, lat: 52.43, status: 'retreating', note: 'Shattered remnants reach Gomel railheads and withdraw back to Italy' },
    ],
  },
  {
    id: 'ita-regia-marina',
    name: 'Italian Regia Marina Battle Fleet (Littorio, Vittorio Veneto & Roma)',
    shortCode: 'REGIA MAR',
    faction: 'italy',
    branch: 'battleship',
    echelon: 'TF',
    commander: 'Adm. Inigo Campioni -> Adm. Angelo Iachino -> Adm. Carlo Bergamini',
    strength: 'Modern Littorio-class Battleships, Heavy Cruisers & 100+ Submarines',
    theater: 'mediterranean',
    startDate: '1940-06-10',
    endDate: '1943-09-10',
    description: 'One of the world’s largest and sleekest surface navies in 1940, lacking aircraft carriers and radar yet escorting vital Libyan supply convoys across the Mediterranean. Crippled at Taranto and Cape Matapan and starved of fuel oil, the fleet sailed to Malta under the September 1943 Armistice—losing flagship Roma to a German Fritz X guided bomb en route.',
    classroomNote: 'Britain’s November 11, 1940 Swordfish torpedo raid on Taranto Harbor disabled three Italian battleships in shallow water—directly inspiring Japan’s Admiral Yamamoto to plan the Pearl Harbor attack!',
    waypoints: [
      { date: '1940-06-10', lon: 17.23, lat: 40.47, status: 'staging', note: 'Main battle fleet anchored at Taranto contesting Mediterranean sea control' },
      { date: '1940-11-11', lon: 17.23, lat: 40.47, status: 'defending', note: 'Battle of Taranto — HMS Illustrious Swordfish biplanes torpedo 3 battleships!' },
      { date: '1941-03-28', lon: 22.48, lat: 36.15, status: 'retreating', note: 'Battle of Cape Matapan — Royal Navy radar night ambush sinks 3 heavy cruisers!' },
      { date: '1942-06-15', lon: 15.50, lat: 36.20, status: 'patrolling', note: 'Escorts North Africa convoys & intercepts Malta relief forces despite oil shortages' },
      { date: '1943-09-09', lon: 8.70, lat: 41.15, status: 'moving', note: 'Sailing to Malta under Armistice — German Fritz X guided bomb sinks flagship Roma!' },
      { date: '1943-09-10', lon: 14.51, lat: 35.90, status: 'surrendered', note: 'Surviving Italian battle fleet reaches Valletta, Malta under Allied Armistice terms' },
    ],
  },
];

export const MILITARY_UNITS: MilitaryUnit[] = [...EUROPEAN_MILITARY_UNITS, ...GLOBAL_MILITARY_UNITS];

export interface SampledUnitState {
  unit: MilitaryUnit;
  lon: number;
  lat: number;
  status: UnitStatus;
  dropOrigin?: [number, number];
  dropProgress?: number; // 0..1 during airborne drop window
  note?: string;
  headingDeg: number;
  opacity: number;
  isMoving: boolean;
  trail: [number, number][];
}

interface ParsedWaypoint {
  day: number;
  lon: number;
  lat: number;
  status: UnitStatus;
  dropOrigin?: [number, number];
  note?: string;
}

interface ParsedUnitCache {
  startDay: number;
  endDay: number;
  waypoints: ParsedWaypoint[];
}

const UNIT_DAY_CACHE = new Map<string, ParsedUnitCache>();
for (const u of MILITARY_UNITS) {
  UNIT_DAY_CACHE.set(u.id, {
    startDay: parseDateToDay(u.startDate),
    endDay: parseDateToDay(u.endDate),
    waypoints: u.waypoints.map((w) => ({
      day: parseDateToDay(w.date),
      lon: w.lon,
      lat: w.lat,
      status: w.status,
      dropOrigin: w.dropOrigin,
      note: w.note,
    })),
  });
}

// Clamped Catmull-Rom 1D interpolation (smooth corners with zero overshoot)
function catmullRom1D(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  const v =
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  const lo = Math.min(p1, p2) - Math.abs(p2 - p1) * 0.12;
  const hi = Math.max(p1, p2) + Math.abs(p2 - p1) * 0.12;
  return v < lo ? lo : v > hi ? hi : v;
}

function findWaypointSegment(wps: ParsedWaypoint[], day: number): number {
  let lo = 0;
  let hi = wps.length - 2;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (day < wps[mid].day) hi = mid - 1;
    else if (day > wps[mid + 1].day) lo = mid + 1;
    else return mid;
  }
  return Math.max(0, Math.min(wps.length - 2, lo));
}

function evalUnitCoord(wps: ParsedWaypoint[], day: number): [number, number] {
  if (day <= wps[0].day) return [wps[0].lon, wps[0].lat];
  const last = wps[wps.length - 1];
  if (day >= last.day) return [last.lon, last.lat];

  const i = findWaypointSegment(wps, day);
  const w0 = wps[i];
  const w1 = wps[i + 1];
  const span = Math.max(1, w1.day - w0.day);
  const rawT = (day - w0.day) / span;
  if (w1.status === 'airborne_drop' && w1.dropOrigin) {
    const dropWindow = Math.min(6, Math.max(0.25, w1.day - w0.day));
    const dropWindowStart = w1.day - dropWindow;
    if (day < dropWindowStart) {
      const prepSpan = Math.max(1e-6, dropWindowStart - w0.day);
      const prepT = Math.min(1, Math.max(0, (day - w0.day) / prepSpan));
      const smoothPrep = prepT * prepT * (3 - 2 * prepT);
      return [
        lerp(w0.lon, w1.dropOrigin[0], smoothPrep),
        lerp(w0.lat, w1.dropOrigin[1], smoothPrep),
      ];
    }
    const dp = Math.min(1, Math.max(0, (day - dropWindowStart) / dropWindow));
    return [lerp(w1.dropOrigin[0], w1.lon, dp), lerp(w1.dropOrigin[1], w1.lat, dp)];
  }
  const smooth = rawT * rawT * (3 - 2 * rawT);
  const u = rawT * 0.55 + smooth * 0.45;
  const prev = wps[Math.max(0, i - 1)];
  const next = wps[Math.min(wps.length - 1, i + 2)];
  const segDist = Math.hypot(w1.lon - w0.lon, w1.lat - w0.lat);
  if (segDist < 0.05) return [w0.lon, w0.lat];
  if (
    Math.hypot(w0.lon - prev.lon, w0.lat - prev.lat) < 35 &&
    Math.hypot(next.lon - w1.lon, next.lat - w1.lat) < 35 &&
    segDist < 45
  ) {
    return [
      catmullRom1D(prev.lon, w0.lon, w1.lon, next.lon, u),
      catmullRom1D(prev.lat, w0.lat, w1.lat, next.lat, u),
    ];
  }
  return [lerp(w0.lon, w1.lon, u), lerp(w0.lat, w1.lat, u)];
}

export function getUnitParsedWaypoints(unitId: string): ParsedWaypoint[] {
  return UNIT_DAY_CACHE.get(unitId)?.waypoints || [];
}

/**
 * Computes unit heading angle in degrees aligned with the Miller cylindrical projection's
 * vertical stretch factor sec(0.8 * lat) so chevrons align accurately with high-latitude motion wakes.
 */
export function computeProjectedHeadingDeg(dLon: number, dLat: number, latDeg: number): number {
  const clampedLat = Math.max(-62, Math.min(78, latDeg));
  const millerScaleY = 1 / Math.cos((0.8 * clampedLat * Math.PI) / 180);
  return (Math.atan2(dLat * millerScaleY, dLon) * 180) / Math.PI;
}

export function sampleUnitAtDay(unit: MilitaryUnit, day: number): SampledUnitState | null {
  if (!Number.isFinite(day)) return null;
  const cached = UNIT_DAY_CACHE.get(unit.id);
  if (!cached) return null;
  if (day < cached.startDay || day > cached.endDay) return null;

  const wps = cached.waypoints;
  if (wps.length === 0) return null;

  // Smooth fade-in on deployment (5 days) and fade-out at deactivation (5 days)
  const fadeIn = Math.min(1, Math.max(0.18, (day - cached.startDay + 0.5) / 5));
  const fadeOut = Math.min(1, Math.max(0.18, (cached.endDay - day + 0.5) / 5));
  const opacity = Math.min(fadeIn, fadeOut);

  if (day <= wps[0].day) {
    return {
      unit,
      lon: wps[0].lon,
      lat: wps[0].lat,
      status: wps[0].status,
      dropOrigin: wps[0].dropOrigin,
      dropProgress: wps[0].status === 'airborne_drop' ? 1 : undefined,
      note: wps[0].note,
      headingDeg: 0,
      opacity,
      isMoving: false,
      trail: [],
    };
  }

  if (day < wps[wps.length - 1].day) {
    const i = findWaypointSegment(wps, day);
    const w0 = wps[i];
    const w1 = wps[i + 1];
    const d0 = w0.day;
    const d1 = w1.day;
    if (day >= d0 && day <= d1) {
      const span = Math.max(1, d1 - d0);
      const t = (day - d0) / span;

      if (w1.status === 'airborne_drop' && w1.dropOrigin) {
        const dropWindow = Math.min(6, Math.max(0.25, d1 - d0));
        const dropWindowStart = d1 - dropWindow;
        if (day < dropWindowStart) {
          const prepSpan = Math.max(1e-6, dropWindowStart - d0);
          const prepT = Math.min(1, Math.max(0, (day - d0) / prepSpan));
          const smoothPrep = prepT * prepT * (3 - 2 * prepT);
          const prepLon = lerp(w0.lon, w1.dropOrigin[0], smoothPrep);
          const prepLat = lerp(w0.lat, w1.dropOrigin[1], smoothPrep);
          return {
            unit,
            lon: prepLon,
            lat: prepLat,
            status: w0.status,
            note: w0.note,
            headingDeg: 0,
            opacity,
            isMoving: false,
            trail: [],
          };
        }
        const dp = Math.min(1, Math.max(0, (day - dropWindowStart) / dropWindow));
        return {
          unit,
          lon: lerp(w1.dropOrigin[0], w1.lon, dp),
          lat: lerp(w1.dropOrigin[1], w1.lat, dp),
          status: 'airborne_drop',
          dropOrigin: w1.dropOrigin,
          dropProgress: dp,
          note: w1.note,
          headingDeg: computeProjectedHeadingDeg(
            w1.lon - w1.dropOrigin[0],
            w1.lat - w1.dropOrigin[1],
            (w1.lat + w1.dropOrigin[1]) * 0.5
          ),
          opacity,
          isMoving: true,
          trail: [],
        };
      }

      const [lon, lat] = evalUnitCoord(wps, day);
      const dt = Math.min(2, span * 0.08);
      const [pLon, pLat] = evalUnitCoord(wps, Math.max(wps[0].day, day - dt));
      const [nLon, nLat] = evalUnitCoord(wps, Math.min(wps[wps.length - 1].day, day + dt));
      const dLon = nLon - pLon;
      const dLat = nLat - pLat;
      const hopDist = Math.hypot(w1.lon - w0.lon, w1.lat - w0.lat);
      const isMoving = hopDist > 0.35 && Math.hypot(dLon, dLat) > 0.015;
      const headingDeg = isMoving ? computeProjectedHeadingDeg(dLon, dLat, lat) : 0;

      // Build subtle recent wake/march trail (last ~20 days) for actively moving units
      const trail: [number, number][] = [];
      if (isMoving) {
        const trailSpan = Math.min(22, day - wps[0].day);
        if (trailSpan > 1) {
          for (let s = 5; s >= 0; s--) {
            trail.push(evalUnitCoord(wps, day - (trailSpan * s) / 5));
          }
        }
      }

      const postDropStatus: UnitStatus = isMoving ? 'moving' : 'attacking';
      const status: UnitStatus =
        w0.status === 'airborne_drop'
          ? day - d0 <= 12
            ? 'airborne_drop'
            : t > 0.85
            ? w1.status
            : postDropStatus
          : t > 0.85
          ? w1.status
          : w0.status;
      const note = t > 0.7 ? w1.note || w0.note : w0.note;
      return {
        unit,
        lon,
        lat,
        status,
        dropOrigin: status === 'airborne_drop' ? w0.dropOrigin : undefined,
        dropProgress: status === 'airborne_drop' ? 1 : undefined,
        note,
        headingDeg,
        opacity,
        isMoving,
        trail,
      };
    }
  }

  const last = wps[wps.length - 1];
  const lastStatus: UnitStatus =
    last.status === 'airborne_drop' && day - last.day > 12 ? 'attacking' : last.status;
  return {
    unit,
    lon: last.lon,
    lat: last.lat,
    status: lastStatus,
    dropOrigin: lastStatus === 'airborne_drop' ? last.dropOrigin : undefined,
    note: last.note,
    headingDeg: 0,
    opacity,
    isMoving: false,
    trail: [],
  };
}
