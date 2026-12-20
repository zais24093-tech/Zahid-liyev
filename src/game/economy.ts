import {
  EVENT_MAP,
  GameModeId,
  MapId,
  MAX_UPGRADE_LEVEL,
  RideHeightSetting,
  SaveState,
  SpoilerStyle,
  UnderglowColor,
  UPGRADE_BASE_PRICES,
  UpgradeKey,
  VEHICLE_MAP,
  VEHICLES,
  VehicleId,
  VehicleSpec,
  VehicleUpgrades,
  VehicleVisualMods,
  WindowTintSetting,
} from './types';

export function createDefaultVisualMods(): VehicleVisualMods {
  return {
    rimColor: '#cbd5e1',
    spoiler: 'stock',
    underglow: 'none',
    rideHeight: 'normal',
    windowTint: 'dark',
  };
}

export function createEmptyUpgrades(): Record<VehicleId, VehicleUpgrades> {
  const out = {} as Record<VehicleId, VehicleUpgrades>;
  for (const v of VEHICLES) {
    out[v.id] = { engine: 0, tires: 0, nitro: 0, suspension: 0, brakes: 0 };
  }
  return out;
}

export function createEmptyVisualMods(): Record<VehicleId, VehicleVisualMods> {
  const out = {} as Record<VehicleId, VehicleVisualMods>;
  for (const v of VEHICLES) {
    out[v.id] = createDefaultVisualMods();
  }
  return out;
}

function createDefaultColors(): Record<VehicleId, string> {
  const out = {} as Record<VehicleId, string>;
  for (const v of VEHICLES) {
    out[v.id] = v.defaultColor;
  }
  return out;
}

export const SAVE_STORAGE_KEY = 'qar_zirvesi_save_v1';

export function createDefaultSaveState(): SaveState {
  return {
    money: 300,
    ownedVehicles: ['scout'],
    selectedVehicle: 'scout',
    selectedMap: 'snow',
    selectedColors: createDefaultColors(),
    upgrades: createEmptyUpgrades(),
    visualMods: createEmptyVisualMods(),
    bestTimes: {},
    completedEvents: [],
    totalWins: 0,
    totalCheckpoints: 0,
    coinsCollected: 0,
  };
}

const VALID_SPOILERS: SpoilerStyle[] = ['stock', 'sport', 'gt'];
const VALID_UNDERGLOW: UnderglowColor[] = ['none', 'blue', 'gold', 'red', 'green'];
const VALID_RIDE_HEIGHT: RideHeightSetting[] = ['low', 'normal', 'high'];
const VALID_WINDOW_TINT: WindowTintSetting[] = ['light', 'dark', 'mirror'];

export function sanitizeSaveState(raw: unknown): SaveState {
  const fallback = createDefaultSaveState();
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Partial<SaveState>;

  const money =
    typeof obj.money === 'number' && Number.isFinite(obj.money) && obj.money >= 0
      ? Math.floor(obj.money)
      : fallback.money;

  const validOwned = new Set<VehicleId>(['scout']);
  if (Array.isArray(obj.ownedVehicles)) {
    for (const id of obj.ownedVehicles) {
      if (typeof id === 'string' && id in VEHICLE_MAP) {
        validOwned.add(id as VehicleId);
      }
    }
  }
  const ownedVehicles = Array.from(validOwned);

  const selectedVehicle: VehicleId =
    typeof obj.selectedVehicle === 'string' && validOwned.has(obj.selectedVehicle as VehicleId)
      ? (obj.selectedVehicle as VehicleId)
      : 'scout';

  const selectedMap: MapId =
    obj.selectedMap === 'desert'
      ? 'desert'
      : obj.selectedMap === 'open_world'
        ? 'open_world'
        : 'snow';

  const selectedColors = { ...fallback.selectedColors };
  if (obj.selectedColors && typeof obj.selectedColors === 'object') {
    for (const key of Object.keys(VEHICLE_MAP) as VehicleId[]) {
      const val = (obj.selectedColors as Record<string, unknown>)[key];
      if (typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val)) {
        selectedColors[key] = val;
      }
    }
  }

  const bestTimes: Partial<Record<GameModeId, number>> = {};
  if (obj.bestTimes && typeof obj.bestTimes === 'object') {
    for (const key of Object.keys(EVENT_MAP) as GameModeId[]) {
      const val = (obj.bestTimes as Record<string, unknown>)[key];
      if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
        bestTimes[key] = Math.round(val * 100) / 100;
      }
    }
  }

  const completedEvents: GameModeId[] = Array.isArray(obj.completedEvents)
    ? Array.from(
        new Set(
          obj.completedEvents.filter(
            (id): id is GameModeId => typeof id === 'string' && id in EVENT_MAP,
          ),
        ),
      )
    : [];

  const upgrades = createEmptyUpgrades();
  if (obj.upgrades && typeof obj.upgrades === 'object') {
    for (const key of Object.keys(VEHICLE_MAP) as VehicleId[]) {
      const u = (obj.upgrades as Record<string, Partial<VehicleUpgrades>>)[key];
      if (u && typeof u === 'object') {
        const clampLv = (v: unknown) =>
          typeof v === 'number' && Number.isFinite(v)
            ? Math.max(0, Math.min(MAX_UPGRADE_LEVEL, Math.floor(v)))
            : 0;
        upgrades[key] = {
          engine: clampLv(u.engine),
          tires: clampLv(u.tires),
          nitro: clampLv(u.nitro),
          suspension: clampLv(u.suspension),
          brakes: clampLv(u.brakes),
        };
      }
    }
  }

  const visualMods = createEmptyVisualMods();
  if (obj.visualMods && typeof obj.visualMods === 'object') {
    for (const key of Object.keys(VEHICLE_MAP) as VehicleId[]) {
      const m = (obj.visualMods as Record<string, Partial<VehicleVisualMods>>)[key];
      if (m && typeof m === 'object') {
        visualMods[key] = {
          rimColor:
            typeof m.rimColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(m.rimColor)
              ? m.rimColor
              : '#cbd5e1',
          spoiler: VALID_SPOILERS.includes(m.spoiler as SpoilerStyle)
            ? (m.spoiler as SpoilerStyle)
            : 'stock',
          underglow: VALID_UNDERGLOW.includes(m.underglow as UnderglowColor)
            ? (m.underglow as UnderglowColor)
            : 'none',
          rideHeight: VALID_RIDE_HEIGHT.includes(m.rideHeight as RideHeightSetting)
            ? (m.rideHeight as RideHeightSetting)
            : 'normal',
          windowTint: VALID_WINDOW_TINT.includes(m.windowTint as WindowTintSetting)
            ? (m.windowTint as WindowTintSetting)
            : 'dark',
        };
      }
    }
  }

  return {
    money,
    ownedVehicles,
    selectedVehicle,
    selectedMap,
    selectedColors,
    upgrades,
    visualMods,
    bestTimes,
    completedEvents,
    totalWins:
      typeof obj.totalWins === 'number' && obj.totalWins >= 0 ? Math.floor(obj.totalWins) : 0,
    totalCheckpoints:
      typeof obj.totalCheckpoints === 'number' && obj.totalCheckpoints >= 0
        ? Math.floor(obj.totalCheckpoints)
        : 0,
    coinsCollected:
      typeof obj.coinsCollected === 'number' && obj.coinsCollected >= 0
        ? Math.floor(obj.coinsCollected)
        : 0,
  };
}

export function loadSaveState(): SaveState {
  try {
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return createDefaultSaveState();
    return sanitizeSaveState(JSON.parse(raw));
  } catch {
    return createDefaultSaveState();
  }
}

export function persistSaveState(state: SaveState): void {
  try {
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function canAffordVehicle(state: SaveState, vehicleId: VehicleId): boolean {
  const spec = VEHICLE_MAP[vehicleId];
  return state.money >= spec.price;
}

export function purchaseVehicle(
  state: SaveState,
  vehicleId: VehicleId,
): { state: SaveState; ok: boolean; reason?: string } {
  const spec = VEHICLE_MAP[vehicleId];
  if (state.ownedVehicles.includes(vehicleId)) {
    return { state, ok: false, reason: 'already_owned' };
  }
  if (state.money < spec.price) {
    return { state, ok: false, reason: 'insufficient_funds' };
  }
  return {
    ok: true,
    state: {
      ...state,
      money: state.money - spec.price,
      ownedVehicles: [...state.ownedVehicles, vehicleId],
      selectedVehicle: vehicleId,
    },
  };
}

export function selectVehicle(state: SaveState, vehicleId: VehicleId): SaveState {
  if (!state.ownedVehicles.includes(vehicleId)) return state;
  return { ...state, selectedVehicle: vehicleId };
}

export function setVehicleColor(state: SaveState, vehicleId: VehicleId, hex: string): SaveState {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return state;
  return {
    ...state,
    selectedColors: {
      ...state.selectedColors,
      [vehicleId]: hex,
    },
  };
}

export function setVehicleVisualMod(
  state: SaveState,
  vehicleId: VehicleId,
  partial: Partial<VehicleVisualMods>,
): SaveState {
  const current = state.visualMods[vehicleId] ?? createDefaultVisualMods();
  const next: VehicleVisualMods = { ...current, ...partial };
  if (partial.rimColor && !/^#[0-9a-fA-F]{6}$/.test(partial.rimColor)) {
    next.rimColor = current.rimColor;
  }
  return {
    ...state,
    visualMods: {
      ...state.visualMods,
      [vehicleId]: next,
    },
  };
}

export function calculateRaceReward(
  mode: GameModeId,
  placement: number,
  checkpointsHit: number,
  timedOut: boolean,
): number {
  const event = EVENT_MAP[mode];
  const cpBonus = Math.max(0, checkpointsHit) * event.rewardCheckpoint;
  if (mode === 'free_roam' || mode === 'oasis_roam' || mode === 'open_world_roam') return cpBonus;
  if (timedOut) return 0;
  const placeReward =
    placement === 1
      ? event.rewardFirst
      : placement === 2
        ? event.rewardSecond
        : event.rewardThird;
  return placeReward + cpBonus;
}

export function getUpgradeCost(upgradeKey: UpgradeKey, currentLevel: number): number | null {
  if (currentLevel < 0 || currentLevel >= MAX_UPGRADE_LEVEL) return null;
  return UPGRADE_BASE_PRICES[upgradeKey][currentLevel];
}

export function purchaseUpgrade(
  state: SaveState,
  vehicleId: VehicleId,
  upgradeKey: UpgradeKey,
): { state: SaveState; ok: boolean; reason?: string } {
  if (!state.ownedVehicles.includes(vehicleId)) {
    return { state, ok: false, reason: 'not_owned' };
  }
  const current = state.upgrades[vehicleId]?.[upgradeKey] ?? 0;
  const cost = getUpgradeCost(upgradeKey, current);
  if (cost === null) {
    return { state, ok: false, reason: 'max_level' };
  }
  if (state.money < cost) {
    return { state, ok: false, reason: 'insufficient_funds' };
  }
  return {
    ok: true,
    state: {
      ...state,
      money: state.money - cost,
      upgrades: {
        ...state.upgrades,
        [vehicleId]: {
          ...state.upgrades[vehicleId],
          [upgradeKey]: current + 1,
        },
      },
    },
  };
}

/** Returns vehicle spec boosted by its purchased upgrades */
export function getUpgradedVehicleSpec(vehicleId: VehicleId, upgrades?: VehicleUpgrades): VehicleSpec {
  const base = VEHICLE_MAP[vehicleId];
  const u = upgrades ?? { engine: 0, tires: 0, nitro: 0, suspension: 0, brakes: 0 };
  const susp = u.suspension ?? 0;
  const brk = u.brakes ?? 0;
  return {
    ...base,
    stats: {
      ...base.stats,
      topSpeed: base.stats.topSpeed * (1 + u.engine * 0.065),
      accel: base.stats.accel * (1 + u.engine * 0.09),
      braking: base.stats.braking * (1 + brk * 0.12),
      steerRate: base.stats.steerRate * (1 + susp * 0.05),
      climbPower: base.stats.climbPower * (1 + u.engine * 0.08 + susp * 0.06),
      gripSnow: base.stats.gripSnow * (1 + u.tires * 0.08 + susp * 0.04),
      gripIce: base.stats.gripIce * (1 + u.tires * 0.14),
      gripMud: Math.min(1.0, base.stats.gripMud + u.tires * 0.06 + susp * 0.03),
      nitroPower: base.stats.nitroPower * (1 + u.nitro * 0.08),
    },
  };
}
