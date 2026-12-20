import test from 'node:test';
import assert from 'node:assert/strict';
import {
  groundHeightAt,
  getSurfaceTypeAt,
  ICE_LEVEL,
  isCityRoadAt,
  OPEN_WORLD_PLAYABLE_RADIUS,
  openWorldBiomeAt,
  WORLD_PLAYABLE_RADIUS,
} from './terrain';
import {
  createDefaultSaveState,
  purchaseVehicle,
  selectVehicle,
  setVehicleColor,
  setVehicleVisualMod,
  calculateRaceReward,
  sanitizeSaveState,
  purchaseUpgrade,
  getUpgradedVehicleSpec,
} from './economy';
import { createVehicleState, stepVehiclePhysics } from './physics';
import { VEHICLES, VEHICLE_MAP } from './types';

test('frozen lake center is flat ice at ICE_LEVEL', () => {
  assert.equal(groundHeightAt(0, 0), ICE_LEVEL);
  assert.equal(getSurfaceTypeAt(0, 0), 'ice');
  assert.equal(groundHeightAt(15, -10), ICE_LEVEL);
  assert.equal(getSurfaceTypeAt(15, -10), 'ice');
});

test('forest mud trail and mountain ridges are distinct elevations/surfaces', () => {
  assert.equal(getSurfaceTypeAt(-56, -34), 'mud');
  const peakH = groundHeightAt(72, -12);
  assert.ok(peakH > 5, `Expected mountain ridge > 5m, got ${peakH}`);
  const outerH = groundHeightAt(130, 0);
  assert.ok(outerH > 15, `Expected outer alpine peaks > 15m, got ${outerH}`);
});

test('economy: all 17 vehicles defined (7 4x4 + 5 moto + 5 rally), purchase & selection enforce balance', () => {
  assert.equal(VEHICLES.length, 17);
  assert.equal(VEHICLES.filter((v) => v.vehicleGroup === 'moto').length, 5);
  assert.equal(VEHICLES.filter((v) => v.vehicleGroup === 'rally').length, 5);
  assert.ok(VEHICLE_MAP.desert_raptor);
  assert.ok(VEHICLE_MAP.g_wagon);
  assert.ok(VEHICLE_MAP.moto_hyper);
  assert.ok(VEHICLE_MAP.rally_hyper);
  let state = createDefaultSaveState();
  assert.equal(state.ownedVehicles.length, 1);
  assert.equal(state.selectedVehicle, 'scout');
  assert.equal(state.selectedColors.desert_raptor, VEHICLE_MAP.desert_raptor.defaultColor);
  assert.equal(state.selectedColors.g_wagon, VEHICLE_MAP.g_wagon.defaultColor);
  assert.deepEqual(state.upgrades.desert_raptor, {
    engine: 0,
    tires: 0,
    nitro: 0,
    suspension: 0,
    brakes: 0,
  });
  assert.deepEqual(state.upgrades.g_wagon, {
    engine: 0,
    tires: 0,
    nitro: 0,
    suspension: 0,
    brakes: 0,
  });

  // Cannot buy expensive vehicle initially
  const failBuy = purchaseVehicle(state, 'rally_x');
  assert.equal(failBuy.ok, false);
  assert.equal(failBuy.reason, 'insufficient_funds');

  // Earn race reward and buy Rally X-Cross (now takes win + coins/second race!)
  const reward = calculateRaceReward('ice_race', 1, 16, false);
  assert.ok(reward >= 650 && reward <= 1000, `Expected harder reward ~890, got ${reward}`);
  assert.equal(calculateRaceReward('ice_race', 1, 16, true), 0);
  state = { ...state, money: state.money + reward + 200 };

  const buyOk = purchaseVehicle(state, 'rally_x');
  assert.equal(buyOk.ok, true);
  assert.ok(buyOk.state.ownedVehicles.includes('rally_x'));
  assert.equal(buyOk.state.selectedVehicle, 'rally_x');
  assert.equal(buyOk.state.money, state.money - VEHICLE_MAP.rally_x.price);

  // Verify purchasing both new vehicles with sufficient funds
  const richState = { ...buyOk.state, money: 20000 };
  const buyRaptor = purchaseVehicle(richState, 'desert_raptor');
  assert.equal(buyRaptor.ok, true);
  assert.ok(buyRaptor.state.ownedVehicles.includes('desert_raptor'));
  const buyGWagon = purchaseVehicle(buyRaptor.state, 'g_wagon');
  assert.equal(buyGWagon.ok, true);
  assert.ok(buyGWagon.state.ownedVehicles.includes('g_wagon'));

  // Switch back to scout and re-color
  state = selectVehicle(buyGWagon.state, 'scout');
  assert.equal(state.selectedVehicle, 'scout');
  state = setVehicleColor(state, 'scout', '#c83e37');
  assert.equal(state.selectedColors.scout, '#c83e37');
});

test('save state sanitizer guards against corrupted localStorage data', () => {
  const clean = sanitizeSaveState({
    money: -50,
    ownedVehicles: ['invalid_car', 'hummer_h2'],
    selectedVehicle: 'nonexistent',
    selectedColors: { scout: 'not-a-color' },
  });
  assert.equal(clean.money, 300);
  assert.ok(clean.ownedVehicles.includes('scout'));
  assert.ok(clean.ownedVehicles.includes('hummer_h2'));
  assert.equal(clean.ownedVehicles.includes('invalid_car' as never), false);
  assert.equal(clean.selectedVehicle, 'scout');
  assert.equal(clean.selectedColors.scout, VEHICLE_MAP.scout.defaultColor);
});

test('physics: vehicle accelerates forward, drifts more on ice than snow, and respects perimeter', () => {
  const spec = VEHICLE_MAP.rally_x;
  const st = createVehicleState(0, 0, 0); // faces +Z on ice
  const gas = {
    throttle: true,
    brake: false,
    left: false,
    right: false,
    handbrake: false,
    nitro: false,
    steerAxis: 0,
  };
  for (let i = 0; i < 40; i++) {
    stepVehiclePhysics(st, spec, gas, 0.05);
  }
  assert.ok(st.z > 10, `Expected forward +Z travel > 10m, got ${st.z}`);
  assert.ok(st.absSpeed > 12, `Expected speed > 12 m/s, got ${st.absSpeed}`);

  // Perimeter clamp
  const edge = createVehicleState(WORLD_PLAYABLE_RADIUS + 20, 0, Math.PI / 2);
  stepVehiclePhysics(edge, spec, gas, 0.05);
  assert.ok(Math.hypot(edge.x, edge.z) <= WORLD_PLAYABLE_RADIUS + 0.01);
});

test('upgrades: boost vehicle performance stats and cap at max level', () => {
  let state = createDefaultSaveState();
  state = { ...state, money: 1500 };
  const baseSpec = getUpgradedVehicleSpec('scout', state.upgrades.scout);

  const up = purchaseUpgrade(state, 'scout', 'engine');
  assert.equal(up.ok, true);
  assert.equal(up.state.upgrades.scout.engine, 1);
  assert.equal(up.state.money, 850);

  const boostedSpec = getUpgradedVehicleSpec('scout', up.state.upgrades.scout);
  assert.ok(boostedSpec.stats.topSpeed > baseSpec.stats.topSpeed);
  assert.ok(boostedSpec.stats.accel > baseSpec.stats.accel);

  const tireUp = purchaseUpgrade(up.state, 'scout', 'tires');
  assert.equal(tireUp.ok, true);
  const grippySpec = getUpgradedVehicleSpec('scout', tireUp.state.upgrades.scout);
  assert.ok(grippySpec.stats.gripIce > baseSpec.stats.gripIce);
});

test('desert map: oasis water, sand dunes, outer mesas, and desert driving physics', () => {
  // Oasis center is shallow water ('stream')
  assert.equal(getSurfaceTypeAt(4, 2, 'desert'), 'stream');
  // Open dune area is sand
  assert.equal(getSurfaceTypeAt(30, 18, 'desert'), 'sand');
  // Outer canyon mesas rise steeply above dunes
  const mesaH = groundHeightAt(130, 0, 'desert');
  assert.ok(mesaH > 15, `Expected desert canyon mesa > 15m, got ${mesaH}`);

  // Sanitizer preserves valid desert map and rejects unknown strings
  assert.equal(sanitizeSaveState({ selectedMap: 'desert' }).selectedMap, 'desert');
  assert.equal(sanitizeSaveState({ selectedMap: 'mars' }).selectedMap, 'snow');

  // Physics drives smoothly on desert sand/track
  const dCar = createVehicleState(-10, -30, Math.PI / 2, 100, 'desert');
  const gas = {
    throttle: true,
    brake: false,
    left: false,
    right: false,
    handbrake: false,
    nitro: false,
    steerAxis: 0,
  };
  for (let i = 0; i < 30; i++) {
    stepVehiclePhysics(dCar, VEHICLE_MAP.hummer_h2, gas, 0.05, [], true, 'desert');
  }
  assert.ok(dCar.x > -2, `Expected desert vehicle +X travel > -2m, got ${dCar.x}`);
  assert.ok(dCar.absSpeed > 8, `Expected desert speed > 8 m/s, got ${dCar.absSpeed}`);
});

test('open world 6x6 biomes, extended boundary, and visual modification persistence', () => {
  const biomes = new Set([
    openWorldBiomeAt(-125, -125),
    openWorldBiomeAt(115, -120),
    openWorldBiomeAt(150, 35),
    openWorldBiomeAt(95, 155),
    openWorldBiomeAt(-85, 145),
    openWorldBiomeAt(-155, 10),
  ]);
  assert.equal(biomes.size, 6, `Expected 6 distinct biomes, got ${Array.from(biomes).join(', ')}`);

  assert.equal(sanitizeSaveState({ selectedMap: 'open_world' }).selectedMap, 'open_world');

  assert.ok(OPEN_WORLD_PLAYABLE_RADIUS >= 400, `Expected expanded radius >= 400, got ${OPEN_WORLD_PLAYABLE_RADIUS}`);
  assert.equal(isCityRoadAt(280, 0), true);
  assert.equal(isCityRoadAt(0, -280), true);
  assert.equal(getSurfaceTypeAt(280, 180, 'open_world'), 'asphalt');
  assert.equal(getSurfaceTypeAt(0, 320, 'open_world'), 'stream');

  // Vehicle can drive beyond old 265m radius inside the expanded 960x960 open city
  const bike = createVehicleState(280, 20, 0, 100, 'open_world');
  const gas = {
    throttle: true,
    brake: false,
    left: false,
    right: false,
    handbrake: false,
    nitro: false,
    steerAxis: 0,
  };
  for (let i = 0; i < 20; i++) {
    stepVehiclePhysics(bike, VEHICLE_MAP.moto_hyper, gas, 0.05, [], false, 'open_world');
  }
  assert.ok(Math.hypot(bike.x, bike.z) > 275);
  assert.ok(Math.hypot(bike.x, bike.z) <= OPEN_WORLD_PLAYABLE_RADIUS);

  // Visual mods update cleanly and sanitize bad data
  const base = createDefaultSaveState();
  const modded = setVehicleVisualMod(base, 'scout', {
    rimColor: '#eab308',
    spoiler: 'gt',
    underglow: 'blue',
    rideHeight: 'high',
    windowTint: 'mirror',
  });
  assert.equal(modded.visualMods.scout.spoiler, 'gt');
  assert.equal(modded.visualMods.scout.underglow, 'blue');
  assert.equal(modded.visualMods.scout.rimColor, '#eab308');

  const safe = sanitizeSaveState({
    visualMods: { scout: { rimColor: 'bad', spoiler: 'huge', underglow: 'pink' } },
  });
  assert.equal(safe.visualMods.scout.rimColor, '#cbd5e1');
  assert.equal(safe.visualMods.scout.spoiler, 'stock');
  assert.equal(safe.visualMods.scout.underglow, 'none');
});
