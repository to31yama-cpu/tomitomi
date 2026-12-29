// 営業の計算と文面。画面とは切り離しておく
const Work = (() => {
  // 仲介手数料の上限（税込・円）。price は税抜の売買価格（円）
  function fee(price) {
    if (!(price > 0)) return null;
    const base = price <= 2e6 ? price * .05 : price <= 4e6 ? price * .04 + 2e4 : price * .03 + 6e4, normal = Math.floor(base * 1.1 + 1e-6);
    return { normal, special: price <= 8e6 ? Math.max(330000, normal) : null };
  }
  // 収支。金額は万円、割合は%
  function deal(c) {
    const n = k => Calc.num(c?.[k]) || 0, buy = n('buy'), fix = n('fix'), cost = buy * n('costp') / 100, all = buy + fix + cost, o = { all, cost };
    if (n('rent') && all) { const year = n('rent') * 12, real = year * (1 - n('vac') / 100) * (1 - n('run') / 100); o.gross = buy ? year / buy * 100 : null; o.net = real / all * 100; o.year = real; o.back = real > 0 ? all / real : null; }
    if (n('sell') && all) { o.gain = n('sell') * (1 - n('sellp') / 100) - all; o.gainp = o.gain / all * 100; }
    return o;
  }
  // 見込みの目安。理由も返す
  const day = (d, t) => Math.round((new Date(t) - new Date(d)) / 864e5);
  const last = h => [...(h.visits || []), ...(h.contacts || []), ...(h.talks || [])].map(x => x.date).concat(h.made ? [Stats.day(h.made)] : []).filter(Boolean).sort().at(-1) || '';
  function score(h) {
    if (h.stop || h.status === '見送り') return { n: 0, rank: '対象外', why: [h.stop ? '連絡を断られている' : '見送り'] };
    let n = 0; const why = [], add = (c, p, t) => { if (c) { n += p; why.push(t); } }, w = h.info?.want || '', cs = h.contacts || [];
    add(h.status === '話が進行中', 35, '話が進行中'); add(h.status === '連絡中', 10, '連絡中');
    add(/売りたい|貸したい|売っても|ゆずりたい/.test(w), 30, '持ち主に気持ちがある'); add(w === '迷っている', 12, '持ち主が迷っている'); add(/今はその気がない/.test(w), -20, '今はその気がない');
    add(cs.some(c => /つながった|返事あり/.test(c.result)), 15, '連絡がついた'); add(!!h.phone, 10, '電話がわかる'); add(!!h.owner, 8, '持ち主の名前がわかる'); add((h.talks || []).some(t => t.key), 10, '持ち主につながる話がある');
    const s = (h.checks || []).filter(x => ['郵便受けがいっぱい', '電気メーターが停止', '雨戸が閉まったまま', '草木が伸び放題', 'カーテンがない', '表札がない'].includes(x)).length; add(s, Math.min(15, s * 5), `空き家のサイン${s}個`);
    add((h.checks || []).includes('前の道に車が入れる'), 4, '車が入れる'); add(Object.values(h.damage || {}).filter(x => x === '傷み大').length >= 2, -8, '傷みが大きい');
    return { n: Math.max(0, Math.min(100, n)), rank: n >= 45 ? '高' : n >= 20 ? '中' : '低', why };
  }
  // 回る順。今いる場所から近い順につなぎ、行ったり来たりを減らす
  function order(from, pts, far) {
    const d = (a, b) => far([a.lat, a.lng], [b.lat, b.lng]), rest = [...pts], o = []; let p = from;
    while (rest.length) { let k = 0; if (p) rest.forEach((x, i) => { if (d(p, x) < d(p, rest[k])) k = i; }); p = rest.splice(k, 1)[0]; o.push(p); }
    const all = from ? [from, ...o] : o;
    for (let loop = 0, up = true; up && loop < 50; loop++) { up = false;
      for (let i = 1; i < all.length - 1; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i - 1], b = all[i], c = all[j], e = all[j + 1]; if (d(a, c) + (e ? d(b, e) : 0) < d(a, b) + (e ? d(c, e) : 0) - .01) { all.splice(i, j - i + 1, ...all.slice(i, j + 1).reverse()); up = true; } } }
    let km = 0; for (let i = 1; i < all.length; i++) km += d(all[i - 1], all[i]) / 1000;
    return { list: from ? all.slice(1) : all, km };
  }
  // iPhoneやGoogleのカレンダーに入れるファイル。同じ家をもう一度入れると上書きになる
  function ics(rows, stamp = new Date()) {
    const e = s => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'), en = new TextEncoder();
    const fold = l => { let o = '', n = 0; for (const c of l) { const b = en.encode(c).length; if (n + b > 73) { o += '\r\n '; n = 1; } o += c; n += b; } return o; };
    const st = stamp.toISOString().replace(/[-:]|\.\d+/g, ''), next = d => { const [y, m, x] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, x + 1)).toISOString().slice(0, 10).replace(/-/g, ''); };
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//akiya-note//JP', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', ...rows.flatMap(([id, h]) => ['BEGIN:VEVENT', `UID:${id}@akiya-note`, `DTSTAMP:${st}`, `SEQUENCE:${Math.floor(stamp / 1000) % 2147483647}`, `DTSTART;VALUE=DATE:${h.nextDate.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${next(h.nextDate)}`, `SUMMARY:${e((h.nextWhat || '訪問') + '　' + h.addr)}`, `LOCATION:${e(h.addr)}`, ...(h.lat != null ? [`GEO:${h.lat};${h.lng}`] : []), ...(h.note ? [`DESCRIPTION:${e(h.note)}`] : []), 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${e(h.nextWhat || '訪問')}`, 'TRIGGER:PT8H', 'END:VALARM', 'END:VEVENT']), 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
  }
  // 持ち主への手紙。名乗り（会社・氏名・目的）を先に書く
  const LETTER = { first: 'はじめての手紙', again: '2通目', met: '話せたあとのお礼' };
  function letter(kind, h, me, date) {
    const who = `${h.owner || '所有者'}　様`, place = h.addr.split('　')[0], co = me.co || '（会社名）', nm = me.name || '（氏名）', self = `${co}の${nm}`;
    const body = {
      first: `突然のお手紙で失礼いたします。${self}と申します。\n「${place}」の建物について、売却や賃貸などのご相談を承りたく、お便りいたしました。\n\n近くを回っている際にこちらのお住まいを拝見し、もし今お使いでなければ、何かお手伝いできることがあるのではと思い、筆をとりました。\n\n・売る、貸す、しばらくそのままにする、どのご相談でも承ります\n・建物の片付けや傷みのご心配も、そのままお聞かせください\n・ご相談だけで費用をいただくことはありません\n\nご関心がございましたら、下記までご連絡ください。ご不要の場合もお知らせいただければ、今後のご連絡は差し控えます。\n行き違いやお間違いがございましたら、どうかご容赦ください。`,
      again: `先日お手紙を差し上げました、${self}です。\n「${place}」の売却や賃貸のご相談について、あらためてご案内いたします。\n\nお忙しいところ、重ねてのお便りとなり恐れ入ります。すぐに決めるお話でなくても、固定資産税や管理のご負担など、気になることだけでもお聞かせください。\n\nご不要の場合は、その旨をお知らせいただければ、今後のご連絡は差し控えます。`,
      met: `先日はお時間をいただき、ありがとうございました。${self}です。\n「${place}」について伺ったお話をもとに、お役に立てることを整理しております。\n\n気になる点や、ご家族とご相談になりたいことがございましたら、いつでもご連絡ください。ご都合のよい日に、あらためて伺います。` }[kind];
    return `${who}\n\n${body}\n\n${date}\n${[me.addr, co, me.lic, nm, me.tel && '電話　' + me.tel, me.mail].filter(Boolean).join('\n')}`;
  }
  return { fee, deal, score, last, day, order, ics, letter, LETTER };
})();
