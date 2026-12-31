/* 오빈 지도 — 오픈스트리트맵 자료(maps/*.json)를 우리 색으로 그림. 바탕은 캔버스, 가게 표시는 위에 얹은 SVG */
const OMAP = (() => {
  const R = Math.PI / 180, maps = {};
  /** 화면 단위(가로 전체 = 1000)로 바꾸는 식. u: 위도 1도의 크기, m: 단위 하나가 몇 미터 */
  const proj = m => { const [x0, y0, x1, y1] = m.bbox, k = Math.cos((y0 + y1) / 2 * R), s = 1000 / ((x1 - x0) * k); return { u: s, m: 111320 / s, w: 1000, h: (y1 - y0) * s, p: (g, t) => [(g - x0) * k * s, (y1 - t) * s] }; };
  const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };
  /** 같은 지역은 한 번만 받음 (여러 지도가 동시에 불러도 같은 자료를 함께 씀) */
  const load = name => maps[name] || (maps[name] = (async () => { const ix = await get('maps/index.json'), slug = (ix.find(r => r[0] === name) || ix.find(r => r[0] === '부산'))[1], m = await get(`maps/${slug}.json`); m.slug = slug; m.pr = proj(m); m.path = {}; return m; })().catch(e => { delete maps[name]; throw e; }));
  /** 가까이 볼 때만 쓰는 작은 길과 지하철역. 못 받아도 큰길만으로 그림 */
  const more = m => !m.v || m.r3 ? null : m.wait || (m.wait = get(`maps/${m.slug}.d.json`).then(d => { Object.assign(m, d); }, () => { m.r3 = []; }));
  function path(m, k) {
    if (m.path[k]) return m.path[k]; const P = new Path2D(), shut = 'wgs'.includes(k) || !m.v;
    for (const r of m[k] || []) { let X = 0, Y = 0; for (let i = 0; i < r.length; i += 2) { if (m.v) { X += r[i]; Y += r[i + 1]; } const [x, y] = m.v ? m.pr.p(X / 1e5, Y / 1e5) : m.pr.p(r[i], r[i + 1]); i ? P.lineTo(x, y) : P.moveTo(x, y); } if (shut && k !== 'rivers') P.closePath(); }
    return (m.path[k] = P);
  }
  let col = null; const dark = matchMedia('(prefers-color-scheme: dark)'), live = new Set(); dark.addEventListener('change', () => { col = null; live.forEach(f => f()); });
  function colors() {
    if (col) return col; const e = document.createElement('span'); e.style.display = 'none'; document.body.appendChild(e); col = {};
    for (const k of ['land', 'sea', 'grn', 'snd', 'rd1', 'rd2', 'rc', 'rl', 'bd', 'gu', 'stn']) { e.style.color = `var(--m-${k})`; col[k] = getComputedStyle(e).color; } e.remove(); return col;
  }
  const hit = (a, l) => l.some(b => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]);
  /** v = [왼쪽 x, 위 y, 1px이 몇 단위]. taken: 가게 이름표가 차지한 자리 — 동네·역 이름은 이 자리를 피함 */
  function paint(cv, m, v, W, H, taken = []) {
    const d = Math.min(devicePixelRatio || 1, 2), c = cv.getContext('2d'), C = colors(), [x, y, s] = v, mpp = s * m.pr.m; if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
    const base = () => c.setTransform(d, 0, 0, d, 0, 0), world = () => c.setTransform(d / s, 0, 0, d / s, -x * d / s, -y * d / s); base(); c.lineJoin = c.lineCap = 'round';
    const line = (k, w, color, dash) => { if (!m[k]) return; c.lineWidth = w * s; c.strokeStyle = color; c.setLineDash(dash ? dash.map(n => n * s) : []); c.stroke(path(m, k)); }, area = (k, color) => { c.fillStyle = color; c.fill(path(m, k), 'evenodd'); };
    if (!m.v) { c.fillStyle = C.sea; c.fillRect(0, 0, W, H); world(); area('land', C.land); line('here', 1, C.bd); line('rivers', 4, C.sea); }
    else {
      c.fillStyle = C.land; c.fillRect(0, 0, W, H); world(); area('g', C.grn); area('w', C.sea); if (mpp < 45) area('s', C.snd);
      const far = mpp > 70, w = (a, b, e) => mpp < 9 ? a : mpp < 24 ? b : e, cs = mpp < 24;
      if (mpp < 40) line('rl', mpp < 14 ? 1.4 : .9, C.rl);
      const R4 = mpp < 11 && w(3, 2, 1), R3 = mpp < 34 && w(5, 2.6, 1.4), R2 = !far && w(7, 4, 1.9), R1 = w(8, 4.6, far ? 1.1 : 2.2);
      if (cs) for (const [k, z] of [['r4', R4], ['r3', R3], ['r2', R2], ['r1', R1]]) if (z) line(k, z + 1.8, C.rc);
      if (R4) line('r4', R4, C.rd2); if (R3) line('r3', R3, cs ? C.rd2 : C.rc); if (R2) line('r2', R2, cs ? C.rd2 : C.rc); line('r1', R1, C.rd1);
      line('b6', 1, C.bd, [3, 4]); line('b4', 1.5, C.bd, [7, 4]); c.setLineDash([]);
    }
    base(); c.textAlign = 'center'; c.textBaseline = 'middle'; const used = [...taken], at = (g, t) => { const [a, b] = m.pr.p(g, t); return [(a - x) / s, (b - y) / s]; }, font = (w, z) => { c.font = `${w} ${z}px "Pretendard Variable",Pretendard,-apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif`; };
    const text = (t, a, b, color) => { c.lineWidth = 3.5; c.strokeStyle = C.land; c.strokeText(t, a, b); c.fillStyle = color; c.fillText(t, a, b); };
    font(700, W < 340 ? 11.5 : 13); for (const [t, g, l] of m.gus) { const [a, b] = at(g, l); if (a < 0 || b < 0 || a > W || b > H) continue; const w = c.measureText(t).width / 2 + 3; for (const [dx, dy] of [[0, 0], [0, 24], [0, -24], [w + 14, 0], [-w - 14, 0], [0, 44], [0, -44]]) { if (Math.hypot(dx, dy) * mpp > 1200) continue; const r = [a + dx - w, b + dy - 9, a + dx + w, b + dy + 9]; if (r[0] < 4 || r[2] > W - 4 || r[1] < 4 || r[3] > H - 4 || hit(r, used)) continue; used.push(r); text(t, a + dx, b + dy, C.gu); break; } }   // 1.2km 넘게 밀리면 옆 동네로 보이니 차라리 뺌
    if (m.st && mpp < 17) { font(600, 11.5); for (const [t, g, l] of m.st) { const [a, b] = at(g, l); if (a < 6 || b < 6 || a > W - 6 || b > H - 6 || hit([a - 4, b - 4, a + 4, b + 4], used)) continue; c.beginPath(); c.arc(a, b, 3.6, 0, 7); c.fillStyle = C.stn; c.fill(); c.lineWidth = 1.6; c.strokeStyle = C.land; c.stroke(); used.push([a - 5, b - 5, a + 5, b + 5]); const w = c.measureText(t).width; for (const [e, f] of [[8 + w / 2, 0], [-8 - w / 2, 0], [0, 13], [0, -13]]) { const r = [a + e - w / 2 - 1, b + f - 7, a + e + w / 2 + 1, b + f + 7]; if (r[0] < 2 || r[2] > W - 2 || hit(r, used)) continue; used.push(r); text(t, a + e, b + f, C.stn); break; } } }
  }
  /** 자료가 있는 범위(지역 둘레 30%) 밖은 보이지 않게 배율과 자리를 맞춤 */
  function clamp(m, v, W, H, min = 0) {
    const e = m.v ? .28 : .2, X0 = -m.pr.w * e, X1 = m.pr.w * (1 + e), Y0 = -m.pr.h * e, Y1 = m.pr.h * (1 + e), s = Math.max(min, Math.min(v[2], (X1 - X0) / W, (Y1 - Y0) / H)), k = (a, n, lo, hi) => Math.min(hi - n * s, Math.max(lo, a));
    return [k(v[0] + W * (v[2] - s) / 2, W, X0, X1), k(v[1] + H * (v[2] - s) / 2, H, Y0, Y1), s];
  }
  /** 여백 pad(위·오른쪽·아래·왼쪽)를 빼고 점들이 다 들어오는 자리. min: 가장 좁게 볼 때의 폭(m) */
  function fit(m, pts, W, H, pad, min) {
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), n = min / m.pr.m, s = Math.max(Math.max(x1 - x0, n) / (W - pad[1] - pad[3]), Math.max(y1 - y0, n * .5) / (H - pad[0] - pad[2]));
    return clamp(m, [(x0 + x1) / 2 - (pad[3] + (W - pad[1] - pad[3]) / 2) * s, (y0 + y1) / 2 - (pad[0] + (H - pad[0] - pad[2]) / 2) * s, s], W, H);
  }
  const osm = '<small class="osm"><a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a></small>';
  const html = (m, inner, link) => `<canvas class="mc" aria-hidden="true"></canvas><svg class="mp" role="group" aria-label="${m.full || m.name} 지도">${inner}</svg>${m.v ? link ? '<small class="osm">© OpenStreetMap</small>' : osm : ''}`;
  /** 움직이지 않는 지도: place(화면 좌표 함수, 폭, 높이) 가 표시를 놓고 피할 자리를 돌려줌 */
  function still(box, m, pts, pad, min, place) {
    const cv = box.querySelector('.mc'); const draw = () => { const W = box.clientWidth, H = box.clientHeight; if (!W || !cv.isConnected) return cv.isConnected || live.delete(draw); const v = fit(m, pts, W, H, typeof pad === 'number' ? [pad, pad, pad, pad] : pad, min), t = place(p => [(p[0] - v[0]) / v[2], (p[1] - v[1]) / v[2]], W, H); paint(cv, m, v, W, H, t); if (v[2] * m.pr.m < 34) more(m)?.then(draw); };
    live.add(draw); draw(); document.fonts?.ready.then(draw); new ResizeObserver(draw).observe(box);
  }
  return { load, more, paint, clamp, fit, html, still, hit, live };
})();
