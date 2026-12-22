// L2B hero: a Bitcoin coin made of light, wrapped in Solana's rings, with Bitcoin flowing in and Solana flowing out.
// Plain WebGL, about 60k points, paused when off screen. On load the points fly in from a cloud and assemble the coin;
// as the hero scrolls away they come apart and fall; the cursor pushes them aside.
const VS = `
attribute vec3 aP; attribute float aK; attribute vec3 aC; attribute float aA; attribute float aS; attribute vec3 aR;
uniform vec2 uRes; uniform vec2 uCen; uniform float uR; uniform float uT; uniform float uYaw; uniform float uPitch; uniform float uDpr; uniform float uPass;
uniform float uIntro; uniform float uOut; uniform vec2 uMouse; uniform float uMouseOn;
uniform vec4 uRing[3]; uniform float uTilt[3];
varying vec3 vC; varying float vA;
vec3 rY(vec3 p, float a){ float c=cos(a), s=sin(a); return vec3(c*p.x+s*p.z, p.y, -s*p.x+c*p.z); }
vec3 rX(vec3 p, float a){ float c=cos(a), s=sin(a); return vec3(p.x, c*p.y-s*p.z, s*p.y+c*p.z); }
vec3 rZ(vec3 p, float a){ float c=cos(a), s=sin(a); return vec3(c*p.x-s*p.y, s*p.x+c*p.y, p.z); }
void main(){
  vec2 px; float a = aA; vec3 col = aC; float f = 2600.0;
  if (aK < 0.5) {                      // coin
    vec3 p = rX(rZ(rX(rY(aP, uYaw), 0.05), -0.11), uPitch) * uR;
    float k = f / (f + p.z); px = uCen + p.xy * k;
  } else if (aK < 1.5) {               // ring: aP = (phi, v, index)
    int i = int(aP.z + 0.5);
    vec4 R = i == 0 ? uRing[0] : (i == 1 ? uRing[1] : uRing[2]);
    float tl = i == 0 ? uTilt[0] : (i == 1 ? uTilt[1] : uTilt[2]);
    float ph = aP.x + uT * R.w;
    vec3 p = vec3(R.y * cos(ph), R.x + aP.y, R.y * sin(ph));
    p = rX(rZ(p, tl), uPitch) * uR;
    float back = (sin(ph) + 1.0) * 0.5;
    if ((uPass < 0.5 && p.z < 0.0) || (uPass > 0.5 && p.z >= 0.0)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
    vec3 g = vec3(0.18, 0.96, 0.71), t = vec3(0.23, 0.85, 0.82), v = vec3(0.62, 0.36, 1.0);
    col = back < 0.5 ? mix(g, t, back * 2.0) : mix(t, v, pow((back - 0.5) * 2.0, 0.8));
    col = mix(col, vec3(1.0), aC.x);
    a = aA * (0.42 + 0.5 * (1.0 - back));
    float k = f / (f + p.z); px = uCen + p.xy * k;
  } else {                             // stream: aP = (phase, lane offset, stream index)
    int i = int(aP.z + 0.5);
    float t = fract(aP.x + uT * (0.035 + 0.01 * float(i - (i / 3) * 3)));
    float lane = i == 0 || i == 3 ? -0.56 : (i == 1 || i == 4 ? 0.02 : 0.6);
    if (i < 3) {                       // in from the left
      float x0 = -0.08 * uRes.x, x1 = uCen.x - 0.05 * uR;
      float y0 = uCen.y + lane * uR * 2.6 + (float(i) - 1.0) * 0.08 * uRes.y;
      float e = t * t * (3.0 - 2.0 * t);
      float sig = mix(0.24, 0.04, t) * uR;
      px = vec2(mix(x0, x1, t), mix(y0, uCen.y + lane * uR, e) + aP.y * sig);
      a = aA * smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.82, 1.0, t)) * mix(0.42, 1.0, smoothstep(0.25, 0.72, t));
    } else {                           // out to the right
      float x0 = uCen.x + 0.3 * uR, x1 = uRes.x * 1.06;
      float sig = mix(0.03, 0.09, t) * uR;
      px = vec2(mix(x0, x1, t), uCen.y + lane * uR * 1.04 + aP.y * sig);
      a = aA * smoothstep(0.0, 0.16, t) * (1.0 - smoothstep(0.85, 1.0, t));
    }
  }
  float sd = aR.z;
  if (aK < 1.5) {                      // the coin and its rings assemble from a cloud
    float ki = smoothstep(sd * 0.5, sd * 0.5 + 0.5, uIntro);
    float ke = 1.0 - pow(1.0 - ki, 3.0);
    vec2 from = uCen + aR.xy * uR * (1.8 + 2.6 * sd) + vec2(sin(sd * 40.0), cos(sd * 31.0)) * uR * 0.4;
    vec2 sw = vec2(-aR.y, aR.x) * uR * 0.9 * (1.0 - ke) * (1.0 - ke);
    px = mix(from, px, ke) + sw;
    a *= smoothstep(0.0, 0.35, ki);
  } else {
    a *= smoothstep(0.55, 1.0, uIntro);
  }
  float ko = smoothstep(sd * 0.4, sd * 0.4 + 0.6, uOut);
  px += vec2(aR.x * uR * 1.4, (0.35 + sd) * uRes.y * 0.5) * ko * ko + aR.xy * uR * 0.5 * ko;
  a *= 1.0 - ko * ko;
  vec2 dm = px - uMouse; float dl = length(dm) + 0.001;
  float rr = uR * 0.42;
  float fm = exp(-(dl * dl) / (2.0 * rr * rr)) * uMouseOn;
  px += dm / dl * fm * rr * 0.65;
  a *= 1.0 + fm * 0.5;
  vec2 ndc = px / uRes * 2.0 - 1.0;
  gl_Position = vec4(ndc.x, -ndc.y, 0.0, 1.0);
  gl_PointSize = aS * uDpr;
  vC = col; vA = a;
}`;
const FS = `precision mediump float; varying vec3 vC; varying float vA; void main(){ gl_FragColor = vec4(vC * vA, vA); }`;

export async function startHero(canvas, opts = {}) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
  if (!gl) return null;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);

  let seed = 7;
  const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const small = Math.min(innerWidth, innerHeight) < 700;
  const D = small ? 0.55 : 1;                        // density

  // glyph mask for the ₿
  try { await document.fonts.load('700 200px D'); } catch (e) { /* the fallback font still has a B */ }
  const mk = document.createElement('canvas'); mk.width = mk.height = 256;
  const mg = mk.getContext('2d'); mg.fillStyle = '#fff'; mg.font = '700 200px D, sans-serif'; mg.textAlign = 'center'; mg.textBaseline = 'middle'; mg.fillText('\u20BF', 128, 134);
  const md = mg.getImageData(0, 0, 256, 256).data;
  let bx0 = 1e9, by0 = 1e9, bx1 = -1, by1 = -1;
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) if (md[(y * 256 + x) * 4 + 3] > 128) { bx0 = Math.min(bx0, x); by0 = Math.min(by0, y); bx1 = Math.max(bx1, x); by1 = Math.max(by1, y); }
  const gh = 1.14, gk = (by1 - by0) / gh, gcx = (bx0 + bx1) / 2, gcy = (by0 + by1) / 2;
  const inGlyph = (u, v) => { const x = Math.round(gcx + u * gk), y = Math.round(gcy + v * gk); return x >= 0 && y >= 0 && x < 256 && y < 256 && md[(y * 256 + x) * 4 + 3] > 128; };

  const P = [], K = [], C = [], A = [], S = [], RD = [];
  const push = (p, k, c, a, s) => { P.push(p[0], p[1], p[2]); K.push(k); C.push(c[0], c[1], c[2]); A.push(a); S.push(s); const th = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()); RD.push(Math.cos(th) * rr, Math.sin(th) * rr, rnd()); };
  const W = [1, 0.99, 0.96];
  // streams first (drawn behind)
  const st0 = 0;
  const inCols = [[1, 0.97, 0.9], [1, 0.9, 0.62], [1, 0.95, 0.85]], outCols = [[0.2, 0.96, 0.7], [0.3, 0.88, 0.85], [0.7, 0.5, 1]];
  for (let i = 0; i < 6; i++) {
    const n = Math.round((i < 3 ? 4200 : 2400) * D);
    for (let k = 0; k < n; k++) {
      const c = i < 3 ? inCols[i] : outCols[i - 3].map(x => x + (1 - x) * rnd() * 0.45);
      push([rnd(), gauss(), i], 2, c, 0.35 + 0.6 * rnd(), rnd() < 0.8 ? 1.7 : 2.5);
    }
  }
  const stN = K.length;
  // rings
  const rg0 = K.length;
  const rings = [{ y: -0.56, r: 1.16, h: 0.085, a0: -0.98, a1: 0.32 }, { y: 0.02, r: 1.26, h: 0.1, a0: -1.2, a1: 0.52 }, { y: 0.6, r: 1.14, h: 0.085, a0: -0.82, a1: 0.22 }];
  rings.forEach((r, i) => {
    const n = Math.round(9000 * D * r.r);
    for (let k = 0; k < n; k++) {
      const ph = (r.a0 + (r.a1 - r.a0) * rnd()) * Math.PI, v = (rnd() * 2 - 1) * r.h;
      const edge = Math.abs(v) / r.h > 0.88 ? 1.3 : 1;
      push([ph, v, i], 1, [rnd() * 0.16, 0, 0], Math.min(1, edge * (0.55 + 0.45 * rnd())), rnd() < 0.8 ? 2 : 2.7);
    }
  });
  const rgN = K.length - rg0;
  // coin
  const co0 = K.length;
  const T = 0.15, E = 0.05, LIP = 0.87;
  for (let i = 0; i < 15000 * D; i++) {
    const rr = Math.sqrt(rnd()), th = rnd() * Math.PI * 2, u = rr * Math.cos(th), v = rr * Math.sin(th);
    let h = 0, a = 0.62;
    if (rr > LIP) { h = E * 0.9; a = 0.7; } else if (inGlyph(u, v)) { h = E; a = 0.95; }
    const grad = 0.78 + 0.32 * (-(u + v) / 2);
    push([u, v, -T / 2 - h], 0, W, a * grad * (0.55 + 0.45 * rnd()), rnd() < 0.85 ? 1.8 : 2.6);
  }
  for (let i = 0; i < 11000 * D; i++) { const u = (rnd() - 0.5), v = (rnd() - 0.5) * gh; if (inGlyph(u, v)) push([u, v, -T / 2 - E], 0, W, 0.75 + 0.25 * rnd(), 1.9); }
  for (let i = 0; i < 4200 * D; i++) { const th = rnd() * Math.PI * 2; push([Math.cos(th), Math.sin(th), -T / 2 - E * 0.9], 0, W, 0.85 + 0.15 * rnd(), 2.1); }
  for (let i = 0; i < 2400 * D; i++) { const th = rnd() * Math.PI * 2; push([LIP * Math.cos(th), LIP * Math.sin(th), -T / 2 - E * 0.9 * rnd()], 0, W, 0.5 + 0.4 * rnd(), 1.8); }
  for (let i = 0; i < 2000 * D; i++) { const th = rnd() * Math.PI * 2; push([Math.cos(th), Math.sin(th), T / 2], 0, W, 0.38 + 0.3 * rnd(), 1.8); }
  for (let i = 0; i < 7000 * D; i++) { const th = rnd() * Math.PI * 2, z = -T / 2 - E * 0.9 + (T + E * 0.9) * rnd(); const lam = Math.max(0, -Math.cos(th) * 0.5 - Math.sin(th) * 0.6); push([Math.cos(th), Math.sin(th), z], 0, W, (0.3 + 0.62 * lam) * (0.55 + 0.45 * rnd()), 1.8); }
  const coN = K.length - co0;

  const buf = (arr, loc, size) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW); const l = gl.getAttribLocation(prog, loc); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0); };
  buf(P, 'aP', 3); buf(K, 'aK', 1); buf(C, 'aC', 3); buf(A, 'aA', 1); buf(S, 'aS', 1); buf(RD, 'aR', 3);
  const U = n => gl.getUniformLocation(prog, n);
  const uRes = U('uRes'), uCen = U('uCen'), uR = U('uR'), uT = U('uT'), uYaw = U('uYaw'), uPitch = U('uPitch'), uDpr = U('uDpr'), uPass = U('uPass'), uRing = U('uRing'), uTilt = U('uTilt');
  const uIntro = U('uIntro'), uOut = U('uOut'), uMouse = U('uMouse'), uMouseOn = U('uMouseOn');
  gl.uniform4fv(uRing, new Float32Array([-0.56, 1.16, 0, 0.05, 0.02, 1.26, 0, -0.035, 0.6, 1.14, 0, 0.045]));
  gl.uniform1fv(uTilt, new Float32Array([0.09, -0.05, 0.07]));
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  let W0 = 0, H0 = 0, dpr = 1, cen = [0, 0], R = 100;
  const host = canvas.parentElement;
  function size() {
    dpr = Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2);
    W0 = host.clientWidth; H0 = host.clientHeight;
    canvas.width = Math.round(W0 * dpr); canvas.height = Math.round(H0 * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const narrow = W0 < 760;
    R = narrow ? Math.min(W0 * 0.3, H0 * 0.17) : Math.min(H0 * 0.27, W0 * 0.18);
    cen = narrow ? [W0 * 0.5, H0 * 0.73] : [W0 * 0.7, H0 * 0.52];
    host.style.setProperty('--cx', (cen[0] / W0 * 100).toFixed(1) + '%');
    host.style.setProperty('--cy', (cen[1] / H0 * 100).toFixed(1) + '%');
  }
  size();
  addEventListener('resize', size);
  let mx = 0, my = 0, tx = 0, ty = 0, px = -9999, py = -9999, ppx = -9999, ppy = -9999, pOn = 0, pWant = 0;
  addEventListener('pointermove', e => {
    tx = (e.clientX / innerWidth) * 2 - 1; ty = (e.clientY / innerHeight) * 2 - 1;
    if (e.pointerType === 'touch') return;
    const r = host.getBoundingClientRect(); ppx = e.clientX - r.left; ppy = e.clientY - r.top;
    if (px < -9000) { px = ppx; py = ppy; }
    pWant = ppy > 0 && ppy < r.height ? 1 : 0;
  }, { passive: true });
  addEventListener('mouseout', e => { if (!e.relatedTarget) pWant = 0; });

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const INTRO = opts.intro || 2.8;
  let t0 = performance.now(), visible = true, raf = 0;
  function frame(now) {
    const t = still ? 8 : (now - t0) / 1000;
    mx += (tx - mx) * 0.05; my += (ty - my) * 0.05;
    px += (ppx - px) * 0.14; py += (ppy - py) * 0.14; pOn += (pWant - pOn) * 0.07;
    const intro = still ? 1 : Math.min(1, t / INTRO);
    const out = still ? 0 : Math.max(0, Math.min(1, scrollY / (H0 * 0.85)));
    gl.uniform1f(uIntro, intro); gl.uniform1f(uOut, out);
    gl.uniform2f(uMouse, px * dpr, py * dpr); gl.uniform1f(uMouseOn, still ? 0 : pOn);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(uRes, W0 * dpr, H0 * dpr); gl.uniform2f(uCen, cen[0] * dpr, cen[1] * dpr); gl.uniform1f(uR, R * dpr);
    gl.uniform1f(uT, t); gl.uniform1f(uYaw, -0.44 + 0.24 * Math.sin(t * 0.32) + mx * 0.16); gl.uniform1f(uPitch, 0.24 + my * 0.05); gl.uniform1f(uDpr, dpr);
    gl.uniform1f(uPass, 0); gl.drawArrays(gl.POINTS, st0, stN);
    gl.drawArrays(gl.POINTS, rg0, rgN);
    gl.drawArrays(gl.POINTS, co0, coN);
    gl.uniform1f(uPass, 1); gl.drawArrays(gl.POINTS, rg0, rgN);
    if (!still && visible && !document.hidden) raf = requestAnimationFrame(frame); else raf = 0;
  }
  const go = () => { if (!raf) raf = requestAnimationFrame(frame); };
  new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) go(); }).observe(host);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) go(); });
  go();
  return { points: K.length };
}
