/* UYDESIGN PRO — 3D design editor (villa scene, inspector, tools, render, export, versioned saving).
   Depends on: three.js r128 (window.THREE), pro/glb.js, pro/geom.js, pro/villa.js, pro/i18n.js.
   The host app passes a bridge object (state, save, navigation) — see index.html. */
(function () {
  'use strict';
  const I = window.UYPRO_I18N, GL = window.UYGLB, GM = window.UYGEOM, VL = window.UYVILLA;
  const BASE = (window.UYPRO_BASE || '');
  let B = null; // bridge
  const LI = () => ({ qr: 0, uz: 1, ru: 2 }[B && B.S.lang] || 0);
  const t = k => { const e = I.S[k]; return e ? (Array.isArray(e) ? (e[LI()] ?? e[0]) : e) : k; };
  const tA = id => (I.A[id] ? I.A[id][LI()] : id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const r3 = v => Math.round(v * 1000) / 1000;
  const D2R = Math.PI / 180;
  const $ = id => document.getElementById(id);

  /* ======================================================================= state */
  const ST = { tool: 'sel', sel: null, axis: 'xz', snap: true, nav: 'orbit', panel: null, placing: null, dimA: null, ortho: false, walk: false,
    cat: 'interior_furniture', q: '', slot: null, cam: null, thumbs: {}, scene: 'ext', dirty: false, lastBackup: 0 };
  let E = null;                 // engine
  let hist = [], fut = [];
  const SCN = ['ext', 'liv', 'kit', 'bed', 'bath'];
  const SCN_T = { ext: 'sc_ext', liv: 'sc_liv', kit: 'sc_kit', bed: 'sc_bed', bath: 'sc_bath' };
  const CATS = ['interior_furniture', 'lighting_decor', 'landscape_water', 'architecture_exterior', 'doors_windows', 'construction_details'];
  const GROUPS = ['struct', 'roof', 'open', 'furn', 'land', 'light'];
  const GROUP_T = { struct: 'g_struct', roof: 'g_roof', open: 'g_open', furn: 'g_furn', land: 'g_land', light: 'g_light' };
  const MAX_DYN = 12;
  const VARIANTS = [
    ['living_room_sofa_3seat', 'living_room_sofa_2seat', 'sectional_sofa', 'armchair'],
    ['ornamental_tree', 'small_tree', 'topiary_shrub', 'hedge', 'decorative_grass'],
    ['bed_king', 'bed_queen'], ['dining_chair', 'office_chair', 'bar_stool'], ['coffee_table', 'side_table', 'ottoman'],
    ['interior_single_door', 'double_door', 'pivot_door', 'main_entrance_door', 'sliding_glass_door'],
    ['fixed_window', 'casement_window', 'sliding_window'], ['travertine_wall_panel', 'granite_wall_panel'],
    ['ceiling_chandelier', 'pendant_light'], ['floor_lamp', 'table_lamp'], ['planter_round', 'planter_rectangular'], ['bollard_light', 'path_light'],
    ['curtain', 'sheer_curtain'], ['kitchen_base_cabinet', 'kitchen_tall_cabinet']];
  const familyOf = id => VARIANTS.find(f => f.includes(id));

  /* ======================================================================= project data */
  function P() { return B.P(); }
  function pro() {
    const p = P();
    if (!p.pro || !Array.isArray(p.pro.objects)) {
      p.pro = { v: 1, objects: VL.villa(), env: { hour: 19.2, exp: 1.05, shadows: true }, dims: [], layers: {}, created: Date.now() };
      for (const o of p.pro.objects) o.init = snap(o);
      B.save();
    }
    p.pro.env = p.pro.env || { hour: 19.2, exp: 1.05, shadows: true }; p.pro.dims = p.pro.dims || []; p.pro.layers = p.pro.layers || {};
    return p.pro;
  }
  const snap = o => { const c = JSON.parse(JSON.stringify(o)); delete c.init; return JSON.stringify(c); };
  const objById = id => pro().objects.find(o => o.id === id);
  const uid = () => 'o' + Math.random().toString(36).slice(2, 9);

  /* ======================================================================= undo / redo / save */
  function pushHist() { hist.push(JSON.stringify(pro().objects)); if (hist.length > 80) hist.shift(); fut = []; }
  function undo() { if (!hist.length) return; fut.push(JSON.stringify(pro().objects)); pro().objects = JSON.parse(hist.pop()); afterBulk(); }
  function redo() { if (!fut.length) return; hist.push(JSON.stringify(pro().objects)); pro().objects = JSON.parse(fut.pop()); afterBulk(); }
  function afterBulk() { if (ST.sel && !objById(ST.sel)) ST.sel = null; if (E) E.buildAll(); markDirty(); drawInsp(); drawTB(); }
  let saveTimer = 0;
  function markDirty() {
    ST.dirty = true; drawStatus(); clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { commitSave(false); }, 1200);
  }
  function commitSave(manual) {
    clearTimeout(saveTimer);
    const p = P(), now = Date.now();
    if (manual || now - ST.lastBackup > 180000) { addBackup(p); ST.lastBackup = now; }
    B.save(); ST.dirty = false; drawStatus();
  }
  function addBackup(p) {
    p.proBackups = p.proBackups || [];
    const data = JSON.stringify({ objects: p.pro.objects, env: p.pro.env, dims: p.pro.dims, layers: p.pro.layers });
    if (p.proBackups[0] && p.proBackups[0].data === data) return;
    p.proBackups.unshift({ at: Date.now(), n: p.pro.objects.length, data }); p.proBackups = p.proBackups.slice(0, 6);
  }
  function restoreBackup(i) {
    const p = P(), b = (p.proBackups || [])[i]; if (!b) return;
    pushHist(); addBackupCurrent(p);
    const d = JSON.parse(b.data); Object.assign(p.pro, d); ST.sel = null; afterBulk(); toast(t('restored'));
  }
  function addBackupCurrent(p) { const keep = p.proBackups ? p.proBackups.slice() : []; addBackup(p); if (p.proBackups.length > 6) p.proBackups = p.proBackups.slice(0, 6); return keep; }

  /* ======================================================================= materials */
  let LIB = null, libP = null;
  const FACT = {
    black_metal: ['#0c0c0e', 1, 0.42], brushed_steel: ['#c6c7cb', 1, 0.32], chrome: ['#f2f2f4', 1, 0.06], brass: ['#dbae62', 1, 0.25], aluminium: ['#d0d2d6', 1, 0.38],
    lacquer_white: ['#e3e1d9', 0, 0.25], lacquer_graphite: ['#2a2c2e', 0, 0.3], plastic_white: ['#e6e6e3', 0, 0.38], plastic_black: ['#121212', 0, 0.5],
    porcelain: ['#f2f2f0', 0, 0.08], ceramic_sand: ['#c7ad8c', 0, 0.35], ceramic_black: ['#121212', 0, 0.3], clear_glass: ['#d1ebf2', 0, 0.03, 0.22], tinted_glass: ['#38474f', 0, 0.04, 0.5]
  };
  function loadLib() {
    if (libP) return libP;
    libP = fetch(BASE + 'materials/index.json').then(r => r.ok ? r.json() : { materials: [] }).then(j => { LIB = {}; for (const m of j.materials) LIB[m.id] = m; return LIB; })
      .catch(() => { LIB = {}; return LIB; });
    return libP;
  }
  const matName = id => {
    if (LIB && LIB[id]) return LIB[id].names[['qr', 'uz', 'ru'][LI()]];
    if (I.FACT[id]) return I.FACT[id][LI()];
    return id;
  };
  const texCache = {};
  function libTex(id, kind, rep) {
    const key = id + kind + rep;
    if (texCache[key]) return texCache[key];
    const TH = window.THREE, m = LIB[id];
    const tx = new TH.TextureLoader().load(BASE + 'materials/' + m.path + (kind === 'map' ? 'albedo.jpg' : kind === 'n' ? 'normal.jpg' : 'roughness.jpg'), () => E && E.kick());
    tx.wrapS = tx.wrapT = TH.RepeatWrapping; tx.repeat.set(rep, rep);
    if (kind === 'map') tx.encoding = TH.sRGBEncoding;
    if (E) tx.anisotropy = E.aniso;
    texCache[key] = tx; return tx;
  }
  const matCache = {};
  /* make a THREE material for a material id. scale = metres-per-UV-unit of the geometry (1 for our parametric parts) */
  function mkMat(id, scale, tint) {
    const TH = window.THREE; scale = scale || 1;
    const key = id + '|' + scale + '|' + (tint || '');
    if (matCache[key]) return matCache[key];
    let m;
    if (LIB && LIB[id]) {
      const L = LIB[id], rep = r3(scale / (L.tile_size_m || 1));
      m = new TH.MeshStandardMaterial({ map: libTex(id, 'map', rep), normalMap: libTex(id, 'n', rep), roughnessMap: libTex(id, 'r', rep), roughness: 1, metalness: L.metalness || 0 });
      if (L.opacity < 1) { m.transparent = true; m.opacity = L.opacity; m.depthWrite = false; }
      if (id === 'grass' || id === 'soil') m.normalScale.set(0.6, 0.6);
    } else {
      const f = FACT[id] || ['#bbbbbb', 0, 0.6];
      m = new TH.MeshStandardMaterial({ color: new TH.Color(f[0]).convertSRGBToLinear(), metalness: f[1], roughness: f[2] });
      if (f[3] !== undefined) { m.transparent = true; m.opacity = f[3]; m.depthWrite = false; m.side = TH.DoubleSide; }
    }
    if (tint) m.color = new TH.Color(tint).convertSRGBToLinear();
    m.name = id; m.userData.lib = id;
    matCache[key] = m; return m;
  }
  const allMatIds = () => [...Object.keys(LIB || {}), ...Object.keys(FACT)];
  function kelvinRGB(k) {
    const T = k / 100; let r, g, b;
    if (T <= 66) { r = 255; g = 99.47 * Math.log(T) - 161.12; b = T <= 19 ? 0 : 138.52 * Math.log(T - 10) - 305.04; }
    else { r = 329.7 * Math.pow(T - 60, -0.1332); g = 288.12 * Math.pow(T - 60, -0.0755); b = 255; }
    const c = v => Math.max(0, Math.min(255, v)) / 255;
    return [c(r), c(g), c(b)];
  }

  /* ======================================================================= assets */
  const AC = {};   // path -> {p:Promise, proto, info}
  function asset(path) {
    if (AC[path]) return AC[path].p;
    const rec = AC[path] = {};
    rec.p = fetch(BASE + 'assets/' + path + '.glb').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(ab => { const g = GL.parse(ab); rec.info = g.info; rec.proto = GL.toThree(window.THREE, g, { aniso: E ? E.aniso : 1, onTex: () => E && E.kick() }); return rec; })
      .catch(e => { rec.err = e; throw e; });
    return rec.p;
  }

  /* ======================================================================= engine */
  function engine(host) {
    const TH = window.THREE;
    const renderer = new TH.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = TH.PCFSoftShadowMap;
    renderer.outputEncoding = TH.sRGBEncoding; renderer.toneMapping = TH.ACESFilmicToneMapping;
    host.appendChild(renderer.domElement);
    const el = renderer.domElement;
    const scene = new TH.Scene();
    const cam = new TH.PerspectiveCamera(45, 1, 0.05, 600);
    const ocam = new TH.OrthographicCamera(-10, 10, 10, -10, 0.1, 500);
    const hemi = new TH.HemisphereLight(0xffffff, 0x8a7a66, 0.5); scene.add(hemi);
    const sun = new TH.DirectionalLight(0xffffff, 1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 140 });
    scene.add(sun); scene.add(sun.target);
    const world = new TH.Group(); world.name = 'world'; scene.add(world);
    const helpers = new TH.Group(); helpers.name = 'helpers'; scene.add(helpers);
    const aniso = renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1;
    const nodes = {};       // id -> {g, inst, scan, info}
    const anim = [];        // per-frame callbacks {id, fn}
    let selBox = null, need = 2;
    const E = { TH, renderer, scene, cam, ocam, world, helpers, nodes, aniso, sun, hemi, el, host, raf: 0, kick: () => { need = 2; } };

    /* ---------- camera / navigation */
    const C = ST.cam || (ST.cam = { tgt: [0.5, 3, 3], th: 0.55, ph: 1.2, r: 26, walk: { x: 0, y: 1.6, z: 12, yaw: Math.PI, pitch: 0 }, oz: 22 });
    const place = () => {
      if (ST.walk) {
        const w = C.walk; cam.position.set(w.x, w.y, w.z);
        cam.lookAt(w.x + Math.sin(w.yaw) * Math.cos(w.pitch), w.y + Math.sin(w.pitch), w.z + Math.cos(w.yaw) * Math.cos(w.pitch));
      } else if (ST.ortho) {
        ocam.position.set(C.tgt[0], 120, C.tgt[2] + 0.001); ocam.up.set(0, 0, -1); ocam.lookAt(C.tgt[0], 0, C.tgt[2]);
      } else {
        cam.position.set(C.tgt[0] + C.r * Math.sin(C.ph) * Math.sin(C.th), C.tgt[1] + C.r * Math.cos(C.ph), C.tgt[2] + C.r * Math.sin(C.ph) * Math.cos(C.th));
        cam.lookAt(C.tgt[0], C.tgt[1], C.tgt[2]);
      }
      need = 2;
    };
    E.place = place;
    E.activeCam = () => ST.ortho && !ST.walk ? ocam : cam;
    E.setView = (pos, tgt) => {
      ST.walk = false; ST.ortho = false;
      const dx = pos[0] - tgt[0], dy = pos[1] - tgt[1], dz = pos[2] - tgt[2], r = Math.hypot(dx, dy, dz);
      C.tgt = tgt.slice(); C.r = r; C.ph = Math.acos(Math.max(-1, Math.min(1, dy / r))); C.th = Math.atan2(dx, dz); place();
    };
    E.fit = () => {
      const bb = new TH.Box3();
      const tgtObj = ST.sel && nodes[ST.sel] ? [nodes[ST.sel].g] : Object.entries(nodes).filter(([id, n]) => n.g.visible && !(objById(id) || {}).p?.cut).map(([, n]) => n.g);
      for (const g of tgtObj) bb.expandByObject(g);
      if (bb.isEmpty()) return;
      const c = new TH.Vector3(), s = new TH.Vector3(); bb.getCenter(c); bb.getSize(s);
      const rad = Math.max(0.6, s.length() / 2);
      ST.walk = false; C.tgt = [c.x, c.y, c.z]; C.r = rad / Math.sin(cam.fov * D2R / 2) * 1.05; C.oz = Math.max(4, Math.max(s.x, s.z) * 0.65); resize(); place();
    };
    E.zoom = f => { if (ST.walk) { const w = C.walk; w.x += Math.sin(w.yaw) * (f < 1 ? 0.6 : -0.6); w.z += Math.cos(w.yaw) * (f < 1 ? 0.6 : -0.6); place(); return; } if (ST.ortho) { C.oz = Math.max(2, Math.min(80, C.oz * f)); resize(); } else C.r = Math.max(0.8, Math.min(140, C.r * f)); place(); };
    E.pan = (dx, dy) => {
      const k = ST.ortho ? C.oz * 2 / el.clientHeight : C.r * 0.0016;
      const right = new TH.Vector3(Math.cos(C.th), 0, -Math.sin(C.th));
      const fwd = ST.ortho ? new TH.Vector3(0, 0, -1) : new TH.Vector3(-Math.sin(C.th), 0, -Math.cos(C.th));
      C.tgt[0] -= (right.x * dx - fwd.x * dy) * k * (ST.ortho ? 1 : 1); C.tgt[2] -= (right.z * dx - fwd.z * dy) * k;
      place();
    };
    const resize = () => {
      const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
      renderer.setSize(w, h, false); el.style.width = '100%'; el.style.height = '100%';
      cam.aspect = w / h; cam.updateProjectionMatrix();
      const a = w / h; ocam.left = -C.oz * a; ocam.right = C.oz * a; ocam.top = C.oz; ocam.bottom = -C.oz; ocam.updateProjectionMatrix(); need = 2;
    };
    E.resize = resize;
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null; ro && ro.observe(host); resize(); place();

    /* ---------- environment: sky gradient, sun by hour, exposure */
    const skyCanvas = document.createElement('canvas'); skyCanvas.width = 4; skyCanvas.height = 256;
    const skyTex = new TH.CanvasTexture(skyCanvas); skyTex.encoding = TH.sRGBEncoding; scene.background = skyTex;
    let pm = null, envRT = null;
    E.env = () => {
      const env = pro().env, h = env.hour, day = Math.sin((h - 6) / 12 * Math.PI);  // >0 day
      const elev = Math.max(-0.25, day) * 72 * D2R, az = (h - 12) / 12 * Math.PI * 0.95;
      const dist = 60, sx = Math.sin(az) * Math.cos(elev) * dist, sy = Math.max(2, Math.sin(elev) * dist), sz = Math.cos(az) * Math.cos(elev) * dist * 0.6 + 20;
      sun.position.set(sx, sy, sz); sun.target.position.set(0, 0, 2);
      const warm = Math.max(0, 1 - Math.max(0, day) * 2.2);           // low sun -> warm
      const night = day < 0.02;
      const sc = night ? [0.55, 0.62, 0.85] : [1, 0.93 - warm * 0.28, 0.85 - warm * 0.5];
      sun.color.setRGB(sc[0], sc[1], sc[2]); sun.intensity = night ? 0.08 : 0.35 + Math.max(0, day) * 1.05;
      sun.castShadow = env.shadows !== false && !night;
      hemi.intensity = night ? 0.12 : 0.22 + Math.max(0, day) * 0.4;
      hemi.color.setRGB(night ? 0.35 : 0.85, night ? 0.42 : 0.9, night ? 0.6 : 1);
      renderer.toneMappingExposure = env.exp || 1;
      // sky gradient
      const g = skyCanvas.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
      const top = night ? '#0b1322' : warm > 0.4 ? '#41557a' : '#6f9fd2', mid = night ? '#1a2238' : warm > 0.4 ? '#c98a6c' : '#a9c7e6', bot = night ? '#2a2a33' : warm > 0.4 ? '#f2c08a' : '#e6e3da';
      gr.addColorStop(0, top); gr.addColorStop(0.55, mid); gr.addColorStop(1, bot); g.fillStyle = gr; g.fillRect(0, 0, 4, 256); skyTex.needsUpdate = true;
      // environment reflections from a gradient sky sphere
      try {
        if (!pm && TH.PMREMGenerator) pm = new TH.PMREMGenerator(renderer);
        if (pm) {
          const es = new TH.Scene(), geo = new TH.SphereGeometry(50, 24, 12), mat = new TH.MeshBasicMaterial({ side: TH.BackSide, vertexColors: true });
          const pos = geo.attributes.position, cols = [];
          const ct = new TH.Color(top), cm = new TH.Color(mid), cb = new TH.Color(bot);
          for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / 50, c = y > 0 ? cm.clone().lerp(ct, y) : cm.clone().lerp(cb, Math.min(1, -y * 3)); cols.push(c.r, c.g, c.b); }
          geo.setAttribute('color', new TH.Float32BufferAttribute(cols, 3)); es.add(new TH.Mesh(geo, mat));
          if (envRT) envRT.dispose(); envRT = pm.fromScene(es, 0.04); scene.environment = envRT.texture; geo.dispose(); mat.dispose();
        }
      } catch (e) { /* environment map optional */ }
      // emissive glow stronger at night
      E.nightK = night ? 1.8 : 1.0;
      for (const o of pro().objects) if (o.type === 'asset' && o.p.light && nodes[o.id] && nodes[o.id].inst) applyAsset(o);
      need = 2;
    };

    /* ---------- builders */
    const meshFrom = (part, mat, cast) => {
      const g = new TH.BufferGeometry();
      g.setAttribute('position', new TH.Float32BufferAttribute(part.p, 3)); g.setAttribute('normal', new TH.Float32BufferAttribute(part.n, 3));
      g.setAttribute('uv', new TH.Float32BufferAttribute(part.uv, 2)); g.setIndex(part.i); g.userData.own = true;
      const m = new TH.Mesh(g, mat); m.castShadow = cast !== false && !mat.transparent; m.receiveShadow = true; return m;
    };
    const holesFor = w => pro().objects.filter(o => o.host === w.id && !o.hidden).map(o => {
      if (o.type === 'glazing') return { x0: o.p.off - o.p.w / 2, x1: o.p.off + o.p.w / 2, y0: o.p.sill, y1: o.p.sill + o.p.h };
      const rec = AC[o.p.asset]; if (!rec || !rec.info) return null;
      const s = o.scale || [1, 1, 1], lo = rec.info.bbox_min, hi = rec.info.bbox_max;
      const a = o.p.off + lo[0] * s[0], b = o.p.off + hi[0] * s[0];
      return { x0: Math.min(a, b), x1: Math.max(a, b), y0: o.p.sill + Math.max(0, lo[1]) * s[1], y1: o.p.sill + hi[1] * s[1] };
    }).filter(Boolean);
    const cutsFor = sl => {
      if (!sl.p.cut) return [];
      return pro().objects.filter(o => o.type === 'pool' && !o.hidden).map(o => {
        const q = ((o.rot[1] % 180) + 180) % 180 === 90, w = q ? o.p.d : o.p.w, d = q ? o.p.w : o.p.d;
        return { x0: o.pos[0] - w / 2 - sl.pos[0], x1: o.pos[0] + w / 2 - sl.pos[0], z0: o.pos[2] - d / 2 - sl.pos[2], z1: o.pos[2] + d / 2 - sl.pos[2] };
      });
    };
    const B_ = {
      wall(o) {
        const g = new TH.Group(), P = o.p, parts = GM.wall(P.len, P.h, P.t, holesFor(o));
        g.add(meshFrom(parts.A, mkMat(P.matA, 1, P.colA))); g.add(meshFrom(parts.B, mkMat(P.matB, 1, P.colB))); g.add(meshFrom(parts.E, mkMat(P.matA, 1, P.colA)));
        return g;
      },
      slab(o) {
        const g = new TH.Group(), P = o.p, parts = GM.box(P.w, P.t, P.d, cutsFor(o));
        g.add(meshFrom(parts.T, mkMat(P.matT, 1, P.colT), !P.cut)); g.add(meshFrom(parts.B, mkMat(P.matB, 1))); g.add(meshFrom(parts.E, mkMat(P.matE, 1)));
        return g;
      },
      glazing(o) {
        const g = new TH.Group(), P = o.p, parts = GM.glazing(P.w, P.h, 0.06, 0.1, P.mull | 0);
        g.add(meshFrom(parts.F, mkMat(P.frame, 1)));
        const gm = new TH.MeshStandardMaterial({ color: new TH.Color(P.glass || '#9fb6c2').convertSRGBToLinear(), metalness: 0, roughness: 0.04, transparent: true, opacity: P.op ?? 0.28, depthWrite: false, side: TH.DoubleSide });
        gm.envMapIntensity = 1.6; g.add(meshFrom(parts.G, gm, false));
        return g;
      },
      pool(o) {
        const g = new TH.Group(), P = o.p;
        g.add(meshFrom(GM.basin(P.w, P.d, P.depth), mkMat(P.tile, 1), false));
        const cw = P.copW;
        for (const [w, d, x, z] of [[P.w + 2 * cw, cw, 0, P.d / 2 + cw / 2], [P.w + 2 * cw, cw, 0, -P.d / 2 - cw / 2], [cw, P.d, P.w / 2 + cw / 2, 0], [cw, P.d, -P.w / 2 - cw / 2, 0]]) {
          const b = GM.box(w, 0.06, d), cm = mkMat(P.coping, 1); const sub = new TH.Group(); sub.add(meshFrom(b.T, cm)); sub.add(meshFrom(b.E, cm)); sub.position.set(x, 0, z); g.add(sub);
        }
        const wg = new TH.PlaneGeometry(P.w, P.d, 40, 20); wg.rotateX(-Math.PI / 2);
        const wm = new TH.MeshStandardMaterial({ color: new TH.Color(P.water).convertSRGBToLinear(), roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.82, depthWrite: false });
        wm.envMapIntensity = 2.0;
        const water = new TH.Mesh(wg, wm); water.position.y = -P.level; water.receiveShadow = true; water.userData.noPick = false; g.add(water);
        const base = Float32Array.from(wg.attributes.position.array);
        let fallPts = null;
        if (P.fall) {
          const fw = P.fallW, fh = 1.25, x = P.w / 2 + cw - 0.02;
          const lip = GM.box(0.3, 0.04, fw + 0.1); const lm = mkMat('brushed_steel', 1); const lg = new TH.Group(); lg.add(meshFrom(lip.T, lm)); lg.add(meshFrom(lip.E, lm)); lg.add(meshFrom(lip.B, lm));
          lg.position.set(x + 0.1, fh, 0); g.add(lg);
          const sg = new TH.PlaneGeometry(fw, fh + P.level, 1, 12); sg.rotateY(-Math.PI / 2);
          const sheetMat = new TH.MeshStandardMaterial({ color: 0xcfeefa, transparent: true, opacity: 0.45, roughness: 0.05, side: TH.DoubleSide, depthWrite: false });
          const sheet = new TH.Mesh(sg, sheetMat); sheet.position.set(x - 0.06, (fh - P.level) / 2, 0); g.add(sheet);
          const N = 220, pg = new TH.BufferGeometry(), arr = new Float32Array(N * 3), life = new Float32Array(N);
          for (let i = 0; i < N; i++) life[i] = Math.random();
          pg.setAttribute('position', new TH.BufferAttribute(arr, 3));
          fallPts = new TH.Points(pg, new TH.PointsMaterial({ color: 0xe8f8ff, size: 0.035, transparent: true, opacity: 0.8, depthWrite: false }));
          fallPts.userData.noExport = true; g.add(fallPts);
          fallPts.userData.tick = dt => { for (let i = 0; i < N; i++) { life[i] += dt * 0.9; if (life[i] > 1) life[i] -= 1; const s = life[i]; arr[i * 3] = x - 0.05 - s * 0.35; arr[i * 3 + 1] = fh - s * s * (fh + P.level); arr[i * 3 + 2] = (((i * 7919) % 1000) / 1000 - 0.5) * fw; } pg.attributes.position.needsUpdate = true; };
        }
        g.userData.tick = (dt, tt) => {
          const a = wg.attributes.position.array, k = P.wave || 0;
          for (let i = 0; i < a.length; i += 3) a[i + 1] = base[i + 1] + k * 0.02 * (Math.sin(base[i] * 2.1 + tt * 1.7) + Math.cos(base[i + 2] * 2.7 + tt * 1.3));
          wg.attributes.position.needsUpdate = true; wg.computeVertexNormals && wg.computeVertexNormals();
          if (fallPts) fallPts.userData.tick(dt);
        };
        return g;
      },
      fountain(o) {
        const g = new TH.Group(), P = o.p;
        const sz = P.size || 1;
        asset('landscape_water/fountain_basin').then(rec => {
          const inst = rec.proto.clone(true); inst.scale.set(sz, 1, sz); g.add(inst);
          if (P.mat) inst.traverse(m => { if (m.isMesh && m.material.userData.lib === 'limestone') m.material = mkMat(P.mat, (LIB && LIB.limestone ? LIB.limestone.tile_size_m : 1)); });
          need = 2;
        }).catch(() => { });
        const N = 360, pg = new TH.BufferGeometry(), arr = new Float32Array(N * 3), life = new Float32Array(N), dir = new Float32Array(N * 2);
        for (let i = 0; i < N; i++) { life[i] = Math.random(); const a = Math.random() * Math.PI * 2, s = Math.random(); dir[i * 2] = Math.cos(a) * s; dir[i * 2 + 1] = Math.sin(a) * s; }
        pg.setAttribute('position', new TH.BufferAttribute(arr, 3));
        const pts = new TH.Points(pg, new TH.PointsMaterial({ color: 0xe6f6ff, size: 0.04, transparent: true, opacity: 0.85, depthWrite: false }));
        pts.userData.noExport = true; g.add(pts);
        const top = 0.78;
        g.userData.tick = dt => {
          const H = P.flow ? P.jet : 0; pts.visible = !!P.flow;
          if (!P.flow) return;
          const v0 = Math.sqrt(2 * 9.81 * H), T = 2 * v0 / 9.81 + 0.15;
          for (let i = 0; i < N; i++) {
            life[i] += dt / T; if (life[i] > 1) life[i] -= 1;
            const tt = life[i] * T, y = top + v0 * tt - 4.905 * tt * tt;
            arr[i * 3] = dir[i * 2] * tt * 0.32 * sz; arr[i * 3 + 2] = dir[i * 2 + 1] * tt * 0.32 * sz; arr[i * 3 + 1] = Math.max(0.36, y);
          }
          pg.attributes.position.needsUpdate = true;
        };
        return g;
      },
      asset(o) {
        const g = new TH.Group();
        asset(o.p.asset).then(rec => {
          if (!nodes[o.id] || nodes[o.id].g !== g) return;
          const inst = rec.proto.clone(true); const sc = GL.scan(TH, inst);
          // per-instance materials (so tint / overrides never leak to other objects)
          inst.traverse(m => { if (m.isMesh) { const nm = m.material.userData.slot || m.material.name; m.material = m.material.clone(); m.material.userData.slot = nm; m.material.userData.orig = m.material.userData.lib; if (m.material.emissive && m.material.emissiveIntensity > 0 && (m.material.emissive.r + m.material.emissive.g + m.material.emissive.b) > 0) m.material.userData.glow = m.material.emissiveIntensity; } });
          for (const L of sc.lights) { L.castShadow = false; }
          g.add(inst); nodes[o.id].inst = inst; nodes[o.id].scan = GL.scan(TH, inst); nodes[o.id].info = rec.info;
          applyAsset(o); if (o.host) { const w = objById(o.host); if (w) rebuild(w); } budgetLights(); E.env(); need = 2;
          if (ST.sel === o.id) { drawInsp(); updSelBox(); }
          loadingTick();
        }).catch(() => { loadingTick(); });
        loadingCount++;
        return g;
      }
    };
    const applyAsset = o => {
      const n = nodes[o.id]; if (!n || !n.inst) return;
      const P = o.p, sc = n.scan;
      for (const [slot, meshes] of Object.entries(sc.slots)) {
        const over = P.slots && P.slots[slot], tint = P.tint && P.tint[slot];
        for (const m of meshes) {
          const origLib = m.material.userData.orig;
          if (over) {
            const origTile = LIB && LIB[origLib] ? LIB[origLib].tile_size_m : 1;
            const nm = mkMat(over, origTile, tint).clone(); nm.userData.slot = slot; nm.userData.orig = origLib; m.material = nm;
          } else if (m.material.userData.lib !== origLib || m.material.userData.over) {
            // restore original: re-clone from prototype material by slot
            const pm = findProtoMat(o.p.asset, slot); if (pm) { const c = pm.clone(); c.userData.slot = slot; c.userData.orig = origLib; if (c.emissive && c.emissiveIntensity > 0 && c.emissive.r + c.emissive.g + c.emissive.b > 0) c.userData.glow = c.emissiveIntensity; m.material = c; }
          }
          const rough = P.rough && P.rough[slot];
          if (rough !== undefined) m.material.roughness = rough; else if (!over) { const pm0 = findProtoMat(o.p.asset, slot); if (pm0) m.material.roughness = pm0.roughness; }
          if (tint) m.material.color = new TH.Color(tint).convertSRGBToLinear();
          else if (!over) { const pm = findProtoMat(o.p.asset, slot); if (pm) m.material.color = pm.color.clone(); }
          m.material.userData.over = !!over;
        }
      }
      for (const [name, pv] of Object.entries(sc.pivots)) GL.setPivot(TH, pv, (P.open && P.open[name]) || 0);
      const L = P.light || o.light;
      if (sc.lights.length) {
        const k = kelvinRGB((L && L.k) || 3000), on = !L || L.on !== false, mult = L && L.int !== undefined ? L.int : 1;
        for (const lt of sc.lights) { lt.color.setRGB(k[0], k[1], k[2]); lt.intensity = on ? lt.userData.baseIntensity * mult : 0; if (L && L.range) lt.distance = L.range; }
        n.inst.traverse(m => { if (m.isMesh && m.material.userData.glow !== undefined) { m.material.emissive.setRGB(k[0], k[1], k[2]); m.material.emissiveIntensity = on ? m.material.userData.glow * Math.max(0.3, mult) * (E.nightK || 1) : 0; } });
      }
      need = 2;
    };
    E.applyAsset = applyAsset;
    const findProtoMat = (path, slot) => { const rec = AC[path]; let f = null; if (rec && rec.proto) rec.proto.traverse(m => { if (!f && m.isMesh && (m.material.userData.slot || m.material.name) === slot) f = m.material; }); return f; };
    const budgetLights = () => {
      let n = 0;
      for (const o of pro().objects) {
        const nd = nodes[o.id]; if (!nd || !nd.scan || !nd.scan.lights.length) continue;
        const L = o.p.light || o.light || {}, want = L.dyn !== false && L.on !== false && !o.hidden && layerOn(o);
        for (const lt of nd.scan.lights) { const ok = want && n < MAX_DYN; lt.visible = ok; if (ok) n++; }
      }
      E.dynCount = n;
    };
    E.budgetLights = budgetLights;
    const layerOn = o => pro().layers[o.grp || 'struct'] !== false;
    const xform = (o, g) => {
      if (o.host) {
        const w = objById(o.host);
        if (w) {
          const th = w.rot[1] * D2R, off = o.p.off, sill = o.p.sill;
          g.position.set(w.pos[0] + Math.cos(th) * off, w.pos[1] + sill, w.pos[2] - Math.sin(th) * off);
          g.rotation.set(0, th + (o.rot[1] || 0) * D2R, 0);
          g.scale.set(...(o.scale || [1, 1, 1]));
          return;
        }
      }
      g.position.set(o.pos[0], o.pos[1], o.pos[2]);
      g.rotation.set((o.rot[0] || 0) * D2R, (o.rot[1] || 0) * D2R, (o.rot[2] || 0) * D2R, 'YXZ');
      g.scale.set(...(o.scale || [1, 1, 1]));
    };
    const disposeG = g => g.traverse(m => { if (m.geometry && m.geometry.userData && m.geometry.userData.own && m.geometry.dispose) m.geometry.dispose(); });
    function rebuild(o) {
      const old = nodes[o.id];
      if (old) { world.remove(old.g); disposeG(old.g); delete nodes[o.id]; }
      const g = (B_[o.type] || B_.asset)(o);
      g.userData.oid = o.id; g.name = o.id;
      nodes[o.id] = { g, inst: null, scan: null };
      xform(o, g); g.visible = !o.hidden && layerOn(o);
      world.add(g);
      if (o.type === 'wall') for (const h of pro().objects) if (h.host === o.id && nodes[h.id]) xform(h, nodes[h.id].g);
      if (o.type === 'pool') for (const s of pro().objects) if (s.type === 'slab' && s.p.cut && s !== o) { const n2 = nodes[s.id]; if (n2) { world.remove(n2.g); delete nodes[s.id]; const g2 = B_.slab(s); g2.userData.oid = s.id; g2.name = s.id; nodes[s.id] = { g: g2 }; xform(s, g2); g2.visible = !s.hidden && layerOn(s); world.add(g2); } }
      if (o.type === 'asset' && old && old.inst) { /* async build re-attaches */ }
      need = 2;
      return g;
    }
    E.rebuild = rebuild;
    E.retransform = o => { const n = nodes[o.id]; if (!n) return; xform(o, n.g); n.g.visible = !o.hidden && layerOn(o); if (o.type === 'wall') for (const h of pro().objects) if (h.host === o.id && nodes[h.id]) xform(h, nodes[h.id].g); need = 2; };
    E.buildAll = () => {
      for (const id of Object.keys(nodes)) { world.remove(nodes[id].g); delete nodes[id]; }
      loadingCount = 0; loadingDone = 0;
      const objs = pro().objects;
      for (const o of objs) if (o.type !== 'wall') rebuild(o);
      for (const o of objs) if (o.type === 'wall') rebuild(o);
      budgetLights(); E.env(); updSelBox(); drawDims(); loadingTick(true);
    };
    let loadingCount = 0, loadingDone = 0;
    const loadingTick = start => {
      if (!start) loadingDone++;
      const el2 = $('px-load'); if (el2) el2.textContent = loadingDone < loadingCount ? t('loading') + ' ' + loadingDone + '/' + loadingCount : '';
      if (window.UYLOAD && loadingCount > 0) window.UYLOAD.part('scene', loadingDone / loadingCount);
      if (loadingDone >= loadingCount && loadingCount > 0 && !start) { window.UYLOAD && window.UYLOAD.done('scene'); setTimeout(() => { budgetLights(); E.env(); makeThumbs(); }, 700); loadingCount = 0; loadingDone = 0; }
    };

    /* ---------- selection helpers */
    const updSelBox = () => {
      if (selBox) { helpers.remove(selBox); selBox = null; }
      const n = ST.sel && nodes[ST.sel];
      if (n && TH.BoxHelper) { selBox = new TH.BoxHelper(n.g, 0x2f7cf6); selBox.userData.noExport = true; helpers.add(selBox); }
      need = 2;
    };
    E.updSelBox = updSelBox;
    /* ---------- measurement lines */
    const dimG = new TH.Group(); dimG.name = 'dims'; helpers.add(dimG);
    const drawDims = () => {
      while (dimG.children.length) dimG.remove(dimG.children[0]);
      for (const d of pro().dims) {
        const g = new TH.BufferGeometry(); g.setAttribute('position', new TH.Float32BufferAttribute([...d[0], ...d[1]], 3));
        const l = new TH.LineSegments(g, new TH.LineBasicMaterial({ color: 0xffd65a, depthTest: false })); l.renderOrder = 10; dimG.add(l);
      }
      if (ST.dimA) { const s = new TH.Mesh(new TH.SphereGeometry(0.06, 10, 8), new TH.MeshBasicMaterial({ color: 0xffd65a, depthTest: false })); s.position.set(...ST.dimA); dimG.add(s); }
      need = 2;
    };
    E.drawDims = drawDims;
    const dimLabels = () => {
      const lay = $('px-dims'); if (!lay) return;
      const c = E.activeCam(), w = el.clientWidth, h = el.clientHeight; let html = '';
      for (const d of pro().dims) {
        const m = new TH.Vector3((d[0][0] + d[1][0]) / 2, (d[0][1] + d[1][1]) / 2, (d[0][2] + d[1][2]) / 2).project(c);
        if (m.z > 1 || m.z < -1) continue;
        const L = Math.hypot(d[1][0] - d[0][0], d[1][1] - d[0][1], d[1][2] - d[0][2]);
        html += `<div class="px-dimlbl" style="left:${(m.x + 1) / 2 * w}px;top:${(1 - m.y) / 2 * h}px">${L.toFixed(2)} ${esc(t('unit_m'))}</div>`;
      }
      if (lay.innerHTML !== html) lay.innerHTML = html;
    };

    /* ---------- picking */
    const rc = new TH.Raycaster();
    const ndc = e => { const b = el.getBoundingClientRect(); return new TH.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1); };
    const pick = e => {
      rc.setFromCamera(ndc(e), E.activeCam());
      const hs = rc.intersectObjects(world.children, true);
      for (const h of hs) {
        let o = h.object, vis = true; while (o) { if (o.visible === false) vis = false; o = o.parent; } if (!vis) continue;
        if (h.object.isPoints) continue;
        let x = h.object; while (x && !(x.userData && x.userData.oid)) x = x.parent;
        if (x) return { id: x.userData.oid, point: h.point, obj: h.object };
      }
      return null;
    };
    E.pick = pick;
    const groundAt = (e, y) => { rc.setFromCamera(ndc(e), E.activeCam()); const p = new TH.Vector3(); return rc.ray.intersectPlane(new TH.Plane(new TH.Vector3(0, 1, 0), -y), p) ? p : null; };

    /* ---------- pointer interaction */
    const ptr = new Map(); let down = null, drag = null, pinch = 0;
    el.addEventListener('pointerdown', e => {
      el.setPointerCapture && el.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
      down = { x: e.clientX, y: e.clientY, b: e.button, shift: e.shiftKey }; drag = null;
      if (ptr.size === 2) { const [a, c] = [...ptr.values()]; pinch = Math.hypot(a.x - c.x, a.y - c.y); return; }
      if ((ST.tool === 'move' || ST.tool === 'rot') && e.button === 0 && !ST.walk) {
        const h = pick(e);
        if (h) {
          const o = objById(h.id);
          if (o && o.locked) { if (o.id === ST.sel) toast(t('locked_note')); return; }
          if (o) {
            if (ST.sel !== o.id) { select(o.id); }
            pushHist();
            const y = o.host ? 0 : o.pos[1];
            drag = { o, start: groundAt(e, o.host ? h.point.y : y), sx: e.clientX, sy: e.clientY, pos0: o.pos.slice(), rot0: o.rot.slice(), off0: o.p.off, sill0: o.p.sill, hp: h.point.clone(), moved: false };
          }
        }
      }
    });
    el.addEventListener('pointermove', e => {
      if (!ptr.has(e.pointerId)) { hover(e); return; }
      const pr = ptr.get(e.pointerId), dx = e.clientX - pr.x, dy = e.clientY - pr.y; ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptr.size === 2) { const [a, c] = [...ptr.values()]; const d = Math.hypot(a.x - c.x, a.y - c.y); if (pinch) E.zoom(pinch / d); pinch = d; E.pan(dx / 2, dy / 2); return; }
      if (drag) { doDrag(e); return; }
      if (ST.walk) { const w = C.walk; w.yaw -= dx * 0.005; w.pitch = Math.max(-1.2, Math.min(1.2, w.pitch - dy * 0.004)); place(); return; }
      const panMode = ST.ortho || ST.nav === 'pan' || down && (down.b === 2 || down.shift);
      if (panMode) E.pan(dx, dy);
      else { C.th -= dx * 0.007; C.ph = Math.min(Math.PI - 0.05, Math.max(0.05, C.ph - dy * 0.006)); place(); }
    });
    const doDrag = e => {
      const o = drag.o; drag.moved = true;
      if (ST.tool === 'rot') {
        let a = drag.rot0[1] + (e.clientX - drag.sx) * 0.6;
        if (ST.snap) a = Math.round(a / 15) * 15;
        o.rot[1] = r3(((a % 360) + 360) % 360 > 180 ? ((a % 360) + 360) % 360 - 360 : ((a % 360) + 360) % 360);
        E.retransform(o); updSelBox(); return;
      }
      const sn = v => ST.snap ? Math.round(v / 0.05) * 0.05 : v;
      if (ST.axis === 'y') {
        const dy = -(e.clientY - drag.sy) * (ST.ortho ? C.oz * 2 / el.clientHeight : C.r * 0.0016);
        if (o.host) o.p.sill = r3(Math.max(0, sn(drag.sill0 + dy))); else o.pos[1] = r3(sn(drag.pos0[1] + dy));
      } else {
        const p = groundAt(e, drag.start ? drag.start.y : 0); if (!p || !drag.start) return;
        let dx = p.x - drag.start.x, dz = p.z - drag.start.z;
        if (o.host) {
          const w = objById(o.host), th = w.rot[1] * D2R; const along = dx * Math.cos(th) - dz * Math.sin(th);
          o.p.off = r3(Math.max(0.1, Math.min(w.p.len - 0.1, sn(drag.off0 + along))));
        } else {
          if (ST.axis === 'x') dz = 0; if (ST.axis === 'z') dx = 0;
          o.pos[0] = r3(sn(drag.pos0[0] + dx)); o.pos[2] = r3(sn(drag.pos0[2] + dz));
        }
      }
      if (o.host) { const w = objById(o.host); if (w) rebuild(w); }
      if (o.type === 'pool') rebuild(o); else E.retransform(o);
      if (o.type === 'wall') rebuild(o);
      updSelBox(); drawInspPos();
    };
    const up = e => {
      const wasDown = down, wasDrag = drag; ptr.delete(e.pointerId); pinch = 0; if (ptr.size) return; down = null; drag = null;
      if (wasDrag) { if (wasDrag.moved) { markDirty(); drawInsp(); } else hist.pop(); return; }
      if (!wasDown || Math.hypot(e.clientX - wasDown.x, e.clientY - wasDown.y) > 6 || wasDown.b !== 0) return;
      click(e);
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', e => { ptr.delete(e.pointerId); down = null; drag = null; });
    el.addEventListener('wheel', e => { e.preventDefault(); E.zoom(e.deltaY > 0 ? 1.1 : 1 / 1.1); }, { passive: false });
    el.addEventListener('contextmenu', e => e.preventDefault());
    const hover = e => { if (ST.placing || ST.tool === 'dim') el.style.cursor = 'crosshair'; else el.style.cursor = ''; };
    const click = e => {
      if (ST.placing) { placeAt(e); return; }
      const h = pick(e);
      if (ST.tool === 'dim') {
        if (!h) return; const p = [r3(h.point.x), r3(h.point.y), r3(h.point.z)];
        if (!ST.dimA) { ST.dimA = p; } else { pro().dims.push([ST.dimA, p]); ST.dimA = null; markDirty(); }
        drawDims(); return;
      }
      if (ST.tool === 'del') { if (h) { const o = objById(h.id); if (o) confirmDelete(o); } return; }
      select(h ? h.id : null);
    };
    const placeAt = e => {
      const pl = ST.placing, h = pick(e); if (!h && !groundAt(e, 0)) return;
      const cat = pl.split('/')[0];
      const o = { id: uid(), type: 'asset', grp: VL.grpOf(pl), pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1], p: { asset: pl } };
      const hitObj = h && objById(h.id);
      if (cat === 'doors_windows' && hitObj && hitObj.type === 'wall') {
        const th = hitObj.rot[1] * D2R, dx = h.point.x - hitObj.pos[0], dz = h.point.z - hitObj.pos[2];
        o.host = hitObj.id; o.p.off = r3(Math.max(0.5, Math.min(hitObj.p.len - 0.5, dx * Math.cos(th) - dz * Math.sin(th))));
        o.p.sill = /window|skylight|shutter|screen/.test(pl) ? 0.9 : 0;
      } else {
        const p = h ? h.point : groundAt(e, 0);
        o.pos = [r3(p.x), r3(Math.max(0, p.y)), r3(p.z)];
      }
      if (cat === 'lighting_decor' || /light/.test(pl)) o.p.light = { on: true, int: 1, k: 3000, dyn: true };
      o.init = snap(o);
      pushHist(); pro().objects.push(o); rebuild(o); if (o.host) rebuild(objById(o.host));
      ST.placing = null; drawHint(); select(o.id); markDirty(); toast(t('placed'));
    };

    /* ---------- keyboard + walk */
    const keys = {}, KM = { w: 'f', W: 'f', ArrowUp: 'f', s: 'b', S: 'b', ArrowDown: 'b', a: 'l', A: 'l', ArrowLeft: 'l', d: 'r', D: 'r', ArrowRight: 'r' };
    const kd = e => {
      if (/INPUT|SELECT|TEXTAREA/.test((document.activeElement || {}).tagName || '')) return;
      if (ST.walk && KM[e.key]) { keys[KM[e.key]] = 1; e.preventDefault(); return; }
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
      if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); redo(); return; }
      if ((e.ctrlKey || e.metaKey) && k === 's') { e.preventDefault(); commitSave(true); toast(t('saved')); return; }
      if (e.key === 'Escape') { ST.placing = null; ST.dimA = null; setTool('sel'); drawDims(); return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && ST.sel) { const o = objById(ST.sel); if (o) confirmDelete(o); e.preventDefault(); return; }
      if (k === 'g') setTool('move'); if (k === 'r') setTool('rot'); if (k === 'm') setTool('dim'); if (k === 'f') E.fit();
    };
    const ku = e => { if (KM[e.key]) keys[KM[e.key]] = 0; };
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
    E.keys = keys;
    const floorBelow = (x, y, z) => {
      rc.set(new TH.Vector3(x, y + 0.5, z), new TH.Vector3(0, -1, 0));
      const h = rc.intersectObjects(world.children, true).find(h => !h.object.isPoints && h.object.visible && h.face && h.face.normal.y > 0.5);
      return h ? h.point.y : 0;
    };
    E.floorBelow = floorBelow;

    /* ---------- loop */
    let last = performance.now(), tt = 0;
    const loop = now => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; tt += dt;
      if (ST.walk && (keys.f || keys.b || keys.l || keys.r)) {
        const w = C.walk, sp = 1.7 * dt, fw = (keys.f || 0) - (keys.b || 0), rt = (keys.r || 0) - (keys.l || 0);
        w.x += Math.sin(w.yaw) * fw * sp - Math.cos(w.yaw) * rt * sp; w.z += Math.cos(w.yaw) * fw * sp + Math.sin(w.yaw) * rt * sp;
        w.y = floorBelow(w.x, w.y, w.z) + 1.6; place();
      }
      let animating = false;
      for (const o of pro().objects) {
        const n = nodes[o.id]; if (!n || !n.g.visible) continue;
        if (n.g.userData.tick) { n.g.userData.tick(dt, tt); animating = true; }
        if (n.tween) { const tw = n.tween; tw.t = Math.min(1, tw.t + dt / 0.7); const v = tw.a + (tw.b - tw.a) * (1 - Math.pow(1 - tw.t, 3)); const pv = n.scan && n.scan.pivots[tw.name]; if (pv) GL.setPivot(TH, pv, v); if (tw.t >= 1) n.tween = null; animating = true; }
        if (n.scan && n.scan.pivots.rotor && (o.p.light ? o.p.light.on !== false : true) && o.p.spin) { n.scan.pivots.rotor.obj.rotation.y += dt * 4; animating = true; }
      }
      if (selBox && selBox.update) selBox.update();
      if (animating || need > 0) { renderer.render(scene, E.activeCam()); need = Math.max(0, need - 1); dimLabels(); }
      E.raf = requestAnimationFrame(loop);
    };
    E.raf = requestAnimationFrame(loop);
    E.renderNow = () => { renderer.render(scene, E.activeCam()); };
    E.stop = () => {
      cancelAnimationFrame(E.raf); ro && ro.disconnect(); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
      try { if (envRT) envRT.dispose(); if (pm) pm.dispose(); renderer.dispose(); } catch (e) { }
      if (el.parentNode) el.parentNode.removeChild(el);
    };
    return E;
  }

  /* ======================================================================= selection / tools */
  function select(id) {
    ST.sel = id; ST.slot = null; if (E) E.updSelBox(); drawInsp(); drawTB();
    if (id && window.innerWidth < 900) document.querySelector('.px') && document.querySelector('.px').classList.add('insp-open');
  }
  function setTool(tl) { ST.tool = tl; if (tl !== 'dim') ST.dimA = null; if (tl !== 'sel') ST.placing = null; drawTB(); drawHint(); if (E) E.drawDims(); }
  function drawHint() {
    const h = $('px-hint'); if (!h) return;
    h.textContent = ST.placing ? t('place_hint') : ST.tool === 'dim' ? t('dim_hint') : ST.tool === 'del' ? t('del_hint') : ST.walk ? t('walk_hint') : '';
    const ax = $('px-axis'); if (ax) ax.style.display = ST.tool === 'move' ? '' : 'none';
  }
  function confirmDelete(o) {
    askP(t('del_q'), () => {
      pushHist(); const P_ = pro();
      const kill = new Set([o.id, ...P_.objects.filter(h => h.host === o.id).map(h => h.id)]);
      const host = o.host && objById(o.host);
      P_.objects = P_.objects.filter(x => !kill.has(x.id));
      for (const id of kill) if (E && E.nodes[id]) { E.world.remove(E.nodes[id].g); delete E.nodes[id]; }
      if (host && E) E.rebuild(host);
      if (o.type === 'pool' && E) for (const s of P_.objects) if (s.type === 'slab' && s.p.cut) E.rebuild(s);
      ST.sel = null; if (E) { E.updSelBox(); E.budgetLights(); } markDirty(); drawInsp(); toast(t('deleted'));
    });
  }
  function edit(o, fn, mode) {
    pushHist(); fn(o);
    if (!E) { markDirty(); return; }
    if (mode === 'xf') E.retransform(o);
    else if (mode === 'asset') E.applyAsset(o);
    else { E.rebuild(o); if (o.host) { const w = objById(o.host); if (w) E.rebuild(w); } }
    if (o.type === 'asset' && mode !== 'asset' && mode !== 'xf') { /* async rebuild */ }
    E.budgetLights(); E.updSelBox(); markDirty();
  }

  /* ======================================================================= UI: layout */
  const ICO = {
    sel: 'M5 3l13 8-6 1.5L9 19z', move: 'M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3', rot: 'M20 12a8 8 0 11-2.3-5.6M20 4v4h-4',
    dim: 'M3 17L17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2', del: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3', redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 000 12h3',
    eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6', full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', orbit: 'M12 12m-3 0a3 3 0 106 0 3 3 0 10-6 0M3 12c0-3 4-6 9-6s9 3 9 6-4 6-9 6',
    pan: 'M12 2v20M2 12h20M7 7l-5 5 5 5M17 7l5 5-5 5', zin: 'M11 4a7 7 0 100 14 7 7 0 000-14zM21 21l-5-5M8 11h6M11 8v6', zout: 'M11 4a7 7 0 100 14 7 7 0 000-14zM21 21l-5-5M8 11h6', fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M9 9h6v6H9z',
    walk: 'M13 4a2 2 0 100 .1M9 21l3-7 3 3v4M10 9l3-1 3 4 3 1M12 8l-2 6-4 1', cam: 'M3 8h4l2-3h6l2 3h4v12H3zM12 10a4 4 0 100 8 4 4 0 000-8',
    project: 'M4 4h16v16H4zM4 9h16', plan: 'M4 4h16v16H4zM4 12h9M13 4v16', d3: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5', facade: 'M3 21h18M5 21V8l7-5 7 5v13M9 21v-5h6v5',
    interior: 'M3 20V9l9-6 9 6v11M8 20v-5h8v5', furn: 'M4 11V8a2 2 0 012-2h12a2 2 0 012 2v3M3 11h18v5H3zM5 16v3M19 16v3', mats: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5M3 17l9 5 9-5',
    light: 'M9 18h6M10 21h4M12 3a6 6 0 00-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0012 3z', land: 'M12 21v-6M7 15h10l-5-11z', est: 'M6 3h12v18H6zM9 7h6M9 11h6M9 15h3', pdf: 'M6 3h9l4 4v14H6zM14 3v5h5',
    save: 'M5 3h11l3 3v15H5zM8 3v6h8V3M8 21v-7h8v7', export: 'M12 15V3M7 8l5-5 5 5M4 15v6h16v-6', menu: 'M4 6h16M4 12h16M4 18h16', user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0'
  };
  const ic = k => `<svg viewBox="0 0 24 24"><path d="${ICO[k]}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

  function view(bridge) {
    B = bridge; pro();
    const nav = [['#home', 'n_dash'], ['new', 'n_new'], ['#projects', 'n_projects'], ['#clients', 'n_clients'], ['#mats', 'n_mats'], ['#ai', 'n_ai'], ['#build', 'n_est'], ['#pdf', 'n_rep']];
    const rail = [['project', 'project', 'r_project'], ['#plan', 'plan', 'r_plan'], ['3d', 'd3', 'r_3d'], ['#facade', 'facade', 'r_facade'], ['interior', 'interior', 'r_interior'], ['furn', 'furn', 'r_furn'],
      ['mats', 'mats', 'r_mats'], ['light', 'light', 'r_light'], ['land', 'land', 'r_land'], ['#build', 'est', 'r_est'], ['#draw', 'pdf', 'r_pdf']];
    return `<div class="px" id="px">
 <header class="px-top"><button class="px-ham" id="px-ham" aria-label="menu">${ic('menu')}</button>
  <div class="px-brand"><img src="brand/uydesign-mark-small.jpg" alt=""><span><em>UY</em>DESIGN <b>PRO</b></span></div>
  <div class="px-proj"><b id="px-pname">${esc(P().name)}</b><small id="px-status"></small></div>
  <nav class="px-nav">${nav.map(([h, k]) => h === 'new' ? `<button data-nav="new">${esc(t(k))}</button>` : `<a href="${h}">${esc(t(k))}</a>`).join('')}</nav>
  <button class="px-prof" id="px-prof" title="${esc(t('n_prof'))}">${ic('user')}</button></header>
 <aside class="px-rail" id="px-rail">${rail.map(([k, i, l]) => `<button data-rail="${k}" class="${k === '3d' ? 'on' : ''}">${ic(i)}<span>${esc(t(l))}</span></button>`).join('')}
  <div class="sp"></div><button data-rail="save" class="act">${ic('save')}<span>${esc(t('save'))}</span></button><button data-rail="export">${ic('export')}<span>${esc(t('export'))}</span></button></aside>
 <section class="px-view" id="px-view"><div class="px-canvas" id="px-canvas"></div><div id="px-dims"></div>
  <div class="px-tb" id="px-tb"></div><div class="px-hint" id="px-hint"></div>
  <div class="px-axis px-grp" id="px-axis" style="display:none"></div>
  <div class="px-bc px-grp" id="px-bc"></div>
  <div class="px-walkpad" id="px-walkpad"><span></span><button data-wk="f">▲</button><span></span><button data-wk="l">◀</button><button data-wk="b">▼</button><button data-wk="r">▶</button></div>
  <div class="px-load" id="px-load"></div><div id="px-panel"></div>
  <button class="px-inspbtn" id="px-inspbtn">${esc(t('insp'))}</button></section>
 <div class="px-strip" id="px-strip"></div>
 <aside class="px-insp" id="px-insp"></aside><div class="px-scrim" id="px-scrim"></div></div>
 <div class="px-toast" id="px-toast"></div>`;
  }

  function after(bridge) {
    B = bridge; pro();
    const host = $('px-canvas');
    wireChrome();
    drawTB(); drawBC(); drawStrip(); drawInsp(); drawStatus(); drawHint();
    if (!window.THREE) { host.innerHTML = `<div class="px-msg">${esc(t('no3d'))}</div>`; window.UYLOAD && window.UYLOAD.done('scene'); return; }
    loadLib().then(() => {
      if (!$('px-canvas')) return;
      try { E = engine(host); } catch (e) { host.innerHTML = `<div class="px-msg">${esc(t('no3d'))}</div>`; window.UYLOAD && window.UYLOAD.done('scene'); return; }
      if (!ST.camSet) { E.setView(VL.CAMS.ext.pos, VL.CAMS.ext.tgt); ST.camSet = true; }
      E.buildAll(); drawInsp(); window.__uyproE = E;
    });
  }
  function stop() { if (E) { E.stop(); E = null; } window.__uyproE = null; }

  function wireChrome() {
    const px = $('px');
    $('px-ham').onclick = () => px.classList.toggle('rail-open');
    $('px-scrim').onclick = () => px.classList.remove('rail-open', 'insp-open');
    $('px-inspbtn').onclick = () => px.classList.toggle('insp-open');
    document.querySelectorAll('[data-nav=new]').forEach(b => b.onclick = () => askP(t('new_q'), () => { B.newProject(); hist = []; fut = []; ST.sel = null; ST.camSet = false; B.render(); }));
    document.querySelectorAll('[data-rail]').forEach(b => b.onclick = () => {
      const k = b.dataset.rail; px.classList.remove('rail-open');
      if (k.startsWith('#')) { commitSave(false); location.hash = k.slice(1); return; }
      if (k === '3d') { ST.panel = null; drawPanel(); return; }
      if (k === 'save') { commitSave(true); toast(t('saved')); drawPanel(); return; }
      if (k === 'export') { exportMenu(b); return; }
      ST.panel = ST.panel === k ? null : k; if (k === 'furn') ST.cat = 'interior_furniture'; if (k === 'land') ST.cat = 'landscape_water'; drawPanel();
    });
    $('px-prof').onclick = e => profileMenu(e.currentTarget);
    document.querySelectorAll('[data-wk]').forEach(b => { const k = b.dataset.wk; b.onpointerdown = e => { e.preventDefault(); if (E) E.keys[k] = 1; }; b.onpointerup = b.onpointerleave = b.onpointercancel = () => { if (E) E.keys[k] = 0; }; });
    document.querySelectorAll('.px-nav a').forEach(a => a.addEventListener('click', () => commitSave(false)));
  }
  function drawStatus() {
    const s = $('px-status'); if (!s) return;
    s.textContent = ST.dirty ? t('st_dirty') : t('st_saved'); s.classList.toggle('dirty', ST.dirty);
  }
  function drawTB() {
    const tb = $('px-tb'); if (!tb) return;
    const b = (id, k, lbl, on, dis) => `<button data-tb="${id}" class="${on ? 'on' : ''}" ${dis ? 'disabled' : ''} title="${esc(t(lbl))}">${ic(k)}<span>${esc(t(lbl))}</span></button>`;
    tb.innerHTML = `<div class="px-grp">${b('sel', 'sel', 't_sel', ST.tool === 'sel')}${b('move', 'move', 't_move', ST.tool === 'move')}${b('rot', 'rot', 't_rot', ST.tool === 'rot')}${b('dim', 'dim', 't_dim', ST.tool === 'dim')}${b('del', 'del', 't_del', ST.tool === 'del')}</div>
      <div class="px-grp">${b('undo', 'undo', 'undo', false, !hist.length)}${b('redo', 'redo', 'redo', false, !fut.length)}</div>
      <div class="px-grp"><button data-tb="2d" class="${ST.ortho ? 'on' : ''}">2D</button><button data-tb="3d" class="${!ST.ortho ? 'on' : ''}">3D</button></div>
      <div class="px-grp">${b('vis', 'eye', 't_vis', ST.panel === 'vis')}${b('full', 'full', 't_full')}${b('render', 'cam', 'rnd')}</div>`;
    tb.querySelectorAll('[data-tb]').forEach(x => x.onclick = () => {
      const k = x.dataset.tb;
      if (['sel', 'move', 'rot', 'dim', 'del'].includes(k)) { if (ST.walk) toggleWalk(false); setTool(k); return; }
      if (k === 'undo') { undo(); return; } if (k === 'redo') { redo(); return; }
      if (k === '2d' || k === '3d') { ST.ortho = k === '2d'; ST.walk = false; if (E) { E.resize(); E.place(); } drawTB(); drawBC(); drawHint(); return; }
      if (k === 'vis') { ST.panel = ST.panel === 'vis' ? null : 'vis'; drawPanel(); drawTB(); return; }
      if (k === 'full') { const v = $('px-view'), fn = v.requestFullscreen || v.webkitRequestFullscreen; if (document.fullscreenElement) document.exitFullscreen(); else if (fn) fn.call(v); else toast(t('fs_na')); return; }
      if (k === 'render') renderDialog();
    });
    const ax = $('px-axis');
    if (ax) {
      ax.innerHTML = `<button data-ax="xz" class="${ST.axis === 'xz' ? 'on' : ''}">${esc(t('ax_free'))}</button>${['x', 'y', 'z'].map(a => `<button data-ax="${a}" class="${ST.axis === a ? 'on' : ''}">${a.toUpperCase()}</button>`).join('')}<button data-ax="snap" class="${ST.snap ? 'on' : ''}">${esc(t('snap'))}</button>`;
      ax.querySelectorAll('[data-ax]').forEach(x => x.onclick = () => { if (x.dataset.ax === 'snap') ST.snap = !ST.snap; else ST.axis = x.dataset.ax; drawTB(); });
    }
  }
  function drawBC() {
    const bc = $('px-bc'); if (!bc) return;
    const b = (id, k, lbl, on) => `<button data-bc="${id}" class="${on ? 'on' : ''}" title="${esc(t(lbl))}">${ic(k)}<span>${esc(t(lbl))}</span></button>`;
    bc.innerHTML = b('orbit', 'orbit', 'b_orbit', ST.nav === 'orbit' && !ST.walk && !ST.ortho) + b('pan', 'pan', 'b_pan', (ST.nav === 'pan' || ST.ortho) && !ST.walk) + b('zin', 'zin', 'b_zin') + b('zout', 'zout', 'b_zout') + b('fit', 'fit', 'b_fit') + b('walk', 'walk', 'b_walk', ST.walk);
    bc.querySelectorAll('[data-bc]').forEach(x => x.onclick = () => {
      const k = x.dataset.bc; if (!E) return;
      if (k === 'orbit') { ST.nav = 'orbit'; if (ST.ortho) { ST.ortho = false; E.resize(); } toggleWalk(false); }
      if (k === 'pan') { ST.nav = 'pan'; toggleWalk(false); }
      if (k === 'zin') E.zoom(1 / 1.25); if (k === 'zout') E.zoom(1.25); if (k === 'fit') E.fit();
      if (k === 'walk') toggleWalk(!ST.walk);
      E.place(); drawBC(); drawTB();
    });
    const wp = $('px-walkpad'); if (wp) wp.classList.toggle('on', ST.walk);
  }
  function toggleWalk(on) {
    if (!E) return; if (ST.walk === on) return;
    ST.walk = on; ST.ortho = false;
    if (on) { const c = ST.cam, x = c.tgt[0] + Math.sin(c.th) * Math.min(c.r, 6), z = c.tgt[2] + Math.cos(c.th) * Math.min(c.r, 6); c.walk = { x, z, y: E.floorBelow(x, 30, z) + 1.6, yaw: c.th + Math.PI, pitch: 0 }; setTool('sel'); }
    E.resize(); E.place(); drawBC(); drawHint();
  }

  /* ---------------------------------------------------------------- scene strip */
  function drawStrip() {
    const s = $('px-strip'); if (!s) return;
    s.innerHTML = SCN.map(k => `<button class="sc ${ST.scene === k ? 'on' : ''}" data-sc="${k}">${ST.thumbs[k] ? `<img src="${ST.thumbs[k]}" alt="">` : '<div class="ph"></div>'}<span>${esc(t(SCN_T[k]))}</span></button>`).join('') + `<button class="rf" id="px-rthumb">${esc(t('sc_refresh'))}</button>`;
    s.querySelectorAll('[data-sc]').forEach(b => b.onclick = () => { ST.scene = b.dataset.sc; if (E) { const c = VL.CAMS[ST.scene]; E.setView(c.pos, c.tgt); drawBC(); drawTB(); } drawStrip(); });
    $('px-rthumb').onclick = () => makeThumbs();
  }
  function makeThumbs() {
    if (!E) return;
    const TH = window.THREE, c = ST.cam, save = JSON.stringify(c), ow = ST.walk, oo = ST.ortho, cv = document.createElement('canvas'); cv.width = 264; cv.height = 144;
    try {
      for (const k of SCN) {
        const v = VL.CAMS[k]; E.setView(v.pos, v.tgt); E.renderNow();
        const src = E.el, g = cv.getContext('2d'), sw = src.width, sh = src.height, a = 264 / 144;
        let w = sw, h = sw / a; if (h > sh) { h = sh; w = sh * a; }
        g.drawImage(src, (sw - w) / 2, (sh - h) / 2, w, h, 0, 0, 264, 144); ST.thumbs[k] = cv.toDataURL('image/jpeg', 0.78);
      }
    } catch (e) { /* thumbnails optional */ }
    Object.assign(c, JSON.parse(save)); ST.walk = ow; ST.ortho = oo; E.place(); E.renderNow(); drawStrip();
  }

  /* ---------------------------------------------------------------- inspector */
  const fld = (lbl, html) => `<label class="px-f"><span>${esc(lbl)}</span>${html}</label>`;
  const nin = (k, v, step, min, max) => `<input type="number" data-f="${k}" value="${esc(v)}" step="${step || 0.05}" ${min !== undefined ? `min="${min}"` : ''} ${max !== undefined ? `max="${max}"` : ''}>`;
  const matSel = (k, cur, withNone) => `<select data-f="${k}">${withNone ? `<option value="">—</option>` : ''}${allMatIds().map(id => `<option value="${id}" ${id === cur ? 'selected' : ''}>${esc(matName(id))}</option>`).join('')}</select>`;
  const typeName = o => o.type === 'asset' ? tA(o.p.asset.split('/')[1]) : t('ty_' + o.type);
  function drawInsp() {
    const el = $('px-insp'); if (!el) return;
    const o = ST.sel && objById(ST.sel);
    if (!o) { el.innerHTML = `<h3>${esc(t('insp'))}</h3><p class="sub">${esc(t('insp_none'))}</p>${envBlock()}`; wireInsp(el, null); return; }
    let h = `<h3>${esc(o.name || typeName(o))}</h3><div class="sub">${esc(typeName(o))}${o.host ? ' · ' + esc(t('hosted')) : ''}${o.locked ? ' · 🔒' : ''}</div>`;
    h += `<div class="px-row c1">${fld(t('f_name'), `<input data-f="name" value="${esc(o.name || '')}" placeholder="${esc(typeName(o))}">`)}</div>`;
    if (o.host) h += `<h4>${esc(t('f_pos'))}</h4><div class="px-row c2">${fld(t('f_off'), nin('p.off', o.p.off, 0.05, 0))}${fld(t('f_sill'), nin('p.sill', o.p.sill, 0.05, 0))}</div>`;
    else {
      h += `<h4>${esc(t('f_pos'))}</h4><div class="px-row">${['X', 'Y', 'Z'].map((a, i) => fld(a, nin('pos.' + i, o.pos[i], 0.05))).join('')}</div>`;
      h += `<h4>${esc(t('f_rot'))}</h4><div class="px-row">${['X', 'Y', 'Z'].map((a, i) => fld(a, nin('rot.' + i, o.rot[i] || 0, 5))).join('')}</div>`;
    }
    if (o.type === 'asset') {
      const aid = o.p.asset.split('/')[1], fam = familyOf(aid);
      if (fam) h += `<div class="px-row c1">${fld(t('f_var'), `<select data-f="variant">${fam.map(v => `<option value="${catOf(v)}/${v}" ${v === aid ? 'selected' : ''}>${esc(tA(v))}</option>`).join('')}</select>`)}</div>`;
      h += `<h4>${esc(t('f_scale'))}</h4><div class="px-row">${['X', 'Y', 'Z'].map((a, i) => fld(a, nin('scale.' + i, Math.abs(o.scale[i]), 0.05, 0.05))).join('')}</div>`;
      const n = E && E.nodes[o.id], info = n && n.info;
      if (n && n.scan && Object.values(n.scan.pivots).some(p => p.spec.type === 'hinge') && /door|gate/.test(aid)) h += `<div class="px-row c1">${fld(t('f_hinge'), `<select data-f="hinge"><option value="l" ${o.scale[0] >= 0 ? 'selected' : ''}>${esc(t('h_left'))}</option><option value="r" ${o.scale[0] < 0 ? 'selected' : ''}>${esc(t('h_right'))}</option></select>`)}</div>`;
      if (info) { const d = info.dimensions_m; h += `<h4>${esc(t('f_dims'))}</h4><div class="px-row">${fld(t('f_w'), nin('dim.0', r3(d[0] * Math.abs(o.scale[0])), 0.01, 0.01))}${fld(t('f_h'), nin('dim.1', r3(d[1] * o.scale[1]), 0.01, 0.01))}${fld(t('f_d'), nin('dim.2', r3(d[2] * o.scale[2]), 0.01, 0.01))}</div>`; }
      h += assetBlocks(o, n);
    }
    if (o.type === 'wall') h += `<h4>${esc(t('f_dims'))}</h4><div class="px-row">${fld(t('f_len'), nin('p.len', o.p.len, 0.05, 0.2))}${fld(t('f_h'), nin('p.h', o.p.h, 0.05, 0.3))}${fld(t('f_t'), nin('p.t', o.p.t, 0.01, 0.05))}</div>
      <h4>${esc(t('f_mat'))}</h4><div class="px-row c2">${fld(t('f_sideA'), matSel('p.matA', o.p.matA))}${fld(t('f_color'), `<input type="color" data-f="p.colA" value="${o.p.colA || '#ffffff'}">`)}${fld(t('f_sideB'), matSel('p.matB', o.p.matB))}${fld(t('f_color'), `<input type="color" data-f="p.colB" value="${o.p.colB || '#ffffff'}">`)}</div>
      <div class="px-note">${esc(t('wall_holes'))}: ${pro().objects.filter(x => x.host === o.id).length}</div>`;
    if (o.type === 'slab') h += `<h4>${esc(t('f_dims'))}</h4><div class="px-row">${fld(t('f_w'), nin('p.w', o.p.w, 0.05, 0.1))}${fld(t('f_d'), nin('p.d', o.p.d, 0.05, 0.1))}${fld(t('f_t'), nin('p.t', o.p.t, 0.01, 0.01))}</div>
      <h4>${esc(t('f_mat'))}</h4><div class="px-row c2">${fld(t('f_top'), matSel('p.matT', o.p.matT))}${fld(t('f_color'), `<input type="color" data-f="p.colT" value="${o.p.colT || '#ffffff'}">`)}${fld(t('f_bottom'), matSel('p.matB', o.p.matB))}${fld(t('f_edge'), matSel('p.matE', o.p.matE))}</div>`;
    if (o.type === 'glazing') h += `<h4>${esc(t('sec_win'))}</h4><div class="px-row">${fld(t('f_w'), nin('p.w', o.p.w, 0.05, 0.3))}${fld(t('f_h'), nin('p.h', o.p.h, 0.05, 0.3))}${fld(t('f_mull'), nin('p.mull', o.p.mull, 1, 0, 12))}</div>
      <div class="px-row c2">${fld(t('f_frame'), matSel('p.frame', o.p.frame))}${fld(t('f_glass'), `<input type="color" data-f="p.glass" value="${o.p.glass}">`)}</div>
      <div class="px-row c1">${fld(t('f_glop') + ': ' + Math.round((1 - o.p.op) * 100) + '%', `<input type="range" min="0.08" max="0.9" step="0.02" data-f="p.op" value="${o.p.op}">`)}</div>`;
    if (o.type === 'pool') h += `<h4>${esc(t('sec_pool'))}</h4><div class="px-row">${fld(t('f_w'), nin('p.w', o.p.w, 0.1, 1))}${fld(t('f_d'), nin('p.d', o.p.d, 0.1, 1))}${fld(t('f_h'), nin('p.depth', o.p.depth, 0.05, 0.3))}</div>
      <div class="px-row c2">${fld(t('f_level'), nin('p.level', o.p.level, 0.01, 0))}${fld(t('f_water'), `<input type="color" data-f="p.water" value="${o.p.water}">`)}</div>
      <div class="px-row c1">${fld(t('f_wave'), `<input type="range" min="0" max="1.5" step="0.05" data-f="p.wave" value="${o.p.wave}">`)}</div>
      <label class="px-chk"><input type="checkbox" data-f="p.fall" ${o.p.fall ? 'checked' : ''}>${esc(t('f_fall'))}</label>
      <div class="px-row c2">${fld(t('f_fallw'), nin('p.fallW', o.p.fallW, 0.05, 0.2))}${fld(t('f_coping'), nin('p.copW', o.p.copW, 0.05, 0.1))}</div>
      <div class="px-row c2">${fld(t('f_mat'), matSel('p.tile', o.p.tile))}${fld(t('f_coping'), matSel('p.coping', o.p.coping))}</div>`;
    if (o.type === 'fountain') h += `<h4>${esc(t('sec_fount'))}</h4><div class="px-row c1">${fld(t('f_jet') + ': ' + o.p.jet + ' ' + t('unit_m'), `<input type="range" min="0.2" max="2.5" step="0.05" data-f="p.jet" value="${o.p.jet}">`)}</div>
      <div class="px-row c2">${fld(t('f_diam'), nin('p.diam', r3(1.64 * (o.p.size || 1)), 0.05, 0.6, 6))}</div>
      <label class="px-chk"><input type="checkbox" data-f="p.flow" ${o.p.flow ? 'checked' : ''}>${esc(t('f_flow'))}</label><div class="px-row c1">${fld(t('f_mat'), matSel('p.mat', o.p.mat || 'limestone'))}</div>`;
    h += `<div class="px-acts"><button class="px-btn" data-a="dup">${esc(t('a_dup'))}</button><button class="px-btn bad" data-a="del">${esc(t('a_del'))}</button>
      <button class="px-btn" data-a="hide">${esc(t(o.hidden ? 'a_show' : 'a_hide'))}</button><button class="px-btn" data-a="lock">${esc(t(o.locked ? 'a_unlock' : 'a_lock'))}</button>
      <button class="px-btn" data-a="reset">${esc(t('a_reset'))}</button><button class="px-btn" data-a="focus">${esc(t('a_focus'))}</button></div>`;
    el.innerHTML = h; wireInsp(el, o);
  }
  function assetBlocks(o, n) {
    let h = '';
    if (!n || !n.scan) return `<p class="px-note">${esc(t('loading'))}</p>`;
    const sc = n.scan, slots = Object.keys(sc.slots);
    if (slots.length) {
      if (!ST.slot || !sc.slots[ST.slot]) ST.slot = slots[0];
      h += `<h4>${esc(t('f_mat'))}</h4><div class="px-row c1">${fld(t('f_slot'), `<select data-slot>${slots.map(s => `<option value="${esc(s)}" ${s === ST.slot ? 'selected' : ''}>${esc(matName(s))}</option>`).join('')}</select>`)}</div>
        <div class="px-row c2">${fld(t('f_mat'), matSel('slot.mat', (o.p.slots || {})[ST.slot] || '', true))}${fld(t('f_tint'), `<input type="color" data-f="slot.tint" value="${(o.p.tint || {})[ST.slot] || '#ffffff'}">`)}</div>
        <div class="px-row c1">${fld(t('f_rough') + ': ' + slotRough(o, n).toFixed(2), `<input type="range" min="0.02" max="1" step="0.01" data-f="slot.rough" value="${slotRough(o, n)}">`)}</div>`;
    }
    const piv = Object.keys(sc.pivots);
    if (piv.length) {
      h += `<h4>${esc(t('sec_open'))}</h4>`;
      for (const pn of piv) {
        if (pn === 'rotor') { h += `<label class="px-chk"><input type="checkbox" data-f="p.spin" ${o.p.spin ? 'checked' : ''}>${esc(I.PIV.rotor[LI()])}</label>`; continue; }
        const v = (o.p.open || {})[pn] || 0;
        h += `<div class="px-row c1">${fld((I.PIV[pn] ? I.PIV[pn][LI()] : pn) + ': ' + Math.round(v * 100) + '%', `<input type="range" min="0" max="1" step="0.01" data-open="${esc(pn)}" value="${v}">`)}</div>
          <button class="px-btn wide" data-toggle="${esc(pn)}" style="margin-bottom:6px">${esc(t(v > 0.5 ? 'a_close' : 'a_open'))}</button>`;
      }
    }
    if (sc.lights.length) {
      const L = o.p.light || (o.p.light = { on: true, int: 1, k: 3000, dyn: true });
      h += `<h4>${esc(t('sec_light'))}</h4><label class="px-chk"><input type="checkbox" data-f="p.light.on" ${L.on !== false ? 'checked' : ''}>${esc(t('f_on'))}</label>
        <div class="px-row c2">${fld(t('f_ltype'), `<input disabled value="${esc(t(sc.lights[0].isSpotLight ? 'l_spot' : 'l_point'))}">`)}${fld(t('f_range'), nin('p.light.range', L.range || sc.lights[0].distance || 6, 0.5, 1, 30))}</div>
        <div class="px-row c1">${fld(t('f_int') + ': ' + (L.int ?? 1).toFixed(2) + '×', `<input type="range" min="0" max="3" step="0.05" data-f="p.light.int" value="${L.int ?? 1}">`)}${fld(t('f_kelv') + ': ' + (L.k || 3000), `<input type="range" min="2200" max="6500" step="100" data-f="p.light.k" value="${L.k || 3000}">`)}</div>
        <label class="px-chk"><input type="checkbox" data-f="p.light.dyn" ${L.dyn !== false ? 'checked' : ''}>${esc(t('f_dyn'))}</label><p class="px-note">${esc(t('dyn_note'))} (${E ? E.dynCount : 0}/${MAX_DYN})</p>`;
    }
    if (sc.slots.foliage) {
      const hgt = n.info ? r3(n.info.dimensions_m[1] * o.scale[1]) : 1;
      h += `<h4>${esc(t('sec_plant'))}</h4><div class="px-row c2">${fld(t('f_pheight'), nin('plant.h', hgt, 0.05, 0.1))}${fld(t('f_leaf'), `<input type="color" data-f="plant.leaf" value="${(o.p.tint || {}).foliage || '#ffffff'}">`)}</div>`;
    }
    return h;
  }
  function slotRough(o, n) { const r = o.p.rough && o.p.rough[ST.slot]; if (r !== undefined) return r; const m = n.scan.slots[ST.slot] && n.scan.slots[ST.slot][0]; return m ? +m.material.roughness || 1 : 1; }
  function envBlock() {
    const env = pro().env;
    return `<h4>${esc(t('sec_env'))}</h4><div class="px-row c1">${fld(t('f_time') + ': ' + fmtHour(env.hour), `<input type="range" min="5" max="22" step="0.1" data-env="hour" value="${env.hour}">`)}
      ${fld(t('f_exp') + ': ' + (+env.exp).toFixed(2), `<input type="range" min="0.4" max="2" step="0.05" data-env="exp" value="${env.exp}">`)}</div>
      <label class="px-chk"><input type="checkbox" data-env="shadows" ${env.shadows !== false ? 'checked' : ''}>${esc(t('f_shadow'))}</label>
      <h4>${esc(t('rnd'))}</h4><p class="px-note">${esc(t('rnd_note'))}</p><button class="px-btn pri wide" data-render>${esc(t('rnd_t'))}…</button>`;
  }
  const fmtHour = h => { const hh = Math.floor(h), mm = Math.round((h - hh) * 60); return String(hh).padStart(2, '0') + ':' + String(mm % 60).padStart(2, '0'); };
  function setPath(o, path, v) { const k = path.split('.'); let x = o; for (let i = 0; i < k.length - 1; i++) { if (x[k[i]] === undefined || x[k[i]] === null) x[k[i]] = {}; x = x[k[i]]; } x[k[k.length - 1]] = v; }
  function wireInsp(el, o) {
    el.querySelectorAll('[data-env]').forEach(inp => {
      const ev = inp.type === 'range' ? 'oninput' : 'onchange';
      inp[ev] = () => { const env = pro().env, k = inp.dataset.env; env[k] = inp.type === 'checkbox' ? inp.checked : +inp.value; if (E) E.env(); markDirty(); const lab = inp.closest('.px-f'); if (lab) lab.firstChild.textContent = k === 'hour' ? t('f_time') + ': ' + fmtHour(env.hour) : t('f_exp') + ': ' + (+env.exp).toFixed(2); };
    });
    el.querySelectorAll('[data-render]').forEach(b => b.onclick = () => renderDialog());
    if (!o) return;
    el.querySelectorAll('[data-f]').forEach(inp => {
      const live = inp.type === 'range' || inp.type === 'color';
      const handler = () => {
        const k = inp.dataset.f; let v = inp.type === 'checkbox' ? inp.checked : inp.type === 'number' || inp.type === 'range' ? parseFloat(inp.value) : inp.value;
        if (typeof v === 'number' && !isFinite(v)) return;
        if (k === 'name') { pushHist(); o.name = v; markDirty(); drawInsp(); return; }
        if (k.startsWith('pos.') || k.startsWith('rot.') || k.startsWith('scale.')) { const [a, i] = k.split('.'); if (o.locked && a === 'pos') { toast(t('locked_note')); drawInsp(); return; } if (a === 'scale') v = Math.max(0.05, Math.abs(v)) * (+i === 0 && o.scale[0] < 0 ? -1 : 1); edit(o, x => { x[a][+i] = v; }, 'xf'); if (a === 'scale' && o.host && E) E.rebuild(objById(o.host)); return; }
        if (k.startsWith('dim.')) { const i = +k.split('.')[1], info = E && E.nodes[o.id] && E.nodes[o.id].info; if (!info || !(v > 0)) return; edit(o, x => { x.scale[i] = r3(v / info.dimensions_m[i]) * (i === 0 && x.scale[0] < 0 ? -1 : 1); }, 'xf'); if (o.host && E) E.rebuild(objById(o.host)); drawInsp(); return; }
        if (k === 'slot.mat') { edit(o, x => { x.p.slots = x.p.slots || {}; if (v) x.p.slots[ST.slot] = v; else delete x.p.slots[ST.slot]; }, 'asset'); return; }
        if (k === 'slot.tint') { edit(o, x => { x.p.tint = x.p.tint || {}; x.p.tint[ST.slot] = v; }, 'asset'); return; }
        if (k === 'plant.leaf') { edit(o, x => { x.p.tint = x.p.tint || {}; x.p.tint.foliage = v; }, 'asset'); return; }
        if (k === 'plant.h') { const info = E && E.nodes[o.id] && E.nodes[o.id].info; if (!info || !(v > 0)) return; const s = v / info.dimensions_m[1]; edit(o, x => { x.scale = [r3(s), r3(s), r3(s)]; }, 'xf'); drawInsp(); return; }
        if (k.startsWith('p.light.') || k === 'p.spin') { edit(o, x => setPath(x, k, v), 'asset'); if (k === 'p.light.dyn' || k === 'p.light.on') drawInsp(); else relabel(inp, k, v); return; }
        if (k === 'p.diam') { if (!(v > 0.3)) return; edit(o, x => { x.p.size = r3(v / 1.64); }); return; }
        if (k === 'variant') { if (!v) return; edit(o, x => { x.p.asset = v; x.p.slots = {}; x.p.tint = {}; x.p.rough = {}; }); drawInsp(); return; }
        if (k === 'hinge') { edit(o, x => { const s0 = Math.abs(x.scale[0]); x.scale[0] = v === 'r' ? -s0 : s0; }, 'xf'); if (o.host && E) E.rebuild(objById(o.host)); drawInsp(); return; }
        if (k === 'slot.rough') { edit(o, x => { x.p.rough = x.p.rough || {}; x.p.rough[ST.slot] = v; }, 'asset'); return; }
        if (k.startsWith('p.')) {
          if (o.type === 'wall' && k === 'p.len' && v < 0.2) return;
          edit(o, x => setPath(x, k, v));
          if (k === 'p.mull' || k === 'p.fall') drawInsp(); else if (live) relabel(inp, k, v);
          return;
        }
      };
      if (live) inp.oninput = handler; else inp.onchange = handler;
    });
    const ss = el.querySelector('[data-slot]'); if (ss) ss.onchange = () => { ST.slot = ss.value; drawInsp(); };
    el.querySelectorAll('[data-open]').forEach(r => r.oninput = () => { const pn = r.dataset.open, v = +r.value; edit(o, x => { x.p.open = x.p.open || {}; x.p.open[pn] = v; }, 'asset'); relabel(r, 'open', v, pn); });
    el.querySelectorAll('[data-toggle]').forEach(b => b.onclick = () => {
      const pn = b.dataset.toggle, cur = (o.p.open || {})[pn] || 0, to = cur > 0.5 ? 0 : 1;
      pushHist(); o.p.open = o.p.open || {}; o.p.open[pn] = to; markDirty();
      const n = E && E.nodes[o.id]; if (n) n.tween = { name: pn, a: cur, b: to, t: 0 };
      drawInsp();
    });
    el.querySelectorAll('[data-a]').forEach(b => b.onclick = () => action(o, b.dataset.a));
  }
  function relabel(inp, k, v, pn) {
    const lab = inp.closest('.px-f'); if (!lab) return; const sp = lab.querySelector('span'); if (!sp) return;
    if (k === 'p.light.int') sp.textContent = t('f_int') + ': ' + (+v).toFixed(2) + '×';
    else if (k === 'p.light.k') sp.textContent = t('f_kelv') + ': ' + v;
    else if (k === 'p.jet') sp.textContent = t('f_jet') + ': ' + v + ' ' + t('unit_m');
    else if (k === 'p.op') sp.textContent = t('f_glop') + ': ' + Math.round((1 - v) * 100) + '%';
    else if (k === 'slot.rough') sp.textContent = t('f_rough') + ': ' + (+v).toFixed(2);
    else if (k === 'open') sp.textContent = (I.PIV[pn] ? I.PIV[pn][LI()] : pn) + ': ' + Math.round(v * 100) + '%';
  }
  function drawInspPos() {
    const o = ST.sel && objById(ST.sel), el = $('px-insp'); if (!o || !el) return;
    el.querySelectorAll('[data-f]').forEach(inp => { const k = inp.dataset.f; if (/^(pos|rot)\.\d$/.test(k)) { const [a, i] = k.split('.'); inp.value = o[a][+i] || 0; } if (k === 'p.off') inp.value = o.p.off; if (k === 'p.sill') inp.value = o.p.sill; });
  }
  function action(o, a) {
    if (a === 'del') { confirmDelete(o); return; }
    if (a === 'dup') {
      pushHist(); const c = JSON.parse(JSON.stringify(o)); c.id = uid(); delete c.name;
      if (c.host) c.p.off = r3(c.p.off + (c.p.w || 1) + 0.2); else { c.pos[0] = r3(c.pos[0] + 0.6); c.pos[2] = r3(c.pos[2] + 0.6); }
      c.init = snap(c); pro().objects.push(c);
      if (E) { E.rebuild(c); if (c.host) E.rebuild(objById(c.host)); }
      markDirty(); select(c.id); return;
    }
    if (a === 'hide') { edit(o, x => { x.hidden = !x.hidden; }, 'xf'); if (o.host && E) E.rebuild(objById(o.host)); if (E) E.budgetLights(); drawInsp(); return; }
    if (a === 'lock') { pushHist(); o.locked = !o.locked; markDirty(); drawInsp(); return; }
    if (a === 'reset') { if (!o.init) return; const keep = { id: o.id, init: o.init }; edit(o, x => { for (const k of Object.keys(x)) delete x[k]; Object.assign(x, JSON.parse(o.init || keep.init), keep); }); drawInsp(); return; }
    if (a === 'focus') { if (E) E.fit(); return; }
  }

  /* ---------------------------------------------------------------- side panels */
  function drawPanel() {
    const host = $('px-panel'); if (!host) return;
    document.querySelectorAll('[data-rail]').forEach(b => b.classList.toggle('on', b.dataset.rail === (ST.panel || '3d')));
    if (!ST.panel) { host.innerHTML = ''; return; }
    const k = ST.panel; let title = '', body = '';
    if (k === 'project') {
      const p = P(), bk = p.proBackups || [], tris = E ? countTris() : 0;
      title = t('r_project');
      body = `<div class="px-row c1">${fld(t('pname'), `<input id="pp-name" value="${esc(p.name)}">`)}</div>
        <h4>${esc(t('stats'))}</h4><p class="px-note">${esc(t('objs'))}: ${pro().objects.length} · ${esc(t('tris'))}: ${tris.toLocaleString()}</p>
        <button class="px-btn pri wide" id="pp-save">${esc(t('save'))}</button>
        <h4>${esc(t('backups'))}</h4><div class="px-list">${bk.length ? bk.map((b, i) => `<div><span>${new Date(b.at).toLocaleString()} · ${b.n}</span><button class="px-btn" data-rest="${i}">${esc(t('restore'))}</button></div>`).join('') : `<p class="px-note">${esc(t('no_backups'))}</p>`}</div>
        <h4></h4><button class="px-btn bad wide" id="pp-reset">${esc(t('reset_scene'))}</button>`;
    }
    if (k === 'interior') {
      title = t('r_interior');
      body = `<h4>${esc(t('room_list'))}</h4><div class="px-list">${SCN.map(s => `<div><span>${esc(t(SCN_T[s]))}</span><button class="px-btn" data-cam="${s}">${esc(t('a_focus'))}</button></div>`).join('')}</div>`;
    }
    if (k === 'furn' || k === 'land') {
      title = t(k === 'furn' ? 'r_furn' : 'r_land');
      const cats = k === 'furn' ? ['interior_furniture', 'lighting_decor', 'doors_windows', 'construction_details'] : ['landscape_water', 'architecture_exterior', 'doors_windows', 'construction_details'];
      if (!cats.includes(ST.cat)) ST.cat = cats[0];
      body = `<div class="px-row c1">${fld('', `<input id="pc-q" placeholder="${esc(t('search'))}" value="${esc(ST.q)}">`)}</div><div class="px-cats">${cats.map(c => `<button data-cat="${c}" class="${ST.cat === c ? 'on' : ''}">${esc(I.S.cat_names[c][LI()])}</button>`).join('')}</div><div class="px-items" id="pc-items"></div>`;
    }
    if (k === 'mats') {
      title = t('r_mats');
      body = `<p class="px-note">${esc(t('mats_hint'))}</p><div class="px-mats">${Object.values(LIB || {}).map(m => `<button data-mat="${m.id}"><span class="sw" style="background-image:url('${BASE}materials/${m.path}albedo.jpg')"></span>${esc(matName(m.id))}</button>`).join('')}${Object.keys(FACT).map(id => `<button data-mat="${id}"><span class="sw" style="background:${FACT[id][0]}"></span>${esc(matName(id))}</button>`).join('')}</div>`;
    }
    if (k === 'light') {
      title = t('r_light');
      const ls = pro().objects.filter(o => o.p && o.p.light);
      body = envBlock() + `<h4>${esc(t('lights_list'))} (${E ? E.dynCount : 0}/${MAX_DYN})</h4><div class="px-list">${ls.map(o => `<div><input type="checkbox" data-lon="${o.id}" ${o.p.light.on !== false ? 'checked' : ''}><span>${esc(o.name || typeName(o))}</span><button class="px-btn" data-lsel="${o.id}">${esc(t('t_sel'))}</button></div>`).join('')}</div>`;
    }
    if (k === 'vis') {
      title = t('t_vis');
      const L = pro().layers, hid = pro().objects.filter(o => o.hidden);
      body = `<h4>${esc(t('lay'))}</h4>${GROUPS.map(g => `<label class="px-chk"><input type="checkbox" data-lay="${g}" ${L[g] !== false ? 'checked' : ''}>${esc(t(GROUP_T[g]))}</label>`).join('')}
        <h4>${esc(t('lay_hidden'))} (${hid.length})</h4><div class="px-list">${hid.map(o => `<div><span>${esc(o.name || typeName(o))}</span><button class="px-btn" data-unhide="${o.id}">${esc(t('a_show'))}</button></div>`).join('')}</div>
        ${hid.length ? `<button class="px-btn wide" id="pv-all" style="margin-top:8px">${esc(t('show_all'))}</button>` : ''}
        <h4>${esc(t('t_dim'))}</h4><button class="px-btn wide" id="pv-dims">${esc(t('dim_clear'))} (${pro().dims.length})</button>`;
    }
    host.innerHTML = `<div class="px-panel"><header><span>${esc(title)}</span><button id="pnl-x">×</button></header><div class="bd">${body}</div></div>`;
    $('pnl-x').onclick = () => { ST.panel = null; drawPanel(); drawTB(); };
    wirePanel(k, host);
  }
  function countTris() { let n = 0; if (E) E.world.traverse(m => { if (m.isMesh && m.geometry) { const g = m.geometry; n += g.index ? g.index.count / 3 : (g.attributes.position ? g.attributes.position.count / 3 : 0); } }); return Math.round(n); }
  function wirePanel(k, host) {
    const q = s => host.querySelector(s), qa = s => host.querySelectorAll(s);
    if (k === 'project') {
      q('#pp-name').onchange = e => { const p = P(); p.name = e.target.value || p.name; B.save(); const pn = $('px-pname'); if (pn) pn.textContent = p.name; };
      q('#pp-save').onclick = () => { commitSave(true); toast(t('saved')); drawPanel(); };
      qa('[data-rest]').forEach(b => b.onclick = () => { restoreBackup(+b.dataset.rest); drawPanel(); });
      q('#pp-reset').onclick = () => askP(t('reset_q'), () => { const p = P(); addBackup(p); pushHist(); p.pro.objects = VL.villa(); for (const o of p.pro.objects) o.init = snap(o); p.pro.dims = []; p.pro.layers = {}; afterBulk(); commitSave(false); drawPanel(); });
    }
    if (k === 'interior') qa('[data-cam]').forEach(b => b.onclick = () => { ST.scene = b.dataset.cam; const c = VL.CAMS[ST.scene]; if (E) E.setView(c.pos, c.tgt); drawStrip(); drawBC(); });
    if (k === 'furn' || k === 'land') {
      const items = () => {
        const list = Object.keys(I.A).filter(id => catOf(id) === ST.cat && (!ST.q || (tA(id) + ' ' + id).toLowerCase().includes(ST.q.toLowerCase())));
        q('#pc-items').innerHTML = list.map(id => `<button data-add="${ST.cat}/${id}"><img loading="lazy" src="${BASE}assets/_thumbs/${id}.png" alt="">${esc(tA(id))}</button>`).join('');
        qa('[data-add]').forEach(b => b.onclick = () => { ST.placing = b.dataset.add; ST.tool = 'sel'; drawTB(); drawHint(); asset(ST.placing).catch(() => toast(t('load_err'))); if (window.innerWidth < 900) { ST.panel = null; drawPanel(); } });
      };
      q('#pc-q').oninput = e => { ST.q = e.target.value; items(); };
      qa('[data-cat]').forEach(b => b.onclick = () => { ST.cat = b.dataset.cat; drawPanel(); });
      items();
    }
    if (k === 'mats') qa('[data-mat]').forEach(b => b.onclick = () => {
      const o = ST.sel && objById(ST.sel), id = b.dataset.mat; if (!o) { toast(t('mats_need')); return; }
      if (o.type === 'wall') edit(o, x => { x.p.matA = id; });
      else if (o.type === 'slab') edit(o, x => { x.p.matT = id; });
      else if (o.type === 'glazing') edit(o, x => { x.p.frame = id; });
      else if (o.type === 'pool') edit(o, x => { x.p.tile = id; });
      else if (o.type === 'fountain') edit(o, x => { x.p.mat = id; });
      else if (o.type === 'asset') { if (!ST.slot) { const n = E && E.nodes[o.id]; ST.slot = n && n.scan ? Object.keys(n.scan.slots)[0] : null; } if (!ST.slot) return; edit(o, x => { x.p.slots = x.p.slots || {}; x.p.slots[ST.slot] = id; }, 'asset'); }
      toast(t('applied')); drawInsp();
    });
    if (k === 'light') {
      wireInsp(host, null);
      qa('[data-lon]').forEach(c => c.onchange = () => { const o = objById(c.dataset.lon); edit(o, x => { x.p.light.on = c.checked; }, 'asset'); drawPanel(); });
      qa('[data-lsel]').forEach(b => b.onclick = () => { select(b.dataset.lsel); if (E) E.fit(); });
    }
    if (k === 'vis') {
      qa('[data-lay]').forEach(c => c.onchange = () => { pro().layers[c.dataset.lay] = c.checked; for (const o of pro().objects) if (E) E.retransform(o); if (E) E.budgetLights(); markDirty(); });
      qa('[data-unhide]').forEach(b => b.onclick = () => { const o = objById(b.dataset.unhide); action(o, 'hide'); drawPanel(); });
      const all = q('#pv-all'); if (all) all.onclick = () => { pushHist(); for (const o of pro().objects) if (o.hidden) { o.hidden = false; if (E) E.retransform(o); } for (const w of pro().objects.filter(o => o.type === 'wall')) if (E) E.rebuild(w); if (E) E.budgetLights(); markDirty(); drawPanel(); };
      q('#pv-dims').onclick = () => { pushHist(); pro().dims = []; ST.dimA = null; if (E) E.drawDims(); markDirty(); drawPanel(); };
    }
  }
  const CATIDX = {}; function catOf(id) {
    if (!CATIDX.ready) { const m = { architecture_exterior: 'villa_main_structure foundation_plinth exterior_wall_stone_cladding travertine_wall_panel granite_wall_panel brick_cladding wood_facade_slats metal_facade_panel glass_curtain_wall parapet balcony_slab glass_balustrade steel_balustrade flat_roof roof_edge_fascia roof_drain_gutter downpipe chimney pergola exterior_column entrance_canopy exterior_steps retaining_wall boundary_wall sliding_gate pedestrian_gate', doors_windows: 'main_entrance_door interior_single_door double_door sliding_glass_door pivot_door garage_door fixed_window casement_window sliding_window corner_glass_window skylight window_frame door_handle door_hinge window_handle roller_shutter mosquito_screen', landscape_water: 'garden_ground lawn_patch stone_paving_slab stepping_stone driveway_paver garden_border flower_bed ornamental_tree small_tree hedge topiary_shrub flower_cluster decorative_grass planter_round planter_rectangular garden_bench bollard_light path_light wall_garden_light fountain_basin fountain_water_jet waterfall_spillway pool_shell pool_water_surface pool_coping outdoor_shower garden_sculpture drain_grate irrigation_sprinkler', lighting_decor: 'ceiling_chandelier pendant_light recessed_spotlight track_light wall_sconce floor_lamp table_lamp led_strip_profile mirror_backlight outdoor_spotlight ceiling_fan curtain sheer_curtain rug wall_art_frame decorative_vase indoor_plant cushion throw_blanket books_stack', construction_details: 'interior_partition_wall structural_wall floor_slab ceiling_slab staircase_straight staircase_landing stair_rail skirting_board door_trim window_reveal ceiling_cornice wall_recess built_in_niche electrical_socket light_switch distribution_panel floor_drain water_outlet plumbing_pipe_segment' };
      for (const [c, s] of Object.entries(m)) for (const i of s.split(' ')) CATIDX[i] = c; CATIDX.ready = 1; }
    return CATIDX[id] || 'interior_furniture';
  }

  /* ---------------------------------------------------------------- menus */
  function popMenu(anchor, html, wire) {
    closeMenus(); const m = document.createElement('div'); m.className = 'px-menu'; m.id = 'px-menu'; m.innerHTML = html; document.body.appendChild(m);
    const r = anchor.getBoundingClientRect(); m.style.top = Math.min(window.innerHeight - m.offsetHeight - 8, r.top) + 'px';
    m.style.left = (r.right + 8 + m.offsetWidth > window.innerWidth ? Math.max(8, r.right - m.offsetWidth) : r.right + 8) + 'px';
    if (r.top < 60) m.style.top = (r.bottom + 6) + 'px';
    wire(m); setTimeout(() => document.addEventListener('pointerdown', outside, { once: true }), 0);
    function outside(e) { if (!m.contains(e.target)) closeMenus(); else document.addEventListener('pointerdown', outside, { once: true }); }
  }
  function closeMenus() { const m = $('px-menu'); if (m) m.remove(); }
  function profileMenu(anchor) {
    const langs = [['qr', 'QR'], ['uz', 'UZ'], ['ru', 'RU']];
    popMenu(anchor, `<small>${esc(t('lang'))}</small><div class="lng">${langs.map(([l, n]) => `<button data-l="${l}" class="${B.S.lang === l ? 'on' : ''}">${n}</button>`).join('')}</div><a href="#home">${esc(t('exit'))}</a><small>${esc(t('credit'))}</small>`, m => {
      m.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { B.S.lang = b.dataset.l; B.save(); closeMenus(); B.render(); });
      m.querySelector('a').onclick = () => { commitSave(false); closeMenus(); };
    });
  }
  function exportMenu(anchor) {
    popMenu(anchor, `<button data-x="png">${esc(t('exp_png'))}</button><button data-x="glb">${esc(t('exp_glb'))}</button><button data-x="json">${esc(t('exp_json'))}</button><button data-x="imp">${esc(t('imp_json'))}</button><button data-x="rnd">${esc(t('rnd_t'))}…</button>`, m => {
      m.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { const k = b.dataset.x; closeMenus(); if (k === 'png') exportPNG(); if (k === 'glb') exportGLB(); if (k === 'json') exportJSON(); if (k === 'imp') importJSON(); if (k === 'rnd') renderDialog(); });
    });
  }
  const fileBase = () => (P().name || 'uydesign').replace(/[^\p{L}\p{N}_-]+/gu, '_');
  function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }
  function exportPNG() { if (!E) return; E.renderNow(); E.el.toBlob(b => { if (b) { download(b, fileBase() + '.png'); toast(t('exp_ok')); } }, 'image/png'); }
  function exportJSON() { const d = { app: 'UYDESIGN PRO', v: 1, name: P().name, pro: pro() }; download(new Blob([JSON.stringify(d, null, 1)], { type: 'application/json' }), fileBase() + '.uydesign.json'); toast(t('exp_ok')); }
  function importJSON() {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = () => { const f = inp.files[0]; if (!f) return; f.text().then(s => { const d = JSON.parse(s); if (!d.pro || !Array.isArray(d.pro.objects)) throw new Error('format'); pushHist(); addBackup(P()); P().pro = d.pro; ST.sel = null; afterBulk(); toast(t('restored')); }).catch(() => toast(t('load_err'))); };
    inp.click();
  }
  async function exportGLB() {
    if (!E) return; toast(t('exp_wait'));
    const TH = window.THREE, imgs = new Map(), jobs = [];
    E.world.traverse(m => { if (m.isMesh && m.visible && m.material && m.material.map && m.material.map.image && !imgs.has(m.material.map)) { imgs.set(m.material.map, null); jobs.push(m.material.map); } });
    for (const tx of jobs) {
      try {
        const im = tx.image, c = document.createElement('canvas'); c.width = Math.min(512, im.width || 256); c.height = Math.min(512, im.height || 256);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85)); imgs.set(tx, { bytes: new Uint8Array(await blob.arrayBuffer()), mime: 'image/jpeg' });
      } catch (e) { imgs.set(tx, null); }
    }
    const items = GL.itemsFromThree(TH, E.world, mt => (mt.map && imgs.get(mt.map)) || null);
    const ab = GL.exportGLB(items, { uydesign: { export: 'scene', project: P().name, objects: pro().objects.length, created: new Date().toISOString(), note: 'Exported by UYDESIGN PRO (world-space meshes).' } });
    download(new Blob([ab], { type: 'model/gltf-binary' }), fileBase() + '.glb'); toast(t('exp_ok'));
    return ab;
  }

  /* ---------------------------------------------------------------- render workflow (honest WebGL presets) */
  function renderDialog() {
    if (!E) return; closeMenus();
    const d = document.createElement('div'); d.className = 'px-modal'; d.id = 'px-rnd';
    d.innerHTML = `<div><h3>${esc(t('rnd_t'))}</h3><p class="px-note">${esc(t('rnd_note'))}</p><h4>${esc(t('rnd_q'))}</h4>
      <label class="px-opt"><input type="radio" name="rq" value="prev" checked><div>${esc(t('rnd_prev'))}</div></label>
      <label class="px-opt"><input type="radio" name="rq" value="high"><div>${esc(t('rnd_high'))}</div></label>
      <div class="px-prog"><i id="rnd-bar"></i></div><div class="px-note" id="rnd-step"></div><div class="px-out" id="rnd-out"></div>
      <div class="px-acts"><button class="px-btn pri" id="rnd-go">${esc(t('rnd_go'))}</button><button class="px-btn" id="rnd-x">${esc(t('close'))}</button></div></div>`;
    document.body.appendChild(d);
    $('rnd-x').onclick = () => d.remove(); d.onclick = e => { if (e.target === d) d.remove(); };
    $('rnd-go').onclick = async () => {
      const q = d.querySelector('input[name=rq]:checked').value; $('rnd-go').disabled = true;
      const steps = I.S.rnd_steps[LI()], bar = $('rnd-bar'), st = $('rnd-step');
      const step = (i) => new Promise(r => { bar.style.width = ((i + 1) / steps.length * 100) + '%'; st.textContent = steps[i] + '…'; setTimeout(r, 30); });
      const url = await renderImage(q, step);
      st.textContent = t('rnd_done') + (url.w ? ` · ${url.w}×${url.h}` : '');
      $('rnd-out').innerHTML = `<img src="${url.data}" alt=""><div class="px-acts"><button class="px-btn pri" id="rnd-dl">${esc(t('dl_png'))}</button><button class="px-btn" id="rnd-sv">${esc(t('to_proj'))}</button></div>`;
      $('rnd-dl').onclick = () => fetch(url.data).then(r => r.blob()).then(b => download(b, fileBase() + '_render.png'));
      $('rnd-sv').onclick = () => { const p = P(); p.renders = p.renders || []; p.renders.unshift({ at: Date.now(), img: url.jpg }); p.renders = p.renders.slice(0, 6); B.save(); toast(t('saved_proj')); };
      $('rnd-go').disabled = false;
    };
  }
  async function renderImage(q, step) {
    const r = E.renderer, el = E.el, w0 = el.clientWidth || 800, h0 = el.clientHeight || 500, pr0 = r.getPixelRatio ? r.getPixelRatio() : 1;
    await step(0);
    const high = q === 'high', ss = high ? 2 : 1, ow = Math.round(w0 * (high ? 1.5 : 1)), oh = Math.round(h0 * (high ? 1.5 : 1));
    const sm0 = E.sun.shadow.mapSize.x;
    await step(1);
    if (high) { E.sun.shadow.mapSize.set(4096, 4096); if (E.sun.shadow.map) { E.sun.shadow.map.dispose(); E.sun.shadow.map = null; } }
    await step(2);
    r.setPixelRatio(1); r.setSize(ow * ss, oh * ss, false);
    const cam = E.activeCam(); if (cam.isPerspectiveCamera) { cam.aspect = ow / oh; cam.updateProjectionMatrix(); }
    r.render(E.scene, cam);
    await step(3);
    const c = document.createElement('canvas'); c.width = ow; c.height = oh; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(el, 0, 0, ow * ss, oh * ss, 0, 0, ow, oh);
    await step(4);
    const data = c.toDataURL('image/png'), jpg = c.toDataURL('image/jpeg', 0.9);
    if (high) { E.sun.shadow.mapSize.set(sm0, sm0); if (E.sun.shadow.map) { E.sun.shadow.map.dispose(); E.sun.shadow.map = null; } }
    r.setPixelRatio(pr0); E.resize(); E.renderNow();
    return { data, jpg, w: ow, h: oh };
  }

  /* ---------------------------------------------------------------- dialogs */
  function askP(text, yes) {
    const d = document.createElement('div'); d.className = 'px-modal';
    d.innerHTML = `<div style="width:min(380px,100%)"><p>${esc(text)}</p><div class="px-acts"><button class="px-btn pri" data-y>${esc(t('yes'))}</button><button class="px-btn" data-n>${esc(t('no'))}</button></div></div>`;
    document.body.appendChild(d);
    d.querySelector('[data-y]').onclick = () => { d.remove(); yes(); }; d.querySelector('[data-n]').onclick = () => d.remove();
  }
  let toastT = 0;
  function toast(s) { const e = $('px-toast'); if (!e) return; e.textContent = s; e.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('show'), 1700); }

  window.UYPRO = { view, after, stop, preload: () => loadLib(), _t: { ST, pro: () => pro(), objById, select, setTool, edit, action, undo, redo, commitSave, restoreBackup, exportGLB, exportJSON, renderImage, makeThumbs, toggleWalk, confirmDelete, hist: () => hist.length, fut: () => fut.length, E: () => E, AC, LIB: () => LIB, catOf, renderDialog, drawPanel } };
})();
