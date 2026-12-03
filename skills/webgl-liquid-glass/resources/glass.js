/**
 * WebGL Liquid Glass engine (reusable template):
 * - Renders backdrop with 1/6 soft optical bloom on <canvas id="glass-canvas">
 * - Tracks [data-glass] elements via SDF rounded rectangles with radial edge refraction,
 *   physical-pixel AA/Fresnel rim highlights, [data-glass-hot] hover lift, cursor glow, and click ripples
 * - Sleeps when idle (0% GPU/CPU when animations settle) and degrades gracefully to .no-webgl
 */

const MAX_PANELS = 12;
const TRAIL_LEN = 5;
const MAX_RIPPLES = 4;
const TRAIL_TAU = [34, 68, 110, 160, 220];

export const DEFAULT_THEME_PRESETS = {
  light: {
    sheetTint: [1.0, 1.0, 1.0, 0.24],
    panelTint: [1.0, 0.996, 0.992, 0.29],
    rim: 0.44,
    shadow: 0.072,
    glow: [1.0, 0.96, 0.9, 0.12],
    satBoost: 1.18,
  },
  dark: {
    sheetTint: [0.045, 0.052, 0.078, 0.46],
    panelTint: [0.085, 0.095, 0.13, 0.38],
    rim: 0.24,
    shadow: 0.22,
    glow: [0.55, 0.68, 1.0, 0.2],
    satBoost: 1.22,
  },
};

const VERT_SRC = `
attribute vec2 aPos;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAG_SRC = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

#define MAX_PANELS ${MAX_PANELS}
#define TRAIL_LEN ${TRAIL_LEN}
#define MAX_RIPPLES ${MAX_RIPPLES}

uniform sampler2D uTex;
uniform vec2 uRes;
uniform float uDpr;
uniform vec2 uScreen;
uniform float uImgAspect;
uniform vec4 uSheetTint;
uniform vec4 uPanelTint;
uniform float uRim;
uniform float uShadow;
uniform float uSatBoost;
uniform int uPanelCount;
uniform vec4 uPanelRect[MAX_PANELS];
uniform vec4 uPanelParams[MAX_PANELS];
uniform vec4 uTrail[TRAIL_LEN];
uniform vec4 uLiquid;
uniform vec4 uGlow;
uniform vec4 uRipple[MAX_RIPPLES];

float sdRoundRect(vec2 p, vec2 halfSize, float r) {
  vec2 q = abs(p) - halfSize + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

vec2 coverUv(vec2 uv) {
  float screenAspect = uScreen.x / max(uScreen.y, 1.0);
  vec2 res = uv;
  if (screenAspect > uImgAspect) {
    float scale = uImgAspect / screenAspect;
    res.y = (uv.y - 0.5) * scale + 0.5;
  } else {
    float scale = screenAspect / uImgAspect;
    res.x = (uv.x - 0.5) * scale + 0.5;
  }
  return clamp(res, 0.001, 0.999);
}

// Circular two-ring rotated 9-tap sampler (avoids 3x3 grid echoes)
vec3 sampleWall(vec2 cssPos, float blurCss) {
  vec2 suv = cssPos / uScreen;
  if (blurCss <= 0.1) return texture2D(uTex, coverUv(suv)).rgb;
  vec2 st = vec2(blurCss) / uScreen;
  vec3 acc = texture2D(uTex, coverUv(suv)).rgb * 0.24;
  acc += texture2D(uTex, coverUv(suv + vec2( 0.92,  0.38) * st)).rgb * 0.095;
  acc += texture2D(uTex, coverUv(suv + vec2(-0.38,  0.92) * st)).rgb * 0.095;
  acc += texture2D(uTex, coverUv(suv + vec2(-0.92, -0.38) * st)).rgb * 0.095;
  acc += texture2D(uTex, coverUv(suv + vec2( 0.38, -0.92) * st)).rgb * 0.095;
  acc += texture2D(uTex, coverUv(suv + vec2( 0.48, -0.22) * st)).rgb * 0.095;
  acc += texture2D(uTex, coverUv(suv + vec2(-0.22, -0.48) * st)).rgb * 0.095;
  acc += texture2D(uTex, coverUv(suv + vec2(-0.48,  0.22) * st)).rgb * 0.095;
  acc += texture2D(uTex, coverUv(suv + vec2( 0.22,  0.48) * st)).rgb * 0.095;
  return acc;
}

float liquidField(vec2 cssPos, out vec2 disp) {
  float field = 0.0;
  float total = 0.0;
  disp = vec2(0.0);
  for (int i = 0; i < TRAIL_LEN; i++) {
    vec2 d = cssPos - uTrail[i].xy;
    float s = uTrail[i].z;
    float g = uTrail[i].w * exp(-dot(d, d) / (2.0 * s * s));
    field += g;
    disp -= d * g;
    total += uTrail[i].w;
  }
  field /= max(total, 0.0001);
  disp /= max(total, 0.0001);
  return field;
}

vec2 rippleField(vec2 cssPos, out float slope) {
  vec2 disp = vec2(0.0);
  slope = 0.0;
  for (int i = 0; i < MAX_RIPPLES; i++) {
    float strength = uRipple[i].w;
    if (strength <= 0.0) continue;
    float age = uRipple[i].z;
    vec2 d = cssPos - uRipple[i].xy;
    float dist = length(d);
    float front = age * 340.0;
    float delta = dist - front;
    if (abs(delta) > 46.0) continue;
    float env = exp(-(delta * delta) / 420.0) * exp(-age * 1.45) * strength;
    float wave = sin(delta * 0.22);
    vec2 dir = d / max(dist, 0.001);
    disp += dir * wave * env * 9.0;
    slope += cos(delta * 0.22) * env;
  }
  return disp;
}

float dither(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
}

void main() {
  vec2 fragPx = gl_FragCoord.xy;
  vec2 cssPos = vec2(fragPx.x, uRes.y - fragPx.y) / uDpr;

  vec2 liquidDisp;
  float field = liquidField(cssPos, liquidDisp) * uLiquid.x;
  float lens = 0.24 * (0.55 + 0.45 * uLiquid.y) * (1.0 + 0.45 * uLiquid.z);
  float rSlope;
  vec2 rippleDisp = rippleField(cssPos, rSlope);
  vec2 bend = liquidDisp * uLiquid.x * lens + rippleDisp;

  vec3 col = sampleWall(cssPos + bend, 4.5);
  col = mix(col, uSheetTint.rgb, uSheetTint.a);

  float sdCast = 1e5;
  for (int i = 0; i < MAX_PANELS; i++) {
    if (i >= uPanelCount) break;
    vec2 cp = fragPx - uPanelRect[i].xy + vec2(0.0, 6.0 * uDpr);
    sdCast = min(sdCast, sdRoundRect(cp, uPanelRect[i].zw, uPanelParams[i].x));
  }
  col *= 1.0 - uShadow * smoothstep(16.0 * uDpr, -3.0 * uDpr, sdCast);

  for (int i = 0; i < MAX_PANELS; i++) {
    if (i >= uPanelCount) break;

    vec2 center = uPanelRect[i].xy;
    vec2 halfSize = uPanelRect[i].zw;
    vec2 p = fragPx - center;
    float sd = sdRoundRect(p, halfSize, uPanelParams[i].x);

    if (sd < 2.0) {
      float body = smoothstep(0.75, -0.75, sd);
      float highlight = uPanelParams[i].z;

      float edgeZone = min(min(halfSize.x, halfSize.y), 26.0 * uDpr) + 6.0 * uDpr;
      float inner = clamp(-sd / edgeZone, 0.0, 1.0);
      float prof = (1.0 - inner) * (1.0 - inner);
      float warp = uPanelParams[i].y * (1.0 + 0.55 * highlight) * prof;

      vec2 cCss = vec2(center.x, uRes.y - center.y) / uDpr;
      vec2 warped = cCss + (cssPos - cCss) * (1.0 - warp);

      vec3 glass = sampleWall(warped + bend * 1.25, 2.8);
      float lumaG = dot(glass, vec3(0.299, 0.587, 0.114));
      glass = mix(vec3(lumaG), glass, uSatBoost);

      glass = mix(glass, uSheetTint.rgb, uSheetTint.a * 0.58);
      float tintA = clamp(uPanelTint.a - highlight * 0.04, 0.12, 0.72);
      glass = mix(glass, uPanelTint.rgb, tintA);

      // Physical-pixel Fresnel rim; topBias strictly in [0, 1]
      float rim = smoothstep(-2.5, -0.6, sd) * smoothstep(0.75, -0.2, sd);
      float topBias = 0.5 + 0.5 * clamp(p.y / max(halfSize.y, 1.0), -1.0, 1.0);
      glass += vec3(1.0) * rim * uRim * (0.4 + 0.6 * topBias) * (1.0 + 0.25 * highlight);

      col = mix(col, glass, body);
    }
  }

  float glow = smoothstep(0.04, 0.9, field) * (0.35 + 0.65 * uLiquid.y);
  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col, mix(vec3(luma), col, 1.3), glow * 0.65);
  col += uGlow.rgb * uGlow.a * glow * glow;
  col += vec3(0.92, 0.96, 1.0) * max(rSlope, 0.0) * 0.09;

  col += dither(fragPx) / 255.0;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

function createFallbackCanvas() {
  const c = document.createElement('canvas');
  c.width = 960;
  c.height = 600;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const g = ctx.createLinearGradient(0, 0, c.width, c.height);
  g.addColorStop(0, '#72aee6');
  g.addColorStop(0.5, '#f2c9a0');
  g.addColorStop(1, '#e8986b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
}

function createBackdropCanvas(source) {
  const w = 1120;
  const srcW = source.naturalWidth || source.width || 16;
  const srcH = source.naturalHeight || source.height || 9;
  const h = Math.max(1, Math.round((w * srcH) / srcW));

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) return source;

  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, w, h);

  const tiny = document.createElement('canvas');
  tiny.width = Math.max(1, Math.round(w / 6));
  tiny.height = Math.max(1, Math.round(h / 6));
  const tctx = tiny.getContext('2d');
  if (tctx) {
    tctx.imageSmoothingQuality = 'high';
    tctx.drawImage(out, 0, 0, tiny.width, tiny.height);
    ctx.globalAlpha = 0.48;
    ctx.drawImage(tiny, 0, 0, w, h);
    ctx.globalAlpha = 1;
  }
  return out;
}

function loadWallpaperImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Wallpaper load failed: ${src}`));
    img.src = src;
  });
}

function lerpTheme(cur, target, alpha) {
  cur.rim += (target.rim - cur.rim) * alpha;
  cur.shadow += (target.shadow - cur.shadow) * alpha;
  cur.satBoost += (target.satBoost - cur.satBoost) * alpha;
  for (let i = 0; i < 4; i++) {
    cur.sheetTint[i] += (target.sheetTint[i] - cur.sheetTint[i]) * alpha;
    cur.panelTint[i] += (target.panelTint[i] - cur.panelTint[i]) * alpha;
    cur.glow[i] += (target.glow[i] - cur.glow[i]) * alpha;
  }
}

function themeDiff(a, b) {
  return (
    Math.abs(a.sheetTint[0] - b.sheetTint[0]) +
    Math.abs(a.sheetTint[3] - b.sheetTint[3]) +
    Math.abs(a.panelTint[0] - b.panelTint[0]) +
    Math.abs(a.panelTint[3] - b.panelTint[3]) +
    Math.abs(a.rim - b.rim)
  );
}

export function initLiquidGlass({
  canvasId = 'glass-canvas',
  wallpaperUrl = '/wallpaper.jpg',
  getTheme = () => 'light',
  presets = DEFAULT_THEME_PRESETS,
  observeSelector = 'main, .wrap',
} = {}) {
  const noop = { refresh: () => {}, setTheme: () => {}, destroy: () => {} };
  const canvas = document.getElementById(canvasId);
  if (!canvas) return noop;

  const gl = canvas.getContext('webgl', {
    alpha: false,
    depth: false,
    stencil: false,
    antialias: false,
    preserveDrawingBuffer: false,
  });

  if (!gl || gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS) < 64) {
    document.documentElement.classList.add('no-webgl');
    return noop;
  }

  const compile = (type, src) => {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error('LiquidGlass shader error:', gl.getShaderInfoLog(sh));
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  };

  const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
  const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
  const prog = gl.createProgram();
  if (!vs || !fs || !prog) {
    document.documentElement.classList.add('no-webgl');
    return noop;
  }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error('LiquidGlass link error:', gl.getProgramInfoLog(prog));
    document.documentElement.classList.add('no-webgl');
    return noop;
  }

  const u = {};
  for (const name of [
    'uTex', 'uRes', 'uDpr', 'uScreen', 'uImgAspect', 'uSheetTint', 'uPanelTint',
    'uRim', 'uShadow', 'uSatBoost', 'uPanelCount', 'uPanelRect[0]', 'uPanelParams[0]',
    'uTrail[0]', 'uLiquid', 'uGlow', 'uRipple[0]',
  ]) {
    u[name] = gl.getUniformLocation(prog, name);
  }
  const aPos = gl.getAttribLocation(prog, 'aPos');

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const initialKey = getTheme() === 'dark' ? 'dark' : 'light';
  const state = {
    dpr: 1,
    imgAspect: 16 / 9,
    panels: [],
    highlights: new WeakMap(),
    rectData: new Float32Array(MAX_PANELS * 4),
    paramData: new Float32Array(MAX_PANELS * 4),
    trailData: new Float32Array(TRAIL_LEN * 4),
    rippleData: new Float32Array(MAX_RIPPLES * 4),
    ripples: [],
    liquid: {
      x: 0,
      y: 0,
      placed: false,
      visible: 0,
      targetVisible: 0,
      energy: 0.25,
      press: 0,
      targetPress: 0,
      trail: Array.from({ length: TRAIL_LEN }, () => ({ x: 0, y: 0 })),
    },
    themeCur: structuredClone(presets[initialKey]),
    themeTarget: structuredClone(presets[initialKey]),
    themeSettled: true,
    rafId: 0,
    lastTime: 0,
    pendingFrames: 24,
    animUntil: performance.now() + 700,
    contextLost: false,
    destroyed: false,
  };

  for (let i = 0; i < TRAIL_LEN; i++) {
    state.trailData[i * 4 + 2] = 74 - i * 8;
    state.trailData[i * 4 + 3] = 1 - i * 0.16;
  }

  const uploadTexture = (source) => {
    if (state.destroyed) return;
    const backdrop = createBackdropCanvas(source);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, backdrop);
    const w = source.naturalWidth || source.width || 16;
    const h = source.naturalHeight || source.height || 9;
    state.imgAspect = w / h;
    schedule(4);
  };

  uploadTexture(createFallbackCanvas());
  if (wallpaperUrl) {
    loadWallpaperImage(wallpaperUrl)
      .then((img) => uploadTexture(img))
      .catch((err) => console.warn(err.message));
  }

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(window.innerWidth * dpr));
    const h = Math.max(1, Math.round(window.innerHeight * dpr));
    if (canvas.width !== w || canvas.height !== h || state.dpr !== dpr) {
      state.dpr = dpr;
      canvas.width = w;
      canvas.height = h;
      schedule(3);
    }
  };

  const collectPanels = () => {
    state.panels = Array.from(document.querySelectorAll('[data-glass]')).slice(0, MAX_PANELS).map((node) => {
      const style = getComputedStyle(node);
      const radius = parseFloat(style.borderTopLeftRadius) || 0;
      const strength = parseFloat(node.dataset.glassStrength ?? '1') || 1;
      if (node.hasAttribute('data-glass-hot') && !state.highlights.has(node)) {
        const hl = { cur: 0, target: 0 };
        state.highlights.set(node, hl);
        const setTarget = (v) => {
          hl.target = v;
          schedule(36);
        };
        node.addEventListener('pointerenter', () => setTarget(0.65));
        node.addEventListener('pointerleave', () => setTarget(0));
        node.addEventListener('pointerdown', () => setTarget(1.0));
        node.addEventListener('pointerup', () => setTarget(0.65));
        node.addEventListener('pointercancel', () => setTarget(0));
      }
      return { el: node, radius, strength };
    });
    schedule(3);
  };

  const syncPanels = (dt) => {
    const { dpr, rectData, paramData } = state;
    const ch = canvas.height;
    let count = 0;
    let animating = false;
    const hlAlpha = 1 - Math.exp(-dt / 120);

    for (const item of state.panels) {
      const r = item.el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0 || r.bottom < -40 || r.top > window.innerHeight + 40) continue;

      const idx = count * 4;
      rectData[idx] = (r.left + r.width * 0.5) * dpr;
      rectData[idx + 1] = ch - (r.top + r.height * 0.5) * dpr;
      rectData[idx + 2] = r.width * 0.5 * dpr;
      rectData[idx + 3] = r.height * 0.5 * dpr;

      const hl = state.highlights.get(item.el);
      let hlVal = 0;
      if (hl) {
        hl.cur += (hl.target - hl.cur) * hlAlpha;
        if (Math.abs(hl.target - hl.cur) > 0.004) animating = true;
        else hl.cur = hl.target;
        hlVal = hl.cur;
      }

      const maxR = Math.min(r.width, r.height) * 0.5 * dpr;
      paramData[idx] = Math.min(item.radius * dpr, maxR);
      paramData[idx + 1] = 0.28 * item.strength;
      paramData[idx + 2] = hlVal;
      paramData[idx + 3] = 0;
      count += 1;
    }
    return { count, animating };
  };

  const updateLiquid = (dt) => {
    const liq = state.liquid;
    if (!liq.placed) return false;
    let active = false;
    const prevX = liq.trail[0].x;
    const prevY = liq.trail[0].y;
    let tx = liq.x;
    let ty = liq.y;
    for (let i = 0; i < TRAIL_LEN; i++) {
      const pt = liq.trail[i];
      const k = 1 - Math.exp(-dt / TRAIL_TAU[i]);
      pt.x += (tx - pt.x) * k;
      pt.y += (ty - pt.y) * k;
      if (Math.abs(tx - pt.x) > 0.3 || Math.abs(ty - pt.y) > 0.3) active = true;
      tx = pt.x;
      ty = pt.y;
    }
    const speed = Math.hypot(liq.trail[0].x - prevX, liq.trail[0].y - prevY) / Math.max(dt / 1000, 0.001);
    const targetE = Math.min(1, 0.25 + speed * 0.00075);
    liq.energy += (targetE - liq.energy) * (1 - Math.exp(-dt / (targetE > liq.energy ? 65 : 380)));
    const visK = 1 - Math.exp(-dt / 140);
    liq.visible += (liq.targetVisible - liq.visible) * visK;
    liq.press += (liq.targetPress - liq.press) * visK;
    return active || Math.abs(targetE - liq.energy) > 0.004 || Math.abs(liq.targetVisible - liq.visible) > 0.004;
  };

  const updateRipples = (now) => {
    state.ripples = state.ripples.filter((rp) => (now - rp.born) / 1000 < 1.8);
    state.rippleData.fill(0);
    state.ripples.forEach((rp, idx) => {
      const base = idx * 4;
      state.rippleData[base] = rp.x;
      state.rippleData[base + 1] = rp.y;
      state.rippleData[base + 2] = (now - rp.born) / 1000;
      state.rippleData[base + 3] = rp.strength;
    });
    return state.ripples.length > 0;
  };

  function schedule(frames = 2) {
    state.pendingFrames = Math.max(state.pendingFrames, frames);
    if (!state.rafId && !document.hidden && !state.contextLost && !state.destroyed) {
      state.rafId = requestAnimationFrame(render);
    }
  }

  function render(now) {
    state.rafId = 0;
    if (state.contextLost || state.destroyed || document.hidden) return;

    const dt = state.lastTime ? Math.min(50, now - state.lastTime) : 16;
    state.lastTime = now;
    resize();

    let themeMoving = false;
    if (!state.themeSettled) {
      themeMoving = themeDiff(state.themeCur, state.themeTarget) > 0.002;
      if (themeMoving) {
        lerpTheme(state.themeCur, state.themeTarget, 1 - Math.exp(-dt / 130));
      } else {
        state.themeCur = structuredClone(state.themeTarget);
        state.themeSettled = true;
      }
    }

    const { count, animating } = syncPanels(dt);
    const liqMoving = updateLiquid(dt);
    const ripMoving = updateRipples(now);

    for (let i = 0; i < TRAIL_LEN; i++) {
      const b = i * 4;
      state.trailData[b] = state.liquid.trail[i].x;
      state.trailData[b + 1] = state.liquid.trail[i].y;
    }

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(u['uTex'], 0);
    gl.uniform2f(u['uRes'], canvas.width, canvas.height);
    gl.uniform1f(u['uDpr'], state.dpr);
    gl.uniform2f(u['uScreen'], window.innerWidth, window.innerHeight);
    gl.uniform1f(u['uImgAspect'], state.imgAspect);

    const tc = state.themeCur;
    gl.uniform4f(u['uSheetTint'], tc.sheetTint[0], tc.sheetTint[1], tc.sheetTint[2], tc.sheetTint[3]);
    gl.uniform4f(u['uPanelTint'], tc.panelTint[0], tc.panelTint[1], tc.panelTint[2], tc.panelTint[3]);
    gl.uniform1f(u['uRim'], tc.rim);
    gl.uniform1f(u['uShadow'], tc.shadow);
    gl.uniform1f(u['uSatBoost'], tc.satBoost);
    gl.uniform1i(u['uPanelCount'], count);
    gl.uniform4fv(u['uPanelRect[0]'], state.rectData);
    gl.uniform4fv(u['uPanelParams[0]'], state.paramData);
    gl.uniform4fv(u['uTrail[0]'], state.trailData);
    gl.uniform4f(u['uLiquid'], state.liquid.visible, state.liquid.energy, state.liquid.press, 0);
    gl.uniform4f(u['uGlow'], tc.glow[0], tc.glow[1], tc.glow[2], tc.glow[3]);
    gl.uniform4fv(u['uRipple[0]'], state.rippleData);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    if (state.pendingFrames > 0) state.pendingFrames -= 1;
    if (state.pendingFrames > 0 || animating || liqMoving || ripMoving || themeMoving || now < state.animUntil) {
      state.rafId = requestAnimationFrame(render);
    }
  }

  document.documentElement.classList.add('has-webgl');
  document.documentElement.classList.remove('no-webgl');

  resize();
  collectPanels();
  schedule(30);

  const ac = new AbortController();
  const { signal } = ac;

  window.addEventListener('resize', () => { collectPanels(); schedule(6); }, { passive: true, signal });
  window.addEventListener('scroll', () => schedule(4), { passive: true, signal });

  let ro = null;
  const targetEl = document.querySelector(observeSelector);
  if (targetEl && typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => schedule(6));
    ro.observe(targetEl);
  }

  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const liq = state.liquid;
    if (!liq.placed) {
      for (const pt of liq.trail) { pt.x = e.clientX; pt.y = e.clientY; }
      liq.placed = true;
    }
    liq.x = e.clientX;
    liq.y = e.clientY;
    liq.targetVisible = 1;
    schedule(6);
  }, { passive: true, signal });

  window.addEventListener('pointerdown', (e) => {
    const liq = state.liquid;
    if (e.pointerType !== 'touch') {
      liq.x = e.clientX;
      liq.y = e.clientY;
      liq.targetPress = 1;
    }
    if (state.ripples.length >= MAX_RIPPLES) state.ripples.shift();
    state.ripples.push({ x: e.clientX, y: e.clientY, born: performance.now(), strength: 1 });
    schedule(24);
  }, { passive: true, signal });

  window.addEventListener('pointerup', () => { state.liquid.targetPress = 0; schedule(10); }, { passive: true, signal });
  document.addEventListener('pointerleave', () => { state.liquid.targetVisible = 0; state.liquid.targetPress = 0; schedule(16); }, { signal });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule(4); }, { signal });

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    state.contextLost = true;
    document.documentElement.classList.add('no-webgl');
    document.documentElement.classList.remove('has-webgl');
  }, { signal });

  canvas.addEventListener('webglcontextrestored', () => {
    state.contextLost = false;
    document.documentElement.classList.add('has-webgl');
    document.documentElement.classList.remove('no-webgl');
    schedule(12);
  }, { signal });

  return {
    refresh: () => {
      collectPanels();
      state.animUntil = performance.now() + 450;
      schedule(12);
    },
    setTheme: (theme) => {
      const key = theme === 'dark' ? 'dark' : 'light';
      state.themeTarget = structuredClone(presets[key]);
      state.themeSettled = false;
      schedule(24);
    },
    destroy: () => {
      state.destroyed = true;
      if (state.rafId) cancelAnimationFrame(state.rafId);
      ac.abort();
      ro?.disconnect();
    },
  };
}
