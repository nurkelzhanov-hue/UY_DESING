/* UYDESIGN PRO — default scene: two-storey modern villa with garden, pool, fountain and furnished rooms.
   Pure data (tested in Node). Units: metres. Ground floor level 0.45, storey 3.2 / 3.0. */
(function (root) {
  'use strict';
  function villa() {
    let n = 0; const O = [], id = () => 'v' + (++n).toString(36);
    const R2 = v => Math.round(v * 1000) / 1000;
    const push = o => { o.id = o.id || id(); o.rot = o.rot || [0, 0, 0]; o.scale = o.scale || [1, 1, 1]; O.push(o); return o; };
    /* wall from (x1,z1) to (x2,z2); side A faces away from (cx,cz) */
    const W = (x1, z1, x2, z2, y, h, t, matA, matB, cx, cz, grp) => {
      const dx = x2 - x1, dz = z2 - z1, L = Math.hypot(dx, dz);
      const nx = -dz / L, nz = dx / L, mx = (x1 + x2) / 2 - cx, mz = (z1 + z2) / 2 - cz;
      if (nx * mx + nz * mz < 0) return W(x2, z2, x1, z1, y, h, t, matA, matB, cx, cz, grp);
      return push({ type: 'wall', grp: grp || 'struct', pos: [x1, y, z1], rot: [0, R2(Math.atan2(-dz, dx) * 180 / Math.PI), 0], p: { len: R2(L), h, t, matA, matB } });
    };
    const SL = (x0, x1, z0, z1, y, t, matT, matB, matE, grp, extra) => push(Object.assign({ type: 'slab', grp: grp || 'struct', pos: [R2((x0 + x1) / 2), y, R2((z0 + z1) / 2)], p: { w: R2(x1 - x0), d: R2(z1 - z0), t, matT, matB, matE } }, extra || {}));
    const GZ = (wall, off, sill, w, h, mull, extra) => push(Object.assign({ type: 'glazing', grp: 'open', host: wall.id, pos: [0, 0, 0], p: { off, sill, w, h, mull, frame: 'black_metal', glass: '#9fb6c2', op: 0.28 } }, extra || {}));
    const AS = (asset, x, y, z, ry, extra) => push(Object.assign({ type: 'asset', grp: grpOf(asset), pos: [x, y, z], rot: [0, ry || 0, 0], p: { asset } }, extra || {}));
    const HA = (wall, asset, off, sill, extra) => push(Object.assign({ type: 'asset', grp: 'open', host: wall.id, pos: [0, 0, 0], p: { asset, off, sill } }, extra || {}));
    const LT = (on, int, k, dyn) => ({ light: { on, int, k, dyn } });

    const y0 = 0.45, h1 = 3.2, y1 = y0 + h1, s1 = 0.3, y2 = y1 + s1, h2 = 3.0, y3 = y2 + h2, t = 0.25;
    /* ---------------- site */
    SL(-22, 22, -14, 20, -0.04, 0.04, 'grass', 'soil', 'soil', 'land', { name: 'garden', p: { w: 44, d: 34, t: 0.04, matT: 'grass', matB: 'soil', matE: 'soil', cut: true } });
    SL(-10.6, 10.6, -5.6, 5.4, 0, y0, 'travertine', 'concrete', 'granite', 'struct', { name: 'plinth' });
    SL(-10.6, -1.8, 4.4, 7.0, 0, y0, 'travertine', 'concrete', 'granite', 'land', { name: 'terrace' });
    /* ---------------- ground floor: L (living) x[-10,-2] z[-5,4]; C (hall) x[-2,2] z[-5,5]; R (kitchen) x[2,10] z[-5,4] */
    const cL = [-6, 0], cC = [0, 0], cR = [6, 0];
    W(-10, -5, -2, -5, y0, h1, t, 'travertine', 'white_paint', ...cL);
    const wLw = W(-10, -5, -10, 4, y0, h1, t, 'travertine', 'white_paint', ...cL);
    const wLf = W(-10, 4, -2, 4, y0, h1, t, 'travertine', 'white_paint', ...cL);
    const wLC = W(-2, -5, -2, 5, y0, h1, 0.2, 'white_paint', 'white_paint', ...cL);
    const wCf = W(-2, 5, 2, 5, y0, h1, t, 'travertine', 'white_paint', ...cC);
    W(-2, -5, 2, -5, y0, h1, t, 'travertine', 'white_paint', ...cC);
    const wCR = W(2, -5, 2, 5, y0, h1, 0.2, 'white_paint', 'white_paint', ...cR);
    W(2, -5, 10, -5, y0, h1, t, 'brick', 'white_paint', ...cR);
    const wRe = W(10, -5, 10, 4, y0, h1, t, 'brick', 'white_paint', ...cR);
    const wRf = W(2, 4, 10, 4, y0, h1, t, 'brick', 'white_paint', ...cR);
    GZ(wLf, 4.0, 0.05, 7.4, 2.95, 4);
    GZ(wLw, 4.5, 0.9, 2.4, 1.6, 1);
    GZ(wRf, 4.0, 0.05, 6.2, 2.95, 3);
    GZ(wRe, 6.0, 0.9, 1.8, 1.6, 1);
    HA(wCf, 'doors_windows/main_entrance_door', 1.65, 0, { open: { door_leaf: 0 } });
    GZ(wCf, 3.35, 0.05, 0.9, 2.8, 0);
    HA(wLC, 'doors_windows/interior_single_door', 7.6, 0);
    HA(wCR, 'doors_windows/interior_single_door', 7.6, 0);
    /* interior floors (own materials) */
    SL(-9.9, -2.1, -4.9, 3.9, y0, 0.02, 'oak', 'concrete', 'oak', 'struct', { name: 'floor_living' });
    SL(-1.9, 1.9, -4.9, 4.9, y0, 0.02, 'marble', 'concrete', 'marble', 'struct', { name: 'floor_hall' });
    SL(2.1, 9.9, -4.9, 3.9, y0, 0.02, 'ceramic_tile', 'concrete', 'ceramic_tile', 'struct', { name: 'floor_kitchen' });
    /* first floor slabs (bottom = ground ceilings) */
    SL(-10.5, -1.9, -5.3, 6.6, y1, s1, 'oak', 'white_paint', 'black_metal', 'roof', { name: 'slab_L' });
    SL(1.9, 10.3, -5.3, 4.3, y1, s1, 'oak', 'white_paint', 'black_metal', 'roof', { name: 'slab_R' });
    SL(-2.1, 2.1, -5.3, -0.6, y1, s1, 'ceramic_tile', 'white_paint', 'travertine', 'roof');
    SL(-2.1, 2.1, 2.6, 5.3, y1, s1, 'marble', 'white_paint', 'travertine', 'roof');
    SL(-2.1, -0.65, -0.6, 2.6, y1, s1, 'marble', 'white_paint', 'travertine', 'roof');
    SL(0.65, 2.1, -0.6, 2.6, y1, s1, 'marble', 'white_paint', 'travertine', 'roof');
    AS('architecture_exterior/exterior_column', -9.9, y0, 6.3, 0, { scale: [1, 1.07, 1] });
    AS('architecture_exterior/exterior_column', -2.4, y0, 6.3, 0, { scale: [1, 1.07, 1] });
    /* ---------------- upper floor: L2 x[-9.5,-2] z[-5,2.5]; C2 x[-2,2] z[-5,5]; R2 x[2,9.5] z[-5,3] */
    const cL2 = [-5.7, -1.2], cR2 = [5.7, -1];
    W(-9.5, -5, -2, -5, y2, h2, t, 'plaster', 'white_paint', ...cL2);
    const wL2w = W(-9.5, -5, -9.5, 2.5, y2, h2, t, 'plaster', 'white_paint', ...cL2);
    const wL2f = W(-9.5, 2.5, -2, 2.5, y2, h2, t, 'plaster', 'white_paint', ...cL2);
    const wL2C = W(-2, -5, -2, 5, y2, h2, 0.25, 'travertine', 'white_paint', ...cL2);
    const wC2f = W(-2, 5, 2, 5, y2, h2, t, 'travertine', 'white_paint', ...cC);
    W(-2, -5, 2, -5, y2, h2, t, 'travertine', 'ceramic_tile', ...cC);
    const wC2p = W(-2, -1, 2, -1, y2, h2, 0.12, 'white_paint', 'ceramic_tile', 0, 2);
    const wC2R = W(2, -5, 2, 5, y2, h2, 0.25, 'travertine', 'white_paint', ...cR2);
    W(2, -5, 9.5, -5, y2, h2, t, 'plaster', 'white_paint', ...cR2);
    const wR2e = W(9.5, -5, 9.5, 3, y2, h2, t, 'plaster', 'white_paint', ...cR2);
    const wR2f = W(2, 3, 9.5, 3, y2, h2, t, 'plaster', 'white_paint', ...cR2);
    GZ(wL2f, 3.75, 0.05, 6.9, 2.7, 3);
    GZ(wL2w, 3.8, 0.9, 1.8, 1.5, 1);
    GZ(wC2f, 2.0, 0.35, 2.4, 2.4, 1);
    GZ(wR2f, 3.75, 0.05, 6.6, 2.7, 3);
    GZ(wR2e, 4.0, 0.9, 1.8, 1.5, 1);
    HA(wL2C, 'doors_windows/interior_single_door', 6.8, 0);
    HA(wC2R, 'doors_windows/interior_single_door', 6.8, 0);
    HA(wC2p, 'doors_windows/interior_single_door', 2.8, 0);
    /* balconies: glass balustrades on slab edges */
    const bal = (x, z, ry, sx) => AS('architecture_exterior/glass_balustrade', x, y2, z, ry, { scale: [sx, 1, 1] });
    bal(-6.15, 6.45, 0, 2.8); bal(-10.35, 4.5, 90, 1.32); bal(-2.05, 5.75, 90, 0.48);
    bal(6.1, 4.15, 0, 2.7); bal(10.15, 3.58, 90, 0.38);
    /* roofs */
    SL(-10.3, -1.9, -5.6, 3.3, y3, 0.35, 'concrete', 'white_paint', 'black_metal', 'roof', { name: 'roof_L' });
    SL(-2.3, 2.3, -5.4, 5.6, y3, 0.45, 'concrete', 'white_paint', 'travertine', 'roof', { name: 'roof_C' });
    SL(1.9, 10.1, -5.6, 3.8, y3, 0.35, 'concrete', 'white_paint', 'black_metal', 'roof', { name: 'roof_R' });
    /* separate stone facade panels (each one selectable / editable) */
    for (const x of [-1.6, 1.6]) for (const k of [0, 1]) AS('architecture_exterior/travertine_wall_panel', x, y2 + 0.02 + k * 1.48, 5.14, 0, { scale: [0.66, 0.61, 1] });
    for (const k of [0, 1, 2]) AS('architecture_exterior/granite_wall_panel', 2.45, y0 + 0.02 + k * 1.06, 4.14, 0, { scale: [1.45, 0.87, 1] });
    /* ---------------- entrance */
    AS('architecture_exterior/exterior_steps', 0, 0, 5.62, 0, { scale: [1, 0.66, 1] });
    AS('architecture_exterior/entrance_canopy', -0.35, y0 + 2.95, 5.13, 0, LT(true, 1, 3000, true));
    AS('landscape_water/planter_round', -1.65, y0, 6.0, 0); AS('landscape_water/planter_round', 1.65, y0, 6.0, 0);
    for (const [x, z, y] of [[-1.55, 5.13, y0 + 2.0], [1.55, 5.13, y0 + 2.0], [2.45, 4.17, y0 + 2.2], [9.4, 4.13, y0 + 2.0]])
      AS('landscape_water/wall_garden_light', x, y, z, 0, LT(true, 1, 2700, x === -1.55 || x === 1.55));
    for (const x of [-8.2, -5.8, -3.4]) AS('lighting_decor/recessed_spotlight', x, y1, 5.6, 0, LT(true, 1, 2700, x === -5.8));
    for (const x of [3.6, 6.1, 8.6]) AS('lighting_decor/recessed_spotlight', x, y3, 3.4, 0, LT(true, 1, 2700, false));
    /* terrace dining */
    AS('interior_furniture/dining_table_6seat', -6.2, y0, 5.6, 0, { p: { asset: 'interior_furniture/dining_table_6seat', slots: {}, tint: {} } });
    for (const [x, z, r] of [[-6.8, 5.0, 0], [-5.6, 5.0, 0], [-6.8, 6.2, 180], [-5.6, 6.2, 180]]) AS('interior_furniture/dining_chair', x, y0, z, r);
    /* ---------------- garden */
    for (let k = 0; k < 12; k++) AS('landscape_water/stepping_stone', R2(Math.sin(k * 1.3) * 0.35), 0, R2(7.3 + k * 0.78), k * 37 % 360);
    for (let k = 0; k < 4; k++) { AS('landscape_water/bollard_light', -1.3, 0, 8 + k * 2.6, 0, LT(true, 1, 3000, false)); AS('landscape_water/bollard_light', 1.3, 0, 8 + k * 2.6, 0, LT(true, 1, 3000, false)); }
    AS('landscape_water/flower_bed', 4.0, 0, 5.2, 0); AS('landscape_water/flower_bed', 7.5, 0, 5.2, 0);
    AS('landscape_water/flower_bed', -12.2, 0, 3.0, 90);
    AS('landscape_water/hedge', -12.5, 0, -2, 90, { scale: [2.2, 1.2, 1] }); AS('landscape_water/hedge', -12.5, 0, 7.0, 90, { scale: [2.2, 1.2, 1] });
    AS('landscape_water/ornamental_tree', -14.5, 0, 1.0, 0); AS('landscape_water/ornamental_tree', 14.0, 0, -3.0, 40);
    AS('landscape_water/ornamental_tree', -13.0, 0, 13.0, 80); AS('landscape_water/small_tree', 4.5, 0, 15.5, 0); AS('landscape_water/small_tree', -4.5, 0, 15.0, 0);
    AS('landscape_water/small_tree', -9.0, 0, 8.6, 0);
    AS('landscape_water/topiary_shrub', -2.6, 0, 7.4, 0); AS('landscape_water/topiary_shrub', 2.6, 0, 7.4, 0);
    for (const [x, z] of [[-3.5, 9], [3.2, 13.5], [-11.5, 10.5], [12.4, 6.5], [-6.0, 12.5]]) AS('landscape_water/decorative_grass', x, 0, z, 0);
    AS('landscape_water/flower_cluster', -3.0, 0, 11.6, 0); AS('landscape_water/flower_cluster', 2.4, 0, 9.8, 0);
    AS('landscape_water/garden_bench', -6.5, 0, 14.5, 0);
    AS('landscape_water/garden_sculpture', 12.6, 0, 13.5, 0);
    /* pool with waterfall wall + fountain */
    push({ type: 'pool', grp: 'land', pos: [6.8, 0, 10.0], p: { w: 8, d: 4, depth: 1.4, level: 0.12, water: '#2c9db2', wave: 0.6, fall: true, fallW: 1.1, tile: 'pool_tile', coping: 'travertine', copW: 0.35 } });
    AS('architecture_exterior/retaining_wall', 11.55, 0, 10.0, 90, { scale: [1.2, 1.15, 1] });
    for (const z of [8.2, 11.8]) AS('landscape_water/path_light', 2.2, 0, z, 0, LT(true, 1, 3000, false));
    push({ type: 'fountain', grp: 'land', pos: [-7.0, 0, 10.4], p: { jet: 1.1, flow: true } });
    for (const [x, z] of [[-14.5, 1], [14, -3], [-13, 13]]) AS('lighting_decor/outdoor_spotlight', x + 1.2, 0, z + 1.2, 0, LT(true, 1, 3000, false));
    /* ---------------- living room (L ground) */
    const fl = y0 + 0.02;
    AS('interior_furniture/media_wall', -6.0, fl, -4.85, 0);
    AS('lighting_decor/rug', -6.0, fl, -2.0, 0);
    AS('interior_furniture/living_room_sofa_3seat', -6.0, fl, 0.2, 180);
    AS('interior_furniture/armchair', -8.7, fl, -2.0, 90);
    AS('interior_furniture/coffee_table', -6.0, fl, -2.0, 0);
    AS('interior_furniture/side_table', -3.9, fl, 0.4, 0);
    AS('lighting_decor/floor_lamp', -3.3, fl, -0.6, 0, LT(true, 1, 2700, true));
    AS('lighting_decor/indoor_plant', -9.4, fl, -4.4, 0);
    AS('interior_furniture/bookshelf', -9.7, fl, 1.6, 90);
    AS('lighting_decor/ceiling_chandelier', -6.0, y1, -2.0, 0, LT(true, 1, 3000, true));
    AS('lighting_decor/cushion', -6.6, fl + 0.5, 0.1, 10); AS('lighting_decor/cushion', -5.3, fl + 0.5, 0.1, -12);
    AS('lighting_decor/wall_art_frame', -9.86, fl + 1.5, -2.0, 90);
    /* hall + stairs */
    AS('construction_details/staircase_straight', 0, fl, 4.0, 0, { scale: [1, 1.21, 1] });
    AS('interior_furniture/entry_console', -1.6, fl, 2.8, 90);
    /* ---------------- kitchen (R ground) */
    for (let k = 0; k < 6; k++) AS('interior_furniture/kitchen_base_cabinet', 3.6 + k * 0.6, fl, -4.58, 0);
    for (let k = 0; k < 6; k++) { if (k === 2 || k === 3) continue; AS('interior_furniture/kitchen_wall_cabinet', 3.6 + k * 0.6, fl + 1.45, -4.7, 0); }
    AS('interior_furniture/cooktop', 5.1, fl + 0.9, -4.55, 0);
    AS('interior_furniture/range_hood', 5.1, fl + 1.62, -4.6, 0);
    AS('interior_furniture/sink_kitchen', 6.9, fl + 0.9, -4.55, 0);
    AS('interior_furniture/kitchen_tall_cabinet', 7.6, fl, -4.58, 0); AS('interior_furniture/refrigerator', 8.3, fl, -4.55, 0);
    AS('interior_furniture/kitchen_island', 5.4, fl, -1.8, 0);
    for (const x of [4.6, 5.4, 6.2]) AS('interior_furniture/bar_stool', x, fl, -0.75, 0);
    for (const x of [4.9, 5.9]) AS('lighting_decor/pendant_light', x, y1, -1.8, 0, LT(true, 1, 3000, true));
    AS('interior_furniture/dining_table_6seat', 7.6, fl, 1.6, 90);
    for (const [x, z, r] of [[6.8, 0.95, 90], [6.8, 1.6, 90], [6.8, 2.25, 90], [8.4, 0.95, -90], [8.4, 1.6, -90], [8.4, 2.25, -90]]) AS('interior_furniture/dining_chair', x, fl, z, r);
    AS('lighting_decor/recessed_spotlight', 7.6, y1, 1.6, 0, LT(true, 1, 3000, true));
    /* ---------------- study (L2) */
    const f2 = y2;
    AS('interior_furniture/desk', -6.0, f2, -4.3, 0); AS('interior_furniture/office_chair', -6.0, f2, -3.6, 180);
    AS('interior_furniture/bookshelf', -8.0, f2, -4.7, 0); AS('lighting_decor/rug', -5.5, f2, -1.2, 0);
    AS('interior_furniture/living_room_sofa_2seat', -5.5, f2, 0.6, 180); AS('lighting_decor/recessed_spotlight', -5.5, y3, -1.5, 0, LT(true, 1, 3000, false));
    AS('landscape_water/planter_rectangular', -4.0, f2, 6.0, 0); AS('landscape_water/planter_rectangular', -8.0, f2, 6.0, 0);
    /* ---------------- bathroom (C2, z<-1) */
    AS('interior_furniture/bathtub', -0.9, f2, -4.2, 0);
    AS('interior_furniture/bathroom_vanity', 1.62, f2 + 0.4, -2.3, -90); AS('interior_furniture/bathroom_mirror', 1.86, f2 + 1.05, -2.3, -90);
    AS('interior_furniture/toilet', 1.52, f2, -3.9, -90);
    AS('interior_furniture/walk_in_shower', -1.25, f2, -1.7, 0);
    AS('interior_furniture/towel_rail', -1.86, f2 + 0.4, -3.0, 90);
    AS('lighting_decor/recessed_spotlight', 0.0, y3, -3.0, 0, LT(true, 1, 4000, true));
    /* ---------------- bedroom (R2) */
    AS('lighting_decor/rug', 5.75, f2, -2.4, 0);
    AS('interior_furniture/bed_king', 5.75, f2, -3.72, 0);
    AS('interior_furniture/bedside_table', 4.25, f2, -4.6, 0); AS('interior_furniture/bedside_table', 7.25, f2, -4.6, 0);
    AS('lighting_decor/table_lamp', 4.25, f2 + 0.55, -4.6, 0, LT(true, 1, 2700, true)); AS('lighting_decor/table_lamp', 7.25, f2 + 0.55, -4.6, 0, LT(true, 1, 2700, true));
    AS('interior_furniture/wardrobe', 9.05, f2, -1.2, -90);
    AS('interior_furniture/armchair', 3.1, f2, 1.6, 135);
    AS('lighting_decor/curtain', 2.9, f2, 2.75, 0); AS('lighting_decor/curtain', 8.4, f2, 2.75, 0);
    AS('lighting_decor/throw_blanket', 6.3, f2 + 0.66, -2.6, 0);
    for (const o of O) {
      if (o.light) { o.p.light = o.light; delete o.light; }
      if (o.open) { o.p.open = o.open; delete o.open; }
      if (o.name === 'garden' || o.name === 'plinth') o.locked = true;
    }
    return O;
  }
  function grpOf(path) {
    const c = path.split('/')[0];
    return c === 'interior_furniture' ? 'furn' : c === 'lighting_decor' ? 'light' : c === 'landscape_water' ? 'land' : c === 'doors_windows' ? 'open' : 'struct';
  }
  const CAMS = {
    ext: { pos: [15.5, 4.6, 24.5], tgt: [0.5, 3.0, 3.0] },
    liv: { pos: [-2.7, 1.95, 3.2], tgt: [-7.4, 1.35, -3.2] },
    kit: { pos: [9.3, 2.0, 3.4], tgt: [5.0, 1.2, -2.8] },
    bed: { pos: [8.9, 5.65, 2.5], tgt: [4.8, 4.55, -3.4] },
    bath: { pos: [1.6, 5.65, -1.25], tgt: [-1.0, 4.6, -4.3] }
  };
  root.UYVILLA = { villa, grpOf, CAMS };
  if (typeof module !== 'undefined') module.exports = root.UYVILLA;
})(typeof window !== 'undefined' ? window : globalThis);
