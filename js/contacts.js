// 개인 비서 — 연락망 (업무 연락처, PC ↔ iPad 동기화)
// ※ 거래처·담당자 등 업무 연락처 용도. 직원 인사 명부를 옮겨 넣지 않는다.
'use strict';
(() => {
  const { $, esc } = A;
  const S = () => A.store;
  const NONE = '구분 없음', LS = 'contacts-closed';
  let closed = []; try { closed = JSON.parse(localStorage.getItem(LS)) || []; } catch (e) { /* 처음 */ }
  const st = { q: '', closed: new Set(closed) };   // closed: 접어 둔 구분 (이 기기에만 기억)
  const keepClosed = () => { try { localStorage.setItem(LS, JSON.stringify([...st.closed])); } catch (e) { /* 기억만 못 함 */ } };
  const catOf = (c) => (c.category || '').trim() || NONE;

  const cats = () => [...new Set(S().list('contacts').map((c) => (c.category || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'));
  const telHref = (n) => 'tel:' + String(n).replace(/[^\d+]/g, '');
  const isPc = () => S().platform === 'pc';

  // 전화·메일: iPad에서는 바로 걸기/보내기, PC에서는 복사
  const link = (kind, v) => {
    if (!v) return '';
    const ic = kind === 'mail' ? 'mail' : 'phone';
    if (isPc()) return `<button class="ct-link" data-copy="${esc(v)}" title="복사">${A.I(ic, 13)}${esc(v)}</button>`;
    return `<a class="ct-link" href="${kind === 'mail' ? 'mailto:' + esc(v) : esc(telHref(v))}">${A.I(ic, 13)}${esc(v)}</a>`;
  };

  // 구분 고르기: 지금 있는 구분 전체 + 구분 없음 + 새 구분 직접 입력
  const NEW = '__new__';
  const catPick = (id, value, except) => {
    const names = [...cats().filter((n) => n !== NONE), NONE].filter((n) => n !== except);
    return `<select id="${id}" data-catpick>${value ? '' : '<option value="" selected>옮길 구분을 고르세요</option>'}${names.map((n) => `<option value="${esc(n)}" ${n === value ? 'selected' : ''}>${esc(n)}</option>`).join('')}<option value="${NEW}">+ 새 구분 만들기</option></select>
      <input type="text" id="${id}New" placeholder="새 구분 이름" maxlength="40" style="margin-top:6px" hidden>`;
  };
  document.addEventListener('change', (e) => {
    if (!e.target.matches || !e.target.matches('[data-catpick]')) return;
    const inp = document.getElementById(e.target.id + 'New'); inp.hidden = e.target.value !== NEW; if (!inp.hidden) inp.focus();
  });
  const cleanCat = (v) => String(v).replace(/\s+/g, ' ').trim();
  const pickedCat = (id) => (A.val(id) === NEW ? cleanCat(A.val(id + 'New')) : A.val(id));   // 아직 안 골랐거나 새 이름이 비었으면 ''
  const toStored = (n) => (n === NONE ? '' : n);

  A.contactDialog = (c) => {
    const isNew = !c;
    c = c || { name: '', company: '', department: '', position: '', phone: '', mobile: '', email: '', category: '', memo: '', favorite: false };
    A.sheet(`<h3>${isNew ? '연락처 추가' : '연락처 수정'}</h3>
      <p class="hint">거래처·기관 담당자 등 <b>업무 연락처</b>만 적어 주세요. 직원 인사 명부는 넣지 마세요.</p>
      <div class="grid2">
        ${A.field('이름', `<input type="text" id="cName" value="${esc(c.name)}">`)}
        ${A.field('직책', `<input type="text" id="cPos" value="${esc(c.position)}" placeholder="예: 과장">`)}
        ${A.field('회사·기관', `<input type="text" id="cCo" value="${esc(c.company)}">`)}
        ${A.field('부서', `<input type="text" id="cDept" value="${esc(c.department)}">`)}
        ${A.field('전화', `<input type="tel" id="cPhone" value="${esc(c.phone)}" placeholder="02-000-0000">`)}
        ${A.field('휴대전화', `<input type="tel" id="cMobile" value="${esc(c.mobile)}">`)}
        ${A.field('이메일', `<input type="email" id="cEmail" value="${esc(c.email)}">`)}
        ${A.field('구분', catPick('cCat', catOf(c)))}
      </div>
      ${A.field('메모', `<textarea id="cMemo" rows="3">${esc(c.memo)}</textarea>`)}
      <label class="check-line"><input type="checkbox" id="cFav" ${c.favorite ? 'checked' : ''}> 즐겨찾기 (맨 위에 표시)</label>
      <div class="actions">${isNew ? '' : '<button class="danger-t" id="del">삭제</button>'}<span class="sp"></span>
        <button data-close>취소</button><button class="primary" id="ok">저장</button></div>`, (el) => {
      if (!isNew) $('#del', el).onclick = async () => {
        if (!(await A.confirm(`${c.name || '이 연락처'}을(를) 삭제할까요?`, '삭제', true))) return;
        S().remove('contacts', c.id); A.closeSheet(); A.toast('삭제했습니다.'); A.refresh();
      };
      $('#ok', el).onclick = async () => {
        const d = { name: A.val('cName'), position: A.val('cPos'), company: A.val('cCo'), department: A.val('cDept'),
          phone: A.val('cPhone'), mobile: A.val('cMobile'), email: A.val('cEmail'), category: toStored(pickedCat('cCat')), memo: A.val('cMemo'), favorite: !!A.val('cFav') };
        if (!pickedCat('cCat')) return A.toast('새 구분 이름을 입력하세요.', true);
        if (!d.name && !d.company) return A.toast('이름 또는 회사·기관을 입력하세요.', true);
        if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) return A.toast('이메일 형식을 확인하세요.', true);
        // 연락처라 전화번호는 정상. 주민등록번호 같은 것만 확인
        const hits = A.sensitiveHits([d.name, d.memo, d.company, d.department].join('\n')).filter((h) => h !== '휴대전화 번호');
        if (hits.length && !(await A.confirm(`${hits.join(', ')}로 보이는 내용이 있습니다. 그대로 저장할까요?`, '그대로 저장'))) return;
        if (isNew) S().create('contacts', d); else S().update('contacts', c.id, d);
        A.closeSheet(); A.toast('저장했습니다.'); A.refresh();
      };
    });
  };

  // 구분 이름 수정: 그 구분에 있는 연락처를 모두 새 이름으로 바꿈
  A.contactCategoryDialog = (from) => {
    const members = () => S().list('contacts').filter((c) => catOf(c) === from);
    A.sheet(`<h3>구분 수정</h3>
      ${A.field('구분 이름', `<input type="text" id="cgName" value="${from === NONE ? '' : esc(from)}" placeholder="예: 채용 심사위원" maxlength="40">`, `이 구분에 있는 <b>${members().length}명</b>에게 모두 적용됩니다.`)}
      <div class="actions">${from === NONE ? '' : '<button class="danger-t" id="cgDel">구분 삭제</button>'}<span class="sp"></span><button data-close>취소</button><button class="primary" id="ok">저장</button></div>`, (el) => {
      if (from !== NONE) $('#cgDel', el).onclick = () => A.contactCategoryDelete(from);
      const save = async () => {
        const to = cleanCat(A.val('cgName'));
        if (!to) return A.toast('구분 이름을 입력하세요.', true);
        if (to === from) return A.closeSheet();
        const dup = to === NONE || cats().includes(to);
        if (dup && !(await A.confirm(`"${to}"은(는) 이미 있는 구분입니다. "${from}" ${members().length}명을 그 구분으로 합칠까요? 합친 뒤에는 다시 나눌 수 없습니다.`, '합치기'))) return;
        const m = members();
        m.forEach((c) => S().update('contacts', c.id, { category: toStored(to) }));
        if (st.closed.delete(from) && !dup) st.closed.add(to);
        keepClosed(); A.closeSheet(); A.toast(`${m.length}명의 구분을 바꿨습니다.`); A.refresh();
      };
      $('#ok', el).onclick = save;
      $('#cgName', el).onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); save(); } };
      $('#cgName', el).select();
    });
  };

  // 구분 삭제: 연락처는 지우지 않고, 고른 구분으로 모두 옮겨야 삭제됨
  A.contactCategoryDelete = (from) => {
    const members = () => S().list('contacts').filter((c) => catOf(c) === from);
    A.sheet(`<h3>"${esc(from)}" 구분 삭제</h3>
      <p class="hint">이 구분에 연락처 <b>${members().length}명</b>이 있습니다. 옮길 구분을 고르면 모두 옮긴 뒤 이 구분을 삭제합니다. 연락처는 지워지지 않습니다.</p>
      ${A.field('옮길 구분', catPick('cgTo', '', from))}
      <div class="actions"><span class="sp"></span><button data-close>취소</button><button class="danger" id="ok">옮기고 구분 삭제</button></div>`, (el) => {
      $('#ok', el).onclick = () => {
        const to = pickedCat('cgTo');
        if (!to) return A.toast(A.val('cgTo') === NEW ? '새 구분 이름을 입력하세요.' : '옮길 구분을 고르세요.', true);
        if (to === from) return A.toast('삭제할 구분과 다른 이름을 적어 주세요.', true);
        const m = members();
        m.forEach((c) => S().update('contacts', c.id, { category: toStored(to) }));
        st.closed.delete(from); keepClosed(); A.closeSheet(); A.toast(`${m.length}명을 "${to}"(으)로 옮기고 구분을 삭제했습니다.`); A.refresh();
      };
    });
  };

  A.views.contacts = {
    render(el) {
      el.innerHTML = `<header class="head"><h1>연락망</h1><span class="sp"></span>
          <button class="primary" id="add">${A.I('plus', 15)}연락처</button></header>
        <div class="filters"><input type="search" id="q" value="${esc(st.q)}" placeholder="이름·회사·전화번호 검색" class="search">
          <button id="foldAll"></button></div>
        <div id="clist"></div>`;
      $('#add', el).onclick = () => A.contactDialog(null);
      // 검색은 목록만 다시 그림 (한글 입력 중 글자가 끊기지 않도록)
      $('#q', el).oninput = (e) => { st.q = e.target.value; list($('#clist', el)); };
      $('#foldAll', el).onclick = () => {
        const names = [...el.querySelectorAll('[data-cat]')].map((d) => d.dataset.cat), open = names.some((n) => !st.closed.has(n));
        names.forEach((n) => (open ? st.closed.add(n) : st.closed.delete(n))); keepClosed(); list($('#clist', el));
      };
      $('#clist', el).onclick = async (e) => {
        const cp = e.target.closest('[data-copy]');
        if (cp) { e.stopPropagation(); try { await navigator.clipboard.writeText(cp.dataset.copy); A.toast('복사했습니다: ' + cp.dataset.copy); } catch (err) { A.toast('복사하지 못했습니다.', true); } return; }
        if (e.target.closest('a.ct-link')) return;
        const rn = e.target.closest('[data-rename]');
        if (rn) { e.preventDefault(); A.contactCategoryDialog(rn.closest('[data-cat]').dataset.cat); return; }
        const sm = e.target.closest('summary');
        if (sm) {   // 구분 제목: 접기/펼치기
          e.preventDefault(); if (st.q) return;   // 검색 중에는 항상 펼침
          const n = sm.parentElement.dataset.cat; if (st.closed.has(n)) st.closed.delete(n); else st.closed.add(n);
          sm.parentElement.open = !st.closed.has(n); keepClosed(); foldLabel(); return;
        }
        const r = e.target.closest('[data-ct]'); if (r) A.contactDialog(S().get('contacts', r.dataset.ct));
      };
      list($('#clist', el));
    },
  };
  function foldLabel() {
    const b = $('#foldAll'); if (!b) return;
    const ds = [...document.querySelectorAll('#clist [data-cat]')];
    b.hidden = ds.length < 2 || !!st.q; b.textContent = ds.some((d) => d.open) ? '모두 접기' : '모두 펼치기';
  }
  function list(box) {
      const q = st.q.toLowerCase().replace(/-/g, '');
      const list = S().list('contacts')
        .filter((c) => !q || [c.name, c.company, c.department, c.position, c.phone, c.mobile, c.email, c.category, c.memo].join(' ').toLowerCase().replace(/-/g, '').includes(q))
        .sort((a, b) => (b.favorite - a.favorite) || (a.name || a.company).localeCompare(b.name || b.company, 'ko'));
      const row = (c) => `<div class="item contact" data-ct="${c.id}">
          <div class="avatar">${esc(((c.name || c.company || '').replace(/^[\[(][^\])]*[\])]\s*/, '').match(/[가-힣A-Za-z0-9]/) || ['?'])[0])}</div>
          <div class="body"><div class="tt"><b>${esc(c.name || c.company)}</b>${c.position ? `<span class="muted">${esc(c.position)}</span>` : ''}${c.favorite ? `<span class="fav">${A.I('star', 13)}</span>` : ''}</div>
            <div class="meta">${[c.name ? c.company : '', c.department].filter(Boolean).map(esc).join(' · ')}</div>
            <div class="ct-links">${link('tel', c.phone)}${link('tel', c.mobile)}${link('mail', c.email)}</div></div></div>`;
      // 구분별 묶음 (가나다순, "구분 없음"은 맨 아래)
      const names = [...cats(), NONE].filter((n, i, a) => a.indexOf(n) === i);
      const group = (n) => {
        const g = list.filter((c) => catOf(c) === n); if (!g.length) return '';
        return `<details class="card ct-group" data-cat="${esc(n)}" ${st.q || !st.closed.has(n) ? 'open' : ''}><summary><span class="arr"></span><b>${esc(n)}</b><span class="muted">${g.length}명</span><span class="sp"></span><button type="button" class="icon ct-ren" data-rename title="구분 수정·삭제" aria-label="${esc(n)} 구분 수정·삭제">${A.I('pencil', 15)}</button></summary>${g.map(row).join('')}</details>`;
      };
      box.innerHTML = list.length ? names.map(group).join('') : A.empty(st.q ? '찾는 연락처가 없습니다.' : '연락처가 없습니다. 오른쪽 위 연락처 버튼으로 추가하세요.');
      foldLabel();
  }
})();
