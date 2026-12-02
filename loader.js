/* UYDESIGN PRO startup loader: real progress from named tasks; never traps the user.
   Tasks report via UYLOAD.done(name) / UYLOAD.fail(name) / UYLOAD.part(name, fraction). */
(function () {
  'use strict';
  const W = { logo: 1, three: 3, mods: 2, app: 2, lib: 1, scene: 6 };
  const st = {}; let finished = false, t0 = Date.now(), scene = /#pro$/.test(location.hash);
  const need = () => Object.keys(W).filter(k => k !== 'scene' || scene);
  const pct = () => { let a = 0, b = 0; for (const k of need()) { a += W[k] * Math.min(1, st[k] || 0); b += W[k]; } return b ? a / b : 1; };
  const $ = id => document.getElementById(id);
  const ERR = { qr: '3D kitapxanası júklenbedi — 3D bólimsiz dawam etiledi', uz: '3D kutubxona yuklanmadi — 3D qismsiz davom etiladi', ru: 'Библиотека 3D не загрузилась — продолжаем без 3D' };
  const lang = () => { try { return (JSON.parse(localStorage.getItem('uyDesignAI.v1') || '{}').lang) || 'qr'; } catch (e) { return 'qr'; } };
  function paint() {
    const p = Math.round(pct() * 100), f = $('ul-fill'), bd = $('ul-bead'), n = $('ul-pct');
    if (f) f.style.width = 'calc(' + p + '% - 4px)';
    if (bd) bd.style.left = p + '%';
    if (n) n.textContent = p + '%';
    const mg = $('ul-msg'); if (mg && st._err_three && !mg.textContent) mg.textContent = ERR[lang()] || ERR.qr;
    if (p >= 100) finish();
  }
  function finish(reason) {
    if (finished) return; finished = true;
    const el = $('uyl'); if (!el) return;
    const wait = Math.max(0, 1100 - (Date.now() - t0), st._err_three ? 2200 : 0);   // let the light sweep complete at least once
    setTimeout(() => { el.classList.add('out'); el.setAttribute('aria-busy', 'false'); setTimeout(() => el.remove(), 800); }, reason === 'skip' ? 0 : wait);
  }
  window.UYLOAD = {
    done(k) { st[k] = 1; paint(); }, fail(k) { st[k] = 1; st['_err_' + k] = 1; const m = $('ul-msg'); if (m && k === 'three') m.textContent = m.dataset.err || ''; paint(); },
    part(k, f) { st[k] = Math.max(st[k] || 0, Math.min(1, f)); paint(); }, scene(on) { scene = !!on; paint(); }, finish: () => finish('skip'), state: st, pct
  };
  document.addEventListener('DOMContentLoaded', () => {
    const sk = $('ul-skip'); if (sk) sk.onclick = () => finish('skip');
    setTimeout(() => { const s = $('ul-skip'); if (s && !finished) s.classList.add('on'); }, 6000);   // escape hatch
    setTimeout(() => finish('timeout'), 20000);                                                         // hard timeout
    paint();
  });
  window.addEventListener('hashchange', () => { if (!/#pro$/.test(location.hash) && !finished) { scene = false; paint(); } });
})();
