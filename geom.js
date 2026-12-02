/* UYDESIGN PRO — pure geometry builders (no THREE dependency; tested in Node).
   All UVs are in metres (texture repeat = 1 / tile size). Output parts: {p:[], n:[], uv:[], i:[]} */
(function (root) {
  'use strict';
  const EPS = 1e-6;
  function part() { return { p: [], n: [], uv: [], i: [] }; }
  function quad(P, a, b, c, d, n) {
    // ensure winding matches normal
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    if (cx * n[0] + cy * n[1] + cz * n[2] < 0) { const t = b; b = d; d = t; }
    const base = P.p.length / 3, ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
    for (const v of [a, b, c, d]) {
      P.p.push(v[0], v[1], v[2]); P.n.push(n[0], n[1], n[2]);
      if (ax >= ay && ax >= az) P.uv.push(v[2] * (n[0] > 0 ? -1 : 1), v[1]);
      else if (ay >= az) P.uv.push(v[0], v[2]);
      else P.uv.push(v[0] * (n[2] < 0 ? -1 : 1), v[1]);
    }
    P.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  function subtract(lo, hi, cuts) {
    let segs = [[lo, hi]];
    for (const [a, b] of cuts) {
      const nx = [];
      for (const [s, e] of segs) {
        if (b <= s + EPS || a >= e - EPS) { nx.push([s, e]); continue; }
        if (a > s + EPS) nx.push([s, a]);
        if (b < e - EPS) nx.push([b, e]);
      }
      segs = nx;
    }
    return segs.filter(([s, e]) => e - s > 1e-4);
  }
  /* wall along local +X from 0..len, height h, thickness t centred on z=0.
     holes: [{x0,x1,y0,y1}] -> parts A (+z face), B (-z face), E (reveals, ends, top, bottom) */
  function wall(len, h, t, holes) {
    const A = part(), B = part(), E = part(), z1 = t / 2, z0 = -t / 2;
    const H = (holes || []).map(o => ({ x0: Math.max(0.02, Math.min(len - 0.02, o.x0)), x1: Math.max(0.02, Math.min(len - 0.02, o.x1)), y0: Math.max(0, Math.min(h - 0.02, o.y0)), y1: Math.max(0, Math.min(h - 0.02, o.y1)) }))
      .filter(o => o.x1 - o.x0 > 0.02 && o.y1 - o.y0 > 0.02);
    const xs = [0, len]; for (const o of H) xs.push(o.x0, o.x1);
    const X = [...new Set(xs.map(v => +v.toFixed(5)))].sort((a, b) => a - b);
    for (let k = 0; k < X.length - 1; k++) {
      const xa = X[k], xb = X[k + 1]; if (xb - xa < 1e-4) continue;
      const cuts = H.filter(o => o.x0 <= xa + EPS && o.x1 >= xb - EPS).map(o => [o.y0, o.y1]);
      for (const [ya, yb] of subtract(0, h, cuts)) {
        quad(A, [xa, ya, z1], [xb, ya, z1], [xb, yb, z1], [xa, yb, z1], [0, 0, 1]);
        quad(B, [xa, ya, z0], [xb, ya, z0], [xb, yb, z0], [xa, yb, z0], [0, 0, -1]);
      }
    }
    for (const o of H) {
      if (o.y0 > 1e-4) quad(E, [o.x0, o.y0, z0], [o.x1, o.y0, z0], [o.x1, o.y0, z1], [o.x0, o.y0, z1], [0, 1, 0]);
      quad(E, [o.x0, o.y1, z0], [o.x1, o.y1, z0], [o.x1, o.y1, z1], [o.x0, o.y1, z1], [0, -1, 0]);
      quad(E, [o.x0, o.y0, z0], [o.x0, o.y1, z0], [o.x0, o.y1, z1], [o.x0, o.y0, z1], [1, 0, 0]);
      quad(E, [o.x1, o.y0, z0], [o.x1, o.y1, z0], [o.x1, o.y1, z1], [o.x1, o.y0, z1], [-1, 0, 0]);
    }
    quad(E, [0, 0, z0], [0, h, z0], [0, h, z1], [0, 0, z1], [-1, 0, 0]);
    quad(E, [len, 0, z0], [len, h, z0], [len, h, z1], [len, 0, z1], [1, 0, 0]);
    // top and bottom (split around full-height holes is unnecessary: holes never reach the top)
    for (const [xa, xb] of subtract(0, len, H.filter(o => o.y0 <= 1e-4).map(o => [o.x0, o.x1])))
      quad(E, [xa, 0, z0], [xb, 0, z0], [xb, 0, z1], [xa, 0, z1], [0, -1, 0]);
    quad(E, [0, h, z0], [len, h, z0], [len, h, z1], [0, h, z1], [0, 1, 0]);
    return { A, B, E, holes: H };
  }
  /* rectangle [x0,x1]x[y0,y1] minus rectangular holes -> list of [xa,xb,ya,yb] */
  function rectMinus(x0, x1, y0, y1, H) {
    const xs = [x0, x1]; for (const o of H) xs.push(Math.max(x0, Math.min(x1, o.x0)), Math.max(x0, Math.min(x1, o.x1)));
    const X = [...new Set(xs.map(v => +v.toFixed(5)))].sort((a, b) => a - b), out = [];
    for (let k = 0; k < X.length - 1; k++) {
      const xa = X[k], xb = X[k + 1]; if (xb - xa < 1e-4) continue;
      const cuts = H.filter(o => o.x0 <= xa + EPS && o.x1 >= xb - EPS).map(o => [o.y0, o.y1]);
      for (const [ya, yb] of subtract(y0, y1, cuts)) out.push([xa, xb, ya, yb]);
    }
    return out;
  }
  /* box centred on x/z, base at y=0 -> parts T (top), B (bottom), E (4 sides + hole sides). holes: [{x0,x1,z0,z1}] local */
  function box(w, h, d, holes) {
    const T = part(), Bo = part(), E = part(), x0 = -w / 2, x1 = w / 2, z0 = -d / 2, z1 = d / 2;
    const H = (holes || []).map(o => ({ x0: Math.max(x0, o.x0), x1: Math.min(x1, o.x1), y0: Math.max(z0, o.z0), y1: Math.min(z1, o.z1) })).filter(o => o.x1 - o.x0 > 0.01 && o.y1 - o.y0 > 0.01);
    for (const [xa, xb, za, zb] of rectMinus(x0, x1, z0, z1, H)) {
      quad(T, [xa, h, za], [xb, h, za], [xb, h, zb], [xa, h, zb], [0, 1, 0]);
      quad(Bo, [xa, 0, za], [xb, 0, za], [xb, 0, zb], [xa, 0, zb], [0, -1, 0]);
    }
    for (const o of H) {
      quad(E, [o.x0, 0, o.y0], [o.x1, 0, o.y0], [o.x1, h, o.y0], [o.x0, h, o.y0], [0, 0, 1]);
      quad(E, [o.x0, 0, o.y1], [o.x1, 0, o.y1], [o.x1, h, o.y1], [o.x0, h, o.y1], [0, 0, -1]);
      quad(E, [o.x0, 0, o.y0], [o.x0, 0, o.y1], [o.x0, h, o.y1], [o.x0, h, o.y0], [1, 0, 0]);
      quad(E, [o.x1, 0, o.y0], [o.x1, 0, o.y1], [o.x1, h, o.y1], [o.x1, h, o.y0], [-1, 0, 0]);
    }
    quad(E, [x0, 0, z1], [x1, 0, z1], [x1, h, z1], [x0, h, z1], [0, 0, 1]);
    quad(E, [x0, 0, z0], [x1, 0, z0], [x1, h, z0], [x0, h, z0], [0, 0, -1]);
    quad(E, [x1, 0, z0], [x1, 0, z1], [x1, h, z1], [x1, h, z0], [1, 0, 0]);
    quad(E, [x0, 0, z0], [x0, 0, z1], [x0, h, z1], [x0, h, z0], [-1, 0, 0]);
    return { T, B: Bo, E };
  }
  /* open-top pool basin: inner faces only (seen from inside) + floor; plus outer rim top */
  function basin(w, d, depth) {
    const S = part(), x0 = -w / 2, x1 = w / 2, z0 = -d / 2, z1 = d / 2, y0 = -depth;
    quad(S, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, 1, 0]);
    quad(S, [x0, y0, z0], [x1, y0, z0], [x1, 0, z0], [x0, 0, z0], [0, 0, 1]);
    quad(S, [x0, y0, z1], [x1, y0, z1], [x1, 0, z1], [x0, 0, z1], [0, 0, -1]);
    quad(S, [x0, y0, z0], [x0, y0, z1], [x0, 0, z1], [x0, 0, z0], [1, 0, 0]);
    quad(S, [x1, y0, z0], [x1, y0, z1], [x1, 0, z1], [x1, 0, z0], [-1, 0, 0]);
    return S;
  }
  /* frame + glazing for a window of size w x h (local x centred, y from 0), frame bar f, depth dp, n mullions */
  function glazing(w, h, f, dp, n) {
    const F = part(), Gl = part();
    const bar = (cx, cy, bw, bh) => { const b = box(bw, dp, bh); for (const pp of [b.T, b.B, b.E]) append(F, pp, (x, y, z) => [x + cx, z + cy, y - dp / 2], true); };
    bar(0, h - f / 2, w, f); bar(0, f / 2, w, f); bar(-w / 2 + f / 2, h / 2, f, h - 2 * f); bar(w / 2 - f / 2, h / 2, f, h - 2 * f);
    for (let k = 1; k <= n; k++) { const x = -w / 2 + k * w / (n + 1); bar(x, h / 2, f * 0.7, h - 2 * f); }
    quad(Gl, [-w / 2 + f, f, 0], [w / 2 - f, f, 0], [w / 2 - f, h - f, 0], [-w / 2 + f, h - f, 0], [0, 0, 1]);
    return { F, G: Gl };
  }
  /* append part q into P transforming positions (x,y,z)->(x',y',z'); normals transformed by same swizzle */
  function append(P, q, fn, swz) {
    const base = P.p.length / 3;
    for (let k = 0; k < q.p.length; k += 3) {
      const v = fn(q.p[k], q.p[k + 1], q.p[k + 2]); P.p.push(v[0], v[1], v[2]);
      const nn = swz ? [q.n[k], q.n[k + 2], q.n[k + 1]] : [q.n[k], q.n[k + 1], q.n[k + 2]];
      P.n.push(nn[0], nn[1], nn[2]);
    }
    for (let k = 0; k < q.uv.length; k++) P.uv.push(q.uv[k]);
    for (const i of q.i) P.i.push(base + (swz ? 0 : 0) + i);
    if (swz) { // swizzle y<->z flips handedness: fix winding
      for (let k = P.i.length - q.i.length; k < P.i.length; k += 3) { const t = P.i[k + 1]; P.i[k + 1] = P.i[k + 2]; P.i[k + 2] = t; }
    }
  }
  function area(P) {
    let s = 0; const p = P.p;
    for (let k = 0; k < P.i.length; k += 3) {
      const a = P.i[k] * 3, b = P.i[k + 1] * 3, c = P.i[k + 2] * 3;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      s += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    }
    return s;
  }
  root.UYGEOM = { wall, box, basin, glazing, area, quad, part, rectMinus };
  if (typeof module !== 'undefined') module.exports = root.UYGEOM;
})(typeof window !== 'undefined' ? window : globalThis);
