// 画面と記録の操作
{
const $=i=>document.getElementById(i);
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const STATUS=['見つけた','持ち主を調査中','連絡中','話が進行中','見送り'];
const SIGNS=['郵便受けがいっぱい','電気メーターが停止','雨戸が閉まったまま','草木が伸び放題','カーテンがない','表札がない'];
const SITE=['前の道に車が入れる','駐車できる','坂・階段がある','道路が狭い','隣家と近い'];
const PARTS=['屋根','外壁','窓・雨戸','塀・庭木'],LEVEL=['良い','少し傷み','傷み大'];
const RESULT=['留守','話せた','手紙を入れた','外観だけ確認','近所で聞いた','断られた'];
const two=n=>String(n).padStart(2,'0');
const today=(d=new Date())=>d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate());
const plus=n=>{const d=new Date();d.setDate(d.getDate()+n);return today(d)};
const fmt=s=>{const m=/^(\d{4})-(\d\d)-(\d\d)$/.exec(s||'');if(!m)return '';const d=new Date(+m[1],m[2]-1,+m[3]);return `${+m[2]}/${+m[3]}（${'日月火水木金土'[d.getDay()]}）`};
const nid=p=>p+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const at=h=>h.lat!=null?h.lat+','+h.lng:h.addr;
const map=h=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(at(h));

let H={},P={},spot=null,view='map',chain=Promise.resolve(),filter='すべて',sort='plan',cur=null,loaded=false,tt;
const now=()=>H[location.hash.slice(1)];
const active=h=>h.status!=='見送り';
const isDue=h=>active(h)&&h.nextDate&&h.nextDate<=today();
const toast=t=>{$('toast').textContent=t;$('toast').hidden=false;clearTimeout(tt);tt=setTimeout(()=>$('toast').hidden=true,3500)};

// patchがnullなら削除
function save(id,patch){
  const before=H[id];
  if(patch===null)delete H[id];else H[id]={...before,...patch};
  const full=H[id];
  stale();
  const run=chain.then(()=>patch===null?Store.del('houses',id):Store.put('houses',id,full));
  chain=run.catch(()=>{});
  render();
  return run.then(()=>true,()=>{if(before)H[id]=before;else delete H[id];toast('保存できませんでした。端末の空き容量を確かめてください');render();return false});
}
function render(){
  const h=now();if(!h&&/^#(map|list)$/.test(location.hash))view=location.hash.slice(1);
  $('mapv').hidden=!!h||view!=='map';$('list').hidden=!!h||view!=='list';$('detail').hidden=!h;$('bar').hidden=!h;$('tabs').hidden=!!h;
  document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',!h&&b.dataset.tab===view));
  MapView.houses(H,isDue,card);
  h?detail(h):list();
  if(h)survey(location.hash.slice(1));
}
function card(id){const h=H[id],d=document.createElement('div');
  d.innerHTML=`<b>${E(h.addr)}</b><br>${E(h.status)}${active(h)&&h.nextDate?`<br><span class="${isDue(h)?'hot':''}">${fmt(h.nextDate)} ${E(h.nextWhat||'訪問')}</span>`:''}<div class="two"><button data-id="${E(id)}">詳しく</button><button class="main" data-vis="${E(id)}">訪問を記録</button></div>`;return d}
const hm=t=>{const d=new Date(t);return d.getHours()+':'+two(d.getMinutes())};
function trackList(){const t=MapView.tracks();$('tracks').innerHTML=t.map(x=>`<div class="track"><span>${fmt(today(new Date(x.start)))} ${hm(x.start)}〜${hm(x.end||x.pts.at(-1)?.[2]||x.start)}　<b>${MapView.km(x.pts).toFixed(1)}km</b></span><button class="del" data-track="${E(x.id)}">削除</button></div>`).join('')||'<p class="sub">まだありません。地図の「道の記録を始める」で残せます。</p>'}
function list(){
  trackList();backupNote();
  const all=Object.entries(H),due=all.filter(([,h])=>isDue(h)).sort((a,b)=>a[1].nextDate.localeCompare(b[1].nextDate));
  $('due').textContent=loaded?due.length:'–';
  $('route').hidden=!due.length;
  if(due.length)$('route').href='https://www.google.com/maps/dir//'+due.slice(0,9).map(([,h])=>encodeURIComponent(at(h))).join('/');
  $('filters').innerHTML=['すべて','今日まで',...STATUS].map(f=>{const n=all.filter(([,h])=>f==='すべて'||(f==='今日まで'?isDue(h):h.status===f)).length;return `<button data-f="${f}" aria-pressed="${f===filter}">${f} ${n}</button>`}).join('');
  const q=$('q').value.trim().toLowerCase();
  const rows=all.filter(([,h])=>(filter==='すべて'||(filter==='今日まで'?isDue(h):h.status===filter))&&(!q||[h.addr,h.note,h.owner,h.phone,h.ownerNote,...Object.values(h.info||{}),...(h.visits||[]).map(v=>v.memo),...(h.talks||[]).flatMap(t=>[t.memo,t.who])].join(' ').toLowerCase().includes(q)))
    .sort(([,a],[,b])=>active(b)-active(a)||(sort==='near'?(dist(a)??1e9)-(dist(b)??1e9):sort==='new'?(b.made||0)-(a.made||0):0)||(a.nextDate||'9').localeCompare(b.nextDate||'9')||(b.made||0)-(a.made||0));
  $('houses').innerHTML=rows.map(([id,h])=>{const v=lastVisit(h);return `<button class="house" data-id="${E(id)}"><span class="thumb">${h.photos?.length?`<img data-pid="${E(h.photos.find(p=>h.photoInfo?.[p]?.kind==='外観')||h.photos[0])}" alt="">`:'<svg><use href="#i-list"/></svg>'}</span><span><span class="plate">${E(h.addr)}</span><span class="meta"><b>${E(h.status)}</b>${active(h)&&h.nextDate?`<span class="${isDue(h)?'hot':''}">${fmt(h.nextDate)} ${E(h.nextWhat||'訪問')}${h.nextDate<today()?'・予定を過ぎています':''}</span>`:''}${v?`<span class="sub">前回 ${fmt(v.date)} ${E(v.result)}</span>`:'<span class="sub">訪問はまだ</span>'}${h.lat==null?'<span class="sub">ピンなし</span>':dist(h)!=null?`<span class="sub">${long(dist(h))}</span>`:''}${(h.todos||[]).some(t=>!t.done)?`<span class="sub">やること ${h.todos.filter(t=>!t.done).length}</span>`:''}</span></span></button>`}).join('')
    ||`<p class="empty sub">${!loaded?'読み込み中…':all.length?'あてはまる家がありません':'気になる空き家を見つけたら、地図の「家にピンを刺す」で登録できます。'}</p>`;
  pics();
}
const sorted=h=>[...(h.visits||[])].sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id));
const lastVisit=h=>sorted(h)[0];
const chips=(arr,on,key)=>`<div class="chips">${arr.map(x=>`<button data-${key}="${x}" aria-pressed="${on.includes(x)}">${x}</button>`).join('')}</div>`;
const sec=(id,title,right,body)=>`<section id="s-${id}"><div class="head"><h2>${title}</h2>${right||''}</div>${body}</section>`;
const btn=(form,t)=>`<button data-form="${form}">${t}</button>`;
const dl=rows=>`<dl>${rows.map(([k,v,n])=>`<div><dt>${E(k)}</dt><dd>${E(v)}${n?`<small>${E(n)}</small>`:''}</dd></div>`).join('')}</dl>`;
// 物件の情報（値は h.info に足す）
const INFO=[
 ['物件',[['kind','種別',['戸建て','土地だけ','店舗つき','長屋','その他']],['want','持ち主の気持ち',['まだ聞いていない','売りたい','貸したい','売っても貸してもよい','ゆずりたい','迷っている','今はその気がない']],['price','売値の希望','万円'],['rent','家賃の希望','万円/月']]],
 ['建物',[['built','建った年','','1978 や 昭和53'],['bldg','建物の広さ','㎡'],['plan','間取り','','4DK'],['floors','階数',['平屋','2階建て','3階建て以上']],['struct','構造',['木造','軽量鉄骨','鉄骨','鉄筋コンクリート','不明']],['parking','駐車できる台数','台']]],
 ['土地と道',[['land','土地の広さ','㎡'],['front','道に接する長さ','m'],['road','前の道の幅（実測）','m'],['rights','権利の注意','','私道、借地、共有など']]],
 ['設備',[['water','水道',['公営水道','井戸','なし','不明']],['sewer','排水',['公共下水','浄化槽','くみ取り','不明']],['gas','ガス',['都市ガス','プロパン','なし','不明']]]],
 ['税の評価',[['rosenka','路線価','千円/㎡'],['hyoka','土地の固定資産税評価額','万円'],['bairitsu','評価倍率','倍']]]];
const infoRows=i=>INFO.flatMap(([,f])=>f).filter(([k])=>i?.[k]).map(([k,t,u])=>[t,i[k]+(typeof u==='string'&&u&&Calc.num(i[k])?u:''),(k==='land'||k==='bldg')&&Calc.num(i[k])?`約${Calc.tsubo(Calc.num(i[k])).toFixed(1)}坪`:'']);
const infoForm=i=>INFO.map(([g,f])=>`<fieldset><legend>${g}</legend>${f.map(([k,t,u,ph])=>`<label>${t}${Array.isArray(u)?`<select name="${k}" id="f-${k}"><option value="">未入力</option>${opt(u,i?.[k])}</select>`:`${u?`（${u}）`:''}<input name="${k}" id="f-${k}" maxlength="60" ${u?'inputmode="decimal"':''} placeholder="${ph||''}" value="${E(i?.[k])}">`}</label>`).join('')}</fieldset>`).join('');
function infoSec(h){const r=infoRows(h.info),n=Calc.notes(h.info);
  return sec('info','物件の情報',btn('info',r.length?'編集':'入れる'),(r.length?dl(r):'<p class="sub">わかった所だけ入れます。広さと路線価を入れると、評価の目安も出ます。</p>')+(n.length?`<h3>計算した目安</h3>${dl(n)}`:''))}
// 近所の人から聞いた話（h.talks に足す）
const FROM=['向かい','右隣','左隣','裏の家','自治会','お店','通りがかりの人','その他'],SURE=['直接見聞き','人づて','はっきりしない'];
const talks=h=>[...(h.talks||[])].sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id));
const talkSec=h=>sec('talks','近所の話',btn('talk','話を足す'),talks(h).map(t=>`<button class="talk" data-talk="${E(t.id)}"><b>${E(t.from)}${t.who?` ${E(t.who)}`:''}</b><span class="sub">${fmt(t.date)}・${E(t.sure)}</span><p>${E(t.memo)}</p>${t.key?'<span class="key">持ち主につながる話</span>':''}</button>`).join('')||'<p class="sub">いつから空いているか、持ち主はどこにいるかなど、聞いた話をそのまま残せます。</p>');
// 周辺データ（h.area に足す）。ピンの場所が変わったら調べ直す
const looking=new Set(),tried=new Set();
const fresh=h=>h.area&&h.area.lat===h.lat&&h.area.lng===h.lng;
async function survey(id,force){
  const h=H[id];
  if(!h||h.lat==null||looking.has(id)||(!force&&(tried.has(id)||(fresh(h)&&!h.area.err?.length))))return;
  if(!navigator.onLine){if(force)toast('電波のある所で押してください');return}
  looking.add(id);tried.add(id);if(now()===h)detail(h);
  const a=await Area.look(h.lat,h.lng).catch(()=>null);
  looking.delete(id);
  const c=H[id];if(!c)return;
  if(!a||c.lat!==a.lat||c.lng!==a.lng){if(now()===c)detail(c);return}
  // 取れなかった項目は、同じ場所の前の結果を残す
  if(fresh(c))for(const k of [...a.err])if(c.area[k]!==undefined){a[k]=c.area[k];a.err=a.err.filter(x=>x!==k)}
  if(a.err.length===6&&!fresh(c)){if(now()===c)detail(c);if(force)toast('調べられませんでした。電波のある所でもう一度押してください');return}
  await save(id,{area:a});
}
const wet=(x,t)=>!x?null:x.in?[t,x.t+'の想定','区域の中'] : x.near?[t,'すぐ近くに区域','約20m以内']:[t,'色なし',''];
function areaRows(h){const a=h.area,o=[];if(!fresh(h))return o;
  (a.roads||[]).forEach((r,i)=>o.push([i?'近くの道':'いちばん近い道','幅 '+r.width,`${r.kind}・ピンから約${r.d}m${!i&&r.w<2&&r.d<=20?'。幅4m未満なら建て替えの条件を役所で確認':''}`]));
  if(a.roads&&!a.roads.length)o.push(['近い道','60m以内に見つかりません','']);
  if(a.elev!=null)o.push(['標高',a.elev+'m','']);
  o.push(wet(a.flood,'洪水（想定最大）'),a.slide&&(a.slide.in?['土砂災害',a.slide.t,'区域の中']:a.slide.near?['土砂災害','すぐ近くに区域','約20m以内']:['土砂災害','色なし','']),wet(a.tsunami,'津波'),wet(a.tide,'高潮'));
  return o.filter(Boolean)}
const NAME={roads:'道路',elev:'標高',flood:'洪水',slide:'土砂災害',tsunami:'津波',tide:'高潮'};
function areaSec(h,id){const r=areaRows(h),busy=looking.has(id);
  return sec('area','周辺データ',h.lat!=null?`<button data-go="survey"${busy?' disabled':''}>${busy?'調べています…':r.length?'調べ直す':'調べる'}</button>`:'',(h.lat==null?'<p class="sub">ピンを刺すと、道の幅や災害の区域を自動で調べます。</p>':r.length?dl(r)+`<p class="sub">${fmt(today(new Date(h.area.at)))}に取得。${h.area.err?.length?`${h.area.err.map(k=>NAME[k]).join('・')}は取れませんでした。`:''}道の幅は歩道を含むおおよその区分です。「色なし」は公表された区域の外という意味で、安全とは限りません。取引の前に役所で確かめてください。</p>`:busy?'<p class="sub">公的なデータを見に行っています。</p>':`<p class="sub">${tried.has(id)?'今回は取れませんでした。電波のある所で「調べる」を押してください。':'まだ調べていません。'}</p>`)
  +`<h3>路線価・地価を見る</h3><p class="sub">路線価は自動で取れる無料の公的データがないため、下の地図で見て「物件の情報」に入れてください。評価の目安は自動で計算します。</p><p class="chips links"><button data-go="copyaddr">住所をコピー</button><a href="https://www.chikamap.jp/chikamap/" target="_blank" rel="noopener">全国地価マップ</a><a href="https://www.rosenka.nta.go.jp/" target="_blank" rel="noopener">国税庁の路線価図</a><a href="https://www.reinfolib.mlit.go.jp/" target="_blank" rel="noopener">不動産情報ライブラリ</a>${h.lat!=null?`<a href="https://disaportal.gsi.go.jp/hazardmap/maps/index.html?ll=${+h.lat}%2C${+h.lng}&z=16&base=pale" target="_blank" rel="noopener">重ねるハザードマップ</a>`:''}</p>
  <p class="sub credit">出典：<a href="https://github.com/gsi-cyberjapan/gsimaps-vector-experiment" target="_blank" rel="noopener">国土地理院ベクトルタイル提供実験</a>、国土地理院の標高データ、<a href="https://disaportal.gsi.go.jp/" target="_blank" rel="noopener">ハザードマップポータルサイト</a>（加工して表示）</p>`)}
const TODO=['登記を調べる','役所で道路を確認する','水道・下水を確認する','路線価を見る','持ち主に手紙を出す','近所にもう一度聞く'];
const todoSec=h=>{const t=h.todos||[],n=TODO.filter(x=>!t.some(y=>y.t===x));return sec('todo','やること',btn('todo','足す'),(t.map(x=>`<div class="todo"><button data-todo="${E(x.id)}" aria-pressed="${!!x.done}"><i></i><span>${E(x.t)}</span></button><button class="del" data-todel="${E(x.id)}" aria-label="${E(x.t)}を消す">消す</button></div>`).join('')||'<p class="sub">押すと、この家のやることに入ります。</p>')+(n.length?`<div class="chips" style="margin-top:10px">${n.map(x=>`<button data-toadd="${x}">＋ ${x}</button>`).join('')}</div>`:''))};
let jumpX=0;
function detail(h){
  jumpX=$('body').querySelector('.jump .chips')?.scrollLeft||0;
  const ck=h.checks||[],dm=h.damage||{},ph=h.photos||[];
  const y=scrollY;
  const f=h.info||{},one=[['種別',f.kind],['土地',f.land&&Calc.num(f.land)&&`${f.land}㎡`],['建った年',f.built],['売値',f.price&&Calc.num(f.price)&&`${f.price}万円`],['家賃',f.rent&&Calc.num(f.rent)&&`${f.rent}万円`],['道の幅',f.road?f.road+(Calc.num(f.road)?'m（実測）':''):fresh(h)&&h.area.roads?.[0]?.d<=20&&h.area.roads[0].width]].filter(x=>x[1]);
  const JUMP=[['next','予定'],['visits','訪問'],['talks','近所の話'],['photos','写真'],['info','物件'],['area','周辺'],['look','外観'],['owner','持ち主']];
  const top=ph.find(p=>h.photoInfo?.[p]?.kind==='外観')||ph[0];
  $('body').innerHTML=`<div class="hero${top?'':' no'}"><button class="back" data-go="back"><svg><use href="#i-back"/></svg>${view==='map'?'地図':'一覧'}へ戻る</button>${top?`<button class="big" data-photo="${E(top)}" aria-label="代表の写真を大きく見る"><img data-pid="${E(top)}" alt="代表の写真"></button>`:''}</div>
<div class="wrap title"><h1 class="plate addr">${E(h.addr)}</h1>
${one.length?`<p class="facts">${one.map(([k,v])=>`<b><span>${k}</span>${E(v)}</b>`).join('')}</p>`:''}
${h.note?`<p class="pre" style="margin-top:10px">${E(h.note)}</p>`:''}
<h3>いまの状況</h3>${chips(STATUS,[h.status],'st')}
<p class="chips links" style="margin-top:12px">${h.lat!=null?'<button data-go="focus">地図で見る</button>':''}<button data-go="repin">${h.lat!=null?'ピンの位置を直す':'ピンを刺す'}</button><a href="${E(map(h))}" target="_blank" rel="noopener">Googleマップ</a></p></div>
<div class="jump"><div class="chips scroll">${JUMP.map(([k,t])=>`<button data-jump="${k}">${t}</button>`).join('')}</div></div><div class="wrap">`
+sec('next','次の予定',btn('next',h.nextDate?'変更':'決める'),!active(h)?'<p class="sub">見送りのため、予定はありません</p>':h.nextDate?`<p class="next ${isDue(h)?'hot':''}">${fmt(h.nextDate)} ${E(h.nextWhat||'訪問')}</p>`:'<p class="sub">まだ決まっていません</p>')
+todoSec(h)
+sec('visits','訪問の記録',`<span class="sub">${(h.visits||[]).length}回</span>`,sorted(h).map(v=>`<button class="visit" data-visit="${E(v.id)}"><span class="sub">${fmt(v.date)}</span><span><b>${E(v.result)}</b><p>${E(v.memo)}</p></span></button>`).join('')||'<p class="sub">まだありません</p>')
+talkSec(h)
+sec('photos','写真','<label class="file">写真を追加<input type="file" id="photo" accept="image/*" multiple></label>',`<div class="photos">${ph.map(p=>`<button data-photo="${E(p)}" aria-label="${E(h.photoInfo?.[p]?.kind||'写真')}を大きく見る"><img data-pid="${E(p)}" alt="${E(h.photoInfo?.[p]?.kind||'現地の写真')}">${h.photoInfo?.[p]?.kind?`<span>${E(h.photoInfo[p].kind)}</span>`:''}</button>`).join('')||'<p class="sub none">外観、前の道、傷んだ所を撮っておくと後で比べられます</p>'}</div>`)
+infoSec(h)
+areaSec(h,location.hash.slice(1))
+sec('look','外観の調査','',`<p class="sub">道路から見える範囲で確認します。押すと記録されます。</p>
<h3>空き家のサイン</h3>${chips(SIGNS,ck,'ck')}
<h3>傷みぐあい</h3>${PARTS.map(p=>`<div class="dam"><span>${p}</span><div role="group" aria-label="${p}">${LEVEL.map(l=>`<button data-part="${p}" data-l="${l}" aria-pressed="${dm[p]===l}">${l}</button>`).join('')}</div></div>`).join('')}
<h3>場所の条件</h3>${chips(SITE,ck,'ck')}`)
+sec('owner','持ち主',btn('owner','編集'),h.owner||h.phone||h.ownerNote?`<p><b>${E(h.owner||'名前は不明')}</b></p>${h.phone?`<p><a class="tel" href="tel:${E(h.phone.replace(/[^\d+]/g,''))}">${E(h.phone)}</a></p>`:''}<p class="pre">${E(h.ownerNote)}</p>`:'<p class="sub">まだわかっていません</p>')
+`<section class="chips"><button data-go="copy">記録をコピー</button><button data-form="house">住所・メモを編集</button><button class="del" data-form="del">この家を削除</button></section></div>`;
  const jx=jumpX;$('body').querySelector('.jump .chips').scrollLeft=jx;scrollTo(0,y);pics();
}

// 写真は見える所に来た物だけ読む（枚数が増えても重くならないように）
const eye=new IntersectionObserver(es=>es.forEach(async e=>{if(!e.isIntersecting)return;const i=e.target,p=i.dataset.pid;eye.unobserve(i);
  if(!P[p]){const b=await Store.get('photos',p).catch(()=>null);if(!b){i.alt='写真を読めませんでした';return}P[p]||=URL.createObjectURL(b)}i.src=P[p]}),{rootMargin:'300px'});
function pics(){document.querySelectorAll('img[data-pid]:not([src])').forEach(i=>P[i.dataset.pid]?i.src=P[i.dataset.pid]:eye.observe(i))}
const dropPic=async p=>{await Store.del('photos',p).catch(()=>{});if(P[p])URL.revokeObjectURL(P[p]);delete P[p]};
const opt=(a,v)=>a.map(x=>`<option${x===v?' selected':''}>${x}</option>`).join('');
// 写真：先に撮ってから、どの家の物かを選ぶ
const SHOT=['外観','前の道','庭・塀','傷み','室内','設備','書類','その他'];
let shots=[];
const far=(a,b)=>{const r=Math.PI/180,x=(b[1]-a[1])*r*Math.cos((a[0]+b[0])/2*r),y=(b[0]-a[0])*r;return Math.hypot(x,y)*6371000};
const dist=h=>{const p=MapView.here();return p&&h.lat!=null?far(p,[h.lat,h.lng]):null};
const long=m=>m==null?'':m<1000?`${Math.round(m/10)*10}m`:`${(m/1000).toFixed(1)}km`;
async function addPhotos(id,fs,kind){
  let n=0;
  for(const f of fs){toast(`写真を保存中 ${n+1}/${fs.length}`);const p=nid('p');
    try{await Store.put('photos',p,await shrink(f));const c=H[id];
      if(!c||!await save(id,{photos:[...(c.photos||[]),p],photoInfo:{...c.photoInfo,[p]:{kind:kind||'',memo:'',at:Date.now()}}})){await dropPic(p);break}n++}
    catch{await dropPic(p);break}}
  toast(n===fs.length?`写真を${n}枚保存しました`:`${fs.length}枚のうち${n}枚を保存しました。残りはもう一度選んでください`);
  return n;
}
function pickHouse(fs){
  shots=fs;const near=Object.entries(H).map(([id,h])=>[id,h,dist(h)]).sort((a,b)=>(a[2]??1e9)-(b[2]??1e9)||(b[1].made||0)-(a[1].made||0)).slice(0,6);
  cur=null;$('dlg').innerHTML=`<form><h2 id="dlgT">どの家の写真ですか？</h2><p class="sub">写真${fs.length}枚</p><button type="button" class="main" data-shot="new">新しい家として登録する</button>${near.map(([id,h,d])=>`<button type="button" class="pick" data-shot="${E(id)}"><b>${E(h.addr)}</b><span class="sub">${long(d)}</span></button>`).join('')}<button type="button" data-go="close">やめる（写真は残りません）</button></form>`;
  if(!$('dlg').open)$('dlg').showModal();
}
async function giveShots(to){
  const fs=shots;
  if(to!=='new'){shots=[];$('dlg').close();location.hash=to;await addPhotos(to,fs);return}
  $('dlg').close();shots=fs;const p=MapView.here();
  if(p){MapView.look(p);await placed(null,+p[0].toFixed(6),+p[1].toFixed(6))}else{toast('地図を動かして、家の場所を決めてください');pin(null)}
}
const F={
 todo:()=>['やることを足す','<label>内容<input name="t" id="f-t" maxlength="80" required></label>'],
 photo:(h,_,p)=>{const i=h.photoInfo?.[p]||{};return ['写真',`<img data-pid="${E(p)}" alt="${E(i.kind||'現地の写真')}"><fieldset><label>何の写真<select name="kind" id="f-kind"><option value="">選ばない</option>${opt(SHOT,i.kind)}</select></label><label>メモ<input name="memo" id="f-memo" maxlength="120" value="${E(i.memo)}"></label></fieldset><button type="button" class="del" data-go="delphoto" data-p="${E(p)}">写真を削除</button>`]},
 talk:(h,_,tid)=>{const t=h.talks?.find(x=>x.id===tid);return [t?'近所の話を直す':'近所の話',`<label>聞いた内容<textarea name="memo" id="f-memo" rows="5" maxlength="3000" required placeholder="聞いたとおりに。キーボードのマイクで話して入れることもできます">${E(t?.memo)}</textarea></label><fieldset><label>だれから<select name="from" id="f-from">${opt(FROM,t?.from)}</select></label><label>名前など（任意）<input name="who" id="f-who" maxlength="40" value="${E(t?.who)}"></label><label>確かさ<select name="sure" id="f-sure">${opt(SURE,t?.sure)}</select></label><label>聞いた日<input type="date" name="date" id="f-date" required value="${t?.date||today()}"></label></fieldset><label class="check"><input type="checkbox" name="key" id="f-key" value="1"${t?.key?' checked':''}>持ち主につながる話</label>${t?'<button type="button" class="del" data-go="deltalk">この話を削除</button>':''}`]},
 info:h=>['物件の情報',infoForm(h.info)],
 house:h=>[h?'住所・メモを編集':'家を追加',`<label>住所<input name="addr" id="f-addr" required maxlength="120" value="${E(h?.addr)}" placeholder="番地がわからなければ目印でも"></label>${!h&&shots.length?`<p class="sub">撮った写真${shots.length}枚も一緒に保存します</p>`:''}<label>メモ<textarea name="note" id="f-note" rows="3" maxlength="1000" placeholder="見つけたきっかけ、目印など">${E(h?.note)}</textarea></label>${h?'':`<label>次に行く日（任意）<input type="date" name="nextDate" id="f-nextDate"></label>`}`],
 visit:(h,v)=>[v?'訪問の記録を直す':'訪問を記録',`<label>結果<select name="result" id="f-result">${opt(RESULT,v?.result)}</select></label><label>日付<input type="date" name="date" id="f-date" required value="${v?.date||today()}"></label><label>メモ<textarea name="memo" id="f-memo" rows="4" maxlength="2000" placeholder="話した内容、様子の変化など">${E(v?.memo)}</textarea></label>${v?`<button type="button" class="del" data-go="delvisit">この記録を削除</button>`:`<label id="nx">次に行く日<select name="after" id="f-after">${h.nextDate>today()?`<option value="keep">今の予定のまま ${fmt(h.nextDate)}</option>`:''}<option value="">決めない</option><option value="7">1週間後</option><option value="14">2週間後</option><option value="30">1か月後</option></select></label><p class="sub" id="ng" hidden>保存すると状況が「見送り」になり、次の予定も消えます。</p>`}`],
 next:h=>['次の予定',`<label>日付<input type="date" name="nextDate" id="f-nextDate" value="${E(h.nextDate)}"></label><label>すること<input name="nextWhat" id="f-nextWhat" maxlength="60" value="${E(h.nextWhat||'訪問')}"></label><p class="sub">日付を空にすると予定が消えます。</p>`],
 owner:h=>['持ち主',`<label>名前<input name="owner" id="f-owner" maxlength="60" value="${E(h.owner)}"></label><label>電話<input name="phone" id="f-phone" type="tel" maxlength="30" value="${E(h.phone)}"></label><label>メモ<textarea name="ownerNote" id="f-ownerNote" rows="3" maxlength="1000" placeholder="住んでいる所、売る・貸す気持ち、連絡しやすい時間">${E(h.ownerNote)}</textarea></label>`],
 del:h=>['この家を削除しますか？',`<p>${E(h.addr)} の訪問記録と写真も消えます。元に戻せません。</p>`,'削除する']};
function open(kind,id,vid,vals){
  const h=H[id],v=h?.visits?.find(x=>x.id===vid);
  if(!h&&(id||kind!=='house'))return;
  const [t,b,ok]=F[kind](h,v,vid);cur={kind,id,vid};
  $('dlg').innerHTML=`<form id="fm"><h2 id="dlgT">${t}</h2>${b}<div class="acts"><button type="button" data-go="close">やめる</button><button class="main" id="ok">${ok||'保存する'}</button></div></form>`;
  if(vals)for(const k in vals){const f=$('fm').elements[k];if(f)f.type==='checkbox'?f.checked=true:f.value=vals[k]}
  if(!$('dlg').open)$('dlg').showModal();refuse();
}
const refuse=()=>{const n=$('f-result')?.value==='断られた';if($('ng')){$('ng').hidden=!n;$('nx').hidden=n}};
$('dlg').addEventListener('close',()=>{if($('dlg').open)return;cur=null;mem('draft','')});
// 入力の途中で電話が来たりアプリが閉じたりしても、続きから書けるようにする
const vals=()=>Object.fromEntries(new FormData($('fm')));
$('dlg').addEventListener('input',()=>{if(cur&&$('fm')&&!/del/.test(cur.kind))mem('draft',JSON.stringify({...cur,spot,vals:vals()}))});
$('dlg').addEventListener('cancel',e=>{if(mem('draft')){e.preventDefault();toast('書きかけです。閉じるには「やめる」を押してください')}});
function resume(){let d;try{d=JSON.parse(mem('draft')||'null')}catch{}if(!d)return;spot=d.spot;open(d.kind,d.id,d.vid,d.vals);if($('dlg').open)toast('書きかけの続きです');else mem('draft','')}
$('dlg').addEventListener('change',refuse);
const wipe=async(id)=>{const ph=H[id]?.photos||[];const ok=await save(id,null);if(ok)for(const p of ph)await dropPic(p);return ok};

$('dlg').addEventListener('submit',async e=>{
  e.preventDefault();if(!cur)return;
  const {kind,id,vid}=cur,d=Object.fromEntries(new FormData(e.target)),h=H[id];let ok,nw;$('ok').disabled=true;
  for(const k in d)d[k]=d[k].trim();
  if(kind==='house'){if(!d.addr){$('ok').disabled=false;return}
    if(id)ok=await save(id,d);else{nw=nid('h-');ok=await save(nw,{...d,...spot,status:STATUS[0],made:Date.now(),visits:[],photos:[],checks:[],damage:{}})}}
  else if(kind==='visit'){const {after,...x}=d,vs=h.visits||[];
    const p={visits:vid?vs.map(v=>v.id===vid?{...v,...x}:v):[...vs,{id:nid('v'),...x}]};
    if(!vid){if(x.result==='断られた'){p.status='見送り';p.nextDate=''}else if(after!=='keep'){p.nextDate=after?plus(+after):'';if(after)p.nextWhat='訪問'}}
    ok=await save(id,p)}
  else if(kind==='del')ok=await wipe(id);
  else if(kind==='todo'){if(!d.t){$('ok').disabled=false;return}ok=await save(id,{todos:[...(h.todos||[]),{id:nid('d'),t:d.t,done:false}]})}
  else if(kind==='photo')ok=await save(id,{photoInfo:{...h.photoInfo,[vid]:{...h.photoInfo?.[vid],kind:d.kind,memo:d.memo}}});
  else if(kind==='talk'){const x={from:d.from,who:d.who,sure:d.sure,date:d.date,memo:d.memo,key:!!d.key},ts=h.talks||[];if(!x.memo){$('ok').disabled=false;return}ok=await save(id,{talks:vid?ts.map(t=>t.id===vid?{...t,...x}:t):[...ts,{id:nid('k'),...x}]})}
  else if(kind==='info')ok=await save(id,{info:{...h.info,...d}});
  else ok=await save(id,d);
  if($('ok'))$('ok').disabled=false;
  if(!ok)return;
  navigator.storage?.persist?.().catch(()=>{});
  mem('draft','');$('dlg').close();toast(kind==='del'?'削除しました':'保存しました');
  if(nw){spot=null;const fs=shots;shots=[];survey(nw);render();if(fs.length){await addPhotos(nw,fs,'外観');location.hash=nw}else MapView.focus(H[nw],nw)}else if(kind==='del')location.hash=view;
});

document.addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b)return;const s=b.dataset,id=location.hash.slice(1),h=H[id];
  if(s.f){filter=s.f;list()}
  else if(s.id){location.hash=s.id}
  else if(s.shot)giveShots(s.shot);
  else if(s.tab)location.hash=s.tab;
  else if(s.vis)open('visit',s.vis);
  else if(b.id==='act')open('visit',id);
  else if(s.go==='pin')pin(null);
  else if(s.go==='export')backup(b);
  else if(s.track){if(b.dataset.sure){await MapView.drop(s.track).catch(()=>toast('削除できませんでした'));trackList()}else{b.dataset.sure=1;b.textContent='本当に削除'}}
  else if(s.go==='back')location.hash=view;
  else if(s.go==='close'){if(cur?.kind==='house'&&!cur.id)shots=[];$('dlg').close()}
  else if(s.go==='delvisit'){const c=cur;if(b.dataset.sure){if(await save(c.id,{visits:H[c.id].visits.filter(v=>v.id!==c.vid)}))$('dlg').close()}else{b.dataset.sure=1;b.textContent='もう一度押すと削除します'}}
  else if(s.go==='deltalk'){const c=cur;if(b.dataset.sure){if(await save(c.id,{talks:H[c.id].talks.filter(t=>t.id!==c.vid)}))$('dlg').close()}else{b.dataset.sure=1;b.textContent='もう一度押すと削除します'}}
  else if(s.go==='delphoto'){const p=s.p;if(!b.dataset.sure){b.dataset.sure=1;b.textContent='もう一度押すと削除します';return}
    const {[p]:_,...pi}=h.photoInfo||{};if(await save(id,{photos:h.photos.filter(x=>x!==p),photoInfo:pi})){dropPic(p);$('dlg').close()}}
  else if(!h)return;
  else if(s.go==='survey')survey(id,true);
  else if(s.go==='copyaddr')navigator.clipboard.writeText(h.addr).then(()=>toast('住所をコピーしました'),()=>toast('コピーできませんでした'));
  else if(s.jump)$('s-'+s.jump).scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});
  else if(s.go==='repin')pin(id);
  else if(s.go==='focus'){view='map';location.hash='map';setTimeout(()=>MapView.focus(h,id),60)}
  else if(s.form)open(s.form,id);
  else if(s.visit)open('visit',id,s.visit);
  else if(s.talk)open('talk',id,s.talk);
  else if(s.toadd)save(id,{todos:[...(h.todos||[]),{id:nid('d'),t:s.toadd,done:false}]});
  else if(s.todo)save(id,{todos:h.todos.map(x=>x.id===s.todo?{...x,done:!x.done}:x)});
  else if(s.todel)save(id,{todos:h.todos.filter(x=>x.id!==s.todel)});
  else if(s.st)save(id,s.st==='見送り'?{status:s.st,nextDate:''}:{status:s.st});
  else if(s.ck){const c=h.checks||[];save(id,{checks:c.includes(s.ck)?c.filter(x=>x!==s.ck):[...c,s.ck]})}
  else if(s.part){const d={...h.damage};d[s.part]===s.l?delete d[s.part]:d[s.part]=s.l;save(id,{damage:d})}
  else if(s.photo){open('photo',id,s.photo);pics()}
  else if(s.go==='copy'){
    const t=[h.addr,h.lat!=null&&map(h),'状況：'+h.status,h.nextDate&&`次の予定：${fmt(h.nextDate)} ${h.nextWhat||'訪問'}`,h.note&&'メモ：'+h.note,(h.todos||[]).some(t=>!t.done)&&'やること：'+h.todos.filter(t=>!t.done).map(t=>t.t).join('、'),infoRows(h.info).length&&'物件：'+[...infoRows(h.info),...Calc.notes(h.info)].map(([k,v])=>k+' '+v).join('、'),areaRows(h).length&&'周辺：'+areaRows(h).map(([k,v])=>k+' '+v).join('、'),(h.checks||[]).length&&'外観・場所：'+h.checks.join('、'),Object.keys(h.damage||{}).length&&'傷み：'+PARTS.filter(p=>h.damage[p]).map(p=>p+' '+h.damage[p]).join('、'),(h.owner||h.phone||h.ownerNote)&&'持ち主：'+[h.owner,h.phone,h.ownerNote].filter(Boolean).join(' / '),...sorted(h).map(v=>`${fmt(v.date)} ${v.result} ${v.memo}`),...talks(h).map(t=>`近所の話 ${fmt(t.date)} ${t.from}（${t.sure}） ${t.memo}`)].filter(Boolean).join('\n');
    navigator.clipboard.writeText(t).then(()=>toast('コピーしました'),()=>toast('この表示ではコピーできません'))}
});
async function shrink(f){
  const u=URL.createObjectURL(f);
  try{const i=new Image();i.src=u;await i.decode();const k=Math.min(1,1600/Math.max(i.naturalWidth,i.naturalHeight)),c=document.createElement('canvas');c.width=i.naturalWidth*k;c.height=i.naturalHeight*k;c.getContext('2d').drawImage(i,0,0,c.width,c.height);
    return await new Promise((r,j)=>c.toBlob(b=>b?r(b):j(),'image/jpeg',.8))}finally{URL.revokeObjectURL(u)}
}
document.addEventListener('change',async e=>{
  if(e.target.id==='gpx'){const fs=[...e.target.files];e.target.value='';return fs.length&&addGpx(fs)}
  if(e.target.id==='restore'){const f=e.target.files[0];e.target.value='';return f&&restore(f)}
  const fs=[...(e.target.files||[])];if(!fs.length)return;
  if(e.target.id==='photo'){const id=location.hash.slice(1);e.target.value='';addPhotos(id,fs)}
  if(e.target.id==='shot'||e.target.id==='shot2'){e.target.value='';now()?addPhotos(location.hash.slice(1),fs):pickHouse(fs)}
});
$('q').addEventListener('input',list);
$('sort').addEventListener('change',()=>{sort=$('sort').value;if(sort==='near'&&!MapView.here())toast('地図で「現在地」を押すと、近い順に並びます');list()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!$('dlg').open)render()});
addEventListener('hashchange',()=>{render();MapView.show(!$('mapv').hidden);scrollTo(0,0)});

function pin(id){view='map';location.hash='map';render();setTimeout(()=>{MapView.show(true);MapView.place(id,H[id])},60)}
async function placed(id,lat,lng){
  if(id){if(await save(id,{lat,lng})){toast('ピンの位置を保存しました');tried.delete(id);survey(id)}return}
  spot={lat,lng};open('house');
  const t=await MapView.town(lat,lng),f=$('f-addr');
  if(t&&f&&!f.value&&cur?.kind==='house'&&!cur.id)f.value=t;
}
const toUrl=b=>new Promise((ok,ng)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=ng;r.readAsDataURL(b)});
let ready=null;
function stale(){if(ready){ready=null;const b=document.querySelector('[data-go=export]');if(b)b.textContent='控えを保存'}}
// 写真は1枚ずつ文字にして小分けに持つ（全部を1つの長い文にすると、枚数が多いとき落ちるため）
async function pack(){
  await chain;
  const parts=[JSON.stringify({app:'akiya-note',v:1,at:today(),houses:await Store.all('houses'),tracks:await Store.all('tracks')}).slice(0,-1)+',"photos":{'];
  let first=true;
  for(const k of await Store.keys('photos')){const b=await Store.get('photos',k);if(!b)continue;parts.push(new Blob([(first?'':',')+JSON.stringify(k)+':'+JSON.stringify(await toUrl(b))]));first=false}
  return [...parts,'}}'];
}
const mem=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch{return null}};
const madeBackup=()=>{mem('backupAt',today());backupNote()};
async function backupNote(){
  const d=mem('backupAt'),n=Object.keys(H).length,old=!d||(new Date(today())-new Date(d))/864e5>=14;
  $('backupT').textContent=d?`最後に控えを保存した日 ${fmt(d)}${old&&n?'。2週間以上たっています':''}`:n?'控えはまだ保存していません':'';
  $('backupT').classList.toggle('hot',!!(old&&n));
}
async function backup(b){
  try{
    if(!ready){b.disabled=true;b.textContent='準備中…';
      ready=new File(await pack(),`akiya-note-${today()}.json`,{type:'application/json'});b.disabled=false;b.textContent='ファイルを書き出す';return}
    const f=ready;ready=null;b.textContent='控えを保存';
    if(navigator.canShare?.({files:[f]})&&/iPhone|iPad|Android/.test(navigator.userAgent)){await navigator.share({files:[f]});madeBackup();return}
    const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;a.click();madeBackup();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  }catch(e){b.disabled=false;b.textContent='控えを保存';ready=null;if(e?.name!=='AbortError')toast('控えを作れませんでした')}
}
async function restore(f){
  try{
    const d=JSON.parse(await f.text());if(d.app!=='akiya-note')throw 0;
    let n=0;const has={p:await Store.keys('photos'),t:await Store.keys('tracks')};
    for(const [k,u] of Object.entries(d.photos||{})){if(has.p.includes(k)||!/^p\w+$/.test(k)||!/^data:image\//.test(u))continue;const [h,b]=u.split(',');const x=Uint8Array.from(atob(b),c=>c.charCodeAt(0));await Store.put('photos',k,new Blob([x],{type:/data:(image\/[a-z+]+)/.exec(h)?.[1]||'image/jpeg'}))}
    for(const [k,t] of Object.entries(d.tracks||{}))if(!has.t.includes(k)&&/^t\w+$/.test(k)&&Array.isArray(t?.pts))await Store.put('tracks',k,t);
    for(const [k,h] of Object.entries(d.houses||{}))if(/^h-[\w-]+$/.test(k)&&typeof h?.addr==='string'&&!H[k]){for(const a of ['visits','photos','checks'])if(!Array.isArray(h[a]))h[a]=[];await Store.put('houses',k,h);n++}
    await load();toast(`${n}軒を戻しました。すでにある家はそのままです`);
  }catch{toast('このファイルは読み込めませんでした')}
}
// ほかの記録アプリのGPXを、通った道に足す。同じ道は2回入れない
function readGpx(text,when){
  const d=new DOMParser().parseFromString(text,'application/xml');if(d.getElementsByTagName('parsererror').length)throw 0;
  const all=(n,t)=>[...n.getElementsByTagNameNS('*',t)];
  return all(d,'trk').map(k=>{
    const pts=[];let last=0;
    for(const p of all(k,'trkpt')){
      const a=parseFloat(p.getAttribute('lat')),b=parseFloat(p.getAttribute('lon'));
      if(!(Math.abs(a)<=90&&Math.abs(b)<=180))continue;
      const t=Date.parse(all(p,'time')[0]?.textContent||'')||(last?last+1000:when);
      const l=pts.at(-1);last=t;
      if(l&&far(l,[a,b])<5)continue;
      pts.push([+a.toFixed(6),+b.toFixed(6),t]);
    }
    return {pts,end:last};
  }).filter(t=>t.pts.length>1).map(({pts,end})=>{const s=pts[0][2];return {id:'tg'+Math.abs(s).toString(36)+'x'+pts.length.toString(36)+'x'+Math.round(Math.abs(pts[0][0]*1e6)+Math.abs(pts.at(-1)[1]*1e6)).toString(36),start:s,end:Math.max(end,s),pts}});
}
async function addGpx(fs){
  let n=0,same=0,bad=0,sum=0;const have=new Set(await Store.keys('tracks'));
  for(const f of fs){
    let ts;try{ts=readGpx(await f.text(),f.lastModified||Date.now());if(!ts.length)throw 0}catch{bad++;continue}
    for(const t of ts){if(have.has(t.id)){same++;continue}
      try{await Store.put('tracks',t.id,t)}catch{bad++;continue}
      have.add(t.id);n++;sum+=MapView.km(t.pts)}
  }
  if(n)await load();
  toast([n&&`${n}本、${sum.toFixed(1)}kmの道を足しました`,same&&`${same}本はもう入っています`,bad&&`${bad}件は読めませんでした。GPXファイルか確かめてください`].filter(Boolean).join('。'));
}
async function load(){H=await Store.all('houses');MapView.setTracks(await Store.all('tracks'));loaded=true;stale();render();backupNote()}
MapView.init({toast,placed,unplaced:()=>{shots=[]},changed:trackList});
load().then(resume).catch(()=>toast('記録を読み込めませんでした。プライベートブラウズでは使えないことがあります'));
const sw=navigator.serviceWorker;
if(sw){const had=!!sw.controller;
  sw.addEventListener('controllerchange',()=>{if(had)$('newV').hidden=false});
  sw.register('sw.js').then(r=>document.addEventListener('visibilitychange',()=>{if(!document.hidden)r.update().catch(()=>{})})).catch(()=>{})}
$('newV').addEventListener('click',()=>location.reload());
}
