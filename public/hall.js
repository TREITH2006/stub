// The 3D cinema hall behind every page: velvet seats, curtain, a screen that lights the room,
// a projector beam with dust. All drawn live, so it is as sharp as the display it runs on.
import * as T from 'three';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';
import { RectAreaLightUniformsLib } from './vendor/RectAreaLightUniformsLib.js';

const ROWS = 11, COLS = 24, SW = 19, SH = 7.95, SY = 5.3, SZ = -12;
export const seatRow = l => Math.max(0, Math.min(ROWS - 1, l.toUpperCase().charCodeAt(0) - 65));

export function makeHall(canvas, { still = false } = {}) {
  const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05;
  RectAreaLightUniformsLib.init();
  const scene = new T.Scene(); scene.background = new T.Color('#0b0808'); scene.fog = new T.Fog('#0d0a0a', 24, 66);
  const cam = new T.PerspectiveCamera(46, 1, .1, 120);

  // ---------- textures made in code
  const tex = (w, h, draw, rx = 1, ry = 1, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
  let sd = 7; const R = () => (sd = sd * 16807 % 2147483647) / 2147483647;
  const velvetBump = tex(256, 256, (g, w, h) => { const d = g.createImageData(w, h); for (let i = 0; i < d.data.length; i += 4) { const v = 118 + R() * 90; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); }, 3, 3, false);
  const carpet = tex(512, 512, (g, w) => { g.fillStyle = '#231a19'; g.fillRect(0, 0, w, w); for (let i = 0; i < 42000; i++) { const v = R(); g.fillStyle = v > .5 ? `rgba(120,92,80,${R() * .13})` : `rgba(0,0,0,${R() * .35})`; g.fillRect(R() * w, R() * w, 1.5, 3); } }, 10, 10);
  const grainB = tex(256, 256, (g, w) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, w); for (let i = 0; i < 2600; i++) { const x = R() * w, y = R() * w; g.strokeStyle = `rgba(${R() > .5 ? '255,255,255' : '0,0,0'},.16)`; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - .5) * 15, y + (R() - .5) * 15); g.stroke(); } }, 2, 2, false);
  const glow = tex(128, 128, (g, w) => { const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.35, 'rgba(255,255,255,.36)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, w, w); });

  // ---------- room
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); scene.add(m); return m; };
  const std = (color, roughness = .9, o = {}) => new T.MeshStandardMaterial({ color, roughness, ...o });
  const rowZ = r => -3.6 + r * 1.62, rowY = r => r * .44;
  for (let r = 0; r < ROWS; r++) add(new T.BoxGeometry(34, 6, 1.64), std('#ffffff', .95, { map: carpet }), 0, rowY(r) - 3, rowZ(r) + .1);
  add(new T.BoxGeometry(34, 6, 16), std('#ffffff', .95, { map: carpet }), 0, rowY(ROWS - 1) - 3, rowZ(ROWS) + 7.2);
  add(new T.BoxGeometry(34, .3, 9), std('#0d0a0a', .52), 0, -.15, -8.4);
  add(new T.BoxGeometry(26, 1.05, 3.4), std('#0f0b0b', .5), 0, .4, -10.9);
  const wallM = std('#1d1717', .92), ribM = std('#4a3123', .5), brass = std('#a98752', .34, { metalness: .9 });
  for (const s of [-1, 1]) { add(new T.BoxGeometry(.4, 18, 46), wallM, s * 16.4, 6, 7); add(new T.BoxGeometry(.46, .05, 46), brass, s * 16.05, 3.1, 7); add(new T.BoxGeometry(.46, .05, 46), brass, s * 16.05, 10.2, 7); }
  add(new T.BoxGeometry(34, 18, .4), wallM, 0, 6, SZ - 1.6); add(new T.BoxGeometry(34, .5, 50), std('#0f0c0c', 1), 0, 13.4, 6); add(new T.BoxGeometry(34, 18, .4), wallM, 0, 6, 26.6); add(new T.BoxGeometry(5, 1.7, .3), std('#12030a', .4), 0, 11.5, 26.3);
  const M = new T.Matrix4(), P = new T.Vector3(), Q = new T.Quaternion(), S = new T.Vector3(1, 1, 1), UP = new T.Vector3(0, 1, 0);
  const inst = (geo, mat, list) => { const m = new T.InstancedMesh(geo, mat, list.length); list.forEach((l, i) => { P.set(l[0], l[1], l[2]); Q.setFromAxisAngle(UP, l[3] || 0); S.setScalar(l[4] ?? 1); m.setMatrixAt(i, M.compose(P, Q, S)); }); m.frustumCulled = false; scene.add(m); return m; };
  const ribs = [], lamps = []; for (const s of [-1, 1]) for (let i = 0; i < 40; i++) ribs.push([s * 16.05, 6.65, -11 + i * 1.02]);
  inst(new T.CylinderGeometry(.2, .2, 6.9, 10), ribM, ribs); inst(new T.CylinderGeometry(.22, .22, 8.4, 10), ribM, Array.from({ length: 31 }, (_, i) => [(i - 15) * 1.04, 7.6, 26.3]).filter(q => Math.abs(q[0]) > 3));
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) lamps.push([s * 15.7, 6.3, -7 + i * 6.4]);
  inst(new T.CylinderGeometry(.26, .16, .9, 16), brass, lamps); inst(new T.SphereGeometry(.2, 16, 10), new T.MeshBasicMaterial({ color: '#ffd2a0' }), lamps.map(l => [l[0], l[1] + .5, l[2]]));
  const spr = (x, y, z, w, h, c, o) => { const m = new T.Sprite(new T.SpriteMaterial({ map: glow, color: c, transparent: true, opacity: o, blending: T.AdditiveBlending, depthWrite: false, fog: false })); m.position.set(x, y, z); m.scale.set(w, h, 1); scene.add(m); return m; };
  lamps.forEach(l => { spr(l[0] - Math.sign(l[0]) * .1, l[1] + 1.2, l[2], 3, 5.6, '#e08a4c', .2); });
  for (const s of [-1, 1]) for (const z of [-4, 9]) { const l = new T.PointLight('#ffa060', 26, 15, 1.7); l.position.set(s * 14.2, 7, z); scene.add(l); }
  for (let i = 0; i < 28; i++) spr((i % 7 - 3) * 4.2, 13.05, -6 + (i / 7 | 0) * 7, .2, .2, '#ffdcb4', .55);

  spr(0, 11.6, 25, 4.4, 4.4, '#fff3da', .95); spr(0, 11.6, 25, 14, 3, '#ffd9b0', .4);

  // ---------- seats
  const box = (w, h, d, r, x, y, z, rx = 0) => { const g = new RoundedBoxGeometry(w, h, d, 5, r); g.rotateX(rx); g.translate(x, y, z); return g; };
  const shadeLow = g => { const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const v = .16 + .84 * T.MathUtils.smoothstep(p.getY(i), .15, 1.25); c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = v; } g.setAttribute('color', new T.BufferAttribute(c, 3)); return g; };
  const seatG = shadeLow(mergeGeometries([box(.8, .82, .2, .085, 0, .82, .3, .15), box(.72, .3, .24, .1, 0, 1.39, .385, .15), box(.66, .5, .12, .055, 0, .84, .2, .15), box(.74, .2, .7, .08, 0, .46, -.12, .07)]));
  const armG = shadeLow(mergeGeometries([box(.08, .5, .56, .03, -.46, .46, .02), box(.08, .5, .56, .03, .46, .46, .02), box(.13, .055, .64, .025, -.46, .73, -.02), box(.13, .055, .64, .025, .46, .73, -.02)]));
  const spots = [], at = (r, n) => spots[r * COLS + n - 1];
  for (let r = 0; r < ROWS; r++) for (let n = 1; n <= COLS; n++) { const aisle = n <= 6 ? -1.25 : n > 18 ? 1.25 : 0, x = (n - 12.5) * .99 + aisle; spots.push([x, rowY(r), rowZ(r) - x * x * .0052 + .35, -x * .013]); }
  const velvet = std('#6b1a24', .44, { bumpMap: grainB, bumpScale: .5, vertexColors: true });
  const seats = inst(seatG, velvet, spots); inst(armG, std('#2a1c15', .36, { vertexColors: true }), spots);
  const tint = new T.Color(); spots.forEach((_, i) => seats.setColorAt(i, tint.setScalar(.8 + R() * .2)));
  const mine = new T.InstancedMesh(seatG, new T.MeshStandardMaterial({ color: '#d9bd92', emissive: '#a5753a', emissiveIntensity: .5, roughness: .5, vertexColors: true }), 80); mine.count = 0; mine.frustumCulled = false; scene.add(mine);
  const halos = []; for (let i = 0; i < 40; i++) { const h = spr(0, 0, 0, 1, 1, '#ffbe78', 0); h.visible = false; halos.push(h); }
  const steps = []; for (let r = 0; r < ROWS; r++) for (const x of [-7, 7]) steps.push([x, rowY(r) + .03, rowZ(r) - .68]);
  inst(new T.BoxGeometry(.9, .04, .05), new T.MeshBasicMaterial({ color: '#8a6440' }), steps);

  // ---------- curtain
  const curtainM = std('#4b1119', .84, { side: T.DoubleSide, bumpMap: velvetBump, bumpScale: .5 });
  const halves = [-1, 1].map(s => { const g = new T.PlaneGeometry(1, 11.6, 150, 6), m = add(g, curtainM, 0, 5.9, SZ + 1.5); m.userData = { s, base: g.attributes.position.array.slice() }; return m; });
  const drape = open => { for (const m of halves) { const { s, base } = m.userData, a = m.geometry.attributes.position, full = 12.4, w = full * (1 - open * .8); for (let i = 0; i < a.count; i++) { const u = base[i * 3] + .5, y = base[i * 3 + 1] / 11.6 + .5, k = u * 58 + s; a.setXYZ(i, s * (full - u * w + Math.sin(y * 3 + open * 4) * .12 * open), base[i * 3 + 1], Math.sin(k) * (.17 + open * .2) + Math.sin(k * .37) * .14); } a.needsUpdate = true; m.geometry.computeVertexNormals(); } };
  add(new T.BoxGeometry(27, 2.6, .5), std('#171111', .9), 0, 11.3, SZ + 2.1); add(new T.BoxGeometry(27, .05, .56), brass, 0, 10, SZ + 2.1);

  // ---------- screen
  const blank = tex(4, 4, g => { g.fillStyle = '#1a1614'; g.fillRect(0, 0, 4, 4); });
  const sm = new T.ShaderMaterial({ uniforms: { a: { value: blank }, b: { value: blank }, m: { value: 1 }, on: { value: 0 }, film: { value: blank }, live: { value: 0 } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D a,b,film;uniform float m,on,live;varying vec2 v;void main(){vec2 c=v-.5;float e=smoothstep(m*1.4-.4,m*1.4,1.-length(c*vec2(1.5,1.)));vec3 k=mix(texture2D(b,v).rgb,texture2D(a,v).rgb,m>=1.?0.:e);if(live>0.)k=mix(k,pow(texture2D(film,v).rgb,vec3(2.2)),live);k*=1.02-dot(c,c)*.4;gl_FragColor=vec4(k*on,1.);\n#include <colorspace_fragment>\n}` });
  add(new T.PlaneGeometry(SW + .5, SH + .5), new T.MeshBasicMaterial({ color: '#050103' }), 0, SY, SZ - .05); add(new T.PlaneGeometry(SW, SH), sm, 0, SY, SZ);
  const mirror = add(new T.PlaneGeometry(SW, 5), sm.clone(), 0, .95, -10.9); mirror.rotation.x = -Math.PI / 2; mirror.material.uniforms = { ...sm.uniforms }; mirror.scale.y = -.66; mirror.material.transparent = true; mirror.material.blending = T.AdditiveBlending; mirror.material.depthWrite = false; mirror.material.side = T.DoubleSide;
  mirror.material.fragmentShader = mirror.material.fragmentShader.replace('vec4(k*on,1.)', 'vec4(k*on*.2*(1.-v.y),1.)');
  const lamp = new T.RectAreaLight('#fff', 0, SW, SH); lamp.position.set(0, SY, SZ + .2); lamp.lookAt(0, SY - 1, 10); scene.add(lamp);
  const halo = spr(0, SY, SZ - .3, SW * 2, SH * 2.8, '#fff', 0), fillL = new T.PointLight('#fff', 0, 40, 1.4); fillL.position.set(0, 7.5, -4); scene.add(fillL);
  scene.add(new T.HemisphereLight('#ffd9bf', '#1a1010', .34)); const back = new T.DirectionalLight('#ffc9a4', .5); back.position.set(4, 12, 24); scene.add(back);

  // ---------- the film on the screen: a silent loop, in 4K where the display can show it
  let liveGoal = 0; const FILM_LIGHT = new T.Color('#b4b6d2'), calm = still;
  const big = canvas.clientWidth * (devicePixelRatio || 1) >= 1800 && !matchMedia('(pointer: coarse)').matches, HD = 'film/loop-hd.mp4', UHD = 'film/loop-4k.mp4';
  const reel = () => { const v = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, preload: 'auto' }); v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); return v; };
  const thread = v => { const t = new T.VideoTexture(v); t.colorSpace = T.NoColorSpace; t.minFilter = T.LinearFilter; t.generateMipmaps = false; const old = sm.uniforms.film.value; sm.uniforms.film.value = t; if (old !== blank) old.dispose(); };
  let film = reel(); thread(film);
  // some pages only allow a video that is already in memory, so if the file is refused or stalls, fetch it first and play the copy
  const held = async url => { const r = await fetch(url); if (!r.ok) throw new Error('film ' + r.status); return URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: 'video/mp4' })); };
  let tried = 0; const rescue = async () => { if (tried++ || film.readyState > 2) return; try { film.src = await held(HD); roll(); if (big) { const next = reel(); next.src = await held(UHD); next.addEventListener('timeupdate', () => { film.pause(); film = next; thread(next); }, { once: true }); next.play().catch(() => {}); } } catch (e) { console.warn('The film could not be loaded.', e); } };
  film.addEventListener('playing', () => { liveGoal = 1; kick(); }); film.addEventListener('error', rescue); setTimeout(rescue, 6000); film.src = big ? UHD : HD;
  if (calm) { let busy = 0; setInterval(() => { if (!running || !liveGoal || document.hidden || busy > 6) return; const t = performance.now(); sm.uniforms.live.value = 1; curCol.copy(FILM_LIGHT); step(0); busy = performance.now() - t > 60 ? busy + 1 : 0; }, 90); } // reduced motion: the hall stays still, only the film plays
  const roll = () => film.play().catch(() => addEventListener('pointerdown', () => film.play().catch(() => {}), { once: true })); // some phones wait for a touch

  // ---------- projector beam and dust
  const O = new T.Vector3(0, 11.6, 25), beamU = { c: { value: new T.Color('#fff') }, t: { value: 0 }, o: { value: 0 } };
  { const g = new T.BufferGeometry(), v = [], u = []; for (let i = 0; i < 9; i++) { const y = SY - SH / 2 + SH * i / 8; v.push(O.x, O.y, O.z, -SW / 2, y, SZ, SW / 2, y, SZ); u.push(.5, 0, 0, 1, 1, 1); } for (let i = 0; i < 9; i++) { const x = -SW / 2 + SW * i / 8; v.push(O.x, O.y, O.z, x, SY - SH / 2, SZ, x, SY + SH / 2, SZ); u.push(.5, 0, 0, 1, 1, 1); }
    g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2));
    const m = new T.Mesh(g, new T.ShaderMaterial({ uniforms: beamU, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, vertexShader: 'varying vec2 v;varying vec3 p;void main(){v=uv;p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 c;uniform float t,o;varying vec2 v;varying vec3 p;void main(){float n=.72+.28*sin(p.x*1.7+t*.22+sin(p.y*1.3-t*.17)*1.6)*sin(p.z*.5+t*.12);float a=pow(1.-v.y,1.5)*.034+.002;gl_FragColor=vec4(c,a*n*o);}' })); m.frustumCulled = false; scene.add(m); }
  { const N = 900, a = new Float32Array(N * 3), k = new Float32Array(N); for (let i = 0; i < N; i++) { const d = .12 + R() * .84, x = (R() - .5) * SW, y = SY + (R() - .5) * SH; a[i * 3] = O.x + (x - O.x) * d; a[i * 3 + 1] = O.y + (y - O.y) * d; a[i * 3 + 2] = O.z + (SZ - O.z) * d; k[i] = R() * 100; } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(a, 3)); g.setAttribute('k', new T.BufferAttribute(k, 1));
    const m = new T.Points(g, new T.ShaderMaterial({ uniforms: { ...beamU, px: { value: 1 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: 'attribute float k;uniform float t,px;varying float f;void main(){vec3 p=position+vec3(sin(t*.13+k),sin(t*.1+k*1.7),cos(t*.11+k*.6))*.5;vec4 q=modelViewMatrix*vec4(p,1.);f=.35+.65*pow(abs(sin(t*.5+k*3.)),3.);gl_PointSize=min(px*34./-q.z,px*7.);gl_Position=projectionMatrix*q;}', fragmentShader: 'uniform vec3 c;uniform float o;varying float f;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(mix(c,vec3(1.),.5),smoothstep(.5,0.,d)*f*.42*o);}' })); m.frustumCulled = false; scene.add(m); makeHall.dust = m.material; }
  const dust = makeHall.dust;

  // ---------- camera places, one for each page
  const V = (...a) => new T.Vector3(...a);
  const VIEWS = { tickets: [V(0, 8.1, 14.6), V(0, 4.1, -10)], taste: [V(-7.4, 9.6, -8.6), V(1.4, 2.4, 6.6)], shelves: [V(9.6, 9.4, 12.5), V(-3.4, 4, -7)], history: [V(-3.4, 11.9, 21.5), V(1.2, 4.4, -8)] };
  const pos = V(0, 9.6, 21), look = V(0, 4.4, -10), mouse = [0, 0], soft = [0, 0]; let goal = VIEWS.tickets, W = 0, H = 0, ratio = Math.min(devicePixelRatio || 1, 2.5), open = 0, mixT = 1, running = true, t0 = 0, slow = 0, frames = 0, heavy = 0, raf = 0, time = 0, glowCol = new T.Color('#ffd9b0'), curCol = new T.Color('#ffd9b0');
  const size = () => { W = canvas.clientWidth; H = canvas.clientHeight; if (!W || !H) return; gl.setPixelRatio(ratio); gl.setSize(W, H, false); cam.aspect = W / H; cam.fov = W / H < 1 ? Math.min(78, 40 / Math.pow(W / H, .8)) : W / H < 1.5 ? 50 : 44; cam.updateProjectionMatrix(); dust.uniforms.px.value = ratio * H / 900; kick(); };
  const step = (dt, real = dt) => {
    time += dt; const e = 1 - Math.exp(-dt * 1.15);
    open = Math.min(1, open + real / 5.5); if (step.o !== open) { drape(open * open * (3 - 2 * open)); step.o = open; }
    mixT = Math.min(1, mixT + real / 2.4); sm.uniforms.m.value = mixT; const on = Math.min(1, Math.max(0, open * 1.7 - .35)); sm.uniforms.on.value = on; sm.uniforms.live.value += (liveGoal - sm.uniforms.live.value) * Math.min(1, e * 1.2); curCol.lerp(liveGoal ? FILM_LIGHT : glowCol, e * 1.4);
    lamp.color.copy(curCol); lamp.intensity = 6.2 * on; fillL.color.copy(curCol); fillL.intensity = 34 * on; halo.material.color.copy(curCol); halo.material.opacity = .13 * on; beamU.c.value.copy(curCol).lerp(new T.Color('#fff'), .35); beamU.o.value = on; beamU.t.value = time;
    soft[0] += (mouse[0] - soft[0]) * e; soft[1] += (mouse[1] - soft[1]) * e;
    pos.lerp(goal[0], e); look.lerp(goal[1], e); cam.position.copy(pos).add(V(soft[0] * .55 + Math.sin(time * .11) * .28, -soft[1] * .25 + Math.sin(time * .083) * .1, Math.sin(time * .07) * .35)); cam.lookAt(look); gl.render(scene, cam);
  };
  const loop = now => {
    raf = 0; if (!running) return; const real = Math.min(.6, (now - (t0 || now)) / 1000), dt = Math.min(.05, real); t0 = now; step(dt, real);
    heavy = real > .11 ? heavy + 1 : 0; if (heavy > 14 && ratio > .8) { ratio = .8; heavy = 0; size(); } if (heavy > 40) { still = true; return kick(); } // no usable graphics chip: show the hall as a still picture
    if (++frames > 40 && dt) { slow = slow * .94 + dt * .06; if (slow > .027 && ratio > .8) { ratio = Math.max(.8, ratio * .78); slow = .016; frames = 0; size(); } } // stay smooth on weaker machines
    if (!still) raf = requestAnimationFrame(loop);
  };
  const kick = () => { if (still) { open = 1; mixT = 1; pos.copy(goal[0]); look.copy(goal[1]); step(0); } else if (running && !raf) { t0 = 0; raf = requestAnimationFrame(loop); } };
  drape(0); new ResizeObserver(size).observe(canvas); size(); roll();
  if (!still) addEventListener('pointermove', e => { mouse[0] = e.clientX / innerWidth * 2 - 1; mouse[1] = e.clientY / innerHeight * 2 - 1; }, { passive: true });
  let job = 0;
  return {
    show(src, color) { // put a picture on the screen; its colour lights the room
      const me = ++job, im = new Image(); glowCol = new T.Color(color); im.onload = () => { if (me !== job) return; const c = document.createElement('canvas'); c.width = 2560; c.height = 1072; const k = Math.max(2560 / im.width, 1072 / im.height); c.getContext('2d').drawImage(im, (2560 - im.width * k) / 2, (1072 - im.height * k) * .5, im.width * k, im.height * k); const n = new T.CanvasTexture(c); n.colorSpace = T.SRGBColorSpace; n.anisotropy = 8; const old = sm.uniforms.a.value; sm.uniforms.a.value = sm.uniforms.b.value; sm.uniforms.b.value = n; if (old !== blank && old !== sm.uniforms.a.value) old.dispose(); mixT = 0; kick(); }; im.src = src;
    },
    view(v) { goal = VIEWS[v] || VIEWS.tickets; kick(); },
    seats(count) { // count: { 'H12': 6, ... } the seats you have sat in
      const top = Math.max(1, ...Object.values(count)); let i = 0; halos.forEach(h => h.visible = false); seats.count = spots.length; spots.forEach((l, k) => { P.set(...l); Q.setFromAxisAngle(UP, l[3]); S.setScalar(1); seats.setMatrixAt(k, M.compose(P, Q, S)); });
      for (const [s, n] of Object.entries(count)) { const r = seatRow(s), c = +s.replace(/\D/g, ''), l = at(r, Math.max(1, Math.min(COLS, c))); if (!l || i >= 80) continue; P.set(l[0], l[1], l[2]); Q.setFromAxisAngle(UP, l[3]); S.setScalar(0); seats.setMatrixAt(r * COLS + Math.min(COLS, c) - 1, M.compose(P, Q, S)); S.setScalar(1.02); mine.setMatrixAt(i, M.compose(P, Q, S)); mine.setColorAt(i, tint.setScalar(.45 + .55 * n / top)); if (halos[i]) { const h = halos[i]; h.visible = true; h.position.set(l[0], l[1] + 1.1, l[2]); h.scale.setScalar(2 + 2.4 * n / top); h.material.opacity = .1 + .22 * n / top; } i++; }
      mine.count = i; mine.instanceMatrix.needsUpdate = seats.instanceMatrix.needsUpdate = true; if (mine.instanceColor) mine.instanceColor.needsUpdate = true; kick();
    },
    run(v) { if (v === running) return; running = v; if (v) { kick(); roll(); } else film.pause(); },
    jump(s = 3) { for (let i = 0; i < s * 20; i++) { step.render = 0; time += .05; } open = 1; mixT = 1; pos.copy(goal[0]); look.copy(goal[1]); curCol.copy(glowCol); step(0); },
  };
}
