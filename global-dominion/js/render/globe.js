// Global Dominion — interactive 3D globe (Three.js).
// Province colours live in small data textures (one texel per province), so ownership
// changes and map-mode switches only rewrite a few bytes; geometry is built once.
import * as THREE from '../../lib/three.module.min.js';
import { buildFillGeometry, buildBorderSegments } from '../world.js';
import { lonLatToVec3, vec3ToLonLat, clamp, DEG, makeRng } from '../util.js';

const TEXW = 64; // province data texture width
const ARCW = 128;

const NOISE_GLSL = `
float hash13(vec3 p){ p = fract(p*0.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vnoise(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(hash13(i),hash13(i+vec3(1,0,0)),f.x),mix(hash13(i+vec3(0,1,0)),hash13(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash13(i+vec3(0,0,1)),hash13(i+vec3(1,0,1)),f.x),mix(hash13(i+vec3(0,1,1)),hash13(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ return vnoise(p)*0.55 + vnoise(p*2.1)*0.28 + vnoise(p*4.3)*0.17; }`;

const SPHERE_VS = `
varying vec2 vUv; varying vec3 vN; varying vec3 vW;
void main(){ vUv = uv; vN = normalize(position); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`;
const SPHERE_FS = `
uniform sampler2D tDay, tNight, tWater, tBump; uniform vec3 uSun; uniform float uDayNight, uNightLights, uOceanTint;
varying vec2 vUv; varying vec3 vN; varying vec3 vW;
void main(){
  vec3 day = texture(tDay, vUv).rgb;
  float water = texture(tWater, vUv).r;
  // stylised ocean: deepen and cool the blue marble sea
  vec3 ocean = mix(day, vec3(0.05,0.13,0.25) + day*0.55, uOceanTint*water);
  vec3 N = normalize(vN);
  float dl = dot(N, uSun);
  float lit = smoothstep(-0.18, 0.25, dl);
  float light = mix(1.0, mix(0.22, 1.05, lit), uDayNight);
  vec3 col = ocean * light;
  // specular glint on water
  vec3 V = normalize(cameraPosition - vW);
  vec3 Hh = normalize(V + uSun);
  float spec = pow(max(dot(N, Hh), 0.0), 60.0) * water * lit * uDayNight * 0.45;
  col += vec3(1.0,0.95,0.85) * spec;
  vec3 night = texture(tNight, vUv).rgb;
  col += night * (1.0 - lit) * uDayNight * uNightLights * (1.0 - water) * 0.8;
  gl_FragColor = vec4(col, 1.0);
}`;

const FILL_VS = `
attribute float aProv; varying vec2 vUv; varying vec3 vPos; flat varying int vProv; varying vec3 vW;
void main(){ vUv = uv; vPos = position; vProv = int(aProv + 0.5); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`;
const FILL_FS = `
uniform sampler2D tCol, tOwn, tPrev, tAnim, tInfo, tDay, tNight, tBump;
uniform vec3 uSun; uniform float uTime, uDur, uDayNight, uNightLights, uTerrainMix, uRelief, uStripes;
uniform vec2 uBumpTexel;
varying vec2 vUv; varying vec3 vPos; flat varying int vProv; varying vec3 vW;
${NOISE_GLSL}
void main(){
  ivec2 tc = ivec2(vProv % ${TEXW}, vProv / ${TEXW});
  vec4 col = texelFetch(tCol, tc, 0);
  vec4 own = texelFetch(tOwn, tc, 0);
  vec4 inf = texelFetch(tInfo, tc, 0);
  vec3 fill = col.rgb;
  // occupation stripes (owner colour over controller colour)
  if (own.a > 0.5 && uStripes > 0.5) {
    float s = step(0.55, fract((gl_FragCoord.x + gl_FragCoord.y) / 16.0));
    fill = mix(fill, own.rgb, s * 0.8);
  }
  // territory change: new colour spreads from the origin like ink
  vec4 an = texelFetch(tAnim, tc, 0);
  float p = clamp((uTime - an.w) / uDur, 0.0, 1.0);
  if (p < 1.0) {
    vec3 prev = texelFetch(tPrev, tc, 0).rgb;
    float r = max(inf.r, 0.004);
    float d = acos(clamp(dot(normalize(vPos), an.xyz), -1.0, 1.0));
    float n = (fbm(vPos * 90.0) - 0.5) * 0.9 * r;
    float front = p * (2.1 * r) ;
    float m = 1.0 - smoothstep(front - 0.12 * r, front, d + n);
    // bright leading edge
    float edge = smoothstep(front - 0.12*r, front - 0.04*r, d + n) * (1.0 - smoothstep(front - 0.04*r, front, d + n));
    fill = mix(prev, fill, m) + edge * 0.18;
  }
  vec3 terrain = texture(tDay, vUv).rgb;
  // relief shading from the topography map
  float hL = texture(tBump, vUv - vec2(uBumpTexel.x, 0.0)).r, hR = texture(tBump, vUv + vec2(uBumpTexel.x, 0.0)).r;
  float hD = texture(tBump, vUv - vec2(0.0, uBumpTexel.y)).r, hU = texture(tBump, vUv + vec2(0.0, uBumpTexel.y)).r;
  float shade = clamp(1.0 + ((hL - hR) * 0.9 + (hU - hD) * 0.9) * 3.2 * uRelief, 0.75, 1.2);
  float lum = dot(terrain, vec3(0.3, 0.55, 0.15));
  float alpha = col.a * (1.0 - uTerrainMix);
  vec3 base = mix(terrain * 1.05, fill * (0.7 + 0.45 * lum), alpha) * shade;
  // hover / selection
  base = mix(base, vec3(1.0), inf.g * 0.22);
  base *= 1.0 + inf.b * 0.12;
  vec3 N = normalize(vPos);
  float dl = dot(N, uSun);
  float lit = smoothstep(-0.18, 0.25, dl);
  float light = mix(1.0, mix(0.42, 1.05, lit), uDayNight);
  vec3 c = base * light;
  vec3 night = texture(tNight, vUv).rgb;
  c += night * inf.a * (1.0 - lit) * uDayNight * uNightLights * 1.1;
  gl_FragColor = vec4(c, 1.0);
}`;

const BORDER_VS = `
attribute vec3 iA; attribute vec3 iB; attribute float iArc;
uniform sampler2D tArc; uniform vec2 uRes; uniform vec4 uWidth; uniform float uPx;
varying float vType; varying float vAlongSide;
void main(){
  int ai = int(iArc + 0.5);
  vec4 info = texelFetch(tArc, ivec2(ai % ${ARCW}, ai / ${ARCW}), 0);
  int type = int(info.r * 255.0 + 0.5);
  vType = float(type);
  if (type == 0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float w = type == 1 ? uWidth.x : type == 2 ? uWidth.y : type == 3 ? uWidth.z : uWidth.w;
  w *= uPx;
  vec4 cA = projectionMatrix * modelViewMatrix * vec4(iA, 1.0);
  vec4 cB = projectionMatrix * modelViewMatrix * vec4(iB, 1.0);
  vec2 sA = cA.xy / cA.w * uRes * 0.5, sB = cB.xy / cB.w * uRes * 0.5;
  vec2 dir = sB - sA; float L = length(dir); dir = L > 1e-5 ? dir / L : vec2(1.0, 0.0);
  vec2 nrm = vec2(-dir.y, dir.x);
  vec4 c = position.x < 0.5 ? cA : cB;
  vec2 off = nrm * position.y * w + dir * (position.x < 0.5 ? -1.0 : 1.0) * w * 0.5;
  c.xy += off / uRes * 2.0 * c.w * 0.5;
  vAlongSide = position.y;
  gl_Position = c;
}`;
const BORDER_FS = `
uniform vec4 uC1, uC2, uC3, uC4, uC5;
varying float vType; varying float vAlongSide;
void main(){
  int t = int(vType + 0.5);
  vec4 c = t == 1 ? uC1 : t == 2 ? uC2 : t == 3 ? uC3 : t == 4 ? uC4 : uC5;
  float edge = 1.0 - smoothstep(0.55, 1.0, abs(vAlongSide));
  gl_FragColor = vec4(c.rgb, c.a * edge);
}`;

const ATMO_VS = `varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(normalMatrix*normal); vec4 w = modelViewMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*w; }`;
const ATMO_FS = `varying vec3 vN; varying vec3 vW; uniform float uI;
void main(){ float f = dot(normalize(-vW), vN); float a = pow(clamp(1.0 + f*1.05, 0.0, 1.0), 2.6) * uI; gl_FragColor = vec4(0.35,0.6,1.0,1.0)*a; }`;

const CITY_VS = `
attribute float aSize; attribute float aVis; uniform float uPx; uniform float uScale; varying float vA; varying float vS;
void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
  vec3 N = normalize((modelMatrix * vec4(position,1.0)).xyz); vec3 V = normalize(cameraPosition - (modelMatrix*vec4(position,1.0)).xyz);
  float facing = dot(N, V);
  vA = aVis * smoothstep(0.0, 0.15, facing);
  vS = aSize;
  gl_PointSize = max(2.0, aSize * uScale) * uPx * step(0.01, vA); }`;
const CITY_FS = `varying float vA; varying float vS; uniform vec3 uColor;
void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d)*2.0; if (r > 1.0) discard;
  float core = 1.0 - smoothstep(0.25, 0.42, r); float glow = (1.0 - r) * 0.6;
  vec3 c = mix(uColor, vec3(1.0, 0.98, 0.9), core);
  gl_FragColor = vec4(c, (core * 0.95 + glow) * vA); }`;

export class Globe {
  constructor(container, world, rivers, opts = {}) {
    this.world = world;
    this.container = container;
    this.N = world.provinces.length;
    this.opts = Object.assign({ antialias: true, pixelRatio: Math.min(2, window.devicePixelRatio || 1) }, opts);
    this.renderer = new THREE.WebGLRenderer({ antialias: this.opts.antialias, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    this.renderer.setPixelRatio(this.opts.pixelRatio);
    this.renderer.setClearColor(0x03050a, 1);
    this.renderer.autoClear = false;
    container.appendChild(this.renderer.domElement);
    this.canvas = this.renderer.domElement;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.01, 200);
    this.clock = 0;
    this.listeners = {};
    // camera state
    this.cam = { lon: 10, lat: 35, alt: 2.2, vLon: 0, vLat: 0, anim: null };
    this.settings = { dayNight: true, nightLights: 1, relief: 1, stripes: true, provinceBorders: true, rivers: true, cityLights: true, buildings: true, atmosphere: true, terrainMix: 0, labels: true, animations: true };
    this.sun = new THREE.Vector3(1, 0.2, 0).normalize();
    this.hoverProv = -1; this.selectedProv = -1; this.dragPaint = null; this.autoRotate = 0;
    this._build(rivers);
    this._bindInput();
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  on(evt, fn) { (this.listeners[evt] = this.listeners[evt] || []).push(fn); }
  emit(evt, ...a) { for (const f of this.listeners[evt] || []) f(...a); }

  // ------------------------------------------------------------------ build
  _dataTex(w, h, type) {
    const data = type === 'float' ? new Float32Array(w * h * 4) : new Uint8Array(w * h * 4);
    const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, type === 'float' ? THREE.FloatType : THREE.UnsignedByteType);
    t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
    return t;
  }
  _build(rivers) {
    const loader = new THREE.TextureLoader();
    const base = new URL('../../img/', import.meta.url).href;
    const tex = (f, srgb) => { const t = loader.load(base + f, () => this.emit('texture')); t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // shaders work in display space
    this.tDay = tex('earth-blue-marble.jpg'); this.tNight = tex('earth-night.jpg'); this.tWater = tex('earth-water.png'); this.tBump = tex('earth-topology.png');
    this.tDay.wrapS = this.tNight.wrapS = this.tWater.wrapS = this.tBump.wrapS = THREE.RepeatWrapping;
    // ---- base sphere
    this.sphereMat = new THREE.ShaderMaterial({ vertexShader: SPHERE_VS, fragmentShader: SPHERE_FS,
      uniforms: { tDay: { value: this.tDay }, tNight: { value: this.tNight }, tWater: { value: this.tWater }, tBump: { value: this.tBump },
        uSun: { value: this.sun }, uDayNight: { value: 1 }, uNightLights: { value: 1 }, uOceanTint: { value: 0.65 } } });
    this.sphere = new THREE.Mesh(new THREE.SphereGeometry(1, 256, 128), this.sphereMat);
    this.scene.add(this.sphere);
    // ---- province fills
    const TH = Math.ceil(this.N / TEXW);
    this.texH = TH;
    this.tCol = this._dataTex(TEXW, TH); this.tOwn = this._dataTex(TEXW, TH); this.tPrev = this._dataTex(TEXW, TH);
    this.tAnim = this._dataTex(TEXW, TH, 'float'); this.tInfo = this._dataTex(TEXW, TH, 'float');
    for (const p of this.world.provinces) { this.tInfo.image.data[p.id * 4] = p.radius; this.tInfo.image.data[p.id * 4 + 3] = 0.6; this.tAnim.image.data[p.id * 4 + 3] = -1e9; }
    const fg = buildFillGeometry(this.world);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(fg.positions, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(fg.uvs, 2));
    g.setAttribute('aProv', new THREE.BufferAttribute(fg.pids, 1));
    g.setIndex(new THREE.BufferAttribute(fg.index, 1));
    g.computeBoundingSphere();
    this.fillMat = new THREE.ShaderMaterial({ vertexShader: FILL_VS, fragmentShader: FILL_FS,
      uniforms: { tCol: { value: this.tCol }, tOwn: { value: this.tOwn }, tPrev: { value: this.tPrev }, tAnim: { value: this.tAnim }, tInfo: { value: this.tInfo },
        tDay: { value: this.tDay }, tNight: { value: this.tNight }, tBump: { value: this.tBump }, uSun: { value: this.sun }, uTime: { value: 0 }, uDur: { value: 1.6 },
        uDayNight: { value: 1 }, uNightLights: { value: 1 }, uTerrainMix: { value: 0 }, uRelief: { value: 1 }, uStripes: { value: 1 }, uBumpTexel: { value: new THREE.Vector2(1 / 2048, 1 / 1024) } } });
    this.fill = new THREE.Mesh(g, this.fillMat);
    this.fill.renderOrder = 1;
    this.scene.add(this.fill);
    // ---- borders (instanced screen-space ribbons)
    const bs = buildBorderSegments(this.world);
    const bg = new THREE.InstancedBufferGeometry();
    bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
    bg.setIndex([0, 1, 2, 0, 2, 3]);
    bg.setAttribute('iA', new THREE.InstancedBufferAttribute(bs.A, 3));
    bg.setAttribute('iB', new THREE.InstancedBufferAttribute(bs.B, 3));
    bg.setAttribute('iArc', new THREE.InstancedBufferAttribute(bs.I, 1));
    bg.instanceCount = bs.count;
    const AH = Math.ceil(this.world.arcs.length / ARCW);
    this.tArc = this._dataTex(ARCW, AH);
    this.borderMat = new THREE.ShaderMaterial({ vertexShader: BORDER_VS, fragmentShader: BORDER_FS, transparent: true, depthWrite: false,
      uniforms: { tArc: { value: this.tArc }, uRes: { value: new THREE.Vector2(1, 1) }, uPx: { value: this.opts.pixelRatio },
        uWidth: { value: new THREE.Vector4(0.8, 2.1, 1.0, 2.6) },
        uC1: { value: new THREE.Vector4(0.05, 0.05, 0.06, 0.35) }, uC2: { value: new THREE.Vector4(0.04, 0.04, 0.05, 0.92) },
        uC3: { value: new THREE.Vector4(0.06, 0.1, 0.16, 0.55) }, uC4: { value: new THREE.Vector4(1.0, 0.86, 0.35, 0.95) }, uC5: { value: new THREE.Vector4(1, 1, 1, 0.9) } } });
    this.borders = new THREE.Mesh(bg, this.borderMat);
    this.borders.frustumCulled = false; this.borders.renderOrder = 3;
    this.scene.add(this.borders);
    // ---- rivers
    if (rivers) {
      const pts = [];
      const s = rivers.scale; const a = [0, 0, 0], b = [0, 0, 0];
      for (const l of rivers.lines) {
        let x = 0, y = 0; const line = [];
        for (let i = 1; i < l.length; i += 2) { x += l[i]; y += l[i + 1]; line.push(x / s, y / s); }
        for (let i = 0; i + 3 < line.length; i += 2) { lonLatToVec3(line[i], line[i + 1], 1.00075, a); lonLatToVec3(line[i + 2], line[i + 3], 1.00075, b); pts.push(...a, ...b); }
      }
      const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
      this.riverMat = new THREE.LineBasicMaterial({ color: 0x4f8fd0, transparent: true, opacity: 0.7, depthWrite: false });
      this.rivers = new THREE.LineSegments(rg, this.riverMat); this.rivers.renderOrder = 2;
      this.scene.add(this.rivers);
    }
    // ---- atmosphere
    this.atmoMat = new THREE.ShaderMaterial({ vertexShader: ATMO_VS, fragmentShader: ATMO_FS, uniforms: { uI: { value: 1 } }, side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
    this.atmo = new THREE.Mesh(new THREE.SphereGeometry(1.045, 96, 48), this.atmoMat);
    this.scene.add(this.atmo);
    // ---- stars
    const rng = makeRng(7); const sp = [];
    for (let i = 0; i < 2600; i++) { const v = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize().multiplyScalar(80); sp.push(v.x, v.y, v.z); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(sp), 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xcfd8ff, size: 1.3, sizeAttenuation: false, transparent: true, opacity: 0.75, depthWrite: false }));
    this.scene.add(this.stars);
    // ---- cities (points)
    this.cityList = [];
    for (const p of this.world.provinces) p.cities.forEach((c, i) => this.cityList.push({ prov: p.id, idx: i, name: c.name, lon: c.lon, lat: c.lat, pop: c.pop, cap: c.cap, v: lonLatToVec3(c.lon, c.lat, 1.0012) }));
    const cp = new Float32Array(this.cityList.length * 3), cs = new Float32Array(this.cityList.length), cv = new Float32Array(this.cityList.length);
    this.cityList.forEach((c, i) => { cp.set(c.v, i * 3); });
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.BufferAttribute(cp, 3)); cg.setAttribute('aSize', new THREE.BufferAttribute(cs, 1)); cg.setAttribute('aVis', new THREE.BufferAttribute(cv, 1));
    this.cityMat = new THREE.ShaderMaterial({ vertexShader: CITY_VS, fragmentShader: CITY_FS, transparent: true, depthWrite: false, blending: THREE.NormalBlending,
      uniforms: { uPx: { value: this.opts.pixelRatio }, uScale: { value: 1 }, uColor: { value: new THREE.Color(1.0, 0.78, 0.35) } } });
    this.cities = new THREE.Points(cg, this.cityMat); this.cities.renderOrder = 5; this.cities.frustumCulled = false;
    this.scene.add(this.cities);
    // ---- 3D city blocks (shown when zoomed in)
    this.blockMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x2a2418, transparent: true, opacity: 0 });
    this.blocks = null;
    this.amb = new THREE.AmbientLight(0xffffff, 0.55); this.dir = new THREE.DirectionalLight(0xffffff, 0.9);
    this.scene.add(this.amb, this.dir);
    // ---- labels
    this.labelGroup = new THREE.Group(); this.labelGroup.renderOrder = 6; this.scene.add(this.labelGroup);
    this.labels = new Map();
    // overlay canvas
    this.overlay = document.createElement('canvas');
    this.overlay.className = 'globe-overlay';
    this.container.appendChild(this.overlay);
    this.octx = this.overlay.getContext('2d');
  }

  // ------------------------------------------------------------------ data updates
  setProvinceColor(pid, rgb, alpha = 255) { const d = this.tCol.image.data, o = pid * 4; d[o] = rgb[0]; d[o + 1] = rgb[1]; d[o + 2] = rgb[2]; d[o + 3] = alpha; this.tCol.needsUpdate = true; }
  setOwnerStripe(pid, rgb, on) { const d = this.tOwn.image.data, o = pid * 4; d[o] = rgb[0]; d[o + 1] = rgb[1]; d[o + 2] = rgb[2]; d[o + 3] = on ? 255 : 0; this.tOwn.needsUpdate = true; }
  getProvinceColor(pid) { const d = this.tCol.image.data, o = pid * 4; return [d[o], d[o + 1], d[o + 2]]; }
  // start the ink-spread animation for a province from `origin` (unit vector)
  animateProvince(pid, prevRgb, origin) {
    if (!this.settings.animations) return;
    const pd = this.tPrev.image.data, o = pid * 4;
    pd[o] = prevRgb[0]; pd[o + 1] = prevRgb[1]; pd[o + 2] = prevRgb[2]; pd[o + 3] = 255;
    const a = this.tAnim.image.data;
    const p = this.world.provinces[pid];
    const v = origin || p.v;
    a[o] = v[0]; a[o + 1] = v[1]; a[o + 2] = v[2]; a[o + 3] = this.clock;
    this.tPrev.needsUpdate = true; this.tAnim.needsUpdate = true;
  }
  setDevelopment(pid, v) { this.tInfo.image.data[pid * 4 + 3] = v; this.tInfo.needsUpdate = true; }
  setHighlight(pid, field, v) { this.tInfo.image.data[pid * 4 + field] = v; this.tInfo.needsUpdate = true; }
  clearHighlights(field) { const d = this.tInfo.image.data; for (let i = 0; i < this.N; i++) d[i * 4 + field] = 0; this.tInfo.needsUpdate = true; }
  setArcTypes(types) { this.tArc.image.data.set(types); this.tArc.needsUpdate = true; }
  arcTypeBuffer() { return new Uint8Array(this.tArc.image.data.length); }

  // ------------------------------------------------------------------ cities
  updateCities(cityPop, eraLevel) {
    // cityPop(prov, idx) -> current population
    const sz = this.cities.geometry.attributes.aSize;
    this.cityList.forEach((c, i) => { c.cur = cityPop(c.prov, c.idx); sz.array[i] = c.cur > 0 ? clamp(Math.log10(Math.max(1, c.cur)) * 2.2 - 7.5, 1.2, 9) : 0; });
    sz.needsUpdate = true;
    this.eraLevel = eraLevel;
    this._buildBlocks(eraLevel);
  }
  _buildBlocks(era) {
    if (this.blocks) { this.scene.remove(this.blocks); this.blocks.geometry.dispose(); this.blocks = null; }
    const list = this.cityList.filter(c => c.cur > 60000).sort((a, b) => b.cur - a.cur).slice(0, 1400);
    let count = 0;
    const per = list.map(c => { const n = Math.round(clamp(Math.sqrt(c.cur / 1e5) * 4 * (0.6 + era * 0.5), 2, 46)); count += n; return n; });
    if (!count) return;
    const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
    const mesh = new THREE.InstancedMesh(box, this.blockMat, count);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    let k = 0;
    list.forEach((c, ci) => {
      const rng = makeRng(c.prov * 131 + c.idx * 7 + 3);
      const radiusKm = Math.sqrt(c.cur / 1e6) * 9 + 3;
      for (let j = 0; j < per[ci]; j++) {
        const ang = rng() * Math.PI * 2, rr = Math.sqrt(rng()) * radiusKm / 6371 / DEG;
        const lon = c.lon + Math.cos(ang) * rr / Math.max(0.2, Math.cos(c.lat * DEG)), lat = c.lat + Math.sin(ang) * rr;
        const v = new THREE.Vector3(...lonLatToVec3(lon, lat, 1.0007));
        q.setFromUnitVectors(up, v.clone().normalize());
        const centre = 1 - rr * DEG * 6371 / radiusKm * 0.7;
        const hKm = (0.25 + rng() * 0.8) * (0.4 + era * 0.55) * (0.5 + centre) * (c.cur > 2e6 ? 1.4 : 1);
        const wKm = 0.9 + rng() * 1.4;
        s.set(wKm / 6371, hKm * 1.8 / 6371, wKm / 6371);
        m.compose(v, q, s);
        mesh.setMatrixAt(k, m);
        const g = 0.55 + rng() * 0.35;
        col.setRGB(g * (era > 1.5 ? 0.85 : 1.0), g * 0.95, g * (era > 1.5 ? 1.05 : 0.85));
        mesh.setColorAt(k, col);
        k++;
      }
    });
    mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.frustumCulled = false; mesh.renderOrder = 4;
    this.blocks = mesh; this.scene.add(mesh);
  }

  // ------------------------------------------------------------------ labels
  setLabel(key, mesh) {
    const old = this.labels.get(key);
    if (old) { this.labelGroup.remove(old); old.geometry.dispose(); old.material.map?.dispose(); old.material.dispose(); }
    if (mesh) { this.labels.set(key, mesh); this.labelGroup.add(mesh); } else this.labels.delete(key);
  }
  clearLabels() { for (const k of [...this.labels.keys()]) this.setLabel(k, null); }

  // ------------------------------------------------------------------ camera
  resize() {
    const w = this.container.clientWidth || window.innerWidth, h = this.container.clientHeight || window.innerHeight;
    this.w = w; this.h = h;
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
    const pr = this.renderer.getPixelRatio();
    this.overlay.width = Math.round(w * pr); this.overlay.height = Math.round(h * pr);
    this.overlay.style.width = w + 'px'; this.overlay.style.height = h + 'px';
    this.octx.setTransform(pr, 0, 0, pr, 0, 0);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.borderMat.uniforms.uRes.value.set(w * pr, h * pr);
  }
  setPixelRatio(pr) { this.opts.pixelRatio = pr; this.renderer.setPixelRatio(pr); this.borderMat.uniforms.uPx.value = pr; this.cityMat.uniforms.uPx.value = pr; this.resize(); }
  _updateCamera() {
    const c = this.cam;
    const tilt = clamp((0.55 - c.alt) / 0.5, 0, 1) * 38 * DEG;
    const T = new THREE.Vector3(...lonLatToVec3(c.lon, c.lat, 1));
    const n = T.clone().normalize();
    const north = new THREE.Vector3(0, 1, 0).sub(n.clone().multiplyScalar(n.y)).normalize();
    if (!isFinite(north.x) || north.lengthSq() < 1e-6) north.set(1, 0, 0);
    const pos = T.clone().add(n.clone().multiplyScalar(c.alt * Math.cos(tilt))).add(north.clone().multiplyScalar(-c.alt * Math.sin(tilt)));
    this.camera.position.copy(pos);
    this.camera.up.copy(north.clone().multiplyScalar(Math.cos(tilt)).add(n.clone().multiplyScalar(Math.sin(tilt))));
    this.camera.lookAt(T);
    this.camera.near = Math.max(0.0015, c.alt * 0.25);
    this.camera.far = c.alt + 100;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }
  flyTo(lon, lat, alt, ms = 1400) {
    const c = this.cam;
    let dLon = ((lon - c.lon + 540) % 360) - 180;
    const from = { lon: c.lon, lat: c.lat, alt: c.alt }, to = { lon: c.lon + dLon, lat, alt: alt ?? c.alt };
    const peak = Math.max(from.alt, to.alt) + Math.min(1.2, Math.hypot(dLon, lat - c.lat) / 90);
    c.anim = { from, to, t: 0, ms, peak };
    c.vLon = c.vLat = 0;
  }
  zoomBy(f, sx, sy) {
    const c = this.cam;
    const old = c.alt;
    c.alt = clamp(c.alt * f, 0.018, 3.6);
    if (sx != null && f < 1) { // zoom towards cursor
      const ll = this.pickLonLat(sx, sy);
      if (ll) { const k = 1 - c.alt / old; let dl = ((ll[0] - c.lon + 540) % 360) - 180; c.lon += dl * k; c.lat = clamp(c.lat + (ll[1] - c.lat) * k, -85, 85); }
    }
    c.anim = null;
  }
  pan(dx, dy) { const c = this.cam; const s = c.alt * 0.8; c.lon += dx * s / Math.max(0.25, Math.cos(c.lat * DEG)); c.lat = clamp(c.lat + dy * s, -85, 85); c.anim = null; }

  // ------------------------------------------------------------------ input & picking
  _bindInput() {
    const el = this.canvas;
    el.style.touchAction = 'none';
    let down = null, moved = false;
    const pointers = new Map();
    let pinch = null;
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('pointerdown', e => {
      el.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), alt: this.cam.alt }; }
      down = { x: e.clientX, y: e.clientY, button: e.button, t: performance.now() }; moved = false;
      if (this.dragPaint && e.button === 0) { const r2 = el.getBoundingClientRect(); const pid = this.pick(e.clientX - r2.left, e.clientY - r2.top); if (pid >= 0) this.dragPaint(pid); }
      this.cam.vLon = this.cam.vLat = 0; this.cam.anim = null;
    });
    el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect();
      this.mouse = { x: e.clientX - r.left, y: e.clientY - r.top };
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pointers.size === 2) { const [a, b] = [...pointers.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); this.cam.alt = clamp(pinch.alt * pinch.d / Math.max(10, d), 0.018, 3.6); moved = true; return; }
      if (down && this.dragPaint && down.button === 0) {
        moved = true;
        const r2 = el.getBoundingClientRect();
        const pid = this.pick(e.clientX - r2.left, e.clientY - r2.top);
        if (pid >= 0) this.dragPaint(pid);
        return;
      }
      if (down) {
        const dx = e.clientX - down.x, dy = e.clientY - down.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
        if (moved) {
          const s = this.cam.alt * 0.0019 * (40 / this.camera.fov);
          const kx = -dx * s * 57.3 / Math.max(0.2, Math.cos(this.cam.lat * DEG)) / 57.3, ky = dy * s;
          this.cam.lon += kx; this.cam.lat = clamp(this.cam.lat + ky, -85, 85);
          this.cam.vLon = kx; this.cam.vLat = ky;
          down.x = e.clientX; down.y = e.clientY;
        }
      } else this._hover();
    });
    const up = e => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (!down) return;
      if (!moved) {
        const r = el.getBoundingClientRect();
        const pid = this.pick(e.clientX - r.left, e.clientY - r.top);
        this.emit(down.button === 2 ? 'rightclick' : 'click', pid, e);
      }
      down = null;
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', () => { if (!down) { this.mouse = null; this._setHover(-1); } });
    el.addEventListener('wheel', e => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const f = Math.pow(1.0018, e.deltaY * (e.deltaMode === 1 ? 30 : 1));
      this.zoomBy(f, e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
  }
  _ray(sx, sy) {
    const ndc = new THREE.Vector2(sx / this.w * 2 - 1, -(sy / this.h) * 2 + 1);
    const rc = new THREE.Raycaster(); rc.setFromCamera(ndc, this.camera);
    return rc.ray;
  }
  pickLonLat(sx, sy) {
    const ray = this._ray(sx, sy);
    const o = ray.origin, d = ray.direction;
    const b = o.dot(d), c = o.lengthSq() - 1, disc = b * b - c;
    if (disc < 0) return null;
    const t = -b - Math.sqrt(disc);
    if (t < 0) return null;
    const p = o.clone().add(d.clone().multiplyScalar(t));
    return vec3ToLonLat(p.x, p.y, p.z);
  }
  pick(sx, sy) { const ll = this.pickLonLat(sx, sy); return ll ? this.world.provinceAt(ll[0], ll[1]) : -1; }
  _hover() {
    if (!this.mouse) return;
    const pid = this.pick(this.mouse.x, this.mouse.y);
    this._setHover(pid);
  }
  _setHover(pid) {
    if (pid === this.hoverProv) return;
    if (this.hoverProv >= 0) this.setHighlight(this.hoverProv, 1, 0);
    this.hoverProv = pid;
    if (pid >= 0) this.setHighlight(pid, 1, 1);
    this.emit('hover', pid);
  }
  // project a unit-sphere point to screen; returns null if behind the globe
  project(v, out = {}) {
    const p = this._tmpV || (this._tmpV = new THREE.Vector3());
    p.set(v[0], v[1], v[2]);
    const cp = this.camera.position;
    const facing = (p.x * (cp.x - p.x) + p.y * (cp.y - p.y) + p.z * (cp.z - p.z));
    if (facing < 0) return null;
    p.project(this.camera);
    if (p.z > 1) return null;
    out.x = (p.x + 1) / 2 * this.w; out.y = (1 - p.y) / 2 * this.h; out.f = facing;
    return out;
  }
  // pixel size of a world-space length at a point
  pxPerUnit(v) {
    const d = this.camera.position.distanceTo(this._tmpW || (this._tmpW = new THREE.Vector3())).valueOf();
    return d;
  }
  screenScale(v) {
    const dx = this.camera.position.x - v[0], dy = this.camera.position.y - v[1], dz = this.camera.position.z - v[2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    return (this.h / 2) / Math.tan(this.camera.fov * DEG / 2) / d;
  }
  viewCenter() { return [this.cam.lon, this.cam.lat]; }

  // ------------------------------------------------------------------ frame
  frame(dt) {
    this.clock += dt;
    const c = this.cam;
    if (c.anim) {
      const a = c.anim; a.t += dt * 1000 / a.ms;
      const t = Math.min(1, a.t), e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      c.lon = a.from.lon + (a.to.lon - a.from.lon) * e; c.lat = a.from.lat + (a.to.lat - a.from.lat) * e;
      const base = a.from.alt + (a.to.alt - a.from.alt) * e;
      c.alt = base + (a.peak - Math.max(a.from.alt, a.to.alt)) * Math.sin(Math.PI * e) * 0.6;
      if (t >= 1) c.anim = null;
    } else if (this.autoRotate) { c.lon += this.autoRotate * dt;
    } else if (Math.abs(c.vLon) + Math.abs(c.vLat) > 1e-5) {
      c.lon += c.vLon * 0.9; c.lat = clamp(c.lat + c.vLat * 0.9, -85, 85);
      c.vLon *= 0.9; c.vLat *= 0.9;
    }
    c.lon = ((c.lon + 540) % 360) - 180;
    this._updateCamera();
    const S = this.settings;
    const u = this.fillMat.uniforms;
    u.uTime.value = this.clock; u.uDayNight.value = S.dayNight ? 1 : 0; u.uNightLights.value = S.cityLights ? S.nightLights : 0;
    u.uTerrainMix.value = S.terrainMix; u.uRelief.value = S.relief; u.uStripes.value = S.stripes ? 1 : 0;
    this.sphereMat.uniforms.uDayNight.value = S.dayNight ? 1 : 0; this.sphereMat.uniforms.uNightLights.value = S.cityLights ? S.nightLights : 0;
    // border fading with zoom
    const alt = c.alt;
    const bu = this.borderMat.uniforms;
    bu.uC1.value.w = S.provinceBorders ? clamp((1.6 - alt) / 1.0, 0, 1) * 0.4 : 0;
    bu.uWidth.value.y = alt > 1.5 ? 1.6 : alt > 0.6 ? 2.0 : 2.4;
    if (this.riverMat) { this.riverMat.opacity = S.rivers ? clamp((1.3 - alt) / 0.8, 0, 0.75) : 0; this.rivers.visible = this.riverMat.opacity > 0.01; }
    this.atmo.visible = S.atmosphere;
    // cities
    const vis = this.cities.geometry.attributes.aVis;
    const thr = alt > 2 ? 3e6 : alt > 1.2 ? 1.2e6 : alt > 0.6 ? 4e5 : alt > 0.3 ? 1.2e5 : alt > 0.12 ? 4e4 : 0;
    for (let i = 0; i < this.cityList.length; i++) vis.array[i] = this.cityList[i].cur >= thr && this.cityList[i].cur > 0 ? 1 : 0;
    vis.needsUpdate = true;
    this.cityMat.uniforms.uScale.value = clamp(1.25 - alt * 0.3, 0.6, 1.25);
    this.cities.visible = S.cityLights;
    if (this.blocks) {
      this.blockMat.opacity = S.buildings ? clamp((0.16 - alt) / 0.08, 0, 1) : 0;
      this.blocks.visible = this.blockMat.opacity > 0.01;
    }
    // lights follow the sun (or camera when day/night is off)
    const sunDir = S.dayNight ? this.sun : this.camera.position.clone().normalize();
    this.dir.position.copy(sunDir).multiplyScalar(5);
    // labels: fade by on-screen size
    for (const [, m] of this.labels) {
      const ud = m.userData;
      const sc = this.screenScale(ud.center) * ud.height;
      const facing = ud.center[0] * this.camera.position.x + ud.center[1] * this.camera.position.y + ud.center[2] * this.camera.position.z;
      let o = clamp((sc - 7) / 6, 0, 1) * clamp((ud.maxPx - sc) / (ud.maxPx * 0.4), 0, 1);
      if (facing < 0.2) o = 0;
      m.material.opacity = S.labels ? o * (ud.alpha ?? 0.92) : 0;
      m.visible = m.material.opacity > 0.01;
    }
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    // overlay
    const ctx = this.octx;
    ctx.clearRect(0, 0, this.w, this.h);
    this.emit('overlay', ctx);
  }
  // render to an image (for exports)
  snapshot(width, height) {
    const oldW = this.w, oldH = this.h;
    const rt = new THREE.WebGLRenderTarget(width, height, { samples: 4 });
    this.camera.aspect = width / height; this.camera.updateProjectionMatrix();
    this.borderMat.uniforms.uRes.value.set(width, height);
    const oldPx = this.borderMat.uniforms.uPx.value; this.borderMat.uniforms.uPx.value = width / 1200;
    this.renderer.setRenderTarget(rt); this.renderer.clear(); this.renderer.render(this.scene, this.camera);
    const buf = new Uint8Array(width * height * 4);
    this.renderer.readRenderTargetPixels(rt, 0, 0, width, height, buf);
    this.renderer.setRenderTarget(null); rt.dispose();
    this.borderMat.uniforms.uPx.value = oldPx;
    this.camera.aspect = oldW / oldH; this.camera.updateProjectionMatrix(); this.resize();
    const cv = document.createElement('canvas'); cv.width = width; cv.height = height;
    const ctx = cv.getContext('2d'); const img = ctx.createImageData(width, height);
    for (let y = 0; y < height; y++) img.data.set(buf.subarray((height - 1 - y) * width * 4, (height - y) * width * 4), y * width * 4);
    ctx.putImageData(img, 0, 0);
    return cv;
  }
}
export { THREE, TEXW };
