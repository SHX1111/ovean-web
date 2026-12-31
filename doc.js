/* 약관·정책 페이지: 사업자 정보 채우기 + 위 메뉴 (본문은 이 파일 없이도 읽혀요) */
(() => {
  const I = window.OVEAN_INFO || {}, $ = s => document.querySelector(s), $$ = s => document.querySelectorAll(s);
  $$('[data-k]').forEach(e => { const v = I[e.dataset.k]; if (v) { e.textContent = v; return; }
    const p = e.previousSibling, n = e.nextSibling; if (p?.nodeType === 3 && / · $/.test(p.data)) p.data = p.data.replace(/ · $/, ''); else if (n?.nodeType === 3 && /^ · /.test(n.data)) n.data = n.data.replace(/^ · /, '');
    (e.closest('a[data-mail]') || e).remove(); });
  $$('a[data-mail]').forEach(a => { if (I.email) a.href = 'mailto:' + I.email; });
  $$('article p').forEach(p => { if (!p.textContent.trim()) p.remove(); });
  $('#fb').textContent = [I.name && `상호 ${I.name}`, I.ceo && `대표 ${I.ceo}`, I.bizno && `사업자등록번호 ${I.bizno}`, I.addr, I.tel && `전화 ${I.tel}`, I.email && `문의 ${I.email}`].filter(Boolean).join(' · ');
  const ic = n => { const d = IC[n]; return `<svg class="i" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${d[1].map(p => `<path d="${p}"/>`).join('')}</svg>`; };
  $$('[data-ic]').forEach(e => { e.innerHTML = ic(e.dataset.ic); });
  const b = $('#mb'), menu = on => { $('#top').classList.toggle('open', on); $('#gnb').classList.toggle('open', on); b.setAttribute('aria-expanded', on); b.setAttribute('aria-label', on ? '메뉴 닫기' : '메뉴 열기'); b.innerHTML = ic(on ? 'X' : 'Menu'); };
  b.onclick = () => menu(!$('#top').classList.contains('open')); document.addEventListener('keydown', e => { if (e.key === 'Escape') menu(false); });
  $('#ts').onsubmit = e => { e.preventDefault(); const q = e.target.q.value.trim(); location.href = $('.brand').getAttribute('href') + '#search' + (q ? '~' + encodeURIComponent(q) : ''); };
  $('.art>nav [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
})();
