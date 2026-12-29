// まとめ・分析の画面を作る。数字は stats.js から受け取る
const Summary = ({ E, fmt, Calc, long, lastVisit }) => {
  const W = '日月火水木金土', n1 = x => x.toFixed(1), pc = (a, b) => b ? Math.round(a / b * 100) + '%' : '–';
  const bar = (label, n, max, text, note = '') => `<div class="bar"><span>${E(label)}</span><i><u style="width:${max ? Math.max(n ? 2 : 0, n / max * 100) : 0}%"></u></i><b>${E(text ?? n)}</b>${note ? `<small>${E(note)}</small>` : ''}</div>`;
  const box = (t, sub, body, cls = '') => `<section class="box ${cls}"><h2>${t}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}${body}</section>`;
  function kpi(s) {
    return `<dl class="kpi"><div><dt>歩いた・走った道</dt><dd>${n1(s.km)}<em>km</em></dd><small>${s.walks}本</small></div><div><dt>見つけた家</dt><dd>${s.found}<em>軒</em></dd></div><div><dt>訪問</dt><dd>${s.visits}<em>回</em></dd></div><div><dt>会えた割合</dt><dd>${s.asked ? Math.round(s.met / s.asked * 100) : '–'}<em>${s.asked ? '%' : ''}</em></dd><small>${s.asked}回のうち${s.met}回</small></div><div><dt>近所の話</dt><dd>${s.talks}<em>件</em></dd></div></dl>`;
  }
  // 日ごとの道の長さ。棒を押すとその日の数字が出る
  function days(s, list) {
    const max = Math.max(...list.map(d => s.days[d]?.km || 0), .1), step = Math.ceil(list.length / 6);
    return `<div class="cols" role="group" aria-label="日ごとの道の長さ">${list.map((d, i) => { const x = s.days[d] || { km: 0, found: 0, visits: 0 }, t = `${fmt(d)}　${n1(x.km)}km・見つけた家${x.found}軒・訪問${x.visits}回`; return `<button data-day="${E(t)}" title="${E(t)}" aria-label="${E(t)}"><u style="height:${x.km / max * 100}%"></u>${(list.length - 1 - i) % step ? '' : `<span>${+d.slice(5, 7)}/${+d.slice(8)}</span>`}</button>`; }).join('')}</div><p class="read" id="dayT" role="status">いちばん長い日は${n1(max > .1 ? max : 0)}km。棒を押すと、その日の数字が出ます。</p>`;
  }
  function charts(s, STATUS, list) {
    const mr = Math.max(...Object.values(s.result), 1), ms = Math.max(...STATUS.map(x => s.status[x] || 0), 1);
    const hours = Object.keys(s.hour).map(Number).sort((a, b) => a - b), towns = Object.entries(s.towns).sort((a, b) => b[1].houses - a[1].houses || b[1].visits - a[1].visits);
    return box('家の状況', '期間に関係なく、今の数', STATUS.map(x => bar(x, s.status[x] || 0, ms, (s.status[x] || 0) + '軒')).join(''))
      + box('訪問の結果', '', Object.entries(s.result).map(([k, n]) => bar(k, n, mr, n + '回')).join(''))
      + box('日ごとの道', '', days(s, list), 'w2')
      + box('会えた割合・曜日', '留守・話せた・断られたの合計のうち、会えた割合', [1, 2, 3, 4, 5, 6, 0].map(i => { const [a, m] = s.week[i]; return bar(W[i] + '曜', a ? m / a : 0, 1, pc(m, a), a ? `${a}回のうち${m}回` : '訪問なし'); }).join(''))
      + box('会えた割合・時間', 'その日のうちに記録した訪問だけ', hours.length ? hours.map(h => { const [a, m] = s.hour[h]; return bar(h + '時台', a ? m / a : 0, 1, pc(m, a), `${a}回のうち${m}回`); }).join('') : '<p class="sub">まだ記録がありません。</p>')
      + box('町ごと', '家の数は今の合計。訪問と話は選んだ期間。手がかりは、持ち主につながる話の数', towns.length ? `<div class="scroll"><table><thead><tr><th>町</th><th>家</th><th>進行中</th><th>訪問</th><th>会えた</th><th>手がかり</th></tr></thead><tbody>${towns.map(([t, x]) => `<tr><td>${E(t)}</td><td>${x.houses}</td><td>${x.going}</td><td>${x.visits}</td><td>${x.met}</td><td>${x.key}</td></tr>`).join('')}</tbody></table></div>` : '<p class="sub">まだ家がありません。</p>', 'w2');
  }
  // 日報：その日の道・家・訪問・話を、そのまま送れる文にする
  function report(d, H, tracks, km, hm) {
    const hs = Object.values(H), day = t => Stats.day(t), T = tracks.filter(t => day(t.start) === d).sort((a, b) => a.start - b.start), o = [`${fmt(d)}の活動`];
    o.push('', `■ 回った道　合計${n1(T.reduce((n, t) => n + km(t), 0))}km`); T.forEach(t => o.push(`・${hm(t.start)}〜${hm(t.end || t.pts.at(-1)[2])}　${n1(km(t))}km${t.name ? '　' + t.name : ''}`)); if (!T.length) o.push('・記録なし');
    const f = hs.filter(h => h.made && day(h.made) === d); o.push('', `■ 見つけた家　${f.length}軒`); f.forEach(h => o.push('・' + h.addr + (h.info?.kind ? `（${h.info.kind}）` : '')));
    const v = hs.flatMap(h => (h.visits || []).filter(x => x.date === d).map(x => [h, x])); o.push('', `■ 訪問　${v.length}件`); v.forEach(([h, x]) => o.push(`・${h.addr}：${x.result}${x.memo ? '。' + x.memo : ''}`));
    const k = hs.flatMap(h => (h.talks || []).filter(x => x.date === d).map(x => [h, x])); o.push('', `■ 近所の話　${k.length}件`); k.forEach(([h, x]) => o.push(`・${h.addr}（${x.from}）：${x.memo}`));
    const ct = hs.flatMap(h => (h.contacts || []).filter(x => x.date === d).map(x => [h, x])); if (ct.length) { o.push('', `■ 持ち主への連絡　${ct.length}件`); ct.forEach(([h, x]) => o.push(`・${h.addr}：${x.how}・${x.result}${x.memo ? '。' + x.memo : ''}`)); }
    const nx = hs.filter(h => h.status !== '見送り' && !h.stop && h.nextDate > d).sort((a, b) => a.nextDate.localeCompare(b.nextDate)).slice(0, 5); o.push('', '■ これからの予定'); nx.forEach(h => o.push(`・${fmt(h.nextDate)}　${h.addr}　${h.nextWhat || '訪問'}`)); if (!nx.length) o.push('・なし');
    return o.join('\n');
  }
  // 家の表（パソコン用）。[見出し, 値, 並べる値]
  const est = h => { const n = Calc.num(h.info?.land), r = Calc.num(h.info?.rosenka); return n && r ? n * r / 10 : null; };
  const risk = x => !x ? '' : x.in ? x.t || 'あり' : x.near ? 'すぐ近く' : '色なし';
  const COLS = [
    ['住所', h => h.addr], ['状況', h => h.status], ['次の予定', h => fmt(h.nextDate), h => h.nextDate || '9'], ['訪問', h => (h.visits || []).length, h => (h.visits || []).length],
    ['前回の結果', h => { const v = lastVisit(h); return v ? `${fmt(v.date)} ${v.result}` : ''; }, h => lastVisit(h)?.date || ''], ['近所の話', h => (h.talks || []).length, h => (h.talks || []).length],
    ['種別', h => h.info?.kind || ''], ['土地㎡', h => h.info?.land || '', h => Calc.num(h.info?.land) || 0], ['建った年', h => h.info?.built || '', h => Calc.year(h.info?.built) || 0], ['売値 万円', h => h.info?.price || '', h => Calc.num(h.info?.price) || 0],
    ['路線価の評価 万円', h => est(h) ? Calc.man(est(h)) : '', h => est(h) || 0], ['前の道', h => h.info?.road ? h.info.road + 'm' : ''], ['洪水', h => risk(h.area?.flood)], ['土砂', h => risk(h.area?.slide)], ['見つけた日', h => h.made ? fmt(Stats.day(h.made)) : '', h => h.made || 0]];
  function table(H, sort) {
    const [i, up] = sort, key = COLS[i][2] || COLS[i][1], r = Object.entries(H).sort(([, a], [, b]) => { const x = key(a), y = key(b); return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'ja')) * (up ? 1 : -1); });
    return `<table class="big"><thead><tr>${COLS.map(([t], k) => `<th aria-sort="${k === i ? up ? 'ascending' : 'descending' : 'none'}"><button data-col="${k}">${t}${k === i ? up ? ' ▲' : ' ▼' : ''}</button></th>`).join('')}</tr></thead><tbody>${r.map(([id, h]) => `<tr>${COLS.map(([, f], k) => `<td>${k ? E(f(h)) : `<button data-id="${E(id)}">${E(h.addr)}</button>`}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }
  function csv(kind, H, tracks, km, INFO, hm) {
    const hs = Object.entries(H), iso = t => t ? Stats.day(t) : '';
    if (kind === 'houses') { const f = INFO.flatMap(([, x]) => x); return [['番号', '住所', '町', '状況', '緯度', '経度', '見つけた日', '次の予定', 'すること', 'メモ', '訪問回数', '前回の訪問', '前回の結果', '近所の話', '持ち主', '電話', '持ち主メモ', '空き家のサイン・場所', '傷み', 'タグ', '見込み', '連絡お断り', ...f.map(([, t, u]) => t + (typeof u === 'string' && u ? `（${u}）` : '')), '路線価の評価（万円）', '標高m', '洪水', '土砂災害', '津波', '高潮'], ...hs.map(([id, h]) => { const v = lastVisit(h), a = h.area || {}; return [id, h.addr, Stats.town(h), h.status, h.lat, h.lng, iso(h.made), h.nextDate, h.nextDate ? h.nextWhat : '', h.note, (h.visits || []).length, v?.date, v?.result, (h.talks || []).length, h.owner, h.phone, h.ownerNote, (h.checks || []).join('・'), Object.entries(h.damage || {}).map(x => x.join(' ')).join('・'), (h.tags || []).join('・'), Work.score(h).rank, h.stop ? 'はい' : '', ...f.map(([k]) => h.info?.[k]), est(h) ? Math.round(est(h) * 10) / 10 : '', a.elev, risk(a.flood), risk(a.slide), risk(a.tsunami), risk(a.tide)]; })]; }
    if (kind === 'visits') return [['日付', '時刻', '住所', '町', '種類', '結果・だれから', '確かさ', '内容', '持ち主につながる'], ...hs.flatMap(([, h]) => [...(h.visits || []).map(v => [v.date, v.at ? hm(v.at) : '', h.addr, Stats.town(h), '訪問', v.result, '', v.memo, '']), ...(h.talks || []).map(t => [t.date, '', h.addr, Stats.town(h), '近所の話', t.from + (t.who ? ' ' + t.who : ''), t.sure, t.memo, t.key ? 'はい' : '']), ...(h.contacts || []).map(c => [c.date, '', h.addr, Stats.town(h), '連絡（' + c.how + '）', c.result, '', c.memo, ''])]).sort((a, b) => a[0] < b[0] ? 1 : -1)];
    return [['日付', '開始', '終了', '長さkm', '名前', 'メモ', '記録したアプリ', '点の数'], ...tracks.map(t => [iso(t.start), hm(t.start), hm(t.end || t.pts.at(-1)[2]), km(t).toFixed(2), t.name, t.memo, t.src || 'このアプリ', t.pts.length])];
  }
  return { kpi, charts, report, table, csv };
};
