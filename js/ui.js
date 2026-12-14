// 개인 비서 — 화면 공통 (알림 메시지, 입력 창, 화면 전환)
'use strict';
(() => {
  const { $, esc } = A;
  A.views = {};

  A.toast = (msg, isErr) => {
    const t = $('#toast');
    t.textContent = msg; t.className = isErr ? 'err' : ''; t.hidden = false;
    clearTimeout(A.toast.h); A.toast.h = setTimeout(() => (t.hidden = true), isErr ? 4500 : 2000);
  };

  // ── 입력 창(시트)
  A.sheet = (html, onMount) => {
    $('#sheet').innerHTML = html;
    A.enhanceDates($('#sheet'));
    $('#sheetBack').hidden = false;
    if (onMount) onMount($('#sheet'));
    const f = $('#sheet input[type=text]'); if (f) f.focus();
  };
  A.closeSheet = () => { closeDp(); $('#sheetBack').hidden = true; $('#sheet').innerHTML = ''; };
  $('#sheetBack').addEventListener('mousedown', (e) => { if (e.target.id === 'sheetBack') A.closeSheet(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#sheetBack').hidden) A.closeSheet(); });
  document.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) A.closeSheet(); });

  A.field = (label, input, hint) => `<label class="field"><span class="lb">${label}</span>${input}${hint ? `<span class="hint">${hint}</span>` : ''}</label>`;
  A.select = (id, options, value) => `<select id="${id}">${Object.entries(options).map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(value ?? '') ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  A.val = (id) => { const el = document.getElementById(id); return el ? (el.type === 'checkbox' ? el.checked : el.value.trim()) : ''; };
  // ── 시각 선택 (24시간제: 시 00~23 · 분 5분 단위). 값은 같은 id의 숨은 칸에 "HH:MM"으로 들어감
  const pad2 = (n) => String(n).padStart(2, '0');
  const minuteOpts = (m) => { const a = []; for (let i = 0; i < 60; i += 5) a.push(pad2(i)); if (m && !a.includes(m)) a.push(m); return a.sort(); };
  A.timePick = (id, value, cls = '') => {
    const [h, m] = /^\d\d:\d\d$/.test(value || '') ? value.split(':') : ['09', '00'];
    return `<span class="tpick ${cls}"><select class="tp-h" aria-label="시">${Array.from({ length: 24 }, (_, i) => pad2(i)).map((x) => `<option value="${x}" ${x === h ? 'selected' : ''}>${x}시</option>`).join('')}</select>`
      + `<select class="tp-m" aria-label="분">${minuteOpts(m).map((x) => `<option value="${x}" ${x === m ? 'selected' : ''}>${x}분</option>`).join('')}</select>`
      + `<input type="hidden" id="${id}" value="${h}:${m}"></span>`;
  };
  A.setTime = (id, v) => {
    const inp = document.getElementById(id); if (!inp || !/^\d\d:\d\d$/.test(v || '')) return;
    const w = inp.closest('.tpick'), [h, m] = v.split(':'), ms = w.querySelector('.tp-m');
    if (![...ms.options].some((o) => o.value === m)) ms.innerHTML = minuteOpts(m).map((x) => `<option value="${x}">${x}분</option>`).join('');
    w.querySelector('.tp-h').value = h; ms.value = m; inp.value = v;
  };
  document.addEventListener('change', (e) => {
    const w = e.target.closest && e.target.closest('.tpick'); if (!w || e.target.tagName !== 'SELECT') return;
    const inp = w.querySelector('input[type=hidden]');
    inp.value = `${w.querySelector('.tp-h').value}:${w.querySelector('.tp-m').value}`;
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  });

  // ── 날짜 선택 (윈도우 시계 달력처럼 큰 달력). <input type="date">를 자동으로 바꿈. 값은 그대로 "YYYY-MM-DD"
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  const ymd = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const parseYmd = (v) => (/^\d{4}-\d\d-\d\d$/.test(v || '') ? new Date(+v.slice(0, 4), +v.slice(5, 7) - 1, +v.slice(8, 10)) : null);
  const dLabel = (v) => { const d = parseYmd(v); return d ? `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}. (${WD[d.getDay()]})` : '날짜 선택'; };
  const CAL_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="4.5" width="18" height="16.5" rx="2"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/></svg>';
  const ARROW = (dir) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${dir < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}"/></svg>`;
  let dpOpen = null;   // { pop, inp, btn }
  const closeDp = () => { if (dpOpen) { dpOpen.pop.remove(); dpOpen.btn.classList.remove('open'); dpOpen = null; } };
  const openDp = (inp, btn) => {
    closeDp();
    const sel = parseYmd(inp.value), today = new Date();
    let view = sel ? new Date(sel.getFullYear(), sel.getMonth(), 1) : new Date(today.getFullYear(), today.getMonth(), 1), mode = 'day';
    const pop = document.createElement('div'); pop.className = 'dp-pop';
    const pick = (v) => { inp.value = v; inp.dispatchEvent(new Event('change', { bubbles: true })); closeDp(); btn.focus(); };
    const render = () => {
      const y = view.getFullYear(), m = view.getMonth();
      let body;
      if (mode === 'day') {
        const first = new Date(y, m, 1 - new Date(y, m, 1).getDay());
        body = `<div class="dp-wd">${WD.map((w, i) => `<span class="${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}">${w}</span>`).join('')}</div><div class="dp-grid">`
          + Array.from({ length: 42 }, (_, i) => {
            const d = new Date(first.getFullYear(), first.getMonth(), first.getDate() + i), v = ymd(d);
            const c = [d.getMonth() !== m && 'out', d.getDay() === 0 && 'sun', d.getDay() === 6 && 'sat', v === ymd(today) && 'today', sel && v === ymd(sel) && 'sel'].filter(Boolean).join(' ');
            return `<button type="button" data-v="${v}" class="${c}">${d.getDate()}</button>`;
          }).join('') + '</div>';
      } else {
        body = '<div class="dp-months">' + Array.from({ length: 12 }, (_, i) => `<button type="button" data-m="${i}" class="${[sel && sel.getFullYear() === y && sel.getMonth() === i && 'sel', today.getFullYear() === y && today.getMonth() === i && 'today'].filter(Boolean).join(' ')}">${i + 1}월</button>`).join('') + '</div>';
      }
      pop.innerHTML = `<div class="dp-head"><button type="button" class="dp-title" title="${mode === 'day' ? '월 선택' : '날짜 선택'}">${mode === 'day' ? `${y}년 ${m + 1}월` : `${y}년`}</button>`
        + `<span class="sp"></span><button type="button" class="dp-nav" data-d="-1" aria-label="이전">${ARROW(-1)}</button><button type="button" class="dp-nav" data-d="1" aria-label="다음">${ARROW(1)}</button></div>`
        + body + `<div class="dp-foot"><button type="button" data-act="today">오늘</button><span class="sp"></span>${inp.dataset.required ? '' : '<button type="button" data-act="clear">지우기</button>'}</div>`;
    };
    pop.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.v) return pick(b.dataset.v);
      if (b.dataset.m) { view = new Date(view.getFullYear(), +b.dataset.m, 1); mode = 'day'; return render(); }
      if (b.dataset.d) { const d = +b.dataset.d; view = mode === 'day' ? new Date(view.getFullYear(), view.getMonth() + d, 1) : new Date(view.getFullYear() + d, view.getMonth(), 1); return render(); }
      if (b.classList.contains('dp-title')) { mode = mode === 'day' ? 'month' : 'day'; return render(); }
      if (b.dataset.act === 'today') return pick(ymd(today));
      if (b.dataset.act === 'clear') return pick('');
    });
    pop.addEventListener('wheel', (e) => { e.preventDefault(); const d = e.deltaY > 0 ? 1 : -1; view = mode === 'day' ? new Date(view.getFullYear(), view.getMonth() + d, 1) : new Date(view.getFullYear() + d, view.getMonth(), 1); render(); }, { passive: false });
    render(); document.body.appendChild(pop);
    const r = btn.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
    const left = Math.max(8, Math.min(r.left, innerWidth - pw - 8));
    const top = r.bottom + 6 + ph <= innerHeight - 8 ? r.bottom + 6 : Math.max(8, r.top - ph - 6);
    pop.style.left = left + 'px'; pop.style.top = top + 'px';
    btn.classList.add('open'); dpOpen = { pop, inp, btn };
  };
  // 바깥을 누르거나 Esc → 달력만 닫음 (뒤의 입력 창은 그대로)
  document.addEventListener('mousedown', (e) => { if (dpOpen && !dpOpen.pop.contains(e.target) && !dpOpen.btn.contains(e.target)) { closeDp(); if (e.target.id === 'sheetBack') e.stopPropagation(); } }, true);
  document.addEventListener('keydown', (e) => { if (dpOpen && e.key === 'Escape') { closeDp(); e.stopImmediatePropagation(); } }, true);
  window.addEventListener('resize', closeDp); window.addEventListener('hashchange', closeDp);
  document.addEventListener('scroll', (e) => { if (dpOpen && !dpOpen.pop.contains(e.target)) closeDp(); }, true);   // 입력 창을 스크롤하면 달력 닫기
  A.enhanceDates = (root) => {
    root.querySelectorAll('input[type=date]').forEach((inp) => {
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'dpick';
      inp.type = 'hidden'; inp.removeAttribute('style'); inp.after(btn);
      const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
      const show = () => { const v = proto.get.call(inp); btn.innerHTML = `${CAL_SVG}<span>${dLabel(v)}</span>`; btn.classList.toggle('empty', !v); };
      Object.defineProperty(inp, 'value', { configurable: true, get: () => proto.get.call(inp), set: (v) => { proto.set.call(inp, v); show(); } });
      Object.defineProperty(inp, 'disabled', { configurable: true, get: () => btn.disabled, set: (v) => { btn.disabled = !!v; } });
      show();
      btn.addEventListener('click', (e) => { e.preventDefault(); if (dpOpen && dpOpen.inp === inp) return closeDp(); openDp(inp, btn); });
    });
  };
  A.closeDatePicker = closeDp;

  A.SENSITIVE_HINT = '직원 이름·급여·휴직 사유·건강정보 등 민감정보는 적지 마세요. (예: "홍길동 4대보험 처리" → "육아휴직 4대보험 처리 절차")';
  // 저장 전 민감정보 패턴 확인 → 계속할지 묻기
  A.okToSave = async (...texts) => {
    const hits = A.sensitiveHits(texts.join('\n'));
    return !hits.length || A.confirm(`${hits.join(', ')}로 보이는 내용이 있습니다. 개인 비서 데이터는 나중에 iPad와 동기화되므로 민감정보는 적지 않는 것을 권장합니다. 그대로 저장할까요?`, '그대로 저장');
  };

  // ── 앱 안의 확인 창 (iPad 홈 화면 앱에서도 동일하게 동작). 고른 버튼의 key, 취소하면 null
  A.choose = (message, buttons) => new Promise((resolve) => {
    const back = document.createElement('div');
    back.className = 'ask-back';
    back.innerHTML = `<div class="ask" role="alertdialog"><p>${esc(message)}</p><div class="actions"><span class="sp"></span><button data-k="">취소</button>
      ${buttons.map(([k, label, kind]) => `<button data-k="${esc(k)}" class="${kind === 'danger' ? 'danger' : 'primary'}">${esc(label)}</button>`).join('')}</div></div>`;
    const done = (k) => { back.remove(); document.removeEventListener('keydown', key, true); resolve(k || null); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } };
    back.addEventListener('mousedown', (e) => { if (e.target === back) done(null); });
    back.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) done(b.dataset.k); });
    document.addEventListener('keydown', key, true);
    document.body.appendChild(back);
    back.querySelector('.ask button:last-child').focus();
  });
  A.confirm = async (message, okLabel = '확인', danger = false) => (await A.choose(message, [['ok', okLabel, danger ? 'danger' : '']])) === 'ok';

  // 반복 설정 입력 (주기 + 간격)
  A.repeatInput = (rule) => {
    const p = A.parseRule(rule) || { freq: '', interval: 1 };
    return `<div class="row">${A.select('fFreq', { '': '반복 안 함', DAILY: '일 단위', WEEKLY: '주 단위', MONTHLY: '월 단위', YEARLY: '년 단위' }, p.freq)}
      <span class="inline">간격</span><input type="number" id="fInterval" min="1" max="365" value="${p.interval}" style="width:72px"></div>`;
  };
  A.repeatValue = () => A.makeRule(A.val('fFreq'), A.val('fInterval'));

  // ── 화면 전환 (#/화면/인자)
  A.route = () => {
    const [, name = 'dashboard', arg] = location.hash.split('/');
    const v = A.views[name] ? name : 'dashboard';
    A.$$('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.v === v));
    A.current = { name: v, arg };
    A.views[v].render($('#view'), arg);
  };
  A.refresh = () => A.current && A.views[A.current.name].render($('#view'), A.current.arg, true);
  A.go = (hash) => { if (location.hash === hash) A.route(); else location.hash = hash; };

  // ── 동기화/저장 상태 (왼쪽 아래)
  A.renderSyncState = () => {
    const S = A.store;
    const el = $('#syncState');
    if (S.loadError) { el.innerHTML = `<span class="dot err"></span>데이터 읽기 오류`; el.title = S.loadError; return; }
    if (S.saveError) { el.innerHTML = `<span class="dot err"></span>저장 실패`; el.title = S.saveError; return; }
    const Y = A.sync, bad = Y && Y.loggedIn() && (Y.error || !Y.online), busy = S.saving || (Y && Y.busy);
    el.innerHTML = `<span class="dot ${bad ? 'err' : busy ? 'busy' : 'ok'}"></span>${S.saving ? '저장 중…' : '이 기기에 저장됨'}<br><small>클라우드: ${esc(Y ? Y.label() : '미연결')}</small>`;
    el.title = (S.lastSaved ? '마지막 저장 ' + S.lastSaved.toLocaleTimeString('ko-KR') : '') + (Y && Y.error ? '\n동기화 오류: ' + Y.error : '') + (Y && Y.loggedIn() ? '\n동기화 대기 ' + S.pendingCount() + '건' : '');
  };

  // 빈 목록 안내
  A.empty = (msg) => `<div class="empty">${msg}</div>`;
})();
