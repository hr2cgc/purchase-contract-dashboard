/* GitHub 페이지용 저장소.
   화면(index.html)은 window.claude.use('db' | 'downloads') 만 쓰므로, 같은 모양으로 만들어 준다.
   처음에는 저장소의 data.json(공유 데이터)을 보여 주고, 고친 내용은 이 브라우저(localStorage)에만 저장한다. */
(() => {
  const KEY = 'purchase-contracts:draft', MAIN = 'purchase-contracts:v1', copy = v => JSON.parse(JSON.stringify(v));
  let shared = null, mine = null, subs = [];
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY) ?? localStorage.getItem(MAIN)); } catch { return null; } };
  const cur = () => mine || shared;
  const put = () => { mine.at = new Date().toISOString(); localStorage.setItem(KEY, JSON.stringify(mine)); };   // 저장 공간이 없으면 오류로 화면에 알린다
  const merge = (a, p) => { for (const k in p) a[k] = p[k] && typeof p[k] === 'object' && !Array.isArray(p[k]) ? merge(a[k] && typeof a[k] === 'object' ? a[k] : {}, p[k]) : p[k]; return a; };
  const snap = c => ({empty:false, metadata:{fromCache:false}, docs:Object.entries(cur()[c]).map(([id, d]) => ({id, exists:true, data:() => copy(d)}))});
  const one = (c, id) => ({id, exists:id in cur()[c], data:() => copy(cur()[c][id])});
  const fire = () => { subs.forEach(f => f()); bar(); };
  const write = (c, fn) => { const old = mine; mine = copy(cur()); fn(mine[c]); try { put(); } catch (e) { mine = old; fire(); throw e; } fire(); };
  const load = fetch('../data.json', {cache:'no-cache'}).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => { shared = d; mine = read(); if (mine && (!mine.contracts || !mine.templates)) mine = null; bar(); });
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
  const when = s => { const d = new Date(s), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}.${p(d.getMonth()+1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
  function bar() {
    const el = document.getElementById('store'); if (!el || !shared) return;
    const b = document.createElement('b'), s = document.createElement('span'); el.replaceChildren(b, s);
    if (!mine) { b.textContent = `공유 데이터 ${when(shared.updated)} 기준`; s.textContent = '시안에서 고친 내용은 이 브라우저에 따로 저장되며 기존 화면에는 영향이 없습니다.'; return; }
    const newer = mine.updated !== shared.updated;
    b.textContent = `내 변경 사항 적용 중 · ${when(mine.at)}`;
    s.textContent = newer ? `새 공유 데이터(${when(shared.updated)})가 있습니다.` : '시안 3개가 함께 쓰며 기존 화면에는 영향이 없습니다.';
    const btn = document.createElement('button'); btn.className = 'btn sm'; btn.textContent = newer ? '새 공유 데이터 적용' : '공유 데이터로 초기화'; btn.onclick = reset; el.append(btn);
  }
  function reset() {
    const d = document.getElementById('dlg'); d.className = '';
    d.innerHTML = '<h2>공유 데이터로 초기화할까요?</h2><p>이 브라우저의 변경 사항이 삭제되며 복구할 수 없습니다. 필요하면 먼저 엑셀로 내보내세요.</p><div class="btns"><button class="btn" data-act="dlgx">취소</button><button class="btn solid" id="dok">초기화</button></div>';
    d.showModal(); document.getElementById('dok').onclick = () => { d.close(); localStorage.setItem(KEY, '0'); mine = null; fire(); };
  }
  addEventListener('storage', e => { if (e.key === KEY && shared) { mine = read(); fire(); } });          // 다른 탭에서 고친 내용
})();
