import * as THREE from 'three';
import {
  forestTrailDist,
  groundHeightAt,
  ICE_LEVEL,
  isGoodTreeSpot,
  lakeEllipseDist,
  mountainTrailDist,
  STREAM_WATER_LEVEL,
  streamDist,
  terrainRawHeightAt,
  WORLD_TERRAIN_SIZE,
} from './terrain';
import { ProceduralTextures } from './textures';
import { StepObstacle } from './physics';

export interface PickupItem {
  id: number;
  kind: 'coin' | 'fuel';
  x: number;
  y: number;
  z: number;
  mesh: THREE.Group;
  collected: boolean;
  respawnTimer: number;
}

export interface WorldHandles {
  group: THREE.Group;
  obstacles: StepObstacle[];
  balloon: THREE.Group;
  skyMesh: THREE.Mesh;
  checkpointBeacon: THREE.Group;
  directionArrow: THREE.Mesh;
  snowPoints: THREE.Points;
  pickups: PickupItem[];
  chimneySmoke: THREE.Points;
  dispose: () => void;
}

/** Deterministic PRNG so world layout is identical across sessions and tests */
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

function createSkyDome(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(260, 28, 18);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color('#3b73b5') },
      midColor: { value: new THREE.Color('#a4c9ec') },
      horizonColor: { value: new THREE.Color('#f4e2d3') },
      sunDir: { value: new THREE.Vector3(-0.55, 0.28, -0.78).normalize() },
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
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.26, h));
        col = mix(col, topColor, smoothstep(0.22, 0.82, h));
        // Soft high-altitude alpine cirrus cloud wisps
        if (d.y > 0.04) {
          vec2 uv = d.xz / (d.y + 0.16);
          float w1 = sin(uv.x * 1.9 + sin(uv.y * 1.4) * 1.2) * cos(uv.y * 1.5 + uv.x * 0.7);
          float w2 = sin(uv.x * 4.2 - uv.y * 3.1) * 0.5;
          float clouds = smoothstep(0.28, 0.88, w1 * 0.72 + w2 * 0.35 + 0.18);
          float fade = smoothstep(0.04, 0.22, d.y) * smoothstep(0.95, 0.42, d.y);
          vec3 cloudCol = mix(horizonColor * 1.04, vec3(0.96, 0.98, 1.0), 0.72);
          col = mix(col, cloudCol, clouds * fade * 0.48);
        }
        float sunDot = max(dot(d, sunDir), 0.0);
        col += vec3(1.0, 0.91, 0.78) * pow(sunDot, 12.0) * 0.44;
        col += vec3(1.0, 0.98, 0.93) * pow(sunDot, 180.0) * 0.95;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

/** Creates a jagged fluted drooping spruce bough tier (far more realistic than a plain smooth cone) */
function makeSpruceBoughGeo(
  radius: number,
  height: number,
  yOffset: number,
  lobes: number,
  droop: number,
): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(radius, height, 18, 3);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.06) {
      const ang = Math.atan2(z, x);
      const t = 1 - (y + height * 0.5) / height; // 1 near bottom skirt, 0 near tip
      const flute = 1 + 0.24 * Math.sin(ang * lobes + y * 2.1) + 0.1 * Math.cos(ang * (lobes * 2 - 1));
      pos.setX(i, x * flute);
      pos.setZ(i, z * flute);
      pos.setY(i, y - t * droop * Math.max(0, Math.sin(ang * lobes) * 0.5 + 0.5));
    }
  }
  geo.translate(0, yOffset, 0);
  geo.computeVertexNormals();
  return geo;
}

/** Craggy noise-displaced granite boulder geometry */
function makeCraggyBoulderGeo(radius: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n =
      1 +
      0.2 * Math.sin(x * 2.8 + z * 1.9) +
      0.14 * Math.cos(y * 3.7 - x * 2.3) +
      0.08 * Math.sin(z * 5.1 + y * 4.2);
    pos.setXYZ(i, x * n, y * n * 0.88, z * n);
  }
  geo.computeVertexNormals();
  return geo;
}

function createBalloon(): THREE.Group {
  const g = new THREE.Group();
  const envMat = new THREE.MeshStandardMaterial({
    color: 0x3b8ea5,
    roughness: 0.65,
    metalness: 0.05,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xe8f4f8,
    roughness: 0.7,
  });
  const coralMat = new THREE.MeshStandardMaterial({
    color: 0xd95f4b,
    roughness: 0.65,
  });
  const env = new THREE.Mesh(new THREE.SphereGeometry(4.6, 18, 14), envMat);
  env.scale.set(1, 1.18, 1);
  env.position.y = 6;
  g.add(env);

  const band1 = new THREE.Mesh(new THREE.TorusGeometry(4.56, 0.38, 8, 22), stripeMat);
  band1.rotation.x = Math.PI / 2;
  band1.position.y = 6.2;
  g.add(band1);

  const band2 = new THREE.Mesh(new THREE.TorusGeometry(3.95, 0.28, 8, 22), coralMat);
  band2.rotation.x = Math.PI / 2;
  band2.position.y = 3.8;
  g.add(band2);

  const basket = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 1.1, 1.4),
    new THREE.MeshStandardMaterial({ color: 0x6b4f35, roughness: 0.9 }),
  );
  basket.position.y = -0.3;
  g.add(basket);

  return g;
}

function createNordicCabin(): THREE.Group {
  const cabin = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5d432e, roughness: 0.88 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x3d2a1b, roughness: 0.92 });
  const snowRoofMat = new THREE.MeshStandardMaterial({ color: 0xedf4fa, roughness: 0.84 });
  const warmWinMat = new THREE.MeshStandardMaterial({
    color: 0xffd180,
    emissive: 0xffa733,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.2, 5.2), woodMat);
  base.position.y = 1.6;
  base.castShadow = true;
  base.receiveShadow = true;
  cabin.add(base);

  const roofGeo = new THREE.ConeGeometry(5.6, 2.8, 4);
  roofGeo.rotateY(Math.PI / 4);
  const roof = new THREE.Mesh(roofGeo, darkWoodMat);
  roof.scale.set(1.06, 1, 0.86);
  roof.position.y = 4.45;
  roof.castShadow = true;
  cabin.add(roof);

  const snowCap = new THREE.Mesh(roofGeo, snowRoofMat);
  snowCap.scale.set(1.08, 0.42, 0.88);
  snowCap.position.y = 5.28;
  cabin.add(snowCap);

  // Warm cabin windows
  for (const sx of [-1.7, 1.7]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.95, 0.14), warmWinMat);
    win.position.set(sx, 1.85, 2.62);
    cabin.add(win);
  }
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.9, 0.16), darkWoodMat);
  door.position.set(0, 0.95, 2.62);
  cabin.add(door);

  const chimney = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 2.5, 0.9),
    new THREE.MeshStandardMaterial({ color: 0x5c646d, roughness: 0.9 }),
  );
  chimney.position.set(2.0, 4.4, -1.0);
  cabin.add(chimney);

  return cabin;
}

export function buildWorld(textures: ProceduralTextures): WorldHandles {
  const group = new THREE.Group();
  const obstacles: StepObstacle[] = [];
  const rand = mulberry32(42026);

  // 1. Sky Dome
  const skyMesh = createSkyDome();
  group.add(skyMesh);

  // 2. High-Resolution Heightfield Terrain with Vertex-Color Biome & Sun-Relief Blending
  const segs = 192;
  const terrainGeo = new THREE.PlaneGeometry(WORLD_TERRAIN_SIZE, WORLD_TERRAIN_SIZE, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const cSnowBright = new THREE.Color('#edf4fa');
  const cSnowShadow = new THREE.Color('#8ba8c4');
  const cRock = new THREE.Color('#303842');
  const cRockStrata = new THREE.Color('#4d5866');
  const cRockSnow = new THREE.Color('#6b7b8c');
  const cMud = new THREE.Color('#503a2a');
  const cMudDark = new THREE.Color('#2f2017');
  const cStreamBed = new THREE.Color('#2c3c4c');
  const cTemp = new THREE.Color();
  const sunX = -0.55;
  const sunY = 0.34;
  const sunZ = -0.76;

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const h = terrainRawHeightAt(x, z);
    posAttr.setY(i, h);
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
    const sunDot = Math.max(0, Math.min(1, (nx * sunX + ny * sunY + nz * sunZ) * 0.7 + 0.52));

    const lakeD = lakeEllipseDist(x, z);
    const tDist = forestTrailDist(x, z);
    const sDist = streamDist(x, z);
    const mDist = mountainTrailDist(x, z);

    // Rich sunlit vs cool blue-shadow snow drifts
    const nVal = 0.5 + 0.5 * Math.sin(x * 0.08 + z * 0.07) * Math.cos(x * 0.035 - z * 0.05);
    cTemp.copy(cSnowShadow).lerp(cSnowBright, 0.32 + nVal * 0.32 + sunDot * 0.42);

    // Crisp dark granite cliff outcrops with subtle organic rock variations
    if (slope > 0.25) {
      const rockMix = Math.min(1, (slope - 0.25) / 0.24);
      const band = 0.5 + 0.5 * Math.sin(y * 0.9 + x * 0.18 + z * 0.14);
      const cliffCol = cRock.clone().lerp(y > 14 ? cRockSnow : cRockStrata, band * 0.34);
      cTemp.lerp(cliffCol, rockMix * 0.92);
    }

    // Rutted wet mud/gravel forest off-road path
    if (tDist < 6.4 && lakeD > 1.05) {
      const mudMix = 1 - Math.min(1, Math.max(0, (tDist - 2.3) / 4.1));
      const rut = 0.5 + 0.5 * Math.sin(tDist * 3.1);
      const mudCol = cMud.clone().lerp(cMudDark, rut * 0.62);
      cTemp.lerp(mudCol, mudMix * 0.92);
    }

    // Packed snow track along the mountain ridge
    if (mDist < 5.0 && lakeD > 1.08) {
      const ridgeMix = 1 - Math.min(1, Math.max(0, (mDist - 2.0) / 3.0));
      cTemp.lerp(new THREE.Color('#c2d3e3'), ridgeMix * 0.58);
    }

    // Rocky wet stream bed
    if (sDist < 4.5 && y < 0.7) {
      const stMix = 1 - Math.min(1, Math.max(0, (sDist - 2.0) / 2.5));
      cTemp.lerp(cStreamBed, stMix * 0.9);
    }

    colors[i * 3] = cTemp.r;
    colors[i * 3 + 1] = cTemp.g;
    colors[i * 3 + 2] = cTemp.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.03,
    bumpMap: textures.snowBump,
    bumpScale: 0.24,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // 3. Glossy Reflective Deep Glacial Frozen Ice Lake
  const iceShape = new THREE.CircleGeometry(54, 64);
  iceShape.rotateX(-Math.PI / 2);
  const iceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.iceAlbedo,
    roughnessMap: textures.iceRoughness,
    roughness: 0.24,
    metalness: 0.08,
    envMapIntensity: 0.36,
  });
  const iceMesh = new THREE.Mesh(iceShape, iceMat);
  iceMesh.position.y = ICE_LEVEL;
  iceMesh.receiveShadow = true;
  group.add(iceMesh);

  // 4. Shiny Frozen Rocky Stream ribbon in the forest valley
  const streamPts = [
    new THREE.Vector3(-46, STREAM_WATER_LEVEL, 22),
    new THREE.Vector3(-62, STREAM_WATER_LEVEL, 8),
    new THREE.Vector3(-73, STREAM_WATER_LEVEL, -10),
    new THREE.Vector3(-67, STREAM_WATER_LEVEL, -36),
    new THREE.Vector3(-48, STREAM_WATER_LEVEL, -58),
    new THREE.Vector3(-22, STREAM_WATER_LEVEL, -64),
    new THREE.Vector3(-2, STREAM_WATER_LEVEL, -52),
  ];
  const streamCurve = new THREE.CatmullRomCurve3(streamPts);
  const streamGeo = new THREE.TubeGeometry(streamCurve, 44, 3.3, 6, false);
  streamGeo.scale(1, 0.08, 1);
  const streamMat = new THREE.MeshPhysicalMaterial({
    color: 0x6ea6c4,
    roughness: 0.12,
    metalness: 0.16,
    clearcoat: 1.0,
    opacity: 0.86,
    transparent: true,
  });
  const streamMesh = new THREE.Mesh(streamGeo, streamMat);
  streamMesh.position.y = STREAM_WATER_LEVEL;
  streamMesh.receiveShadow = true;
  group.add(streamMesh);

  // 5. Instanced Frosted Pine / Spruce Forest (4 composite parts: trunk + 3 layered snow-tipped cones)
  const treePositions: { x: number; y: number; z: number; s: number; rot: number }[] = [];
  let attempts = 0;
  while (treePositions.length < 245 && attempts < 2600) {
    attempts++;
    const x = (rand() * 2 - 1) * 124;
    const z = (rand() * 2 - 1) * 124;
    if (!isGoodTreeSpot(x, z)) continue;

    // Slight spacing check near playable core so cars weave smoothly
    const distR = Math.hypot(x, z);
    const minSpace = distR < 70 ? 5.6 : 4.2;
    let tooClose = false;
    for (let i = 0; i < treePositions.length; i++) {
      const p = treePositions[i];
      if ((p.x - x) ** 2 + (p.z - z) ** 2 < minSpace * minSpace) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const s = 0.82 + rand() * 0.65;
    const y = groundHeightAt(x, z);
    treePositions.push({ x, y, z, s, rot: rand() * Math.PI * 2 });
    if (distR < 94) {
      obstacles.push({ x, z, radius: 0.72 * s });
    }
  }

  const count = treePositions.length;
  const trunkGeo = new THREE.CylinderGeometry(0.14, 0.36, 4.2, 7);
  trunkGeo.translate(0, 2.1, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3f2d21, roughness: 0.96 });

  // 4 staggered jagged fluted spruce bough tiers + matching snow blankets nestled onto each tier
  const tier1Geo = makeSpruceBoughGeo(2.85, 3.6, 3.8, 7, 0.55);
  const tier2Geo = makeSpruceBoughGeo(2.3, 3.3, 5.7, 7, 0.46);
  const tier3Geo = makeSpruceBoughGeo(1.7, 2.9, 7.5, 6, 0.36);
  const tier4Geo = makeSpruceBoughGeo(1.05, 2.4, 9.1, 5, 0.24);

  const snow1Geo = makeSpruceBoughGeo(2.6, 1.15, 4.95, 7, 0.38);
  const snow2Geo = makeSpruceBoughGeo(2.08, 1.05, 6.75, 7, 0.3);
  const snow3Geo = makeSpruceBoughGeo(1.5, 0.98, 8.35, 6, 0.24);

  const pineMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, flatShading: true });
  const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xeaf2fa, roughness: 0.85, flatShading: true });

  const instTrunk = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const instT1 = new THREE.InstancedMesh(tier1Geo, pineMat, count);
  const instT2 = new THREE.InstancedMesh(tier2Geo, pineMat, count);
  const instT3 = new THREE.InstancedMesh(tier3Geo, pineMat, count);
  const instT4 = new THREE.InstancedMesh(tier4Geo, pineMat, count);
  const instS1 = new THREE.InstancedMesh(snow1Geo, snowCapMat, count);
  const instS2 = new THREE.InstancedMesh(snow2Geo, snowCapMat, count);
  const instS3 = new THREE.InstancedMesh(snow3Geo, snowCapMat, count);

  instT1.castShadow = true;
  instT2.castShadow = true;
  instT3.castShadow = true;
  instT1.receiveShadow = true;
  instS1.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const p = treePositions[i];
    const leanX = (rand() - 0.5) * 0.06;
    const leanZ = (rand() - 0.5) * 0.06;
    dummy.position.set(p.x, p.y - 0.22, p.z);
    dummy.rotation.set(leanX, p.rot, leanZ);
    dummy.scale.setScalar(p.s);
    dummy.updateMatrix();

    instTrunk.setMatrixAt(i, dummy.matrix);
    instT1.setMatrixAt(i, dummy.matrix);
    instT2.setMatrixAt(i, dummy.matrix);
    instT3.setMatrixAt(i, dummy.matrix);
    instT4.setMatrixAt(i, dummy.matrix);
    instS1.setMatrixAt(i, dummy.matrix);
    instS2.setMatrixAt(i, dummy.matrix);
    instS3.setMatrixAt(i, dummy.matrix);

    // Rich deep boreal forest greens contrasting starkly against winter snow
    const tone = 0.72 + rand() * 0.34;
    tint.setRGB(0.055 * tone, 0.145 * tone, 0.115 * tone);
    instT1.setColorAt(i, tint);
    tint.setRGB(0.075 * tone, 0.185 * tone, 0.145 * tone);
    instT2.setColorAt(i, tint);
    tint.setRGB(0.095 * tone, 0.22 * tone, 0.175 * tone);
    instT3.setColorAt(i, tint);
    tint.setRGB(0.12 * tone, 0.26 * tone, 0.21 * tone);
    instT4.setColorAt(i, tint);
  }

  for (const im of [instTrunk, instT1, instT2, instT3, instT4, instS1, instS2, instS3]) {
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
    group.add(im);
  }

  // 6. Instanced Craggy Snow-Dusted Alpine Granite Boulders + Fallen Logs
  const rockGeo = makeCraggyBoulderGeo(1.18);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.94,
    metalness: 0.04,
    flatShading: true,
  });
  const rockPositions: { x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number }[] = [];

  for (let i = 0; i < 115; i++) {
    const a = rand() * Math.PI * 2;
    const isStreamRock = i < 32;
    let x: number;
    let z: number;
    if (isStreamRock) {
      const t = rand();
      const pt = streamCurve.getPoint(t);
      const side = rand() > 0.5 ? 1 : -1;
      x = pt.x + side * (2.5 + rand() * 3.2);
      z = pt.z + (rand() - 0.5) * 3.2;
    } else {
      const rad = 45 + rand() * 62;
      x = Math.cos(a) * rad;
      z = Math.sin(a) * rad;
      if (lakeEllipseDist(x, z) < 1.07 || forestTrailDist(x, z) < 5.0 || mountainTrailDist(x, z) < 5.2) continue;
    }
    const y = groundHeightAt(x, z);
    const sx = 0.72 + rand() * 1.45;
    const sy = 0.48 + rand() * 0.88;
    const sz = 0.72 + rand() * 1.35;
    rockPositions.push({ x, y, z, sx, sy, sz, ry: rand() * Math.PI * 2 });
    if (Math.hypot(x, z) < 92 && !isStreamRock && Math.max(sx, sz) > 1.25) {
      obstacles.push({ x, z, radius: 0.95 * Math.max(sx, sz) });
    }
  }

  const instRocks = new THREE.InstancedMesh(rockGeo, rockMat, rockPositions.length);
  const instRockSnow = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.95, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.42),
    snowCapMat,
    rockPositions.length,
  );
  instRocks.castShadow = true;
  instRocks.receiveShadow = true;
  for (let i = 0; i < rockPositions.length; i++) {
    const r = rockPositions[i];
    dummy.position.set(r.x, r.y + r.sy * 0.22, r.z);
    dummy.rotation.set(rand() * 0.25, r.ry, rand() * 0.25);
    dummy.scale.set(r.sx, r.sy, r.sz);
    dummy.updateMatrix();
    instRocks.setMatrixAt(i, dummy.matrix);
    // Snow cap perched atop each boulder
    dummy.position.set(r.x, r.y + r.sy * 0.34, r.z);
    dummy.scale.set(r.sx * 0.96, r.sy * 0.88, r.sz * 0.96);
    dummy.updateMatrix();
    instRockSnow.setMatrixAt(i, dummy.matrix);
    const shade = 0.26 + rand() * 0.2;
    tint.setRGB(shade, shade * 1.04, shade * 1.12);
    instRocks.setColorAt(i, tint);
  }
  instRocks.instanceMatrix.needsUpdate = true;
  if (instRocks.instanceColor) instRocks.instanceColor.needsUpdate = true;
  instRockSnow.instanceMatrix.needsUpdate = true;
  instRocks.computeBoundingSphere();
  instRockSnow.computeBoundingSphere();
  group.add(instRocks, instRockSnow);

  // 7. Glowing Red Chevron Rally Boards around the Frozen Lake (Screenshot 1 signature!)
  const boardGeo = new THREE.BoxGeometry(5.2, 1.85, 0.24);
  const boardMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.chevronSign,
    emissive: 0xd92626,
    emissiveMap: textures.chevronSign,
    emissiveIntensity: 0.85,
    roughness: 0.35,
  });
  const postGeo = new THREE.CylinderGeometry(0.11, 0.11, 2.2, 6);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.6, metalness: 0.6 });

  const chevronSpots = [
    { x: 40.5, z: -12, ry: -Math.PI * 0.62 },
    { x: 42.5, z: 6, ry: -Math.PI * 0.45 },
    { x: 30, z: 25, ry: -Math.PI * 0.18 },
    { x: -24, z: 28, ry: Math.PI * 0.18 },
    { x: -39, z: 10, ry: Math.PI * 0.42 },
    { x: -36, z: -14, ry: Math.PI * 0.62 },
    { x: 24, z: -26, ry: -Math.PI * 0.84 },
    { x: -12, z: -30, ry: Math.PI * 0.94 },
  ];
  for (const s of chevronSpots) {
    const sg = new THREE.Group();
    const y = groundHeightAt(s.x, s.z);
    sg.position.set(s.x, y, s.z);
    sg.rotation.y = s.ry;
    const panel = new THREE.Mesh(boardGeo, boardMat);
    panel.position.y = 1.65;
    panel.castShadow = true;
    sg.add(panel);
    const pL = new THREE.Mesh(postGeo, postMat);
    pL.position.set(-1.9, 1.0, 0);
    const pR = new THREE.Mesh(postGeo, postMat);
    pR.position.set(1.9, 1.0, 0);
    sg.add(pL, pR);
    group.add(sg);
  }

  // 8. Start/Finish Rally Arch framed cleanly ahead along the frozen lake straight
  const arch = new THREE.Group();
  arch.position.set(16, ICE_LEVEL, -24);
  arch.rotation.y = Math.PI * 0.42;
  const pillarGeo = new THREE.BoxGeometry(0.65, 6.2, 0.65);
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x162436, roughness: 0.45, metalness: 0.55 });
  const pLeft = new THREE.Mesh(pillarGeo, pillarMat);
  pLeft.position.set(-7.5, 3.1, 0);
  pLeft.castShadow = true;
  const pRight = new THREE.Mesh(pillarGeo, pillarMat);
  pRight.position.set(7.5, 3.1, 0);
  pRight.castShadow = true;
  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(15.6, 2.1, 0.72),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.startBanner,
      roughness: 0.4,
      metalness: 0.15,
    }),
  );
  banner.position.set(0, 5.4, 0);
  banner.castShadow = true;
  arch.add(pLeft, pRight, banner);
  group.add(arch);

  // 9. Nordic Timber Lodge beside the frozen lake shore
  const cabin = createNordicCabin();
  const cx = -28;
  const cz = 38;
  cabin.position.set(cx, groundHeightAt(cx, cz) - 0.15, cz);
  cabin.rotation.y = 0.65;
  group.add(cabin);
  obstacles.push({ x: cx, z: cz, radius: 4.5 });

  // 10. Drifting Hot Air Balloon landmark (Screenshot 1!)
  const balloon = createBalloon();
  balloon.position.set(16, 36, -68);
  group.add(balloon);

  // 11. Active Checkpoint Glowing Gate Beacon
  const checkpointBeacon = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const cpRing = new THREE.Mesh(new THREE.RingGeometry(4.4, 5.3, 32), ringMat);
  cpRing.rotation.x = -Math.PI / 2;
  cpRing.position.y = 0.25;
  const cpBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(3.8, 4.6, 22, 24, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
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

  // 12. Floating directional arrow above player car pointing to next checkpoint
  const arrowGeo = new THREE.ConeGeometry(0.42, 1.35, 4);
  arrowGeo.rotateX(Math.PI / 2);
  const directionArrow = new THREE.Mesh(
    arrowGeo,
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.9,
      roughness: 0.25,
    }),
  );
  directionArrow.visible = false;
  group.add(directionArrow);

  // 13. Falling Snowflakes Particle Field
  const snowCount = 720;
  const snowPos = new Float32Array(snowCount * 3);
  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = (rand() - 0.5) * 140;
    snowPos[i * 3 + 1] = rand() * 44;
    snowPos[i * 3 + 2] = (rand() - 0.5) * 140;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowMat = new THREE.PointsMaterial({
    color: 0xffffff,
    map: textures.snowParticle,
    size: 0.62,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  group.add(snowPoints);

  // 14. Orange Alpine Snow Guide Poles along Forest Mud Trail & Mountain Ridge
  const poleGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.9, 6);
  poleGeo.translate(0, 0.95, 0);
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xc2410c,
    emissiveIntensity: 0.35,
    roughness: 0.45,
  });
  const trailPoleCoords: [number, number][] = [
    [-39, 10], [-45, 2], [-56, -8], [-64, -18], [-53, -30], [-44, -44], [-26, -50], [-8, -46],
    [45, 24], [58, 28], [67, 16], [71, 2], [69, -16], [60, -32], [44, -46], [30, -38],
  ];
  const instPoles = new THREE.InstancedMesh(poleGeo, poleMat, trailPoleCoords.length);
  for (let i = 0; i < trailPoleCoords.length; i++) {
    const [px, pz] = trailPoleCoords[i];
    dummy.position.set(px, groundHeightAt(px, pz) - 0.1, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    instPoles.setMatrixAt(i, dummy.matrix);
  }
  instPoles.instanceMatrix.needsUpdate = true;
  instPoles.computeBoundingSphere();
  group.add(instPoles);

  // 15. Spinning 3D Gold Coin (+$25) & Fuel Can (+32%) Pickups across Lake, Forest & Ridge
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
    // Frozen Lake drift line coins
    { x: 12, z: -10, kind: 'coin' },
    { x: 26, z: 4, kind: 'coin' },
    { x: 12, z: 18, kind: 'coin' },
    { x: -12, z: 16, kind: 'coin' },
    { x: -24, z: -4, kind: 'coin' },
    { x: -16, z: 6, kind: 'fuel' },
    // Forest mud trail & icy stream pickups
    { x: -48, z: 4, kind: 'coin' },
    { x: -60, z: -20, kind: 'fuel' },
    { x: -44, z: -46, kind: 'coin' },
    { x: -22, z: -52, kind: 'coin' },
    // Mountain ridge rewards
    { x: 56, z: 28, kind: 'coin' },
    { x: 72, z: 4, kind: 'fuel' },
    { x: 66, z: -24, kind: 'coin' },
    { x: 46, z: -48, kind: 'coin' },
  ];
  pickupDefs.forEach((pd, idx) => {
    const g = new THREE.Group();
    const py = groundHeightAt(pd.x, pd.z) + 1.15;
    if (pd.kind === 'coin') {
      const m = new THREE.Mesh(coinGeo, coinMat);
      g.add(m);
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

  // 16. Cozy rising chimney smoke puffs from the Nordic timber cabin
  const smokeCount = 24;
  const smokePos = new Float32Array(smokeCount * 3);
  for (let i = 0; i < smokeCount; i++) {
    smokePos[i * 3] = cx + 1.4 + (rand() - 0.5) * 0.6;
    smokePos[i * 3 + 1] = groundHeightAt(cx, cz) + 5.6 + (i / smokeCount) * 8.5;
    smokePos[i * 3 + 2] = cz - 0.8 + (rand() - 0.5) * 0.6;
  }
  const smokeGeo = new THREE.BufferGeometry();
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
  const smokeMat = new THREE.PointsMaterial({
    color: 0xeef3f8,
    map: textures.snowParticle,
    size: 1.9,
    transparent: true,
    opacity: 0.42,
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
