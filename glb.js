/* UYDESIGN PRO — GLB (glTF 2.0 binary) parser, THREE builder and exporter.
   Own implementation (no CDN loader). Parser/exporter cores are pure JS (testable in Node). */
(function (root) {
  'use strict';
  const CT = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
  const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  const td = typeof TextDecoder !== 'undefined' ? new TextDecoder() : null;
  const te = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;

  /* ---------------------------------------------------------------- parse */
  function parse(ab) {
    const dv = new DataView(ab);
    if (dv.getUint32(0, true) !== 0x46546C67) throw new Error('GLB: magic');
    if (dv.getUint32(4, true) !== 2) throw new Error('GLB: version');
    const total = dv.getUint32(8, true);
    if (total !== ab.byteLength) throw new Error('GLB: length');
    let off = 12, json = null, bin = null;
    while (off < total) {
      const len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true);
      const body = new Uint8Array(ab, off + 8, len);
      if (type === 0x4E4F534A) json = JSON.parse(td.decode(body));
      else if (type === 0x004E4942) bin = body;
      off += 8 + len;
    }
    if (!json) throw new Error('GLB: no JSON');
    const acc = k => {
      const a = json.accessors[k], bv = json.bufferViews[a.bufferView], C = CT[a.componentType];
      const n = a.count * NC[a.type], start = bin.byteOffset + (bv.byteOffset || 0) + (a.byteOffset || 0);
      if (start % C.BYTES_PER_ELEMENT === 0) return new C(bin.buffer, start, n);
      return new C(bin.buffer.slice(start, start + n * C.BYTES_PER_ELEMENT));
    };
    const images = (json.images || []).map(im => {
      const bv = json.bufferViews[im.bufferView];
      return { name: im.name, mime: im.mimeType, bytes: new Uint8Array(bin.buffer, bin.byteOffset + (bv.byteOffset || 0), bv.byteLength) };
    });
    const tex = (json.textures || []).map(t => t.source);
    const mats = (json.materials || []).map(m => {
      const p = m.pbrMetallicRoughness || {};
      return {
        name: m.name, base: p.baseColorFactor || [1, 1, 1, 1], metal: p.metallicFactor ?? 1, rough: p.roughnessFactor ?? 1,
        map: p.baseColorTexture ? tex[p.baseColorTexture.index] : null,
        mrMap: p.metallicRoughnessTexture ? tex[p.metallicRoughnessTexture.index] : null,
        nMap: m.normalTexture ? tex[m.normalTexture.index] : null,
        emissive: m.emissiveFactor || null, blend: m.alphaMode === 'BLEND', double: !!m.doubleSided,
        lib: (m.extras && m.extras.library_material) || m.name
      };
    });
    const meshes = (json.meshes || []).map(me => ({
      name: me.name, prims: me.primitives.map(p => ({
        pos: acc(p.attributes.POSITION), nrm: p.attributes.NORMAL !== undefined ? acc(p.attributes.NORMAL) : null,
        uv: p.attributes.TEXCOORD_0 !== undefined ? acc(p.attributes.TEXCOORD_0) : null,
        idx: p.indices !== undefined ? acc(p.indices) : null, mat: p.material ?? -1
      }))
    }));
    const lights = ((json.extensions || {}).KHR_lights_punctual || {}).lights || [];
    const nodes = json.nodes.map(n => ({
      name: n.name, mesh: n.mesh ?? -1, t: n.translation || [0, 0, 0], r: n.rotation || [0, 0, 0, 1], s: n.scale || [1, 1, 1],
      children: n.children || [], extras: n.extras || null,
      light: n.extensions && n.extensions.KHR_lights_punctual ? lights[n.extensions.KHR_lights_punctual.light] : null
    }));
    const scene = json.scenes[json.scene || 0].nodes;
    const info = (nodes[scene[0]].extras || {}).uydesign || null;
    return { json, images, mats, meshes, nodes, scene, info };
  }

  /* ---------------------------------------------------------------- to THREE */
  const imgURL = new Map();
  function toThree(TH, g, opt) {
    opt = opt || {};
    const texCache = {};
    const mkTex = (i, srgb) => {
      if (i == null) return null;
      const key = i + (srgb ? 's' : 'l');
      if (texCache[key]) return texCache[key];
      const im = g.images[i];
      let url = imgURL.get(im.bytes);
      if (!url && typeof Blob !== 'undefined' && typeof URL !== 'undefined' && URL.createObjectURL) {
        url = URL.createObjectURL(new Blob([im.bytes], { type: im.mime })); imgURL.set(im.bytes, url);
      }
      const t = new TH.Texture();
      if (url && typeof Image !== 'undefined') {
        const el = new Image(); el.onload = () => { t.image = el; t.needsUpdate = true; opt.onTex && opt.onTex(); }; el.src = url;
      }
      t.wrapS = t.wrapT = TH.RepeatWrapping; t.flipY = false;
      if (srgb) t.encoding = TH.sRGBEncoding;
      if (opt.aniso) t.anisotropy = opt.aniso;
      texCache[key] = t; return t;
    };
    const mats = g.mats.map(m => {
      const c = new TH.Color(m.base[0], m.base[1], m.base[2]);
      const mm = new TH.MeshStandardMaterial({
        color: c, metalness: m.metal, roughness: m.rough, map: mkTex(m.map, true), roughnessMap: mkTex(m.mrMap, false),
        metalnessMap: mkTex(m.mrMap, false), normalMap: mkTex(m.nMap, false),
        transparent: m.blend || m.base[3] < 1, opacity: m.base[3], side: m.double ? TH.DoubleSide : TH.FrontSide
      });
      if (m.blend) mm.depthWrite = false;
      if (m.emissive && (m.emissive[0] + m.emissive[1] + m.emissive[2]) > 0) { mm.emissive = new TH.Color(m.emissive[0], m.emissive[1], m.emissive[2]); mm.emissiveIntensity = 1.4; }
      mm.name = m.name; mm.userData.lib = m.lib; mm.userData.base = m.base.slice();
      return mm;
    });
    const meshObjs = g.meshes.map(me => me.prims.map(p => {
      const geo = new TH.BufferGeometry();
      geo.setAttribute('position', new TH.BufferAttribute(p.pos, 3));
      if (p.nrm) geo.setAttribute('normal', new TH.BufferAttribute(p.nrm, 3));
      if (p.uv) geo.setAttribute('uv', new TH.BufferAttribute(p.uv, 2));
      if (p.idx) geo.setIndex(new TH.BufferAttribute(p.idx, 1));
      geo.computeBoundingBox && geo.computeBoundingBox(); geo.computeBoundingSphere && geo.computeBoundingSphere();
      return { geo, mat: p.mat };
    }));
    const lightsOut = [];
    const build = ni => {
      const n = g.nodes[ni], o = new TH.Group();
      o.name = n.name; o.position.set(n.t[0], n.t[1], n.t[2]); o.quaternion.set(n.r[0], n.r[1], n.r[2], n.r[3]); o.scale.set(n.s[0], n.s[1], n.s[2]);
      if (n.extras) o.userData.extras = n.extras;
            if (n.mesh >= 0) for (const pr of meshObjs[n.mesh]) {
        const m = new TH.Mesh(pr.geo, pr.mat >= 0 ? mats[pr.mat] : new TH.MeshStandardMaterial());
        m.castShadow = !(m.material.transparent); m.receiveShadow = true; o.add(m);
      }
      if (n.light) {
        const L = n.light, col = new TH.Color(L.color[0], L.color[1], L.color[2]);
        let lt;
        if (L.type === 'spot') { lt = new TH.SpotLight(col, L.intensity, L.range || 0, L.spot ? L.spot.outerConeAngle : 0.6, 0.4, 2); const tg = new TH.Object3D(); tg.position.set(0, 0, -1); o.add(tg); lt.target = tg; }
        else lt = new TH.PointLight(col, L.intensity, L.range || 0, 2);
        lt.userData.baseIntensity = L.intensity; o.add(lt); lightsOut.push(lt);
      }
      for (const c of n.children) o.add(build(c));
      return o;
    };
    const rootObj = new TH.Group();
    for (const ni of g.scene) rootObj.add(build(ni));
    rootObj.userData.info = g.info ? JSON.parse(JSON.stringify(g.info)) : null;
    return rootObj;
  }

  /* find pivots / lights / materials inside an instance (works on clones: only plain userData is used) */
  function scan(TH, obj) {
    const pivots = {}, lights = [], slots = {};
    obj.traverse(o => {
      const ex = o.userData && o.userData.extras;
      if (ex && ex.uyd_pivot) pivots[o.name] = { obj: o, spec: ex.uyd_pivot, rest: { p: o.position.clone(), q: o.quaternion.clone() } };
      if (o.isLight) lights.push(o);
      if (o.isMesh && o.material) { const nm = o.material.userData.slot || o.material.name; (slots[nm] = slots[nm] || []).push(o); if (!o.material.userData.slot) o.material.userData.slot = nm; }
    });
    return { pivots, lights, slots };
  }

  /* set a pivot to amount t in [0..1] between min and max */
  function setPivot(TH, pv, t) {
    const s = pv.spec, v = s.min + (s.max - s.min) * t, o = pv.obj;
    o.position.copy(pv.rest.p); o.quaternion.copy(pv.rest.q);
    if (s.type === 'slide') { o.position.x += s.axis[0] * v; o.position.y += s.axis[1] * v; o.position.z += s.axis[2] * v; }
    else { const q = new TH.Quaternion().setFromAxisAngle(new TH.Vector3(s.axis[0], s.axis[1], s.axis[2]), v); o.quaternion.multiply(q); }
  }

  /* ---------------------------------------------------------------- export core
     items: [{name, pos:Float32Array(xyz world), nrm:Float32Array, uv:Float32Array|null, idx:Uint32Array, mat:{name,base[4],metal,rough,emissive[3]|null,double,image:{bytes,mime}|null}}]
     extras: object stored on the root node. Returns ArrayBuffer. */
  function exportGLB(items, extras) {
    const J = { asset: { version: '2.0', generator: 'UYDESIGN PRO exporter' }, scene: 0, scenes: [{ nodes: [0] }],
      nodes: [{ name: 'UYDESIGN_scene', children: [], extras: extras || {} }], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [] };
    const chunks = []; let blen = 0;
    const view = (u8, target) => {
      const pad = (4 - (blen % 4)) % 4; if (pad) { chunks.push(new Uint8Array(pad)); blen += pad; }
      const v = { buffer: 0, byteOffset: blen, byteLength: u8.byteLength }; if (target) v.target = target;
      chunks.push(u8); blen += u8.byteLength; J.bufferViews.push(v); return J.bufferViews.length - 1;
    };
    const accessor = (arr, ctype, type, target, mm) => {
      const u8 = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
      const a = { bufferView: view(new Uint8Array(u8), target), componentType: ctype, count: arr.length / NC[type], type };
      if (mm) { const n = NC[type], mn = Array(n).fill(Infinity), mx = Array(n).fill(-Infinity);
        for (let i = 0; i < arr.length; i++) { const k = i % n; if (arr[i] < mn[k]) mn[k] = arr[i]; if (arr[i] > mx[k]) mx[k] = arr[i]; }
        a.min = mn.map(Math.fround); a.max = mx.map(Math.fround); }
      J.accessors.push(a); return J.accessors.length - 1;
    };
    const matIdx = {}, imgIdx = new Map();
    const material = m => {
      const key = m.name + '|' + m.base.join(',') + '|' + m.metal + '|' + m.rough + '|' + (m.image ? 'i' : '');
      if (matIdx[key] !== undefined) return matIdx[key];
      const clamp = v => Math.min(1, Math.max(0, +v || 0));
      const M = { name: m.name || 'mat', pbrMetallicRoughness: { baseColorFactor: m.base.map(clamp), metallicFactor: clamp(m.metal), roughnessFactor: clamp(m.rough) } };
      if (m.emissive && m.emissive.some(v => v > 0)) M.emissiveFactor = m.emissive.map(clamp);
      if (m.base[3] < 1) M.alphaMode = 'BLEND';
      if (m.double) M.doubleSided = true;
      if (m.image) {
        let ti = imgIdx.get(m.image.bytes);
        if (ti === undefined) {
          J.images = J.images || []; J.textures = J.textures || []; J.samplers = J.samplers || [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }];
          J.images.push({ bufferView: view(m.image.bytes), mimeType: m.image.mime }); J.textures.push({ sampler: 0, source: J.images.length - 1 });
          ti = J.textures.length - 1; imgIdx.set(m.image.bytes, ti);
        }
        M.pbrMetallicRoughness.baseColorTexture = { index: ti };
      }
      J.materials.push(M); matIdx[key] = J.materials.length - 1; return matIdx[key];
    };
    for (const it of items) {
      if (!it.pos || !it.pos.length || !it.idx || !it.idx.length) continue;
      const nv = it.pos.length / 3;
      for (let i = 0; i < it.idx.length; i++) if (it.idx[i] >= nv) throw new Error('export: index out of range in ' + it.name);
      const attrs = { POSITION: accessor(it.pos, 5126, 'VEC3', 34962, true) };
      if (it.nrm) attrs.NORMAL = accessor(it.nrm, 5126, 'VEC3', 34962);
      if (it.uv) attrs.TEXCOORD_0 = accessor(it.uv, 5126, 'VEC2', 34962);
      J.meshes.push({ name: it.name, primitives: [{ attributes: attrs, indices: accessor(it.idx, 5125, 'SCALAR', 34963), material: material(it.mat), mode: 4 }] });
      J.nodes.push({ name: it.name, mesh: J.meshes.length - 1 }); J.nodes[0].children.push(J.nodes.length - 1);
    }
    if (!J.nodes[0].children.length) delete J.nodes[0].children;
    const pad4 = (blen % 4) ? 4 - (blen % 4) : 0; if (pad4) { chunks.push(new Uint8Array(pad4)); blen += pad4; }
    J.buffers = [{ byteLength: blen }];
    let js = te.encode(JSON.stringify(J)); const jpad = (4 - (js.length % 4)) % 4;
    if (jpad) { const t = new Uint8Array(js.length + jpad); t.set(js); t.fill(0x20, js.length); js = t; }
    const total = 12 + 8 + js.length + 8 + blen, out = new ArrayBuffer(total), dv = new DataView(out), u8 = new Uint8Array(out);
    dv.setUint32(0, 0x46546C67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
    dv.setUint32(12, js.length, true); dv.setUint32(16, 0x4E4F534A, true); u8.set(js, 20);
    let o = 20 + js.length; dv.setUint32(o, blen, true); dv.setUint32(o + 4, 0x004E4942, true); o += 8;
    for (const c of chunks) { u8.set(c, o); o += c.byteLength; }
    return out;
  }

  /* walk a THREE object and collect export items in world space */
  function itemsFromThree(TH, rootObj, imageFor) {
    const items = []; rootObj.updateMatrixWorld(true);
    const nm = new TH.Matrix3();
    rootObj.traverse(m => {
      if (!m.isMesh || !m.visible || !m.geometry || m.userData.noExport) return;
      let vis = true, p = m; while (p) { if (p.visible === false) vis = false; p = p.parent; } if (!vis) return;
      const g = m.geometry, P = g.attributes.position; if (!P) return;
      const N = g.attributes.normal, U = g.attributes.uv, n = P.count;
      const pos = new Float32Array(n * 3), nrm = N ? new Float32Array(n * 3) : null, uv = U ? new Float32Array(n * 2) : null;
      const v = new TH.Vector3(); nm.getNormalMatrix(m.matrixWorld);
      const mt0 = Array.isArray(m.material) ? m.material[0] : m.material, rp = mt0 && mt0.map && mt0.map.repeat ? mt0.map.repeat : { x: 1, y: 1 };
      for (let i = 0; i < n; i++) {
        v.set(P.getX(i), P.getY(i), P.getZ(i)).applyMatrix4(m.matrixWorld); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;
        if (N) { v.set(N.getX(i), N.getY(i), N.getZ(i)).applyMatrix3(nm).normalize(); nrm[i * 3] = v.x; nrm[i * 3 + 1] = v.y; nrm[i * 3 + 2] = v.z; }
        if (U) { uv[i * 2] = U.getX(i) * rp.x; uv[i * 2 + 1] = U.getY(i) * rp.y; }
      }
      let idx;
      if (g.index) idx = Uint32Array.from(g.index.array); else { idx = new Uint32Array(n); for (let i = 0; i < n; i++) idx[i] = i; }
      if (m.matrixWorld.determinant() < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
      const mt = Array.isArray(m.material) ? m.material[0] : m.material, c = mt.color || { r: 1, g: 1, b: 1 };
      const e = mt.emissive && mt.emissiveIntensity ? [mt.emissive.r, mt.emissive.g, mt.emissive.b] : null;
      items.push({ name: (m.parent && m.parent.name) || m.name || 'mesh', pos, nrm, uv, idx,
        mat: { name: mt.name || 'mat', base: [c.r, c.g, c.b, mt.transparent ? mt.opacity : 1], metal: mt.metalness ?? 0, rough: mt.roughness ?? 0.6,
          emissive: e, double: mt.side === TH.DoubleSide, image: imageFor ? imageFor(mt) : null } });
    });
    return items;
  }

  root.UYGLB = { parse, toThree, scan, setPivot, exportGLB, itemsFromThree };
  if (typeof module !== 'undefined') module.exports = root.UYGLB;
})(typeof window !== 'undefined' ? window : globalThis);
