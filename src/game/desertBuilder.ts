import * as THREE from 'three';
import {
  canyonTrailDist,
  desertRawHeightAt,
  desertTrackDist,
  groundHeightAt,
  isGoodDesertPropSpot,
  OASIS_LEVEL,
  oasisEllipseDist,
  WORLD_TERRAIN_SIZE,
} from './terrain';
import { ProceduralTextures } from './textures';
import { StepObstacle } from './physics';
import { PickupItem, WorldHandles } from './worldBuilder';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createDesertSkyDome(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(260, 28, 18);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color('#2868b0') },
      midColor: { value: new THREE.Color('#e0b484') },
      horizonColor: { value: new THREE.Color('#fae0b8') },
      sunDir: { value: new THREE.Vector3(-0.62, 0.34, -0.7).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 sunDir;
      varying vec3 vWorldDir;
      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.24, h));
        col = mix(col, topColor, smoothstep(0.2, 0.78, h));
        // Warm wispy high-altitude desert cirrus & dust haze bands
        if (d.y > 0.04) {
          vec2 uv = d.xz / (d.y + 0.18);
          float w1 = sin(uv.x * 1.7 + sin(uv.y * 1.3) * 1.1) * cos(uv.y * 1.8 - uv.x * 0.6);
          float w2 = sin(uv.x * 3.8 + uv.y * 2.5) * 0.4;
          float clouds = smoothstep(0.32, 0.9, w1 * 0.7 + w2 * 0.3 + 0.15);
          float fade = smoothstep(0.04, 0.2, d.y) * smoothstep(0.92, 0.4, d.y);
          vec3 cloudCol = mix(horizonColor, vec3(1.0, 0.94, 0.82), 0.68);
          col = mix(col, cloudCol, clouds * fade * 0.44);
        }
        float sunDot = max(dot(d, sunDir), 0.0);
        col += vec3(1.0, 0.88, 0.62) * pow(sunDot, 9.0) * 0.48;
        col += vec3(1.0, 0.97, 0.88) * pow(sunDot, 160.0) * 0.96;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

/** Craggy horizontally-stratified sandstone boulder */
function makeSandstoneBoulderGeo(radius: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const strata = 0.09 * Math.sin(y * 6.5);
    const n = 1 + strata + 0.18 * Math.sin(x * 2.4 + z * 1.8) + 0.12 * Math.cos(y * 3.2 - x * 2.1);
    pos.setXYZ(i, x * n, y * 0.78 * (1 + 0.08 * Math.cos(x * 3.1)), z * n);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Dramatic layered red-rock desert mesa monolith */
function createMesaMonolith(scaleX: number, height: number, scaleZ: number): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x7c341f, roughness: 0.95, flatShading: true });
  const midMat = new THREE.MeshStandardMaterial({ color: 0xa64e2e, roughness: 0.93, flatShading: true });
  const capMat = new THREE.MeshStandardMaterial({ color: 0xbf6840, roughness: 0.9, flatShading: true });

  const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(scaleX * 0.82, scaleX * 1.18, height * 0.48, 8), baseMat);
  tier1.position.y = height * 0.24;
  tier1.scale.set(1, 1, scaleZ / scaleX);
  tier1.receiveShadow = true;
  const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(scaleX * 0.66, scaleX * 0.8, height * 0.34, 8), midMat);
  tier2.position.y = height * 0.65;
  tier2.scale.set(1, 1, scaleZ / scaleX);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(scaleX * 0.62, scaleX * 0.68, height * 0.2, 8), capMat);
  cap.position.y = height * 0.91;
  cap.scale.set(1, 1, scaleZ / scaleX);
  g.add(tier1, tier2, cap);
  return g;
}

function createDesertBalloon(): THREE.Group {
  const g = new THREE.Group();
  const env = new THREE.Mesh(
    new THREE.SphereGeometry(4.6, 18, 14),
    new THREE.MeshStandardMaterial({ color: 0xe67e22, roughness: 0.65 }),
  );
  env.scale.set(1, 1.18, 1);
  env.position.y = 6;
  const band1 = new THREE.Mesh(
    new THREE.TorusGeometry(4.56, 0.4, 8, 22),
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.7 }),
  );
  band1.rotation.x = Math.PI / 2;
  band1.position.y = 6.2;
  const band2 = new THREE.Mesh(
    new THREE.TorusGeometry(3.95, 0.3, 8, 22),
    new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.68 }),
  );
  band2.rotation.x = Math.PI / 2;
  band2.position.y = 3.8;
  const basket = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 1.1, 1.4),
    new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 }),
  );
  basket.position.y = -0.3;
  g.add(env, band1, band2, basket);
  return g;
}

function createDesertCamp(): THREE.Group {
  const camp = new THREE.Group();
  const adobeMat = new THREE.MeshStandardMaterial({ color: 0xc99c72, roughness: 0.92 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.9 });
  const tentMat = new THREE.MeshStandardMaterial({ color: 0xe8d5b7, roughness: 0.88 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.8 });

  // Adobe desert watchtower / outpost house
  const tower = new THREE.Mesh(new THREE.BoxGeometry(4.8, 5.2, 4.8), adobeMat);
  tower.position.y = 2.6;
  tower.castShadow = true;
  tower.receiveShadow = true;
  camp.add(tower);

  const parapet = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.55, 5.2), adobeMat);
  parapet.position.y = 5.3;
  camp.add(parapet);

  const awning = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.16, 2.6), stripeMat);
  awning.position.set(0, 2.8, 3.3);
  awning.rotation.x = 0.22;
  camp.add(awning);

  const door = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.1, 0.16), darkWoodMat);
  door.position.set(0, 1.05, 2.42);
  camp.add(door);

  // Adjacent Nomad Rally Tent
  const tentGeo = new THREE.ConeGeometry(3.2, 2.8, 4);
  tentGeo.rotateY(Math.PI / 4);
  const tent = new THREE.Mesh(tentGeo, tentMat);
  tent.position.set(6.2, 1.4, -1.0);
  tent.castShadow = true;
  camp.add(tent);

  // Small campfire ring stones + warm ember glow
  const fireGlow = new THREE.Mesh(
    new THREE.SphereGeometry(0.45, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xf97316 }),
  );
  fireGlow.position.set(3.2, 0.35, 3.5);
  camp.add(fireGlow);

  return camp;
}

function createNaturalRockArch(): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xa64e32,
    roughness: 0.94,
    metalness: 0.03,
  });
  const strataMat = new THREE.MeshStandardMaterial({
    color: 0x803824,
    roughness: 0.96,
    metalness: 0.02,
  });
  const sandCapMat = new THREE.MeshStandardMaterial({
    color: 0xc26e45,
    roughness: 0.9,
    metalness: 0.02,
  });

  // Sculpted rugged sandstone arch span
  const arch = new THREE.Mesh(new THREE.TorusGeometry(10.5, 2.1, 7, 16, Math.PI), stoneMat);
  arch.position.y = 3.2;
  arch.scale.set(1.04, 0.92, 1.35);
  arch.castShadow = true;
  arch.receiveShadow = true;
  g.add(arch);

  // Flattened natural capstone ridge across top of arch
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 9.2, 2.2, 7), sandCapMat);
  cap.position.set(0, 12.2, 0);
  cap.scale.set(1.45, 0.85, 0.72);
  cap.castShadow = true;
  g.add(cap);

  for (const side of [-1, 1]) {
    // Tapered craggy sandstone pillar base
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 4.4, 5.2, 7), strataMat);
    base.position.set(side * 10.6, 2.0, 0);
    base.rotation.z = side * -0.06;
    base.castShadow = true;
    g.add(base);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 3.0, 3.4, 6), stoneMat);
    upper.position.set(side * 10.9, 5.4, 0);
    upper.rotation.y = side * 0.4;
    g.add(upper);

    // Horizontal sandstone strata band
    const band = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.5, 0.85, 7), sandCapMat);
    band.position.set(side * 10.7, 3.8, 0);
    g.add(band);
  }
  return g;
}

function createPalmTree(): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x704e30, roughness: 0.94 });
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x56391f, roughness: 0.96 });
  const leafDark = new THREE.MeshStandardMaterial({ color: 0x2e6b36, roughness: 0.74, side: THREE.DoubleSide });
  const leafBright = new THREE.MeshStandardMaterial({ color: 0x3e8844, roughness: 0.68, side: THREE.DoubleSide });
  const dateMat = new THREE.MeshStandardMaterial({ color: 0x5c3416, roughness: 0.85 });

  // Smooth tapered curved trunk with bark segments
  const segs = 7;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.24, 2.0, 0),
    new THREE.Vector3(0.68, 4.2, 0.08),
    new THREE.Vector3(0.95, 6.2, 0.12),
  ]);
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const p0 = curve.getPoint(t0);
    const p1 = curve.getPoint(t1);
    const mid = p0.clone().add(p1).multiplyScalar(0.5);
    const dir = p1.clone().sub(p0);
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32 - t1 * 0.14, 0.32 - t0 * 0.14, dir.length() * 1.06, 8),
      i % 2 === 0 ? trunkMat : ringMat,
    );
    seg.position.copy(mid);
    seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    seg.castShadow = true;
    g.add(seg);
  }

  const crown = new THREE.Group();
  crown.position.copy(curve.getPoint(1));
  g.add(crown);

  for (let n = 0; n < 4; n++) {
    const na = (n / 4) * Math.PI * 2 + 0.35;
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.21, 7, 6), dateMat);
    nut.position.set(Math.cos(na) * 0.24, -0.2, Math.sin(na) * 0.24);
    crown.add(nut);
  }

  const buildBlade = (length: number, maxWidth: number, droop: number): THREE.BufferGeometry => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.quadraticCurveTo(maxWidth * 0.55, length * 0.35, maxWidth * 0.42, length * 0.68);
    s.quadraticCurveTo(maxWidth * 0.18, length * 0.9, 0, length);
    s.quadraticCurveTo(-maxWidth * 0.18, length * 0.9, -maxWidth * 0.42, length * 0.68);
    s.quadraticCurveTo(-maxWidth * 0.55, length * 0.35, 0, 0);
    const geo = new THREE.ShapeGeometry(s, 10);
    geo.rotateX(Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      const u = Math.max(0, Math.min(1, lz / length));
      pos.setY(i, Math.sin(u * Math.PI) * length * 0.22 - u * u * droop - Math.abs(lx) * 0.26);
    }
    geo.computeVertexNormals();
    return geo;
  };

  const lowerGeo = buildBlade(3.55, 1.0, 1.85);
  const upperGeo = buildBlade(2.9, 0.88, 1.0);
  for (let i = 0; i < 6; i++) {
    const f = new THREE.Mesh(lowerGeo, leafDark);
    f.rotation.y = (i / 6) * Math.PI * 2;
    f.rotation.x = 0.08;
    f.castShadow = true;
    crown.add(f);
  }
  for (let i = 0; i < 5; i++) {
    const f = new THREE.Mesh(upperGeo, leafBright);
    f.rotation.y = (i / 5) * Math.PI * 2 + 0.31;
    f.rotation.x = -0.34;
    f.castShadow = true;
    crown.add(f);
  }
  return g;
}

export function buildDesertWorld(textures: ProceduralTextures): WorldHandles {
  const group = new THREE.Group();
  const obstacles: StepObstacle[] = [];
  const rand = mulberry32(99042);

  // 1. Desert Sky Dome
  const skyMesh = createDesertSkyDome();
  group.add(skyMesh);

  // 2. High-Resolution Sculpted Golden Sand Dune & Stratified Red-Rock Mesa Terrain
  const segs = 192;
  const terrainGeo = new THREE.PlaneGeometry(WORLD_TERRAIN_SIZE, WORLD_TERRAIN_SIZE, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const cSandSun = new THREE.Color('#f0c684');
  const cSandDeep = new THREE.Color('#b6783d');
  const cTrackDirt = new THREE.Color('#8f4f2f');
  const cTrackRut = new THREE.Color('#6a3922');
  const cOasisLush = new THREE.Color('#4f6b3a');
  const cOasisWet = new THREE.Color('#7c6244');
  const cRedRock = new THREE.Color('#943f23');
  const cRedRockDark = new THREE.Color('#572416');
  const cRedRockLight = new THREE.Color('#c26e45');
  const cTemp = new THREE.Color();
  const sunX = -0.55;
  const sunY = 0.34;
  const sunZ = -0.76;

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    posAttr.setY(i, desertRawHeightAt(x, z));
  }
  terrainGeo.computeVertexNormals();

  const normAttr = terrainGeo.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = posAttr.getY(i);
    const nx = normAttr.getX(i);
    const ny = normAttr.getY(i);
    const nz = normAttr.getZ(i);
    const slope = Math.sqrt(Math.max(0, 1 - ny * ny));
    const sunDot = Math.max(0, Math.min(1, (nx * sunX + ny * sunY + nz * sunZ) * 0.85 + 0.5));
    const oD = oasisEllipseDist(x, z);
    const tD = desertTrackDist(x, z);
    const cD = canyonTrailDist(x, z);

    // Sculpted windward sunlit gold vs leeward burnt-ochre dune slopes
    const wave = 0.5 + 0.5 * Math.sin(x * 0.065 + z * 0.045);
    cTemp.copy(cSandDeep).lerp(cSandSun, 0.22 + wave * 0.28 + sunDot * 0.52);

    // Packed reddish canyon rally dirt road with wheel ruts
    if (tD < 7.2 || cD < 6.8) {
      const roadD = Math.min(tD, cD);
      const rMix = 1 - Math.min(1, Math.max(0, (roadD - 2.4) / 4.6));
      const rut = 0.5 + 0.5 * Math.sin(roadD * 3.0);
      cTemp.lerp(cTrackDirt.clone().lerp(cTrackRut, rut * 0.5), rMix * 0.88);
    }

    // Wet sand & lush olive shoreline fringe around oasis
    if (oD < 1.48) {
      const oMix = 1 - Math.min(1, Math.max(0, (oD - 0.85) / 0.63));
      const shoreCol = oD < 1.15 ? cOasisWet : cOasisLush;
      cTemp.lerp(shoreCol, oMix * 0.84);
    }

    // Vivid stratified red-rock canyon walls & flat mesa bands
    if (slope > 0.22 || y > 10.0) {
      const rockMix = Math.min(1, Math.max((slope - 0.22) / 0.25, (y - 10.0) / 7.0));
      const stripe = Math.sin(y * 1.65) * 0.5 + 0.5;
      const rockCol =
        stripe > 0.65
          ? cRedRockLight.clone().lerp(cRedRock, 0.4)
          : cRedRock.clone().lerp(cRedRockDark, (1 - stripe) * 0.72);
      cTemp.lerp(rockCol, rockMix * 0.96);
    }

    colors[i * 3] = cTemp.r;
    colors[i * 3 + 1] = cTemp.g;
    colors[i * 3 + 2] = cTemp.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
    bumpMap: textures.sandBump,
    bumpScale: 0.3,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // 3. Layered Turquoise Desert Oasis Water Pool (shallow rim + deeper reflective teal core)
  const shallowGeo = new THREE.CircleGeometry(19.6, 52);
  shallowGeo.rotateX(-Math.PI / 2);
  const shallowMesh = new THREE.Mesh(
    shallowGeo,
    new THREE.MeshStandardMaterial({
      color: 0x3ec6bd,
      roughness: 0.2,
      metalness: 0.16,
      transparent: true,
      opacity: 0.68,
    }),
  );
  shallowMesh.position.set(4, OASIS_LEVEL - 0.02, 2);
  shallowMesh.scale.set(1, 1, 0.78);
  group.add(shallowMesh);

  const oasisShape = new THREE.CircleGeometry(15.2, 48);
  oasisShape.rotateX(-Math.PI / 2);
  const oasisMat = new THREE.MeshStandardMaterial({
    color: 0x0e7490,
    roughness: 0.14,
    metalness: 0.22,
    envMapIntensity: 0.42,
    transparent: true,
    opacity: 0.9,
  });
  const oasisMesh = new THREE.Mesh(oasisShape, oasisMat);
  oasisMesh.position.set(4, OASIS_LEVEL, 2);
  oasisMesh.scale.set(1, 1, 0.78);
  group.add(oasisMesh);

  // 4. Date Palm Grove ringing the Oasis
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + rand() * 0.22;
    const px = 4 + Math.cos(a) * (17.5 + rand() * 4.5);
    const pz = 2 + Math.sin(a) * (13.5 + rand() * 3.8);
    if (desertTrackDist(px, pz) < 6.0) continue;
    const palm = createPalmTree();
    const s = 0.82 + rand() * 0.45;
    palm.scale.setScalar(s);
    palm.position.set(px, groundHeightAt(px, pz, 'desert') - 0.1, pz);
    palm.rotation.y = rand() * Math.PI * 2;
    group.add(palm);
    obstacles.push({ x: px, z: pz, radius: 0.7 * s });
  }

  // 5. Realistic Instanced Multi-Arm Curved Saguaro Cacti + Dry Desert Scrub Bushes
  const cactusSpots: { x: number; y: number; z: number; s: number; rot: number }[] = [];
  let tries = 0;
  while (cactusSpots.length < 105 && tries < 1800) {
    tries++;
    const x = (rand() * 2 - 1) * 110;
    const z = (rand() * 2 - 1) * 110;
    if (!isGoodDesertPropSpot(x, z)) continue;
    if (Math.hypot(x + 24, z + 18) < 13 || Math.hypot(x + 18, z + 12) < 10) continue; // keep spawn/menu vista clear
    let close = false;
    for (const c of cactusSpots) {
      if ((c.x - x) ** 2 + (c.z - z) ** 2 < 42) {
        close = true;
        break;
      }
    }
    if (close) continue;
    const s = 0.78 + rand() * 0.82;
    cactusSpots.push({ x, y: groundHeightAt(x, z, 'desert'), z, s, rot: rand() * Math.PI * 2 });
    if (Math.hypot(x, z) < 92) {
      obstacles.push({ x, z, radius: 0.56 * s });
    }
  }
  const cactMat = new THREE.MeshStandardMaterial({ color: 0x2f5a2c, roughness: 0.86 });
  const cBodyGeo = new THREE.CapsuleGeometry(0.28, 3.2, 5, 9);
  cBodyGeo.translate(0, 1.85, 0);
  const armCurveR = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.2, 1.75, 0),
    new THREE.Vector3(0.86, 1.85, 0),
    new THREE.Vector3(0.92, 2.75, 0),
  ]);
  const armCurveL = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.2, 2.15, 0),
    new THREE.Vector3(-0.78, 2.28, 0),
    new THREE.Vector3(-0.84, 3.02, 0),
  ]);
  const cArmRGeo = new THREE.TubeGeometry(armCurveR, 10, 0.17, 7, false);
  const cArmLGeo = new THREE.TubeGeometry(armCurveL, 10, 0.15, 7, false);

  const instBody = new THREE.InstancedMesh(cBodyGeo, cactMat, cactusSpots.length);
  const instArmR = new THREE.InstancedMesh(cArmRGeo, cactMat, cactusSpots.length);
  const instArmL = new THREE.InstancedMesh(cArmLGeo, cactMat, cactusSpots.length);
  instBody.castShadow = true;
  instArmR.castShadow = true;
  const dummy = new THREE.Object3D();
  cactusSpots.forEach((p, i) => {
    dummy.position.set(p.x, p.y - 0.12, p.z);
    dummy.rotation.set(0, p.rot, 0);
    dummy.scale.setScalar(p.s);
    dummy.updateMatrix();
    instBody.setMatrixAt(i, dummy.matrix);
    instArmR.setMatrixAt(i, dummy.matrix);
    instArmL.setMatrixAt(i, dummy.matrix);
  });
  for (const im of [instBody, instArmR, instArmL]) {
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    group.add(im);
  }

  // Dry golden desert scrub bushes & dune grasses
  const scrubGeo = new THREE.DodecahedronGeometry(0.55, 0);
  const scrubMat = new THREE.MeshStandardMaterial({ color: 0x7c743f, roughness: 0.96, flatShading: true });
  const instScrub = new THREE.InstancedMesh(scrubGeo, scrubMat, 140);
  for (let i = 0; i < 140; i++) {
    const a = rand() * Math.PI * 2;
    const rad = 20 + rand() * 88;
    const x = Math.cos(a) * rad;
    const z = Math.sin(a) * rad;
    if (oasisEllipseDist(x, z) < 0.95 || desertTrackDist(x, z) < 4.5 || Math.hypot(x + 24, z + 18) < 12) {
      dummy.position.set(0, -40, 0);
      dummy.scale.setScalar(0.01);
    } else {
      const y = groundHeightAt(x, z, 'desert');
      dummy.position.set(x, y + 0.18, z);
      dummy.rotation.set(rand() * 0.3, rand() * Math.PI, rand() * 0.3);
      dummy.scale.set(0.8 + rand() * 0.9, 0.45 + rand() * 0.45, 0.8 + rand() * 0.9);
    }
    dummy.updateMatrix();
    instScrub.setMatrixAt(i, dummy.matrix);
  }
  instScrub.instanceMatrix.needsUpdate = true;
  instScrub.computeBoundingSphere();
  group.add(instScrub);

  // 6. Instanced Craggy Stratified Sandstone Canyon Boulders
  const rockGeo = makeSandstoneBoulderGeo(1.32);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.93,
    metalness: 0.04,
  });
  const rocks: { x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number }[] = [];
  for (let i = 0; i < 130; i++) {
    const a = rand() * Math.PI * 2;
    const rad = 28 + rand() * 78;
    const x = Math.cos(a) * rad;
    const z = Math.sin(a) * rad;
    if (
      oasisEllipseDist(x, z) < 1.15 ||
      desertTrackDist(x, z) < 6.4 ||
      canyonTrailDist(x, z) < 6.4 ||
      Math.hypot(x + 24, z + 18) < 14
    ) {
      continue;
    }
    const sx = 0.8 + rand() * 2.25;
    const sy = 0.55 + rand() * 1.45;
    const sz = 0.8 + rand() * 2.05;
    rocks.push({ x, y: groundHeightAt(x, z, 'desert'), z, sx, sy, sz, ry: rand() * Math.PI * 2 });
    if (Math.hypot(x, z) < 92 && Math.max(sx, sz) > 1.35) {
      obstacles.push({ x, z, radius: 0.98 * Math.max(sx, sz) });
    }
  }
  const instRocks = new THREE.InstancedMesh(rockGeo, rockMat, rocks.length);
  instRocks.castShadow = true;
  instRocks.receiveShadow = true;
  const tint = new THREE.Color();
  rocks.forEach((r, i) => {
    dummy.position.set(r.x, r.y + r.sy * 0.22, r.z);
    dummy.rotation.set(rand() * 0.22, r.ry, rand() * 0.22);
    dummy.scale.set(r.sx, r.sy, r.sz);
    dummy.updateMatrix();
    instRocks.setMatrixAt(i, dummy.matrix);
    const v = 0.65 + rand() * 0.34;
    tint.setRGB(0.56 * v, 0.25 * v, 0.14 * v);
    instRocks.setColorAt(i, tint);
  });
  instRocks.instanceMatrix.needsUpdate = true;
  if (instRocks.instanceColor) instRocks.instanceColor.needsUpdate = true;
  instRocks.computeBoundingSphere();
  group.add(instRocks);

  // 7. Towering Sandstone Natural Rock Arches & Flat-Topped Mesa Monoliths
  const archSpots = [
    { x: -48, z: -42, ry: 0.85 },
    { x: 32, z: -50, ry: -0.45 },
    { x: 52, z: 18, ry: 1.1 },
  ];
  for (const a of archSpots) {
    const na = createNaturalRockArch();
    na.position.set(a.x, groundHeightAt(a.x, a.z, 'desert') - 0.5, a.z);
    na.rotation.y = a.ry;
    group.add(na);
  }
  const mesaSpots = [
    { x: -115, z: -92, sx: 22, h: 36, sz: 16, ry: 0.4 },
    { x: 112, z: -88, sx: 26, h: 42, sz: 18, ry: -0.5 },
    { x: 108, z: 98, sx: 24, h: 34, sz: 15, ry: 0.8 },
    { x: -110, z: 96, sx: 20, h: 38, sz: 14, ry: -0.3 },
  ];
  for (const m of mesaSpots) {
    const mesa = createMesaMonolith(m.sx, m.h, m.sz);
    mesa.position.set(m.x, groundHeightAt(m.x, m.z, 'desert') - 4.0, m.z);
    mesa.rotation.y = m.ry;
    group.add(mesa);
  }

  // 8. Amber Desert Rally Chevron Boards
  const boardGeo = new THREE.BoxGeometry(5.2, 1.85, 0.24);
  const boardMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.desertChevron,
    emissive: 0xd97706,
    emissiveMap: textures.desertChevron,
    emissiveIntensity: 0.65,
    roughness: 0.4,
  });
  const postGeo = new THREE.CylinderGeometry(0.11, 0.11, 2.2, 6);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x2e231c, roughness: 0.7, metalness: 0.4 });
  const chevronSpots = [
    { x: 59, z: -12, ry: -Math.PI * 0.5 },
    { x: 56, z: 28, ry: -Math.PI * 0.22 },
    { x: 16, z: 49, ry: Math.PI },
    { x: -30, z: 43, ry: Math.PI * 0.18 },
    { x: -61, z: 14, ry: Math.PI * 0.48 },
    { x: -53, z: -26, ry: Math.PI * 0.72 },
  ];
  for (const s of chevronSpots) {
    const sg = new THREE.Group();
    sg.position.set(s.x, groundHeightAt(s.x, s.z, 'desert'), s.z);
    sg.rotation.y = s.ry;
    const panel = new THREE.Mesh(boardGeo, boardMat);
    panel.position.y = 1.65;
    sg.add(panel);
    const pL = new THREE.Mesh(postGeo, postMat);
    pL.position.set(-1.9, 1.0, 0);
    const pR = new THREE.Mesh(postGeo, postMat);
    pR.position.set(1.9, 1.0, 0);
    sg.add(pL, pR);
    group.add(sg);
  }

  // 9. Start/Finish Desert Rally Arch
  const arch = new THREE.Group();
  arch.position.set(12, groundHeightAt(12, -29, 'desert'), -29);
  arch.rotation.y = Math.PI * 0.48;
  const pMat = new THREE.MeshStandardMaterial({ color: 0x2d1d14, roughness: 0.5, metalness: 0.45 });
  const pGeo = new THREE.BoxGeometry(0.65, 6.2, 0.65);
  const pLeft = new THREE.Mesh(pGeo, pMat);
  pLeft.position.set(-7.5, 3.1, 0);
  const pRight = new THREE.Mesh(pGeo, pMat);
  pRight.position.set(7.5, 3.1, 0);
  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(15.6, 2.1, 0.72),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.desertBanner,
      roughness: 0.42,
    }),
  );
  banner.position.set(0, 5.4, 0);
  arch.add(pLeft, pRight, banner);
  group.add(arch);

  // 10. Adobe Desert Outpost & Nomad Tent beside Oasis
  const camp = createDesertCamp();
  const cx = -20;
  const cz = 18;
  camp.position.set(cx, groundHeightAt(cx, cz, 'desert') - 0.15, cz);
  camp.rotation.y = 0.85;
  group.add(camp);
  obstacles.push({ x: cx, z: cz, radius: 4.5 });

  // 11. Drifting Desert Hot Air Balloon
  const balloon = createDesertBalloon();
  balloon.position.set(22, 36, -64);
  group.add(balloon);

  // 12. Checkpoint Beacon & Direction Arrow
  const checkpointBeacon = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const cpRing = new THREE.Mesh(new THREE.RingGeometry(4.4, 5.3, 32), ringMat);
  cpRing.rotation.x = -Math.PI / 2;
  cpRing.position.y = 0.25;
  const cpBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(3.8, 4.6, 22, 24, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  cpBeam.position.y = 11;
  const cpHalo = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.28, 8, 28), ringMat);
  cpHalo.position.y = 3.2;
  checkpointBeacon.add(cpRing, cpBeam, cpHalo);
  checkpointBeacon.visible = false;
  group.add(checkpointBeacon);

  const arrowGeo = new THREE.ConeGeometry(0.42, 1.35, 4);
  arrowGeo.rotateX(Math.PI / 2);
  const directionArrow = new THREE.Mesh(
    arrowGeo,
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.9,
      roughness: 0.25,
    }),
  );
  directionArrow.visible = false;
  group.add(directionArrow);

  // 13. Floating Desert Dust / Sand Motes
  const dustCount = 520;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (rand() - 0.5) * 140;
    dustPos[i * 3 + 1] = rand() * 34;
    dustPos[i * 3 + 2] = (rand() - 0.5) * 140;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xf4d29a,
    map: textures.snowParticle,
    size: 0.54,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const snowPoints = new THREE.Points(dustGeo, dustMat);
  group.add(snowPoints);

  // 14. Spinning 3D Gold Coin & Fuel Can Pickups
  const pickups: PickupItem[] = [];
  const coinGeo = new THREE.CylinderGeometry(0.75, 0.75, 0.18, 16);
  coinGeo.rotateX(Math.PI / 2);
  const coinMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 0.55,
    metalness: 0.85,
    roughness: 0.2,
  });
  const canMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xb91c1c,
    emissiveIntensity: 0.35,
    roughness: 0.38,
    metalness: 0.25,
  });
  const pickupDefs: { x: number; z: number; kind: 'coin' | 'fuel' }[] = [
    { x: 24, z: -28, kind: 'coin' },
    { x: 52, z: -6, kind: 'coin' },
    { x: 46, z: 24, kind: 'fuel' },
    { x: 14, z: 42, kind: 'coin' },
    { x: -24, z: 36, kind: 'coin' },
    { x: -52, z: 8, kind: 'fuel' },
    { x: -44, z: -24, kind: 'coin' },
    { x: -12, z: -56, kind: 'coin' },
    { x: 32, z: -48, kind: 'coin' },
    { x: 28, z: 6, kind: 'coin' },
  ];
  pickupDefs.forEach((pd, idx) => {
    const g = new THREE.Group();
    const py = groundHeightAt(pd.x, pd.z, 'desert') + 1.15;
    if (pd.kind === 'coin') {
      g.add(new THREE.Mesh(coinGeo, coinMat));
    } else {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.05, 0.44), canMat);
      const handle = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.16, 0.18),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }),
      );
      handle.position.y = 0.6;
      g.add(box, handle);
    }
    g.position.set(pd.x, py, pd.z);
    group.add(g);
    pickups.push({
      id: idx,
      kind: pd.kind,
      x: pd.x,
      y: py,
      z: pd.z,
      mesh: g,
      collected: false,
      respawnTimer: 0,
    });
  });

  // 15. Campfire Smoke Plume
  const smokeCount = 22;
  const smokePos = new Float32Array(smokeCount * 3);
  for (let i = 0; i < smokeCount; i++) {
    smokePos[i * 3] = cx + 3.0 + (rand() - 0.5) * 0.6;
    smokePos[i * 3 + 1] = groundHeightAt(cx, cz, 'desert') + 1.2 + (i / smokeCount) * 8.0;
    smokePos[i * 3 + 2] = cz + 3.2 + (rand() - 0.5) * 0.6;
  }
  const smokeGeo = new THREE.BufferGeometry();
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
  const smokeMat = new THREE.PointsMaterial({
    color: 0xe6c8a8,
    map: textures.snowParticle,
    size: 1.7,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const chimneySmoke = new THREE.Points(smokeGeo, smokeMat);
  group.add(chimneySmoke);

  return {
    group,
    obstacles,
    balloon,
    skyMesh,
    checkpointBeacon,
    directionArrow,
    snowPoints,
    pickups,
    chimneySmoke,
    dispose: () => {
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
    },
  };
}
