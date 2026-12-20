export type GameScreen = 'title' | 'playing' | 'garage' | 'events' | 'paused' | 'gameover';

export type MapId = 'snow' | 'desert' | 'open_world';

export type GameModeId =
  | 'free_roam'
  | 'ice_race'
  | 'mountain_offroad'
  | 'forest_trail'
  | 'desert_race'
  | 'canyon_sprint'
  | 'oasis_roam'
  | 'open_world_roam'
  | 'city_street_race'
  | 'city_offroad_park';

export type SurfaceType = 'ice' | 'snow' | 'mud' | 'rock' | 'stream' | 'sand' | 'asphalt';

export type VehicleGroup = 'suv' | 'moto' | 'rally';

export type VehicleId =
  | 'scout'
  | 'rally_x'
  | 'hummer_h2'
  | 'desert_raptor'
  | 'tundra_6x6'
  | 'g_wagon'
  | 'apex_buggy'
  | 'moto_dirt'
  | 'moto_adventure'
  | 'moto_street'
  | 'moto_desert'
  | 'moto_hyper'
  | 'rally_gt'
  | 'rally_coupe'
  | 'rally_sedan'
  | 'rally_v10'
  | 'rally_hyper';

export type CameraMode = 'chase' | 'far' | 'hood';

export type LightingMood = 'day' | 'golden' | 'night';

export interface MapSpec {
  id: MapId;
  name: string;
  subtitle: string;
  badge: string;
  defaultMode: GameModeId;
  accentColor: string;
}

export const MAPS: MapSpec[] = [
  {
    id: 'snow',
    name: 'Qarlı Vadi',
    subtitle: 'Buzlu göl, şam meşəsi, palçıqlı çay yolu və qarlı dağ zirvəsi.',
    badge: 'Buz & Qar',
    defaultMode: 'ice_race',
    accentColor: '#38bdf8',
  },
  {
    id: 'desert',
    name: 'Qızıl Çöl',
    subtitle: 'Qum təpələri, qırmızı kanyon qayaları, vaha gölü və daş tağlar.',
    badge: 'Qum & Kanyon',
    defaultMode: 'desert_race',
    accentColor: '#f59e0b',
  },
  {
    id: 'open_world',
    name: 'Açıq Şəhər',
    subtitle: 'Geniş 6×6 şəhər prospektləri, göydələnlər, drift meydanı, dənizkənarı bulvar və şəhər içi off-road ralli parkı.',
    badge: 'Şəhər & Ralli',
    defaultMode: 'open_world_roam',
    accentColor: '#10b981',
  },
];

export const MAP_SPEC_MAP: Record<MapId, MapSpec> = {
  snow: MAPS[0],
  desert: MAPS[1],
  open_world: MAPS[2],
};

export type UpgradeKey = 'engine' | 'tires' | 'nitro' | 'suspension' | 'brakes';

export interface VehicleUpgrades {
  engine: number; // 0..3
  tires: number; // 0..3
  nitro: number; // 0..3
  suspension: number; // 0..3
  brakes: number; // 0..3
}

export type SpoilerStyle = 'stock' | 'sport' | 'gt';
export type UnderglowColor = 'none' | 'blue' | 'gold' | 'red' | 'green';
export type RideHeightSetting = 'low' | 'normal' | 'high';
export type WindowTintSetting = 'light' | 'dark' | 'mirror';

export interface VehicleVisualMods {
  rimColor: string;
  spoiler: SpoilerStyle;
  underglow: UnderglowColor;
  rideHeight: RideHeightSetting;
  windowTint: WindowTintSetting;
}

export const RIM_COLOR_OPTIONS: { name: string; hex: string }[] = [
  { name: 'Xrom', hex: '#cbd5e1' },
  { name: 'Qızılı', hex: '#eab308' },
  { name: 'Qara', hex: '#1f2937' },
  { name: 'Qırmızı', hex: '#dc2626' },
  { name: 'Göy', hex: '#2563eb' },
  { name: 'Bürünc', hex: '#b45309' },
];

export const MAX_UPGRADE_LEVEL = 3;
export const UPGRADE_BASE_PRICES: Record<UpgradeKey, number[]> = {
  engine: [650, 1400, 2600],
  tires: [550, 1200, 2200],
  nitro: [500, 1100, 2000],
  suspension: [480, 1050, 1950],
  brakes: [420, 920, 1750],
};

export interface VehicleStats {
  topSpeed: number; // m/s
  accel: number; // m/s^2
  braking: number; // m/s^2
  steerRate: number; // rad/s
  gripSnow: number; // lateral grip factor on snow
  gripIce: number; // lateral grip factor on ice
  gripMud: number; // drag resistance resistance (higher = better through mud)
  climbPower: number; // uphill torque multiplier
  mass: number;
  fuelCapacity: number;
  fuelBurn: number;
  nitroPower: number;
  wheelRadius: number;
  wheelBase: number;
  trackWidth: number;
  clearance: number;
}

export interface VehicleSpec {
  id: VehicleId;
  name: string;
  category: string;
  description: string;
  vehicleGroup?: VehicleGroup;
  isBike?: boolean;
  price: number;
  defaultColor: string;
  paintOptions: { name: string; hex: string }[];
  uiStats: {
    speed: number; // 0-100
    power: number; // 0-100
    handling: number; // 0-100
    iceGrip: number; // 0-100
  };
  stats: VehicleStats;
}

export interface Waypoint {
  x: number;
  z: number;
  radius: number;
  label?: string;
}

export interface EventSpec {
  id: GameModeId;
  mapId: MapId;
  title: string;
  subtitle: string;
  difficulty: 'Asan' | 'Orta' | 'Çətin';
  laps: number;
  timeLimit: number; // seconds, 0 = unlimited
  rewardFirst: number;
  rewardSecond: number;
  rewardThird: number;
  rewardCheckpoint: number;
  hasRivals: boolean;
  startPos: { x: number; z: number; heading: number };
  waypoints: Waypoint[];
}

export interface SaveState {
  money: number;
  ownedVehicles: VehicleId[];
  selectedVehicle: VehicleId;
  selectedMap: MapId;
  selectedColors: Record<VehicleId, string>;
  upgrades: Record<VehicleId, VehicleUpgrades>;
  visualMods: Record<VehicleId, VehicleVisualMods>;
  bestTimes: Partial<Record<GameModeId, number>>;
  completedEvents: GameModeId[];
  totalWins: number;
  totalCheckpoints: number;
  coinsCollected: number;
}

export interface InputState {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  handbrake: boolean;
  nitro: boolean;
  steerAxis: number; // -1..1 for touch / analog
}

export interface VehiclePhysicsState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  heading: number; // radians, 0 faces +Z, +PI/2 faces +X
  steerAngle: number;
  speed: number; // signed forward speed m/s
  absSpeed: number; // km/h equivalent or m/s
  rpm: number; // 0..1
  gear: number; // -1 reverse, 1..5 forward
  pitch: number; // radians
  roll: number; // radians
  wheelSpin: number; // accumulated radians
  driftAmount: number; // 0..1
  surface: SurfaceType;
  awd: boolean;
  nitro: number; // 0..100
  fuel: number; // 0..100
  isAirborne: boolean;
  vy: number;
  landingImpact: number;
  stuckTimer: number;
}

export interface RivalState {
  id: number;
  name: string;
  vehicleId: VehicleId;
  color: string;
  physics: VehiclePhysicsState;
  waypointIndex: number;
  lap: number;
  finished: boolean;
  finishTime: number;
  skill: number;
  totalProgress: number;
}

export interface RaceResult {
  mode: GameModeId;
  title: string;
  won: boolean;
  placement: number; // 1, 2, 3
  timeElapsed: number;
  checkpointsHit: number;
  totalCheckpoints: number;
  prizeMoney: number;
  isNewBest: boolean;
  timedOut: boolean;
}

export interface HudSnapshot {
  screen: GameScreen;
  mapId: MapId;
  mode: GameModeId;
  speedKmh: number;
  gear: number;
  rpm: number;
  fuel: number;
  nitro: number;
  awd: boolean;
  handbrake: boolean;
  surface: SurfaceType;
  money: number;
  lap: number;
  totalLaps: number;
  checkpoint: number;
  totalCheckpoints: number;
  timer: number;
  timeLimit: number;
  placement: number;
  totalRacers: number;
  countdown: number; // 3,2,1,0
  cameraMode: CameraMode;
  lightingMood: LightingMood;
  muted: boolean;
  selectedVehicle: VehicleId;
  driftBonus: number;
  coinsThisRun: number;
  checkpointBanner: string | null;
  playerX: number;
  playerZ: number;
  playerHeading: number;
  targetX: number | null;
  targetZ: number | null;
  rivals: { x: number; z: number }[];
  result: RaceResult | null;
}

export const VEHICLES: VehicleSpec[] = [
  {
    id: 'scout',
    name: 'Bozqurd Scout',
    category: 'Ekspedisiya 4x4',
    description: 'Klassik qarlı dağ ekspedisiya maşını. Dam yük yeri, ehtiyat təkər və güclü asqı.',
    price: 0,
    defaultColor: '#d9c6a3',
    paintOptions: [
      { name: 'Qum Bej', hex: '#d9c6a3' },
      { name: 'Buz Göy', hex: '#6f9ec4' },
      { name: 'Şam Yaşıl', hex: '#3d5c48' },
      { name: 'Ralli Qırmızı', hex: '#c83e37' },
    ],
    uiStats: { speed: 62, power: 68, handling: 72, iceGrip: 66 },
    stats: {
      topSpeed: 29,
      accel: 11.8,
      braking: 18,
      steerRate: 2.3,
      gripSnow: 6.2,
      gripIce: 2.4,
      gripMud: 0.72,
      climbPower: 1.05,
      mass: 1.0,
      fuelCapacity: 100,
      fuelBurn: 0.65,
      nitroPower: 1.28,
      wheelRadius: 0.44,
      wheelBase: 2.55,
      trackWidth: 1.62,
      clearance: 0.48,
    },
  },
  {
    id: 'rally_x',
    name: 'Ralli X-Cross',
    category: 'Buz Rallisi',
    description: 'Buzlu göl yarışları üçün hazırlanmış yüngül, çevik və sürətli ralli krossoveri.',
    price: 1200,
    defaultColor: '#d82e2e',
    paintOptions: [
      { name: 'Ralli Qırmızı', hex: '#d82e2e' },
      { name: 'Arktik Ağ', hex: '#e8eff5' },
      { name: 'Sərt Mavi', hex: '#1e66b8' },
      { name: 'Narıncı', hex: '#e56f1c' },
    ],
    uiStats: { speed: 84, power: 78, handling: 90, iceGrip: 86 },
    stats: {
      topSpeed: 36,
      accel: 15.8,
      braking: 22,
      steerRate: 2.65,
      gripSnow: 7.4,
      gripIce: 3.35,
      gripMud: 0.66,
      climbPower: 1.0,
      mass: 0.9,
      fuelCapacity: 100,
      fuelBurn: 0.8,
      nitroPower: 1.38,
      wheelRadius: 0.41,
      wheelBase: 2.58,
      trackWidth: 1.72,
      clearance: 0.40,
    },
  },
  {
    id: 'hummer_h2',
    name: 'Zirvə H2 4x4',
    category: 'Ağır Off-Road',
    description: 'Palçıqlı və qayalı meşə yolları üçün dam projektorlu güclü 4x4 pikap.',
    price: 2800,
    defaultColor: '#dde4ea',
    paintOptions: [
      { name: 'Qar Ağ', hex: '#dde4ea' },
      { name: 'Qrafit Boz', hex: '#434d59' },
      { name: 'Sarı', hex: '#d99e26' },
      { name: 'Zeytun', hex: '#4d5d44' },
    ],
    uiStats: { speed: 74, power: 92, handling: 76, iceGrip: 78 },
    stats: {
      topSpeed: 32.5,
      accel: 14.2,
      braking: 21,
      steerRate: 2.25,
      gripSnow: 7.2,
      gripIce: 2.9,
      gripMud: 0.92,
      climbPower: 1.32,
      mass: 1.35,
      fuelCapacity: 120,
      fuelBurn: 0.92,
      nitroPower: 1.32,
      wheelRadius: 0.50,
      wheelBase: 2.95,
      trackWidth: 1.88,
      clearance: 0.56,
    },
  },
  {
    id: 'desert_raptor',
    name: 'Səhra Raptor',
    category: 'Baja Pikap',
    description: 'Geniş gövdəli səhra pikapı, gücləndirilmiş asqı və iki ehtiyat təkərli baja karkası.',
    price: 3800,
    defaultColor: '#ea580c',
    paintOptions: [
      { name: 'Baja Narıncı', hex: '#ea580c' },
      { name: 'Gizli Boz', hex: '#475569' },
      { name: 'Səhra Bej', hex: '#c2a06b' },
      { name: 'Kobalt Göy', hex: '#1d4ed8' },
    ],
    uiStats: { speed: 84, power: 94, handling: 82, iceGrip: 80 },
    stats: {
      topSpeed: 36.2,
      accel: 16.4,
      braking: 22.5,
      steerRate: 2.45,
      gripSnow: 7.7,
      gripIce: 3.1,
      gripMud: 0.94,
      climbPower: 1.42,
      mass: 1.28,
      fuelCapacity: 132,
      fuelBurn: 0.96,
      nitroPower: 1.38,
      wheelRadius: 0.52,
      wheelBase: 3.12,
      trackWidth: 2.02,
      clearance: 0.58,
    },
  },
  {
    id: 'tundra_6x6',
    name: 'Tundra 6x6',
    category: 'Arktik Kamyon',
    description: 'Altı təkərli nəhəng ekspedisiya yük maşını. Dərin qarda və yamaclarda dayanmır.',
    price: 5000,
    defaultColor: '#c95b2b',
    paintOptions: [
      { name: 'Ekspedisiya Narıncı', hex: '#c95b2b' },
      { name: 'Polar Göy', hex: '#28527a' },
      { name: 'Buz Boz', hex: '#6c7a89' },
      { name: 'Tünd Yaşıl', hex: '#344c3d' },
    ],
    uiStats: { speed: 70, power: 99, handling: 68, iceGrip: 84 },
    stats: {
      topSpeed: 31,
      accel: 13.4,
      braking: 23,
      steerRate: 2.0,
      gripSnow: 8.4,
      gripIce: 3.3,
      gripMud: 0.98,
      climbPower: 1.55,
      mass: 1.7,
      fuelCapacity: 150,
      fuelBurn: 1.05,
      nitroPower: 1.35,
      wheelRadius: 0.56,
      wheelBase: 3.4,
      trackWidth: 2.02,
      clearance: 0.64,
    },
  },
  {
    id: 'g_wagon',
    name: 'Qala G63',
    category: 'Lüks Off-Road',
    description: 'İkiqat turbo V8 gücü, yan xrom egzozlar və hündür portal oxlarla əfsanəvi SUV.',
    price: 6800,
    defaultColor: '#1c222a',
    paintOptions: [
      { name: 'Obsidian Qara', hex: '#1c222a' },
      { name: 'Zümrüd Yaşıl', hex: '#166534' },
      { name: 'Mirvari Ağ', hex: '#e5e7eb' },
      { name: 'Tünd Qırmızı', hex: '#991b1b' },
    ],
    uiStats: { speed: 90, power: 96, handling: 88, iceGrip: 88 },
    stats: {
      topSpeed: 38.8,
      accel: 17.6,
      braking: 24.5,
      steerRate: 2.58,
      gripSnow: 8.3,
      gripIce: 3.55,
      gripMud: 0.93,
      climbPower: 1.46,
      mass: 1.38,
      fuelCapacity: 136,
      fuelBurn: 1.0,
      nitroPower: 1.42,
      wheelRadius: 0.50,
      wheelBase: 2.86,
      trackWidth: 1.94,
      clearance: 0.56,
    },
  },
  {
    id: 'apex_buggy',
    name: 'Alpin Apex',
    category: 'Super Ralli Buggy',
    description: 'Maksimum sürət, boru karkaslı gövdə və buzda mükəmməl nəzarət.',
    price: 8500,
    defaultColor: '#f2f6fa',
    paintOptions: [
      { name: 'İdman Ağ', hex: '#f2f6fa' },
      { name: 'Qırmızı Alov', hex: '#e03131' },
      { name: 'Səma Göy', hex: '#1c7ed6' },
      { name: 'Qızılı', hex: '#d99b18' },
    ],
    uiStats: { speed: 98, power: 95, handling: 96, iceGrip: 95 },
    stats: {
      topSpeed: 42,
      accel: 19.2,
      braking: 26,
      steerRate: 2.85,
      gripSnow: 8.6,
      gripIce: 4.1,
      gripMud: 0.85,
      climbPower: 1.35,
      mass: 0.85,
      fuelCapacity: 115,
      fuelBurn: 0.88,
      nitroPower: 1.48,
      wheelRadius: 0.46,
      wheelBase: 2.68,
      trackWidth: 1.9,
      clearance: 0.52,
    },
  },
  // ==================== 5 MOTORCYCLES ====================
  {
    id: 'moto_dirt',
    name: 'Kross 450X',
    category: 'Enduro Moto',
    vehicleGroup: 'moto',
    isBike: true,
    description: 'Yüngül kross motosikleti: uzun asqı, dişli təkərlər, kəskin döngə yatması və yüksək tullanışlar.',
    price: 1600,
    defaultColor: '#f97316',
    paintOptions: [
      { name: 'Kross Narıncı', hex: '#f97316' },
      { name: 'Ralli Göy', hex: '#2563eb' },
      { name: 'Zümrüd Yaşıl', hex: '#16a34a' },
      { name: 'Alov Qırmızı', hex: '#dc2626' },
    ],
    uiStats: { speed: 80, power: 78, handling: 94, iceGrip: 74 },
    stats: {
      topSpeed: 35.5,
      accel: 17.5,
      braking: 22,
      steerRate: 3.15,
      gripSnow: 7.4,
      gripIce: 2.8,
      gripMud: 0.9,
      climbPower: 1.38,
      mass: 0.52,
      fuelCapacity: 85,
      fuelBurn: 0.52,
      nitroPower: 1.4,
      wheelRadius: 0.36,
      wheelBase: 1.56,
      trackWidth: 0.62,
      clearance: 0.38,
    },
  },
  {
    id: 'moto_adventure',
    name: 'Zirvə ADV 1200',
    category: 'Macəra Moto',
    vehicleGroup: 'moto',
    isBike: true,
    description: 'Böyük səyahət və off-road motosikleti: hündür şüşə, yan alüminium çantalar və ikiqat fara.',
    price: 3200,
    defaultColor: '#0284c7',
    paintOptions: [
      { name: 'Alpin Göy', hex: '#0284c7' },
      { name: 'Səhra Bej', hex: '#ca8a04' },
      { name: 'Titan Boz', hex: '#475569' },
      { name: 'Ağ Buz', hex: '#e2e8f0' },
    ],
    uiStats: { speed: 86, power: 88, handling: 88, iceGrip: 82 },
    stats: {
      topSpeed: 38.2,
      accel: 18.2,
      braking: 24,
      steerRate: 2.9,
      gripSnow: 7.8,
      gripIce: 3.2,
      gripMud: 0.92,
      climbPower: 1.45,
      mass: 0.66,
      fuelCapacity: 115,
      fuelBurn: 0.64,
      nitroPower: 1.42,
      wheelRadius: 0.37,
      wheelBase: 1.66,
      trackWidth: 0.72,
      clearance: 0.36,
    },
  },
  {
    id: 'moto_street',
    name: 'Fırtına 600R',
    category: 'İdman Moto',
    vehicleGroup: 'moto',
    isBike: true,
    description: 'Aerodinamik plastik gövdəli, alçaq sükanlı və yüksək dövriyyəli idman motosikleti.',
    price: 4400,
    defaultColor: '#e11d48',
    paintOptions: [
      { name: 'Yarış Qırmızı', hex: '#e11d48' },
      { name: 'Kobalt Mavi', hex: '#1d4ed8' },
      { name: 'Neon Yaşıl', hex: '#22c55e' },
      { name: 'Obsidian', hex: '#18181b' },
    ],
    uiStats: { speed: 94, power: 86, handling: 96, iceGrip: 72 },
    stats: {
      topSpeed: 42.8,
      accel: 21.2,
      braking: 27,
      steerRate: 3.28,
      gripSnow: 6.9,
      gripIce: 2.9,
      gripMud: 0.62,
      climbPower: 1.24,
      mass: 0.56,
      fuelCapacity: 95,
      fuelBurn: 0.74,
      nitroPower: 1.46,
      wheelRadius: 0.33,
      wheelBase: 1.52,
      trackWidth: 0.6,
      clearance: 0.25,
    },
  },
  {
    id: 'moto_desert',
    name: 'Dakar 450 RR',
    category: 'Ralli Moto',
    vehicleGroup: 'moto',
    isBike: true,
    description: 'Hündür naviqasiya qülləsi, qoşa roadbook LED-ləri və böyük çəni olan əfsanəvi ralli baykı.',
    price: 5800,
    defaultColor: '#facc15',
    paintOptions: [
      { name: 'Dakar Sarı', hex: '#facc15' },
      { name: 'Kanyon Narıncı', hex: '#ea580c' },
      { name: 'Təmiz Ağ', hex: '#f8fafc' },
      { name: 'Tünd Göy', hex: '#1e3a8a' },
    ],
    uiStats: { speed: 92, power: 94, handling: 94, iceGrip: 86 },
    stats: {
      topSpeed: 41.5,
      accel: 20.6,
      braking: 26,
      steerRate: 3.12,
      gripSnow: 8.2,
      gripIce: 3.45,
      gripMud: 0.96,
      climbPower: 1.52,
      mass: 0.6,
      fuelCapacity: 128,
      fuelBurn: 0.68,
      nitroPower: 1.48,
      wheelRadius: 0.38,
      wheelBase: 1.64,
      trackWidth: 0.66,
      clearance: 0.4,
    },
  },
  {
    id: 'moto_hyper',
    name: 'Şimşək H2R',
    category: 'Superbike Moto',
    vehicleGroup: 'moto',
    isBike: true,
    description: 'Karbon aero qanadcıqlar, kompressor fiti, açıq trellis karkas və ekstremal sürətlənmə.',
    price: 9500,
    defaultColor: '#111827',
    paintOptions: [
      { name: 'Karbon Qara', hex: '#111827' },
      { name: 'Zümrüd Xrom', hex: '#10b981' },
      { name: 'Gümüş Ayna', hex: '#cbd5e1' },
      { name: 'Tünd Qırmızı', hex: '#991b1b' },
    ],
    uiStats: { speed: 100, power: 99, handling: 97, iceGrip: 82 },
    stats: {
      topSpeed: 49.5,
      accel: 25.0,
      braking: 30,
      steerRate: 3.35,
      gripSnow: 7.5,
      gripIce: 3.25,
      gripMud: 0.72,
      climbPower: 1.42,
      mass: 0.58,
      fuelCapacity: 100,
      fuelBurn: 0.88,
      nitroPower: 1.55,
      wheelRadius: 0.34,
      wheelBase: 1.58,
      trackWidth: 0.64,
      clearance: 0.26,
    },
  },
  // ==================== 5 SPEED RALLY CARS ====================
  {
    id: 'rally_gt',
    name: 'Qasırğa GT',
    category: 'Sürət Rallisi',
    vehicleGroup: 'rally',
    description: 'AWD WRC hetçbek: dam hava girişi, qızılı disklər, ön splitter və böyük arxa qanad.',
    price: 2400,
    defaultColor: '#1d4ed8',
    paintOptions: [
      { name: 'WRC Göy', hex: '#1d4ed8' },
      { name: 'Ralli Ağ', hex: '#f1f5f9' },
      { name: 'Qırmızı Alov', hex: '#dc2626' },
      { name: 'Sarı Günəş', hex: '#eab308' },
    ],
    uiStats: { speed: 88, power: 82, handling: 94, iceGrip: 90 },
    stats: {
      topSpeed: 39.0,
      accel: 17.8,
      braking: 25,
      steerRate: 2.78,
      gripSnow: 8.3,
      gripIce: 3.65,
      gripMud: 0.78,
      climbPower: 1.18,
      mass: 0.94,
      fuelCapacity: 105,
      fuelBurn: 0.82,
      nitroPower: 1.42,
      wheelRadius: 0.39,
      wheelBase: 2.6,
      trackWidth: 1.84,
      clearance: 0.34,
    },
  },
  {
    id: 'rally_coupe',
    name: 'Şahin RS',
    category: 'Sürət Rallisi',
    vehicleGroup: 'rally',
    description: 'Qrup-B geniş gövdəli kupe, dörd nöqtəli duman faraları və balina quyruğu spoyleri.',
    price: 4100,
    defaultColor: '#f8fafc',
    paintOptions: [
      { name: 'Qrup-B Ağ', hex: '#f8fafc' },
      { name: 'Mavi Zolaq', hex: '#0284c7' },
      { name: 'Tünd Qırmızı', hex: '#b91c1c' },
      { name: 'Antrasit', hex: '#334155' },
    ],
    uiStats: { speed: 92, power: 88, handling: 95, iceGrip: 91 },
    stats: {
      topSpeed: 41.8,
      accel: 19.4,
      braking: 26.5,
      steerRate: 2.86,
      gripSnow: 8.4,
      gripIce: 3.78,
      gripMud: 0.8,
      climbPower: 1.25,
      mass: 0.92,
      fuelCapacity: 112,
      fuelBurn: 0.88,
      nitroPower: 1.45,
      wheelRadius: 0.4,
      wheelBase: 2.62,
      trackWidth: 1.88,
      clearance: 0.34,
    },
  },
  {
    id: 'rally_sedan',
    name: 'Tufan EVO',
    category: 'Sürət Rallisi',
    vehicleGroup: 'rally',
    description: 'Böyük ön interkuler, ikiqat karbon GT qanadı və kəskin turbo-flutter səsi ilə sedan.',
    price: 5600,
    defaultColor: '#dc2626',
    paintOptions: [
      { name: 'EVO Qırmızı', hex: '#dc2626' },
      { name: 'Mirvari Ağ', hex: '#e5e7eb' },
      { name: 'Göy İldırım', hex: '#2563eb' },
      { name: 'Qara Mat', hex: '#1e293b' },
    ],
    uiStats: { speed: 95, power: 92, handling: 96, iceGrip: 93 },
    stats: {
      topSpeed: 43.6,
      accel: 20.8,
      braking: 27.5,
      steerRate: 2.9,
      gripSnow: 8.6,
      gripIce: 3.92,
      gripMud: 0.82,
      climbPower: 1.32,
      mass: 0.98,
      fuelCapacity: 118,
      fuelBurn: 0.92,
      nitroPower: 1.48,
      wheelRadius: 0.4,
      wheelBase: 2.68,
      trackWidth: 1.9,
      clearance: 0.34,
    },
  },
  {
    id: 'rally_v10',
    name: 'Zərbə V10',
    category: 'Super Ralli',
    vehicleGroup: 'rally',
    description: 'Orta mühərrikli geniş superkar ralli versiyası: yan hava girişləri, jalüzlər və swan-neck qanad.',
    price: 7900,
    defaultColor: '#f59e0b',
    paintOptions: [
      { name: 'Qızılı Kəhrəba', hex: '#f59e0b' },
      { name: 'İtalyan Qırmızı', hex: '#e11d48' },
      { name: 'Buz Gümüş', hex: '#cbd5e1' },
      { name: 'Gecə Mavi', hex: '#1e3a8a' },
    ],
    uiStats: { speed: 98, power: 97, handling: 98, iceGrip: 94 },
    stats: {
      topSpeed: 46.5,
      accel: 22.8,
      braking: 29,
      steerRate: 2.98,
      gripSnow: 8.8,
      gripIce: 4.1,
      gripMud: 0.82,
      climbPower: 1.38,
      mass: 0.95,
      fuelCapacity: 120,
      fuelBurn: 1.0,
      nitroPower: 1.52,
      wheelRadius: 0.41,
      wheelBase: 2.74,
      trackWidth: 1.98,
      clearance: 0.32,
    },
  },
  {
    id: 'rally_hyper',
    name: 'Komet X1',
    category: 'Hiper Ralli',
    vehicleGroup: 'rally',
    description: 'Karbon hiper-ralli canavarı: LED işıq bıçaqları, dam şnorkeli, köpəkbalığı üzgəci və maksimum sürət.',
    price: 11500,
    defaultColor: '#06b6d4',
    paintOptions: [
      { name: 'Kiber Firuzə', hex: '#06b6d4' },
      { name: 'Gizli Qara', hex: '#111827' },
      { name: 'Platin Ağ', hex: '#f8fafc' },
      { name: 'Alov Narıncı', hex: '#f97316' },
    ],
    uiStats: { speed: 100, power: 100, handling: 99, iceGrip: 97 },
    stats: {
      topSpeed: 51.0,
      accel: 25.4,
      braking: 31,
      steerRate: 3.05,
      gripSnow: 9.2,
      gripIce: 4.35,
      gripMud: 0.88,
      climbPower: 1.48,
      mass: 0.9,
      fuelCapacity: 128,
      fuelBurn: 1.06,
      nitroPower: 1.58,
      wheelRadius: 0.42,
      wheelBase: 2.8,
      trackWidth: 2.02,
      clearance: 0.34,
    },
  },
];

export const VEHICLE_MAP: Record<VehicleId, VehicleSpec> = VEHICLES.reduce(
  (acc, v) => {
    acc[v.id] = v;
    return acc;
  },
  {} as Record<VehicleId, VehicleSpec>,
);

export const EVENTS: EventSpec[] = [
  {
    id: 'ice_race',
    mapId: 'snow',
    title: 'Buzlu Göl Yarışı',
    subtitle: '2 rəqibə qarşı buz üzərində 2 dövrəlik sürətli ralli yarışı.',
    difficulty: 'Çətin',
    laps: 2,
    timeLimit: 92,
    rewardFirst: 650,
    rewardSecond: 320,
    rewardThird: 140,
    rewardCheckpoint: 15,
    hasRivals: true,
    startPos: { x: -4, z: -26, heading: Math.PI / 2 },
    waypoints: [
      { x: 24, z: -20, radius: 9 },
      { x: 38, z: -2, radius: 9 },
      { x: 30, z: 18, radius: 9 },
      { x: 8, z: 25, radius: 9 },
      { x: -18, z: 22, radius: 9 },
      { x: -34, z: 4, radius: 9 },
      { x: -24, z: -18, radius: 9 },
      { x: 0, z: -26, radius: 9 },
    ],
  },
  {
    id: 'forest_trail',
    mapId: 'snow',
    title: 'Meşə Keçidi Tapşırığı',
    subtitle: 'Buzlu çayın kənarı və qarlı şam meşəsindən keçən palçıqlı off-road yolu.',
    difficulty: 'Orta',
    laps: 1,
    timeLimit: 82,
    rewardFirst: 520,
    rewardSecond: 240,
    rewardThird: 100,
    rewardCheckpoint: 25,
    hasRivals: false,
    startPos: { x: -36, z: 12, heading: -Math.PI * 0.72 },
    waypoints: [
      { x: -50, z: 4, radius: 8.5 },
      { x: -62, z: -12, radius: 8.5 },
      { x: -56, z: -34, radius: 8.5 },
      { x: -38, z: -50, radius: 8.5 },
      { x: -16, z: -54, radius: 8.5 },
      { x: 4, z: -42, radius: 8.5 },
    ],
  },
  {
    id: 'mountain_offroad',
    mapId: 'snow',
    title: 'Dağ Zirvəsi Ekspedisiyası',
    subtitle: 'Sıldırımlı qarlı yamacları və yüksək dağ belini fəth edin.',
    difficulty: 'Çətin',
    laps: 1,
    timeLimit: 98,
    rewardFirst: 950,
    rewardSecond: 450,
    rewardThird: 180,
    rewardCheckpoint: 40,
    hasRivals: false,
    startPos: { x: 42, z: 18, heading: 0.72 },
    waypoints: [
      { x: 56, z: 32, radius: 9 },
      { x: 70, z: 16, radius: 9 },
      { x: 74, z: -8, radius: 9 },
      { x: 64, z: -34, radius: 9 },
      { x: 44, z: -52, radius: 9 },
      { x: 24, z: -38, radius: 9 },
    ],
  },
  {
    id: 'free_roam',
    mapId: 'snow',
    title: 'Sərbəst Qar Sürüşü',
    subtitle: 'Buzlu gölü, meşəni və dağları gəzin, qızıl nöqtələri yığıb pul qazanın.',
    difficulty: 'Asan',
    laps: 1,
    timeLimit: 0,
    rewardFirst: 0,
    rewardSecond: 0,
    rewardThird: 0,
    rewardCheckpoint: 50,
    hasRivals: false,
    startPos: { x: -4, z: -20, heading: 0.35 },
    waypoints: [
      { x: 22, z: -8, radius: 8 },
      { x: 54, z: 22, radius: 8 },
      { x: 68, z: -22, radius: 8 },
      { x: -16, z: -52, radius: 8 },
      { x: -58, z: -18, radius: 8 },
      { x: -24, z: 20, radius: 8 },
    ],
  },
  {
    id: 'desert_race',
    mapId: 'desert',
    title: 'Qızıl Çöl Rallisi',
    subtitle: 'Qum təpələri və vaha kənarında 2 rəqibə qarşı sürətli səhra yarışı.',
    difficulty: 'Çətin',
    laps: 2,
    timeLimit: 94,
    rewardFirst: 780,
    rewardSecond: 380,
    rewardThird: 160,
    rewardCheckpoint: 20,
    hasRivals: true,
    startPos: { x: -10, z: -30, heading: Math.PI / 2 },
    waypoints: [
      { x: 26, z: -28, radius: 10 },
      { x: 54, z: -10, radius: 10 },
      { x: 50, z: 26, radius: 10 },
      { x: 14, z: 42, radius: 10 },
      { x: -26, z: 36, radius: 10 },
      { x: -54, z: 12, radius: 10 },
      { x: -46, z: -24, radius: 10 },
      { x: -6, z: -30, radius: 10 },
    ],
  },
  {
    id: 'canyon_sprint',
    mapId: 'desert',
    title: 'Kanyon Keçidi',
    subtitle: 'Qırmızı qaya tağları və hündür qum dərələrindən keçən çətin sprint.',
    difficulty: 'Çətin',
    laps: 1,
    timeLimit: 88,
    rewardFirst: 1050,
    rewardSecond: 500,
    rewardThird: 200,
    rewardCheckpoint: 45,
    hasRivals: false,
    startPos: { x: -58, z: 24, heading: -0.2 },
    waypoints: [
      { x: -64, z: -8, radius: 9.5 },
      { x: -48, z: -42, radius: 9.5 },
      { x: -12, z: -58, radius: 9.5 },
      { x: 32, z: -50, radius: 9.5 },
      { x: 62, z: -18, radius: 9.5 },
      { x: 60, z: 26, radius: 9.5 },
    ],
  },
  {
    id: 'oasis_roam',
    mapId: 'desert',
    title: 'Sərbəst Çöl Sürüşü',
    subtitle: 'Vaha gölünü, qum təpələrini və qırmızı kanyonu sərbəst kəşf edin.',
    difficulty: 'Asan',
    laps: 1,
    timeLimit: 0,
    rewardFirst: 0,
    rewardSecond: 0,
    rewardThird: 0,
    rewardCheckpoint: 50,
    hasRivals: false,
    startPos: { x: -24, z: -18, heading: 0.45 },
    waypoints: [
      { x: 20, z: -24, radius: 9 },
      { x: 56, z: -4, radius: 9 },
      { x: 36, z: 42, radius: 9 },
      { x: -22, z: 46, radius: 9 },
      { x: -56, z: 6, radius: 9 },
      { x: -18, z: -48, radius: 9 },
    ],
  },
  {
    id: 'open_world_roam',
    mapId: 'open_world',
    title: 'Sərbəst Şəhər Sürüşü',
    subtitle: 'Geniş 960×960 şəhər bulvarlarını, hərəkətli trafiki, drift meydanını və off-road ralli parkını kəşf edin.',
    difficulty: 'Asan',
    laps: 1,
    timeLimit: 0,
    rewardFirst: 0,
    rewardSecond: 0,
    rewardThird: 0,
    rewardCheckpoint: 60,
    hasRivals: false,
    startPos: { x: 0, z: -28, heading: 0 },
    waypoints: [
      { x: 0, z: 80, radius: 13, label: 'Bulvar' },
      { x: -80, z: 80, radius: 13, label: 'Drift Plaza' },
      { x: -180, z: -80, radius: 13, label: 'Qərb Prospekti' },
      { x: 80, z: -180, radius: 13, label: 'Şimal Dairəsi' },
      { x: 280, z: 0, radius: 14, label: 'Böyük Halqa' },
      { x: 120, z: 120, radius: 14, label: 'Off-Road Park' },
      { x: 0, z: 0, radius: 13, label: 'Qızıl Meydan' },
    ],
  },
  {
    id: 'city_street_race',
    mapId: 'open_world',
    title: 'Şəhər Grand Rallisi',
    subtitle: 'Geniş şəhər prospektləri və göydələnlər arasında 2 rəqibə qarşı 2 dövrəlik sürət yarışı.',
    difficulty: 'Çətin',
    laps: 2,
    timeLimit: 108,
    rewardFirst: 1250,
    rewardSecond: 580,
    rewardThird: 240,
    rewardCheckpoint: 25,
    hasRivals: true,
    startPos: { x: -3.5, z: -22, heading: 0 },
    waypoints: [
      { x: 0, z: 80, radius: 11 },
      { x: 80, z: 80, radius: 11 },
      { x: 180, z: 0, radius: 11 },
      { x: 180, z: -180, radius: 11 },
      { x: 0, z: -180, radius: 11 },
      { x: -180, z: -180, radius: 11 },
      { x: -180, z: 80, radius: 11 },
      { x: -80, z: 80, radius: 11 },
      { x: 0, z: 0, radius: 11 },
    ],
  },
  {
    id: 'city_offroad_park',
    mapId: 'open_world',
    title: 'Şəhər Off-Road Parkı',
    subtitle: 'Şəhərin içindəki xüsusi torpaq, tramplin və palçıqlı ralli parkında zamana qarşı yarış.',
    difficulty: 'Orta',
    laps: 2,
    timeLimit: 78,
    rewardFirst: 820,
    rewardSecond: 380,
    rewardThird: 160,
    rewardCheckpoint: 30,
    hasRivals: false,
    startPos: { x: 96, z: 92, heading: Math.PI * 0.5 },
    waypoints: [
      { x: 142, z: 96, radius: 10 },
      { x: 148, z: 138, radius: 10 },
      { x: 120, z: 148, radius: 10 },
      { x: 94, z: 128, radius: 10 },
      { x: 112, z: 104, radius: 10 },
      { x: 96, z: 92, radius: 10 },
    ],
  },
];

export const EVENT_MAP: Record<GameModeId, EventSpec> = EVENTS.reduce(
  (acc, e) => {
    acc[e.id] = e;
    return acc;
  },
  {} as Record<GameModeId, EventSpec>,
);
