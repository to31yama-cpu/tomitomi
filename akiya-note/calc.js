// 入力した数字から目安を出す計算
const Calc = (() => {
  const num = s => { const n = parseFloat(String(s ?? '').normalize('NFKC').replace(/[,\s]/g, '')); return Number.isFinite(n) && n > 0 ? n : null; };
  // 1978、昭和53、S53、平成元年 などを西暦にする
  function year(s) {
    const t = String(s ?? '').normalize('NFKC').replace('元', '1'), m = /(\d{4})/.exec(t);
    if (m) return +m[1] >= 1800 && +m[1] <= 2100 ? +m[1] : null;
    const w = /(明治|大正|昭和|平成|令和|[MTSHR])\s*(\d{1,2})/i.exec(t);
    return w ? { 明: 1867, 大: 1911, 昭: 1925, 平: 1988, 令: 2018, M: 1867, T: 1911, S: 1925, H: 1988, R: 2018 }[w[1][0].toUpperCase()] + +w[2] : null;
  }
  const tsubo = m2 => m2 / 3.305785;
  const man = n => n >= 100 ? Math.round(n).toLocaleString('ja-JP') : String(+n.toFixed(1));
  // 目安の一覧 [見出し, 値, 補足]
  function notes(i = {}, now = new Date().getFullYear()) {
    const o = [], land = num(i.land), bldg = num(i.bldg), y = year(i.built), r = num(i.rosenka), h = num(i.hyoka), b = num(i.bairitsu), price = num(i.price), road = num(i.road);
    if (y && y <= now) o.push(['築年数', `約${now - y}年`, y <= 1981 ? '旧耐震の可能性。1981年6月より前の建築確認かを確認' : '']);
    if (land && r) o.push(['路線価での評価', `約${man(land * r / 10)}万円`, '路線価×土地の広さ。形や奥行きの補正なし'], ['公示地価なみの目安', `約${man(land * r / 8)}万円`, '路線価は公示地価の8割が目安とされるため、0.8で割った額']);
    if (h && b) o.push(['倍率での評価', `約${man(h * b)}万円`, '固定資産税評価額×倍率']);
    if (price && land) o.push(['土地の坪あたり', `約${man(price / tsubo(land))}万円`, '希望額÷土地の坪数。建物の価値は分けていません']);
    if (road && road < 4) o.push(['前の道', '4m未満', '建て替えで敷地を下げる必要があるか、役所で確認']);
    return o;
  }
  return { num, year, tsubo, man, notes };
})();
