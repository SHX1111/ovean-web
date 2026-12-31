/* 오빈 웹 — 로그인 없이 둘러보기. 운영 서버의 공개 함수(RPC)만 읽고, 코스는 이 브라우저에만 저장해요. */
{
const C = window.OVEAN || {}, main = document.getElementById('main'), dlg = document.getElementById('sheet');
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = v => v == null ? '-' : Number(v).toFixed(2), won = v => Number(v).toLocaleString('ko-KR') + '원', uniq = a => [...new Set(a)];
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('ovean.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('ovean.' + k, JSON.stringify(v)); } catch {} } };

/* ───── 서버 ───── */
let snap = null, preview = false;
const keyOf = (fn, a) => fn + '|' + JSON.stringify(Object.fromEntries(Object.entries(a).sort()));
async function loadSnap() {   // 미리보기에서만 있는 예시 데이터
  if (snap) return true;
  try { const r = await fetch('snapshot.json'); if (!r.ok) return false; snap = await r.json(); preview = true; $('#preview').hidden = false; document.documentElement.style.setProperty('--pv', $('#preview').offsetHeight + 'px'); return true; } catch { return false; }
}
function fromSnap(fn, a) {
  const hit = snap[keyOf(fn, a)]; if (hit !== undefined) return hit;
  const all = snap['list_places|{}'] || [];
  if (fn === 'search_places') { const q = (a.p_q || '').trim(); return all.filter(p => [p.name, p.gu, p.dong, ...(p.tags || []), ...(p.signature || [])].join(' ').includes(q)).slice(0, a.p_limit || 40); }
  if (fn === 'list_places') return all.filter(p => !a.p_sido || p.sido === a.p_sido);
  if (fn === 'list_feed') { const m = new Map(); Object.entries(snap).forEach(([k, v]) => k.startsWith('list_reviews|') && v.forEach(r => m.set(r.id, r))); return [...m.values()].filter(r => r.body && !/^새계정/.test(r.author?.nickname)).sort((x, y) => y.created_at.localeCompare(x.created_at)).slice(a.p_offset, a.p_offset + a.p_limit); }
  if (fn === 'list_reviews') return []; if (fn === 'get_place') return null;
  throw new Error('미리보기에 없는 데이터예요.');
}
const cache = new Map();
function rpc(fn, a = {}) {
  const k = keyOf(fn, a), c = cache.get(k); if (c && Date.now() - c.t < 18e4) return c.run;   // 3분 동안은 다시 묻지 않음
  const run = (async () => {
    if (!preview && C.url && C.key) {
      try {
        const r = await fetch(`${C.url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: C.key, Authorization: 'Bearer ' + C.key, 'Content-Type': 'application/json' }, body: JSON.stringify(a), signal: AbortSignal.timeout?.(15000) });
        if (!r.ok) throw new Error('서버 응답 ' + r.status);
        return await r.json();
      } catch (e) { if (!(await loadSnap())) throw e; }
    } else if (!(await loadSnap())) throw new Error('서버 주소가 없어요.');
    return fromSnap(fn, a);
  })();
  cache.set(k, { run, t: Date.now() }); run.catch(() => cache.delete(k)); return run;
}
const file = (bucket, path, thumb) => path.startsWith('http') ? path : `${C.url}/storage/v1/object/public/${bucket}/${(thumb ? path.replace(/\.jpg$/, '.t.jpg') : path).split('/').map(encodeURIComponent).join('/')}`;

/* ───── 그림: 빵 종류는 스캔한 빵, 가게는 그 가게 사진 ───── */
const ic = (n, c = '') => { const d = IC[n]; return d ? `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true" fill="${d[0] ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="${d[0] ? 0 : 1.9}" stroke-linecap="round" stroke-linejoin="round">${d[1].map(p => `<path d="${p}"/>`).join('')}</svg>` : ''; };
const TONE = ['F6F2EB,E5DCCF', 'F3F1ED,DDD8D0', 'F5F0E7,E2D6C3', 'F0F0EB,D9DAD1', 'F6EFEA,E4D5CB', 'F2F1F0,DBD9D7', 'F6F1E5,E5D9C0', 'F1EDEA,DBD2CD'].map(s => s.split(','));
const jhash = s => { let h = 0; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; return Math.abs(h); };   // 자바 hashCode
function cv(art, seed) {
  const [a, b] = TONE[jhash(seed) % 8];
  return `<span class="cv" style="--a:#${a};--b:#${b}"><img src="img/bread/${art}.webp" alt="" loading="lazy" width="560" height="560"></span>`;
}
/** 가게 사진: 매장 사진이 먼저, 없으면 방문을 인증한 분이 올린 사진. 빵 그림은 쓰지 않음 */
const pics = p => [...(p.photos || []).map(x => ({ b: 'place-photos', x, c: p.photo_credit ? '사진 ' + p.photo_credit : '' })), ...(p.visitor_photos || []).map(v => ({ b: 'review-photos', x: v.p, c: '사진 ' + (v.by || '방문자') }))];
const SUF = /^(.{2,}?)(베이커리가든|베이커리카페|베이커리|파티세리|과자점|레시피|제과점|제과|브레드|블랑제리|불랑주리|카페)$/;
/** 간판처럼 줄 나누기: 지점 이름은 빼고, 긴 이름은 뜻이 나뉘는 곳에서 */
function sign(name) {
  const w = (name || '').replace(/\s*\S*(점|본점)$/, m => m.trim().length < name.length ? '' : m).trim().split(/\s+/).filter((x, i, w) => !i || !SUF.test(w[0])), l = [];
  w.forEach(x => { const m = x.match(SUF); if (m && x.length > 4) l.push(m[1], m[2]); else if (x.length > 6) l.push(x.slice(0, Math.ceil(x.length / 2)), x.slice(Math.ceil(x.length / 2))); else if (l.length && (l.at(-1) + x).length <= 4) l[l.length - 1] += ' ' + x; else l.push(x); });
  return l.slice(0, 3);
}
const short = n => { const t = (n || '').replace(/\s+\S*점$/, ''); return t.length > 7 ? sign(n)[0] : t; };   // 지도에 쓰는 짧은 이름
const INK = ['EFE9DF,5B4630', 'E6EBE4,34523F', 'E7EBF1,2B4468', 'F1E6E1,7A3B2A', 'ECE8EE,4F4266', 'F2ECD9,6B5418', 'E4ECEC,27535A', 'EEE9E6,4A3F3A'].map(x => x.split(','));
const plate = (p, o = {}) => { const [a, c] = INK[jhash(p.id || p.name) % 8], l = sign(p.name); return `<span class="cv nm" style="--a:#${a};--c:#${c};--n:${Math.max(2, ...l.map(x => x.length))};--l:${l.length}" ${o.big ? '' : 'aria-hidden="true"'}><b>${l.map(esc).join('<br>')}</b></span>`; };
const pcv = (p, o = {}) => { const h = (o.pic ? [o.pic] : pics(p))[0]; if (!h) return plate(p, o); const [a] = INK[jhash(p.id || p.name) % 8]; return `<span class="cv" style="--a:#${a};--b:#${a}"><img class="ph" src="${esc(file(h.b, h.x, !o.big))}" alt="${o.big ? esc(p.name) + ' 사진' : ''}" loading="${o.eager ? 'eager' : 'lazy'}" data-full="${o.big ? '' : esc(file(h.b, h.x))}">${o.credit && h.c ? `<small class="cr">${esc(h.c)}</small>` : ''}</span>`; };
document.addEventListener('error', e => { const t = e.target; if (!t.dataset || t.dataset.full === undefined) return; if (t.dataset.full) { t.src = t.dataset.full; t.dataset.full = ''; } else t.remove(); }, true);   // 작은 사진이 없으면 원본, 원본도 없으면 바탕만
const STAR = IC.StarFill[1].map(d => `<path d="${d}" fill="currentColor"/>`).join('');
const stars = v => `<span class="st" role="img" aria-label="5점 만점에 ${fmt(v)}점">${[0, 1, 2, 3, 4].map(i => { const f = Math.max(0, Math.min(1, (v || 0) - i)); return `<svg viewBox="0 0 24 24"><g class="o">${STAR}</g>${f > 0 ? `<svg width="${24 * f}" height="24" viewBox="0 0 ${24 * f} 24">${STAR}</svg>` : ''}</svg>`; }).join('')}</span>`;
const AV = ['#E9DCCB', '#DCE6EF', '#E5E9DA', '#F0DEDA', '#E3DEF0', '#DDEDE7'];
const avatar = a => `<span class="av" style="background:${AV[jhash(a.nickname || '빵') % 6]}">${a.avatar_url && !preview ? `<img src="${esc(file('avatars', a.avatar_url))}" alt="">` : esc((a.nickname || '빵')[0])}</span>`;

/* ───── 설정·공통 데이터 ───── */
let PL = new Map();   // 가게 번호 → 가게 (메뉴·리뷰 줄에서 가게 사진을 찾을 때)
let boot = null, region = store.get('region', '부산');
async function base() {
  if (!boot) { boot = await rpc('app_bootstrap'); const rs = boot?.config?.service?.regions || ['부산']; if (!rs.includes(region)) region = rs[0]; }
  const [places, ranked] = await Promise.all([rpc('list_places', { p_sido: region }), rpc('ranking', { p_category: 'bakery', p_sido: region, p_limit: 100 })]);
  (places || []).forEach(x => PL.set(x.id, x)); return { places: places || [], ranked: ranked || [] };
}
const regions = () => boot?.config?.service?.regions || ['부산'], cats = () => boot?.config?.service?.categories || ['bakery'];
const biz = () => boot?.config?.business_info || {}, mail = () => biz().email || boot?.config?.contact_email || 'help@ovean.kr';
const area = p => [p.gu, p.dong].filter(Boolean).join(' '), catName = c => c === 'cafe' ? '카페' : '빵집';
const appHref = () => C.play ? `href="${esc(C.play)}" rel="noopener"` : 'href="#about-app"';
const appBtn = () => C.play ? `<a class="btn dark" ${appHref()}>${ic('Download')}Google Play에서 받기</a>` : C.tester ? `<a class="btn dark" href="${esc(C.tester)}" target="_blank" rel="noopener">안드로이드 테스트 신청</a>` : '';
const yearOf = p => (/^\d{4}/.exec(p.since || '') || /^\d{4}/.exec(p.opened_on || '') || [])[0], since = p => +(yearOf(p) || 9999);
/** 창업 연도가 확인된 곳은 "1983년 창업", 아니면 이 매장 영업신고 연도로 "2019년부터" */
const sinceT = p => /^\d{4}년대/.test(p.since || '') ? p.since + ' 창업' : /^\d{4}/.test(p.since || '') ? p.since.slice(0, 4) + '년 창업' : p.opened_on ? p.opened_on.slice(0, 4) + '년부터' : '';
const dateT = s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? `${m[1]}년 ${+m[2]}월 ${+m[3]}일` : /^\d{4}$/.test(s) ? s + '년' : s || ''; };
const scored = l => l.some(p => p.score != null);
const DOW = '일월화수목금토';
/** 오늘 영업 (한국 시간 기준) → [상태, 글] */
function open(p) {
  const h = p.hours || {}, k = new Date(Date.now() + 9 * 36e5), d = k.getUTCDay(), n = k.getUTCHours() * 60 + k.getUTCMinutes(), t = s => { const m = /^(\d{1,2}):(\d{2})/.exec(s || ''); return m ? Math.min(1440, m[1] * 60 + +m[2]) : null; };
  if (p.status === 'closed') return ['off', '폐업한 가게예요']; const td = onDay(h, d); if (!td) return ['off', '오늘 휴무'];
  const [ho, hc] = td, o = t(ho), c = t(hc); if (c == null) return ['', '영업시간 확인 필요'];
  const on = o != null && c <= o ? n >= o || n < c : (o == null || n >= o) && n < c;
  return on ? ['op', `영업 중 · ${hc}에 닫아요`] : o != null && n < o ? ['', `영업 전 · ${ho}에 열어요`] : ['', '영업 종료'];
}
/** 그 요일의 [여는 시간, 닫는 시간]. 쉬는 날이면 null */
function onDay(h, d) { if ((h.off || []).includes(d)) return null; const x = h.d && h.d[d]; return Array.isArray(x) && x.length === 2 ? x : [h.o, h.c]; }
/** 요일별 영업시간을 시간이 같은 요일끼리: [["월–목", "10:00 – 20:00"], ["금–일", "10:00 – 21:00"]] */
function week(h) {
  if (!h.o && !h.c) return []; const W = [1, 2, 3, 4, 5, 6, 0], v = W.map(d => { const x = onDay(h, d); return x ? `${x[0] || '?'} – ${x[1] || '?'}` : '휴무'; });
  if (v.every(x => x === v[0])) return [['매일', v[0]]]; const m = new Map(); v.forEach((x, i) => { if (!m.has(x)) m.set(x, []); m.get(x).push(i); });
  return [...m].map(([t, ix]) => { const r = []; ix.forEach(i => { const l = r[r.length - 1]; if (l && l[l.length - 1] === i - 1) l.push(i); else r.push([i]); });
    return [r.map(l => { const a = DOW[W[l[0]]], b = DOW[W[l[l.length - 1]]]; return l.length === 1 ? a : l.length === 2 ? a + ', ' + b : a + '–' + b; }).join(', '), t]; }).sort((a, b) => (a[1] === '휴무') - (b[1] === '휴무'));
}

/* ───── 조각 ───── */
const wrap = h => `<div class="wrap">${h}</div>`;
const sk = (n = 4, h = 120) => `<div style="display:grid;gap:16px;margin-top:28px" aria-label="불러오는 중">${`<div class="sk" style="height:${h}px"></div>`.repeat(n)}</div>`;
const err = m => `<div class="empty wrap"><b>불러오지 못했어요</b>${esc(m || '인터넷 연결을 확인해 주세요.')}<br><button class="btn s" data-a="retry">다시 시도</button></div>`;
const head = (t, s, more) => `<div class="sec-h"><div><h2>${t}</h2>${s ? `<p>${s}</p>` : ''}</div>${more || ''}</div>`;
const more = (href, t = '모두 보기') => `<a class="lnk" href="${href}">${t}${ic('ChevronRight')}</a>`;
const page = (t, s = '') => `<div class="pg-h"><h1>${t}</h1>${s ? `<p>${s}</p>` : ''}</div>`;
const row = (p, n, at = '') => { const sg = p.signature || [], has = p.score != null; return `<a class="row" href="#place-${esc(p.id)}"${at}>${n ? `<span class="n${n < 4 ? ' hi' : ''}">${n}</span>` : ''}${pcv(p)}<span class="x"><b>${esc(p.name)}</b><small>${esc(area(p))}${has ? (sg[0] ? ' · ' + esc(sg[0]) : '') : (sinceT(p) ? ' · ' + sinceT(p) : '')}</small>${has || p.partner || sg.length ? `<span class="m">${has ? `<span class="sc">${ic('StarFill')}${fmt(p.score)}</span>리뷰 ${p.n_reviews || 0}` : sg.length ? `<span class="sgs">${sg.slice(0, 3).map(esc).join(' · ')}</span>` : ''}${p.partner ? '<span class="tag c">공식</span>' : ''}</span>` : ''}</span></a>`; };
const itemRow = (x, n, inPlace) => { const b = `${n ? `<span class="n${n < 4 ? ' hi' : ''}">${n}</span>` : ''}${inPlace ? '' : pcv(PL.get(x.place_id) || { id: x.place_id, name: x.place_name })}<span class="x"><b>${esc(x.name)}</b><small>${[inPlace ? '' : esc(x.place_name), esc(x.kind || ''), x.price ? won(x.price) : ''].filter(Boolean).join(' · ')}</small>${x.score != null ? `<span class="m"><span class="sc">${ic('StarFill')}${fmt(x.score)}</span>평가 ${x.n || 0}</span>` : x.n ? `<span class="m">평가 ${x.n}</span>` : ''}</span>`; return inPlace ? `<div class="row">${b}</div>` : `<a class="row" href="#place-${esc(x.place_id)}">${b}</a>`; };
const rankRow = (p, n) => `<a class="rl${n ? '' : ' nr'}" href="#place-${esc(p.id)}">${n ? `<i class="${n < 4 ? 'hi' : ''}">${n}</i>` : ''}${pcv(p)}<div><h3>${esc(p.name)}</h3><p class="a">${esc(area(p))}${p.score == null && sinceT(p) ? ' · ' + sinceT(p) : ''}${p.partner ? ' · 공식 입점' : ''}</p>${p.description ? `<p class="d">${esc(p.description)}</p>` : ''}${p.signature?.length ? `<p class="g">${p.signature.slice(0, 4).map(s => `<span class="tag">${esc(s)}</span>`).join('')}</p>` : ''}</div><div class="v">${p.score != null ? `<span class="sc">${fmt(p.score)}</span>${stars(p.score)}<small>리뷰 ${p.n_reviews || 0}</small>` : p.hours?.c ? `<small class="${open(p)[0]}">${open(p)[1].replace(/ · (.*)$/, '<em> · </em><span>$1</span>')}</small>` : ''}</div></a>`;
const chip = (on, act, t, v = '') => `<button class="chip" aria-pressed="${on}" data-a="${act}" data-v="${esc(v)}">${t}</button>`;
const SUBS = [['taste', '맛'], ['service', '서비스'], ['ambience', '분위기'], ['value', '가성비'], ['drink', '음료']];
/** 평가 한 건: showPlace 면 가게를 앞에(리뷰 모음), 아니면 쓴 사람을 앞에(가게 화면) */
function post(r, showPlace, P) {
  const a = r.author || {}, d = (r.visited_on || r.created_at || '').slice(0, 10).split('-').map(Number), subs = SUBS.filter(([k]) => r.sub?.[k] != null).map(([k, l]) => `${l} ${Number(r.sub[k]).toFixed(1)}`).join(' · ');
  const ph = !preview && r.photos?.length ? r.photos : [], mn = r.menus || [], p = P?.get(r.place_id) || (showPlace ? PL.get(r.place_id) || { id: r.place_id, name: r.place_name } : null);
  const pics = ph.length ? `<div class="phs">${ph.slice(0, 4).map((x, i) => `<button data-a="photo" data-v="${esc(file('review-photos', x))}" aria-label="사진 크게 보기"><img src="${esc(file('review-photos', x, true))}" data-full="${esc(file('review-photos', x))}" alt="" loading="lazy">${i === 3 && ph.length > 4 ? `<em>+${ph.length - 4}</em>` : ''}</button>`).join('')}</div>` : '';
  const who = `<div class="who">${avatar(a)}<span><b>${esc(a.nickname || '빵순례자')}</b> · 리뷰 ${a.review_count || 0}</span>${r.expert || a.expert ? `<span class="tag e">${ic('BadgeCheck')}${esc(a.expert?.title || '전문가')}</span>` : ''}${r.helpful_count ? `<span class="hl">${ic('ThumbsUp')}${r.helpful_count}</span>` : ''}</div>`;
  return `<article class="post">${showPlace ? `<a class="pl" href="#place-${esc(r.place_id)}">${pcv(p)}<span><b>${esc(r.place_name)}</b><small>${esc(p?.gu ? area(p) : '')}</small></span></a>` : who}
  <div class="ps">${stars(r.score)}<span class="sc">${Number(r.score).toFixed(1)}</span>${d.length === 3 && d[0] ? `<span>${d[0] === new Date().getFullYear() ? '' : d[0] + '년 '}${d[1]}월 ${d[2]}일 방문</span>` : ''}${r.verified ? `<span class="tag k">${ic('Check')}방문 인증</span>` : ''}</div>
  ${r.title || r.body ? `<p class="bd cl" data-a="unfold">${r.title ? `<b>${esc(r.title)}</b>\n` : ''}${esc(r.body || '')}</p>` : ''}${pics}
  ${mn.length ? `<div class="mns">${mn.map(x => `<span class="tag">${esc(x.name)} <span class="sc">${Number(x.score || 0).toFixed(1)}</span></span>`).join('')}</div>` : ''}${subs && !showPlace ? `<p class="sub">참고 · ${subs}</p>` : ''}
  ${r.reply?.body ? `<div class="rep"><b>사장님 답글</b>${esc(r.reply.body)}</div>` : ''}${showPlace ? who : ''}</article>`;
}

/* ───── 코스 ───── */
const R = Math.PI / 180, MAXS = 12;
const dist = (a, b) => { const h = Math.sin((b.lat - a.lat) * R / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin((b.lng - a.lng) * R / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(h)); };
const leg = (a, b) => { const m = dist(a, b) * 1.3, w = m <= 1800; return { m: Math.round(m), w, t: Math.max(1, Math.round(w ? m / 70 : 8 + m / 300)) }; };   // 길은 직선의 1.3배로 어림
const legs = ps => ps.slice(1).map((p, i) => leg(ps[i], p)), total = ps => ps.slice(1).reduce((s, p, i) => s + dist(ps[i], p), 0);
const km = m => m < 1000 ? Math.round(m / 10) * 10 + 'm' : (m / 1000).toFixed(1) + 'km', tm = t => t < 60 ? t + '분' : Math.floor(t / 60) + '시간' + (t % 60 ? ` ${t % 60}분` : '');
const sumT = ps => { const l = legs(ps); return `${ps.length}곳 · ${km(l.reduce((s, x) => s + x.m, 0))} · 약 ${tm(l.reduce((s, x) => s + x.t, 0))}`; };
function optimize(ps, keep = true) {
  const n = ps.length; if (n < 3) return ps; const d = ps.map(a => ps.map(b => dist(a, b))); let best = null, bl = Infinity;
  for (const s of keep ? [0] : ps.keys()) {
    if (n <= 8) { const used = Array(n).fill(false), cur = [s]; used[s] = true;
      (function go(len) { if (len >= bl) return; if (cur.length === n) { bl = len; best = [...cur]; return; } for (let j = 0; j < n; j++) if (!used[j]) { used[j] = true; const l = d[cur.at(-1)][j]; cur.push(j); go(len + l); cur.pop(); used[j] = false; } })(0);
    } else { const left = new Set(ps.keys()), o = [s]; left.delete(s); while (left.size) { let j = -1; left.forEach(x => { if (j < 0 || d[o.at(-1)][x] < d[o.at(-1)][j]) j = x; }); o.push(j); left.delete(j); }
      for (let ok = true; ok;) { ok = false; for (let i = 1; i < n - 1; i++) for (let k = i + 1; k < n; k++) { const e = k + 1 < n, a = d[o[i - 1]][o[i]] + (e ? d[o[k]][o[k + 1]] : 0), b = d[o[i - 1]][o[k]] + (e ? d[o[i]][o[k + 1]] : 0); if (b < a - .5) { o.splice(i, k - i + 1, ...o.slice(i, k + 1).reverse()); ok = true; } } }
      const l = total(o.map(i => ps[i])); if (l < bl) { bl = l; best = o; } }
  }
  return best.map(i => ps[i]);
}
function suggest(places, max = 4) {
  const pool = places.filter(p => p.lat && p.status === 'active').sort((a, b) => (b.score || 0) - (a.score || 0)).slice(0, 120), used = new Set(), res = [];
  for (const s of pool) { if (res.length >= max) break; if (used.has(s.id)) continue;
    const near = pool.filter(p => p !== s && !used.has(p.id) && dist(s, p) < 3200).sort((a, b) => dist(s, a) - dist(s, b)).slice(0, 3); if (!near.length) continue;
    const o = optimize([s, ...near], false), g = uniq(o.map(p => p.gu)); res.push({ name: g.length === 1 ? g[0] + ' 빵 산책' : g.slice(0, 2).join('·') + ' 빵 코스', ps: o }); o.forEach(p => used.add(p.id)); }
  return res;
}
const kakao = ps => { const l = ps.slice(0, 7); return `https://map.kakao.com/link/by/${legs(l).every(x => x.w) ? 'walk' : 'car'}/` + l.map(p => encodeURIComponent(p.name.replace(/[,/]/g, ' ')) + `,${p.lat},${p.lng}`).join('/'); };
const kTo = p => p.lat ? `https://map.kakao.com/link/to/${encodeURIComponent(p.name.replace(/[,/]/g, ' '))},${p.lat},${p.lng}` : `https://map.kakao.com/link/search/${encodeURIComponent(p.name)}`;
const mine = { all: () => store.get('courses', []), get: id => mine.all().find(c => c.id === id), put(c) { c = { ...c, id: c.id || Math.random().toString(36).slice(2, 10), name: (c.name || '').trim().slice(0, 30) || '나의 빵 코스', t: Date.now() }; store.set('courses', [c, ...mine.all().filter(x => x.id !== c.id)]); return c; }, del: id => store.set('courses', mine.all().filter(c => c.id !== id)) };
const cHref = s => `#course-${s.ps.map(p => p.id).join(',')}~${encodeURIComponent(s.name)}`;
const cCard = s => `<a class="cc" href="${cHref(s)}"><span class="rm" data-route="${esc(s.ps.map(p => p.id).join(','))}"></span><b>${esc(s.name)}</b><span class="d">${sumT(s.ps)}</span><p>${s.ps.map(p => esc(p.name)).join(' → ')}</p></a>`;
const drawRoutes = places => $$('[data-route]').forEach(b => { const ps = b.dataset.route.split(',').map(i => places.find(p => p.id === i)).filter(Boolean); routeMap(b, ps).catch(() => {}); });

/* ───── 지도 (그리는 부분은 map.js) ───── */
async function routeMap(box, ps) {
  const m = await OMAP.load(ps[0]?.sido || region), l = legs(ps), q = ps.map(p => m.pr.p(p.lng, p.lat)); if (!box.isConnected) return;
  box.innerHTML = OMAP.html(m, l.map(x => `<path class="rt${x.w ? '' : ' far'}"/>`).join('') + q.map((_, i) => `<g class="num"><circle r="13"/><text y="4.6">${i + 1}</text></g>`).join(''), box.closest('a')); const rt = $$('.rt', box), nu = $$('.num', box);
  OMAP.still(box, m, q.length ? q : [[0, 0], [m.pr.w, m.pr.h]], 40, 1500, at => { const z = q.map(at); rt.forEach((e, i) => e.setAttribute('d', `M${z[i]}L${z[i + 1]}`)); nu.forEach((e, i) => e.setAttribute('transform', `translate(${z[i]})`)); return z.map(([x, y]) => [x - 15, y - 15, x + 15, y + 15]); });
}

/* ───── 화면들 ───── */
const KIND = [['소금빵', 'saltbread'], ['크루아상', 'croissant'], ['바게트', 'baguette'], ['식빵', 'loaf'], ['단팥빵', 'bun'], ['케이크', 'cake'], ['크림빵·슈', 'puff', '슈·크림빵'], ['마들렌·휘낭시에', 'madeleine', '구움과자'], ['타르트·파이', 'tart', '타르트·파이'], ['캄파뉴·식사빵', 'campagne', '식사빵'], ['베이글', 'bagel'], ['쿠키·구움과자', 'cookie', '쿠키']];
const has = (t, k) => k.split('·').some(w => (t || '').includes(w)), hit = (p, k) => (p.signature || []).filter(s => has(s, k)), any = (p, k) => hit(p, k).length || (p.tags || []).some(t => has(t, k)) || has(p.description, k);   // 대표 메뉴·소개에 그 빵이 있는 가게
let feed = { list: [], end: false };
const guCount = l => { const c = new Map(); l.forEach(p => p.gu && c.set(p.gu, (c.get(p.gu) || 0) + 1)); return [...c].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko')); };
const V = {
  async home(el, live) {
    el.innerHTML = wrap(`<section class="hero"><div><h1>부산 빵집,<br>다녀온 사람만<br>평가해요</h1><p class="hero-p">영수증이나 매장 코드로 방문을 인증한 별점으로 순위를 매겨요.</p>
      <form class="find" data-find role="search"><input type="search" name="q" placeholder="빵집, 빵 이름, 동네" aria-label="빵집 검색" autocomplete="off" enterkeyhint="search"><button aria-label="검색">${ic('Search')}</button></form><p class="quick" id="qk">&nbsp;</p></div>
      <div class="podium" id="pdm"><div class="sk pd"></div><div class="sk" style="height:200px"></div><div class="sk" style="height:200px"></div></div></section><div id="b">${sk(3, 160)}</div>`);
    const { places, ranked } = await base(); const f = feed.list.length ? feed.list : await rpc('list_feed', { p_kind: 'latest', p_offset: 0, p_limit: 18, p_sido: region }).catch(() => []); if (!live()) return;
    if (!feed.list.length) feed = { list: f, end: f.length < 18 };
    const P = new Map(places.map(p => [p.id, p])), top = ranked.length >= 3 ? ranked : scored(places) ? places : [...places].sort((a, b) => since(a) - since(b)), sg = suggest(places, 3), gc = guCount(places), isR = ranked.length >= 3;
    const fresh = !scored(places), kd = fresh ? KIND.filter(([k]) => places.some(p => any(p, k))) : KIND, wc = new Map(); places.forEach(p => (p.signature || []).forEach(w => wc.set(w, (wc.get(w) || 0) + 1)));
    $('#qk').innerHTML = `바로 찾기 ${[...[...wc].sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]), ...gc.slice(0, 2).map(g => g[0])].map(w => `<a href="#search~${encodeURIComponent(w)}">${esc(w)}</a>`).join('')}`;
    $('#pdm').innerHTML = top.slice(0, 3).map((p, i) => `<a class="pd" href="#place-${esc(p.id)}">${pcv(p, { eager: 1, big: 1 })}<span class="pd-b">${isR ? `<i>${i + 1}</i>` : ''}<span><b>${esc(p.name)}</b><small>${p.score != null ? `<span class="sc">${fmt(p.score)}</span>리뷰 ${p.n_reviews || 0} · ` : sinceT(p) ? sinceT(p) + ' · ' : ''}${esc(p.gu)}</small></span></span></a>`).join('');
    const rest = top.slice(3, 11), h = Math.ceil(rest.length / 2);
    $('#b').innerHTML = `${rest.length ? `<section class="sec">${head(isR ? `${esc(region)} 빵집 랭킹` : `${esc(region)} 빵집`, isR ? '' : '인증 평가가 5건 모인 곳부터 순위에 올라요', more('#rank', isR ? '전체 순위' : `${places.length}곳 모두 보기`))}<div class="two-l"><div>${rest.slice(0, h).map((p, i) => row(p, isR && i + 4)).join('')}</div><div>${rest.slice(h).map((p, i) => row(p, isR && i + 4 + h)).join('')}</div></div></section>` : ''}
      <section class="sec">${head('빵 종류로 찾기', fresh ? '그 빵으로 알려진 가게를 모았어요' : '종류마다 어느 집이 잘하는지 볼 수 있어요')}<nav class="kinds${kd.length < 9 ? ' k8' : ''}" aria-label="빵 종류">${kd.map(([k, a, t]) => `<a href="#rank-menu~${encodeURIComponent(k)}">${cv(a, k)}${t || k}</a>`).join('')}</nav></section>
      <section class="sec">${head('지도에서 보기')}<div class="mapt"><a class="mini" id="mini" href="#map" aria-label="지도 열기"></a><div class="gus-l"><h3>동네별 빵집</h3>${gc.slice(0, 6).map(([g, n]) => `<a href="#rank~${encodeURIComponent(g)}">${esc(g)}<span>${n}곳</span></a>`).join('')}<a class="btn dark" href="#map" style="border:0">지도 열기</a></div></div></section>
      ${sg.length ? `<section class="sec">${head('빵지순례 코스', '가까운 빵집끼리 묶었어요. 순서와 가게는 바꿀 수 있어요', more('#courses', '코스 짜기'))}<div class="ccs">${sg.map(cCard).join('')}</div></section>` : ''}
      ${feed.list.length ? `<section class="sec">${head('새로 올라온 리뷰', '', more('#reviews'))}<div class="posts">${feed.list.filter(r => r.body).slice(0, 6).map(r => post(r, true, P)).join('')}</div></section>` : ''}
      <section class="sec">${head('점수는 이렇게 매겨요', '', more('#about', '자세히'))}<div class="why"><div><h3>인증한 방문만</h3><p>영수증이나 계산대의 매장 코드로 다녀온 걸 확인한 평가만 점수에 들어가요.</p></div><div><h3>종합 별점으로만</h3><p>매장 점수와 순위는 종합 별점으로 정해요. 맛·서비스 같은 부문별 별점은 참고로 보여 드려요.</p></div><div><h3>성실한 평가를 더 크게</h3><p>여러 가게를 꾸준히 평가한 분과 전문가의 점수를 더 크게 반영해요.</p></div></div></section>
      <section class="sec duo"><div><div class="t"><h2>빵집을 운영하신다면</h2><p>가게를 등록하면 갓 나온 빵과 품절 소식을 올리고, 메뉴를 고치고, 리뷰에 답할 수 있어요. 무료예요.</p><a class="btn" href="#about-owner">입점 안내</a></div></div>
        <div><div class="t">${C.play || !C.tester ? '<h2>평가는 앱에서 남겨요</h2><p>안드로이드 앱에서 방문을 인증하고 별점을 남길 수 있어요.</p><a class="btn" href="#about-app">앱 받기</a>' : `<h2>첫 평가를 남겨 주세요</h2><p>출시 전에 안드로이드 앱을 먼저 써 볼 분을 찾아요. 다녀온 빵집을 가장 먼저 평가할 수 있어요.</p>${appBtn()}`}</div><img class="q" src="qr.svg" alt="ovean.kr QR 코드" width="112" height="112"></div></section>`;
    drawRoutes(places); miniMap($('#mini'), places.filter(p => p.lat)).catch(e => console.warn(e));
  },
  async rank(el, live, arg) {
    const menu = arg.startsWith('-menu'), v = decodeURIComponent(arg.split('~')[1] || ''); if (menu) rk.kind = v; else rk.gu = v;
    el.innerHTML = wrap(`<div class="pg">${page(menu ? '메뉴 랭킹' : `${esc(region)} ${catName(rk.cat)} 랭킹`)}<nav class="ut" aria-label="랭킹 종류"><a href="#rank"${menu ? '' : ' aria-current="page"'}>매장</a><a href="#rank-menu"${menu ? ' aria-current="page"' : ''}>메뉴</a></nav><div class="split"><aside class="flt" id="fl"></aside><div id="b">${sk(4, 142)}</div></div></div>`);
    const { places, ranked } = await base(); if (!live()) return; const fb = (act, val, t, n, on, dis) => `<button data-a="${act}" data-v="${esc(val)}" aria-pressed="${on}"${dis ? ' disabled' : ''}>${esc(t)}${n != null ? `<span>${n}</span>` : ''}</button>`;
    if (menu) {
      const list = await rpc('ranking_items', { p_cat: rk.mc, p_sido: region, p_limit: 100 }); if (!live()) return; const c = new Map(); list.forEach(x => x.kind && c.set(x.kind, (c.get(x.kind) || 0) + 1)); if (rk.kind && !c.has(rk.kind)) c.set(rk.kind, 0); const l = list.filter(x => !rk.kind || x.kind === rk.kind);
      if (!list.length && rk.mc === 'bread') return menuFresh(places, fb);
      $('#fl').innerHTML = `<div><h2>분야</h2>${fb('mc', 'bread', '빵·디저트', null, rk.mc === 'bread')}${fb('mc', 'coffee', '커피·음료', null, rk.mc === 'coffee')}</div><div><h2>종류</h2>${fb('kind', '', '전체', list.length, !rk.kind)}${[...c].sort((a, b) => b[1] - a[1]).map(([k, n]) => fb('kind', k, k, n, rk.kind === k)).join('')}</div>`;
      $('#b').innerHTML = `${l.map((x, i) => itemRow(x, i + 1)).join('') || `<p class="empty"><b>아직 순위가 없어요</b>${esc(rk.kind || '이 분야')} 평가가 더 모이면 열려요.</p>`}<p class="hint">메뉴 점수는 전문가 70, 일반 30으로 합쳐요. <a href="#about">점수 기준</a></p>`; return;
    }
    const inC = places.filter(p => p.category === rk.cat), src = rk.cat === 'bakery' ? ranked : await rpc('ranking', { p_category: rk.cat, p_sido: region, p_limit: 100 }); if (!live()) return;
    if (rk.gu && !inC.some(p => p.gu === rk.gu)) rk.gu = ''; const ok = p => !rk.gu || p.gu === rk.gu, a = src.filter(ok), b = inC.filter(p => ok(p) && !src.some(r => r.id === p.id)).sort((x, y) => (y.n_reviews || 0) - (x.n_reviews || 0) || x.name.localeCompare(y.name, 'ko')), rs = regions();
    $('#fl').innerHTML = `${rs.length > 1 ? `<div><h2>도시</h2>${rs.map(r => fb('setgu', '@' + r, r, null, r === region)).join('')}</div>` : ''}<div><h2>업종</h2>${fb('setcat', 'bakery', '빵집', null, rk.cat === 'bakery')}${fb('setcat', 'cafe', cats().includes('cafe') ? '카페' : '카페 (준비 중)', null, rk.cat === 'cafe', !cats().includes('cafe'))}</div><div><h2>동네</h2>${fb('setgu', '', region + ' 전체', inC.length, !rk.gu)}${guCount(inC).map(([g, n]) => fb('setgu', g, g, n, rk.gu === g)).join('')}</div>`;
    if (!a.length && b.length) { $('.pg-h h1').textContent = `${rk.gu || region} ${catName(rk.cat)} ${b.length}곳`; $('#b').innerHTML = `<p class="hint lead">인증 평가가 5건 모인 곳부터 순위로 올라가요. 지금은 이름순이에요.</p>${b.map(p => rankRow(p)).join('')}`; return; }
    $('#b').innerHTML = `${a.map((p, i) => rankRow(p, i + 1)).join('') || `<p class="empty"><b>아직 등록된 가게가 없어요</b></p>`}${b.length ? `<h2 class="sub-h">평가를 모으는 중</h2><p class="hint" style="margin:0 0 8px">인증 리뷰가 5건 모이면 순위에 들어가요.</p>${b.map(p => row(p)).join('')}` : ''}`;
  },
  async map(el, live) {
    el.innerHTML = `<div class="mv"><section class="mv-s"><h1>${esc(region)} 빵집 지도</h1><div class="chips">${['전체', '영업 중'].map((t, i) => chip(mf === i, 'mf', t, i)).join('')}</div><div id="ls">${sk(5, 84)}</div></section><div class="mapv" id="mv"></div></div>`;
    const [{ places }, m] = await Promise.all([base(), OMAP.load(region)]); if (!live()) return;
    if (scored(places)) $('.mv-s .chips').insertAdjacentHTML('beforeend', chip(mf === 2, 'mf', '3점 이상', 2)); else if (mf === 2) { mf = 0; return render(); }
    const ps = places.filter(p => p.lat && (mf === 1 ? open(p)[0] === 'op' : mf === 2 ? p.score >= 3 : true)).sort((a, b) => (b.score || 0) - (a.score || 0)), box = $('#mv');
    $('#ls').innerHTML = ps.map(p => row(p, 0, ` data-id="${esc(p.id)}"`)).join('') || '<p class="empty">조건에 맞는 빵집이 없어요</p>';
    box.innerHTML = OMAP.html(m, ps.map(p => { const t = p.score != null ? fmt(p.score) : short(p.name), w = 18 + [...t].reduce((s, c) => s + (c > '~' ? 11.6 : 7.4), 0); return [`<g class="pin" data-id="${esc(p.id)}" data-w="${w}" tabindex="0" role="button" aria-label="${esc(p.name)} ${t}"><circle class="hit" r="16"/><circle r="5.5"/></g>`, `<g class="pin lb" data-id="${esc(p.id)}"><rect x="${-w / 2}" y="-13" width="${w}" height="26" rx="6"/><text y="4.4">${t}</text></g>`]; }).reduce((s, x) => [s[0] + x[0], s[1] + x[1]], ['', '']).join(''))
      + `<div class="mv-c"><button data-z="1" aria-label="확대">${ic('Plus')}</button><button data-z="-1" aria-label="축소">${ic('Minus')}</button><button data-z="0" aria-label="처음 위치">${ic('LocateFixed')}</button></div><div class="mv-p" id="pp" hidden></div>`;
    panZoom(box, ps, m, $('#ls'));
  },
  async search(el, live, arg) {
    sq = decodeURIComponent(arg.split('~')[1] || ''); el.innerHTML = wrap(`<div class="pg">${page(sq ? `'${esc(sq)}' 검색 결과` : '빵집 찾기')}<form class="find" data-find role="search" style="display:flex;height:56px;border:2px solid var(--ink);border-radius:10px;margin:22px 0 8px;max-width:620px;overflow:hidden"><input type="search" name="q" id="q" placeholder="빵집, 빵 이름, 동네" value="${esc(sq)}" aria-label="검색어" autocomplete="off" enterkeyhint="search"><button aria-label="검색">${ic('Search')}</button></form><div id="b">${sq ? sk(3, 90) : ''}</div></div>`);
    const b = $('#b'), { places } = await base(); if (!live()) return;
    if (!sq) { const c = new Map(); places.forEach(p => [...(p.tags || []), ...(p.signature || [])].forEach(w => c.set(w, (c.get(w) || 0) + 1))); const w = [...c].sort((x, y) => y[1] - x[1]).slice(0, 14).map(x => x[0]), l = x => `<a class="chip" href="#search~${encodeURIComponent(x)}">${esc(x)}</a>`;
      b.innerHTML = `<h2 class="sub-h">많이 나오는 말</h2><div class="chips" style="margin-top:12px">${w.map(l).join('')}</div><h2 class="sub-h">동네</h2><div class="chips" style="margin-top:12px">${guCount(places).map(x => l(x[0])).join('')}</div>`; $('#q').focus({ preventScroll: true }); return; }
    const r = await rpc('search_places', { p_q: sq, p_limit: 40 }).catch(() => null); if (!live()) return;
    b.innerHTML = r == null ? err() : r.length ? `<p class="hint">가게 ${r.length}곳</p><div class="mg">${r.map(p => row(p)).join('')}</div>` : `<p class="empty"><b>맞는 가게가 없어요</b>빵 이름이나 동네로도 찾아보세요.</p>`;
  },
  async reviews(el, live) {
    el.innerHTML = wrap(`<div class="pg">${page('리뷰', '방문을 인증하고 남긴 평가예요')}<div id="b">${sk(4, 180)}</div></div>`); const { places } = await base(); const P = new Map(places.map(p => [p.id, p]));
    if (!feed.list.length) { const l = await rpc('list_feed', { p_kind: 'latest', p_offset: 0, p_limit: 18, p_sido: region }); feed = { list: l, end: l.length < 18 }; } if (!live()) return;
    $('#b').innerHTML = feed.list.length ? `<div class="posts" id="feed" style="margin-top:28px">${feed.list.map(r => post(r, true, P)).join('')}</div>${feed.end ? '' : '<p style="text-align:center;margin-top:12px"><button class="btn" data-a="feed">리뷰 더 보기</button></p>'}` : `<div class="first"><h2>첫 리뷰를 기다리고 있어요</h2><ol><li><b>빵집에 다녀와요</b>영수증을 챙기거나 계산대의 매장 코드를 확인해요.</li><li><b>앱에서 인증해요</b>영수증을 찍거나 코드 6자리를 넣어요.</li><li><b>별점과 한마디를 남겨요</b>인증한 평가만 점수와 순위에 들어가요.</li></ol>${appBtn()}</div><h2 class="sub-h">어디부터 가 볼까요</h2><div class="mg">${[...places].sort((a, b) => since(a) - since(b)).slice(0, 8).map(p => row(p)).join('')}</div>`;
  },
  async place(el, live, id) {
    id = id.slice(1); el.innerHTML = wrap(`<div style="padding-top:26px">${sk(1, 90)}${sk(1, 400)}</div>`); await base();
    const p = await rpc('get_place', { p_id: id }).catch(e => { if (/ 4\d\d/.test(e.message)) return null; throw e; }); if (!live()) return;
    if (!p?.id) { el.innerHTML = '<div class="empty wrap"><b>찾는 가게가 없어요</b>문을 닫았거나 주소가 바뀌었을 수 있어요.<br><a class="btn" href="#rank">랭킹 보기</a></div>'; return; }
    title(p.name); ctx = { title: p.name, text: `${p.name}${p.score != null ? ` · 오빈 ${fmt(p.score)}` : ''}\n${p.address || ''}`, p };
    const mn = [...(p.menu || [])].sort((a, b) => (b.score ?? -1) - (a.score ?? -1)), sub = SUBS.filter(([k]) => p.sub_scores?.[k]?.n), [os, ot] = open(p), h = p.hours || {}, np = (p.posts || []).filter(x => !x.expires_at || new Date(x.expires_at) > new Date());
    const ph = pics(p).slice(0, 5);
    const bare = p.score == null && !p.n_reviews, gal = ph.length ? `<div class="gal g${ph.length}">${ph.map((x, i) => `<button data-a="photo" data-v="${esc(file(x.b, x.x))}" data-c="${esc(x.c)}" aria-label="사진 ${i + 1} 크게 보기">${pcv(p, { pic: x, big: i === 0, eager: 1, credit: 1 })}</button>`).join('')}</div>`
      : bare ? '' : `<div class="nopic">${ic('Camera')}<p><b>아직 매장 사진이 없어요</b>다녀오셨다면 <a ${appHref()}>앱에서 평가</a>할 때 사진을 함께 올려 주세요. 사장님은 점주 센터에서 바로 넣을 수 있어요.</p></div>`;
    el.innerHTML = wrap(`<nav class="crumb" aria-label="위치"><a href="#rank">랭킹</a>${ic('ChevronRight')}<a href="#rank~${encodeURIComponent(p.gu || '')}">${esc(p.gu || '')}</a></nav>
      <header class="ph-h"><div><h1>${esc(p.name)}</h1><p class="a">${esc(area(p))} · ${p.category === 'cafe' ? '카페' : '베이커리'}${sinceT(p) ? ` · ${esc(sinceT(p))}` : ''}${p.partner ? '<span class="tag e">공식 입점</span>' : ''}${(p.awards || []).map(a => `<span class="tag c">${esc(a.year)} 어워드</span>`).join('')}</p></div>
        <div class="big">${p.score != null ? `<span class="sc">${fmt(p.score)}</span><span>${stars(p.score)}<br><small>${p.ranked && p.rank_sido ? `${esc(p.sido)} ${p.rank_sido}위 · ` : ''}리뷰 ${p.n_reviews || 0}</small></span>` : p.n_reviews ? `<small>리뷰 ${p.n_reviews} · 3명부터 점수가 나와요</small>` : ''}</div></header>
      ${gal}
      <div class="body"><div>
        ${p.signature?.length ? `<section><h2>대표 메뉴</h2><p class="sig">${p.signature.map(s => `<span>${esc(s)}</span>`).join('')}</p></section>` : ''}
        ${p.description ? `<section><p style="font-size:18px;line-height:1.7">${esc(p.description)}</p>${p.tags?.length ? `<p class="chips" style="margin-top:16px;gap:6px">${p.tags.map(t => `<span class="tag">#${esc(t)}</span>`).join('')}</p>` : ''}</section>` : ''}
        ${np.length ? `<section><h2>사장님 소식</h2>${np.map(x => `<div class="news"><span class="tag c">${{ fresh: '갓 나온 빵', soldout: '품절', notice: '공지', closed: '임시 휴무' }[x.kind] || '소식'}</span> ${esc(x.body)}${x.items?.length ? ` · ${x.items.map(esc).join(', ')}` : ''}</div>`).join('')}</section>` : ''}
        ${p.status === 'closed' && bare ? '' : bare ? `<section class="first"><h2>${ph.length ? '첫 평가를 기다리고 있어요' : '첫 평가와 사진을 기다리고 있어요'}</h2><p>3명이 방문을 인증하고 평가하면 점수가 나오고, 5건이 모이면 순위에 올라요.</p>${appBtn()}</section>` : `<section><h2>점수</h2>${p.score != null ? `<p class="h-p">종합 별점으로만 매겨요. <a class="u" href="#about" style="text-decoration:underline;text-underline-offset:3px">점수 기준</a></p><div class="pool"><div>전문가 평가 ${p.e_n || 0}명<b>${fmt(p.e_score)}</b></div><div>일반 평가 ${p.g_n || 0}명<b>${fmt(p.g_score)}</b></div></div>` : '<p class="h-p">3명이 방문을 인증하고 평가하면 점수가 나와요.</p>'}
          ${sub.length ? `<h3 style="font-size:16px;margin:26px 0 0">부문별 별점 <span style="font-weight:500;color:var(--ink3)">참고용이라 점수에는 들어가지 않아요</span></h3><div class="bars" style="margin-top:14px">${sub.map(([k, l]) => { const v = p.sub_scores[k].score; return `<div>${l}<i style="--v:${Math.max(0, Math.min(100, (v - 1) * 25))}%"></i><b>${fmt(v)}</b></div>`; }).join('')}</div>` : ''}</section>`}
        ${mn.length ? `<section><h2>메뉴</h2>${mn.some(x => x.score != null) ? '<p class="h-p">메뉴마다 따로 매긴 점수예요</p>' : ''}<div class="mg" id="ml">${mn.slice(0, 8).map(x => itemRow(x, 0, 1)).join('')}</div>${mn.length > 8 ? `<p style="margin-top:18px"><button class="btn w" data-a="menus">메뉴 ${mn.length}개 모두 보기</button></p>` : ''}</section>` : ''}
        ${bare ? '' : `<section><h2>리뷰 ${p.n_reviews || 0}</h2><div class="chips" style="margin-top:12px">${chip(true, 'sort', '도움순', 'helpful')}${chip(false, 'sort', '최신순', 'latest')}</div><div id="rl" class="rlist">${sk(2, 120)}</div></section>`}</div>
      <aside class="aside"><div class="dl"><div>${ic('Clock')}<p><span class="${os}">${ot}</span>${p.status === 'closed' || !week(h).length ? '' : `<small class="wk">${week(h).map(([d, t]) => `<b>${esc(d)}</b><span>${esc(t)}</span>`).join('')}</small>`}</p></div>${p.address ? `<div>${ic('MapPin')}<p>${esc(p.address)}<br><button data-a="copy" data-v="${esc(p.address)}">주소 복사</button></p></div>` : ''}${p.tel ? `<div>${ic('Phone')}<p><a href="tel:${esc(p.tel)}">${esc(p.tel)}</a></p></div>` : ''}${p.since || p.opened_on ? `<div>${ic('Store')}<p>${p.since ? esc(dateT(p.since)) + ' 창업' : esc(dateT(p.opened_on)) + ' 영업신고'}<small>${p.since && p.opened_on ? `이 매장 영업신고 ${esc(dateT(p.opened_on))}` : p.opened_on ? '행정안전부 인허가 기록이에요' : ''}</small></p></div>` : ''}${p.note || p.info_checked_at ? `<div>${ic('Info')}<p>${esc(p.note || '')}${p.info_checked_at ? `<small>${esc(dateT(p.info_checked_at))} 확인</small>` : ''}</p></div>` : ''}</div>
        <div class="bt"><a class="btn dark" href="${kTo(p)}" target="_blank" rel="noopener">${ic('Navigation')}카카오맵 길찾기</a><button class="btn" data-a="addc">${ic('Route')}코스에 담기</button><button class="btn" data-a="share">${ic('Share2')}공유하기</button></div>${bare ? '' : `<p class="hint" style="margin-top:16px">다녀오셨다면 <a ${appHref()}>앱에서 평가</a>해 주세요.</p>`}</aside></div>`);
    ctx.menus = mn; ctx.rv = { id: p.id, sort: 'helpful', off: 0 }; if (!bare) reviews(true);
  },
  async courses(el, live) {
    el.innerHTML = wrap(`<div class="pg"><div class="ph-h" style="margin:0">${page('빵지순례 코스', '가 볼 빵집을 담으면 도는 순서와 거리를 정리해 드려요')}<button class="btn dark" data-a="newc">${ic('Plus')}새 코스 만들기</button></div><div id="b">${sk(3, 200)}</div></div>`); const { places } = await base(); if (!live()) return; const P = new Map(places.map(p => [p.id, p])), sg = suggest(places, 6), my = mine.all();
    $('#b').innerHTML = `${my.length ? `<h2 class="sub-h" style="margin-bottom:16px">내 코스</h2><div class="mine">${my.map(c => { const ps = c.s.map(i => P.get(i)).filter(Boolean); return `<a href="#mycourse-${c.id}"><b>${esc(c.name)}</b><small>${ps.length > 1 ? sumT(ps) : ps.length ? '1곳' : '아직 비어 있어요'}</small><p>${ps.map(p => esc(p.name)).join(' → ')}</p></a>`; }).join('')}</div><p class="hint">내 코스는 이 브라우저에 저장돼요. 공유한 주소로는 누구나 볼 수 있어요.</p>` : ''}
      ${sg.length ? `<h2 class="sub-h" style="margin-bottom:18px">추천 코스</h2><div class="ccs all">${sg.map(cCard).join('')}</div>` : ''}`; drawRoutes(places);
  },
  async course(el, live, arg) { const [i, n] = arg.slice(1).split('~'); await courseView(el, live, null, i.split(',').filter(x => /^[\w-]{1,60}$/.test(x)).slice(0, MAXS), n ? decodeURIComponent(n).slice(0, 30) : '빵지순례 코스'); },
  async mycourse(el, live, arg) { const c = mine.get(arg.slice(1)); if (!c) { el.innerHTML = '<div class="empty wrap"><b>코스를 찾지 못했어요</b>이 브라우저에 저장된 코스만 열 수 있어요.<br><a class="btn" href="#courses">코스 목록</a></div>'; return; } await courseView(el, live, c, c.s, c.name); },
  async about(el, live, arg) {
    await base().catch(() => {}); if (!live()) return; const an = boot?.announcements || [];
    el.innerHTML = wrap(`<div class="pg">${page('오빈 안내')}<div class="art"><nav aria-label="이 화면의 차례"><a href="#about" data-a="at" data-v="-score">점수 기준</a><a href="#about-owner" data-a="at" data-v="-owner">사장님 입점</a><a href="#about-app" data-a="at" data-v="-app">앱 받기</a>${an.length ? '<a href="#about" data-a="at" data-v="-news">공지</a>' : ''}</nav><div>
      <section id="about-score"><h2>다녀온 사람의 점수만 모아요</h2><p>오빈은 부산에서 시작한 빵집 평가 서비스예요. 가게에 다녀온 걸 인증해야 평가할 수 있고, 인증된 평가만 점수와 순위에 들어가요.</p>
        <table><tr><th>방문 인증</th><td>영수증을 찍거나, 계산대에 뜬 6자리 매장 코드를 넣어요. 코드는 1분마다 바뀌어요.</td></tr><tr><th>매장 점수</th><td>종합 별점만 써요. 전문가와 일반 평가를 반반으로 합쳐요.</td></tr><tr><th>부문별 별점</th><td>맛, 서비스, 분위기, 가성비를 따로 남길 수 있어요. 참고용이라 매장 점수와 순위에는 들어가지 않아요.</td></tr><tr><th>메뉴 점수</th><td>먹은 메뉴마다 따로 매겨요. 전문가 70, 일반 30으로 합쳐요.</td></tr><tr><th>반영 비중</th><td>여러 가게를 꾸준히 성실하게 평가한 분의 점수를 더 크게 반영해요.</td></tr></table>
        <h3>3점은 낮은 점수가 아니에요</h3><p>기대한 만큼 좋았다면 3점이에요. 3.5를 넘으면 아주 좋은 곳이에요. 한꺼번에 몰린 평가나 다시 쓴 영수증은 반영을 멈추고 확인해요. 공식 입점은 점수와 순위에 영향을 주지 않아요.</p></section>
      <section id="about-owner"><h2>빵집을 운영하신다면</h2><p>앱의 마이 화면에서 '점주 센터'로 가게를 등록하면, 확인 뒤 갓 나온 빵과 품절 소식을 올리고 메뉴와 가격을 고치고 리뷰에 답할 수 있어요. 입점과 관리는 무료예요.</p><p>문의 <a class="u" href="mailto:${esc(mail())}">${esc(mail())}</a></p></section>
      <section id="about-app"><h2>앱 받기</h2>${C.play ? `<p>안드로이드 앱에서 방문을 인증하고 평가를 남길 수 있어요.</p><p><a class="btn dark" ${appHref()}>${ic('Download')}Google Play에서 받기</a></p>` : `<p>방문 인증과 평가는 안드로이드 앱에서 해요. Google Play에 올리기 전에 먼저 써 볼 테스터를 받고 있어요. 신청하면 설치 주소를 메일로 보내 드려요.</p><p>${appBtn()}</p>`}</section>
      ${an.length ? `<section id="about-news"><h2>공지</h2>${an.map(a => `<h3>${esc(a.title)}</h3><p style="white-space:pre-line">${esc(a.body)}</p>`).join('')}</section>` : ''}</div></div></div>`);
    if (arg) requestAnimationFrame(() => document.getElementById('about' + arg)?.scrollIntoView());
  },
};
/** 메뉴 점수가 아직 하나도 없을 때: 가게마다 알려진 대표 메뉴를 종류별로 */
function menuFresh(places, fb) {
  const cnt = KIND.map(([k]) => [k, places.filter(p => any(p, k)).length]).filter(x => x[1] || x[0] === rk.kind), k = rk.kind, it = (p, n) => itemRow({ place_id: p.id, name: n, place_name: p.name });
  $('.pg-h').innerHTML = `<h1>${k ? esc(k) + ' 파는 빵집' : '빵 종류로 찾기'}</h1><p>메뉴 평가가 모이면 순위로 바뀌어요</p>`;
  $('#fl').innerHTML = `<div><h2>종류</h2>${fb('kind', '', '전체', null, !k)}${cnt.map(([x, n]) => fb('kind', x, x, n, k === x)).join('')}</div>`;
  if (!k) { $('#b').innerHTML = `<nav class="kinds in" aria-label="빵 종류">${KIND.filter(x => cnt.some(c => c[0] === x[0])).map(([x, a, t]) => `<a href="#rank-menu~${encodeURIComponent(x)}">${cv(a, x)}${t || x}<small>${cnt.find(c => c[0] === x)[1]}곳</small></a>`).join('')}</nav>`; return; }
  const l = places.filter(p => any(p, k)).sort((a, b) => hit(b, k).length - hit(a, k).length).map(p => hit(p, k).length ? hit(p, k).map(n => it(p, n)).join('') : row(p));
  $('#b').innerHTML = l.length ? `<div class="mg">${l.join('')}</div><p class="hint">가게마다 알려진 대표 메뉴를 모았어요. 파는 메뉴는 날마다 다를 수 있어요.</p>` : `<p class="empty"><b>${esc(k)} 파는 곳을 아직 찾지 못했어요</b>알고 계신 곳이 있으면 ${esc(mail())}로 알려 주세요.</p>`;
}
const rk = { cat: 'bakery', gu: '', mc: 'bread', kind: '' }; let mf = 0, sq = '', ctx = {};
/** 첫 화면의 작은 지도: 가게 자리만 점으로 */
async function miniMap(box, ps) {
  const m = await OMAP.load(region), q = ps.map(p => m.pr.p(p.lng, p.lat)); if (!box?.isConnected || !q.length) return;
  box.innerHTML = OMAP.html(m, q.map(() => '<g class="pin"><circle r="6"/></g>').join(''), true); const pn = $$('.pin', box);
  OMAP.still(box, m, q, 40, 3000, at => q.map((p, i) => { const [x, y] = at(p); pn[i].setAttribute('transform', `translate(${x} ${y})`); return [x - 8, y - 8, x + 8, y + 8]; }));
}
async function reviews(reset) {
  const o = ctx.rv, box = $('#rl'); if (!box || !o) return; const at = `${o.id}|${o.sort}`; if (reset) o.off = 0;
  const l = await rpc('list_reviews', { p_place: o.id, p_sort: o.sort, p_offset: o.off, p_limit: 10, p_filter: 'all' }).catch(() => null); if (!box.isConnected || at !== `${o.id}|${o.sort}`) return;
  $('[data-a=rmore]', box)?.parentNode.remove(); if (l == null) { box.innerHTML = err('리뷰를 불러오지 못했어요.'); return; } const h = l.map(r => post(r, false)).join('');
  if (reset) box.innerHTML = h || '<p class="empty"><b>아직 리뷰가 없어요</b>다녀오셨다면 앱에서 첫 평가를 남겨 주세요.</p>'; else box.insertAdjacentHTML('beforeend', h);
  o.off += l.length; if (l.length === 10 && !preview) box.insertAdjacentHTML('beforeend', '<p style="margin-top:20px"><button class="btn w" data-a="rmore">리뷰 더 보기</button></p>');
}
async function courseView(el, live, c, ids, name) {
  if (!$('.co', el)) el.innerHTML = wrap(sk(4)); let { places } = await base(); let ps = ids.map(i => places.find(p => p.id === i)); if (ps.some(p => !p)) { const x = await rpc('list_places', { p_sido: region, p_ids: ids }).catch(() => []); ps = ids.map((i, n) => ps[n] || x.find(p => p.id === i)); } ps = ps.filter(p => p?.lat); if (!live()) return;
  title(name); ctx = { title: name, text: `${name}\n${ps.map((p, i) => `${i + 1}. ${p.name} (${p.gu})`).join('\n')}`, url: `#course-${ps.map(p => p.id).join(',')}~${encodeURIComponent(name)}`, c, ps, name }; const l = legs(ps), off = ps.filter(p => open(p)[0] === 'off');
  el.innerHTML = wrap(`<nav class="crumb" aria-label="위치"><a href="#courses">빵지순례 코스</a>${ic('ChevronRight')}<span>${c ? '내 코스' : '코스 보기'}</span></nav><div class="co"><div><div class="pg-h"><h1>${esc(name)}</h1><p id="cs">${ps.length > 1 ? sumT(ps).replace('· 약', '· 이동 약') : ps.length ? '한 곳 더 담으면 길이 이어져요' : '가 볼 빵집을 담아 보세요'}</p></div>
    <div class="bts">${ps.length > 1 ? `<a class="btn dark s" id="kk" href="${kakao(ps)}" target="_blank" rel="noopener">${ic('Navigation')}카카오맵으로 가기</a>` : ''}${!c && ps.length ? `<button class="btn s" data-a="keep">${ic('Bookmark')}내 코스로 담기</button>` : ''}<button class="btn s" data-a="pick"${ps.length >= MAXS ? ' disabled' : ''}>${ic('Plus')}가게 담기</button>${ps.length > 2 ? `<button class="btn s" data-a="opt">${ic('Route')}짧은 순서로</button>` : ''}<button class="btn s" data-a="share">${ic('Share2')}공유</button>${c ? `<button class="btn s" data-a="ren">이름 바꾸기</button><button class="btn s" data-a="delc" aria-label="코스 지우기">${ic('Trash2')}</button>` : ''}</div>
    ${off.length ? `<p class="warn">오늘 쉬는 곳이 있어요: ${off.map(p => esc(p.name)).join(', ')}</p>` : ''}<div style="margin-top:26px">
    ${ps.map((p, i) => { const [s, t] = open(p); return `<div class="stop"><span class="o">${i + 1}</span>${pcv(p)}<a class="x" href="#place-${esc(p.id)}"><b>${esc(p.name)}</b><small class="${s}">${t}</small><small>${esc(area(p))}${p.score != null ? ` · ${fmt(p.score)}` : ''}</small></a>${i ? `<button data-a="up" data-v="${i}" aria-label="${esc(p.name)} 앞으로">${ic('ChevronUp')}</button>` : ''}${i < ps.length - 1 ? `<button data-a="dn" data-v="${i}" aria-label="${esc(p.name)} 뒤로">${ic('ChevronDown')}</button>` : ''}<button data-a="rm" data-v="${i}" aria-label="${esc(p.name)} 빼기">${ic('X')}</button></div>${l[i] ? `<div class="leg">${ic(l[i].w ? 'Footprints' : 'Bus')}${l[i].w ? '걸어서' : '대중교통'} 약 ${tm(l[i].t)} · ${km(l[i].m)}<a href="${kakao([p, ps[i + 1]])}" target="_blank" rel="noopener">길찾기</a></div>` : ''}`; }).join('')}</div>
    ${ps.length > 1 ? '<p class="hint">거리와 시간은 직선거리로 어림한 값이에요. 실제 길은 카카오맵에서 확인해 주세요.</p>' : ''}</div><div class="mapbox" id="rm"></div></div>`);
  routeMap($('#rm'), ps).catch(() => {});
}
/** 코스 고치기: 내 코스면 저장, 아니면 주소만 바꿈 */
function setStops(ps) { const y = scrollY; if (ctx.c) { mine.put({ ...ctx.c, s: ps.map(p => p.id) }); } else history.replaceState(null, '', `#course-${ps.map(p => p.id).join(',')}~${encodeURIComponent(ctx.name)}`); stackH[stackH.length - 1] = location.hash; render(y); }
function panZoom(box, ps, m, list) {
  const svg = $('.mp', box), cv = $('.mc', box), pr = m.pr, pos = ps.map(p => pr.p(p.lng, p.lat)), pins = $$('.pin:not(.lb)', svg).map((g, i) => ({ g, id: g.dataset.id, w: +g.dataset.w / 2, x: pos[i][0], y: pos[i][1] })), lbs = new Map($$('.lb', svg).map(g => [g.dataset.id, g])), pop = $('.mv-p', box), by = new Map(ps.map(p => [p.id, p])); let v = null, on = null, W = 0, H = 0, first, raf = 0;
  const near = 4.5 / pr.m, paintSoon = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); };
  const draw = () => { if (!svg.isConnected || !v) return; const dots = pins.map(p => { p.a = (p.x - v[0]) / v[2]; p.b = (p.y - v[1]) / v[2]; p.g.setAttribute('transform', `translate(${p.a} ${p.b})`); return [p.a - 7, p.b - 7, p.a + 7, p.b + 7]; }), put = [];
    // 이름표: 위·아래·오른쪽·왼쪽 중 다른 이름표와 점을 가리지 않는 자리에. 없으면 점만 남기고, 확대하면 나타남
    [...pins].sort((a, b) => (b === on) - (a === on)).forEach(p => { const b = lbs.get(p.id), out = p.a < -60 || p.b < -40 || p.a > W + 60 || p.b > H + 40, my = pins.indexOf(p); let ok = null;
      if (!out) for (const [dx, dy] of [[0, -23], [0, 23], [p.w + 11, 0], [-p.w - 11, 0]]) { const r = [p.a + dx - p.w - 2, p.b + dy - 14, p.a + dx + p.w + 2, p.b + dy + 14]; if (OMAP.hit(r, put) || (p !== on && (r[0] < 2 || r[2] > W - 2 || r[1] < 2 || OMAP.hit(r, dots.filter((_, i) => i !== my))))) continue; ok = [dx, dy, r]; break; }
      b.classList.toggle('dot', !ok); if (ok) { put.push(ok[2]); b.setAttribute('transform', `translate(${p.a + ok[0]} ${p.b + ok[1]})`); } });
    OMAP.paint(cv, m, v, W, H, [...put, ...dots]); if (v[2] * pr.m < 34) OMAP.more(m)?.then(paintSoon); };
  const size = () => { const w = box.clientWidth, h = box.clientHeight; if (!w || (w === W && h === H)) return; const c = v && [v[0] + W * v[2] / 2, v[1] + H * v[2] / 2]; W = w; H = h; const e = Math.min(60, W * .1); first = OMAP.fit(m, ps.length ? pos : [[0, 0], [pr.w, pr.h]], W, H, [e + 22, e, e, e], 1800); v = v ? OMAP.clamp(m, [c[0] - W * v[2] / 2, c[1] - H * v[2] / 2, v[2]], W, H, near) : [...first]; draw(); };
  size(); new ResizeObserver(size).observe(box); OMAP.live.add(paintSoon); document.fonts?.ready.then(paintSoon);
  const set = n => { v = OMAP.clamp(m, n, W, H, near); }, zoom = (f, x = W / 2, y = H / 2) => { const s = OMAP.clamp(m, [v[0], v[1], v[2] / f], W, H, near)[2]; set([v[0] + x * (v[2] - s), v[1] + y * (v[2] - s), s]); paintSoon(); };
  const glide = t => { t = OMAP.clamp(m, t, W, H, near); const a = [...v], t0 = performance.now(); (function f(n) { const k = Math.min(1, Math.max(0, (n - t0) / 280)), e = 1 - (1 - k) ** 3; v = a.map((x, i) => x + (t[i] - x) * e); draw(); if (k < 1 && svg.isConnected) requestAnimationFrame(f); })(t0); };
  const pick = (id, from) => { const p = pins.find(x => x.id === id); if (!p || p === on) return; if (on) lbs.get(on.id).classList.remove('on'); on = p; const b = lbs.get(id); b.classList.add('on'); b.parentNode.appendChild(b); $$('.row', list).forEach(r => r.classList.toggle('on', r.dataset.id === id));
    if (from === 'list') { if (p.a < 40 || p.b < 50 || p.a > W - 40 || p.b > H - 40) glide([p.x - W / 2 * v[2], p.y - H / 2 * v[2], v[2]]); else draw(); }
    else { glide([p.x - W / 2 * v[2], p.y - H * .45 * v[2], v[2]]); pop.innerHTML = row(by.get(id)); pop.hidden = false; const s = list.closest('.mv-s'), r = $(`[data-id="${CSS.escape(id)}"]`, list); if (r && s.scrollHeight > s.clientHeight + 4) s.scrollTo({ top: r.offsetTop - s.offsetTop - 120, behavior: 'smooth' }); } };
  list.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') { const r = e.target.closest('[data-id]'); if (r) pick(r.dataset.id, 'list'); } }); list.addEventListener('focusin', e => { const r = e.target.closest('[data-id]'); if (r) pick(r.dataset.id, 'list'); });
  $('.mv-c', box).onclick = e => { const z = e.target.closest('[data-z]')?.dataset.z; if (z === '0') glide(first); else if (z) zoom(z > 0 ? 1.6 : .625); };
  box.addEventListener('wheel', e => { e.preventDefault(); const b = box.getBoundingClientRect(); zoom(Math.exp(-e.deltaY * .0022), e.clientX - b.left, e.clientY - b.top); }, { passive: false });
  const pt = new Map(); let mv = 0, pd = 0;
  svg.addEventListener('pointerdown', e => { pt.set(e.pointerId, [e.clientX, e.clientY]); if (pt.size === 1) mv = 0; pd = 0; });
  svg.addEventListener('pointermove', e => { const o = pt.get(e.pointerId); if (!o) return; pt.set(e.pointerId, [e.clientX, e.clientY]);
    if (pt.size === 1) { const dx = e.clientX - o[0], dy = e.clientY - o[1]; mv += Math.abs(dx) + Math.abs(dy); set([v[0] - dx * v[2], v[1] - dy * v[2], v[2]]); paintSoon(); if (mv > 6 && !svg.hasPointerCapture(e.pointerId)) svg.setPointerCapture(e.pointerId); }
    else { const [a, b] = [...pt.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), r = box.getBoundingClientRect(); if (pd) zoom(d / pd, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top); pd = d; mv = 99; } });
  ['pointerup', 'pointercancel'].forEach(t => svg.addEventListener(t, e => { pt.delete(e.pointerId); pd = 0; }));
  svg.addEventListener('click', e => { const g = e.target.closest('.pin'); if (g && mv < 8) pick(g.dataset.id); });
  svg.addEventListener('keydown', e => { const g = e.target.closest('.pin'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); if (g.dataset.id === on?.id) location.hash = 'place-' + g.dataset.id; else pick(g.dataset.id); } });
}

/* ───── 창·알림·공유 ───── */
let tt = 0; const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2200); };
function sheet(t, body, cls = '') { dlg.className = 'sheet ' + cls; dlg.innerHTML = cls ? body : `<header><h2>${t}</h2><button class="ib" data-a="close" aria-label="닫기">${ic('X')}</button></header><div class="bdy">${body}</div>`; if (!dlg.open) dlg.showModal(); }
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
const choose = (t, act, items, cur) => sheet(t, `<div class="opts">${items.map(([v, l]) => `<button data-a="${act}" data-v="${esc(v)}">${esc(l)}${v === cur ? ic('Check') : ''}</button>`).join('')}</div>`);
const nameForm = (t, v) => sheet(t, `<form id="nf"><input class="inp" name="n" maxlength="30" placeholder="예: 토요일 광안리 빵 산책" aria-label="코스 이름" value="${esc(v)}" required><button class="btn dark w">저장</button></form>`);
async function pickList(q = '') {
  const { places } = await base(), t = q.trim(), l = places.filter(p => p.lat && (!t || [p.name, p.gu, p.dong, ...(p.signature || []), ...(p.tags || [])].join(' ').includes(t))).sort((a, b) => (b.score || 0) - (a.score || 0));
  $('#pl').innerHTML = l.map(p => { const on = ctx.ps.some(x => x.id === p.id); return `<button class="row" data-a="tog" data-v="${esc(p.id)}" aria-pressed="${on}">${pcv(p)}<span class="x"><b>${esc(p.name)}</b><small>${esc(area(p))}${p.score != null ? ' · ' + fmt(p.score) : ''}</small></span><span class="pk${on ? ' on' : ''}">${ic(on ? 'Check' : 'Plus')}</span></button>`; }).join('') || '<p class="empty">맞는 가게가 없어요</p>';
}
async function copy(t, m) { try { await navigator.clipboard.writeText(t); toast(m); } catch { toast('복사하지 못했어요'); } }
const A = {   // 누르는 것 모두 (data-a)
  retry() { cache.clear(); boot = null; render(); }, back() { if (stackH.length > 1) history.back(); else location.hash = 'home'; }, close() { dlg.close(); },
  async share() { const url = 'https://ovean.kr/' + (ctx.url || location.hash), t = ctx.text || '오빈에서 부산 빵집 랭킹을 보세요'; if (navigator.share) { try { await navigator.share({ title: ctx.title || '오빈', text: t, url }); return; } catch (e) { if (e.name === 'AbortError') return; } } copy(`${t}\n${url}`, '공유할 글과 주소를 복사했어요'); },
  copy: v => copy(v, '주소를 복사했어요'), unfold(_, el) { el.classList.toggle('cl'); },
  notice() { sheet('공지', `<div>${(boot?.announcements || []).map(a => `<h3 style="margin:14px 0 4px;font-size:16px">${esc(a.title)}</h3><p style="color:var(--ink2);white-space:pre-line">${esc(a.body)}</p>`).join('')}</div>`); },
  photo: (v, e) => sheet('', `<img src="${esc(v)}" alt="크게 본 사진">${e?.dataset?.c ? `<small class="cr">${esc(e.dataset.c)}</small>` : ''}<button class="ib" data-a="close" aria-label="닫기">${ic('X')}</button>`, 'full'),
  async feed(_, el) { el.disabled = true; const l = await rpc('list_feed', { p_kind: 'latest', p_offset: feed.list.length, p_limit: 18, p_sido: region }).catch(() => null); el.disabled = false; if (!l) return toast('불러오지 못했어요'); const have = new Set(feed.list.map(r => r.id)), n = l.filter(r => !have.has(r.id)); feed.list.push(...n); feed.end = l.length < 18; const P = new Map((await base()).places.map(p => [p.id, p])); $('#feed')?.insertAdjacentHTML('beforeend', n.map(r => post(r, true, P)).join('')); if (feed.end) el.remove(); },
  setgu(v) { if (v[0] === '@') { region = v.slice(1); store.set('region', region); rk.gu = ''; feed = { list: [], end: false }; go('#rank', true); } else { rk.gu = v; go('#rank' + (v ? '~' + encodeURIComponent(v) : ''), true); } },
  setcat(v) { rk.cat = v; rk.gu = ''; go('#rank', true); },
  mc(v) { rk.mc = v; rk.kind = ''; go('#rank-menu', true); }, kind(v) { rk.kind = v; go('#rank-menu' + (v ? '~' + encodeURIComponent(v) : ''), true); }, mf(v) { mf = +v; render(); }, q(v) { sq = v; $('#q').value = v; find(() => !!$('#q')); },
  sort(v) { ctx.rv.sort = v; $$('[data-a=sort]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); reviews(true); }, rmore(_, el) { el.disabled = true; reviews(false); }, menus(_, el) { $('#ml').innerHTML = ctx.menus.map(x => itemRow(x, 0, 1)).join(''); el.remove(); },
  at(v) { document.getElementById('about' + v)?.scrollIntoView({ behavior: 'smooth' }); },
  addc() { const p = ctx.p, l = mine.all(); sheet('어느 코스에 담을까요', `<div class="opts">${l.map(c => `<button data-a="addto" data-v="${c.id}"><span>${esc(c.name)} <small>${c.s.length}곳</small></span>${ic(c.s.includes(p.id) ? 'Check' : 'Plus')}</button>`).join('')}</div><div style="padding-top:16px"><button class="btn w" data-a="addnew">${ic('Plus')}새 코스로 시작</button></div>`); },
  addto(v) { const c = mine.get(v), id = ctx.p.id, has = c.s.includes(id); if (!has && c.s.length >= MAXS) return toast(`한 코스에 ${MAXS}곳까지 담을 수 있어요`); mine.put({ ...c, s: has ? c.s.filter(x => x !== id) : [...c.s, id] }); dlg.close(); toast(has ? `'${c.name}'에서 뺐어요` : `'${c.name}'에 담았어요`); },
  addnew() { const c = mine.put({ name: `${ctx.p.gu} 빵 코스`, s: [ctx.p.id] }); dlg.close(); location.hash = 'mycourse-' + c.id; },
  newc() { nameForm('새 코스 이름', ''); $('#nf').onsubmit = e => { e.preventDefault(); const c = mine.put({ name: e.target.n.value, s: [] }); dlg.close(); location.hash = 'mycourse-' + c.id; }; },
  ren() { nameForm('코스 이름', ctx.c.name); $('#nf').onsubmit = e => { e.preventDefault(); mine.put({ ...ctx.c, name: e.target.n.value }); dlg.close(); render(scrollY); }; },
  delc() { sheet(`'${esc(ctx.c.name)}' 코스를 지울까요?`, `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><button class="btn" data-a="close">취소</button><button class="btn dark" data-a="delok">지우기</button></div>`); }, delok() { mine.del(ctx.c.id); dlg.close(); toast('코스를 지웠어요'); A.back(); },
  keep() { const c = mine.put({ name: ctx.name, s: ctx.ps.map(p => p.id) }); toast('내 코스에 담았어요'); go('#mycourse-' + c.id, true); },
  opt() { const o = optimize(ctx.ps), g = total(ctx.ps) - total(o); if (g < 20) return toast('이미 가장 짧은 순서예요'); setStops(o); toast(`${km(g * 1.3)} 줄었어요`); },
  up(v) { const l = [...ctx.ps]; [l[+v - 1], l[+v]] = [l[+v], l[+v - 1]]; setStops(l); }, dn(v) { A.up(+v + 1); }, rm(v) { setStops(ctx.ps.filter((_, i) => i !== +v)); },
  pick() { sheet('가게 담기', `<input class="pq" type="search" id="pq" placeholder="빵집, 빵 이름, 동네" aria-label="가게 찾기"><div id="pl" style="min-height:44dvh"></div>`); $('#pq').oninput = e => pickList(e.target.value); pickList(); dlg.onclose = () => { dlg.onclose = null; setStops(ctx.ps); }; },
  async tog(v) { const i = ctx.ps.findIndex(p => p.id === v); if (i >= 0) ctx.ps.splice(i, 1); else if (ctx.ps.length >= MAXS) return toast(`한 코스에 ${MAXS}곳까지 담을 수 있어요`); else ctx.ps.push((await base()).places.find(p => p.id === v)); pickList($('#pq').value); },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) { e.preventDefault(); A[b.dataset.a]?.(b.dataset.v || '', b); } });

/* ───── 화면 전환 (주소의 #이름) ───── */
let stackH = [], pos = {}, seq = 0, cur = '';
const title = t => { document.title = t ? `${t} · 오빈` : '오빈 OVEAN · 부산 빵집 랭킹과 지도'; }, TT = { rank: '랭킹', map: '지도', search: '검색', reviews: '리뷰', courses: '빵지순례 코스', about: '안내' };
function parse() { const h = location.hash.slice(1) || 'home', m = /^(home|rank|map|search|reviews|place|courses|course|mycourse|about)(.*)$/.exec(h); return m ? [m[1], m[2]] : ['home', '']; }
const topEl = $('#top'), menuOpen = on => { topEl.classList.toggle('open', on); $('#gnb').classList.toggle('open', on); const b = $('#mb'); b.setAttribute('aria-expanded', on); b.setAttribute('aria-label', on ? '메뉴 닫기' : '메뉴 열기'); b.innerHTML = ic(on ? 'X' : 'Menu'); };
async function render(y) {
  const me = ++seq, live = () => me === seq, [v, arg] = parse(); title(TT[v]); ctx = {}; if (dlg.open) { dlg.onclose = null; dlg.close(); } menuOpen(false); document.body.classList.toggle('full', v === 'map');
  const tab = { place: 'rank', course: 'courses', mycourse: 'courses', about: arg === '-owner' ? 'owner' : 'about' }[v] || v; $$('.gnb a').forEach(a => a.dataset.t === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  $('#ts').q.value = v === 'search' ? decodeURIComponent(arg.split('~')[1] || '') : '';
  if (y != null) main.style.minHeight = y + innerHeight + 'px'; else scrollTo(0, 0);   // 돌아올 때 보던 자리로
  try { await V[v](main, live, arg); } catch (e) { if (live()) { console.warn(e); const b = $('#b') || main; b.innerHTML = err(e.message?.startsWith('서버') ? '서버가 잠시 답하지 않아요.' : ''); } }
  if (live()) { if (y != null) { scrollTo(0, y); main.style.minHeight = ''; } if (cur !== location.hash) { if (cur !== '') main.focus({ preventScroll: true }); cur = location.hash; } const b = biz(); $('#fb').textContent = [b.name && `상호 ${b.name}`, b.ceo && `대표 ${b.ceo}`, b.biz_no && `사업자등록번호 ${b.biz_no}`, b.addr, b.tel && `전화 ${b.tel}`, `문의 ${mail()}`].filter(Boolean).join(' · '); }
}
function go(h, rep) { if (rep) { history.replaceState(null, '', h); stackH[stackH.length - 1] = h; render(scrollY > 300 ? null : scrollY); } else location.hash = h; }
addEventListener('scroll', () => { pos[stackH.at(-1)] = scrollY; }, { passive: true }); history.scrollRestoration = 'manual';
addEventListener('hashchange', () => { const h = location.hash, back = stackH.at(-2) === h; if (back) stackH.pop(); else stackH.push(h); render(back ? pos[h] || 0 : null); });
$$('[data-ic]').forEach(e => { e.innerHTML = ic(e.dataset.ic); }); $('#mb').onclick = () => menuOpen(!topEl.classList.contains('open'));
$('#gnb').addEventListener('click', e => { const a = e.target.closest('a'); if (a) { menuOpen(false); if ((location.hash || '#home') === a.getAttribute('href')) { e.preventDefault(); scrollTo({ top: 0, behavior: 'smooth' }); } } });
document.addEventListener('submit', e => { if (e.target.matches('#ts,[data-find]')) { e.preventDefault(); const q = e.target.q.value.trim(); location.hash = 'search' + (q ? '~' + encodeURIComponent(q) : ''); } });
document.addEventListener('keydown', e => { if (e.key === 'Escape') menuOpen(false); });
stackH.push(location.hash); render();
}
