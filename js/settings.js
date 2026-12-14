// 개인 비서 — 설정 (알림 기본값, 데이터 위치)
'use strict';
(() => {
  const { $, esc } = A;
  const S = () => A.store;

  // ── 클라우드 동기화 (Supabase)
  function syncCard() {
    const Y = A.sync, c = (S().db.local && S().db.local.sync) || {};
    const status = `<div class="kv"><span>상태</span><b>${esc(Y.label())}</b></div><div class="kv"><span>동기화 대기</span><b>${S().pendingCount()}건</b></div>`;
    if (Y.loggedIn()) return `<section class="card"><h2>${A.I('cloud')}클라우드 동기화 (PC ↔ iPad)</h2>${status}
        <div class="kv"><span>계정</span><b>${esc(Y.email())}</b></div><div class="kv"><span>서버</span><b>${esc(c.url)}</b></div>
        ${helpBox(Y)}
        <div class="actions"><button class="primary" id="syNow">${A.I('refresh', 15)}지금 동기화</button><button id="syFull">처음부터 다시 받기</button><button id="syRe">다시 로그인</button><span class="sp"></span><button class="danger-t" id="syOut">로그아웃</button></div>
        <div id="syReBox" ${Y.errorKind === 'auth' ? '' : 'hidden'}><div class="grid2">
          ${A.field('이메일', `<input type="email" value="${esc(Y.email())}" disabled>`)}
          ${A.field('비밀번호', `<input type="password" id="syRePw" autocomplete="current-password">`)}
        </div><div class="actions"><span class="sp"></span><button class="primary" id="syReGo">다시 로그인</button></div></div>
        <p class="hint">바뀐 내용은 2초 뒤, 그리고 1분마다 자동으로 주고받습니다. 인터넷이 끊겨도 이 PC에는 저장되고, 다시 연결되면 자동으로 보냅니다.</p></section>`;
    return `<section class="card"><h2>${A.I('cloud')}클라우드 동기화 (PC ↔ iPad)</h2>${status}
        ${c.email && !c.manual_logout ? `<div class="banner err">로그인이 풀렸습니다. 아래에 비밀번호를 넣고 다시 로그인하세요. 이 기기의 데이터는 그대로 있습니다.</div>` : ''}
        ${Y.preset() ? `<p class="hint">PC와 같은 계정(이메일·비밀번호)으로 로그인하면 일정·할 일·로드맵이 PC와 동기화됩니다. 비밀번호는 저장하지 않습니다.</p>
        <div class="grid2"><input type="hidden" id="syUrl" value="${esc(c.url || '')}"><input type="hidden" id="syKey" value="${esc(c.key || '')}">`
        : `<p class="hint">Supabase 프로젝트의 <b>Project URL</b>과 <b>Publishable key</b>(또는 anon key)를 넣고, Supabase에 만든 본인 계정으로 로그인합니다. 비밀 키(secret / service_role)는 넣지 마세요. 비밀번호는 저장하지 않습니다.</p>
        <div class="grid2">
          ${A.field('Project URL', `<input type="text" id="syUrl" value="${esc(c.url || '')}" placeholder="https://xxxx.supabase.co" autocomplete="off">`)}
          ${A.field('Publishable key', `<input type="text" id="syKey" value="${esc(c.key || '')}" placeholder="sb_publishable_…" autocomplete="off">`)}`}
          ${A.field('이메일', `<input type="email" id="syEmail" value="${esc(c.email || '')}" autocomplete="username">`)}
          ${A.field('비밀번호', `<input type="password" id="syPw" autocomplete="current-password">`)}
        </div>
        <div class="actions"><span class="sp"></span><button class="primary" id="syIn">연결하고 로그인</button></div></section>`;
  }
  // 동기화가 안 될 때 원인별 안내
  function helpBox(Y) {
    if (!Y.error) return '';
    const dash = 'https://supabase.com/dashboard/project/' + ((S().db.local.sync.url || '').match(/https:\/\/([a-z0-9-]+)\./) || [])[1];
    const tip = {
      paused: `Supabase 무료 서버는 7일 동안 사용이 없으면 일시 정지됩니다.<br>① ${esc(dash)} 에 로그인 → ② <b>Resume project</b> → ③ 몇 분 뒤 여기서 <b>지금 동기화</b>. 데이터는 그대로입니다.`,
      server: `잠시 뒤 자동으로 다시 시도합니다. 오래 계속되면 서버가 일시 정지되었을 수 있습니다.<br>${esc(dash)} 에 로그인해서 프로젝트가 <b>Paused</b>이면 <b>Resume project</b>를 누르세요.`,
      auth: '로그인 정보가 맞지 않습니다. 아래에 비밀번호를 넣고 <b>다시 로그인</b>하세요.',
      network: '인터넷 연결을 확인하세요. 연결되면 자동으로 다시 주고받습니다.',
    }[Y.errorKind] || '잠시 뒤 <b>지금 동기화</b>를 눌러 보고, 계속되면 <b>다시 로그인</b>을 해 보세요.';
    return `<div class="banner err"><b>동기화 오류:</b> ${esc(Y.error)}<br><span class="muted">${tip}</span></div>`;
  }
  function bindSync(el) {
    const Y = A.sync, on = (id, fn) => { const b = $('#' + id, el); if (b) b.onclick = fn; };
    const run = async (b, fn) => { b.disabled = true; try { await fn(); } catch (e) { A.toast(e.message, true); } finally { b.disabled = false; A.refresh(); } };
    on('syIn', (e) => run(e.currentTarget, async () => {
      Y.setServer(A.val('syUrl'), A.val('syKey'));
      if (!A.val('syEmail') || !A.val('syPw')) throw new Error('이메일과 비밀번호를 입력하세요');
      const r = await Y.login(A.val('syEmail'), A.val('syPw'));
      if (Y.error) throw new Error('로그인했지만 동기화 중 오류: ' + Y.error);
      A.toast(`연결했습니다. 받은 항목 ${r ? r.got : 0}건, 보낸 항목 ${r ? r.sent : 0}건`);
    }));
    const pw = $('#syPw', el); if (pw) pw.onkeydown = (e) => { if (e.key === 'Enter') $('#syIn', el).click(); };
    on('syNow', (e) => run(e.currentTarget, async () => { const r = await Y.syncNow(); if (Y.error) throw new Error(Y.error); A.toast(`동기화했습니다. 받은 항목 ${r ? r.got : 0}건, 보낸 항목 ${r ? r.sent : 0}건`); }));
    on('syFull', (e) => run(e.currentTarget, async () => { const r = await Y.fullResync(); if (Y.error) throw new Error(Y.error); A.toast(`서버 데이터를 다시 받았습니다 (${r ? r.got : 0}건).`); }));
    on('syRe', () => { const b = $('#syReBox', el); b.hidden = !b.hidden; if (!b.hidden) $('#syRePw', el).focus(); });
    on('syReGo', (e) => run(e.currentTarget, async () => {
      if (!A.val('syRePw')) throw new Error('비밀번호를 입력하세요');
      const r = await Y.relogin(A.val('syRePw'));
      if (Y.error) throw new Error('로그인했지만 동기화 중 오류: ' + Y.error);
      A.toast(`다시 로그인했습니다. 받은 항목 ${r ? r.got : 0}건, 보낸 항목 ${r ? r.sent : 0}건`);
    }));
    const rp = $('#syRePw', el); if (rp) rp.onkeydown = (e) => { if (e.key === 'Enter') $('#syReGo', el).click(); };
    on('syOut', async () => { if (await A.confirm('로그아웃할까요? 이 PC의 데이터는 그대로 남고, 동기화만 멈춥니다.', '로그아웃')) { Y.logout(); A.refresh(); } });
  }

  A.views.settings = {
    render(el) {
      const s = S().db.settings;
      el.innerHTML = `<header class="head"><h1>설정</h1></header>
        <section class="card"><h2>${A.I('bell')}알림</h2>
          ${S().platform === 'pc' ? `<p class="hint">프로그램이 켜져 있는 동안 일정·할 일 알림 시각에 Windows 알림이 뜹니다.</p>
          <label class="check"><input type="checkbox" id="nPc" ${s.notify_pc ? 'checked' : ''}> 이 PC에서 알림 받기</label>
          <div class="row"><button id="nTestPc">${A.I('bell', 15)}PC 알림 시험</button></div>`
          : A.notify.pushCard()}
          <div class="grid2">
            ${A.field('새 일정의 기본 알림', A.select('nEv', { '': '알림 없음', 0: '시작 시각', 5: '5분 전', 10: '10분 전', 30: '30분 전', 60: '1시간 전', 1440: '하루 전' }, s.event_reminder_default ?? ''))}
            ${A.field('할 일 마감 알림 기본값', `<div class="row"><span class="inline">마감</span><input type="number" id="nDays" min="0" max="30" value="${s.task_reminder_days_before}" style="width:64px"><span class="inline">일 전</span><input type="time" id="nTime" value="${esc(s.task_reminder_time)}"></div>`)}
          </div></section>
        ${syncCard()}
        <section class="card"><h2>${A.I('lock')}데이터와 보안</h2>
          <div class="kv"><span>저장 위치</span><b>${S().platform === 'pc' ? '개인비서_데이터 폴더 (인사 데이터와 분리)' : '이 기기의 브라우저 저장소'}</b></div>
          ${window.ASSISTANT_VERSION ? `<div class="kv"><span>앱 버전</span><b>${esc(window.ASSISTANT_VERSION)}</b></div>` : ''}
          <div class="kv"><span>자동 백업</span><b>${S().platform === 'pc' ? '하루 한 번, 최근 14일 (backup 폴더)' : '—'}</b></div>
          <div class="kv"><span>일정 / 할 일 / 로드맵 / 반복 업무</span><b>${S().list('events').length} / ${S().list('tasks').length} / ${S().list('roadmap_instances').length} / ${S().list('recurring_rules').length}건</b></div>
          <p class="hint">개인 비서는 기존 인사 업무 프로그램(근태·총인건비·채용 등)의 데이터를 읽거나 보내지 않습니다. 나중에 iPad와 동기화되는 것은 여기서 직접 입력한 내용뿐입니다.<br>${A.SENSITIVE_HINT}</p>
          ${S().canOpenFolder ? `<button id="folder">${A.I('folder', 15)}개인비서_데이터 폴더 열기</button>` : ''}</section>`;
      const save = () => {
        S().db.settings = { ...s, notify_pc: $('#nPc') ? A.val('nPc') : s.notify_pc, event_reminder_default: A.val('nEv') === '' ? null : Number(A.val('nEv')),
          task_reminder_days_before: Math.max(0, Number(A.val('nDays')) || 0), task_reminder_time: A.val('nTime') || '09:00',
          updated_at: new Date().toISOString() };
        S().save(); A.toast('설정을 저장했습니다.');
      };
      el.querySelectorAll('#nPc, #nEv, #nDays, #nTime').forEach((i) => (i.onchange = save));
      A.notify.bind(el);
      bindSync(el);
      const f = $('#folder', el); if (f) f.onclick = () => S().openFolder();
    },
  };
})();
