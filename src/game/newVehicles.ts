import * as THREE from 'three';
import {
  VEHICLE_MAP,
  VehicleId,
  VehicleVisualMods,
} from './types';
import { ProceduralTextures } from './textures';
import type { VehicleRig } from './vehicles';

const UNDERGLOW_HEX: Record<VehicleVisualMods['underglow'], number> = {
  none: 0x000000,
  blue: 0x38bdf8,
  gold: 0xfacc15,
  red: 0xef4444,
  green: 0x22c55e,
};

let _cachedGlowTex: THREE.CanvasTexture | null = null;
export function getSoftGlowTexture(): THREE.CanvasTexture {
  if (_cachedGlowTex) return _cachedGlowTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.42, 'rgba(255,255,255,0.5)');
    g.addColorStop(0.75, 'rgba(255,255,255,0.12)');
    g.addColorStop(1, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  _cachedGlowTex = new THREE.CanvasTexture(c);
  return _cachedGlowTex;
}

let _cachedGrilleTex: THREE.CanvasTexture | null = null;
function getHoneycombGrilleTexture(): THREE.CanvasTexture {
  if (_cachedGrilleTex) return _cachedGrilleTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0c0f14';
    ctx.fillRect(0, 0, 128, 64);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    for (let y = 0; y < 72; y += 10) {
      for (let x = 0; x < 136; x += 12) {
        const ox = (Math.floor(y / 10) % 2) * 6;
        ctx.strokeRect(x + ox - 4, y - 4, 8, 6);
      }
    }
  }
  _cachedGrilleTex = new THREE.CanvasTexture(c);
  _cachedGrilleTex.wrapS = THREE.RepeatWrapping;
  _cachedGrilleTex.wrapT = THREE.RepeatWrapping;
  return _cachedGrilleTex;
}

/** Smooth spline-curved extruded profile using Catmull-Rom / quadratic bevels for organic automotive forms */
function makeSmoothExtrudedProfile(
  pts: [number, number][],
  width: number,
  bevelThickness = 0.06,
  bevelSize = 0.045,
  bevelSegments = 4,
): THREE.ExtrudeGeometry {
  const curve = new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const sampled = curve.getPoints(Math.max(24, pts.length * 4));
  const shape = new THREE.Shape();
  shape.moveTo(sampled[0].x, sampled[0].y);
  for (let i = 1; i < sampled.length; i++) {
    shape.lineTo(sampled[i].x, sampled[i].y);
  }
  shape.closePath();
  const depth = Math.max(0.04, width - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevelThickness > 0 && bevelSize > 0,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments: 12,
  });
  geo.translate(0, 0, -depth / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function makeExtrudedProfile(
  pts: [number, number][],
  width: number,
  bevelThickness = 0.05,
  bevelSize = 0.04,
  bevelSegments = 3,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i][0], pts[i][1]);
  }
  shape.closePath();
  const depth = Math.max(0.04, width - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevelThickness > 0 && bevelSize > 0,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments: 10,
  });
  geo.translate(0, 0, -depth / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function makeTube(
  pts: [number, number, number][],
  radius: number,
  mat: THREE.Material,
  tubularSegments = 18,
  radialSegments = 10,
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  const mesh = new THREE.Mesh(
    new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false),
    mat,
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeCoilSpring(
  height: number,
  coilRadius: number,
  coils: number,
  wireRadius: number,
  mat: THREE.Material,
): THREE.Mesh {
  const pts: THREE.Vector3[] = [];
  const steps = Math.max(20, coils * 9);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const angle = t * coils * Math.PI * 2;
    pts.push(
      new THREE.Vector3(
        Math.cos(angle) * coilRadius,
        (t - 0.5) * height,
        Math.sin(angle) * coilRadius,
      ),
    );
  }
  return new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), steps, wireRadius, 6, false),
    mat,
  );
}

/** Realistic motorcycle wheel with rounded Lathe tire, twin/single drilled brake rotors, painted calipers & alloy Y-spokes */
function makeMotoWheel(
  radius: number,
  width: number,
  rimMat: THREE.MeshStandardMaterial,
  spoked: boolean,
  knobby: boolean,
  twinRotor = false,
  isRear = false,
): THREE.Group {
  const wheel = new THREE.Group();
  const halfW = width * 0.5;
  const rimR = radius * 0.69;

  const tireMat = new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: 0.88, metalness: 0.06 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.14, metalness: 0.96 });
  const rotorMat = new THREE.MeshStandardMaterial({ color: 0xb0bac8, roughness: 0.24, metalness: 0.94 });
  const carrierMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.82 });

  const profile: THREE.Vector2[] = [
    new THREE.Vector2(rimR, -halfW * 0.72),
    new THREE.Vector2(radius * 0.82, -halfW),
    new THREE.Vector2(radius * 0.96, -halfW * 0.82),
    new THREE.Vector2(radius, 0),
    new THREE.Vector2(radius * 0.96, halfW * 0.82),
    new THREE.Vector2(radius * 0.82, halfW),
    new THREE.Vector2(rimR, halfW * 0.72),
  ];
  const tireGeo = new THREE.LatheGeometry(profile, 32);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  wheel.add(tire);

  if (knobby) {
    const lugGeo = new THREE.BoxGeometry(width * 0.42, 0.032, 0.052);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const lug = new THREE.Mesh(lugGeo, tireMat);
      lug.position.set(
        (i % 2 === 0 ? 1 : -1) * width * 0.18,
        Math.sin(a) * (radius - 0.008),
        Math.cos(a) * (radius - 0.008),
      );
      lug.rotation.x = -a + Math.PI / 2;
      wheel.add(lug);
    }
  }

  // Polished outer rim lip + pinstripe ring
  const lip = new THREE.Mesh(new THREE.TorusGeometry(rimR, width * 0.125, 10, 32), rimMat);
  lip.rotation.y = Math.PI / 2;
  wheel.add(lip);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, width * 0.92, 16), carrierMat);
  hub.rotation.z = Math.PI / 2;
  wheel.add(hub);

  // Wire spokes (dirt/adv/dakar) or sleek twin-arm split Y-spokes (street/hyper)
  if (spoked) {
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, rimR * 1.94, 5), chromeMat);
      sp.rotation.x = a;
      sp.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.1;
      wheel.add(sp);
    }
  } else {
    for (let i = 0; i < 5; i++) {
      const base = (i / 5) * Math.PI * 2;
      for (const sOff of [-0.14, 0.14]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(width * 0.14, rimR * 0.94, 0.024), rimMat);
        arm.position.set(0, Math.sin(base + sOff) * rimR * 0.46, Math.cos(base + sOff) * rimR * 0.46);
        arm.rotation.x = -(base + sOff * 0.5) + Math.PI / 2;
        wheel.add(arm);
      }
    }
  }

  // Floating drilled brake rotor(s) with inner carrier
  const rotorSides = twinRotor ? [-1, 1] : [1];
  for (const rs of rotorSides) {
    const rotor = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.54, radius * 0.54, 0.015, 26), rotorMat);
    rotor.rotation.z = Math.PI / 2;
    rotor.position.x = rs * halfW * 0.72;
    wheel.add(rotor);
    const carrier = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.3, radius * 0.3, 0.018, 14), carrierMat);
    carrier.rotation.z = Math.PI / 2;
    carrier.position.x = rs * halfW * 0.74;
    wheel.add(carrier);
  }

  // Machined sprocket on left side (rear wheel only!)
  if (isRear) {
    const sprocket = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.34, radius * 0.34, 0.014, 18),
      new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.88, roughness: 0.3 }),
    );
    sprocket.rotation.z = Math.PI / 2;
    sprocket.position.x = -halfW * 0.78;
    wheel.add(sprocket);
  }

  return wheel;
}

/** Tapered cylinder segment joining exact 3D points a -> b (zero floating joints) */
function makeLimbSegment(
  a: THREE.Vector3,
  b: THREE.Vector3,
  rA: number,
  rB: number,
  mat: THREE.Material,
  radialSegments = 10,
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(0.01, dir.length());
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rB, rA, len, radialSegments), mat);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

interface MotoRiderHandles {
  root: THREE.Group;
  upperBody: THREE.Group;
  headGroup: THREE.Group;
}

/** Articulated realistic motorcyclist with armored jacket, gloves gripping bars, knee sliders, boots, and full-face helmet */
function makeMotoRider(opts: {
  accentHex: string;
  seatPos: THREE.Vector3;
  gripY: number;
  gripZ: number;
  gripHalfW: number;
  isSport: boolean;
  isOffroad: boolean;
  isHyper: boolean;
  isAdv: boolean;
}): MotoRiderHandles {
  const { seatPos, gripY, gripZ, gripHalfW, isSport, isOffroad, isHyper, isAdv, accentHex } = opts;

  const root = new THREE.Group();
  const suitMat = new THREE.MeshStandardMaterial({
    color: isHyper ? 0x11151c : 0x19202b,
    roughness: 0.72,
    metalness: 0.14,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: isOffroad ? 0x242933 : 0x14181f,
    roughness: 0.78,
    metalness: 0.08,
  });
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(accentHex),
    roughness: 0.34,
    metalness: 0.28,
    clearcoat: 0.65,
  });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x0e1116, roughness: 0.5, metalness: 0.18 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x161b22, roughness: 0.62, metalness: 0.12 });
  const sliderMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.28, metalness: 0.2 });
  const helmetShellMat = new THREE.MeshPhysicalMaterial({
    color: isHyper ? 0x10b981 : isOffroad ? new THREE.Color(accentHex) : 0xf8fafc,
    roughness: 0.12,
    metalness: 0.35,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: 0x0a1929,
    roughness: 0.04,
    metalness: 0.88,
    clearcoat: 1.0,
  });
  const packMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.82, metalness: 0.1 });

  // Pelvis seated flush on the motorcycle saddle
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.24), pantsMat);
  pelvis.position.copy(seatPos).add(new THREE.Vector3(0, 0.06, 0));
  pelvis.castShadow = true;
  root.add(pelvis);

  // Legs: hips -> knees gripping fuel tank -> boots resting firmly on footpegs
  for (const side of [-1, 1]) {
    const hip = new THREE.Vector3(side * 0.12, seatPos.y + 0.06, seatPos.z + 0.05);
    const knee = new THREE.Vector3(
      side * (isSport ? 0.225 : 0.245),
      seatPos.y + (isSport ? -0.05 : -0.02),
      seatPos.z + (isSport ? 0.42 : 0.44),
    );
    const ankle = new THREE.Vector3(
      side * (isSport ? 0.235 : 0.255),
      seatPos.y - (isSport ? 0.42 : 0.48),
      seatPos.z + (isSport ? 0.08 : 0.22),
    );

    root.add(makeLimbSegment(hip, knee, 0.082, 0.068, pantsMat));
    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), accentMat);
    kneeCap.position.copy(knee);
    root.add(kneeCap);

    // Track knee slider puck on sportbikes
    if (isSport) {
      const puck = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.08, 0.075), sliderMat);
      puck.position.set(knee.x + side * 0.064, knee.y - 0.01, knee.z);
      root.add(puck);
    }

    root.add(makeLimbSegment(knee, ankle, 0.064, 0.05, pantsMat));
    // Armored riding boot resting horizontally forward on footpeg
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.088, 0.23), bootMat);
    boot.position.set(ankle.x, ankle.y - 0.02, ankle.z + 0.07);
    boot.rotation.x = isSport ? -0.22 : -0.08;
    boot.castShadow = true;
    root.add(boot);
    const bootSole = new THREE.Mesh(new THREE.BoxGeometry(0.102, 0.024, 0.24), sliderMat);
    bootSole.position.set(ankle.x, ankle.y - 0.068, ankle.z + 0.07);
    bootSole.rotation.x = isSport ? -0.22 : -0.08;
    root.add(bootSole);
  }

  // Upper body pivot anchored at waist (leans smoothly into corners!)
  const upperBody = new THREE.Group();
  upperBody.position.set(seatPos.x, seatPos.y + 0.11, seatPos.z + 0.02);
  root.add(upperBody);

  const leanAngle = isSport ? 0.82 : isAdv ? 0.34 : 0.42;
  const torso = new THREE.Group();
  torso.rotation.x = leanAngle;
  upperBody.add(torso);

  // Armored jacket torso + chest racing stripe panel + collar
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.21), suitMat);
  chest.position.set(0, 0.22, 0);
  chest.castShadow = true;
  torso.add(chest);
  const waistFill = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.135, 0.14, 10), suitMat);
  waistFill.position.set(0, 0.04, 0);
  torso.add(waistFill);
  // Contrasting paint-matched chest V-panel & shoulder armor
  const chestStripe = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.222), accentMat);
  chestStripe.position.set(0, 0.3, 0);
  torso.add(chestStripe);
  const neckCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.07, 10), bootMat);
  neckCollar.position.set(0, 0.45, 0);
  torso.add(neckCollar);

  // MotoGP aero speed hump (sportbikes) OR Dakar/Adventure hydration backpack
  if (isSport) {
    const hump = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), accentMat);
    hump.scale.set(0.95, 1.55, 0.72);
    hump.position.set(0, 0.3, -0.11);
    torso.add(hump);
  } else {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.32, 0.11), packMat);
    pack.position.set(0, 0.24, -0.14);
    const packStripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.02), accentMat);
    packStripe.position.set(0, 0.28, -0.198);
    torso.add(pack, packStripe);
  }

  // Arms computed in upperBody local coordinates so gloved hands grab the exact handlebar grips!
  const sinL = Math.sin(leanAngle);
  const cosL = Math.cos(leanAngle);
  const gripLocalY = gripY - upperBody.position.y;
  const gripLocalZ = gripZ - upperBody.position.z;

  for (const side of [-1, 1]) {
    const shoulder = new THREE.Vector3(side * 0.19, 0.38 * cosL, 0.38 * sinL);
    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), accentMat);
    shoulderCap.position.copy(shoulder);
    upperBody.add(shoulderCap);

    const hand = new THREE.Vector3(side * gripHalfW, gripLocalY, gripLocalZ);
    const elbow = new THREE.Vector3(
      shoulder.x * 0.6 + hand.x * 0.4 + side * 0.09,
      shoulder.y * 0.55 + hand.y * 0.45 - 0.08,
      shoulder.z * 0.55 + hand.z * 0.45 - 0.04,
    );

    upperBody.add(makeLimbSegment(shoulder, elbow, 0.058, 0.048, suitMat));
    const elbowPad = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), bootMat);
    elbowPad.position.copy(elbow);
    upperBody.add(elbowPad);
    upperBody.add(makeLimbSegment(elbow, hand, 0.046, 0.036, accentMat));

    // Gauntleted racing glove wrapped squarely on the handlebar grip
    const glove = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.068, 0.095), gloveMat);
    glove.position.copy(hand);
    upperBody.add(glove);
  }

  // Neck & sculpted full-face aerodynamic helmet (counter-pitched so rider looks straight ahead!)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.5 * cosL + 0.02, 0.5 * sinL);
  upperBody.add(headGroup);

  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.138, 18, 14), helmetShellMat);
  shell.scale.set(0.92, 1.0, 1.12);
  shell.position.set(0, 0.08, 0.01);
  shell.castShadow = true;
  headGroup.add(shell);

  // Dark helmet chin bar + lower intake vent
  const chin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.085, 0.14), helmetShellMat);
  chin.position.set(0, 0.018, 0.092);
  const chinVent = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.028, 0.02), bootMat);
  chinVent.position.set(0, 0.016, 0.16);
  headGroup.add(chin, chinVent);

  // Curved sleek tinted full-face MotoGP visor (wide & aggressive, zero pinched seams)
  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.144, 18, 12, -Math.PI * 0.44, Math.PI * 0.88, Math.PI * 0.3, Math.PI * 0.27),
    visorMat,
  );
  visor.rotation.y = Math.PI * 0.5;
  visor.scale.set(1.04, 1.0, 0.96);
  visor.position.set(0, 0.078, 0.036);
  headGroup.add(visor);

  // Sport aero racing stripe & rear tail spoiler OR dirt/rally sun peak
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.032, 0.28), isHyper ? suitMat : accentMat);
  stripe.position.set(0, 0.205, 0.0);
  headGroup.add(stripe);

  if (isOffroad) {
    const peak = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.18), helmetShellMat);
    peak.position.set(0, 0.17, 0.16);
    peak.rotation.x = 0.24;
    headGroup.add(peak);
  } else {
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.028, 0.12), suitMat);
    spoiler.position.set(0, 0.15, -0.145);
    spoiler.rotation.x = 0.28;
    headGroup.add(spoiler);
  }

  return { root, upperBody, headGroup };
}

/** Builds one of the 5 ultra-detailed, sculpted 3D motorcycles */
export function buildMotorcycleRig(
  id: VehicleId,
  colorHex: string,
  textures: ProceduralTextures,
): VehicleRig {
  const spec = VEHICLE_MAP[id];
  const st = spec.stats;
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const isDirt = id === 'moto_dirt';
  const isAdv = id === 'moto_adventure';
  const isStreet = id === 'moto_street';
  const isDakar = id === 'moto_desert';
  const isHyper = id === 'moto_hyper';

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(colorHex),
    roughness: isHyper ? 0.12 : 0.18,
    metalness: isHyper ? 0.78 : 0.52,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: isDakar || isAdv ? 0xeab308 : isHyper ? 0x10b981 : 0xd8e0e8,
    roughness: 0.18,
    metalness: 0.92,
  });
  const carbonMat = new THREE.MeshStandardMaterial({ color: 0x161a20, roughness: 0.34, metalness: 0.48 });
  const frameMat = new THREE.MeshStandardMaterial({
    color: isHyper ? 0x16a34a : isDirt ? 0xd8e0e8 : 0x262d38,
    roughness: 0.3,
    metalness: 0.82,
  });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x15181e, roughness: 0.86, metalness: 0.06 });
  const titaniumMat = new THREE.MeshStandardMaterial({ color: 0xc2ab8e, roughness: 0.24, metalness: 0.94 });
  const bronzeEngineMat = new THREE.MeshStandardMaterial({ color: 0x7a6548, roughness: 0.32, metalness: 0.86 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe8eff7, roughness: 0.1, metalness: 0.98 });
  const forkGoldMat = new THREE.MeshStandardMaterial({ color: 0xdca52a, roughness: 0.2, metalness: 0.92 });
  const headLightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xeef6ff,
    emissiveIntensity: 2.6,
    roughness: 0.08,
  });
  const drlMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    emissive: 0x93c5fd,
    emissiveIntensity: 2.1,
    roughness: 0.1,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    emissive: 0xef4444,
    emissiveIntensity: 1.1,
    roughness: 0.16,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f2538,
    roughness: 0.05,
    metalness: 0.22,
    clearcoat: 1.0,
    opacity: 0.56,
    transparent: true,
    depthWrite: false,
  });
  const caliperMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.24, metalness: 0.68 });
  const paintMaterials = [paintMat];

  const halfBase = st.wheelBase * 0.5;
  const rRear = st.wheelRadius;
  const rFront = isDirt || isDakar || isAdv ? st.wheelRadius * 1.06 : st.wheelRadius;
  const tireW = isHyper ? 0.25 : isStreet ? 0.22 : 0.16;

  // Front steering assembly
  const frontSteerPivot = new THREE.Group();
  frontSteerPivot.position.set(0, rFront, halfBase);
  body.add(frontSteerPivot);

  const frontWheel = makeMotoWheel(
    rFront,
    isDirt || isDakar ? 0.12 : 0.14,
    rimMat,
    isDirt || isAdv || isDakar,
    isDirt || isDakar || isAdv,
    isStreet || isHyper || isAdv,
  );
  frontSteerPivot.add(frontWheel);

  // Twin radial Brembo-style calipers
  for (const side of isStreet || isHyper || isAdv ? [-1, 1] : [1]) {
    const fCal = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.11, 0.085), caliperMat);
    fCal.position.set(side * 0.088, 0.08, -rFront * 0.48);
    frontSteerPivot.add(fCal);
  }

  // Inverted USD front forks + triple clamps
  const forkLen = isDirt || isDakar ? 0.88 : isAdv ? 0.82 : 0.72;
  const forkTopZ = -0.25;
  for (const side of [-1, 1]) {
    const fg = new THREE.Group();
    fg.position.set(side * 0.12, 0, 0);
    fg.rotation.x = -0.37;
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.027, forkLen * 0.62, 12), forkGoldMat);
    upper.position.y = forkLen * 0.62;
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, forkLen * 0.56, 12), chromeMat);
    lower.position.y = forkLen * 0.26;
    const clampCap = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.025, 10), carbonMat);
    clampCap.position.y = forkLen * 0.93;
    fg.add(upper, lower, clampCap);
    frontSteerPivot.add(fg);
  }

  // Triple-clamp upper bridge
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.035, 0.11), carbonMat);
  bridge.position.set(0, forkLen * 0.88, forkTopZ + 0.01);
  frontSteerPivot.add(bridge);

  // Sculpted front fender hugging wheel arc
  const fFender = new THREE.Mesh(
    new THREE.TorusGeometry(rFront + 0.042, isDirt || isDakar ? 0.056 : 0.048, 8, 18, Math.PI * 0.72),
    paintMat,
  );
  fFender.rotation.y = Math.PI / 2;
  fFender.rotation.x = isDirt || isDakar ? -0.45 : -0.14;
  fFender.position.set(0, isDirt || isDakar ? 0.22 : 0.04, isDirt || isDakar ? 0.1 : 0);
  fFender.scale.set(1.58, 1, 1);
  frontSteerPivot.add(fFender);

  // Sculpted handlebars, grips, brake/clutch levers, TFT dash & mirrors
  const barY = forkLen * 0.92;
  const barW = isStreet || isHyper ? 0.62 : 0.84;
  const bar = makeTube(
    [
      [-barW * 0.5, barY + (isStreet || isHyper ? -0.045 : 0.06), forkTopZ - 0.08],
      [-barW * 0.22, barY, forkTopZ + 0.01],
      [0, barY - 0.015, forkTopZ + 0.02],
      [barW * 0.22, barY, forkTopZ + 0.01],
      [barW * 0.5, barY + (isStreet || isHyper ? -0.045 : 0.06), forkTopZ - 0.08],
    ],
    0.017,
    carbonMat,
    16,
  );
  frontSteerPivot.add(bar);
  for (const side of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.13, 10), seatMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(side * (barW * 0.48), barY + (isStreet || isHyper ? -0.045 : 0.06), forkTopZ - 0.08);
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.012, 0.018), chromeMat);
    lever.position.set(side * (barW * 0.39), barY + (isStreet || isHyper ? -0.045 : 0.055), forkTopZ - 0.025);
    frontSteerPivot.add(grip, lever);
    if (!isDirt) {
      const mStem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 6), carbonMat);
      mStem.position.set(side * (barW * 0.34), barY + 0.11, forkTopZ - 0.01);
      mStem.rotation.z = -side * 0.36;
      const mHead = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.052, 0.026), carbonMat);
      mHead.position.set(side * (barW * 0.39), barY + 0.18, forkTopZ - 0.01);
      frontSteerPivot.add(mStem, mHead);
    }
  }
  const tft = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.075), new THREE.MeshBasicMaterial({ map: textures.gaugeCluster }));
  tft.position.set(0, barY + 0.07, forkTopZ + 0.06);
  tft.rotation.y = Math.PI;
  tft.rotation.x = 0.45;
  frontSteerPivot.add(tft);

  // Rear wheel + sculpted aluminum swingarm + chain + monoshock coilover
  const rearWheel = makeMotoWheel(
    rRear,
    tireW,
    rimMat,
    isDirt || isAdv || isDakar,
    isDirt || isDakar || isAdv,
    false,
    true,
  );
  rearWheel.position.set(0, rRear, -halfBase);
  body.add(rearWheel);

  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.082, halfBase * 1.18), chromeMat);
    arm.position.set(side * (tireW * 0.56 + 0.032), rRear + 0.075, -halfBase * 0.48);
    arm.rotation.x = 0.2;
    body.add(arm);
  }
  const rearCal = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.07, 0.08), caliperMat);
  rearCal.position.set(tireW * 0.5 + 0.02, rRear + 0.12, -halfBase + 0.04);
  body.add(rearCal);

  // Drive chain run on left side
  const chainRun = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.03, halfBase * 0.96), carbonMat);
  chainRun.position.set(-tireW * 0.56 - 0.025, rRear + 0.1, -halfBase * 0.46);
  chainRun.rotation.x = 0.14;
  body.add(chainRun);

  const shockGroup = new THREE.Group();
  shockGroup.position.set(0, rRear + 0.26, -halfBase * 0.34);
  shockGroup.rotation.x = -0.45;
  shockGroup.add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.36, 10), chromeMat));
  shockGroup.add(
    makeCoilSpring(
      0.26,
      0.048,
      6,
      0.011,
      new THREE.MeshStandardMaterial({ color: isHyper ? 0x22c55e : 0xeab308, roughness: 0.28 }),
    ),
  );
  body.add(shockGroup);

  // Twin exposed trellis frame rails with cross-bracing
  for (const side of [-1, 1]) {
    body.add(
      makeTube(
        [
          [side * 0.095, rFront + forkLen * 0.72, halfBase - 0.24],
          [side * 0.165, rRear + 0.46, 0.08],
          [side * 0.15, rRear + 0.16, -0.18],
          [side * 0.11, rRear + 0.52, -halfBase * 0.78],
        ],
        isHyper ? 0.024 : 0.022,
        frameMat,
        16,
      ),
    );
    // Secondary diagonal trellis truss tube
    body.add(
      makeTube(
        [
          [side * 0.16, rRear + 0.44, 0.04],
          [side * 0.135, rRear + 0.26, 0.26],
        ],
        0.016,
        frameMat,
        8,
      ),
    );
  }

  // Detailed finned engine block, bronze clutch cover, radiator grille
  const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.34, 0.44), carbonMat);
  engineBlock.position.set(0, rRear + 0.2, 0.06);
  engineBlock.castShadow = true;
  body.add(engineBlock);
  const clutchCover = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 16), bronzeEngineMat);
  clutchCover.rotation.z = Math.PI / 2;
  clutchCover.position.set(0.155, rRear + 0.16, -0.02);
  body.add(clutchCover);
  const cylHead = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.17, 0.3), titaniumMat);
  cylHead.position.set(0, rRear + 0.37, 0.16);
  cylHead.rotation.x = 0.26;
  body.add(cylHead);
  const rad = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.28, 0.05),
    new THREE.MeshStandardMaterial({ map: getHoneycombGrilleTexture(), roughness: 0.42, metalness: 0.7 }),
  );
  rad.position.set(0, rRear + 0.36, 0.43);
  rad.rotation.x = -0.22;
  body.add(rad);

  // Smooth spline-sculpted teardrop fuel tank + CNC filler cap
  const tankGeo = makeSmoothExtrudedProfile(
    [
      [-0.22, 0.0],
      [0.18, 0.02],
      [0.39, 0.14],
      [0.24, 0.32],
      [-0.08, 0.31],
      [-0.26, 0.16],
    ],
    isDakar || isAdv ? 0.4 : 0.34,
    0.065,
    0.048,
    4,
  );
  const tank = new THREE.Mesh(tankGeo, paintMat);
  tank.position.set(0, rRear + 0.44, 0.18);
  tank.castShadow = true;
  body.add(tank);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.045, 0.02, 12), chromeMat);
  cap.position.set(0, rRear + 0.77, 0.24);
  body.add(cap);

  // Stepped stitched saddle + sculpted race tail cowl
  const seatGeo = makeSmoothExtrudedProfile(
    [
      [-0.58, 0.14],
      [-0.3, 0.1],
      [0.0, 0.03],
      [0.26, 0.05],
      [0.22, 0.14],
      [-0.05, 0.13],
      [-0.32, 0.2],
      [-0.6, 0.21],
    ],
    0.27,
    0.04,
    0.032,
    3,
  );
  const seat = new THREE.Mesh(seatGeo, seatMat);
  seat.position.set(0, rRear + 0.44, -0.32);
  seat.castShadow = true;
  body.add(seat);

  const tailGeo = makeSmoothExtrudedProfile(
    [
      [-0.58, 0.04],
      [-0.12, 0.02],
      [0.14, 0.12],
      [-0.24, 0.2],
      [-0.62, 0.15],
    ],
    0.23,
    0.035,
    0.03,
    3,
  );
  const tail = new THREE.Mesh(tailGeo, paintMat);
  tail.position.set(0, rRear + 0.56, -0.62);
  tail.castShadow = true;
  body.add(tail);

  // Glowing LED tail strip + tail tidy license plate holder
  const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.045, 0.05), brakeLightMat);
  tailLight.position.set(0, rRear + 0.68, -halfBase - 0.28);
  body.add(tailLight);
  const tidyArm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.03), carbonMat);
  tidyArm.position.set(0, rRear + 0.56, -halfBase - 0.34);
  tidyArm.rotation.x = 0.5;
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.015), new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4 }));
  plate.position.set(0, rRear + 0.49, -halfBase - 0.38);
  plate.rotation.x = 0.45;
  body.add(tidyArm, plate);

  // Swept titanium header pipes + sculpted carbon exhaust canister
  const exhaustSides = isHyper ? [-1, 1] : [1];
  for (const s of exhaustSides) {
    body.add(
      makeTube(
        [
          [s * 0.095, rRear + 0.24, 0.3],
          [s * 0.185, rRear - 0.03, 0.12],
          [s * 0.22, rRear - 0.03, -0.26],
          [s * 0.24, rRear + 0.28, -halfBase + 0.05],
        ],
        0.027,
        titaniumMat,
        16,
      ),
    );
    const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.048, 0.44, 14), carbonMat);
    muffler.position.set(s * 0.25, rRear + 0.34, -halfBase - 0.06);
    muffler.rotation.x = Math.PI * 0.36;
    const tipCap = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.052, 0.07, 14), chromeMat);
    tipCap.position.set(s * 0.25, rRear + 0.44, -halfBase - 0.25);
    tipCap.rotation.x = Math.PI * 0.36;
    body.add(muffler, tipCap);
  }

  // Model-specific sculpted fairings & headlights
  if (isStreet || isHyper) {
    for (const side of [-1, 1]) {
      // Razor-sharp angular MotoGP/H2R aerodynamic side fairings (no puffy spline overshoot!)
      const fGeo = makeExtrudedProfile(
        [
          [-0.24, -0.18],
          [0.28, -0.15],
          [0.44, 0.16],
          [0.24, 0.34],
          [-0.14, 0.28],
          [-0.28, 0.04],
        ],
        0.048,
        0.012,
        0.01,
        2,
      );
      const fairing = new THREE.Mesh(fGeo, paintMat);
      fairing.position.set(side * 0.185, rRear + 0.34, 0.26);
      fairing.castShadow = true;
      body.add(fairing);

      // Sharp carbon accent intake slash along side fairing
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.09, 0.24), carbonMat);
      vent.position.set(side * 0.212, rRear + 0.36, 0.32);
      vent.rotation.x = 0.35;
      body.add(vent);

      // Lower carbon belly pan
      const belly = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.12, 0.56), carbonMat);
      belly.position.set(side * 0.155, rRear + 0.12, 0.14);
      belly.rotation.x = -0.12;
      body.add(belly);

      if (isHyper) {
        // Bi-plane carbon MotoGP downforce winglets
        const wing1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.018, 0.15), carbonMat);
        wing1.position.set(side * 0.26, rRear + 0.52, 0.46);
        wing1.rotation.z = side * 0.24;
        const wing2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.016, 0.12), carbonMat);
        wing2.position.set(side * 0.24, rRear + 0.43, 0.44);
        wing2.rotation.z = side * 0.2;
        body.add(wing1, wing2);
      }
    }
    const noseGeo = makeExtrudedProfile(
      [
        [-0.14, -0.06],
        [0.2, -0.04],
        [0.24, 0.08],
        [0.06, 0.19],
        [-0.16, 0.14],
      ],
      0.26,
      0.018,
      0.015,
      2,
    );
    const nose = new THREE.Mesh(noseGeo, paintMat);
    nose.position.set(0, rFront + 0.49, halfBase - 0.08);
    body.add(nose);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.25, 0.024), glassMat);
    shield.position.set(0, rFront + 0.71, halfBase - 0.18);
    shield.rotation.x = -0.72;
    body.add(shield);
    // Aggressive twin projector LED eyes + DRL eyebrow blades
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.028, 0.04), headLightMat);
      eye.position.set(side * 0.072, rFront + 0.52, halfBase + 0.14);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.014, 0.035), drlMat);
      brow.position.set(side * 0.072, rFront + 0.555, halfBase + 0.135);
      body.add(eye, brow);
    }
  } else if (isDakar) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.5, 0.22), carbonMat);
    tower.position.set(0, rFront + 0.62, halfBase - 0.06);
    body.add(tower);
    for (const hy of [rFront + 0.48, rFront + 0.64]) {
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.055, 16), headLightMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(0, hy, halfBase + 0.06);
      body.add(lens);
    }
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.38, 0.024), glassMat);
    screen.position.set(0, rFront + 0.88, halfBase - 0.08);
    screen.rotation.x = -0.22;
    body.add(screen);
  } else if (isAdv) {
    for (const side of [-1, 1]) {
      const pannier = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.34, 0.46), chromeMat);
      pannier.position.set(side * 0.31, rRear + 0.54, -halfBase + 0.04);
      pannier.castShadow = true;
      const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.205, 0.04, 0.475), carbonMat);
      bumper.position.set(side * 0.31, rRear + 0.68, -halfBase + 0.04);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.06, 16), headLightMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(side * 0.085, rFront + 0.58, halfBase + 0.02);
      body.add(pannier, bumper, lens);
    }
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.024), glassMat);
    screen.position.set(0, rFront + 0.78, halfBase - 0.06);
    screen.rotation.x = -0.28;
    body.add(screen);
  } else {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.05), paintMat);
    plate.position.set(0, rFront + 0.58, halfBase - 0.02);
    plate.rotation.x = -0.22;
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.09, 0.04), headLightMat);
    led.position.set(0, rFront + 0.56, halfBase + 0.02);
    body.add(plate, led);
  }

  // Articulated motorcycle rider mounted cleanly on the saddle gripping the handlebars!
  const rider = makeMotoRider({
    accentHex: colorHex,
    seatPos: new THREE.Vector3(0, rRear + 0.56, isStreet || isHyper ? -0.3 : -0.25),
    gripY: rFront + barY + (isStreet || isHyper ? -0.045 : 0.06),
    gripZ: halfBase + forkTopZ - 0.08,
    gripHalfW: barW * 0.46,
    isSport: isStreet || isHyper,
    isOffroad: isDirt || isDakar,
    isHyper,
    isAdv,
  });
  body.add(rider.root);

  // Braided rear swingarm brake line + rear paddock axle spools
  for (const side of [-1, 1]) {
    const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.04, 10), rimMat);
    spool.rotation.z = Math.PI / 2;
    spool.position.set(side * (tireW * 0.56 + 0.055), rRear - 0.02, -halfBase + 0.02);
    body.add(spool);
  }

  // Contact shadow disc + soft feathered neon underglow
  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(1.2, st.wheelBase * 1.65),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.74,
      depthWrite: false,
    }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.03;
  root.add(shadowDisc);

  const underglowMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    map: getSoftGlowTexture(),
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const underglowDisc = new THREE.Mesh(new THREE.PlaneGeometry(1.75, st.wheelBase * 1.85), underglowMat);
  underglowDisc.rotation.x = -Math.PI / 2;
  underglowDisc.position.y = 0.05;
  root.add(underglowDisc);

  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfff3c4,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 8.8), beamMat);
  beam.rotation.x = -Math.PI / 2;
  beam.position.set(0, 0.06, halfBase + 4.5);
  root.add(beam);

  const flames: THREE.Mesh[] = [];
  for (const s of isHyper ? [-1, 1] : [1]) {
    const fl = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 1.05, 8),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    fl.rotation.x = -Math.PI / 2;
    fl.position.set(s * 0.25, rRear + 0.3, -halfBase - 0.72);
    fl.visible = false;
    body.add(fl);
    flames.push(fl);
  }

  const modSportSpoiler = new THREE.Group();
  const sFin = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.035, 0.16), carbonMat);
  sFin.position.set(0, rRear + 0.78, -halfBase - 0.18);
  modSportSpoiler.add(sFin);
  modSportSpoiler.visible = false;
  body.add(modSportSpoiler);

  const modGtWing = new THREE.Group();
  const gWing = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.035, 0.2), carbonMat);
  gWing.position.set(0, rRear + 0.92, -halfBase - 0.22);
  for (const sx of [-0.18, 0.18]) {
    const stLeg = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.24, 0.08), carbonMat);
    stLeg.position.set(sx, rRear + 0.8, -halfBase - 0.16);
    modGtWing.add(stLeg);
  }
  modGtWing.add(gWing);
  modGtWing.visible = false;
  body.add(modGtWing);

  const cockpitGroup = new THREE.Group();
  const dashPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 0.1),
    new THREE.MeshBasicMaterial({ map: textures.gaugeCluster }),
  );
  dashPlane.position.set(0, rFront + 0.62, halfBase - 0.26);
  dashPlane.rotation.y = Math.PI;
  cockpitGroup.add(dashPlane);
  cockpitGroup.visible = false;
  body.add(cockpitGroup);

  const steeringWheel = new THREE.Group();
  const rpmNeedle = new THREE.Object3D();
  const speedNeedle = new THREE.Object3D();
  let rideHeightOffset = 0;

  return {
    root,
    body,
    cockpitGroup,
    steeringWheel,
    rpmNeedle,
    speedNeedle,
    wheels: [frontWheel, rearWheel],
    frontSteerPivots: [frontSteerPivot],
    wheelPivots: [frontSteerPivot, rearWheel],
    driveshafts: [],
    paintMaterials,
    brakeLightMat,
    shadowDisc,
    cockpitOffset: new THREE.Vector3(0, rFront + 0.78, -0.05),
    setColor: (hex: string) => {
      const c = new THREE.Color(hex);
      for (const m of paintMaterials) m.color.copy(c);
    },
    setBraking: (braking: boolean) => {
      brakeLightMat.emissiveIntensity = braking ? 3.4 : 1.05;
    },
    setNitroActive: (active: boolean) => {
      for (const fl of flames) {
        fl.visible = active;
        if (active) fl.scale.set(1, 1, 0.85 + Math.random() * 0.45);
      }
    },
    setHeadlightIntensity: (strength: number) => {
      beamMat.opacity = Math.min(0.28, strength * 0.24);
      headLightMat.emissiveIntensity = 1.9 + strength * 2.4;
    },
    setInteriorMode: (inside: boolean) => {
      cockpitGroup.visible = inside;
      rider.root.visible = !inside;
    },
    applyVisualMods: (mods: VehicleVisualMods) => {
      rimMat.color.set(mods.rimColor);
      modSportSpoiler.visible = mods.spoiler === 'sport';
      modGtWing.visible = mods.spoiler === 'gt';
      if (mods.underglow === 'none') {
        underglowMat.opacity = 0;
      } else {
        underglowMat.color.setHex(UNDERGLOW_HEX[mods.underglow]);
        underglowMat.opacity = 0.52;
      }
      rideHeightOffset = mods.rideHeight === 'low' ? -0.06 : mods.rideHeight === 'high' ? 0.09 : 0;
      if (mods.windowTint === 'light') {
        glassMat.color.setHex(0x64748b);
        glassMat.metalness = 0.12;
        glassMat.opacity = 0.35;
      } else if (mods.windowTint === 'mirror') {
        glassMat.color.setHex(0xd1d5db);
        glassMat.metalness = 0.92;
        glassMat.opacity = 0.82;
      } else {
        glassMat.color.setHex(0x0b1524);
        glassMat.metalness = 0.2;
        glassMat.opacity = 0.7;
      }
    },
    updateAnim: (
      wheelSpin: number,
      steerAngle: number,
      pitch: number,
      roll: number,
      _rpm = 0.2,
      _speedKmh = 0,
      landingImpact = 0,
    ) => {
      body.rotation.x = pitch;
      body.rotation.z = roll;
      body.position.y = rideHeightOffset - landingImpact * 0.1;
      frontSteerPivot.rotation.y = steerAngle * 0.72;
      frontWheel.rotation.x = wheelSpin;
      rearWheel.rotation.x = wheelSpin;
      rider.upperBody.rotation.z = -steerAngle * 0.24 + roll * 0.2;
      rider.headGroup.rotation.y = steerAngle * 0.36;
      rider.headGroup.rotation.z = -roll * 0.14;
    },
  };
}

export interface RallyBodyHelpers {
  body: THREE.Group;
  cY: number;
  paintMat: THREE.MeshPhysicalMaterial;
  matteCladMat: THREE.MeshStandardMaterial;
  alloyMat: THREE.MeshStandardMaterial;
  chromeMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshPhysicalMaterial;
  headLightMat: THREE.MeshStandardMaterial;
  drlMat: THREE.MeshStandardMaterial;
  brakeLightMat: THREE.MeshStandardMaterial;
  redAccentMat: THREE.MeshStandardMaterial;
  trackUpper: <T extends THREE.Object3D>(m: T) => T;
  addBox: (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    parent?: THREE.Object3D,
    rx?: number,
  ) => THREE.Mesh;
  addMesh: (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    parent?: THREE.Object3D,
    rx?: number,
    ry?: number,
    rz?: number,
  ) => THREE.Mesh;
}

/** Builds one of the 5 ultra-detailed, spline-sculpted widebody speed rally cars */
export function buildSpeedRallyBody(id: VehicleId, h: RallyBodyHelpers): void {
  const { body, cY, paintMat, matteCladMat, chromeMat, glassMat, headLightMat, drlMat, brakeLightMat, redAccentMat, trackUpper, addBox, addMesh } = h;

  // Elevate clearcoat gloss for photorealistic showroom rally paint
  paintMat.roughness = 0.16;
  paintMat.metalness = 0.54;
  paintMat.clearcoat = 1.0;
  paintMat.clearcoatRoughness = 0.05;

  const isHyper = id === 'rally_hyper';
  const isV10 = id === 'rally_v10';
  const isSedan = id === 'rally_sedan';
  const isCoupe = id === 'rally_coupe';

  const bodyW = isHyper ? 2.04 : isV10 ? 2.0 : 1.9;
  const grilleMat = new THREE.MeshStandardMaterial({
    map: getHoneycombGrilleTexture(),
    roughness: 0.44,
    metalness: 0.72,
  });

  // Smooth low-slung widebody chassis (keeps deck low so glass canopy never gets buried!)
  const hullPts: [number, number][] = isHyper || isV10
    ? [
        [-2.08, cY + 0.08],
        [1.92, cY + 0.08],
        [2.12, cY + 0.22],
        [1.82, cY + 0.44],
        [0.95, cY + 0.56],
        [0.24, cY + 0.6],
        [-0.92, cY + 0.62],
        [-1.84, cY + 0.58],
        [-2.08, cY + 0.36],
      ]
    : isSedan
      ? [
          [-2.06, cY + 0.09],
          [1.94, cY + 0.09],
          [2.1, cY + 0.26],
          [1.86, cY + 0.55],
          [0.92, cY + 0.62],
          [-1.22, cY + 0.64],
          [-2.0, cY + 0.61],
          [-2.1, cY + 0.28],
        ]
      : [
          [-1.98, cY + 0.09],
          [1.88, cY + 0.09],
          [2.04, cY + 0.24],
          [1.8, cY + 0.54],
          [0.88, cY + 0.6],
          [-1.86, cY + 0.62],
          [-2.0, cY + 0.28],
        ];

  const hull = addMesh(makeSmoothExtrudedProfile(hullPts, bodyW, 0.075, 0.055, 4), paintMat, 0, 0, 0);
  hull.castShadow = true;

  // Crisp dark glossy greenhouse materials for realistic automotive reflections
  const darkPillarMat = new THREE.MeshStandardMaterial({ color: 0x10141c, roughness: 0.28, metalness: 0.54 });
  const carbonRoofMat = new THREE.MeshPhysicalMaterial({
    color: 0x171c26,
    roughness: 0.22,
    metalness: 0.45,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const boreMat = new THREE.MeshBasicMaterial({ color: 0x05070a });
  const amberMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.38, metalness: 0.1 });
  const tintedCabinMat = new THREE.MeshPhysicalMaterial({
    color: 0x0d1a2c,
    roughness: 0.05,
    metalness: 0.62,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
  });

  // Sculpted dark-glass greenhouse cabin with satin carbon roof, crisp paint rails & black A/B/C pillars
  if (!isHyper && !isV10) {
    const cabBackZ = isSedan ? -1.16 : isCoupe ? -1.26 : -1.56;
    const roofBackZ = isSedan ? -0.82 : isCoupe ? -0.72 : -1.26;
    const cabPts: [number, number][] = [
      [cabBackZ, cY + 0.58],
      [0.86, cY + 0.58],
      [0.24, cY + 1.07],
      [roofBackZ, cY + 1.06],
    ];
    // Glossy wrap-around tinted glass core (NEVER swallowed by beveled paint!)
    trackUpper(addMesh(makeExtrudedProfile(cabPts, bodyW * 0.85, 0.025, 0.02, 2), tintedCabinMat, 0, 0, 0));
    // Paint-matched roof panel frame + dark satin carbon center roof insert
    const roofLen = Math.abs(0.24 - roofBackZ) + 0.1;
    const roofCenterZ = (0.24 + roofBackZ) * 0.5;
    trackUpper(addBox(bodyW * 0.84, 0.06, roofLen, 0, cY + 1.08, roofCenterZ, paintMat));
    trackUpper(addBox(bodyW * 0.68, 0.072, roofLen - 0.14, 0, cY + 1.09, roofCenterZ, carbonRoofMat));
    // Crisp black B-pillars + roof air scoop + WRC/EVO shark fin vortex generators
    for (const side of [-1, 1]) {
      trackUpper(addBox(0.034, 0.48, 0.095, side * (bodyW * 0.422), cY + 0.84, -0.22, darkPillarMat));
      // Subtle painted upper roof side rails
      trackUpper(addBox(0.075, 0.068, roofLen + 0.02, side * (bodyW * 0.4), cY + 1.085, roofCenterZ, paintMat));
    }
    trackUpper(addBox(0.28, 0.1, 0.44, 0, cY + 1.15, -0.1, carbonRoofMat));
    for (let k = -2; k <= 2; k++) {
      trackUpper(addBox(0.022, 0.056, 0.095, k * 0.24, cY + 1.14, roofBackZ + 0.06, darkPillarMat));
    }
    // Dual front windshield wipers sitting flush at bottom of glass
    for (const wx of [-0.28, 0.18]) {
      trackUpper(addBox(0.46, 0.02, 0.032, wx, cY + 0.66, 0.88, darkPillarMat, body, -0.35));
    }
  } else {
    // Low fighter-jet teardrop canopy now clearly proud above the low-slung hull!
    const canopyGeo = makeExtrudedProfile(
      [
        [-1.14, cY + 0.56],
        [0.88, cY + 0.56],
        [0.24, cY + 0.96],
        [-0.78, cY + 0.94],
      ],
      bodyW * 0.84,
      0.035,
      0.025,
      2,
    );
    trackUpper(addMesh(canopyGeo, tintedCabinMat, 0, 0, 0));
    // Sculpted satin carbon roof deck + center racing dorsal spine
    trackUpper(addBox(bodyW * 0.56, 0.065, 1.02, 0, cY + 0.97, -0.26, carbonRoofMat));
    for (const side of [-1, 1]) {
      // Painted sleek roof rails framing the fighter canopy
      trackUpper(addBox(0.08, 0.055, 1.04, side * (bodyW * 0.34), cY + 0.955, -0.26, paintMat));
      addBox(0.14, 0.28, 0.66, side * (bodyW * 0.5 + 0.03), cY + 0.42, -0.46, grilleMat);
    }
    // Rear mid-engine dark glass louvers
    for (let j = 0; j < 4; j++) {
      trackUpper(addBox(bodyW * 0.48, 0.03, 0.1, 0, cY + 0.72 - j * 0.03, -1.24 - j * 0.16, carbonRoofMat, body, 0.18));
    }
    if (isHyper) {
      trackUpper(addBox(0.045, 0.32, 1.12, 0, cY + 1.02, -1.16, carbonRoofMat));
      trackUpper(addBox(0.24, 0.13, 0.44, 0, cY + 1.04, 0.02, carbonRoofMat));
    }
  }

  // Aerodynamic carbon side wing mirrors with tiny amber LED turn signals
  const mirrorY = isHyper || isV10 ? cY + 0.64 : cY + 0.68;
  const mirrorZ = isHyper || isV10 ? 0.56 : 0.48;
  for (const side of [-1, 1]) {
    trackUpper(addBox(0.12, 0.045, 0.06, side * (bodyW * 0.48 + 0.05), mirrorY - 0.02, mirrorZ, darkPillarMat));
    trackUpper(addBox(0.2, 0.1, 0.13, side * (bodyW * 0.5 + 0.1), mirrorY + 0.02, mirrorZ - 0.02, carbonRoofMat));
    trackUpper(addBox(0.15, 0.018, 0.02, side * (bodyW * 0.5 + 0.11), mirrorY + 0.02, mirrorZ + 0.048, amberMat));
  }

  // Sculpted carbon front splitter + vertical aero canards + honeycomb intercooler grille + red tow hook
  addBox(bodyW + 0.14, 0.052, 0.46, 0, cY + 0.085, 2.04, matteCladMat);
  for (const side of [-1, 1]) {
    addBox(0.035, 0.14, 0.28, side * (bodyW * 0.5 + 0.07), cY + 0.15, 1.98, matteCladMat);
    addBox(0.18, 0.025, 0.22, side * (bodyW * 0.51), cY + 0.28, 1.9, matteCladMat);
  }
  addBox(bodyW * 0.56, 0.24, 0.12, 0, cY + 0.26, 2.08, grilleMat);
  addBox(0.065, 0.065, 0.18, 0.44, cY + 0.19, 2.13, redAccentMat);

  // Twin recessed projector LED headlights + razor DRL light blades
  for (const side of [-1, 1]) {
    addBox(isHyper ? 0.5 : 0.36, 0.085, 0.1, side * (bodyW * 0.33), cY + 0.42, 2.02, matteCladMat);
    addBox(isHyper ? 0.46 : 0.32, isHyper ? 0.045 : 0.08, 0.06, side * (bodyW * 0.33), cY + 0.42, 2.06, headLightMat);
    addBox(isHyper ? 0.48 : 0.36, 0.022, 0.06, side * (bodyW * 0.33), cY + 0.48, 2.06, drlMat);
  }

  // Quad rally fog light pod recessed cleanly inside matte housing on WRC GT & Group-B Coupe
  if (id === 'rally_gt' || isCoupe) {
    addBox(1.12, 0.16, 0.2, 0, cY + 0.62, 1.78, darkPillarMat);
    for (const fx of [-0.42, -0.14, 0.14, 0.42]) {
      addMesh(
        new THREE.CylinderGeometry(0.072, 0.082, 0.09, 16),
        darkPillarMat,
        fx,
        cY + 0.62,
        1.86,
        body,
        Math.PI / 2,
      );
      addMesh(
        new THREE.CylinderGeometry(0.058, 0.058, 0.04, 16),
        headLightMat,
        fx,
        cY + 0.62,
        1.895,
        body,
        Math.PI / 2,
      );
    }
  }

  // Smooth curved wheel-arch fender flares hugging all 4 tires
  for (const az of [1.32, -1.32]) {
    for (const side of [-1, 1]) {
      const archGeo = new THREE.TorusGeometry(0.455, 0.078, 10, 22, Math.PI * 1.06);
      archGeo.rotateY(Math.PI / 2);
      archGeo.scale(1.88, 1, 1);
      const arch = addMesh(archGeo, matteCladMat, side * (bodyW * 0.48), cY + 0.09, az);
      arch.castShadow = true;
    }
  }

  // Rear carbon diffuser with vertical aero fins + F1 rain light + full-width LED tail bar + license plate
  addBox(bodyW * 0.88, 0.18, 0.22, 0, cY + 0.16, -2.06, matteCladMat);
  for (const fx of [-0.62, -0.22, 0.22, 0.62]) {
    addBox(0.035, 0.2, 0.28, fx, cY + 0.15, -2.11, matteCladMat);
  }
  addBox(0.09, 0.07, 0.05, 0, cY + 0.18, -2.16, brakeLightMat);
  addBox(bodyW * 0.84, 0.065, 0.07, 0, cY + 0.56, -2.06, brakeLightMat);
  addBox(0.46, 0.13, 0.03, 0, cY + 0.38, -2.085, darkPillarMat);
  addBox(0.42, 0.1, 0.025, 0, cY + 0.38, -2.095, plateMat);

  // Swan-neck carbon GT wing with sculpted endplates
  const wingY = isHyper || isV10 ? cY + 0.96 : cY + 1.03;
  const wingW = bodyW + 0.16;
  addBox(wingW, 0.042, 0.34, 0, wingY, -1.94, matteCladMat, body, 0.14);
  for (const sx of [-0.48, 0.48]) {
    addBox(0.042, 0.4, 0.16, sx, wingY - 0.16, -1.89, matteCladMat);
  }
  for (const sx of [-wingW * 0.5, wingW * 0.5]) {
    addBox(0.032, 0.28, 0.4, sx, wingY, -1.94, redAccentMat);
  }

  // Side aero skirts & quad brushed titanium exhaust tips with darkened inner bores
  for (const side of [-1, 1]) {
    addBox(0.14, 0.08, 2.24, side * (bodyW * 0.5 + 0.02), cY + 0.11, 0, matteCladMat);
    for (const exOff of [0.48, 0.64]) {
      addMesh(
        new THREE.CylinderGeometry(0.052, 0.052, 0.26, 14),
        chromeMat,
        side * exOff,
        cY + 0.18,
        -2.16,
        body,
        Math.PI / 2,
      );
      addMesh(
        new THREE.CylinderGeometry(0.038, 0.038, 0.03, 12),
        boreMat,
        side * exOff,
        cY + 0.18,
        -2.285,
        body,
        Math.PI / 2,
      );
    }
  }
  // Hood cooling vents
  for (const side of [-1, 1]) {
    addBox(0.3, 0.03, 0.46, side * 0.36, cY + 0.59, 1.18, grilleMat);
  }
}
