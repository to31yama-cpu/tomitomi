// スマホとパソコンを自動でそろえる。自分のGitHubの非公開の置き場所に、暗号にした記録だけを置く
// data/core・tracks・deals は記録、p/ は写真1枚ずつ。鍵と合言葉はこの端末の localStorage（cloud）だけに置く
const Cloud = (() => {
  const API = 'https://api.github.com', NAME = 'akiya-note-data', PARTS = ['core', 'tracks', 'deals'], te = new TextEncoder(), td = new TextDecoder();
  const mem = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { return null; } };
  let cfg = mem('cloud'), key = null, app = null, running = null, timer = 0, dirty = false, again = false, idle = 0, hold = 0, fails = 0, state = { t: '', bad: false };
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }, un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const say = (t, bad = false) => { state = { t, bad }; app?.status(state); };
  class Stop extends Error { constructor(kind, text) { super(text); this.kind = kind; } }

  // 暗号（AES-GCM 256）。場所の名前も一緒に固めて、別のファイルとのすり替えに気づけるようにする
  const open = k => crypto.subtle.importKey('raw', un64(k), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const pipe = async (u, s) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(s)).arrayBuffer());
  async function lock(path, u, zip) {
    const z = zip && typeof CompressionStream !== 'undefined', body = z ? await pipe(u, new CompressionStream('gzip')) : u, iv = crypto.getRandomValues(new Uint8Array(12)), plain = new Uint8Array(body.length + 1); plain[0] = z ? 1 : 0; plain.set(body, 1);
    const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(path) }, key, plain)), o = new Uint8Array(16 + c.length); o.set(te.encode('AKN1')); o.set(iv, 4); o.set(c, 16); return o;
  }
  async function unlock(path, u, k = key) {
    if (td.decode(u.subarray(0, 4)) !== 'AKN1') throw new Stop('key', '置き場所の中身を読めませんでした');
    let p; try { p = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(4, 16), additionalData: te.encode(path) }, k, u.subarray(16))); } catch { throw new Stop('key', '暗号の鍵が、もう1台の端末と違います。つなぎ直してください'); }
    return p[0] === 1 ? pipe(p.subarray(1), new DecompressionStream('gzip')) : p.subarray(1);
  }

  // GitHub とのやりとり
  async function call(path, { method = 'GET', body, raw, c = cfg, ok = [] } = {}) {
    let r; try { r = await fetch(API + path, { method, cache: 'no-store', signal: AbortSignal.timeout(60000), headers: { Authorization: 'Bearer ' + c.t, Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) }); } catch { throw new Stop('net', '電波がないときは、つながったらそろえます'); }
    const x = r.headers.get('github-authentication-token-expiration'); if (x && c === cfg && cfg) { const d = Date.parse(x.replace(' UTC', 'Z').replace(' ', 'T')); if (d && d !== cfg.exp) { cfg.exp = d; mem('cloud', cfg); } }
    if (r.ok) return raw ? new Uint8Array(await r.arrayBuffer()) : r.json();
    if (ok.includes(r.status)) return null;
    if (r.status === 401) throw new Stop('auth', 'GitHubの鍵が使えなくなっています。鍵を作り直してください');
    const wait = +r.headers.get('retry-after') || (r.headers.get('x-ratelimit-remaining') === '0' ? Math.max(60, +r.headers.get('x-ratelimit-reset') - Date.now() / 1000) : 0);
    if (r.status === 429 || wait) throw Object.assign(new Stop('wait', 'GitHubの制限のため、少し待ってから続けます'), { wait: wait || 90 });
    if (r.status === 403) { const m = await r.json().catch(() => ({})); if (/rate limit/i.test(m.message || '')) throw Object.assign(new Stop('wait', 'GitHubの制限のため、少し待ってから続けます'), { wait: 90 }); throw new Stop('auth', '鍵に書き込みの許可がありません。鍵を作り直してください'); }
    if (r.status === 404) throw new Stop('auth', `GitHubに「${NAME}」が見つかりません。置き場所か鍵を確かめてください`);
    if (r.status === 409 || r.status === 422) throw new Stop('again', '');
    throw new Stop('net', 'GitHubの調子が悪いようです。あとでもう一度そろえます');
  }
  const at = (c = cfg) => `/repos/${encodeURIComponent(c.o)}/${NAME}`;
  async function tree(c = cfg) { const t = await call(`${at(c)}/git/trees/${encodeURIComponent(c.b)}?recursive=1`, { c, ok: [404, 409] }); return new Map((t?.tree || []).filter(x => x.type === 'blob').map(x => [x.path, x.sha])); }
  const get = (sha, c = cfg) => call(`${at(c)}/git/blobs/${sha}`, { raw: true, c });
  async function put(path, u, sha) { const r = await call(`${at()}/contents/${path}`, { method: 'PUT', body: { message: '記録を更新', content: b64(u), branch: cfg.b, ...(sha ? { sha } : {}) } }); return r.content.sha; }

  // 中身が同じかどうか。並び順と直した時刻の違いは数えない
  const canon = v => Array.isArray(v) ? (v.some(x => Array.isArray(x) || typeof x === 'number') ? '[' + v.map(canon).join() + ']' : '[' + v.map(canon).sort().join() + ']')
    : v && typeof v === 'object' ? '{' + Object.keys(v).filter(k => k !== 'upd' && k !== 'ft' && v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join() + '}' : JSON.stringify(v) ?? 'null';
  const print = async v => b64(new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(canon(v)))));
  const short = d => Object.fromEntries(Object.entries(d || {}).map(([k, c]) => [k, [c.at, c.rows?.length, c.u || 0]])), face = (n, v) => print(n === 'deals' ? short(v) : v);

  async function once() {
    key ||= await open(cfg.k); if (dirty) dirty0 = true; dirty = false; await app.refresh();
    const files = await tree(), seen = mem('cloudSeen') || {}, far = {}, d = {}; let got = null;
    for (const n of PARTS) { const sha = files.get(`data/${n}`); if (sha && sha !== seen[n]?.sha) { say('受け取っています…'); far[n] = JSON.parse(td.decode(await unlock(`data/${n}`, await get(sha)))); d[n] = far[n]; } }
    if (Object.keys(d).length) { if (app.busy()) throw new Stop('busy', ''); got = await app.absorb(d); }
    const mine = await app.parts(); let sent = 0;
    for (const n of PARTS) {
      const sha = files.get(`data/${n}`), f = await face(n, mine[n]); if (sha && !far[n] && seen[n]?.f === f) continue;
      if (!(far[n] && await face(n, far[n]) === f)) {
        if (!sha && !Object.keys(mine[n]).length) continue;
        if (got?.odd) throw new Stop('odd', 'もう1台のアプリが新しい版です。このアプリを開き直してください');
        // 両方の端末が送り合いを続けないように、手で直していないのに送るのは3回まで
        if (sha && !dirty0 && idle >= 3) continue; idle = dirty0 ? 0 : idle + 1;
        say('送っています…'); files.set(`data/${n}`, await put(`data/${n}`, await lock(`data/${n}`, te.encode(JSON.stringify(mine[n])), true), sha)); sent++;
      }
      seen[n] = { sha: files.get(`data/${n}`), f }; mem('cloudSeen', seen);
    }
    dirty0 = false;
    // 写真は1枚ずつ。届いていない物を受け取り、まだ置いていない物を送る
    const have = new Set(await app.photos.keys()), want = app.photos.want(), down = want.filter(p => !have.has(p) && files.has('p/' + p)), up = want.filter(p => have.has(p) && !files.has('p/' + p)); let k = 0;
    for (const p of down) { say(`写真を受け取っています ${++k}/${down.length}`); const u = await unlock('p/' + p, await get(files.get('p/' + p))), n = u[0]; await app.photos.put(p, new Blob([u.subarray(1 + n)], { type: td.decode(u.subarray(1, 1 + n)) })); if (k % 5 === 0 || k === down.length) app.photos.show(); }
    k = 0;
    for (const p of up) {
      if (dirty) { again = true; break; }
      say(`写真を送っています ${++k}/${up.length}`); const b = await app.photos.get(p); if (!b) continue; const ty = te.encode(b.type || 'image/jpeg'), body = new Uint8Array(await b.arrayBuffer()), u = new Uint8Array(1 + ty.length + body.length); u[0] = ty.length; u.set(ty, 1); u.set(body, 1 + ty.length);
      try { await put('p/' + p, await lock('p/' + p, u, false)); } catch (e) { if (e.kind !== 'again') throw e; again = true; break; }
    }
    return { got, sent, photos: down.length };
  }
  let dirty0 = true;
  function sync() {
    if (!cfg || !app) return Promise.resolve(); if (running) { again = true; return running; }
    clearTimeout(timer); if (hold > Date.now()) { plan(hold - Date.now()); return Promise.resolve(); }
    if (dirty) dirty0 = true;
    const c = cfg; key ||= null;
    running = (async () => {
      let next = 30000;
      try { for (let i = 0; ; i++) { again = false; try { const r = await once(); if (c !== cfg) return; fails = 0; if (r.got?.n || r.photos) app.arrived(r); break; } catch (e) { if (e.kind !== 'again' || i > 4) throw e; await new Promise(r => setTimeout(r, 400 * (i + 1) + Math.random() * 600)); } }
        mem('cloudAt', Date.now()); say('ok'); if (again || dirty) next = 1500;
      } catch (e) {
        if (c !== cfg) return; fails++;
        if (e.kind === 'busy') { next = 3000; say('入力が終わったら、そろえます'); }
        else if (e.kind === 'wait') { hold = Date.now() + e.wait * 1000; next = e.wait * 1000; say(e.message, true); }
        else if (e.kind === 'again') { next = 8000; say('もう1台とそろえています…'); }
        else { next = /auth|key|odd/.test(e.kind) ? 600000 : Math.min(300000, 15000 * fails); say(e.kind ? e.message : 'そろえられませんでした。あとでもう一度試します', e.kind !== 'net'); if (!e.kind) console.error(e); if (/auth|key/.test(e.kind) && fails === 1) app.toast(e.message); }
      } finally { running = null; if (cfg) plan(next); }
    })(); return running;
  }
  function plan(ms) { clearTimeout(timer); if (cfg && !document.hidden) timer = setTimeout(sync, ms); }
  // 記録が変わったら少し待ってから送る
  function poke() { if (!cfg) return; dirty = true; if (!running) plan(2500); }

  // つなぐ
  const pack = (c = cfg) => 'AKN1.' + b64(te.encode(JSON.stringify([c.o, c.t, c.k]))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  function unpack(s) { try { const m = /AKN1\.([\w-]+)/.exec(s), a = JSON.parse(td.decode(un64(m[1].replace(/-/g, '+').replace(/_/g, '/')))); return a.length === 3 && a.every(x => typeof x === 'string') && un64(a[2]).length === 32 ? { o: a[0], t: a[1], k: a[2] } : null; } catch { return null; } }
  async function look(c) {
    const r = await call(at(c), { c }); if (!r.private) throw new Stop('open', `「${NAME}」が公開になっています。GitHubで「Private」に変えてから、もう一度つないでください`);
    if (r.permissions && !r.permissions.push) throw new Stop('auth', '鍵に書き込みの許可がありません。「Contents」を「Read and write」にしてください'); c.b = r.default_branch || 'main'; return tree(c);
  }
  function use(c) { cfg = c; key = null; idle = 0; hold = 0; fails = 0; dirty0 = true; mem('cloudSeen', null); mem('cloudAt', null); mem('cloud', cfg); return sync(); }
  async function first(token) {
    const c = { t: token.trim() }; if (!/^(github_pat_|ghp_)\w{20,}$/.test(c.t)) throw new Stop('form', '鍵は「github_pat_」で始まる文字です。もう一度コピーしてください');
    c.o = (await call('/user', { c })).login; const files = await look(c); if ([...files.keys()].some(p => /^(data|p)\//.test(p))) throw new Stop('has', 'この置き場所は、もう別の端末で使っています。「もう1台がつながっている」から、QRコードでつないでください');
    c.k = b64(crypto.getRandomValues(new Uint8Array(32))); use(c);
  }
  async function join(text) {
    const c = unpack(text); if (!c) throw new Stop('form', 'つなぐためのコードではありません。もう1台の画面に出ているコードを使ってください');
    const files = await look(c), n = PARTS.find(n => files.has(`data/${n}`)); if (n) await unlock(`data/${n}`, await get(files.get(`data/${n}`), c), await open(c.k)); use(c);
  }
  // 鍵だけ作り直したとき
  async function renew(token) { const c = { ...cfg, t: token.trim() }; delete c.exp; if (!/^(github_pat_|ghp_)\w{20,}$/.test(c.t)) throw new Stop('form', '鍵は「github_pat_」で始まる文字です。もう一度コピーしてください'); if ((await call('/user', { c })).login !== c.o) throw new Stop('form', `「${c.o}」のGitHubで作った鍵を入れてください`); await look(c); use(c); }
  function off() { cfg = key = null; clearTimeout(timer); for (const k of ['cloud', 'cloudSeen', 'cloudAt']) mem(k, null); say(''); }
  function start(a) {
    app = a; document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); else { clearTimeout(timer); if (dirty) sync(); } }); addEventListener('online', () => sync()); if (cfg) sync();
  }
  return { NAME, start, sync, poke, first, join, renew, off, pack, canon, get on() { return !!cfg; }, get owner() { return cfg?.o; }, get state() { return state; }, get at() { return mem('cloudAt'); }, get exp() { return cfg?.exp; } };
})();
