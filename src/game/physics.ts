import {
  getGroundNormalAt,
  getPlayableRadius,
  getSurfaceTypeAt,
  groundHeightAt,
} from './terrain';
import {
  InputState,
  MapId,
  RivalState,
  VehiclePhysicsState,
  VehicleSpec,
  Waypoint,
} from './types';

export function createVehicleState(
  x: number,
  z: number,
  heading: number,
  fuel = 100,
  mapId: MapId = 'snow',
): VehiclePhysicsState {
  const y = groundHeightAt(x, z, mapId);
  return {
    x,
    y,
    z,
    vx: 0,
    vz: 0,
    heading,
    steerAngle: 0,
    speed: 0,
    absSpeed: 0,
    rpm: 0.14,
    gear: 1,
    pitch: 0,
    roll: 0,
    wheelSpin: 0,
    driftAmount: 0,
    surface: getSurfaceTypeAt(x, z, mapId),
    awd: true,
    nitro: 100,
    fuel,
    isAirborne: false,
    vy: 0,
    landingImpact: 0,
    stuckTimer: 0,
  };
}

export interface StepObstacle {
  x: number;
  z: number;
  radius: number;
}

/** Pure vehicle physics step (no DOM/Three dependency, unit-testable) */
export function stepVehiclePhysics(
  state: VehiclePhysicsState,
  spec: VehicleSpec,
  input: InputState,
  dt: number,
  obstacles: readonly StepObstacle[] = [],
  consumeFuel = true,
  mapId: MapId = 'snow',
): void {
  const stats = spec.stats;
  const sinH = Math.sin(state.heading);
  const cosH = Math.cos(state.heading);

  // Decompose velocity into local forward/right basis
  let forwardVel = state.vx * sinH + state.vz * cosH;
  let lateralVel = state.vx * cosH - state.vz * sinH;

  // Surface parameters
  const surface = getSurfaceTypeAt(state.x, state.z, mapId);
  state.surface = surface;

  let surfaceGrip = stats.gripSnow;
  let surfaceDrag = 0.48;
  let accelMult = state.awd ? 1.0 : 0.84;
  if (surface === 'ice') {
    surfaceGrip = stats.gripIce * 0.9 * (state.awd ? 1.06 : 0.78);
    surfaceDrag = 0.16;
    accelMult *= 0.85;
  } else if (surface === 'sand') {
    surfaceGrip = stats.gripSnow * 0.58 * (state.awd ? 1.06 : 0.8);
    surfaceDrag = 1.08 - stats.gripMud * 0.34;
    accelMult *= state.awd ? 0.92 + stats.gripMud * 0.08 : 0.68;
  } else if (surface === 'mud') {
    surfaceGrip = stats.gripSnow * 0.72;
    surfaceDrag = 1.75 - stats.gripMud * 0.76;
    accelMult *= state.awd ? 0.88 + stats.gripMud * 0.14 : 0.58;
  } else if (surface === 'stream') {
    surfaceGrip = stats.gripSnow * 0.64;
    surfaceDrag = 2.05 - stats.gripMud * 0.7;
    accelMult *= state.awd ? 0.8 : 0.52;
  } else if (surface === 'rock') {
    surfaceGrip = stats.gripSnow * 1.15;
    surfaceDrag = 0.44;
    accelMult *= 1.02;
  } else if (surface === 'asphalt') {
    surfaceGrip = stats.gripSnow * 1.48;
    surfaceDrag = 0.24;
    accelMult *= 1.12;
  }

  // Handbrake loosens rear lateral traction for satisfying ice/snow drifts
  if (input.handbrake) {
    surfaceGrip *= 0.28;
  }

  // Fuel check (soft slowdown instead of dead-lock so player never gets permanently stuck)
  const outOfFuel = consumeFuel && state.fuel <= 0.1;
  const fuelFactor = outOfFuel ? 0.35 : 1.0;

  // Steering input (-1 right/left carefully: +steer turns left in right-handed Y-up where heading 0 is +Z)
  let rawSteer = 0;
  if (Math.abs(input.steerAxis) > 0.02) {
    rawSteer = -input.steerAxis;
  } else {
    if (input.left) rawSteer += 1;
    if (input.right) rawSteer -= 1;
  }
  const steerTarget = rawSteer * 0.55;
  state.steerAngle += (steerTarget - state.steerAngle) * Math.min(1, dt * 10);

  // Nitro boost
  const canNitro = input.nitro && state.nitro > 1 && input.throttle && !outOfFuel;
  const nitroMult = canNitro ? stats.nitroPower : 1.0;
  if (canNitro) {
    state.nitro = Math.max(0, state.nitro - dt * 34);
  } else {
    state.nitro = Math.min(100, state.nitro + dt * (input.handbrake && Math.abs(lateralVel) > 2 ? 10 : 4.2));
  }

  // Slope gravity projection along car's forward axis
  const [nx, , nz] = getGroundNormalAt(state.x, state.z, mapId);
  const slopeAlongForward = nx * sinH + nz * cosH; // >0 means facing downhill
  const slopeAccel = slopeAlongForward * 14.5;

  // Throttle / Brake
  const maxForwardSpeed = stats.topSpeed * (canNitro ? 1.24 : 1.0) * fuelFactor;
  const maxReverseSpeed = stats.topSpeed * 0.38;

  if (input.throttle) {
    const hillBoost = slopeAlongForward < 0 ? stats.climbPower : 1.0;
    if (forwardVel < 0) {
      forwardVel += stats.braking * 1.15 * dt;
    } else {
      const speedRatio = Math.min(1, Math.max(0, forwardVel / maxForwardSpeed));
      forwardVel += stats.accel * accelMult * hillBoost * nitroMult * fuelFactor * (1.0 - speedRatio * 0.52) * dt;
    }
    if (consumeFuel) {
      state.fuel = Math.max(0, state.fuel - stats.fuelBurn * 1.45 * dt * (canNitro ? 2.2 : 1.0));
    }
  } else if (input.brake) {
    if (forwardVel > 0.8) {
      forwardVel -= stats.braking * dt;
    } else {
      forwardVel -= stats.accel * 0.56 * fuelFactor * dt;
    }
    if (consumeFuel && forwardVel < -0.5) {
      state.fuel = Math.max(0, state.fuel - stats.fuelBurn * 0.4 * dt);
    }
  } else if (consumeFuel) {
    state.fuel = Math.max(0, state.fuel - stats.fuelBurn * 0.08 * dt);
  }

  if (input.handbrake) {
    const hbDecel = 14.5 * dt;
    if (Math.abs(forwardVel) <= hbDecel) forwardVel = 0;
    else forwardVel -= Math.sign(forwardVel) * hbDecel;
  }

  // Apply slope & rolling drag
  forwardVel += slopeAccel * dt;
  forwardVel *= Math.exp(-surfaceDrag * dt);
  forwardVel = Math.max(-maxReverseSpeed, Math.min(maxForwardSpeed, forwardVel));

  // Lateral grip damping (low on ice -> smooth drifts)
  lateralVel *= Math.exp(-surfaceGrip * dt);

  // Turning angular velocity proportional to forward speed
  const speedTurnFactor = Math.min(1, Math.abs(forwardVel) / 4.2);
  const reverseSign = forwardVel >= -0.2 ? 1 : -1;
  const highSpeedDamp = 1 / (1 + Math.abs(forwardVel) * 0.022);
  const yawRate = rawSteer * stats.steerRate * speedTurnFactor * highSpeedDamp * reverseSign;
  state.heading += yawRate * dt * (input.handbrake ? 1.32 : 1.0);

  // Recombine velocity in world space
  const nSin = Math.sin(state.heading);
  const nCos = Math.cos(state.heading);
  state.vx = nSin * forwardVel + nCos * lateralVel;
  state.vz = nCos * forwardVel - nSin * lateralVel;

  // Integrate position
  state.x += state.vx * dt;
  state.z += state.vz * dt;

  // Natural perimeter boundary (smooth elastic mountain-wall bounce)
  const distFromCenter = Math.hypot(state.x, state.z);
  const maxR = getPlayableRadius(mapId);
  if (distFromCenter > maxR) {
    const nxOut = state.x / distFromCenter;
    const nzOut = state.z / distFromCenter;
    state.x = nxOut * maxR;
    state.z = nzOut * maxR;
    const outDot = state.vx * nxOut + state.vz * nzOut;
    if (outDot > 0) {
      state.vx -= nxOut * outDot * 1.45;
      state.vz -= nzOut * outDot * 1.45;
      state.vx *= 0.72;
      state.vz *= 0.72;
    }
  }

  // Soft circle collision against nearby trees/rocks
  const carRadius = 1.45;
  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    const dx = state.x - obs.x;
    const dz = state.z - obs.z;
    const minDist = carRadius + obs.radius;
    const d2 = dx * dx + dz * dz;
    if (d2 < minDist * minDist && d2 > 0.0001) {
      const d = Math.sqrt(d2);
      const pushX = dx / d;
      const pushZ = dz / d;
      state.x = obs.x + pushX * minDist;
      state.z = obs.z + pushZ * minDist;
      const vn = state.vx * pushX + state.vz * pushZ;
      if (vn < 0) {
        state.vx -= pushX * vn * 1.38;
        state.vz -= pushZ * vn * 1.38;
        state.vx *= 0.58;
        state.vz *= 0.58;
      }
    }
  }

  // Ground vertical follow + realistic dune crest jumps & suspension landing squash
  state.landingImpact = Math.max(0, state.landingImpact - dt * 3.8);
  const targetY = groundHeightAt(state.x, state.z, mapId);
  if (state.y > targetY + 0.12) {
    state.isAirborne = true;
    state.vy -= 19.2 * dt;
    state.y += state.vy * dt;
    if (state.y <= targetY) {
      state.landingImpact = Math.min(1, Math.abs(state.vy) / 9.5);
      state.y = targetY;
      state.vy = 0;
      state.isAirborne = false;
    }
  } else {
    const prevY = state.y;
    const slopeVy = (targetY - prevY) / Math.max(0.008, dt);
    state.y = targetY;
    // Slight airtime launch when cresting steep dunes/hills at speed
    state.vy = Math.min(6.4, Math.max(-2.5, slopeVy));
    state.isAirborne = false;
  }

  // Telemetry & visual tilt
  state.speed = forwardVel;
  state.absSpeed = Math.hypot(state.vx, state.vz);
  state.wheelSpin += (forwardVel / stats.wheelRadius) * dt;
  state.driftAmount = Math.min(1, Math.abs(lateralVel) / 6.2);

  const absKmh = state.absSpeed * 3.6;
  if (forwardVel < -0.6) {
    state.gear = -1;
    state.rpm = Math.min(0.95, 0.2 + Math.abs(forwardVel) / 14);
  } else {
    const g = Math.max(1, Math.min(5, Math.floor(absKmh / 28) + 1));
    state.gear = g;
    const gearMin = (g - 1) * 26;
    state.rpm = Math.max(0.14, Math.min(0.98, 0.24 + ((absKmh - gearMin) / 34) * 0.72));
  }

  // Terrain-aligned pitch & roll + suspension squat/dive/lean
  const [gnx, gny, gnz] = getGroundNormalAt(state.x, state.z, mapId);
  const fDotN = gnx * nSin + gnz * nCos;
  const rDotN = gnx * nCos - gnz * nSin;
  const targetPitch =
    Math.atan2(fDotN, gny) +
    (input.throttle ? -0.032 : input.brake ? 0.04 : 0) +
    (state.isAirborne ? -0.06 : 0);
  const leanFactor = spec.isBike ? 0.42 : 0.068;
  const targetRoll =
    -Math.atan2(rDotN, gny) -
    rawSteer * Math.min(1, Math.abs(forwardVel) / 15) * leanFactor;
  state.pitch += (targetPitch - state.pitch) * Math.min(1, dt * 8.5);
  state.roll += (targetRoll - state.roll) * Math.min(1, dt * (spec.isBike ? 10.5 : 8.5));
}

/** Simple smooth AI steering for rival rally racers */
export function computeRivalInput(
  rival: RivalState,
  waypoints: Waypoint[],
): InputState {
  const wp = waypoints[rival.waypointIndex % waypoints.length];
  const dx = wp.x - rival.physics.x;
  const dz = wp.z - rival.physics.z;
  const dist = Math.hypot(dx, dz);

  const desiredHeading = Math.atan2(dx, dz);
  let diff = desiredHeading - rival.physics.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;

  const steerAxis = Math.max(-1, Math.min(1, -diff * 2.2));
  const sharpTurn = Math.abs(diff) > 0.75;
  const throttle = !(sharpTurn && rival.physics.absSpeed > 18);

  return {
    throttle,
    brake: sharpTurn && rival.physics.absSpeed > 22,
    left: diff > 0.08,
    right: diff < -0.08,
    handbrake: Math.abs(diff) > 1.2 && rival.physics.absSpeed > 15 && dist > 6,
    nitro: Math.abs(diff) < 0.25 && rival.skill > 0.9 && rival.physics.nitro > 45,
    steerAxis,
  };
}

/** Normalize angle to [-PI, PI] */
export function wrapAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
