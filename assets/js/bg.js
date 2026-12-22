// L2B background: one WebGL layer behind the whole page, never still.
//   dust   drifts at three depths and parallaxes with the scroll
//   currents stream across the page with trails that stretch when you scroll fast
//   bits   fall in columns with a bright head, re-rolling their colour as they go
// Colours follow the descent: cream on Bitcoin, orange into purple at the seam, Solana's colours below.
const VS = `
precision highp float;
attribute vec4 aA;   // kind, x0, y0, seed
attribute vec4 aB;   // trail index, speed or depth, size, colour slot
uniform vec2 uRes; uniform float uT; uniform float uDpr; uniform float uScroll; uniform float uVel;
uniform float uDTop; uniform float uDBot; uniform vec2 uMouse; uniform float uMouseOn; uniform float uHero;
varying vec3 vC; varying float vA; varying float vK;
float h11(float n){ return fract(sin(n * 127.1) * 43758.5453); }
vec3 pal(float d, float s){
  vec3 a0 = vec3(1.0, 0.95, 0.86), a1 = vec3(1.0), a2 = vec3(1.0, 0.83, 0.56);
  vec3 b0 = vec3(0.97, 0.58, 0.10), b1 = vec3(1.0, 0.74, 0.33), b2 = vec3(0.64, 0.33, 1.0);
  vec3 c0 = vec3(0.62, 0.30, 1.0), c1 = vec3(0.08, 0.95, 0.58), c2 = vec3(0.24, 0.85, 0.83);
  vec3 A = s < 0.5 ? a0 : (s < 1.5 ? a1 : a2);
  vec3 B = s < 0.5 ? b0 : (s < 1.5 ? b1 : b2);
  vec3 C = s < 0.5 ? c0 : (s < 1.5 ? c1 : c2);
  return d < 1.0 ? mix(A, B, smoothstep(0.0, 1.0, d)) : mix(B, C, smoothstep(0.0, 1.0, d - 1.0));
}
void main(){
  float k = aA.x, sd = aA.w, j = aB.x, slot = aB.w;
  vec2 p; float a = 1.0; float sz = aB.z;
  float dMid = (uDTop + uDBot) * 0.5;
  if (k < 0.5) {                                         // dust
    float z = aB.y;
    float y = fract(aA.z - uScroll / uRes.y * (0.06 + 0.4 * z) + uT * 0.0035 * (0.3 + z));
    float x = fract(aA.y + uT * 0.0022 * (z - 0.45) + 0.014 * sin(uT * 0.19 + sd * 40.0));
    p = vec2(x * uRes.x, (y * 1.1 - 0.05) * uRes.y);
    float tw = 0.5 + 0.5 * sin(uT * (0.9 + 2.4 * h11(sd)) + sd * 90.0);
    a = (0.16 + 0.46 * z) * (0.35 + 0.65 * tw);
    sz *= 0.75 + 0.8 * z;
  } else if (k < 1.5) {                                  // currents
    float spd = aB.y * (1.0 + uVel * 3.2);
    float lag = j * (0.0042 + 0.0075 * uVel);
    float s = fract(aA.y + uT * spd * 0.018 - lag);
    float slope = 0.1 + 0.34 * (1.0 - min(1.0, abs(dMid - 1.0)));
    float w = uT * 0.14 + sd * 6.283;
    float y0 = aA.z - uScroll / uRes.y * (0.16 + 0.1 * h11(sd * 3.0));
    float y = y0 + 0.055 * sin(6.283 * (s * 0.85 + sd) + w) + 0.022 * sin(6.283 * (s * 2.2 + sd * 3.1) - w * 1.6) + s * slope;
    p = vec2((s * 1.3 - 0.15) * uRes.x, (fract(y) * 1.24 - 0.12) * uRes.y);
    float fade = smoothstep(0.0, 0.1, s) * (1.0 - smoothstep(0.86, 1.0, s));
    a = fade * (j < 0.5 ? 0.95 : 0.6 * (1.0 - j / 15.0));
    sz *= j < 0.5 ? 1.3 : (1.0 - j / 20.0);
    a *= mix(0.4, 1.0, uHero);
  } else {                                               // falling bits
    float spd = aB.y * (1.0 + uVel * 2.2);
    float span = uRes.y + 420.0;
    float head = fract(aA.z + uT * spd * 0.045 + uScroll / uRes.y * 0.15) * span - 210.0;
    float x = floor(aA.y * uRes.x / 23.0) * 23.0 + 9.0;
    p = vec2(x, head - j * (sz + 3.0));
    float on = step(0.12, h11(floor(uT * 9.0) + sd * 13.0 + j * 1.7));
    a = (j < 0.5 ? 0.62 : 0.34 * (1.0 - j / 16.0)) * on;
    slot = floor(h11(floor(uT * 5.0 + sd * 31.0) + j * 7.0) * 2.999);
    a *= mix(0.35, 1.0, uHero);
  }
  vec2 dm = p - uMouse; float dl = length(dm) + 0.001;
  float f = exp(-(dl * dl) / 45000.0) * uMouseOn;
  p += dm / dl * f * (k < 0.5 ? 64.0 : 40.0);
  a *= 1.0 + f * 0.9;
  float d = clamp(mix(uDTop, uDBot, clamp(p.y / uRes.y, 0.0, 1.0)), 0.0, 2.0);
  vC = pal(d, slot);
  float dark = smoothstep(0.6, 1.6, d);
  vA = a * mix(0.82, 1.0, dark);
  vK = k;
  vec2 n = p / uRes * 2.0 - 1.0;
  gl_Position = vec4(n.x, -n.y, 0.0, 1.0);
  gl_PointSize = max(1.0, sz * uDpr);
}`;
const FS = `precision mediump float; varying vec3 vC; varying float vA; varying float vK;
void main(){ float m = 1.0; if (vK < 1.5) { float r = length(gl_PointCoord - 0.5); m = 1.0 - smoothstep(0.3, 0.5, r); } gl_FragColor = vec4(vC * vA * m, vA * m); }`;

export function startBg(canvas) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: true, premultipliedAlpha: true, depth: false, stencil: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);

  let seed = 19;
  const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const small = Math.min(innerWidth, innerHeight) < 700 || innerWidth < 760;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const A = [], B = [];
  const add = (a, b) => { A.push(...a); B.push(...b); };
  const nDust = small ? 2200 : 6200, nCur = small ? 240 : 640, nBit = small ? 20 : 60;
  const TR = small ? 11 : 14, TB = small ? 12 : 16;
  for (let i = 0; i < nDust; i++) add([0, rnd(), rnd(), rnd()], [0, rnd() ** 1.6, rnd() < 0.85 ? 1.6 : 2.4, Math.floor(rnd() * 3)]);
  for (let i = 0; i < nCur; i++) {
    const x0 = rnd(), y0 = rnd() * 1.2, sd = rnd(), sp = 0.55 + rnd() * 0.9, sz = rnd() < 0.8 ? 1.8 : 2.6, slot = Math.floor(rnd() * 3);
    for (let j = 0; j < TR; j++) add([1, x0, y0, sd], [j, sp, sz, slot]);
  }
  for (let i = 0; i < nBit; i++) {
    const x0 = rnd(), y0 = rnd(), sd = rnd(), sp = 0.5 + rnd() * 1.4, sz = rnd() < 0.7 ? 3 : 4;
    const len = Math.floor(TB * (0.5 + 0.5 * rnd()));
    for (let j = 0; j < len; j++) add([2, x0, y0, sd], [j, sp, sz, 0]);
  }
  const count = A.length / 4;
  const buf = (arr, name) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW); const l = gl.getAttribLocation(prog, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 0, 0); };
  buf(A, 'aA'); buf(B, 'aB');
  const U = {}; ['uRes', 'uT', 'uDpr', 'uScroll', 'uVel', 'uDTop', 'uDBot', 'uMouse', 'uMouseOn', 'uHero'].forEach(n => (U[n] = gl.getUniformLocation(prog, n)));
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);

  let W = 0, H = 0, dpr = 1;
  const size = () => {
    dpr = Math.min(devicePixelRatio || 1, small ? 1.25 : 1.5);
    W = innerWidth; H = innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  size(); addEventListener('resize', () => { size(); if (still) draw(performance.now()); });

  let mx = -9999, my = -9999, tmx = -9999, tmy = -9999, mOn = 0, mWant = 0;
  addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; tmx = e.clientX; tmy = e.clientY; if (mx < -9000) { mx = tmx; my = tmy; } mWant = 1; }, { passive: true });
  addEventListener('mouseout', e => { if (!e.relatedTarget) mWant = 0; });
  let dTop = 0, dBot = 0, lastY = scrollY, vel = 0, lastT = performance.now(), raf = 0;
  const t0 = performance.now();
  function draw(now) {
    const dt = Math.min(0.1, Math.max(0.001, (now - lastT) / 1000)); lastT = now;
    const y = scrollY, v = Math.abs(y - lastY) / dt; lastY = y;
    vel += (Math.min(1, v / 2600) - vel) * (v / 2600 > vel ? 0.25 : 0.05);
    mx += (tmx - mx) * 0.12; my += (tmy - my) * 0.12; mOn += (mWant - mOn) * 0.06;
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(U.uRes, W, H); gl.uniform1f(U.uT, still ? 40 : (now - t0) / 1000); gl.uniform1f(U.uDpr, dpr);
    gl.uniform1f(U.uScroll, still ? 0 : y); gl.uniform1f(U.uVel, still ? 0 : vel);
    gl.uniform1f(U.uDTop, dTop); gl.uniform1f(U.uDBot, dBot);
    gl.uniform2f(U.uMouse, mx, my); gl.uniform1f(U.uMouseOn, still ? 0 : mOn);
    gl.uniform1f(U.uHero, Math.min(1, y / (H * 0.8)));
    gl.drawArrays(gl.POINTS, 0, count);
  }
  function frame(now) { raf = 0; if (document.hidden) return; draw(now); raf = requestAnimationFrame(frame); }
  const go = () => { if (!raf && !still) raf = requestAnimationFrame(frame); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) go(); });
  if (still) draw(performance.now()); else go();
  return {
    points: count,
    depth(top, bot) { dTop = top; dBot = bot; if (still) draw(performance.now()); },
  };
}
