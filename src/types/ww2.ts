export type Alignment =
  | 'allied'
  | 'axis'
  | 'axis_cobelligerent'
  | 'soviet'
  | 'neutral'
  | 'neutral_pro_axis'
  | 'neutral_pro_allied'
  | 'contested'
  | 'allied_zones';

export type Occupier =
  | null
  | 'germany'
  | 'japan'
  | 'ussr'
  | 'italy'
  | 'western_allies'
  | 'allied_zones'
  | 'vichy'
  | 'axis_minor';

export type Faction =
  | 'germany'
  | 'japan'
  | 'usa'
  | 'uk'
  | 'canada'
  | 'australia'
  | 'china'
  | 'ussr'
  | 'france'
  | 'free_france'
  | 'italy'
  | 'poland'
  | 'finland'
  | 'yugoslavia'
  | 'allies';

export type UnitBranch =
  | 'panzer'
  | 'infantry'
  | 'airborne'
  | 'mechanized'
  | 'mountain'
  | 'fortress'
  | 'naval_fleet'
  | 'carrier'
  | 'battleship'
  | 'uboat'
  | 'submarine'
  | 'convoy'
  | 'troopship'
  | 'bomber'
  | 'fighter'
  | 'partisan';

export type UnitStatus =
  | 'staging'
  | 'moving'
  | 'attacking'
  | 'defending'
  | 'airborne_drop'
  | 'encircled'
  | 'retreating'
  | 'deception'
  | 'patrolling'
  | 'convoy'
  | 'surrendered'
  | 'sunk';

export type Echelon = 'AG' | 'XXXX' | 'XXX' | 'XX' | 'TF' | 'AF' | 'SUB' | 'CV';

export interface CountryPhase {
  start: string; // YYYY-MM-DD
  end: string;   // YYYY-MM-DD
  alignment: Alignment;
  occupier: Occupier;
  officialName: string;
  statusLabel: string;
  leader: string;
  summary: string;
  keyFact: string;
}

export interface CountryProfile {
  id: string;
  iso3: string;
  name: string;
  labelCoords: [number, number]; // [lon, lat]
  phases: CountryPhase[];
}

export interface UnitWaypoint {
  date: string;
  lon: number; // Can exceed 180 (e.g. 202 for Pearl Harbor) when crossing Pacific Date Line cleanly!
  lat: number;
  status: UnitStatus;
  dropOrigin?: [number, number];
  note?: string;
}

export interface MilitaryUnit {
  id: string;
  name: string;
  shortCode: string;
  faction: Faction;
  branch: UnitBranch;
  echelon: Echelon;
  commander: string;
  strength: string;
  theater: 'west' | 'east' | 'atlantic' | 'mediterranean' | 'north' | 'uk' | 'africa' | 'pacific' | 'asia' | 'americas';
  startDate: string;
  endDate: string;
  description: string;
  classroomNote: string;
  waypoints: UnitWaypoint[];
}

export interface FortificationLine {
  id: string;
  name: string;
  subtitle: string;
  builtBy: Faction;
  style: 'maginot' | 'siegfried' | 'atlantic_wall' | 'field_line';
  startDate: string;
  breachedDate?: string;
  milestoneLabel?: string;
  endDate: string;
  coordinates: [number, number][];
  description: string;
  classroomNote: string;
}

export interface AirOperation {
  id: string;
  name: string;
  faction: Faction;
  type: 'strategic_bombing' | 'blitz' | 'fighter_defense' | 'v1_v2' | 'airborne_corridor' | 'tactical' | 'airlift' | 'atomic';
  startDate: string;
  endDate: string;
  origin: [number, number];
  targets: { name: string; coords: [number, number] }[];
  intensity: number;
  aircraft: string;
  commander: string;
  description: string;
  classroomNote: string;
}

export interface NavalRoute {
  id: string;
  name: string;
  faction: Faction;
  type: 'convoy_atlantic' | 'convoy_pacific' | 'convoy_arctic' | 'troopship' | 'uboat_zone' | 'amphibious' | 'raider_track';
  startDate: string;
  endDate: string;
  coordinates: [number, number][];
  description: string;
  classroomNote: string;
}

export interface ForceArrow {
  id: string;
  label: string;
  faction: Faction;
  startDate: string;
  endDate: string;
  points: [number, number][];
  kind: 'panzer_thrust' | 'infantry_advance' | 'amphibious' | 'airborne' | 'pincer' | 'retreat' | 'island_hop';
  theater: string;
  description: string;
}

export interface BattleEvent {
  id: string;
  name: string;
  shortName: string;
  date: string;
  endDate: string;
  lon: number;
  lat: number;
  type: 'land_battle' | 'naval_battle' | 'air_battle' | 'amphibious' | 'airborne' | 'encirclement' | 'political' | 'atomic';
  victor: 'allies' | 'axis' | 'ussr' | 'contested' | 'political';
  importance: 1 | 2 | 3;
  theater: string;
  casualties?: string;
  commanders: string;
  summary: string;
  whyItMatters: string;
}

export interface PostWarZone {
  id: string;
  name: string;
  country: 'germany' | 'austria';
  power: 'usa' | 'uk' | 'france' | 'ussr' | 'poland_admin';
  labelCoords: [number, number];
  coordinates: [number, number][];
  description: string;
}

export interface CameraView {
  id: string;
  name: string;
  shortName: string;
  center: [number, number]; // [lon, lat] — supports >180° for unbroken Pacific framing!
  zoom: number;             // scale multiplier relative to full globe width
}

export interface ClassroomChapter {
  id: string;
  number: number;
  title: string;
  dateRange: string;
  startDate: string;
  jumpDate: string;
  endDate: string;
  eraTag: string;
  camera: { center: [number, number]; zoom: number };
  summary: string;
  keyTakeaways: string[];
  discussionPrompt: string;
  suggestedSpeed: number;
}

export interface LayerVisibility {
  political: boolean;
  occupationShading: boolean;
  frontlines: boolean;
  units: boolean;
  arrows: boolean;
  fortifications: boolean;
  airWar: boolean;
  navalWar: boolean;
  battles: boolean;
  ukBuildup: boolean;
  geography: boolean;
  seasons: boolean;
  labels: boolean;
}

export type IslandOwner = 'allies' | 'japan' | 'contested';

export interface IslandPhase {
  startDate: string;
  owner: IslandOwner;
  note: string;
}

export interface PacificIslandNode {
  id: string;
  name: string;
  lon: number; // Continuous unwrapped Pacific longitude (>180 for Midway/Hawaii/Aleutians)
  lat: number;
  strategicRole: string;
  phases: IslandPhase[];
}

export interface TacticalLandmark {
  id: string;
  name: string;
  subtitle: string;
  lon: number;
  lat: number;
  startDate: string;
  endDate: string;
  minZoom: number;
  kind: 'bridge' | 'dropzone' | 'harbor' | 'fortress' | 'ridge' | 'crossing' | 'memorial';
}

export type SelectedEntity =
  | { kind: 'country'; data: CountryProfile }
  | { kind: 'unit'; data: MilitaryUnit }
  | { kind: 'battle'; data: BattleEvent }
  | { kind: 'fortification'; data: FortificationLine }
  | { kind: 'air'; data: AirOperation }
  | { kind: 'naval'; data: NavalRoute }
  | { kind: 'postwar_zone'; data: PostWarZone }
  | { kind: 'island'; data: PacificIslandNode }
  | { kind: 'landmark'; data: TacticalLandmark }
  | null;
