import * as THREE from 'three';

function makeCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number): number {
  let v = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    v += amp * smoothNoise(x * freq, y * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return v;
}

/**
 * Generates a real RGB Tangent-Space Normal Map from a grayscale height canvas via Sobel filter!
 */
function heightToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength = 2.4,
  repX = 1,
  repY = 1
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d')!;
  const src = hCtx.getImageData(0, 0, w, h).data;

  const [nCan, nCtx] = makeCanvas(w);
  const out = nCtx.createImageData(w, h);
  const dst = out.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const hy = ((y % h) + h) % h;
    return src[(hy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  nCtx.putImageData(out, 0, 0);
  const tex = new THREE.CanvasTexture(nCan);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  return tex;
}

/**
 * Custom Warm-Torch + Cool-Moonlight Studio PMREM Environment Map!
 * Eliminates pitch-black metallic blobs so steel armor, gold trim & rune blades gleam like AAA PBR!
 */
export function createDungeonEnvironmentMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x162438);

  // Overhead cool moonlight softbox
  const skyPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 18),
    new THREE.MeshBasicMaterial({ color: 0x8cc9ff, side: THREE.DoubleSide })
  );
  skyPanel.position.set(0, 10, 0);
  skyPanel.rotation.x = Math.PI / 2;
  envScene.add(skyPanel);

  // Left & Right warm torchlight bounce panels (gold/orange specular gleam on armor!)
  const warmL = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 10),
    new THREE.MeshBasicMaterial({ color: 0xffa94d, side: THREE.DoubleSide })
  );
  warmL.position.set(-10, 3, 2);
  warmL.rotation.y = Math.PI / 2;
  envScene.add(warmL);

  const warmR = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 10),
    new THREE.MeshBasicMaterial({ color: 0xff7b36, side: THREE.DoubleSide })
  );
  warmR.position.set(10, 3, -2);
  warmR.rotation.y = -Math.PI / 2;
  envScene.add(warmR);

  // Front cyan arcane rim panel
  const frontRim = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 8),
    new THREE.MeshBasicMaterial({ color: 0x44ddff, side: THREE.DoubleSide })
  );
  frontRim.position.set(0, 4, 10);
  envScene.add(frontRim);

  // Warm-dark floor bounce
  const groundBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 20),
    new THREE.MeshBasicMaterial({ color: 0x261d2e, side: THREE.DoubleSide })
  );
  groundBounce.position.set(0, -6, 0);
  groundBounce.rotation.x = -Math.PI / 2;
  envScene.add(groundBounce);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

const floorPbrCache: Record<
  string,
  { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture }
> = {};

/**
 * Rich Hand-Crafted Irregular Stone Flagstone PBR Atlas (Albedo + Tangent Normal + Roughness)
 * Zero cartoonish uniform blue rectangles — real dark-fantasy Diablo/Hades weathered stone!
 */
export function getDungeonFloorPBR(biome: 'crypt' | 'magma' | 'temple') {
  if (floorPbrCache[biome]) return floorPbrCache[biome];

  const S = 512;
  const [cCol, ctx] = makeCanvas(S);
  const [cH, hCtx] = makeCanvas(S);
  const [cR, rCtx] = makeCanvas(S);

  // Palette per biome (rich earthy stone + subtle warm-cool weathering, NOT bright flat blue!)
  const pal =
    biome === 'magma'
      ? { mortar: [18, 10, 12], base: [56, 44, 46], accent: [98, 52, 42], crackGlow: 'rgba(255,95,20,0.28)' }
      : biome === 'temple'
        ? { mortar: [14, 10, 24], base: [52, 44, 72], accent: [118, 94, 62], crackGlow: 'rgba(192,132,252,0.22)' }
        : { mortar: [11, 16, 24], base: [50, 60, 74], accent: [74, 86, 100], crackGlow: 'rgba(68,221,255,0.14)' };

  const colImg = ctx.createImageData(S, S);
  const hImg = hCtx.createImageData(S, S);
  const rImg = rCtx.createImageData(S, S);

  // Generate Voronoi-jittered irregular weathered flagstones in tileable space
  const gridN = 4;
  const pts: { x: number; y: number; tone: number }[] = [];
  for (let gy = 0; gy < gridN; gy++) {
    for (let gx = 0; gx < gridN; gx++) {
      pts.push({
        x: gx + 0.18 + hash2(gx * 7 + 1, gy * 13 + 3) * 0.64,
        y: gy + 0.18 + hash2(gx * 19 + 5, gy * 5 + 9) * 0.64,
        tone: hash2(gx * 31, gy * 17),
      });
    }
  }

  for (let py = 0; py < S; py++) {
    const ny = (py / S) * gridN;
    for (let px = 0; px < S; px++) {
      const nx = (px / S) * gridN;

      // Nearest & second-nearest Voronoi cell (wrap-around seamless!)
      let d1 = 99;
      let d2 = 99;
      let cellTone = 0.5;
      // Distinct architectural tile geometry per biome (NEVER just recolored identical tiles!):
      // - crypt: irregular medieval Voronoi flagstones
      // - magma: volcanic shattered angular basalt plates
      // - temple: grand royal diamond-checkered sanctum marble with gold joints
      let edgeDist = 0.2;
      if (biome === 'temple') {
        const u = ((px / S) * 4 + (py / S) * 4) % 1;
        const v = (((px / S) * 4 - (py / S) * 4) % 1 + 1) % 1;
        edgeDist = Math.min(Math.min(u, 1 - u), Math.min(v, 1 - v)) * 0.65;
        cellTone = ((Math.floor((px / S) * 4 + (py / S) * 4) + Math.floor((px / S) * 4 - (py / S) * 4)) & 1) === 0 ? 0.85 : 0.28;
      } else {
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const cx0 = Math.floor(nx) + ox;
            const cy0 = Math.floor(ny) + oy;
            const wx = ((cx0 % gridN) + gridN) % gridN;
            const wy = ((cy0 % gridN) + gridN) % gridN;
            const p = pts[wy * gridN + wx];
            const dx = p.x + (cx0 - wx) - nx;
            const dy = p.y + (cy0 - wy) - ny;
            const dist =
              biome === 'magma'
                ? Math.hypot(dx * 1.15, dy * 0.88)
                : Math.hypot(dx, dy) * 0.65 + Math.max(Math.abs(dx), Math.abs(dy)) * 0.42;
            if (dist < d1) {
              d2 = d1;
              d1 = dist;
              cellTone = p.tone;
            } else if (dist < d2) {
              d2 = dist;
            }
          }
        }
        edgeDist = d2 - d1;
      }
      const grain = fbm((px / S) * 18, (py / S) * 18);
      const micro = fbm((px / S) * 44, (py / S) * 44);
      const groove = THREE.MathUtils.smoothstep(edgeDist, 0.025, 0.095);
      const bevel = THREE.MathUtils.smoothstep(edgeDist, 0.06, 0.18);

      const heightVal = groove * (0.52 + 0.25 * bevel + 0.23 * grain);
      const tintMix = (cellTone - 0.5) * 26 + (grain - 0.5) * 24 + (micro - 0.5) * 12;

      const rCol = THREE.MathUtils.lerp(
        pal.mortar[0],
        pal.base[0] + tintMix + (cellTone > 0.78 ? (pal.accent[0] - pal.base[0]) * 0.45 : 0),
        groove
      );
      const gCol = THREE.MathUtils.lerp(
        pal.mortar[1],
        pal.base[1] + tintMix + (cellTone > 0.78 ? (pal.accent[1] - pal.base[1]) * 0.45 : 0),
        groove
      );
      const bCol = THREE.MathUtils.lerp(
        pal.mortar[2],
        pal.base[2] + tintMix + (cellTone > 0.78 ? (pal.accent[2] - pal.base[2]) * 0.45 : 0),
        groove
      );

      const idx = (py * S + px) * 4;
      colImg.data[idx] = THREE.MathUtils.clamp(Math.round(rCol), 0, 255);
      colImg.data[idx + 1] = THREE.MathUtils.clamp(Math.round(gCol), 0, 255);
      colImg.data[idx + 2] = THREE.MathUtils.clamp(Math.round(bCol), 0, 255);
      colImg.data[idx + 3] = 255;

      const hv = THREE.MathUtils.clamp(Math.round(heightVal * 255), 0, 255);
      hImg.data[idx] = hImg.data[idx + 1] = hImg.data[idx + 2] = hv;
      hImg.data[idx + 3] = 255;

      // Rougher in mortar cracks, smoother polished stone peaks
      const rv = THREE.MathUtils.clamp(Math.round((0.88 - groove * 0.28 + micro * 0.14) * 255), 0, 255);
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;
    }
  }

  ctx.putImageData(colImg, 0, 0);
  hCtx.putImageData(hImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  // Subtle ambient crack veins & weathered runes
  ctx.strokeStyle = pal.crackGlow;
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 6; i++) {
    const sx = hash2(i, 9) * S;
    const sy = hash2(3, i) * S;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + 26, sy + 18);
    ctx.lineTo(sx + 14, sy + 44);
    ctx.stroke();
  }

  const repX = 4.2;
  const repY = 5.0;
  const map = new THREE.CanvasTexture(cCol);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repX, repY);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const normalMap = heightToNormalTexture(cH, 2.8, repX, repY);
  const roughnessMap = new THREE.CanvasTexture(cR);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repX, repY);

  const res = { map, normalMap, roughnessMap };
  floorPbrCache[biome] = res;
  return res;
}

let cachedMasonryPBR: { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture } | null = null;
export function getCarvedWallPBR(): { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture } {
  if (cachedMasonryPBR) return cachedMasonryPBR;
  const S = 256;
  const [cCol, ctx] = makeCanvas(S);
  const [cH, hCtx] = makeCanvas(S);

  ctx.fillStyle = '#141923';
  ctx.fillRect(0, 0, S, S);
  hCtx.fillStyle = '#181818';
  hCtx.fillRect(0, 0, S, S);

  const rows = 4;
  const rh = S / rows;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * 32;
    for (let c = -1; c < 4; c++) {
      const bx = c * 64 + off + 3;
      const by = r * rh + 3;
      const bw = 58;
      const bh = rh - 6;
      const s = hash2(c * 9, r * 11);
      const base = Math.round(58 + s * 26);
      const g = ctx.createLinearGradient(bx, by, bx, by + bh);
      g.addColorStop(0, `rgb(${base + 14},${base + 16},${base + 24})`);
      g.addColorStop(1, `rgb(${base - 12},${base - 10},${base - 4})`);
      ctx.fillStyle = g;
      ctx.fillRect(bx, by, bw, bh);

      hCtx.fillStyle = `rgb(${Math.round(170 + s * 60)},${Math.round(170 + s * 60)},${Math.round(170 + s * 60)})`;
      hCtx.fillRect(bx, by, bw, bh);
    }
  }

  // Carved gilded bronze trim band along bottom third
  ctx.fillStyle = '#2d241b';
  ctx.fillRect(0, S - 36, S, 18);
  ctx.strokeStyle = '#c89b3c';
  ctx.lineWidth = 2;
  ctx.strokeRect(0, S - 36, S, 18);

  const map = new THREE.CanvasTexture(cCol);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const normalMap = heightToNormalTexture(cH, 2.4, 1, 1);

  cachedMasonryPBR = { map, normalMap };
  return cachedMasonryPBR;
}

/**
 * LIVE ANIMATED GLSL VOLCANIC LAVA / ABYSS CHASM SHADER!
 */
export function createAnimatedLavaShaderMaterial(isAbyss = false): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uColorHot: { value: new THREE.Color(isAbyss ? 0xe879f9 : 0xffcf48) },
      uColorMid: { value: new THREE.Color(isAbyss ? 0x7e22ce : 0xe84810) },
      uColorCrust: { value: new THREE.Color(isAbyss ? 0x11071f : 0x1b0b09) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColorHot;
      uniform vec3 uColorMid;
      uniform vec3 uColorCrust;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.04;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 centered = (vUv - 0.5) * 2.0;
        float rad = length(centered);
        float rimNoise = (fbm(vUv * 6.8) - 0.5) * 0.44;
        float d = rad + rimNoise;
        // Organic jagged volcanic fissure mask: blends seamlessly into stone floor (ZERO rectangular frame!)
        float outerAlpha = smoothstep(1.02, 0.68, d);
        if (outerAlpha <= 0.01) discard;

        float coreMask = smoothstep(0.84, 0.48, d);
        vec2 uv = vUv * 4.0;
        float n1 = fbm(uv + vec2(uTime * 0.2, -uTime * 0.13));
        float n2 = fbm(uv * 1.6 - vec2(uTime * 0.16, uTime * 0.22) + n1 * 1.35);
        float magma = smoothstep(0.3, 0.8, n2);
        vec3 molten = mix(uColorCrust, uColorMid, smoothstep(0.18, 0.56, magma));
        molten = mix(molten, uColorHot, smoothstep(0.6, 0.94, magma));
        // Charred stone border smoothly transitioning into dungeon flagstones
        vec3 charred = uColorCrust * 0.45;
        vec3 finalCol = mix(charred, molten * 0.92, coreMask);
        gl_FragColor = vec4(finalCol, outerAlpha * 0.96);
      }
    `,
  });
}

/**
 * LIVE ANIMATED GLSL SWIRLING ARCANE PORTAL VORTEX SHADER!
 */
export function createPortalVortexShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uOpen: { value: 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpen;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float a = atan(p.y, p.x);
        float swirl = sin(r * 14.0 - uTime * 5.0 + a * 3.0) * 0.5 + 0.5;
        float core = exp(-r * 2.4);
        vec3 closedCol = mix(vec3(0.16, 0.05, 0.09), vec3(0.65, 0.12, 0.18), swirl * 0.5);
        vec3 openCol = mix(vec3(0.04, 0.38, 0.65), vec3(0.32, 0.96, 1.0), swirl);
        openCol += vec3(1.0, 0.85, 0.35) * core * 0.9;
        vec3 col = mix(closedCol, openCol, uOpen);
        float alpha = (0.72 + 0.24 * uOpen) * smoothstep(1.12, 0.68, r);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

let cachedTorchGlow: THREE.CanvasTexture | null = null;
export function getTorchHaloTexture(): THREE.CanvasTexture {
  if (cachedTorchGlow) return cachedTorchGlow;
  const S = 128;
  const [c, ctx] = makeCanvas(S);
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, 'rgba(255, 245, 190, 0.95)');
  g.addColorStop(0.28, 'rgba(255, 145, 42, 0.65)');
  g.addColorStop(0.68, 'rgba(255, 72, 16, 0.18)');
  g.addColorStop(1, 'rgba(255, 50, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  cachedTorchGlow = new THREE.CanvasTexture(c);
  cachedTorchGlow.colorSpace = THREE.SRGBColorSpace;
  return cachedTorchGlow;
}

let cachedBarrelTex: THREE.CanvasTexture | null = null;
export function getExplosiveBarrelTexture(): THREE.CanvasTexture {
  if (cachedBarrelTex) return cachedBarrelTex;
  const S = 256;
  const [c, ctx] = makeCanvas(S);
  for (let i = 0; i < 14; i++) {
    const x = (i * S) / 14;
    const w = S / 14;
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, '#2c0b0b');
    g.addColorStop(0.3, '#6e1d1b');
    g.addColorStop(0.65, '#8c231c');
    g.addColorStop(1, '#240808');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, w, S);
  }
  [48, 192].forEach((hy) => {
    const hg = ctx.createLinearGradient(0, hy, 0, hy + 22);
    hg.addColorStop(0, '#64748b');
    hg.addColorStop(0.5, '#1e293b');
    hg.addColorStop(1, '#0f172a');
    ctx.fillStyle = hg;
    ctx.fillRect(0, hy, S, 22);
    ctx.fillStyle = '#e2e8f0';
    for (let r = 14; r < S; r += 28) {
      ctx.beginPath();
      ctx.arc(r, hy + 11, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 4;
  ctx.fillStyle = 'rgba(255, 130, 20, 0.32)';
  [64, 192].forEach((cx) => {
    ctx.beginPath();
    ctx.moveTo(cx, 94);
    ctx.lineTo(cx + 24, 128);
    ctx.lineTo(cx, 162);
    ctx.lineTo(cx - 24, 128);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedBarrelTex = tex;
  return tex;
}

let cachedSlashTex: THREE.CanvasTexture | null = null;
export function getSlashArcTexture(): THREE.CanvasTexture {
  if (cachedSlashTex) return cachedSlashTex;
  const S = 256;
  const [c, ctx] = makeCanvas(S);
  ctx.clearRect(0, 0, S, S);
  ctx.save();
  ctx.translate(S / 2, S / 2);
  const g = ctx.createRadialGradient(0, 0, 52, 0, 0, 124);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.2)');
  g.addColorStop(0.84, 'rgba(255,255,255,0.98)');
  g.addColorStop(0.95, 'rgba(255,255,255,0.72)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 122, -Math.PI * 0.78, -Math.PI * 0.22);
  ctx.arc(0, 26, 88, -Math.PI * 0.22, -Math.PI * 0.78, true);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedSlashTex = tex;
  return tex;
}

let cachedSummonTex: THREE.CanvasTexture | null = null;
export function getSummonSigilTexture(): THREE.CanvasTexture {
  if (cachedSummonTex) return cachedSummonTex;
  const S = 256;
  const [c, ctx] = makeCanvas(S);
  const cx = S / 2;
  const cy = S / 2;
  ctx.clearRect(0, 0, S, S);
  const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, 118);
  g.addColorStop(0, 'rgba(240, 140, 255, 0.8)');
  g.addColorStop(0.65, 'rgba(168, 85, 247, 0.38)');
  g.addColorStop(1, 'rgba(88, 28, 135, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, 118, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fae8ff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 102, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 6; i++) {
    const a1 = (i * Math.PI * 2) / 6;
    const a2 = ((i + 2) * Math.PI * 2) / 6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a1) * 98, cy + Math.sin(a1) * 98);
    ctx.lineTo(cx + Math.cos(a2) * 98, cy + Math.sin(a2) * 98);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedSummonTex = tex;
  return tex;
}

let cachedRuneCircleNormal: THREE.CanvasTexture | null = null;
let cachedRuneCircleBoss: THREE.CanvasTexture | null = null;
export function getRuneMedallionTexture(isBoss: boolean): THREE.CanvasTexture {
  if (isBoss && cachedRuneCircleBoss) return cachedRuneCircleBoss;
  if (!isBoss && cachedRuneCircleNormal) return cachedRuneCircleNormal;
  const S = 512;
  const [c, ctx] = makeCanvas(S);
  const cx = S / 2;
  const cy = S / 2;
  const col = isBoss ? '#ff7b3b' : '#d6b46c';
  ctx.clearRect(0, 0, S, S);
  ctx.strokeStyle = col;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 232, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 206, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 138, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a1 = (i * Math.PI * 2) / 12;
    const a2 = ((i + 5) * Math.PI * 2) / 12;
    ctx.strokeStyle = isBoss ? 'rgba(255, 128, 60, 0.5)' : 'rgba(214, 180, 108, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a1) * 204, cy + Math.sin(a1) * 204);
    ctx.lineTo(cx + Math.cos(a2) * 204, cy + Math.sin(a2) * 204);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (isBoss) cachedRuneCircleBoss = tex;
  else cachedRuneCircleNormal = tex;
  return tex;
}

export function createWaterPuddleTexture(electrified = false): THREE.CanvasTexture {
  const S = 256;
  const [c, ctx] = makeCanvas(S);
  const cx = S / 2;
  const cy = S / 2;
  ctx.save();
  ctx.beginPath();
  const pts = 28;
  for (let i = 0; i <= pts; i++) {
    const ang = (i / pts) * Math.PI * 2;
    const wobble =
      1 + Math.sin(ang * 3) * 0.11 + Math.cos(ang * 5 + 1.1) * 0.08 + Math.sin(ang * 7) * 0.04;
    const rad = 104 * wobble;
    const px = cx + Math.cos(ang) * rad;
    const py = cy + Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  const g = ctx.createRadialGradient(cx - 18, cy - 18, 12, cx, cy, 118);
  if (electrified) {
    g.addColorStop(0, 'rgba(220, 254, 255, 0.96)');
    g.addColorStop(0.45, 'rgba(56, 226, 246, 0.88)');
    g.addColorStop(0.82, 'rgba(14, 138, 206, 0.72)');
    g.addColorStop(1, 'rgba(8, 52, 92, 0.0)');
  } else {
    g.addColorStop(0, 'rgba(110, 224, 255, 0.78)');
    g.addColorStop(0.5, 'rgba(24, 148, 212, 0.68)');
    g.addColorStop(0.85, 'rgba(12, 78, 134, 0.5)');
    g.addColorStop(1, 'rgba(7, 30, 56, 0.0)');
  }
  ctx.fillStyle = g;
  ctx.fill();
  ctx.clip();
  ctx.strokeStyle = electrified ? 'rgba(255,255,255,0.9)' : 'rgba(186, 244, 255, 0.44)';
  ctx.lineWidth = electrified ? 2.6 : 1.8;
  for (let r = 26; r <= 86; r += 24) {
    ctx.beginPath();
    ctx.ellipse(cx - 6, cy - 4, r, r * 0.78, 0.35, 0, Math.PI * 1.4);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.beginPath();
  ctx.ellipse(cx - 34, cy - 32, 18, 8, -0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createOilPuddleTexture(ignited = false): THREE.CanvasTexture {
  const S = 256;
  const [c, ctx] = makeCanvas(S);
  const cx = S / 2;
  const cy = S / 2;
  ctx.save();
  ctx.beginPath();
  const pts = 28;
  for (let i = 0; i <= pts; i++) {
    const ang = (i / pts) * Math.PI * 2;
    const wobble =
      1 + Math.cos(ang * 3 + 0.7) * 0.12 + Math.sin(ang * 4 - 0.5) * 0.09 + Math.cos(ang * 6) * 0.05;
    const rad = 104 * wobble;
    const px = cx + Math.cos(ang) * rad;
    const py = cy + Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, 118);
  if (ignited) {
    g.addColorStop(0, 'rgba(255, 242, 138, 0.96)');
    g.addColorStop(0.4, 'rgba(255, 112, 24, 0.92)');
    g.addColorStop(0.78, 'rgba(186, 28, 12, 0.8)');
    g.addColorStop(1, 'rgba(42, 8, 4, 0.0)');
  } else {
    g.addColorStop(0, 'rgba(14, 10, 20, 0.95)');
    g.addColorStop(0.55, 'rgba(28, 18, 40, 0.9)');
    g.addColorStop(0.84, 'rgba(52, 30, 62, 0.65)');
    g.addColorStop(1, 'rgba(16, 10, 22, 0.0)');
  }
  ctx.fillStyle = g;
  ctx.fill();
  ctx.clip();
  if (!ignited) {
    ctx.strokeStyle = 'rgba(168, 85, 247, 0.32)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx - 12, cy + 6, 48, 0.2, Math.PI * 1.35);
    ctx.stroke();
    ctx.fillStyle = 'rgba(230, 215, 255, 0.28)';
    ctx.beginPath();
    ctx.ellipse(cx - 28, cy - 28, 22, 7, -0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let cachedScaleBump: THREE.CanvasTexture | null = null;
export function getDragonScaleBumpMap(): THREE.CanvasTexture {
  if (cachedScaleBump) return cachedScaleBump;
  const S = 128;
  const [c, ctx] = makeCanvas(S);
  ctx.fillStyle = '#333';
  ctx.fillRect(0, 0, S, S);
  const r = 14;
  for (let y = 0; y < S + r; y += r) {
    const off = (y / r) % 2 === 0 ? 0 : r * 0.75;
    for (let x = -r; x < S + r; x += r * 1.5) {
      const g = ctx.createRadialGradient(x + off, y, 2, x + off, y, r);
      g.addColorStop(0, '#fff');
      g.addColorStop(0.75, '#aaa');
      g.addColorStop(1, '#222');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x + off, y, r * 0.88, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  cachedScaleBump = tex;
  return tex;
}

let cachedArmorBump: THREE.CanvasTexture | null = null;
export function getArmorPlateBumpMap(): THREE.CanvasTexture {
  if (cachedArmorBump) return cachedArmorBump;
  const S = 128;
  const [c, ctx] = makeCanvas(S);
  ctx.fillStyle = '#999';
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, S - 8, S - 8);
  ctx.fillStyle = '#fff';
  [
    [14, 14],
    [S - 14, 14],
    [14, S - 14],
    [S - 14, S - 14],
  ].forEach(([rx, ry]) => {
    ctx.beginPath();
    ctx.arc(rx, ry, 4, 0, Math.PI * 2);
    ctx.fill();
  });
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  cachedArmorBump = tex;
  return tex;
}

let cachedShadowTex: THREE.CanvasTexture | null = null;
export function getContactShadowTexture(): THREE.CanvasTexture {
  if (cachedShadowTex) return cachedShadowTex;
  const S = 128;
  const [c, ctx] = makeCanvas(S);
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0, 'rgba(1, 3, 10, 0.95)');
  g.addColorStop(0.48, 'rgba(2, 5, 14, 0.62)');
  g.addColorStop(1, 'rgba(2, 5, 14, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  cachedShadowTex = new THREE.CanvasTexture(c);
  return cachedShadowTex;
}

let cachedScorchTex: THREE.CanvasTexture | null = null;
export function getScorchDecalTexture(): THREE.CanvasTexture {
  if (cachedScorchTex) return cachedScorchTex;
  const S = 128;
  const [c, ctx] = makeCanvas(S);
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 58);
  g.addColorStop(0, 'rgba(8, 4, 4, 0.84)');
  g.addColorStop(0.5, 'rgba(35, 14, 8, 0.48)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  cachedScorchTex = new THREE.CanvasTexture(c);
  return cachedScorchTex;
}
