/* ============================================================
 *  特效:粒子(烟/尘/火花/火焰)、胎痕、速度线
 * ============================================================ */
(function (root) {
  'use strict';
  const G = root.G = root.G || {};

  /* ---------------- 粒子系统(Points + 自定义着色器) ---------------- */
  function Particles(scene, max, additive, sharp) {
    this.max = max; this.n = 0; this.additive = additive;
    this.p = new Float32Array(max * 3); this.v = new Float32Array(max * 3);
    this.size = new Float32Array(max); this.col = new Float32Array(max * 4);
    this.life = new Float32Array(max); this.maxLife = new Float32Array(max);
    this.s0 = new Float32Array(max); this.s1 = new Float32Array(max); this.a0 = new Float32Array(max);
    this.grav = new Float32Array(max); this.drag = new Float32Array(max);
    this.rgb = new Float32Array(max * 3);
    this.head = 0;
    const geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.p, 3); this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.sizeAttr = new THREE.BufferAttribute(this.size, 1); this.sizeAttr.setUsage(THREE.DynamicDrawUsage);
    this.colAttr = new THREE.BufferAttribute(this.col, 4); this.colAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.posAttr);
    geo.setAttribute('aSize', this.sizeAttr);
    geo.setAttribute('aColor', this.colAttr);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, toneMapped: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uHeight: { value: 800 }, uSharp: { value: sharp ? 1 : 0 } },
      vertexShader: `attribute float aSize; attribute vec4 aColor; varying vec4 vC; uniform float uHeight;
        void main(){ vC = aColor; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * projectionMatrix[1][1] * uHeight * 0.5 / max(gl_Position.w, 0.1); }`,
      fragmentShader: `varying vec4 vC; uniform float uSharp;
        void main(){ vec2 c = gl_PointCoord*2.0-1.0; float r = dot(c,c); if (r > 1.0) discard;
          float a = uSharp > 0.5 ? pow(1.0 - r, 1.6) : (1.0 - r) * (1.0 - r);
          gl_FragColor = vec4(vC.rgb, vC.a * a); }`
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false; this.points.renderOrder = additive ? 11 : 10;
    scene.add(this.points);
    for (let i = 0; i < max; i++) this.p[i * 3 + 1] = -999;
  }
  Particles.prototype.spawn = function (x, y, z, vx, vy, vz, s0, s1, life, r, g, b, a, grav, drag) {
    const i = this.head; this.head = (this.head + 1) % this.max;
    this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z;
    this.v[i * 3] = vx; this.v[i * 3 + 1] = vy; this.v[i * 3 + 2] = vz;
    this.s0[i] = s0; this.s1[i] = s1; this.life[i] = life; this.maxLife[i] = life; this.a0[i] = a;
    this.rgb[i * 3] = r; this.rgb[i * 3 + 1] = g; this.rgb[i * 3 + 2] = b;
    this.grav[i] = grav || 0; this.drag[i] = drag || 0;
  };
  Particles.prototype.update = function (dt, height) {
    this.mat.uniforms.uHeight.value = height;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { this.size[i] = 0; this.col[i * 4 + 3] = 0; continue; }
      this.life[i] -= dt;
      const t = 1 - Math.max(0, this.life[i]) / this.maxLife[i];
      const k = Math.max(0, 1 - this.drag[i] * dt);
      this.v[i * 3] *= k; this.v[i * 3 + 1] = this.v[i * 3 + 1] * k - this.grav[i] * dt; this.v[i * 3 + 2] *= k;
      this.p[i * 3] += this.v[i * 3] * dt; this.p[i * 3 + 1] += this.v[i * 3 + 1] * dt; this.p[i * 3 + 2] += this.v[i * 3 + 2] * dt;
      if (this.p[i * 3 + 1] < -50 && this.grav[i] > 0) { this.p[i * 3 + 1] = -50; this.v[i * 3 + 1] *= -0.3; }
      this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * t;
      const fade = this.additive ? (1 - t) : Math.min(1, (1 - t) * 1.6) * Math.min(1, t * 8 + 0.15);
      this.col[i * 4] = this.rgb[i * 3]; this.col[i * 4 + 1] = this.rgb[i * 3 + 1]; this.col[i * 4 + 2] = this.rgb[i * 3 + 2];
      this.col[i * 4 + 3] = this.a0[i] * fade;
      if (this.life[i] <= 0) { this.size[i] = 0; this.col[i * 4 + 3] = 0; this.p[i * 3 + 1] = -999; }
    }
    this.posAttr.needsUpdate = true; this.sizeAttr.needsUpdate = true; this.colAttr.needsUpdate = true;
  };

  /* ---------------- 胎痕 ---------------- */
  function SkidMarks(scene, maxSegs) {
    this.max = maxSegs; this.head = 0; this.last = new Map();
    this.pos = new Float32Array(maxSegs * 4 * 3);
    this.col = new Float32Array(maxSegs * 4 * 4);
    const idx = new Uint32Array(maxSegs * 6);
    for (let i = 0; i < maxSegs; i++) { const v = i * 4; idx.set([v, v + 1, v + 2, v + 1, v + 3, v + 2], i * 6); }
    for (let i = 0; i < maxSegs * 4; i++) { this.pos[i * 3 + 1] = -10; }
    const geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.pos, 3); this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.colAttr = new THREE.BufferAttribute(this.col, 4); this.colAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.posAttr); geo.setAttribute('color', this.colAttr); geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, fog: true });
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2;
    scene.add(this.mesh);
    this.dirty = false;
  }
  SkidMarks.prototype.add = function (key, x, z, dirx, dirz, width, alpha, y) {
    const px = -dirz * width * 0.5, pz = dirx * width * 0.5;
    const l = this.last.get(key);
    const yy = y != null ? y : 0.092;
    if (l && Math.hypot(x - l.x, z - l.z) < 4 && Math.hypot(x - l.x, z - l.z) > 0.35) {
      const i = this.head; this.head = (this.head + 1) % this.max;
      const o = i * 12;
      const ly = l.y != null ? l.y : 0.092;
      this.pos.set([l.x - l.px, ly, l.z - l.pz, l.x + l.px, ly, l.z + l.pz, x - px, yy, z - pz, x + px, yy, z + pz], o);
      const c = i * 16, a0 = l.a, a1 = alpha;
      this.col.set([0.02, 0.02, 0.02, a0, 0.02, 0.02, 0.02, a0, 0.02, 0.02, 0.02, a1, 0.02, 0.02, 0.02, a1], c);
      this.last.set(key, { x, y: yy, z, px, pz, a: alpha });
      this.dirty = true;
    } else if (!l || Math.hypot(x - l.x, z - l.z) >= 4) {
      this.last.set(key, { x, y: yy, z, px, pz, a: alpha });
    }
  };
  SkidMarks.prototype.stop = function (key) { this.last.delete(key); };
  SkidMarks.prototype.flush = function () {
    if (!this.dirty) return; this.posAttr.needsUpdate = true; this.colAttr.needsUpdate = true; this.dirty = false;
  };
  SkidMarks.prototype.clear = function () {
    this.pos.fill(0); for (let i = 0; i < this.max * 4; i++) this.pos[i * 3 + 1] = -10;
    this.col.fill(0); this.last.clear(); this.head = 0; this.dirty = true; this.flush();
  };

  /* ---------------- 速度线(2D 画布覆盖) ---------------- */
  function SpeedLines(canvas) {
    this.c = canvas; this.g = canvas.getContext('2d'); this.lines = [];
    for (let i = 0; i < 70; i++) this.lines.push({ a: Math.random() * Math.PI * 2, r: Math.random(), l: 0.1 + Math.random() * 0.3, sp: 0.6 + Math.random() * 1.2 });
  }
  SpeedLines.prototype.resize = function (w, h) { this.c.width = w; this.c.height = h; };
  SpeedLines.prototype.draw = function (dt, intensity, nitro) {
    const g = this.g, w = this.c.width, h = this.c.height;
    g.clearRect(0, 0, w, h);
    if (intensity < 0.02) return;
    const cx = w / 2, cy = h * 0.46, R = Math.hypot(w, h) * 0.55;
    g.lineCap = 'round';
    for (const L of this.lines) {
      L.r += dt * L.sp * (0.4 + intensity * 1.6);
      if (L.r > 1) { L.r = 0.18 + Math.random() * 0.1; L.a = Math.random() * Math.PI * 2; L.l = 0.08 + Math.random() * 0.25; L.sp = 0.6 + Math.random() * 1.2; }
      const r0 = R * (0.28 + L.r * 0.72), r1 = r0 + R * L.l * (0.3 + intensity) * (0.4 + L.r);
      const ca = Math.cos(L.a), sa = Math.sin(L.a);
      g.strokeStyle = nitro ? `rgba(150,210,255,${0.45 * intensity * L.r})` : `rgba(255,255,255,${0.30 * intensity * L.r})`;
      g.lineWidth = 1 + L.r * (nitro ? 3.2 : 2.2);
      g.beginPath(); g.moveTo(cx + ca * r0, cy + sa * r0 * 0.85); g.lineTo(cx + ca * r1, cy + sa * r1 * 0.85); g.stroke();
    }
  };

  G.Particles = Particles; G.SkidMarks = SkidMarks; G.SpeedLines = SpeedLines;
})(typeof window !== 'undefined' ? window : globalThis);
