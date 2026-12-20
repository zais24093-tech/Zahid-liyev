import * as THREE from 'three';
import {
  CITY_ROAD_COORDS,
  cityOffRoadLoopDist,
  cityRoadHalfWidth,
  groundHeightAt,
  isCityOffRoadParkAt,
  OPEN_WORLD_TERRAIN_SIZE,
  openWorldRawHeightAt,
  smoothstep,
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

function createCitySkyDome(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(880, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color('#1d56a0') },
      midColor: { value: new THREE.Color('#7db8eb') },
      horizonColor: { value: new THREE.Color('#f7e7d2') },
      sunDir: { value: new THREE.Vector3(-0.52, 0.36, -0.78).normalize() },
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
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.28, h));
        col = mix(col, topColor, smoothstep(0.24, 0.84, h));
        if (d.y > 0.03) {
          vec2 uv = d.xz / (d.y + 0.14);
          float w1 = sin(uv.x * 1.5 + sin(uv.y * 1.2) * 1.1) * cos(uv.y * 1.3 + uv.x * 0.5);
          float w2 = sin(uv.x * 3.6 - uv.y * 2.8) * 0.42;
          float clouds = smoothstep(0.28, 0.86, w1 * 0.72 + w2 * 0.34 + 0.16);
          float fade = smoothstep(0.03, 0.2, d.y) * smoothstep(0.95, 0.42, d.y);
          vec3 cloudCol = mix(horizonColor * 1.05, vec3(0.99, 0.995, 1.0), 0.78);
          col = mix(col, cloudCol, clouds * fade * 0.48);
        }
        float sunDot = max(dot(d, sunDir), 0.0);
        col += vec3(1.0, 0.91, 0.74) * pow(sunDot, 12.0) * 0.48;
        col += vec3(1.0, 0.98, 0.92) * pow(sunDot, 180.0) * 1.05;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

/** High-resolution procedural dark asphalt with aggregate speckle and subtle tire wear */
function makeAsphaltTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#2d323b';
    ctx.fillRect(0, 0, 256, 256);
    const rng = mulberry32(101);
    for (let i = 0; i < 6500; i++) {
      const x = Math.floor(rng() * 256);
      const y = Math.floor(rng() * 256);
      const v = 34 + Math.floor(rng() * 28);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      ctx.fillRect(x, y, 2, 2);
    }
    // Subtle darker wheel-track polish strips
    ctx.fillStyle = 'rgba(18,22,28,0.28)';
    ctx.fillRect(42, 0, 26, 256);
    ctx.fillRect(188, 0, 26, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 42);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Architectural paving stone texture for sidewalks and central plazas */
function makeSidewalkTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#c8ccd2';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#9aa1ab';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 128; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 128);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(128, i);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Generates realistic skyscraper glass curtain-wall / modern apartment facade texture */
function makeBuildingFacadeTexture(style: 0 | 1 | 2 | 3): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const w = 256;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  const ec = document.createElement('canvas');
  ec.width = w;
  ec.height = h;
  const ectx = ec.getContext('2d');

  const rng = mulberry32(400 + style * 97);

  if (ctx && ectx) {
    // Base cladding & mullion tones
    const baseColors = ['#1b2c44', '#22262e', '#b9a38c', '#183834'];
    const bandColors = ['#263d5e', '#3c362c', '#9e846c', '#1f4f48'];
    const glassDay = ['#6aa7d8', '#46617d', '#3e627a', '#55b0a4'];
    const glassDark = ['#294c70', '#233242', '#263a4c', '#1f5452'];

    ctx.fillStyle = baseColors[style];
    ctx.fillRect(0, 0, w, h);
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, w, h);

    const cols = style === 2 ? 6 : 8;
    const rows = style === 2 ? 14 : 20;
    const cellW = w / cols;
    const cellH = h / rows;

    for (let r = 0; r < rows; r++) {
      // Floor slab band
      ctx.fillStyle = bandColors[style];
      ctx.fillRect(0, r * cellH, w, Math.max(4, cellH * 0.22));
      for (let col = 0; col < cols; col++) {
        const px = col * cellW + 3;
        const py = r * cellH + Math.max(5, cellH * 0.26);
        const pw = cellW - 6;
        const ph = cellH - Math.max(8, cellH * 0.34);

        const reflect = rng() > 0.35;
        ctx.fillStyle = reflect ? glassDay[style] : glassDark[style];
        ctx.fillRect(px, py, pw, ph);

        // Diagonal sky reflection sheen streak
        if (reflect) {
          ctx.fillStyle = 'rgba(255,255,255,0.22)';
          ctx.fillRect(px, py, pw * 0.38, ph);
        }

        // Occasional warm interior office/apartment light for evening & dusk realism
        if (rng() > 0.68) {
          const warm = rng() > 0.3 ? '#ffe1a6' : '#c8e8ff';
          ectx.fillStyle = warm;
          ectx.fillRect(px + 2, py + 2, pw - 4, ph - 4);
        }
      }
    }

    // Gold/cyan accent stripe near upper floors
    if (style === 1 || style === 3) {
      ctx.fillStyle = style === 1 ? '#d4a028' : '#10b981';
      ctx.fillRect(0, 18, w, 6);
      ectx.fillStyle = style === 1 ? '#f59e0b' : '#34d399';
      ectx.fillRect(0, 18, w, 6);
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;

  const emissiveMap = new THREE.CanvasTexture(ec);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.colorSpace = THREE.SRGBColorSpace;

  return { map, emissiveMap };
}

function makeBannerTexture(text: string, bg: string, accent: string, checkered = false): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 80;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 80);
    if (checkered) {
      for (let r = 0; r < 5; r++) {
        for (let k = 0; k < 4; k++) {
          ctx.fillStyle = (r + k) % 2 === 0 ? '#ffffff' : '#0f172a';
          ctx.fillRect(k * 16, r * 16, 16, 16);
          ctx.fillRect(448 + k * 16, r * 16, 16, 16);
        }
      }
    }
    ctx.fillStyle = accent;
    ctx.fillRect(checkered ? 64 : 0, 0, checkered ? 384 : 512, 7);
    ctx.fillRect(checkered ? 64 : 0, 73, checkered ? 384 : 512, 7);
    ctx.fillStyle = '#f8fafc';
    ctx.font = checkered ? 'bold 25px sans-serif' : 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 41, checkered ? 356 : 480);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGantry(
  text: string,
  span: number,
  bg: string,
  accent: string,
  checkered = true,
): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.36, metalness: 0.82 });
  const bannerTex = makeBannerTexture(text, bg, accent, checkered);
  const bannerMat = new THREE.MeshStandardMaterial({
    map: bannerTex,
    roughness: 0.35,
    metalness: 0.12,
    emissive: new THREE.Color(accent),
    emissiveIntensity: 0.18,
  });
  const half = span * 0.5;
  for (const sx of [-half, half]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 8.2, 10), steelMat);
    leg.position.set(sx, 4.1, 0);
    leg.castShadow = true;
    g.add(leg);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.64, 0.38, 10), steelMat);
    base.position.set(sx, 0.19, 0);
    g.add(base);
  }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(span + 1.4, 2.0, 0.65), bannerMat);
  bar.position.set(0, 7.6, 0);
  bar.castShadow = true;
  g.add(bar);
  return g;
}

function makePalmTree(scale: number): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7a5636, roughness: 0.92 });
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x5c3e24, roughness: 0.95 });
  const frondMatDark = new THREE.MeshStandardMaterial({
    color: 0x266b36,
    roughness: 0.68,
    side: THREE.DoubleSide,
  });
  const frondMatBright = new THREE.MeshStandardMaterial({
    color: 0x3b8c47,
    roughness: 0.62,
    side: THREE.DoubleSide,
  });
  const nutMat = new THREE.MeshStandardMaterial({ color: 0x5b361a, roughness: 0.8 });

  // Tapered gently curving trunk with realistic bark rings
  const segs = 7;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.22 * scale, 2.2 * scale, 0.1 * scale),
    new THREE.Vector3(0.55 * scale, 4.6 * scale, 0.18 * scale),
    new THREE.Vector3(0.68 * scale, 6.4 * scale, 0.14 * scale),
  ]);
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const p0 = curve.getPoint(t0);
    const p1 = curve.getPoint(t1);
    const mid = p0.clone().add(p1).multiplyScalar(0.5);
    const dir = p1.clone().sub(p0);
    const len = dir.length();
    const rBot = (0.34 - t0 * 0.14) * scale;
    const rTop = (0.34 - t1 * 0.14) * scale;
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(rTop, rBot, len * 1.06, 9),
      i % 2 === 0 ? trunkMat : ringMat,
    );
    seg.position.copy(mid);
    seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    seg.castShadow = true;
    seg.receiveShadow = true;
    g.add(seg);
  }

  // Crown anchored cleanly at the exact tip of the trunk (local space = zero offset bugs!)
  const crown = new THREE.Group();
  crown.position.copy(curve.getPoint(1));
  g.add(crown);

  // Small cluster of coconuts/dates tucked snugly beneath fronds
  for (let n = 0; n < 4; n++) {
    const na = (n / 4) * Math.PI * 2 + 0.3;
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.2 * scale, 7, 6), nutMat);
    nut.position.set(Math.cos(na) * 0.24 * scale, -0.22 * scale, Math.sin(na) * 0.24 * scale);
    crown.add(nut);
  }

  // Reusable tapered curved feather-frond blade geometry anchored at origin (0,0,0) pointing +Z
  const buildFrondBlade = (length: number, maxWidth: number, droop: number): THREE.BufferGeometry => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.quadraticCurveTo(maxWidth * 0.55, length * 0.35, maxWidth * 0.42, length * 0.68);
    s.quadraticCurveTo(maxWidth * 0.18, length * 0.9, 0, length);
    s.quadraticCurveTo(-maxWidth * 0.18, length * 0.9, -maxWidth * 0.42, length * 0.68);
    s.quadraticCurveTo(-maxWidth * 0.55, length * 0.35, 0, 0);

    const geo = new THREE.ShapeGeometry(s, 10);
    geo.rotateX(Math.PI / 2); // lie flat along +Z
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      const u = Math.max(0, Math.min(1, lz / length));
      // Graceful upward arch near trunk fading into drooping tip + subtle V-fold cross-section
      const archY = Math.sin(u * Math.PI) * length * 0.22 - u * u * droop;
      const vFold = Math.abs(lx) * 0.28;
      pos.setY(i, archY - vFold);
    }
    geo.computeVertexNormals();
    return geo;
  };

  const upperGeo = buildFrondBlade(3.0 * scale, 0.92 * scale, 1.05 * scale);
  const lowerGeo = buildFrondBlade(3.65 * scale, 1.05 * scale, 1.95 * scale);

  // Two lush alternating tiers (5 upper upright + 6 lower sweeping drooping fronds)
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const f = new THREE.Mesh(lowerGeo, frondMatDark);
    f.rotation.y = ang;
    f.rotation.x = 0.08;
    f.castShadow = true;
    crown.add(f);
  }
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2 + 0.31;
    const f = new THREE.Mesh(upperGeo, frondMatBright);
    f.rotation.y = ang;
    f.rotation.x = -0.34;
    f.castShadow = true;
    crown.add(f);
  }

  return g;
}

function makeStreetTree(scale: number): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18 * scale, 0.26 * scale, 2.8 * scale, 7),
    new THREE.MeshStandardMaterial({ color: 0x5c3e26, roughness: 0.92 }),
  );
  trunk.position.y = 1.4 * scale;
  trunk.castShadow = true;
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x2d6e3a, roughness: 0.82 });
  const c1 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.65 * scale, 1), canopyMat);
  c1.position.set(0, 3.6 * scale, 0);
  c1.scale.set(1.15, 0.88, 1.15);
  c1.castShadow = true;
  const c2 = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.15 * scale, 1),
    new THREE.MeshStandardMaterial({ color: 0x3b8546, roughness: 0.8 }),
  );
  c2.position.set(0.6 * scale, 4.3 * scale, -0.3 * scale);
  g.add(trunk, c1, c2);
  return g;
}

function makeBalloon(): THREE.Group {
  const g = new THREE.Group();
  const env = new THREE.Mesh(
    new THREE.SphereGeometry(5.6, 18, 14),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.5 }),
  );
  env.scale.set(1, 1.18, 1.42);
  const finMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 });
  for (const sy of [-2.4, 2.4]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.4, 2.6, 3.8), finMat);
    fin.position.set(0, sy, -5.6);
    g.add(fin);
  }
  const gondola = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 1.4, 3.4),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.7 }),
  );
  gondola.position.y = -6.8;
  g.add(env, gondola);
  return g;
}

export function buildOpenWorld(textures: ProceduralTextures): WorldHandles {
  const group = new THREE.Group();
  const obstacles: StepObstacle[] = [];
  const pickups: PickupItem[] = [];
  const rng = mulberry32(20260777);

  const skyMesh = createCitySkyDome();
  group.add(skyMesh);

  // Terrain mesh (flat city foundation + sculpted SE Off-Road Rally Park + outer green hills)
  const segs = 184;
  const terrainGeo = new THREE.PlaneGeometry(
    OPEN_WORLD_TERRAIN_SIZE,
    OPEN_WORLD_TERRAIN_SIZE,
    segs,
    segs,
  );
  terrainGeo.rotateX(-Math.PI / 2);

  const pos = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const cTmp = new THREE.Color();
  const cCityPad = new THREE.Color('#b8bcc2');
  const cGrass = new THREE.Color('#3b7a42');
  const cGrassDark = new THREE.Color('#2a5b32');
  const cDirtTrack = new THREE.Color('#b37c48');
  const cMudPit = new THREE.Color('#5a3d28');
  const cParkGrass = new THREE.Color('#3f8a47');
  const cHillRock = new THREE.Color('#64748b');
  const cCoastSand = new THREE.Color('#e6d2a2');

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = openWorldRawHeightAt(x, z);
    pos.setY(i, y);

    if (z > 290 && z < 305) {
      cTmp.copy(cCoastSand);
    } else if (isCityOffRoadParkAt(x, z)) {
      const loopD = cityOffRoadLoopDist(x, z);
      const mudD = Math.hypot(x - 99, z - 128);
      cTmp.copy(cParkGrass);
      if (loopD < 7.5) {
        cTmp.lerp(cDirtTrack, 1 - smoothstep(3.2, 7.5, loopD));
      }
      if (mudD < 8.5) {
        cTmp.lerp(cMudPit, (1 - smoothstep(3.0, 8.5, mudD)) * 0.9);
      }
    } else if (Math.abs(x) <= 298 && Math.abs(z) <= 298) {
      cTmp.copy(cCityPad);
    } else {
      const micro = 0.5 + 0.5 * Math.sin(x * 0.06 + z * 0.055);
      cTmp.copy(cGrass).lerp(cGrassDark, micro * 0.55);
      if (y > 18) cTmp.lerp(cHillRock, smoothstep(18, 36, y) * 0.5);
    }

    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.04,
    bumpMap: textures.snowBump,
    bumpScale: 0.14,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // Sparkling coastal bay sea beyond the southern promenade
  const seaMat = new THREE.MeshPhysicalMaterial({
    color: 0x0ea5c6,
    roughness: 0.08,
    metalness: 0.18,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.88,
  });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(980, 190), seaMat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(0, -0.32, 398);
  group.add(sea);

  // Concrete seawall promenade ledge & white railings
  const seawallMat = new THREE.MeshStandardMaterial({ color: 0xd0d4da, roughness: 0.78 });
  const seawall = new THREE.Mesh(new THREE.BoxGeometry(600, 1.4, 2.4), seawallMat);
  seawall.position.set(0, 0.25, 294);
  seawall.receiveShadow = true;
  group.add(seawall);

  // Asphalt Road Network (raised slightly y=0.04 with polygonOffset so zero z-fighting)
  const asphaltTex = makeAsphaltTexture();
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughness: 0.68,
    metalness: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const roadLineWhite = new THREE.MeshBasicMaterial({
    color: 0xf1f5f9,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const roadLineYellow = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const curbRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.7 });
  const curbWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });
  const sidewalkTex = makeSidewalkTexture();
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: sidewalkTex,
    roughness: 0.84,
    metalness: 0.04,
  });

  // Render N-S and E-W asphalt avenues (7x7 grid creating 6x6 large city blocks + outer Grand Ring)
  for (const c of CITY_ROAD_COORDS) {
    const hw = cityRoadHalfWidth(c);
    const w = hw * 2;
    const len = 580;

    // N-S avenue
    const roadNS = new THREE.Mesh(new THREE.PlaneGeometry(w, len), asphaltMat);
    roadNS.rotation.x = -Math.PI / 2;
    roadNS.position.set(c, 0.04, 0);
    roadNS.receiveShadow = true;
    group.add(roadNS);

    // E-W avenue
    const roadEW = new THREE.Mesh(new THREE.PlaneGeometry(len, w), asphaltMat);
    roadEW.rotation.x = -Math.PI / 2;
    roadEW.position.set(0, 0.045, c);
    roadEW.receiveShadow = true;
    group.add(roadEW);

    // Double yellow centerline stripes along avenues
    for (const off of [-0.26, 0.26]) {
      const yNS = new THREE.Mesh(new THREE.PlaneGeometry(0.22, len), roadLineYellow);
      yNS.rotation.x = -Math.PI / 2;
      yNS.position.set(c + off, 0.06, 0);
      group.add(yNS);

      const yEW = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.22), roadLineYellow);
      yEW.rotation.x = -Math.PI / 2;
      yEW.position.set(0, 0.062, c + off);
      group.add(yEW);
    }

    // White dashed lane dividers
    for (let p = -270; p <= 270; p += 16) {
      if (CITY_ROAD_COORDS.some((ic) => Math.abs(p - ic) < 13)) continue;
      for (const side of [-1, 1]) {
        const dashNS = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 5.8), roadLineWhite);
        dashNS.rotation.x = -Math.PI / 2;
        dashNS.position.set(c + side * (hw * 0.5), 0.06, p);
        group.add(dashNS);

        const dashEW = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 0.22), roadLineWhite);
        dashEW.rotation.x = -Math.PI / 2;
        dashEW.position.set(p, 0.062, c + side * (hw * 0.5));
        group.add(dashEW);
      }
    }
  }

  // Zebra crosswalks at key central and midtown intersections
  for (const ix of [-180, -80, 0, 80, 180]) {
    for (const iz of [-180, -80, 0, 80, 180]) {
      const hw = cityRoadHalfWidth(ix);
      for (let s = -hw + 1.5; s <= hw - 1.5; s += 2.2) {
        const zN = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 3.0), roadLineWhite);
        zN.rotation.x = -Math.PI / 2;
        zN.position.set(ix + s, 0.068, iz - hw - 1.8);
        group.add(zN);
        const zS = zN.clone();
        zS.position.set(ix + s, 0.068, iz + hw + 1.8);
        group.add(zS);

        const zW = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.0), roadLineWhite);
        zW.rotation.x = -Math.PI / 2;
        zW.position.set(ix - hw - 1.8, 0.068, iz + s);
        group.add(zW);
        const zE = zW.clone();
        zE.position.set(ix + hw + 1.8, 0.068, iz + s);
        group.add(zE);
      }
    }
  }

  // Grand Start / Finish Checkered Gantry framing downtown boulevard right ahead of spawn!
  const startGantry = makeGantry('AÇIQ ŞƏHƏR · 6×6 GRAND RALLİ', 22.8, '#0b1929', '#10b981', true);
  startGantry.position.set(0, 0, 10);
  group.add(startGantry);

  // Checkered start line across the main boulevard under the gantry
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 10; col++) {
      const sq = new THREE.Mesh(
        new THREE.PlaneGeometry(2.0, 1.2),
        (row + col) % 2 === 0 ? curbWhite : asphaltMat,
      );
      sq.rotation.x = -Math.PI / 2;
      sq.position.set(-9 + col * 2, 0.072, 9.4 + row * 1.2);
      group.add(sq);
    }
  }

  // Dedicated DRIFT & RACE ARENA PLAZA (SW inner block: x in [-70,-12], z in [12,70])
  const driftPad = new THREE.Mesh(new THREE.PlaneGeometry(58, 58), asphaltMat);
  driftPad.rotation.x = -Math.PI / 2;
  driftPad.position.set(-41, 0.048, 41);
  driftPad.receiveShadow = true;
  group.add(driftPad);
  // White drift circle rings painted on the Drift Plaza asphalt
  for (const rad of [10, 18, 25]) {
    const rMesh = new THREE.Mesh(new THREE.RingGeometry(rad - 0.35, rad + 0.35, 48), roadLineWhite);
    rMesh.rotation.x = -Math.PI / 2;
    rMesh.position.set(-41, 0.07, 41);
    group.add(rMesh);
  }
  // Red/white FIA racing curbs framing Drift Plaza
  for (let k = 0; k < 14; k++) {
    const mat = k % 2 === 0 ? curbRed : curbWhite;
    const cNorth = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.22, 1.2), mat);
    cNorth.position.set(-66 + k * 3.85, 0.11, 12.6);
    const cSouth = cNorth.clone();
    cSouth.position.set(-66 + k * 3.85, 0.11, 69.4);
    group.add(cNorth, cSouth);
  }
  // Drift Arena Banner Gantry + Spectator Grandstand Canopy
  const driftGantry = makeGantry('DRİFT PLAZA · RALLİ ARENA', 18.5, '#1b1124', '#f59e0b', true);
  driftGantry.position.set(-41, 0, 13.5);
  group.add(driftGantry);
  const standBase = new THREE.Mesh(
    new THREE.BoxGeometry(6.5, 4.2, 26),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72 }),
  );
  standBase.position.set(-67.5, 2.1, 41);
  standBase.castShadow = true;
  const standRoof = new THREE.Mesh(
    new THREE.BoxGeometry(9.0, 0.6, 28),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.3 }),
  );
  standRoof.position.set(-66.5, 6.2, 41);
  standRoof.rotation.z = -0.15;
  group.add(standBase, standRoof);
  obstacles.push({ x: -67.5, z: 41, radius: 3.4 });

  // Dedicated CITY OFF-ROAD RALLY PARK (SE inner block: x in [89,152], z in [89,152])
  const offroadGantry = makeGantry('OFF-ROAD PARK · TORPAQ RALLİ', 16.5, '#26180f', '#f97316', true);
  offroadGantry.position.set(100, 0, 89.5);
  group.add(offroadGantry);
  // Rally barrier flags around the off-road park perimeter
  const flagMatR = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 });
  const flagMatW = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7 });
  for (let p = 94; p <= 148; p += 9) {
    for (const fz of [89.5, 151.5]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.2, 6), poleMat);
      const fy = groundHeightAt(p, fz, 'open_world');
      pole.position.set(p, fy + 1.1, fz);
      const flag = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.06), (p / 9) % 2 === 0 ? flagMatR : flagMatW);
      flag.position.set(p + 0.45, fy + 1.85, fz);
      group.add(pole, flag);
    }
  }
  // Trees bordering the City Off-Road Rally Park
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const tx = 120 + Math.cos(a) * 26;
    const tz = 120 + Math.sin(a) * 26;
    if (cityOffRoadLoopDist(tx, tz) < 7.5) continue;
    const t = makeStreetTree(1.0 + (i % 3) * 0.25);
    t.position.set(tx, groundHeightAt(tx, tz, 'open_world'), tz);
    group.add(t);
    obstacles.push({ x: tx, z: tz, radius: 0.7 });
  }

  // Build 4 high-detail architectural skyscraper/tower materials
  const facadeMats = ([0, 1, 2, 3] as const).map((s) => {
    const { map, emissiveMap } = makeBuildingFacadeTexture(s);
    return new THREE.MeshStandardMaterial({
      map,
      emissiveMap,
      emissive: new THREE.Color(0xfff1d0),
      emissiveIntensity: 0.28,
      roughness: s === 2 ? 0.62 : 0.28,
      metalness: s === 2 ? 0.14 : 0.65,
    });
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });
  const awningColors = [0xdc2626, 0x0ea5e9, 0x10b981, 0xf59e0b];

  // Populate 6x6 city blocks with realistic skyscrapers, mid-rise towers, sidewalks, shops & lamps
  const blockCenters = [-230, -130, -40, 40, 130, 230];
  for (const bx of blockCenters) {
    for (const bz of blockCenters) {
      // Reserve Drift Arena Plaza & City Off-Road Rally Park!
      if (bx === -40 && bz === 40) continue;
      if (bx === 130 && bz === 130) continue;

      // Raised sidewalk slab tailored cleanly to 80m inner vs 100m outer city blocks
      const blockW = Math.abs(bx) === 40 ? 58 : 76;
      const blockD = Math.abs(bz) === 40 ? 58 : 76;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(blockW, 0.24, blockD), sidewalkMat);
      slab.position.set(bx, 0.12, bz);
      slab.receiveShadow = true;
      group.add(slab);

      const isDowntown = Math.abs(bx) <= 40 && Math.abs(bz) <= 40;
      const isOuter = Math.abs(bx) === 230 || Math.abs(bz) === 230;
      const subX = isOuter ? 2 : 2;
      const subZ = isOuter ? 1 : 2;
      const spanX = isOuter ? 34 : 26;
      const spanZ = isOuter ? 0 : 26;

      for (let sx = 0; sx < subX; sx++) {
        for (let sz = 0; sz < subZ; sz++) {
          const px = bx + (sx - (subX - 1) * 0.5) * spanX;
          const pz = bz + (sz - (subZ - 1) * 0.5) * spanZ;
          const w = isOuter ? 20 + rng() * 8 : 15 + rng() * 6.5;
          const d = isOuter ? 24 + rng() * 14 : 15 + rng() * 6.5;
          const h = isDowntown ? 30 + rng() * 44 : isOuter ? 12 + rng() * 20 : 18 + rng() * 26;
          const styleIdx = Math.floor(rng() * 4);
          const bMat = facadeMats[styleIdx];

          const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bMat);
          tower.position.set(px, 0.24 + h * 0.5, pz);
          tower.castShadow = !isOuter;
          tower.receiveShadow = true;
          group.add(tower);

          // Stepped penthouse crown + rooftop mechanical unit/antenna
          const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 2.2, d * 0.86), roofMat);
          cap.position.set(px, 0.24 + h + 1.1, pz);
          group.add(cap);
          if (h > 32) {
            const spire = new THREE.Mesh(
              new THREE.CylinderGeometry(0.16, 0.42, 9.5, 6),
              new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.25 }),
            );
            spire.position.set(px, 0.24 + h + 6.5, pz);
            group.add(spire);
            const beaconDot = new THREE.Mesh(
              new THREE.SphereGeometry(0.32, 8, 8),
              new THREE.MeshBasicMaterial({ color: 0xef4444 }),
            );
            beaconDot.position.set(px, 0.24 + h + 11.4, pz);
            group.add(beaconDot);
          }

          // Street-level colored retail awning facing the nearest avenue
          const awMat = new THREE.MeshStandardMaterial({
            color: awningColors[Math.floor(rng() * awningColors.length)],
            roughness: 0.55,
          });
          const awZ = pz > bz ? pz + d * 0.5 + 0.85 : pz - d * 0.5 - 0.85;
          const awning = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.24, 1.8), awMat);
          awning.position.set(px, 3.8, awZ);
          awning.rotation.x = pz > bz ? 0.22 : -0.22;
          group.add(awning);

          obstacles.push({ x: px, z: pz, radius: Math.max(w, d) * 0.54 });
        }
      }
    }
  }

  // Streetlamps & boulevard palms/trees lining the Central Grand Boulevard and main avenues
  const lampPoleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.78 });
  const lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
  for (let p = -268; p <= 268; p += 28) {
    if (CITY_ROAD_COORDS.some((ic) => Math.abs(p - ic) < 13)) continue;
    for (const side of [-1, 1]) {
      // Lamp post on Central N-S Avenue
      const lx = side * 12.2;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 6.2, 7), lampPoleMat);
      pole.position.set(lx, 3.1, p);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.14, 0.14), lampPoleMat);
      arm.position.set(lx - side * 0.8, 6.1, p);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.18, 0.32), lampBulbMat);
      bulb.position.set(lx - side * 1.5, 5.95, p);
      group.add(pole, arm, bulb);

      // Palms framing the Central Boulevard & Coastal Promenade
      if (Math.abs(p) % 56 === 0 || p > 180) {
        const palm = makePalmTree(0.96);
        palm.position.set(side * 14.5, 0.24, p + 10);
        group.add(palm);
      }
    }
  }

  // Coastal promenade palm tree row along southern seawall
  for (let x = -264; x <= 264; x += 26) {
    if (Math.abs(x) < 14) continue;
    const p = makePalmTree(1.06);
    p.position.set(x, 0.24, 290.5);
    group.add(p);
  }

  // Floating City Airship / Balloon landmark over central downtown skyline
  const balloon = makeBalloon();
  balloon.position.set(22, 54, -26);
  group.add(balloon);

  // Glowing Checkpoint Beacon
  const checkpointBeacon = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(6.8, 0.34, 10, 32),
    new THREE.MeshBasicMaterial({ color: 0x10b981 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.7;
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(3.8, 6.2, 46, 18, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  beam.position.y = 23;
  checkpointBeacon.add(ring, beam);
  checkpointBeacon.visible = false;
  group.add(checkpointBeacon);

  // Direction Arrow above vehicle
  const arrowGeo = new THREE.ConeGeometry(0.45, 1.5, 4);
  arrowGeo.rotateX(Math.PI / 2);
  const directionArrow = new THREE.Mesh(
    arrowGeo,
    new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
  );
  directionArrow.visible = false;
  group.add(directionArrow);

  // Subtle sunlit atmospheric dust motes over the city
  const moteCount = 200;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (rng() - 0.5) * 480;
    motePos[i * 3 + 1] = rng() * 48;
    motePos[i * 3 + 2] = (rng() - 0.5) * 480;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const snowPoints = new THREE.Points(
    snowGeo,
    new THREE.PointsMaterial({ color: 0xfff8e7, size: 0.35, transparent: true, opacity: 0.35 }),
  );
  group.add(snowPoints);

  // Off-road rally park dust puffs
  const smokePos = new Float32Array(28 * 3);
  for (let i = 0; i < 28; i++) {
    smokePos[i * 3] = 120 + (rng() - 0.5) * 32;
    smokePos[i * 3 + 1] = 1 + rng() * 4;
    smokePos[i * 3 + 2] = 120 + (rng() - 0.5) * 32;
  }
  const smokeGeo = new THREE.BufferGeometry();
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
  const chimneySmoke = new THREE.Points(
    smokeGeo,
    new THREE.PointsMaterial({ color: 0xd6b88e, size: 1.1, transparent: true, opacity: 0.22 }),
  );
  group.add(chimneySmoke);

  // Collectibles: Gold Coins & Fuel Cans along avenues, Drift Plaza, and Off-Road Park
  const coinGeo = new THREE.CylinderGeometry(0.65, 0.65, 0.18, 16);
  coinGeo.rotateX(Math.PI / 2);
  const coinMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 0.68,
    metalness: 0.88,
    roughness: 0.18,
  });
  const fuelMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.42,
    roughness: 0.38,
  });

  const pickupSpots: [number, number, 'coin' | 'fuel'][] = [
    [0, 38, 'coin'],
    [0, 80, 'coin'],
    [-41, 41, 'coin'],
    [-41, 24, 'fuel'],
    [-80, 0, 'coin'],
    [-80, -80, 'fuel'],
    [0, -80, 'coin'],
    [80, -80, 'coin'],
    [80, 0, 'fuel'],
    [80, 80, 'coin'],
    [120, 96, 'coin'],
    [146, 120, 'fuel'],
    [120, 146, 'coin'],
    [0, 180, 'coin'],
    [-180, 0, 'coin'],
    [180, 0, 'coin'],
    [0, -180, 'fuel'],
    [180, -180, 'coin'],
    [-180, 180, 'coin'],
    [280, 0, 'coin'],
    [-280, 0, 'fuel'],
    [0, 280, 'coin'],
    [0, -280, 'coin'],
    [280, 280, 'fuel'],
    [-280, -280, 'coin'],
  ];
  pickupSpots.forEach(([px, pz, kind], idx) => {
    const py = groundHeightAt(px, pz, 'open_world') + 1.1;
    const holder = new THREE.Group();
    if (kind === 'coin') {
      holder.add(new THREE.Mesh(coinGeo, coinMat));
    } else {
      const can = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.05, 0.48), fuelMat);
      const spout = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.1, 0.35, 8),
        new THREE.MeshStandardMaterial({ color: 0xfacc15 }),
      );
      spout.position.set(0.2, 0.65, 0);
      holder.add(can, spout);
    }
    holder.position.set(px, py, pz);
    group.add(holder);
    pickups.push({
      id: idx,
      kind,
      x: px,
      y: py,
      z: pz,
      mesh: holder,
      collected: false,
      respawnTimer: 0,
    });
  });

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
        if ((obj as THREE.Mesh).geometry) {
          (obj as THREE.Mesh).geometry.dispose();
        }
        const m = (obj as THREE.Mesh).material;
        if (Array.isArray(m)) {
          m.forEach((mat) => mat.dispose());
        } else if (m) {
          m.dispose();
        }
      });
    },
  };
}
