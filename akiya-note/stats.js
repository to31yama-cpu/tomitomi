// まとめ・分析の数字を作る（画面とは切り離しておく）
const Stats = (() => {
  const two = n => String(n).padStart(2, '0');
  const day = t => { const d = new Date(t); return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); };
  const RESULT = ['留守', '話せた', '断られた', '手紙を入れた', '近所で聞いた', '外観だけ確認'];
  const town = h => h.town || /^(.*?(?:丁目|町(?=\d|$|\s)|大字[^\d\s]+|字[^\d\s]+))/.exec(h.addr || '')?.[1] || '町名なし';
  function make(H, tracks, km, from, to) {
    const on = d => d && d >= from && d <= to, hs = Object.entries(H);
    const o = { km: 0, walks: 0, found: 0, visits: 0, met: 0, asked: 0, talks: 0, result: Object.fromEntries(RESULT.map(r => [r, 0])), week: Array.from({ length: 7 }, () => [0, 0]), hour: {}, days: {}, towns: {} };
    const D = d => o.days[d] ||= { km: 0, found: 0, visits: 0 };
    for (const t of tracks) { const d = day(t.start); if (!on(d)) continue; const k = km(t); o.km += k; o.walks++; D(d).km += k; }
    for (const [, h] of hs) {
      const T = o.towns[town(h)] ||= { houses: 0, visits: 0, met: 0, key: 0, going: 0 };
      T.houses++; if (h.status === '話が進行中') T.going++;
      if (h.made && on(day(h.made))) { o.found++; D(day(h.made)).found++; }
      for (const v of h.visits || []) {
        if (!on(v.date)) continue;
        o.visits++; D(v.date).visits++; T.visits++; o.result[v.result] = (o.result[v.result] || 0) + 1;
        const met = v.result === '話せた' || v.result === '断られた', asked = met || v.result === '留守';
        if (met) { o.met++; T.met++; } if (asked) {
          o.asked++; const [y, m, d] = v.date.split('-').map(Number), w = new Date(y, m - 1, d).getDay();
          o.week[w][0]++; if (met) o.week[w][1]++;
          if (v.at) { const h = new Date(v.at).getHours(); (o.hour[h] ||= [0, 0])[0]++; if (met) o.hour[h][1]++; }
        }
      }
      for (const t of h.talks || []) if (on(t.date)) { o.talks++; if (t.key) T.key++; }
    }
    o.status = {}; for (const [, h] of hs) o.status[h.status] = (o.status[h.status] || 0) + 1;
    return o;
  }
  // 表計算ソフトで開くための CSV。式として動く文字は無害にする
  const cell = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const csv = rows => '\uFEFF' + rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
  return { make, csv, day, town, RESULT };
})();
