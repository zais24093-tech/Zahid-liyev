import * as THREE from 'three';

export interface ProceduralTextures {
  snowBump: THREE.CanvasTexture;
  sandBump: THREE.CanvasTexture;
  iceAlbedo: THREE.CanvasTexture;
  iceRoughness: THREE.CanvasTexture;
  chevronSign: THREE.CanvasTexture;
  desertChevron: THREE.CanvasTexture;
  startBanner: THREE.CanvasTexture;
  desertBanner: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  snowParticle: THREE.CanvasTexture;
  rallyDecal: THREE.CanvasTexture;
  gaugeCluster: THREE.CanvasTexture;
  gpsScreen: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function createSnowBump(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 512, 512);

  // Layered wind-carved snow sastrugi ridges
  for (let i = 0; i < 110; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const rx = 38 + Math.random() * 115;
    const ry = 8 + Math.random() * 20;
    const bright = Math.random() > 0.42 ? 190 : 72;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, rx);
    grad.addColorStop(0, `rgba(${bright},${bright},${bright},0.28)`);
    grad.addColorStop(1, 'rgba(128,128,128,0)');
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((Math.random() - 0.5) * 0.28);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Crisp granular sparkling frost micro-relief
  for (let i = 0; i < 9500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 86 + Math.floor(Math.random() * 168);
    ctx.fillStyle = `rgba(${v},${v},${v},0.42)`;
    ctx.fillRect(x, y, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  return tex;
}

function createIceTextures(): { albedo: THREE.CanvasTexture; roughness: THREE.CanvasTexture } {
  const S = 1024;
  const [ac, actx] = makeCanvas(S, S);
  const [rc, rctx] = makeCanvas(S, S);

  // Deep glacier-cyan interior transitioning into frosted pale shore rim
  const grad = actx.createRadialGradient(S * 0.5, S * 0.5, S * 0.04, S * 0.5, S * 0.5, S * 0.54);
  grad.addColorStop(0, '#5a94bc');
  grad.addColorStop(0.38, '#73add1');
  grad.addColorStop(0.72, '#9bc6e0');
  grad.addColorStop(1, '#d9e8f2');
  actx.fillStyle = grad;
  actx.fillRect(0, 0, S, S);

  // Glossy ice base roughness (darker = mirror-like) with frosted outer patches
  rctx.fillStyle = '#141414';
  rctx.fillRect(0, 0, S, S);

  // Deep dark abyssal under-ice depth pockets & trapped air-bubble fog
  for (let i = 0; i < 65; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    const r = 38 + Math.random() * 125;
    const dark = i % 3 === 0;
    const gA = actx.createRadialGradient(x, y, 4, x, y, r);
    if (dark) {
      gA.addColorStop(0, 'rgba(38, 82, 118, 0.34)');
      gA.addColorStop(1, 'rgba(70, 125, 165, 0)');
    } else {
      gA.addColorStop(0, 'rgba(232, 245, 255, 0.36)');
      gA.addColorStop(1, 'rgba(130, 185, 220, 0)');
    }
    actx.fillStyle = gA;
    actx.beginPath();
    actx.arc(x, y, r, 0, Math.PI * 2);
    actx.fill();

    if (!dark) {
      const gR = rctx.createRadialGradient(x, y, 4, x, y, r);
      gR.addColorStop(0, 'rgba(145,145,145,0.48)');
      gR.addColorStop(1, 'rgba(20,20,20,0)');
      rctx.fillStyle = gR;
      rctx.beginPath();
      rctx.arc(x, y, r, 0, Math.PI * 2);
      rctx.fill();
    }
  }

  // Organic branching glacier pressure fractures & spiderweb cracks
  const drawCrack = (x0: number, y0: number, ang0: number, depth: number, width: number) => {
    let x = x0;
    let y = y0;
    let ang = ang0;
    actx.strokeStyle = depth === 0 ? 'rgba(242,250,255,0.82)' : 'rgba(218,238,252,0.52)';
    actx.lineWidth = width;
    rctx.strokeStyle = 'rgba(215,215,215,0.65)';
    rctx.lineWidth = width * 1.6;
    actx.beginPath();
    rctx.beginPath();
    actx.moveTo(x, y);
    rctx.moveTo(x, y);
    const segs = depth === 0 ? 7 + Math.floor(Math.random() * 6) : 3 + Math.floor(Math.random() * 4);
    for (let s = 0; s < segs; s++) {
      ang += (Math.random() - 0.5) * 0.65;
      const step = (depth === 0 ? 28 : 16) + Math.random() * 38;
      x += Math.cos(ang) * step;
      y += Math.sin(ang) * step;
      actx.lineTo(x, y);
      rctx.lineTo(x, y);
      if (depth === 0 && s > 1 && Math.random() > 0.62) {
        drawCrack(x, y, ang + (Math.random() > 0.5 ? 0.6 : -0.6), 1, 1.0);
        actx.beginPath();
        rctx.beginPath();
        actx.moveTo(x, y);
        rctx.moveTo(x, y);
      }
    }
    actx.stroke();
    rctx.stroke();
  };
  for (let i = 0; i < 24; i++) {
    drawCrack(Math.random() * S, Math.random() * S, Math.random() * Math.PI * 2, 0, i % 3 === 0 ? 2.4 : 1.4);
  }

  // Subtle curved carved drift tracks across the frozen oval
  actx.strokeStyle = 'rgba(250,253,255,0.22)';
  actx.lineWidth = 6;
  rctx.strokeStyle = 'rgba(130,130,130,0.3)';
  rctx.lineWidth = 7;
  for (let k = 0; k < 8; k++) {
    const r = 190 + k * 42;
    actx.beginPath();
    actx.ellipse(S * 0.5, S * 0.5, r * 1.15, r * 0.85, 0.08 * k, 0, Math.PI * 2);
    actx.stroke();
    rctx.beginPath();
    rctx.ellipse(S * 0.5, S * 0.5, r * 1.15, r * 0.85, 0.08 * k, 0, Math.PI * 2);
    rctx.stroke();
  }

  const albedo = new THREE.CanvasTexture(ac);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.repeat.set(1.6, 1.4);

  const roughness = new THREE.CanvasTexture(rc);
  roughness.wrapS = THREE.RepeatWrapping;
  roughness.wrapT = THREE.RepeatWrapping;
  roughness.repeat.set(1.6, 1.4);

  return { albedo, roughness };
}

function createChevronSign(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 192);
  // Vivid glowing red background like Screenshot 1 corner marker boards
  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, '#c61c22');
  grad.addColorStop(0.5, '#ef2d34');
  grad.addColorStop(1, '#b8171c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 192);

  // Subtle dark border trim
  ctx.strokeStyle = '#3b090b';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 502, 182);

  // Crisp glowing white chevrons
  ctx.fillStyle = '#fff5f2';
  for (let i = 0; i < 3; i++) {
    const ox = 42 + i * 148;
    ctx.beginPath();
    ctx.moveTo(ox, 28);
    ctx.lineTo(ox + 68, 28);
    ctx.lineTo(ox + 126, 96);
    ctx.lineTo(ox + 68, 164);
    ctx.lineTo(ox, 164);
    ctx.lineTo(ox + 58, 96);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStartBanner(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#122236';
  ctx.fillRect(0, 0, 512, 128);

  // Diagonal racing stripes on both ends
  ctx.fillStyle = '#e03131';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 22, 0);
    ctx.lineTo(i * 22 + 12, 0);
    ctx.lineTo(i * 22 - 18, 128);
    ctx.lineTo(i * 22 - 30, 128);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(512 - i * 22, 0);
    ctx.lineTo(512 - i * 22 - 12, 0);
    ctx.lineTo(512 - i * 22 + 18, 128);
    ctx.lineTo(512 - i * 22 + 30, 128);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 44px "Manrope", "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('QAR ZİRVƏSİ', 256, 66);

  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(0, 114, 512, 14);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(0, 0, 512, 10);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadow(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 12, 64, 64, 62);
  grad.addColorStop(0, 'rgba(10, 22, 38, 0.72)');
  grad.addColorStop(0.55, 'rgba(12, 26, 46, 0.42)');
  grad.addColorStop(1, 'rgba(12, 26, 46, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSnowParticle(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 64);
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.5, 'rgba(235,246,255,0.55)');
  grad.addColorStop(1, 'rgba(220,238,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRallyDecal(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  ctx.clearRect(0, 0, 256, 128);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(10, 118);
  ctx.lineTo(118, 10);
  ctx.lineTo(196, 10);
  ctx.lineTo(88, 118);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.moveTo(126, 118);
  ctx.lineTo(222, 10);
  ctx.lineTo(250, 10);
  ctx.lineTo(154, 118);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#101826';
  ctx.fillRect(68, 36, 62, 56);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 32px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('07', 99, 65);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSandBump(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 512, 512);
  // Crisp asymmetric wind-rippled desert sand waves
  for (let y = 0; y < 512; y += 6) {
    const wave = Math.sin(y * 0.28) * 52 + Math.cos(y * 0.14) * 18;
    const shade = Math.max(20, Math.min(240, Math.round(128 + wave)));
    ctx.strokeStyle = `rgba(${shade},${shade},${shade},0.75)`;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 12) {
      const yy = y + Math.sin(x * 0.042 + y * 0.024) * 5 + Math.cos(x * 0.09) * 1.8;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  // Fine quartz sand grain sparkle noise
  for (let i = 0; i < 8500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 70 + Math.floor(Math.random() * 170);
    ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    ctx.fillRect(x, y, 1, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  return tex;
}

function createDesertChevron(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 192);
  ctx.fillStyle = '#1f1612';
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 176);
  ctx.fillStyle = '#f59e0b';
  for (let i = 0; i < 3; i++) {
    const x = 68 + i * 138;
    ctx.beginPath();
    ctx.moveTo(x, 28);
    ctx.lineTo(x + 76, 96);
    ctx.lineTo(x, 164);
    ctx.lineTo(x + 48, 164);
    ctx.lineTo(x + 124, 96);
    ctx.lineTo(x + 48, 28);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDesertBanner(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 160);
  ctx.fillStyle = '#241712';
  ctx.fillRect(0, 0, 1024, 160);
  ctx.fillStyle = '#f59e0b';
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 38 - 10, 0);
    ctx.lineTo(i * 38 + 18, 0);
    ctx.lineTo(i * 38 + 56, 160);
    ctx.lineTo(i * 38 + 28, 160);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(1024 - (i * 38 - 10), 0);
    ctx.lineTo(1024 - (i * 38 + 18), 0);
    ctx.lineTo(1024 - (i * 38 + 56), 160);
    ctx.lineTo(1024 - (i * 38 + 28), 160);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#f97316';
  ctx.fillRect(0, 0, 1024, 12);
  ctx.fillRect(0, 148, 1024, 12);
  ctx.fillStyle = '#fffbeb';
  ctx.font = '800 74px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('QIZIL ÇÖL', 512, 84);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGaugeCluster(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = '#0a0f18';
  ctx.fillRect(0, 0, 512, 160);
  const drawDial = (cx: number, cy: number, r: number, label: string, redZone: boolean) => {
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.78, Math.PI * 2.22);
    ctx.stroke();

    if (redZone) {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(cx, cy, r - 6, Math.PI * 1.88, Math.PI * 2.22);
      ctx.stroke();
    }

    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.78 + (i / 10) * (Math.PI * 1.44);
      const rIn = r - (i % 2 === 0 ? 16 : 10);
      ctx.strokeStyle = redZone && i >= 8 ? '#f87171' : '#e2e8f0';
      ctx.lineWidth = i % 2 === 0 ? 3.5 : 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
      ctx.lineTo(cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2));
      ctx.stroke();
    }

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, cy + 36);
  };
  drawDial(128, 86, 58, 'RPM', true);
  drawDial(384, 86, 58, 'KM/S', false);

  // Center digital readout box
  ctx.fillStyle = '#0f2238';
  ctx.fillRect(212, 34, 88, 92);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.strokeRect(212, 34, 88, 92);
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('4x4 AWD', 256, 58);
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 28px monospace';
  ctx.fillText('AUTO', 256, 98);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGpsScreen(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 160);
  // Dark matte tactical nav display
  ctx.fillStyle = '#091521';
  ctx.fillRect(0, 0, 256, 160);

  // Subtle radar grid
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= 256; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 160);
    ctx.stroke();
  }
  for (let y = 0; y <= 160; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  // Topo contour loop & oasis/lake circle
  ctx.fillStyle = 'rgba(14, 165, 233, 0.25)';
  ctx.beginPath();
  ctx.ellipse(128, 86, 36, 26, 0.1, 0, Math.PI * 2);
  ctx.fill();

  // Glowing rally route spline
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(128, 86, 78, 44, -0.06, 0, Math.PI * 2);
  ctx.stroke();

  // Player chevron arrow
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.moveTo(128, 120);
  ctx.lineTo(138, 140);
  ctx.lineTo(128, 134);
  ctx.lineTo(118, 140);
  ctx.closePath();
  ctx.fill();

  // Header bar
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(0, 0, 256, 24);
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('GPS · RALLİ', 10, 16);
  ctx.fillStyle = '#94a3b8';
  ctx.textAlign = 'right';
  ctx.fillText('4x4 AWD', 246, 16);

  // Subtle frame border
  ctx.strokeStyle = '#1e3a5f';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 156);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  const snowBump = createSnowBump();
  const sandBump = createSandBump();
  const { albedo: iceAlbedo, roughness: iceRoughness } = createIceTextures();
  const chevronSign = createChevronSign();
  const desertChevron = createDesertChevron();
  const startBanner = createStartBanner();
  const desertBanner = createDesertBanner();
  const contactShadow = createContactShadow();
  const snowParticle = createSnowParticle();
  const rallyDecal = createRallyDecal();
  const gaugeCluster = createGaugeCluster();
  const gpsScreen = createGpsScreen();

  const all = [
    snowBump,
    sandBump,
    iceAlbedo,
    iceRoughness,
    chevronSign,
    desertChevron,
    startBanner,
    desertBanner,
    contactShadow,
    snowParticle,
    rallyDecal,
    gaugeCluster,
    gpsScreen,
  ];
  for (const t of all) {
    t.anisotropy = Math.min(8, maxAnisotropy);
  }

  return {
    snowBump,
    sandBump,
    iceAlbedo,
    iceRoughness,
    chevronSign,
    desertChevron,
    startBanner,
    desertBanner,
    contactShadow,
    snowParticle,
    rallyDecal,
    gaugeCluster,
    gpsScreen,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
