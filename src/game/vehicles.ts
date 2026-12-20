import * as THREE from 'three';
import { VEHICLE_MAP, VehicleId, VehicleVisualMods } from './types';
import { ProceduralTextures } from './textures';
import { buildMotorcycleRig, buildSpeedRallyBody, getSoftGlowTexture } from './newVehicles';

export interface VehicleRig {
  root: THREE.Group;
  body: THREE.Group;
  cockpitGroup: THREE.Group;
  steeringWheel: THREE.Group;
  rpmNeedle: THREE.Object3D;
  speedNeedle: THREE.Object3D;
  wheels: THREE.Object3D[];
  frontSteerPivots: THREE.Object3D[];
  wheelPivots: THREE.Object3D[];
  driveshafts: THREE.Object3D[];
  paintMaterials: THREE.MeshPhysicalMaterial[];
  brakeLightMat: THREE.MeshStandardMaterial;
  shadowDisc: THREE.Mesh;
  cockpitOffset: THREE.Vector3;
  setColor: (hex: string) => void;
  setBraking: (braking: boolean) => void;
  setNitroActive: (active: boolean) => void;
  setHeadlightIntensity: (strength: number) => void;
  setInteriorMode: (inside: boolean) => void;
  applyVisualMods: (mods: VehicleVisualMods) => void;
  updateAnim: (
    wheelSpin: number,
    steerAngle: number,
    pitch: number,
    roll: number,
    rpm?: number,
    speedKmh?: number,
    landingImpact?: number,
  ) => void;
}

/**
 * Extrudes a 2D side-profile polygon `(z, y)` symmetrically along X.
 * Shape +X maps to vehicle +Z (FRONT), Shape +Y maps to vehicle +Y (UP).
 */
function makeExtrudedProfile(
  pts: [number, number][],
  width: number,
  bevelThickness = 0.08,
  bevelSize = 0.06,
  bevelSegments = 3,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i][0], pts[i][1]);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.05, width - bevelThickness * 2),
    bevelEnabled: bevelThickness > 0 && bevelSize > 0,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments: 8,
  });
  geo.translate(0, 0, -(Math.max(0.05, width - bevelThickness * 2)) / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Creates a smooth bent tube along control points */
function makeTube(
  pts: [number, number, number][],
  radius: number,
  mat: THREE.Material,
  tubularSegments = 16,
  radialSegments = 8,
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Genuine 3D helical coilover spring around vertical Y axis */
function makeCoilSpring(
  height: number,
  coilRadius: number,
  coils: number,
  wireRadius: number,
  mat: THREE.Material,
): THREE.Mesh {
  const pts: THREE.Vector3[] = [];
  const steps = Math.max(18, coils * 8);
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
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, steps, wireRadius, 6, false);
  return new THREE.Mesh(geo, mat);
}

/** Curved molded wheel arch / fender flare hugging a wheel */
function makeFenderArch(
  innerR: number,
  flareWidth: number,
  thickness: number,
  mat: THREE.Material,
): THREE.Mesh {
  const geo = new THREE.TorusGeometry(innerR, thickness, 7, 16, Math.PI * 1.04);
  geo.rotateY(Math.PI / 2);
  geo.scale(flareWidth / Math.max(0.05, thickness * 2), 1, 1);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Realistic contoured off-road wheel (LatheGeometry tire + 6-spoke alloy rim + lug nuts + drilled rotor) */
function makeWheel(
  radius: number,
  width: number,
  rimColor: number,
  heavyTread: boolean,
  side: -1 | 1 = 1,
  rimMatOut?: THREE.MeshStandardMaterial[],
): THREE.Group {
  const wheel = new THREE.Group();
  const halfW = width * 0.5;
  const rimR = radius * 0.57;

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x181b20,
    roughness: 0.9,
    metalness: 0.04,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: rimColor,
    roughness: 0.24,
    metalness: 0.88,
  });
  if (rimMatOut) rimMatOut.push(rimMat);
  const darkRimMat = new THREE.MeshStandardMaterial({
    color: 0x151920,
    roughness: 0.42,
    metalness: 0.72,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd1d8e0,
    roughness: 0.2,
    metalness: 0.95,
  });

  // Lathe tire cross-section rotated so tire rolls around local X axis
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(rimR, -halfW * 0.78),
    new THREE.Vector2(radius * 0.74, -halfW * 0.98), // bulged inner sidewall
    new THREE.Vector2(radius * 0.93, -halfW * 0.94), // shoulder curve
    new THREE.Vector2(radius * 0.99, -halfW * 0.72), // tread edge
    new THREE.Vector2(radius, 0), // rounded crown
    new THREE.Vector2(radius * 0.99, halfW * 0.72),
    new THREE.Vector2(radius * 0.93, halfW * 0.94), // outer shoulder
    new THREE.Vector2(radius * 0.74, halfW * 0.98), // bulged outer sidewall
    new THREE.Vector2(rimR, halfW * 0.78),
  ];
  const tireGeo = new THREE.LatheGeometry(profile, heavyTread ? 20 : 24);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  wheel.add(tire);

  // Molded tread lugs wrapping around outer crown & shoulder
  const lugCount = heavyTread ? 14 : 10;
  const lugW = heavyTread ? width * 0.42 : width * 0.34;
  const lugH = heavyTread ? 0.042 : 0.022;
  const lugD = (radius * 2 * Math.PI) / (lugCount * 2.1);
  const lugGeo = new THREE.BoxGeometry(lugW, lugH, lugD);
  for (let i = 0; i < lugCount; i++) {
    const a = (i / lugCount) * Math.PI * 2;
    const staggered = i % 2 === 0 ? 1 : -1;
    const lug = new THREE.Mesh(lugGeo, tireMat);
    lug.position.set(
      staggered * width * 0.21,
      Math.sin(a) * (radius - lugH * 0.28),
      Math.cos(a) * (radius - lugH * 0.28),
    );
    lug.rotation.x = -a + Math.PI / 2;
    wheel.add(lug);
  }

  // Deep-dish alloy barrel + beadlock outer ring
  const barrelGeo = new THREE.CylinderGeometry(rimR, rimR, width * 0.72, 20, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, darkRimMat);
  wheel.add(barrel);

  const lipGeo = new THREE.TorusGeometry(rimR * 0.98, width * 0.055, 8, 22);
  lipGeo.rotateY(Math.PI / 2);
  const outerLip = new THREE.Mesh(lipGeo, rimMat);
  outerLip.position.x = side * (halfW * 0.74);
  wheel.add(outerLip);

  // Inner backing disc so wheel never looks hollow from behind
  const backDiscGeo = new THREE.CylinderGeometry(rimR * 0.95, rimR * 0.95, width * 0.08, 18);
  backDiscGeo.rotateZ(Math.PI / 2);
  const backDisc = new THREE.Mesh(backDiscGeo, darkRimMat);
  backDisc.position.x = -side * (halfW * 0.24);
  wheel.add(backDisc);

  // Ventilated steel brake rotor disc + painted red caliper (visible through alloy spokes)
  const rotorGeo = new THREE.CylinderGeometry(radius * 0.46, radius * 0.46, width * 0.14, 20);
  rotorGeo.rotateZ(Math.PI / 2);
  const rotor = new THREE.Mesh(
    rotorGeo,
    new THREE.MeshStandardMaterial({ color: 0xaab6c4, roughness: 0.26, metalness: 0.94 }),
  );
  rotor.position.x = side * (halfW * 0.08);
  wheel.add(rotor);

  const cal = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.18, radius * 0.24, radius * 0.18),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.24, metalness: 0.65 }),
  );
  cal.position.set(side * (halfW * 0.18), radius * 0.16, -radius * 0.32);
  wheel.add(cal);

  // 6 sculpted angled alloy spokes + recessed center hub + 6 chrome lug nuts
  const spokeCount = 6;
  const spokeGeo = new THREE.BoxGeometry(width * 0.16, rimR * 0.88, rimR * 0.19);
  for (let i = 0; i < spokeCount; i++) {
    const a = (i / spokeCount) * Math.PI * 2;
    const sp = new THREE.Mesh(spokeGeo, rimMat);
    sp.position.set(
      side * (halfW * 0.56),
      Math.sin(a) * (rimR * 0.44),
      Math.cos(a) * (rimR * 0.44),
    );
    sp.rotation.x = -a + Math.PI / 2;
    wheel.add(sp);
  }

  const hubGeo = new THREE.CylinderGeometry(rimR * 0.3, rimR * 0.36, width * 0.26, 12);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, rimMat);
  hub.position.x = side * (halfW * 0.62);
  wheel.add(hub);

  const nutGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.04, 6);
  nutGeo.rotateZ(Math.PI / 2);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.26;
    const nut = new THREE.Mesh(nutGeo, chromeMat);
    nut.position.set(
      side * (halfW * 0.74),
      Math.sin(a) * (rimR * 0.23),
      Math.cos(a) * (rimR * 0.23),
    );
    wheel.add(nut);
  }

  // Subtle beadlock bolts on off-road tires
  if (heavyTread) {
    const boltGeo = new THREE.BoxGeometry(0.025, 0.022, 0.022);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const b = new THREE.Mesh(boltGeo, chromeMat);
      b.position.set(
        side * (halfW * 0.8),
        Math.sin(a) * (rimR * 0.98),
        Math.cos(a) * (rimR * 0.98),
      );
      wheel.add(b);
    }
  }

  return wheel;
}

export function buildVehicleRig(
  id: VehicleId,
  colorHex: string,
  textures: ProceduralTextures,
): VehicleRig {
  const spec = VEHICLE_MAP[id];
  if (spec.isBike) {
    return buildMotorcycleRig(id, colorHex, textures);
  }
  const st = spec.stats;

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Realistic automotive PBR materials with clearcoat & surface contrast
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(colorHex),
    roughness: 0.26,
    metalness: 0.42,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
  });
  const matteCladMat = new THREE.MeshStandardMaterial({
    color: 0x1a1f26,
    roughness: 0.84,
    metalness: 0.12,
  });
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x161a20,
    roughness: 0.68,
    metalness: 0.62,
  });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0xb2bdc9,
    roughness: 0.26,
    metalness: 0.9,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd8e0e8,
    roughness: 0.16,
    metalness: 0.96,
  });
  const exhaustMat = new THREE.MeshStandardMaterial({
    color: 0xb8a898, // slight heat-tinted stainless steel
    roughness: 0.3,
    metalness: 0.88,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f2233,
    roughness: 0.06,
    metalness: 0.18,
    clearcoat: 1.0,
    opacity: 0.84,
    transparent: true,
    depthWrite: false,
  });
  const headLightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e6,
    emissive: 0xffe4a8,
    emissiveIntensity: 2.3,
    roughness: 0.12,
  });
  const drlMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe0f2fe,
    emissiveIntensity: 1.6,
    roughness: 0.15,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0x7f1313,
    emissive: 0xef2323,
    emissiveIntensity: 0.9,
    roughness: 0.22,
  });
  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 1.45,
    roughness: 0.2,
  });
  const redAccentMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.42,
    metalness: 0.32,
  });
  const springMat = new THREE.MeshStandardMaterial({
    color:
      id === 'rally_x' || id === 'apex_buggy' || id === 'g_wagon'
        ? 0xef4444
        : 0xf59e0b,
    roughness: 0.32,
    metalness: 0.55,
  });

  const paintMaterials = [paintMat];
  const exteriorUpperMeshes: THREE.Object3D[] = [];
  const trackUpper = <T extends THREE.Object3D>(m: T): T => {
    exteriorUpperMeshes.push(m);
    return m;
  };

  const addMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    parent: THREE.Object3D = body,
    rx = 0,
    ry = 0,
    rz = 0,
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rx) m.rotation.x = rx;
    if (ry) m.rotation.y = ry;
    if (rz) m.rotation.z = rz;
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    parent: THREE.Object3D = body,
    rx = 0,
  ) => addMesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, parent, rx);

  const addRoundHeadlight = (x: number, y: number, z: number, r: number) => {
    const housing = addMesh(
      new THREE.CylinderGeometry(r * 1.18, r * 1.24, 0.14, 14),
      matteCladMat,
      x,
      y,
      z,
      body,
      Math.PI / 2,
    );
    const lens = addMesh(
      new THREE.CylinderGeometry(r, r * 0.9, 0.08, 14),
      headLightMat,
      x,
      y,
      z + 0.055,
      body,
      Math.PI / 2,
    );
    const halo = addMesh(new THREE.TorusGeometry(r * 1.03, r * 0.1, 6, 16), drlMat, x, y, z + 0.075);
    return [housing, lens, halo];
  };

  const addDoorHandle = (side: -1 | 1, x: number, y: number, z: number) => {
    addBox(0.05, 0.048, 0.22, side * x, y, z, matteCladMat);
    addBox(0.06, 0.032, 0.14, side * (x + 0.01), y, z, chromeMat);
  };

  const cY = st.clearance;
  const halfTrack = st.trackWidth / 2;
  const halfBase = st.wheelBase / 2;
  const heavyTread =
    id === 'hummer_h2' ||
    id === 'tundra_6x6' ||
    id === 'scout' ||
    id === 'desert_raptor' ||
    id === 'g_wagon';

  // Sculpted per-vehicle extruded bodies (rounded bevels, curved arches, real pillars, tubular racks!)
  if (id === 'scout') {
    // Classic rounded-bevel Land Cruiser / Defender expedition 4x4
    const lowerHullGeo = makeExtrudedProfile(
      [
        [-1.92, cY + 0.08],
        [1.76, cY + 0.08],
        [1.92, cY + 0.22],
        [1.88, cY + 0.56],
        [1.72, cY + 0.64], // sloped front nose
        [0.64, cY + 0.68], // long flat hood
        [-1.88, cY + 0.68],
        [-1.96, cY + 0.52],
      ],
      1.86,
      0.08,
      0.06,
      3,
    );
    addMesh(lowerHullGeo, paintMat, 0, 0, 0);

    // Sculpted raised hood dome
    const hoodGeo = makeExtrudedProfile(
      [
        [0.68, cY + 0.67],
        [1.68, cY + 0.63],
        [1.74, cY + 0.66],
        [0.72, cY + 0.74],
      ],
      1.18,
      0.05,
      0.04,
      2,
    );
    addMesh(hoodGeo, paintMat, 0, 0, 0);

    // Upper sculpted cabin with beveled roof (tracked in upper group for cockpit camera)
    const cabGeo = makeExtrudedProfile(
      [
        [-1.76, cY + 0.64],
        [0.72, cY + 0.64],
        [0.44, cY + 1.28], // raked windshield pillar line
        [-1.62, cY + 1.28],
        [-1.78, cY + 1.18],
      ],
      1.72,
      0.07,
      0.05,
      3,
    );
    trackUpper(addMesh(cabGeo, paintMat, 0, 0, 0));

    // Recessed dark glass windows wrapped around the tapered cabin
    trackUpper(addBox(1.52, 0.48, 0.06, 0, cY + 0.96, 0.61, glassMat, body, -0.4));
    trackUpper(addBox(1.48, 0.42, 0.06, 0, cY + 0.96, -1.72, glassMat, body, 0.14));
    trackUpper(addBox(1.75, 0.42, 1.98, 0, cY + 0.96, -0.58, glassMat));

    // Real exterior A/B/C pillars framing the windows cleanly
    for (const side of [-1, 1]) {
      trackUpper(addBox(0.08, 0.68, 0.09, side * 0.85, cY + 0.97, 0.56, matteCladMat, body, -0.4));
      trackUpper(addBox(0.07, 0.58, 0.09, side * 0.86, cY + 0.96, -0.22, matteCladMat));
      trackUpper(addBox(0.07, 0.58, 0.12, side * 0.86, cY + 0.96, -1.05, matteCladMat));
      // Curved wheel-well fender flares
      const fArch = makeFenderArch(st.wheelRadius + 0.13, 0.24, 0.09, matteCladMat);
      fArch.position.set(side * (halfTrack - 0.02), st.wheelRadius + 0.04, halfBase);
      body.add(fArch);
      const rArch = makeFenderArch(st.wheelRadius + 0.13, 0.24, 0.09, matteCladMat);
      rArch.position.set(side * (halfTrack - 0.02), st.wheelRadius + 0.04, -halfBase);
      body.add(rArch);
      addDoorHandle(side as -1 | 1, 0.94, cY + 0.56, 0.02);
      addDoorHandle(side as -1 | 1, 0.94, cY + 0.56, -0.82);
    }

    // Recessed front grille + round projector headlights + LED halos + amber corners
    addBox(1.18, 0.34, 0.12, 0, cY + 0.39, 1.9, matteCladMat);
    for (let g = 0; g < 3; g++) {
      addBox(1.06, 0.036, 0.06, 0, cY + 0.28 + g * 0.1, 1.96, chromeMat);
    }
    addRoundHeadlight(0.68, cY + 0.42, 1.88, 0.125);
    addRoundHeadlight(-0.68, cY + 0.42, 1.88, 0.125);
    addBox(0.11, 0.1, 0.06, 0.84, cY + 0.42, 1.9, amberMat);
    addBox(0.11, 0.1, 0.06, -0.84, cY + 0.42, 1.9, amberMat);

    // Sculpted steel front bumper + tubular bullbar + winch drum + red recovery tow hooks
    addBox(1.94, 0.2, 0.24, 0, cY + 0.14, 1.98, matteCladMat);
    addBox(0.46, 0.14, 0.16, 0, cY + 0.24, 2.02, alloyMat); // winch drum
    body.add(
      makeTube(
        [
          [-0.48, cY + 0.18, 2.04],
          [-0.4, cY + 0.62, 2.12],
          [0, cY + 0.66, 2.14],
          [0.4, cY + 0.62, 2.12],
          [0.48, cY + 0.18, 2.04],
        ],
        0.042,
        matteCladMat,
        18,
      ),
    );
    for (const side of [-1, 1]) {
      addBox(0.08, 0.12, 0.12, side * 0.46, cY + 0.1, 2.12, redAccentMat); // tow hook
      addBox(0.24, 0.34, 0.09, side * 0.72, cY + 0.42, -1.97, brakeLightMat); // tail light
    }
    addBox(1.94, 0.2, 0.22, 0, cY + 0.14, -1.98, matteCladMat);

    // Rear-mounted full-size spare wheel on tailgate (alloy spokes facing cleanly outward!)
    const spareTail = makeWheel(st.wheelRadius * 0.9, 0.28, 0xc4d0dc, true, 1);
    spareTail.rotation.y = Math.PI / 2;
    spareTail.position.set(0.14, cY + 0.68, -2.08);
    body.add(spareTail);
    trackUpper(
      makeTube(
        [
          [0.95, cY + 0.56, 1.15],
          [0.95, cY + 0.72, 0.68],
          [0.94, cY + 1.24, 0.44],
        ],
        0.048,
        matteCladMat,
        12,
      ),
    );

    // Tubular expedition roof rack + cargo case + 3 jerry cans + 4 round amber rally lamps
    for (const side of [-1, 1]) {
      trackUpper(
        makeTube(
          [
            [side * 0.76, cY + 1.38, -1.55],
            [side * 0.76, cY + 1.38, 0.36],
            [side * 0.76, cY + 1.5, 0.36],
            [side * 0.76, cY + 1.5, -1.55],
            [side * 0.76, cY + 1.38, -1.55],
          ],
          0.028,
          alloyMat,
          16,
        ),
      );
    }
    trackUpper(addBox(1.52, 0.04, 1.88, 0, cY + 1.38, -0.6, matteCladMat));
    trackUpper(addBox(0.62, 0.24, 0.72, 0.32, cY + 1.52, -0.18, matteCladMat));
    for (let j = -1; j <= 1; j++) {
      trackUpper(
        addBox(0.22, 0.34, 0.34, j * 0.3, cY + 1.56, -1.04, j === 0 ? redAccentMat : matteCladMat),
      );
    }
    for (let l = -1.5; l <= 1.5; l += 1) {
      trackUpper(
        addMesh(
          new THREE.CylinderGeometry(0.085, 0.09, 0.1, 10),
          amberMat,
          l * 0.36,
          cY + 1.48,
          0.4,
          body,
          Math.PI / 2,
        ),
      );
    }
  } else if (id === 'rally_x') {
    // Sleek Dakar / WRC widebody Rally Crossover (curved aero silhouette!)
    const hullGeo = makeExtrudedProfile(
      [
        [-1.96, cY + 0.06],
        [1.92, cY + 0.06],
        [2.02, cY + 0.18],
        [1.94, cY + 0.44], // sculpted aero bumper
        [1.64, cY + 0.54], // low tapered nose
        [0.72, cY + 0.64], // aggressive hood rake
        [-1.84, cY + 0.66],
        [-2.02, cY + 0.46],
      ],
      1.96,
      0.09,
      0.07,
      3,
    );
    addMesh(hullGeo, paintMat, 0, 0, 0);

    // Swept aerodynamic fastback cabin
    const cabGeo = makeExtrudedProfile(
      [
        [-1.78, cY + 0.62],
        [0.82, cY + 0.6],
        [0.24, cY + 1.16], // steeply raked rally windshield
        [-1.28, cY + 1.18],
        [-1.82, cY + 0.92], // fastback rear hatch
      ],
      1.78,
      0.09,
      0.06,
      3,
    );
    trackUpper(addMesh(cabGeo, paintMat, 0, 0, 0));

    // Recessed rally glass panes
    trackUpper(addBox(1.56, 0.48, 0.06, 0, cY + 0.91, 0.56, glassMat, body, -0.78));
    trackUpper(addBox(1.52, 0.36, 0.06, 0, cY + 0.92, -1.56, glassMat, body, 0.66));
    trackUpper(addBox(1.81, 0.34, 1.85, 0, cY + 0.89, -0.5, glassMat));

    // Widebody rounded fender flares + racing side livery decals + door handles
    const decalMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.rallyDecal,
      roughness: 0.28,
      metalness: 0.14,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    for (const side of [-1, 1]) {
      const fArch = makeFenderArch(st.wheelRadius + 0.11, 0.28, 0.09, paintMat);
      fArch.position.set(side * (halfTrack - 0.02), st.wheelRadius + 0.04, halfBase);
      body.add(fArch);
      const rArch = makeFenderArch(st.wheelRadius + 0.11, 0.28, 0.09, paintMat);
      rArch.position.set(side * (halfTrack - 0.02), st.wheelRadius + 0.04, -halfBase);
      body.add(rArch);
      // Side racing number graphic panel
      const d = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 0.36), decalMat);
      d.position.set(side * 0.995, cY + 0.36, -0.05);
      d.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      body.add(d);
      // Iconic red rally mud flaps
      addBox(0.36, 0.28, 0.04, side * (halfTrack - 0.02), cY - 0.04, -halfBase - st.wheelRadius - 0.14, redAccentMat);
      addDoorHandle(side as -1 | 1, 0.98, cY + 0.52, -0.08);
    }

    // Carbon hood scoop, splitter, aggressive trapezoidal grille, LED bar + twin fog lights
    addBox(0.84, 0.1, 0.62, 0, cY + 0.64, 1.18, matteCladMat, body, 0.1);
    addBox(1.94, 0.08, 0.36, 0, cY + 0.06, 2.02, matteCladMat); // aero splitter
    addBox(1.22, 0.28, 0.1, 0, cY + 0.28, 1.98, matteCladMat);
    addBox(0.96, 0.06, 0.06, 0, cY + 0.32, 2.03, chromeMat);
    // Sleek angled rally headlights + bumper round fog lamps
    for (const side of [-1, 1]) {
      addBox(0.42, 0.1, 0.08, side * 0.66, cY + 0.42, 1.94, headLightMat, body, 0.12);
      addBox(0.44, 0.04, 0.09, side * 0.66, cY + 0.48, 1.93, drlMat);
      addRoundHeadlight(side * 0.58, cY + 0.2, 1.98, 0.075);
      addBox(0.48, 0.1, 0.08, side * 0.62, cY + 0.46, -1.98, brakeLightMat);
    }
    // WRC twin-plane carbon rear wing + endplates
    addBox(1.98, 0.06, 0.42, 0, cY + 1.24, -1.68, matteCladMat, body, 0.12);
    addBox(1.94, 0.05, 0.26, 0, cY + 1.08, -1.72, paintMat);
    for (const side of [-1, 1]) {
      addBox(0.08, 0.46, 0.36, side * 0.99, cY + 1.12, -1.68, paintMat);
      addBox(0.08, 0.44, 0.22, side * 0.62, cY + 1.0, -1.66, matteCladMat);
    }
    // Roof air intake scoop & rally snorkel
    trackUpper(addBox(0.38, 0.13, 0.48, 0, cY + 1.21, 0.02, matteCladMat));
    trackUpper(
      makeTube(
        [
          [0.98, cY + 0.52, 1.1],
          [0.98, cY + 0.72, 0.66],
          [0.86, cY + 1.12, 0.25],
        ],
        0.045,
        matteCladMat,
        12,
      ),
    );
  } else if (id === 'hummer_h2') {
    // Muscular Chamfered Hummer H2 SUT pickup
    const hullGeo = makeExtrudedProfile(
      [
        [-2.24, cY + 0.1],
        [2.08, cY + 0.1],
        [2.24, cY + 0.24],
        [2.18, cY + 0.68],
        [2.0, cY + 0.74],
        [0.98, cY + 0.78], // flat sculpted armored hood
        [-0.78, cY + 0.78],
        [-0.86, cY + 0.74],
        [-2.22, cY + 0.72],
        [-2.28, cY + 0.52],
      ],
      2.12,
      0.08,
      0.06,
      3,
    );
    addMesh(hullGeo, paintMat, 0, 0, 0);

    // Armored beveled crew cab
    const cabGeo = makeExtrudedProfile(
      [
        [-0.76, cY + 0.74],
        [1.18, cY + 0.74],
        [0.94, cY + 1.38],
        [-0.64, cY + 1.38],
      ],
      2.02,
      0.08,
      0.05,
      3,
    );
    trackUpper(addMesh(cabGeo, paintMat, 0, 0, 0));

    // Dark ribbed pickup cargo bed interior + rear spare tire + tubular sport bar
    addBox(1.86, 0.18, 1.34, 0, cY + 0.68, -1.5, matteCladMat);
    for (let r = -3; r <= 3; r++) {
      addBox(0.06, 0.04, 1.26, r * 0.24, cY + 0.78, -1.5, chassisMat);
    }
    const bedSpare = makeWheel(st.wheelRadius * 0.85, 0.28, 0x3b4450, true, 1);
    bedSpare.rotation.set(0.32, 0, Math.PI / 2);
    bedSpare.position.set(0, cY + 0.96, -1.62);
    body.add(bedSpare);
    for (const side of [-1, 1]) {
      body.add(
        makeTube(
          [
            [side * 0.88, cY + 0.78, -0.78],
            [side * 0.84, cY + 1.34, -0.84],
            [side * 0.88, cY + 0.78, -1.52],
          ],
          0.046,
          matteCladMat,
          12,
        ),
      );
      const fArch = makeFenderArch(st.wheelRadius + 0.14, 0.3, 0.11, matteCladMat);
      fArch.position.set(side * (halfTrack - 0.02), st.wheelRadius + 0.04, halfBase);
      body.add(fArch);
      const rArch = makeFenderArch(st.wheelRadius + 0.14, 0.3, 0.11, matteCladMat);
      rArch.position.set(side * (halfTrack - 0.02), st.wheelRadius + 0.04, -halfBase);
      body.add(rArch);
      addDoorHandle(side as -1 | 1, 1.06, cY + 0.64, 0.56);
      addDoorHandle(side as -1 | 1, 1.06, cY + 0.64, -0.22);
    }

    // Recessed crew-cab glass panes + upright A/B pillars
    trackUpper(addBox(1.82, 0.48, 0.06, 0, cY + 1.06, 1.06, glassMat, body, -0.34));
    trackUpper(addBox(1.8, 0.42, 0.06, 0, cY + 1.06, -0.72, glassMat));
    trackUpper(addBox(2.05, 0.42, 1.48, 0, cY + 1.06, 0.18, glassMat));
    for (const side of [-1, 1]) {
      trackUpper(addBox(0.08, 0.62, 0.1, side * 1.0, cY + 1.06, 0.22, matteCladMat));
    }

    // Iconic 7-slot chrome Hummer grille + recessed projector headlights
    addBox(1.56, 0.38, 0.12, 0, cY + 0.48, 2.2, chromeMat);
    for (let s = -3; s <= 3; s++) {
      addBox(0.11, 0.28, 0.08, s * 0.19, cY + 0.48, 2.24, matteCladMat);
    }
    addRoundHeadlight(0.84, cY + 0.48, 2.2, 0.135);
    addRoundHeadlight(-0.84, cY + 0.48, 2.2, 0.135);
    addBox(2.2, 0.24, 0.3, 0, cY + 0.16, 2.28, matteCladMat);
    addBox(2.2, 0.22, 0.26, 0, cY + 0.16, -2.28, matteCladMat);
    for (const side of [-1, 1]) {
      addBox(0.12, 0.14, 0.14, side * 0.56, cY + 0.12, 2.4, redAccentMat);
      addBox(0.24, 0.42, 0.1, side * 0.94, cY + 0.52, -2.26, brakeLightMat);
    }
    // Signature 5-round roof light bar on tubular mount
    trackUpper(
      makeTube(
        [
          [-0.9, cY + 1.38, 0.86],
          [-0.86, cY + 1.54, 0.88],
          [0.86, cY + 1.54, 0.88],
          [0.9, cY + 1.38, 0.86],
        ],
        0.032,
        matteCladMat,
        14,
      ),
    );
    for (let i = -2; i <= 2; i++) {
      trackUpper(
        addMesh(
          new THREE.CylinderGeometry(0.1, 0.11, 0.12, 12),
          matteCladMat,
          i * 0.34,
          cY + 1.56,
          0.92,
          body,
          Math.PI / 2,
        ),
      );
      trackUpper(
        addMesh(
          new THREE.CylinderGeometry(0.085, 0.085, 0.05, 12),
          headLightMat,
          i * 0.34,
          cY + 1.56,
          0.98,
          body,
          Math.PI / 2,
        ),
      );
    }
  } else if (id === 'tundra_6x6') {
    // Heavy beveled Arctic/Desert 6x6 Expedition Monster Truck
    addBox(2.08, 0.34, 5.2, 0, cY + 0.22, 0, chassisMat); // deep box-section chassis base

    // Sculpted beveled forward cab
    const cabGeo = makeExtrudedProfile(
      [
        [0.62, cY + 0.34],
        [2.52, cY + 0.34],
        [2.64, cY + 0.56],
        [2.56, cY + 0.96],
        [2.26, cY + 1.66], // sloped armored windshield
        [0.68, cY + 1.7],
        [0.58, cY + 1.52],
      ],
      2.18,
      0.09,
      0.07,
      3,
    );
    trackUpper(addMesh(cabGeo, paintMat, 0, 0, 0));

    // Curved cab windshield + side glass
    trackUpper(addBox(1.94, 0.52, 0.07, 0, cY + 1.28, 2.41, glassMat, body, -0.4));
    trackUpper(addBox(2.22, 0.44, 1.32, 0, cY + 1.26, 1.54, glassMat));

    // Chamfered overland expedition camper module with recessed side lockers & roof solar panels
    const camperMat = new THREE.MeshStandardMaterial({
      color: 0x38433d,
      roughness: 0.72,
      metalness: 0.2,
    });
    const camperGeo = makeExtrudedProfile(
      [
        [-2.58, cY + 0.44],
        [0.44, cY + 0.44],
        [0.44, cY + 1.82],
        [0.24, cY + 1.98], // aero front chamfer
        [-2.38, cY + 1.98],
        [-2.58, cY + 1.8],
      ],
      2.24,
      0.08,
      0.06,
      2,
    );
    addMesh(camperGeo, camperMat, 0, 0, 0);
    // Painted expedition lower skirt + recessed aluminum equipment lockers
    for (const side of [-1, 1]) {
      addBox(0.08, 0.34, 2.94, side * 1.13, cY + 0.62, -1.06, paintMat);
      addBox(0.06, 0.62, 0.85, side * 1.14, cY + 1.26, -0.48, alloyMat);
      addBox(0.06, 0.62, 0.85, side * 1.14, cY + 1.26, -1.62, alloyMat);
      // 3 arched heavy-duty flares per side (6x6!)
      for (const az of [halfBase, -0.68, -halfBase]) {
        const arch = makeFenderArch(st.wheelRadius + 0.14, 0.34, 0.11, matteCladMat);
        arch.position.set(side * (halfTrack - 0.02), st.wheelRadius + 0.04, az);
        body.add(arch);
      }
      // Twin tall vertical chrome smokestack exhausts behind cab
      body.add(
        makeTube(
          [
            [side * 1.14, cY + 0.46, 0.56],
            [side * 1.14, cY + 1.95, 0.56],
            [side * 1.22, cY + 2.16, 0.44],
          ],
          0.072,
          chromeMat,
          12,
        ),
      );
    }
    // Solar panels on camper roof
    const solarMat = new THREE.MeshStandardMaterial({
      color: 0x102840,
      roughness: 0.18,
      metalness: 0.8,
    });
    addBox(1.72, 0.06, 0.92, 0, cY + 2.02, -0.5, solarMat);
    addBox(1.72, 0.06, 0.92, 0, cY + 2.02, -1.62, solarMat);

    // Massive tubular bullbar + amber roof beacon bar + round armored lamps
    addBox(2.28, 0.32, 0.38, 0, cY + 0.34, 2.66, matteCladMat);
    body.add(
      makeTube(
        [
          [-0.95, cY + 0.4, 2.74],
          [-0.78, cY + 0.98, 2.82],
          [0.78, cY + 0.98, 2.82],
          [0.95, cY + 0.4, 2.74],
        ],
        0.052,
        alloyMat,
        16,
      ),
    );
    addRoundHeadlight(0.84, cY + 0.64, 2.58, 0.14);
    addRoundHeadlight(-0.84, cY + 0.64, 2.58, 0.14);
    trackUpper(addBox(1.24, 0.14, 0.2, 0, cY + 1.78, 1.88, amberMat));
    for (const side of [-1, 1]) {
      addBox(0.32, 0.22, 0.1, side * 0.86, cY + 0.52, -2.6, brakeLightMat);
    }
  } else if (id === 'desert_raptor') {
    // Wide-Body Baja Ford Raptor / TRX Pre-Runner Pickup
    const hullGeo = makeExtrudedProfile(
      [
        [-2.38, cY + 0.1],
        [2.08, cY + 0.1],
        [2.32, cY + 0.26],
        [2.28, cY + 0.64],
        [2.06, cY + 0.72],
        [0.98, cY + 0.77], // tall sculpted power-dome hood
        [-0.72, cY + 0.77],
        [-0.8, cY + 0.72],
        [-2.34, cY + 0.71],
        [-2.42, cY + 0.5],
      ],
      2.06,
      0.09,
      0.06,
      3,
    );
    addMesh(hullGeo, paintMat, 0, 0, 0);

    // Sculpted power-dome hood bulge & heat-extractor hood vents
    const hoodDomeGeo = makeExtrudedProfile(
      [
        [1.06, cY + 0.74],
        [2.02, cY + 0.71],
        [2.12, cY + 0.75],
        [1.92, cY + 0.82],
        [1.08, cY + 0.84],
      ],
      1.02,
      0.05,
      0.04,
      2,
    );
    addMesh(hoodDomeGeo, paintMat, 0, 0, 0);
    addBox(0.56, 0.045, 0.34, 0, cY + 0.83, 1.56, matteCladMat, body, -0.05);
    for (const side of [-1, 1]) {
      addBox(0.24, 0.04, 0.36, side * 0.62, cY + 0.77, 1.44, matteCladMat, body, -0.04);
    }

    // Beveled wide crew cab (tracked for interior cockpit mode)
    const cabGeo = makeExtrudedProfile(
      [
        [-0.68, cY + 0.74],
        [1.08, cY + 0.74],
        [0.72, cY + 1.38],
        [-0.6, cY + 1.38],
      ],
      1.92,
      0.08,
      0.05,
      3,
    );
    trackUpper(addMesh(cabGeo, paintMat, 0, 0, 0));

    // Recessed tinted cabin glazing + window trim (flush outside beveled cab hull)
    trackUpper(addBox(1.66, 0.48, 0.07, 0, cY + 1.09, 0.975, glassMat, body, -0.51)); // windshield
    trackUpper(addBox(1.62, 0.38, 0.07, 0, cY + 1.08, -0.71, glassMat)); // rear cab window
    for (const side of [-1, 1]) {
      trackUpper(addBox(0.06, 0.38, 1.08, side * 0.98, cY + 1.08, 0.06, glassMat));
      trackUpper(addBox(0.075, 0.42, 0.09, side * 0.985, cY + 1.08, 0.08, matteCladMat)); // B-pillar
      // Wing mirrors & door handles
      addBox(0.2, 0.14, 0.12, side * 1.12, cY + 0.92, 0.64, matteCladMat);
      addDoorHandle(side as -1 | 1, 1.04, cY + 0.64, 0.32);
      addDoorHandle(side as -1 | 1, 1.04, cY + 0.64, -0.36);
      // Lower matte rocker cladding + tubular side step / rock slider
      addBox(0.06, 0.14, 1.66, side * 1.04, cY + 0.22, 0.02, matteCladMat);
      body.add(
        makeTube(
          [
            [side * 1.08, cY + 0.14, 0.78],
            [side * 1.11, cY + 0.14, 0.0],
            [side * 1.08, cY + 0.14, -0.78],
          ],
          0.044,
          chassisMat,
          12,
        ),
      );
      // Wide molded Baja fender arches hugging all 4 wheel wells
      const fArch = makeFenderArch(st.wheelRadius + 0.14, 0.32, 0.09, matteCladMat);
      fArch.position.set(side * (halfTrack - 0.03), st.wheelRadius + 0.06, halfBase);
      body.add(fArch);
      const rArch = makeFenderArch(st.wheelRadius + 0.14, 0.32, 0.09, matteCladMat);
      rArch.position.set(side * (halfTrack - 0.03), st.wheelRadius + 0.06, -halfBase);
      body.add(rArch);
    }

    // Signature recessed Raptor mesh grille + 3 glowing amber marker lights + C-clamp LEDs (proud of beveled nose z≈2.34)
    addBox(1.56, 0.38, 0.12, 0, cY + 0.49, 2.34, matteCladMat);
    addBox(1.48, 0.095, 0.06, 0, cY + 0.5, 2.41, chassisMat); // horizontal center crossbar
    for (const ax of [-0.28, 0, 0.28]) {
      addBox(0.15, 0.058, 0.06, ax, cY + 0.62, 2.42, amberMat);
    }
    for (const side of [-1, 1]) {
      // C-clamp LED headlight + projector pod
      addBox(0.24, 0.18, 0.1, side * 0.84, cY + 0.49, 2.36, headLightMat);
      addBox(0.32, 0.045, 0.08, side * 0.84, cY + 0.6, 2.39, drlMat);
      addBox(0.32, 0.045, 0.08, side * 0.84, cY + 0.38, 2.39, drlMat);
      addBox(0.05, 0.25, 0.08, side * 0.98, cY + 0.49, 2.39, drlMat);
      // Red front recovery tow hooks
      addBox(0.09, 0.07, 0.18, side * 0.52, cY + 0.22, 2.46, redAccentMat);
    }

    // Tubular pre-runner front bumper + brushed aluminum bash skid plate (leaves amber lights unobstructed)
    body.add(
      makeTube(
        [
          [-0.98, cY + 0.29, 2.42],
          [-0.58, cY + 0.27, 2.58],
          [0.58, cY + 0.27, 2.58],
          [0.98, cY + 0.29, 2.42],
        ],
        0.055,
        chassisMat,
        16,
      ),
    );
    body.add(
      makeTube(
        [
          [-0.48, cY + 0.27, 2.56],
          [-0.36, cY + 0.45, 2.58],
          [0.36, cY + 0.45, 2.58],
          [0.48, cY + 0.27, 2.56],
        ],
        0.04,
        chassisMat,
        14,
      ),
    );
    addBox(1.22, 0.26, 0.14, 0, cY + 0.18, 2.32, alloyMat, body, 0.48);

    // Open ribbed Baja bed + chase rack + roof light bar + dual angled spare tires
    addBox(1.86, 0.14, 1.56, 0, cY + 0.65, -1.56, matteCladMat);
    for (let r = -3; r <= 3; r++) {
      addBox(0.055, 0.04, 1.48, r * 0.24, cY + 0.74, -1.56, chassisMat);
    }
    for (const side of [-1, 1]) {
      // Baja chase rack side arches + rear diagonal stays
      body.add(
        trackUpper(
          makeTube(
            [
              [side * 0.88, cY + 0.74, -0.78],
              [side * 0.84, cY + 1.36, -0.9],
              [side * 0.86, cY + 0.74, -2.14],
            ],
            0.048,
            chassisMat,
            14,
          ),
        ),
      );
      // Angled dual spare Baja wheels strapped inside the bed
      const spare = makeWheel(st.wheelRadius * 0.82, 0.28, 0x525b66, true, side as -1 | 1);
      spare.rotation.set(0.52, 0, Math.PI / 2);
      spare.position.set(side * 0.42, cY + 0.96, -1.68);
      body.add(spare);
      // Tailgate vertical LED taillights + rear bumper tow points
      addBox(0.14, 0.34, 0.1, side * 0.94, cY + 0.54, -2.44, brakeLightMat);
      addBox(0.09, 0.06, 0.16, side * 0.5, cY + 0.24, -2.54, redAccentMat);
    }
    trackUpper(addBox(1.72, 0.075, 0.08, 0, cY + 1.36, -0.9, chassisMat));
    trackUpper(addBox(1.36, 0.09, 0.11, 0, cY + 1.44, 0.58, headLightMat)); // roof LED visor bar
    trackUpper(addBox(1.16, 0.08, 0.1, 0, cY + 1.44, -0.9, amberMat)); // rear chase amber dust bar
    body.add(
      makeTube(
        [
          [-1.0, cY + 0.28, -2.48],
          [-0.58, cY + 0.26, -2.58],
          [0.58, cY + 0.26, -2.58],
          [1.0, cY + 0.28, -2.48],
        ],
        0.052,
        chassisMat,
        14,
      ),
    );
  } else if (id === 'g_wagon') {
    // Luxury Portal-Axle Mercedes-AMG G63 SUV
    const hullGeo = makeExtrudedProfile(
      [
        [-2.12, cY + 0.12],
        [1.96, cY + 0.12],
        [2.08, cY + 0.26],
        [2.06, cY + 0.72],
        [1.94, cY + 0.79], // iconic flat upright hood edge
        [0.82, cY + 0.81],
        [-2.08, cY + 0.81],
        [-2.14, cY + 0.64],
      ],
      1.96,
      0.07,
      0.05,
      3,
    );
    addMesh(hullGeo, paintMat, 0, 0, 0);

    // Tall beveled iconic full-length G-Class greenhouse cabin (tracked for cockpit view)
    const cabGeo = makeExtrudedProfile(
      [
        [-2.02, cY + 0.78],
        [0.92, cY + 0.78],
        [0.72, cY + 1.5],
        [-1.92, cY + 1.5],
      ],
      1.86,
      0.06,
      0.04,
      3,
    );
    trackUpper(addMesh(cabGeo, paintMat, 0, 0, 0));

    // Signature front fender top turn-signal blinker pods
    for (const side of [-1, 1]) {
      addBox(0.11, 0.085, 0.22, side * 0.85, cY + 0.83, 1.72, matteCladMat);
      addBox(0.08, 0.048, 0.12, side * 0.85, cY + 0.855, 1.79, amberMat);
    }

    // Panamericana vertical chrome slat grille + center badge ring + round LED halos
    addBox(1.22, 0.34, 0.1, 0, cY + 0.54, 2.05, matteCladMat);
    for (let s = -5; s <= 5; s++) {
      addBox(0.028, 0.31, 0.05, s * 0.1, cY + 0.54, 2.1, chromeMat);
    }
    const badgeRing = addMesh(new THREE.TorusGeometry(0.1, 0.018, 6, 18), chromeMat, 0, cY + 0.54, 2.13);
    addMesh(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 16), matteCladMat, 0, cY + 0.54, 2.12, body, Math.PI / 2);
    void badgeRing;
    addRoundHeadlight(0.76, cY + 0.55, 2.05, 0.145);
    addRoundHeadlight(-0.76, cY + 0.55, 2.05, 0.145);

    // Compact squared chrome brush guard leaving round headlights unobstructed
    addBox(0.98, 0.045, 0.045, 0, cY + 0.72, 2.18, chromeMat);
    for (const side of [-1, 1]) {
      addBox(0.052, 0.44, 0.052, side * 0.49, cY + 0.5, 2.18, chromeMat);
    }
    addBox(1.94, 0.2, 0.2, 0, cY + 0.26, 2.08, matteCladMat);
    addBox(1.1, 0.16, 0.08, 0, cY + 0.16, 2.13, alloyMat, body, 0.35); // brushed skid plate

    // Side glazing, chrome rubbing strip, exposed hinges, running boards & AMG side-exit twin exhausts
    trackUpper(addBox(1.66, 0.5, 0.06, 0, cY + 1.15, 0.83, glassMat, body, -0.27)); // upright windshield
    trackUpper(addBox(1.56, 0.44, 0.06, 0, cY + 1.15, -1.99, glassMat)); // rear window
    for (const side of [-1, 1]) {
      // Split front/rear/cargo side windows + black pillars
      trackUpper(addBox(0.05, 0.46, 0.82, side * 0.93, cY + 1.15, 0.22, glassMat));
      trackUpper(addBox(0.05, 0.46, 0.68, side * 0.93, cY + 1.15, -0.62, glassMat));
      trackUpper(addBox(0.05, 0.46, 0.72, side * 0.93, cY + 1.15, -1.42, glassMat));
      trackUpper(addBox(0.07, 0.5, 0.08, side * 0.94, cY + 1.15, -0.22, matteCladMat));
      trackUpper(addBox(0.07, 0.5, 0.08, side * 0.94, cY + 1.15, -1.0, matteCladMat));
      // Iconic horizontal protective rubbing strip + chrome door hinges
      addBox(0.04, 0.055, 3.65, side * 0.985, cY + 0.64, -0.04, chromeMat);
      for (const hz of [0.58, -0.22]) {
        addBox(0.06, 0.055, 0.09, side * 0.98, cY + 0.74, hz, chromeMat);
        addBox(0.06, 0.055, 0.09, side * 0.98, cY + 0.46, hz, chromeMat);
      }
      addDoorHandle(side as -1 | 1, 0.97, cY + 0.58, -0.04);
      addDoorHandle(side as -1 | 1, 0.97, cY + 0.58, -0.84);
      // Square-edged wing mirrors
      addBox(0.18, 0.14, 0.12, side * 1.04, cY + 0.96, 0.62, matteCladMat);
      // Running board + iconic twin side-exit AMG chrome exhaust pipes ahead of rear wheel!
      addBox(0.22, 0.055, 1.56, side * 1.02, cY + 0.18, -0.08, alloyMat);
      for (const ez of [-0.74, -0.9]) {
        const pipe = addMesh(
          new THREE.CylinderGeometry(0.042, 0.042, 0.24, 12),
          chromeMat,
          side * 1.04,
          cY + 0.15,
          ez,
          body,
          0,
          0,
          Math.PI / 2,
        );
        const bore = addMesh(
          new THREE.CylinderGeometry(0.032, 0.032, 0.06, 10),
          chassisMat,
          side * 1.15,
          cY + 0.15,
          ez,
          body,
          0,
          0,
          Math.PI / 2,
        );
        void pipe;
        void bore;
      }
      // Wide curved carbon-matte wheel arches
      const fArch = makeFenderArch(st.wheelRadius + 0.14, 0.3, 0.09, matteCladMat);
      fArch.position.set(side * (halfTrack - 0.02), st.wheelRadius + 0.05, halfBase);
      body.add(fArch);
      const rArch = makeFenderArch(st.wheelRadius + 0.14, 0.3, 0.09, matteCladMat);
      rArch.position.set(side * (halfTrack - 0.02), st.wheelRadius + 0.05, -halfBase);
      body.add(rArch);
      // Rear vertical LED taillight + chrome bumper corner
      addBox(0.24, 0.14, 0.08, side * 0.8, cY + 0.44, -2.14, brakeLightMat);
    }

    // Roof LED visor light bar + side roof rails
    trackUpper(addBox(1.36, 0.095, 0.14, 0, cY + 1.56, 0.62, headLightMat));
    for (const side of [-1, 1]) {
      body.add(
        trackUpper(
          makeTube(
            [
              [side * 0.78, cY + 1.52, 0.56],
              [side * 0.78, cY + 1.56, 0.4],
              [side * 0.78, cY + 1.56, -1.78],
              [side * 0.78, cY + 1.52, -1.9],
            ],
            0.03,
            matteCladMat,
            12,
          ),
        ),
      );
    }

    // Rear hard-shell chrome spare tire cover facing rearward + chrome step bumper
    const spareShell = addMesh(
      new THREE.CylinderGeometry(0.45, 0.45, 0.24, 24),
      paintMat,
      0.08,
      cY + 0.84,
      -2.2,
      body,
      Math.PI / 2,
    );
    const spareRing = addMesh(
      new THREE.TorusGeometry(0.45, 0.036, 8, 24),
      chromeMat,
      0.08,
      cY + 0.84,
      -2.2,
    );
    const spareBadge = addMesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.04, 16),
      chromeMat,
      0.08,
      cY + 0.84,
      -2.32,
      body,
      Math.PI / 2,
    );
    void spareShell;
    void spareRing;
    void spareBadge;
    addBox(1.94, 0.2, 0.22, 0, cY + 0.26, -2.14, matteCladMat);
    addBox(1.22, 0.06, 0.14, 0, cY + 0.36, -2.18, chromeMat);
  } else if (id === 'apex_buggy') {
    // Low-slung Dakar / Baja Hyper Trophy Buggy with exposed tubular space-frame!
    const noseGeo = makeExtrudedProfile(
      [
        [-1.35, cY + 0.08],
        [1.82, cY + 0.08],
        [2.08, cY + 0.24],
        [1.76, cY + 0.42],
        [0.48, cY + 0.64], // aggressive wedge hood
        [-0.95, cY + 0.58],
        [-1.45, cY + 0.42],
      ],
      1.76,
      0.08,
      0.06,
      3,
    );
    addMesh(noseGeo, paintMat, 0, 0, 0);

    // Sculpted side pod aero fairings + curved wide fender arches
    for (const side of [-1, 1]) {
      addBox(0.36, 0.26, 1.65, side * 0.96, cY + 0.26, 0.05, redAccentMat);
      const fArch = makeFenderArch(st.wheelRadius + 0.14, 0.28, 0.08, paintMat);
      fArch.position.set(side * (halfTrack - 0.02), st.wheelRadius + 0.05, halfBase);
      body.add(fArch);
      const rArch = makeFenderArch(st.wheelRadius + 0.14, 0.28, 0.08, paintMat);
      rArch.position.set(side * (halfTrack - 0.02), st.wheelRadius + 0.05, -halfBase);
      body.add(rArch);
    }

    // Exposed tubular steel space-frame roll cage (real curved tubes!)
    for (const side of [-1, 1]) {
      trackUpper(
        makeTube(
          [
            [side * 0.68, cY + 0.54, 0.72],
            [side * 0.64, cY + 1.06, 0.24],
            [side * 0.64, cY + 1.04, -0.78],
            [side * 0.74, cY + 0.48, -1.58],
          ],
          0.048,
          alloyMat,
          18,
        ),
      );
      trackUpper(
        makeTube(
          [
            [side * 0.64, cY + 1.04, -0.78],
            [side * 0.76, cY + 0.36, -0.78],
          ],
          0.04,
          alloyMat,
          8,
        ),
      );
    }
    trackUpper(addBox(1.3, 0.08, 0.08, 0, cY + 1.06, 0.24, alloyMat));
    trackUpper(addBox(1.3, 0.08, 0.08, 0, cY + 1.04, -0.78, alloyMat));
    trackUpper(addBox(1.36, 0.34, 0.06, 0, cY + 0.82, 0.5, glassMat, body, -0.72));
    trackUpper(addBox(1.18, 0.1, 0.12, 0, cY + 1.15, 0.26, headLightMat)); // roof LED lightbar

    // Aggressive front LED bar + exposed twin angled spare wheels + rear cooling radiator fan bay
    addBox(1.24, 0.11, 0.08, 0, cY + 0.32, 2.04, headLightMat);
    addBox(1.32, 0.1, 0.08, 0, cY + 0.94, -1.26, brakeLightMat);
    for (const sx of [-0.4, 0.4]) {
      const fan = addMesh(
        new THREE.CylinderGeometry(0.24, 0.24, 0.08, 12),
        chromeMat,
        sx,
        cY + 0.64,
        -0.98,
        body,
        -0.45,
      );
      const fanCore = addMesh(
        new THREE.CylinderGeometry(0.18, 0.18, 0.1, 8),
        matteCladMat,
        sx,
        cY + 0.64,
        -0.98,
        body,
        -0.45,
      );
      body.add(fan, fanCore);
    }
    for (const side of [-1, 1]) {
      const sp = makeWheel(0.38, 0.24, 0xe03131, true, side as -1 | 1);
      sp.rotation.set(0.55, 0, Math.PI / 2);
      sp.position.set(side * 0.34, cY + 0.54, -1.56);
      body.add(sp);
    }
  } else if (
    id === 'rally_gt' ||
    id === 'rally_coupe' ||
    id === 'rally_sedan' ||
    id === 'rally_v10' ||
    id === 'rally_hyper'
  ) {
    buildSpeedRallyBody(id, {
      body,
      cY,
      paintMat,
      matteCladMat,
      alloyMat,
      chromeMat,
      glassMat,
      headLightMat,
      drlMat,
      brakeLightMat,
      redAccentMat,
      trackUpper,
      addBox,
      addMesh,
    });
  }

  // Soft contact shadow disc directly beneath the vehicle
  const shadowGeo = new THREE.PlaneGeometry(st.trackWidth * 1.95, st.wheelBase * 2.0);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
  shadowDisc.position.y = 0.04;
  root.add(shadowDisc);

  // Soft feathered headlight ground illumination pool
  const beamCanvas = document.createElement('canvas');
  beamCanvas.width = 128;
  beamCanvas.height = 256;
  const bCtx = beamCanvas.getContext('2d');
  if (bCtx) {
    const grad = bCtx.createRadialGradient(64, 240, 8, 64, 150, 145);
    grad.addColorStop(0, 'rgba(255, 232, 175, 0.95)');
    grad.addColorStop(0.35, 'rgba(255, 222, 150, 0.5)');
    grad.addColorStop(0.75, 'rgba(255, 210, 130, 0.14)');
    grad.addColorStop(1, 'rgba(255, 210, 130, 0)');
    bCtx.fillStyle = grad;
    bCtx.fillRect(0, 0, 128, 256);
    const hMask = bCtx.createLinearGradient(0, 0, 128, 0);
    hMask.addColorStop(0, 'rgba(0,0,0,1)');
    hMask.addColorStop(0.22, 'rgba(0,0,0,0)');
    hMask.addColorStop(0.78, 'rgba(0,0,0,0)');
    hMask.addColorStop(1, 'rgba(0,0,0,1)');
    bCtx.globalCompositeOperation = 'destination-out';
    bCtx.fillStyle = hMask;
    bCtx.fillRect(0, 0, 128, 256);
  }
  const beamTex = new THREE.CanvasTexture(beamCanvas);
  const beamMat = new THREE.MeshBasicMaterial({
    map: beamTex,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const beamGeo = new THREE.PlaneGeometry(3.4, 11.5);
  beamGeo.rotateX(-Math.PI / 2);
  beamGeo.translate(0, 0, 6.1);
  const beamL = new THREE.Mesh(beamGeo, beamMat);
  beamL.position.set(-0.62, 0.06, st.wheelBase * 0.56);
  const beamR = new THREE.Mesh(beamGeo, beamMat);
  beamR.position.set(0.62, 0.06, st.wheelBase * 0.56);
  root.add(beamL, beamR);

  // Twin Nitro Exhaust Flames
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flameGeo = new THREE.ConeGeometry(0.16, 1.45, 10);
  flameGeo.rotateX(-Math.PI / 2);
  const flameL = new THREE.Mesh(flameGeo, flameMat);
  flameL.position.set(-0.48, cY + 0.14, -st.wheelBase * 0.84 - 0.65);
  flameL.visible = false;
  const flameR = new THREE.Mesh(flameGeo, flameMat);
  flameR.position.set(0.48, cY + 0.14, -st.wheelBase * 0.84 - 0.65);
  flameR.visible = false;
  body.add(flameL, flameR);

  // =========================================================================
  // HYPER-DETAILED REALISTIC MECHANICAL UNDERBODY & SUSPENSION
  // =========================================================================
  const axleZs = id === 'tundra_6x6' ? [halfBase, -0.68, -halfBase] : [halfBase, -halfBase];

  // Curved kick-up steel ladder-frame rails (following front/rear suspension arches)
  for (const side of [-1, 1]) {
    body.add(
      makeTube(
        [
          [side * 0.44, cY + 0.1, halfBase + 0.68],
          [side * 0.44, cY + 0.12, halfBase + 0.18],
          [side * 0.44, cY - 0.02, halfBase * 0.45],
          [side * 0.44, cY - 0.02, -halfBase * 0.45],
          [side * 0.44, cY + 0.12, -halfBase - 0.05],
          [side * 0.44, cY + 0.08, -halfBase - 0.62],
        ],
        0.068,
        chassisMat,
        20,
      ),
    );
  }
  // 4 tubular crossmembers + front/rear sway bars
  for (const cz of [halfBase * 0.85, halfBase * 0.25, -halfBase * 0.35, -halfBase * 0.9]) {
    addBox(0.94, 0.09, 0.14, 0, cY + 0.01, cz, chassisMat);
  }

  // Ribbed engine oil pan, bellhousing gearbox & 4x4 transfer case
  addBox(0.54, 0.22, 0.66, 0, cY - 0.03, halfBase * 0.56, alloyMat); // engine oil pan
  const bellGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.48, 12);
  bellGeo.rotateX(Math.PI / 2);
  addMesh(bellGeo, alloyMat, 0, cY - 0.02, 0.26);
  addBox(0.46, 0.24, 0.44, 0.08, cY - 0.03, -0.14, chassisMat); // transfer case

  // Molded baffled armored fuel tank with dual steel retention straps
  addBox(0.76, 0.2, 0.92, -0.06, cY - 0.02, -halfBase * 0.68, matteCladMat);
  for (const sz of [-halfBase * 0.52, -halfBase * 0.84]) {
    addBox(0.79, 0.23, 0.055, -0.06, cY - 0.02, sz, alloyMat);
  }

  // Ribbed brushed aluminum front & rear skid plates with recessed bolt heads
  const fSkid = addBox(1.12, 0.05, 0.72, 0, cY + 0.0, halfBase + 0.44, alloyMat, body, -0.36);
  for (let b = -2; b <= 2; b++) {
    addBox(0.05, 0.03, 0.52, b * 0.2, -0.028, 0, chromeMat, fSkid);
  }
  addBox(1.02, 0.05, 0.52, 0, cY + 0.02, -halfBase - 0.36, alloyMat, body, 0.3);

  // Smooth bent stainless steel exhaust system -> oval muffler -> dual beveled chrome tips
  body.add(
    makeTube(
      [
        [0.24, cY - 0.03, halfBase * 0.62],
        [0.22, cY - 0.07, 0.28],
        [-0.24, cY - 0.07, -0.18],
        [-0.28, cY - 0.06, -halfBase * 0.55],
        [-0.42, cY + 0.04, -halfBase - 0.32],
        [-0.46, cY + 0.08, -st.wheelBase * 0.74],
      ],
      0.048,
      exhaustMat,
      24,
    ),
  );
  // Catalytic converter + oval ribbed muffler
  const catGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.34, 12);
  catGeo.rotateX(Math.PI / 2);
  addMesh(catGeo, exhaustMat, -0.06, cY - 0.07, 0.02);
  const mufGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.68, 14);
  mufGeo.rotateX(Math.PI / 2);
  mufGeo.scale(1.25, 0.72, 1);
  addMesh(mufGeo, exhaustMat, -0.28, cY - 0.05, -halfBase * 0.45);
  // Dual beveled chrome exhaust tailpipes with dark inner bores
  for (const sx of [-0.52, 0.52]) {
    const tip = addMesh(
      new THREE.CylinderGeometry(0.068, 0.068, 0.36, 12),
      chromeMat,
      sx,
      cY + 0.03,
      -st.wheelBase * 0.77,
      body,
      Math.PI / 2,
    );
    const bore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 0.04, 10),
      new THREE.MeshBasicMaterial({ color: 0x090a0d }),
    );
    bore.position.y = -0.17;
    tip.add(bore);
  }
  // Rear tow hitch receiver
  addBox(0.16, 0.14, 0.24, 0, cY + 0.05, -st.wheelBase * 0.76, chassisMat);

  // Side rock-slider tubular running boards + sculpted wing mirrors + rear-corner whip antenna
  for (const side of [-1, 1]) {
    body.add(
      makeTube(
        [
          [side * (halfTrack - 0.04), cY + 0.08, halfBase * 0.56],
          [side * (halfTrack + 0.06), cY + 0.06, halfBase * 0.44],
          [side * (halfTrack + 0.06), cY + 0.06, -halfBase * 0.44],
          [side * (halfTrack - 0.04), cY + 0.08, -halfBase * 0.56],
        ],
        0.044,
        matteCladMat,
        14,
      ),
    );
    // Exterior wing mirror stalks & contoured housings (height matched to SUV vs low rally car)
    const mirY = spec.vehicleGroup === 'rally' ? cY + 0.6 : cY + 0.8;
    trackUpper(addBox(0.16, 0.055, 0.055, side * (halfTrack - 0.04), mirY, halfBase * 0.36, matteCladMat));
    trackUpper(addBox(0.14, 0.12, 0.095, side * (halfTrack + 0.04), mirY + 0.02, halfBase * 0.34, paintMat));
  }
  // Rear-mounted whip radio antenna (keeps front windshield completely clear!)
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.018, 0.86, 6), alloyMat);
  ant.position.set(halfTrack * 0.66, cY + 1.24, -halfBase * 0.86);
  ant.rotation.x = -0.24;
  body.add(ant);
  trackUpper(ant);

  // Solid axle tubes, ribbed differential pumpkins, spinning driveshafts, helical coilovers & A-arms!
  const driveshafts: THREE.Object3D[] = [];
  const diffGeo = new THREE.SphereGeometry(0.17, 12, 10);
  const diffCoverGeo = new THREE.CylinderGeometry(0.145, 0.145, 0.07, 10);
  diffCoverGeo.rotateX(Math.PI / 2);
  const axleGeo = new THREE.CylinderGeometry(0.064, 0.064, st.trackWidth - 0.16, 10);
  axleGeo.rotateZ(Math.PI / 2);
  const shockGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.44, 8);
  const reservoirGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.22, 8);

  const makeDriveshaft = (zStart: number, zEnd: number, xOff: number) => {
    const len = Math.abs(zEnd - zStart);
    const shaft = new THREE.Group();
    shaft.position.set(xOff, (cY - 0.03 + st.wheelRadius * 0.98) * 0.5, (zStart + zEnd) * 0.5);
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.044, 0.044, len, 10),
      alloyMat,
    );
    tube.rotation.x = Math.PI / 2;
    const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.11), chassisMat);
    yoke.position.z = len * 0.45;
    shaft.add(tube, yoke);
    // Slight angle pitch from transfer case to differential pinion
    shaft.rotation.x = Math.atan2(cY - 0.03 - st.wheelRadius * 0.98, zEnd - zStart);
    root.add(shaft);
    driveshafts.push(shaft);
  };
  makeDriveshaft(0.05, halfBase - 0.14, 0.02);
  makeDriveshaft(-0.22, -halfBase + 0.14, 0.06);

  for (const az of axleZs) {
    const axle = addMesh(axleGeo, chassisMat, 0, st.wheelRadius * 0.98, az, root);
    axle.castShadow = true;

    const diffX = az === halfBase ? -0.1 : 0.08;
    const diff = addMesh(diffGeo, chassisMat, diffX, st.wheelRadius * 0.98, az, root);
    const cover = addMesh(diffCoverGeo, alloyMat, diffX, st.wheelRadius * 0.98, az + (az > 0 ? 0.14 : -0.14), root);
    root.add(diff, cover);

    // Steering tie-rod bar on front axle
    if (az === halfBase) {
      const tieRod = addMesh(
        new THREE.CylinderGeometry(0.026, 0.026, st.trackWidth - 0.24, 8),
        alloyMat,
        0,
        st.wheelRadius * 0.86,
        az - 0.24,
        root,
        0,
        0,
        Math.PI / 2,
      );
      root.add(tieRod);
    }

    for (const side of [-1, 1]) {
      // Genuine 3D helical coilover spring + metallic damper shaft + bypass reservoir!
      const strutGroup = new THREE.Group();
      strutGroup.position.set(side * (halfTrack * 0.72), st.wheelRadius * 1.18, az);
      strutGroup.rotation.z = side * 0.15;
      strutGroup.add(new THREE.Mesh(shockGeo, chromeMat));
      strutGroup.add(makeCoilSpring(0.32, 0.065, 5, 0.014, springMat));
      const res = new THREE.Mesh(reservoirGeo, alloyMat);
      res.position.set(side * 0.08, 0.04, -0.06);
      strutGroup.add(res);
      body.add(strutGroup);

      // Upper & lower wishbone A-arm suspension links
      const lowerArm = addBox(0.48, 0.048, 0.14, side * (halfTrack * 0.56), st.wheelRadius * 0.86, az, chassisMat, root);
      lowerArm.rotation.z = side * 0.1;
      const upperArm = addBox(0.38, 0.036, 0.11, side * (halfTrack * 0.58), st.wheelRadius * 1.12, az, alloyMat, root);
      upperArm.rotation.z = side * 0.08;
    }
  }

  // Wheels (4 wheels, or 6 wheels for Tundra 6x6) + non-spinning curved red brake calipers
  const wheels: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Object3D[] = [];
  const wheelPivots: THREE.Object3D[] = [];
  const wheelRimMaterials: THREE.MeshStandardMaterial[] = [];
  const rimColor =
    id === 'rally_x'
      ? 0x3b4450
      : id === 'desert_raptor'
        ? 0x525b66
        : id === 'g_wagon'
          ? 0x2d343d
          : id === 'apex_buggy'
            ? 0xe03131
            : 0xb8c6d4;
  const wheelWidth =
    id === 'tundra_6x6'
      ? 0.44
      : id === 'hummer_h2' || id === 'desert_raptor'
        ? 0.38
        : id === 'g_wagon'
          ? 0.37
          : 0.34;
  const caliperMat = new THREE.MeshStandardMaterial({
    color: 0xe11d48,
    roughness: 0.28,
    metalness: 0.56,
  });

  const axlePositions: { z: number; steer: boolean }[] =
    id === 'tundra_6x6'
      ? [
          { z: halfBase, steer: true },
          { z: -0.68, steer: false },
          { z: -halfBase, steer: false },
        ]
      : [
          { z: halfBase, steer: true },
          { z: -halfBase, steer: false },
        ];

  for (const axle of axlePositions) {
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * halfTrack, st.wheelRadius, axle.z);
      const wheel = makeWheel(st.wheelRadius, wheelWidth, rimColor, heavyTread, side as -1 | 1, wheelRimMaterials);
      pivot.add(wheel);
      // Curved Brembo-style brake caliper mounted on knuckle (non-spinning)
      const cal = new THREE.Mesh(new THREE.BoxGeometry(wheelWidth * 0.36, 0.17, 0.15), caliperMat);
      cal.position.set(
        -side * 0.02,
        st.wheelRadius * 0.22,
        axle.z >= 0 ? -st.wheelRadius * 0.34 : st.wheelRadius * 0.34,
      );
      pivot.add(cal);
      root.add(pivot);
      wheels.push(wheel);
      wheelPivots.push(pivot);
      if (axle.steer) {
        frontSteerPivots.push(pivot);
      }
    }
  }

  // Detailed LHD 3D Driver Cockpit Interior (unobstructed panorama + full wheel/gauges/GPS)
  const cockpitGroup = new THREE.Group();
  const dashMat = new THREE.MeshStandardMaterial({ color: 0x161b22, roughness: 0.86, metalness: 0.08 });
  const dashTopMat = new THREE.MeshStandardMaterial({ color: 0x222933, roughness: 0.72, metalness: 0.14 });
  const trimAccentMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.75 });
  const cabZ =
    id === 'tundra_6x6'
      ? 1.55
      : id === 'hummer_h2'
        ? 0.5
        : id === 'desert_raptor'
          ? 0.42
          : id === 'g_wagon'
            ? 0.06
            : 0.08;
  const cabY =
    id === 'apex_buggy'
      ? cY + 0.54
      : id === 'tundra_6x6'
        ? cY + 0.92
        : id === 'g_wagon'
          ? cY + 0.78
          : id === 'desert_raptor'
            ? cY + 0.72
            : cY + 0.7;

  const firewall = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.44, 0.16), dashMat);
  firewall.position.set(0, cabY - 0.12, cabZ + 0.68);
  cockpitGroup.add(firewall);
  for (const side of [-1, 1]) {
    const doorSill = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 1.35), dashMat);
    doorSill.position.set(side * 0.95, cabY - 0.04, cabZ + 0.04);
    cockpitGroup.add(doorSill);
  }

  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.3, 0.36), dashMat);
  dash.position.set(0, cabY + 0.07, cabZ + 0.56);
  cockpitGroup.add(dash);
  const dashBrow = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.055, 0.42), dashTopMat);
  dashBrow.position.set(0, cabY + 0.23, cabZ + 0.58);
  cockpitGroup.add(dashBrow);
  const dashAccent = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.016, 0.02), trimAccentMat);
  dashAccent.position.set(0, cabY + 0.085, cabZ + 0.376);
  cockpitGroup.add(dashAccent);

  const gaugeHood = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.03, 0.12), dashTopMat);
  gaugeHood.position.set(0.3, cabY + 0.27, cabZ + 0.44);
  cockpitGroup.add(gaugeHood);

  const clusterPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.5, 0.16),
    new THREE.MeshBasicMaterial({ map: textures.gaugeCluster }),
  );
  clusterPlane.position.set(0.3, cabY + 0.19, cabZ + 0.374);
  clusterPlane.rotation.y = Math.PI;
  cockpitGroup.add(clusterPlane);

  const needleMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
  const makeNeedle = (x: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, cabY + 0.184, cabZ + 0.366);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.048, 0.004), needleMat);
    blade.position.y = 0.022;
    pivot.add(blade);
    cockpitGroup.add(pivot);
    return pivot;
  };
  const rpmNeedle = makeNeedle(0.425);
  const speedNeedle = makeNeedle(0.175);

  const gpsBezel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.19, 0.03), dashTopMat);
  gpsBezel.position.set(-0.2, cabY + 0.16, cabZ + 0.388);
  gpsBezel.rotation.y = Math.PI + 0.16;
  const gpsScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.28, 0.155),
    new THREE.MeshBasicMaterial({ map: textures.gpsScreen }),
  );
  gpsScreen.position.set(0, 0, 0.017);
  gpsBezel.add(gpsScreen);
  cockpitGroup.add(gpsBezel);

  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0.3, cabY + 0.135, cabZ + 0.24);
  steeringWheel.rotation.x = 0.28;
  const swRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.145, 0.02, 10, 28),
    new THREE.MeshStandardMaterial({ color: 0x13161b, roughness: 0.62, metalness: 0.12 }),
  );
  steeringWheel.add(swRim);
  const swCenterStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.022, 0.044, 0.046),
    new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
  );
  swCenterStripe.position.set(0, 0.145, 0);
  steeringWheel.add(swCenterStripe);
  const swHub = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.044, 14), dashTopMat);
  swHub.rotation.x = Math.PI / 2;
  steeringWheel.add(swHub);
  for (const ang of [0, -2.05, 2.05]) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.125, 0.016), trimAccentMat);
    sp.position.set(Math.sin(ang) * 0.068, Math.cos(ang + Math.PI) * 0.068, 0);
    sp.rotation.z = ang;
    steeringWheel.add(sp);
  }
  cockpitGroup.add(steeringWheel);

  for (const side of [-1, 1]) {
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.78, 0.07), dashMat);
    aPillar.position.set(side * 0.96, cabY + 0.56, cabZ + 0.56);
    aPillar.rotation.x = -0.24;
    cockpitGroup.add(aPillar);
  }
  const topHeader = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.07, 0.14), dashMat);
  topHeader.position.set(0, cabY + 0.87, cabZ + 0.42);
  cockpitGroup.add(topHeader);
  const mirrorStem = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.08, 0.025), dashTopMat);
  mirrorStem.position.set(0, cabY + 0.82, cabZ + 0.47);
  cockpitGroup.add(mirrorStem);
  const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.062, 0.036), dashTopMat);
  mirror.position.set(0, cabY + 0.76, cabZ + 0.47);
  cockpitGroup.add(mirror);

  const innerHood = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.07, 1.18), paintMat);
  innerHood.position.set(0, cabY + 0.17, cabZ + 1.24);
  innerHood.rotation.x = 0.08;
  cockpitGroup.add(innerHood);
  const hoodBulge = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.045, 0.88), dashTopMat);
  hoodBulge.position.set(0, cabY + 0.215, cabZ + 1.18);
  hoodBulge.rotation.x = 0.08;
  cockpitGroup.add(hoodBulge);

  cockpitGroup.visible = false;
  body.add(cockpitGroup);

  // Live visual modification meshes (feathered neon underglow + extra sport/GT rear spoiler kits)
  const underglowMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    map: getSoftGlowTexture(),
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const underglowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(st.trackWidth * 2.1, st.wheelBase * 2.2),
    underglowMat,
  );
  underglowDisc.rotation.x = -Math.PI / 2;
  underglowDisc.position.y = 0.055;
  root.add(underglowDisc);

  const modSportSpoiler = new THREE.Group();
  const sLip = new THREE.Mesh(new THREE.BoxGeometry(st.trackWidth * 0.92, 0.08, 0.24), matteCladMat);
  sLip.position.set(0, cY + 0.92, -halfBase - 0.56);
  sLip.rotation.x = 0.22;
  modSportSpoiler.add(sLip);
  modSportSpoiler.visible = false;
  body.add(modSportSpoiler);

  const modGtWing = new THREE.Group();
  const gtBlade = new THREE.Mesh(new THREE.BoxGeometry(st.trackWidth * 1.12, 0.05, 0.34), matteCladMat);
  gtBlade.position.set(0, cY + 1.24, -halfBase - 0.52);
  gtBlade.rotation.x = 0.14;
  modGtWing.add(gtBlade);
  for (const sx of [-0.46, 0.46]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.44, 0.16), matteCladMat);
    leg.position.set(sx, cY + 1.02, -halfBase - 0.48);
    modGtWing.add(leg);
    const endPlate = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.28, 0.4), redAccentMat);
    endPlate.position.set(sx < 0 ? -st.trackWidth * 0.56 : st.trackWidth * 0.56, cY + 1.24, -halfBase - 0.52);
    modGtWing.add(endPlate);
  }
  modGtWing.visible = false;
  body.add(modGtWing);

  let rideHeightOffset = 0;
  const underglowColors: Record<VehicleVisualMods['underglow'], number> = {
    none: 0x000000,
    blue: 0x38bdf8,
    gold: 0xfacc15,
    red: 0xef4444,
    green: 0x22c55e,
  };

  const cockpitOffset = new THREE.Vector3(0.3, cabY + 0.42, cabZ - 0.28);

  return {
    root,
    body,
    cockpitGroup,
    steeringWheel,
    rpmNeedle,
    speedNeedle,
    wheels,
    frontSteerPivots,
    wheelPivots,
    driveshafts,
    paintMaterials,
    brakeLightMat,
    shadowDisc,
    cockpitOffset,
    setColor: (hex: string) => {
      const c = new THREE.Color(hex);
      for (const m of paintMaterials) m.color.copy(c);
    },
    setBraking: (braking: boolean) => {
      brakeLightMat.emissiveIntensity = braking ? 3.2 : 0.9;
    },
    setNitroActive: (active: boolean) => {
      flameL.visible = active;
      flameR.visible = active;
      if (active) {
        const pulse = 0.82 + Math.random() * 0.45;
        flameL.scale.set(1, 1, pulse);
        flameR.scale.set(1, 1, pulse);
      }
    },
    setHeadlightIntensity: (strength: number) => {
      beamMat.opacity = Math.min(0.42, strength * 0.34);
      beamL.visible = strength > 0.3;
      beamR.visible = strength > 0.3;
      headLightMat.emissiveIntensity = 1.6 + strength * 2.2;
    },
    setInteriorMode: (inside: boolean) => {
      cockpitGroup.visible = inside;
      for (const m of exteriorUpperMeshes) {
        m.visible = !inside;
      }
    },
    applyVisualMods: (mods: VehicleVisualMods) => {
      for (const rm of wheelRimMaterials) {
        rm.color.set(mods.rimColor);
      }
      modSportSpoiler.visible = mods.spoiler === 'sport';
      modGtWing.visible = mods.spoiler === 'gt';
      if (mods.underglow === 'none') {
        underglowMat.opacity = 0;
      } else {
        underglowMat.color.setHex(underglowColors[mods.underglow]);
        underglowMat.opacity = 0.46;
      }
      rideHeightOffset = mods.rideHeight === 'low' ? -0.09 : mods.rideHeight === 'high' ? 0.14 : 0;
      if (mods.windowTint === 'light') {
        glassMat.color.setHex(0x475569);
        glassMat.metalness = 0.12;
        glassMat.opacity = 0.45;
      } else if (mods.windowTint === 'mirror') {
        glassMat.color.setHex(0xcbd5e1);
        glassMat.metalness = 0.92;
        glassMat.opacity = 0.9;
      } else {
        glassMat.color.setHex(0x0b1524);
        glassMat.metalness = 0.2;
        glassMat.opacity = 0.86;
      }
    },
    updateAnim: (
      wheelSpin: number,
      steerAngle: number,
      pitch: number,
      roll: number,
      rpm = 0.2,
      speedKmh = 0,
      landingImpact = 0,
    ) => {
      body.rotation.x = pitch;
      body.rotation.z = roll;
      body.position.y = rideHeightOffset - landingImpact * 0.14;
      steeringWheel.rotation.z = -steerAngle * 2.2;
      rpmNeedle.rotation.z = 2.1 - rpm * 4.2;
      speedNeedle.rotation.z = 2.1 - Math.min(1, speedKmh / 200) * 4.2;
      for (const p of frontSteerPivots) p.rotation.y = steerAngle;
      for (const w of wheels) w.rotation.x = wheelSpin;
      for (const ds of driveshafts) ds.rotation.z = wheelSpin * 2.8;
    },
  };
}
