/* GitHub 페이지용 저장소.
   화면(index.html)은 window.claude.use('db' | 'downloads') 만 쓰므로, 같은 모양으로 만들어 준다.
   처음에는 저장소의 data.json(공유 데이터)을 보여 주고, 고친 내용은 이 브라우저(localStorage)에만 저장한다. */
(() => {
  const KEY = 'purchase-contracts:v1', copy = v => JSON.parse(JSON.stringify(v));
  let shared = null, mine = null, subs = [];
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
  const cur = () => mine || shared;
  const put = () => { mine.at = new Date().toISOString(); localStorage.setItem(KEY, JSON.stringify(mine)); };   // 저장 공간이 없으면 오류로 화면에 알린다
  const merge = (a, p) => { for (const k in p) a[k] = p[k] && typeof p[k] === 'object' && !Array.isArray(p[k]) ? merge(a[k] && typeof a[k] === 'object' ? a[k] : {}, p[k]) : p[k]; return a; };
  const snap = c => ({empty:false, metadata:{fromCache:false}, docs:Object.entries(cur()[c]).map(([id, d]) => ({id, exists:true, data:() => copy(d)}))});
  const one = (c, id) => ({id, exists:id in cur()[c], data:() => copy(cur()[c][id])});
  const fire = () => { subs.forEach(f => f()); bar(); };
  const write = (c, fn) => { const old = mine; mine = copy(cur()); fn(mine[c]); try { put(); } catch (e) { mine = old; fire(); throw e; } fire(); };
  const load = fetch('data.json', {cache:'no-cache'}).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => { shared = d; mine = read(); if (mine && (!mine.contracts || !mine.templates)) mine = null; try { join(); } catch {} bar(); });
  /* 시안에서 따로 저장했던 내용을 한 번 합친다. 한쪽에서만 고친 계약은 그 값을, 양쪽 값이 다르면 물어본다. 원본은 백업 키에 남긴다 */
  const OLD = 'purchase-contracts:draft';
  function join() {
    const raw = localStorage.getItem(OLD); if (!raw) return; const d = JSON.parse(raw), bk = () => { localStorage.setItem(OLD + '-backup', raw); };
    if (d && d.ask) return askJoin(d.ask);
    if (!d || !d.contracts) return localStorage.removeItem(OLD);
    bk(); if (!mine) { mine = d; localStorage.setItem(KEY, JSON.stringify(mine)); return localStorage.removeItem(OLD); }
    localStorage.setItem(KEY + '-backup', JSON.stringify(mine));
    const sort = v => v && typeof v === 'object' ? Array.isArray(v) ? v.map(sort) : Object.fromEntries(Object.keys(v).sort().map(k => [k, sort(v[k])])) : v, sig = c => c ? JSON.stringify(sort({...c, updatedAt:0, fmt:0})) : '';
    const a = mine.contracts, b = d.contracts, s = shared.contracts, out = {}, ask = {};
    for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = sig(a[id]), y = sig(b[id]), z = sig(s[id]); if (x === y || y === z) { if (a[id]) out[id] = a[id]; } else if (x === z) { if (b[id]) out[id] = b[id]; } else { if (a[id]) out[id] = a[id]; ask[id] = b[id] || null; } }
    mine = {...mine, contracts:out}; if (JSON.stringify(mine.templates) === JSON.stringify(shared.templates)) mine.templates = d.templates; put();
    if (Object.keys(ask).length) { localStorage.setItem(OLD, JSON.stringify({ask})); askJoin(ask); } else localStorage.removeItem(OLD);
  }
  function askJoin(ask) {
    setTimeout(() => {
      const d = document.getElementById('dlg'), ids = Object.keys(ask), txt = v => { const e = document.createElement('span'); e.textContent = v; return e.innerHTML; }, F = {project:'사업명', vendor:'업체명', name:'계약명', pm:'담당 PM', start:'시작일', end:'종료일', steps:'계약 체결', pays:'지급', none:'지급 방식', payNone:'지급 방식', amount:'계약금액', note:'비고', hold:'홀딩'};
      const diff = id => { const x = cur().contracts[id], y = ask[id]; return !x ? '기존 화면에서 삭제함' : !y ? '시안에서 삭제함' : '다른 항목: ' + [...new Set(Object.keys(F).filter(k => JSON.stringify(x[k] ?? '') !== JSON.stringify(y[k] ?? '')).map(k => F[k]))].join(', '); };
      d.className = ''; d.innerHTML = `<h2>어느 값을 사용할까요?</h2><p>기존 화면과 시안에서 서로 다르게 고친 계약이 ${ids.length}건 있습니다.</p>${ids.map(id => { const c = cur().contracts[id] || ask[id]; return `<div class="way"><div><b>${txt(c.vendor)} · ${txt(c.name)}</b><span>${diff(id)}</span></div><select class="field" data-j="${txt(id)}" aria-label="사용할 값"><option value="a">기존 화면 값</option><option value="b">시안 값</option></select></div>`; }).join('')}<div class="btns"><button class="btn" data-act="dlgx">나중에</button><button class="btn solid" id="dok">적용</button></div>`;
      if (!d.open) d.showModal(); document.getElementById('dok').onclick = () => { const b = [...d.querySelectorAll('[data-j]')].filter(e => e.value === 'b').map(e => e.dataset.j); d.close(); if (b.length) write('contracts', x => b.forEach(id => { ask[id] ? x[id] = copy(ask[id]) : delete x[id]; })); localStorage.removeItem(OLD); };
    }, 600);
  }
  const db = {
    collection: c => { const q = {where:() => q, limit:() => q, onSnapshot:f => { const g = () => f(snap(c)); subs.push(g); g(); }}; return q; },
    doc: path => { const [c, id] = path.split('/'); return {
      get: async () => one(c, id),
      set: async d => write(c, x => { x[id] = copy(d); }),
      update: async d => write(c, x => { if (!x[id]) throw new Error('missing'); merge(x[id], copy(d)); }),
      delete: async () => write(c, x => { delete x[id]; }),
      onSnapshot: f => { const g = () => f(one(c, id)); subs.push(g); g(); }}; }
  };
  const downloads = {save: async ({filename, data}) => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }};
  window.claude = {use: async n => { if (n === 'downloads') return downloads; if (n !== 'db') return null; await load; return db; }};

  /* 새 버전이 올라오면 새로고침 없이도 최신 화면으로 바꾼다 (입력하거나 대화상자를 연 동안에는 기다림) */
  const VER = document.currentScript.src.split('v=')[1];
  async function latest() {
    try {
      const v = (await (await fetch('version.json?t=' + Date.now(), {cache:'no-store'})).json()).v;
      if (v === VER || location.search === '?v=' + v || document.querySelector('dialog[open]') || /INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return;
      location.replace('?v=' + v + location.hash);
    } catch {}
  }
  latest(); document.addEventListener('visibilitychange', () => { if (!document.hidden) latest(); }); setInterval(latest, 120000);

  /* 어디에 저장되는지 늘 보이는 안내 줄 */
  const when = s => { const d = new Date(s), p = n => String(n).padStart(2, '0'); return `${String(d.getFullYear()).slice(2)}.${p(d.getMonth()+1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
  function bar() {
    const el = document.getElementById('store'); if (!el || !shared) return;
    const b = document.createElement('b'), s = document.createElement('span'); el.replaceChildren(b, s);
    if (!mine) { b.textContent = `공유 데이터 ${when(shared.updated)} 기준`; s.textContent = '변경 사항은 이 브라우저에만 저장됩니다.'; return; }
    const newer = mine.updated !== shared.updated;
    b.textContent = `내 변경 사항 적용 중 · ${when(mine.at)}`;
    s.textContent = newer ? `새 공유 데이터(${when(shared.updated)})가 있습니다.` : '이 브라우저에만 저장됩니다. 전달이 필요하면 엑셀로 내보내세요.';
    const btn = document.createElement('button'); btn.className = 'btn sm'; btn.textContent = newer ? '새 공유 데이터 적용' : '공유 데이터로 초기화'; btn.onclick = reset; el.append(btn);
  }
  function reset() {
    const d = document.getElementById('dlg'); d.className = '';
    d.innerHTML = '<h2>공유 데이터로 초기화할까요?</h2><p>이 브라우저의 변경 사항이 삭제되며 복구할 수 없습니다. 필요하면 먼저 엑셀로 내보내세요.</p><div class="btns"><button class="btn" data-act="dlgx">취소</button><button class="btn solid" id="dok">초기화</button></div>';
    d.showModal(); document.getElementById('dok').onclick = () => { d.close(); localStorage.removeItem(KEY); mine = null; fire(); };
  }
  addEventListener('storage', e => { if (e.key === KEY && shared) { mine = read(); fire(); } });          // 다른 탭에서 고친 내용
})();
