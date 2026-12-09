/* ============================================================
 *  道具可视化:道具箱(旋转彩虹方块)、加速带(流动箭头)、油渍、导弹
 *  全部挂在 world.root 下,随地图一起释放
 * ============================================================ */
(function (root) {
  'use strict';
  const G = root.G = root.G || {};
  const U = G.Utils;

  function boxTexture() {
    const [c, g] = U.canvas(128, 128);
    const gr = g.createLinearGradient(0, 0, 128, 128);
    gr.addColorStop(0, '#ff4d6d'); gr.addColorStop(0.35, '#ffd23f'); gr.addColorStop(0.65, '#43d17a'); gr.addColorStop(1, '#2f9bff');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 8; g.strokeRect(4, 4, 120, 120);
    g.font = '900 96px Arial Black, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 9; g.strokeStyle = 'rgba(20,30,60,0.75)'; g.strokeText('?', 64, 70);
    g.fillStyle = '#fff'; g.fillText('?', 64, 70);
    return U.texFrom(c, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
  }
  function glowTexture() {
    const [c, g] = U.canvas(64, 64);
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,230,150,0.55)'); gr.addColorStop(1, 'rgba(255,200,80,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return U.texFrom(c, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
  }
  function padTexture() {
    const W = 128, H = 256, [c, g] = U.canvas(W, H);
    g.fillStyle = 'rgba(8,36,92,0.62)'; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(120,235,255,0.16)'; g.fillRect(0, 0, 8, H); g.fillRect(W - 8, 0, 8, H);
    for (let k = 0; k < 2; k++) {                 // 指向 +v 的 V 形箭头
      const y = 40 + k * 118;
      g.fillStyle = k ? '#7fe9ff' : '#ffe27a';
      g.beginPath(); g.moveTo(14, y + 70); g.lineTo(W / 2, y); g.lineTo(W - 14, y + 70); g.lineTo(W - 14, y + 96); g.lineTo(W / 2, y + 28); g.lineTo(14, y + 96); g.closePath(); g.fill();
    }
    return U.texFrom(c, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 });
  }

  G.ItemVis = function (world, Items, envMap) {
    const rootG = new THREE.Group(); world.root.add(rootG);     // 单独成组,便于一键隐藏(关闭道具时)
    const out = { disposed: false, group: rootG };
    const T = G.Track;

    /* --- 道具箱:一个 InstancedMesh + 一个 Points 光晕 --- */
    const nb = Items.boxes.length;
    const cubeGeo = new THREE.BoxGeometry(1.45, 1.45, 1.45);
    const cubeMat = new THREE.MeshBasicMaterial({ map: boxTexture(), transparent: true, opacity: 0.94 });
    const cubes = new THREE.InstancedMesh(cubeGeo, cubeMat, Math.max(1, nb));
    cubes.frustumCulled = false; cubes.renderOrder = 6;
    rootG.add(cubes);
    const gpos = new Float32Array(Math.max(1, nb) * 3);
    const ggeo = new THREE.BufferGeometry(); ggeo.setAttribute('position', new THREE.BufferAttribute(gpos, 3));
    const glow = new THREE.Points(ggeo, new THREE.PointsMaterial({ map: glowTexture(), size: 5.2, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false }));
    glow.frustumCulled = false; glow.renderOrder = 7; rootG.add(glow);
    const scl = new Float32Array(Math.max(1, nb)).fill(1);
    const mtx = new THREE.Matrix4(), qt = new THREE.Quaternion(), ev = new THREE.Euler(), pv = new THREE.Vector3(), sv = new THREE.Vector3();

    /* --- 加速带:合并成一个网格,贴图沿行车方向流动 --- */
    const padTex = padTexture();
    if (Items.pads.length) {
      const pos = [], uv = [], idx = [];
      Items.pads.forEach((p, k) => {
        const hl = p.len / 2, hw = p.halfW;
        const y0 = (p.y0 != null ? p.y0 : (p.y || 0)) + 0.1;
        const y1 = (p.y1 != null ? p.y1 : (p.y || 0)) + 0.1;
        const corners = [[-hl, -hw, y0, 0, 0], [hl, -hw, y1, 0, 1], [-hl, hw, y0, 1, 0], [hl, hw, y1, 1, 1]];   // [沿切线, 沿法线, y, u, v]
        const b = pos.length / 3;
        for (const [a, c, yy, u, v] of corners) {
          pos.push(p.x + p.tx * a + p.nx * c, yy, p.z + p.tz * a + p.nz * c);
          uv.push(u, v);
        }
        idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.MeshBasicMaterial({ map: padTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7 });
      const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 3; rootG.add(mesh);
    }

    /* --- 油渍对象池 --- */
    const oilGeo = new THREE.CircleGeometry(1, 28); oilGeo.rotateX(-Math.PI / 2);
    const oilMats = [], oilMeshes = [];
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshStandardMaterial({ color: 0x080a10, roughness: 0.06, metalness: 0.5, envMap, envMapIntensity: 1.0, transparent: true, opacity: 0.93, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
      const m = new THREE.Mesh(oilGeo, mat); m.visible = false; m.position.y = 0.11; m.renderOrder = 4; rootG.add(m);
      oilMeshes.push(m); oilMats.push(mat);
    }

    /* --- 导弹对象池 --- */
    const misMeshes = [];
    {
      const bodyM = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.4, metalness: 0.3 });
      const redM = new THREE.MeshStandardMaterial({ color: 0xe0302a, roughness: 0.4 });
      const fireM = new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
      for (let i = 0; i < 6; i++) {
        const g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.7, 10), bodyM); body.rotation.x = Math.PI / 2; g.add(body);
        const nose = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.55, 10), redM); nose.rotation.x = Math.PI / 2; nose.position.z = 1.1; g.add(nose);
        for (let k = 0; k < 4; k++) {
          const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.5, 0.45), redM);
          fin.position.z = -0.7; fin.rotation.z = k * Math.PI / 2; fin.position.x = Math.sin(k * Math.PI / 2) * 0.28; fin.position.y = Math.cos(k * Math.PI / 2) * 0.28; g.add(fin);
        }
        const fl = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.4, 8), fireM); fl.rotation.x = -Math.PI / 2; fl.position.z = -1.5; g.add(fl);
        g.visible = false; rootG.add(g); misMeshes.push(g);
      }
    }

    /* --- 每帧同步 --- */
    out.update = function (dt, time) {
      padTex.offset.y -= dt * 0.8;
      for (let i = 0; i < nb; i++) {
        const b = Items.boxes[i];
        const target = b.active ? 1 : 0;
        scl[i] += (target - scl[i]) * Math.min(1, dt * (b.active ? 7 : 14));
        const s = Math.max(0.0001, scl[i]);
        const y = (b.y || 0) + 1.45 + Math.sin(time * 2.2 + b.spin) * 0.2;
        ev.set(0.45, time * 1.7 + b.spin, 0.3 * Math.sin(time + b.spin));
        qt.setFromEuler(ev); pv.set(b.x, y, b.z); sv.set(s, s, s);
        mtx.compose(pv, qt, sv); cubes.setMatrixAt(i, mtx);
        gpos[i * 3] = b.x; gpos[i * 3 + 1] = scl[i] < 0.05 ? -50 : y; gpos[i * 3 + 2] = b.z;
      }
      cubes.instanceMatrix.needsUpdate = true; ggeo.attributes.position.needsUpdate = true;
      for (let i = 0; i < oilMeshes.length; i++) {
        const o = Items.oils[i], m = oilMeshes[i];
        if (!o) { m.visible = false; continue; }
        m.visible = true;
        const grow = Math.min(1, (24 - o.t) / 0.35 + 0.15), fade = Math.min(1, o.t / 1.2);
        const r = o.r * grow * fade;
        m.position.set(o.x, (o.y || 0) + 0.11, o.z); m.scale.set(r * 1.05, 1, r); m.rotation.order = 'YXZ'; m.rotation.y = o.rot; m.rotation.x = -(o.pitch || 0);
      }
      for (let i = 0; i < misMeshes.length; i++) {
        const mi = Items.missiles[i], g = misMeshes[i];
        if (!mi) { g.visible = false; continue; }
        g.visible = true; g.position.set(mi.x, (mi.y || 0) + 0.95, mi.z);
        g.rotation.order = 'YXZ';
        g.rotation.y = Math.atan2(mi.dirx, mi.dirz);
        g.rotation.x = -(mi.pitch || 0);
        g.children[g.children.length - 1].scale.set(1, 1, 0.8 + Math.random() * 0.5);
      }
    };
    return out;
  };
})(typeof window !== 'undefined' ? window : globalThis);
