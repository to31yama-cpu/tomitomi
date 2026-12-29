// 地図、現在地、通った道
const MapView = (() => {
  const $ = i => document.getElementById(i);
  const LOOK = { '見つけた': ['見', '#0f4396'], '持ち主を調査中': ['調', '#8a5a00'], '連絡中': ['連', '#7a2f9e'], '話が進行中': ['進', '#0b7355'], '見送り': ['済', '#6b7280'] };
  let live, hi, tags, map, pins = {}, me, ring, pos = null, watch = null, shown = true, follow = false, placing = null, tracks = {}, lines, rec = null, lock = null, hooks, unsaved = 0, firstFix = true;
  const mem = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } };
  const dist = (a, b) => L.latLng(a[0], a[1]).distanceTo([b[0], b[1]]);
  const cut = (a, b) => { const d = dist(a, b); return d > 300 || (b[2] - a[2] > 60000 && d > 100); };
  // 取り込んだ道は区切り（brk）を持つ。このアプリで録った道は間のあき方で区切る
  function segs(t) { const p = t.pts, b = t.brk && new Set(t.brk), s = []; p.forEach((x, i) => i && !(b ? b.has(i) : cut(p[i - 1], x)) ? s.at(-1).push(x) : s.push([x])); return s; }
  const km = t => segs(t).reduce((n, s) => n + s.reduce((m, x, i) => i ? m + dist(s[i - 1], x) : 0, 0), 0) / 1000;

  function init(h) {
    hooks = h;
    let v; try { v = JSON.parse(mem('view')); } catch {}
    map = L.map('map', { zoomControl: false, maxZoom: 19 }).setView(v ? [v[0], v[1]] : [36.2, 138.2], v ? v[2] : 5);
    const by = '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">国土地理院</a>';
    const T = (n, x) => L.tileLayer(`https://cyberjapandata.gsi.go.jp/xyz/${n}/{z}/{x}/{y}.${x}`, { maxNativeZoom: 18, maxZoom: 19, minZoom: 5, attribution: by, crossOrigin: true });
    const base = { '地図': T('std', 'png'), '写真': T('seamlessphoto', 'jpg') };
    let kind = mem('base') === '写真' ? '写真' : '地図'; base[kind].addTo(map);
    const label = () => $('baseB').textContent = kind === '地図' ? '写真' : '地図';
    label();
    $('baseB').onclick = () => { base[kind].remove(); kind = kind === '地図' ? '写真' : '地図'; base[kind].addTo(map); mem('base', kind); label(); };
    map.attributionControl.setPrefix(false);
    lines = L.layerGroup().addTo(map); live = L.layerGroup().addTo(map); hi = L.layerGroup().addTo(map); tags = L.layerGroup().addTo(map);
    map.on('moveend', () => { const c = map.getCenter(); mem('view', JSON.stringify([c.lat, c.lng, map.getZoom()])); });
    map.on('dragstart', () => { follow = false; $('meB').setAttribute('aria-pressed', false); });
    $('meB').onclick = () => { follow = true; $('meB').setAttribute('aria-pressed', true); if (pos) map.setView(pos, Math.max(map.getZoom(), 17)); locate(); };
    $('recB').onclick = () => rec ? stop() : hooks.ask();
    $('trackX').onclick = () => { hi.clearLayers(); $('trackNow').hidden = true; };
    $('zin').onclick = () => map.zoomIn(); $('zout').onclick = () => map.zoomOut();
    $('roads').value = mem('roads') || 'today';
    $('roads').onchange = () => { mem('roads', $('roads').value); drawRoads(); };
    $('placeOk').onclick = () => {
      // 広い地図のまま決めて、家から遠い所に刺さるのを防ぐ
      if (map.getZoom() < 15 && !placing.sure) { placing.sure = true; return hooks.toast('地図を大きくして、家に合わせてください。もう一度押すと、このまま決めます'); }
      const c = map.getCenter(), id = placing.id; endPlace(); hooks.placed(id, +c.lat.toFixed(6), +c.lng.toFixed(6));
    };
    $('placeNo').onclick = () => { endPlace(); hooks.unplaced(); };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { flush(); if (!rec) rest(); }
      else if (rec) { keepOn(); relocate(); } else if (mem('geo') && shown) locate();
    });
    addEventListener('pagehide', flush);
    if (mem('geo')) { follow = !v; locate(); }
    state();
  }
  // 現在地
  function locate() {
    if (watch !== null) return;
    if (!navigator.geolocation) return hooks.toast('この端末では現在地を使えません');
    watch = navigator.geolocation.watchPosition(fix, bad, { enableHighAccuracy: true, maximumAge: 2000, timeout: 30000 });
  }
  // 記録していない間は、地図を見ているときだけ現在地を取る（電池のため）
  function rest() { if (watch !== null) navigator.geolocation.clearWatch(watch); watch = null; }
  function relocate() { if (watch !== null) navigator.geolocation.clearWatch(watch); watch = null; locate(); }
  function bad(e) {
    if (e.code === 1) {
      $('geoNo').hidden = false;
      navigator.geolocation.clearWatch(watch); watch = null;
      follow = false; $('meB').setAttribute('aria-pressed', false);
      if (rec) stop(true);
    } else if (!pos) hooks.toast('現在地がまだ取れません。空の見える場所で少し待ってください');
  }
  function fix(g) {
    const { latitude: a, longitude: b, accuracy: c } = g.coords;
    mem('geo', '1'); $('geoNo').hidden = true; pos = [a, b];
    if (!me) {
      ring = L.circle(pos, { radius: c, weight: 1, color: '#1a73e8', fillOpacity: .12, interactive: false }).addTo(map);
      me = L.marker(pos, { icon: L.divIcon({ className: 'me', iconSize: [20, 20] }), interactive: false, zIndexOffset: 900 }).addTo(map);
    }
    me.setLatLng(pos); ring.setLatLng(pos).setRadius(c);
    if (follow && !placing) firstFix ? map.setView(pos, Math.max(map.getZoom(), 17)) : map.panTo(pos);
    if (follow) firstFix = false;
    hooks.moved(pos, c);
    if (rec) add([+a.toFixed(6), +b.toFixed(6), Date.now()], c);
  }
  // 通った道
  function add(p, acc) {
    if (!rec.pts.length && acc <= 50) hooks.toast('記録を始めました。画面をつけたままにしてください');
    if (acc > 50) return state('位置の精度が低いため待っています');
    const l = rec.pts.at(-1);
    if (l && dist(l, p) < Math.max(6, acc / 3)) return state();
    rec.pts.push(p);
    if (++unsaved >= 5 || rec.pts.length < 3) flush();
    drawLive(); state();
  }
  function flush() { if (rec && unsaved) { unsaved = 0; Store.put('tracks', rec.id, { ...rec, pts: [...rec.pts] }).catch(() => { unsaved = 1; hooks.toast('通った道を保存できませんでした。端末の空き容量を確かめてください'); }); } }
  function start() {
    if (!navigator.geolocation) return hooks.toast('この端末では現在地を使えません');
    rec = { id: 't' + Date.now().toString(36), start: Date.now(), pts: [] }; tracks[rec.id] = rec; unsaved = 0;
    follow = true; $('meB').setAttribute('aria-pressed', true); relocate(); keepOn(); state();
    if ($('roads').value === 'none') { $('roads').value = 'today'; mem('roads', 'today'); }
    state();
  }
  function stop(quiet) {
    const r = rec; r.end = Date.now(); unsaved = 1; flush(); rec = null;
    if (r.pts.length < 2) { delete tracks[r.id]; Store.del('tracks', r.id).catch(() => {}); if (!quiet) hooks.toast('動いた記録がなかったため、保存しませんでした'); }
    else hooks.toast(`${km(r).toFixed(1)}kmの道を保存しました`);
    lock?.release().catch(() => {}); lock = null; drawRoads(); state(); hooks.changed(); if (!shown) rest();
  }
  async function keepOn() { try { lock = await navigator.wakeLock.request('screen'); } catch { lock = null; } }
  function state(msg) {
    $('recB').textContent = rec ? '記録を止める' : '道を記録する';
    $('recB').classList.toggle('on', !!rec);
    $('recT').hidden = !rec;
    if (rec) $('recT').textContent = msg || (!rec.pts.length ? '現在地を待っています…' : '') || `記録中 ${km(rec).toFixed(2)}km`;
  }
  const isToday = t => new Date(t).toDateString() === new Date().toDateString();
  function line(t, to) {
    const td = isToday(t.start);
    for (const s of segs(t)) if (s.length > 1) {
      const ll = s.map(p => [p[0], p[1]]);
      L.polyline(ll, { color: '#fff', weight: 9, opacity: .8, interactive: false }).addTo(to);
      L.polyline(ll, { color: td ? '#d4331a' : '#1a5fd0', weight: 5, opacity: td ? .95 : .65, interactive: false }).addTo(to);
    }
  }
  // 記録中は今の道だけ引き直す（過去の道まで毎回引くと電池を使うため）
  function drawLive() { live.clearLayers(); if (rec && $('roads').value !== 'none') line(rec, live); }
  function drawRoads() {
    const m = $('roads').value; lines.clearLayers(); drawLive();
    if (m === 'none') return;
    for (const t of Object.values(tracks).sort((a, b) => a.start - b.start)) {
      if (t === rec || (!isToday(t.start) && (m === 'today' || (m === 'month' && Date.now() - t.start > 30 * 864e5)))) continue;
      line(t, lines);
    }
  }
  // 家のピン
  function houses(all, due, card, show = () => true) {
    const H = Object.fromEntries(Object.entries(all).filter(([, h]) => show(h)));
    for (const id in pins) if (!H[id] || H[id].lat == null) { pins[id].remove(); delete pins[id]; }
    for (const id in H) {
      const h = H[id]; if (h.lat == null) continue;
      const [g, c] = LOOK[h.status] || LOOK['見つけた'];
      const icon = L.divIcon({ className: 'pin' + (due(h) ? ' duep' : ''), html: `<i style="background:${c}"><b>${g}</b></i>`, iconSize: [36, 44], iconAnchor: [18, 41], popupAnchor: [0, -40] });
      if (!pins[id]) pins[id] = L.marker([h.lat, h.lng], { icon, title: h.addr }).bindPopup(() => card(id), { minWidth: 210, maxWidth: 270, autoPanPaddingTopLeft: [12, 76], autoPanPaddingBottomRight: [12, 12] }).addTo(map);
      else { pins[id].setLatLng([h.lat, h.lng]).setIcon(icon); if (pins[id].isPopupOpen()) pins[id].getPopup().update(); }
    }
  }
  function place(id, h) {
    placing = { id }; follow = false; $('meB').setAttribute('aria-pressed', false); map.closePopup();
    $('placing').hidden = $('placeActs').hidden = false; $('mapActs').hidden = true; map.invalidateSize({ pan: false });
    if (h?.lat != null) map.setView([h.lat, h.lng], 18); else if (pos) map.setView(pos, 18);
  }
  function endPlace() { placing = null; $('placing').hidden = $('placeActs').hidden = true; $('mapActs').hidden = false; map.invalidateSize({ pan: false }); }
  return {
    init, houses, place, km,
    show(on) { shown = on; if (on) { map.invalidateSize(); if (mem('geo')) locate(); } else if (!rec) rest(); },
    here: () => pos, start, segs, get recording() { return !!rec; }, liveId: () => rec?.id,
    track: id => tracks[id],
    // 道を1本だけ目立たせて、全体が入る大きさにする
    showTrack(id) {
      const t = tracks[id]; if (!t) return; follow = false; $('meB').setAttribute('aria-pressed', false); hi.clearLayers(); map.closePopup(); map.invalidateSize({ pan: false });
      const all = [];
      for (const s of segs(t)) { const ll = s.map(p => [p[0], p[1]]); all.push(...ll); L.polyline(ll, { color: '#fff', weight: 11, opacity: .95, interactive: false }).addTo(hi); L.polyline(ll, { color: '#d4331a', weight: 6, interactive: false }).addTo(hi); }
      [[t.pts[0], '発'], [t.pts.at(-1), '着']].forEach(([p, x]) => L.marker([p[0], p[1]], { interactive: false, icon: L.divIcon({ className: 'goal', html: x, iconSize: [26, 26] }) }).addTo(hi));
      map.fitBounds(L.latLngBounds(all), { paddingTopLeft: [36, 150], paddingBottomRight: [36, 70], maxZoom: 18, animate: false });
      $('trackT').textContent = hooks.trackName(t); $('trackNow').hidden = false;
    },
    // 道から家までの近さ（m）
    near(t, a, b) {
      const R = Math.PI / 180 * 6371000, c = Math.cos(a * Math.PI / 180); let m = Infinity;
      for (const s of segs(t)) for (let i = 0; i < s.length; i++) {
        const x = (s[i][1] - b) * R * c, y = (s[i][0] - a) * R; if (i) { const [px, py] = q, dx = x - px, dy = y - py, l = dx * dx + dy * dy, k = l ? Math.max(0, Math.min(1, -(px * dx + py * dy) / l)) : 0; m = Math.min(m, Math.hypot(px + k * dx, py + k * dy)); }
        var q = [x, y];
      }
      return m;
    },
    look: (p, z = 18) => map.setView(p, Math.max(z, map.getZoom())),
    focus(h, id) { follow = false; $('meB').setAttribute('aria-pressed', false); map.setView([h.lat, h.lng], 18); pins[id]?.openPopup(); },
    setTracks(t) { tracks = rec ? { ...t, [rec.id]: rec } : t; drawRoads(); },
    tracks: () => Object.values(tracks).filter(t => t !== rec && t.pts?.length > 1).sort((a, b) => b.start - a.start),
    async drop(id) { await Store.del('tracks', id); delete tracks[id]; hi.clearLayers(); $('trackNow').hidden = true; drawRoads(); },
    roads(v) { $('roads').value = v; mem('roads', v); drawRoads(); }, roadsNow: () => $('roads').value,
    center: () => { const c = map.getCenter(); return [c.lat, c.lng]; }, zoom: () => map.getZoom(),
    // 売り物件の値札
    sales(list, card) {
      tags.clearLayers();
      for (const [id, s, t] of list) L.marker([s.lat, s.lng], { title: s.addr, zIndexOffset: 800, icon: L.divIcon({ className: 'tag' + (s.about ? ' about' : ''), html: `<b>${t}</b>`, iconSize: [0, 0] }) }).bindPopup(() => card(id), { minWidth: 210, maxWidth: 270, autoPanPaddingTopLeft: [12, 76], autoPanPaddingBottomRight: [12, 12], offset: [0, -26] }).addTo(tags);
    },
    // ピンの位置から町名と市町村の番号を調べる（国土地理院）
    async where(a, b) {
      try { const r = await fetch(`https://mreversegeocoder.gsi.go.jp/reverse-geocoder/LonLatToAddress?lat=${a}&lon=${b}`, { signal: AbortSignal.timeout(5000) }); const x = (await r.json()).results, n = x?.lv01Nm; return { town: n && n !== '－' ? n : '', muni: x?.muniCd ? String(x.muniCd).padStart(5, '0') : '' }; } catch { return { town: '', muni: '' }; }
    }
  };
})();
