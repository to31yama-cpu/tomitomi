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

let H={},P={},SL={},DL={},spot=null,view='map',chain=Promise.resolve(),filter='すべて',sort='plan',cur=null,loaded=false,tt;
const wide=()=>matchMedia('(min-width:1000px)').matches;
const getY=()=>wide()?$('panel').scrollTop:scrollY,setY=y=>wide()?$('panel').scrollTop=y:scrollTo(0,y);
const BACK={map:'地図',list:'一覧',walk:'道',sum:'まとめ'};
const now=()=>H[location.hash.slice(1)];
const active=h=>h.status!=='見送り';
const isDue=h=>active(h)&&!h.stop&&h.nextDate&&h.nextDate<=today();
const toast=t=>{$('toast').textContent=t;$('toast').hidden=false;clearTimeout(tt);tt=setTimeout(()=>$('toast').hidden=true,3500)};

// patchがnullなら削除
function save(id,patch){
  const before=H[id];
  if(patch===null){delete H[id];markGone(id)}else H[id]=Sync.stamp(before,patch);
  const full=H[id];
  stale();
  const run=chain.then(()=>patch===null?Store.del('houses',id):Store.put('houses',id,full));
  chain=run.catch(()=>{});
  render();
  return run.then(()=>true,()=>{if(before)H[id]=before;else delete H[id];toast('保存できませんでした。端末の空き容量を確かめてください');render();return false});
}
function render(){
  const h=now();if(!h&&/^#(map|list|walk|sum)$/.test(location.hash))view=location.hash.slice(1);
  const w=wide();document.body.dataset.view=h?'house':view;
  $('mapv').hidden=w?!h&&view==='sum':!!h||view!=='map';$('list').hidden=!!h||(w?!/map|list/.test(view):view!=='list');$('walk').hidden=!!h||view!=='walk';$('sum').hidden=!!h||view!=='sum';
  $('panel').hidden=!h&&view==='sum';$('detail').hidden=!h;$('bar').hidden=!h;$('tabs').hidden=!!h&&!w;
  document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',!h&&(b.dataset.tab===view||(w&&view==='map'&&b.dataset.tab==='list'))));
  pinFilter();MapView.houses(H,isDue,card,x=>pinF==='すべて'||match(pinF,x));
  MapView.sales(Object.entries(SL).filter(([,s])=>M.on(s)&&s.lat!=null).map(([id,s])=>[id,s,M.ask(s)]),saleCard);
  if(h)detail(h);else{if(!$('list').hidden)list();if(!$('walk').hidden)walk();if(!$('sum').hidden)sum()}
  if(h){survey(location.hash.slice(1));townOf(location.hash.slice(1))}
}
function card(id){const h=H[id],d=document.createElement('div');
  d.innerHTML=`<b>${E(h.addr)}</b><br>${E(h.status)}${active(h)&&h.nextDate?`<br><span class="${isDue(h)?'hot':''}">${fmt(h.nextDate)} ${E(h.nextWhat||'訪問')}</span>`:''}<div class="two"><button data-id="${E(id)}">詳しく</button><button class="main" data-vis="${E(id)}">訪問を記録</button></div>`;return d}
const hm=t=>{const d=new Date(t);return d.getHours()+':'+two(d.getMinutes())};
const copy=(t,ok)=>navigator.clipboard.writeText(t).then(()=>toast(ok),()=>toast('この表示ではコピーできません'));
const trackTime=t=>`${hm(t.start)}〜${hm(t.end||t.pts.at(-1)[2])}`;
const spent=t=>{const m=Math.round(((t.end||t.pts.at(-1)[2])-t.start)/6e4);return m>=60?`${Math.floor(m/60)}時間${m%60}分`:`${m}分`};
// 道の近くの家。その日に見つけた・訪ねた家は印を付ける
const NEAR=50;
function along(t){const d=today(new Date(t.start));return Object.entries(H).filter(([,h])=>h.lat!=null).map(([id,h])=>[id,h,MapView.near(t,h.lat,h.lng),h.made&&today(new Date(h.made))===d?'この日に登録':(h.visits||[]).some(v=>v.date===d)?'この日に訪問':'']).filter(x=>x[2]<=NEAR).sort((a,b)=>!!b[3]-!!a[3]||a[2]-b[2])}
function passed(h){if(h.lat==null)return '';const t=MapView.tracks().filter(t=>MapView.near(t,h.lat,h.lng)<=NEAR);return t.length?`<p class="sub" style="margin-bottom:8px">近くを通った道 ${t.length}本（最後は${fmt(today(new Date(t[0].start)))}）</p>`:''}
function walk(){
  const t=MapView.tracks(),m=today().slice(0,7),mo=t.filter(x=>today(new Date(x.start)).startsWith(m));
  $('walkKm').textContent=loaded?mo.reduce((n,x)=>n+MapView.km(x),0).toFixed(1):'–';
  if(!walk.done&&loaded){walk.done=true;$('how').open=!t.some(x=>x.src)}
  $('tracks').innerHTML=t.map(x=>`<button class="track" data-track="${E(x.id)}"><b>${fmt(today(new Date(x.start)))}</b><span>${x.name?`<strong>${E(x.name)}</strong>`:''}${trackTime(x)}・${spent(x)}</span><em>${MapView.km(x).toFixed(1)}<small>km</small></em></button>`).join('')||'<p class="sub">まだありません。歩いたあと、上のボタンで取り込むとここに並びます。</p>';
}
function trackDlg(id,vals){
  const t=MapView.track(id);if(!t)return;cur={kind:'track',id};const n=along(t);
  $('dlg').innerHTML=`<form id="fm"><h2 id="dlgT">${fmt(today(new Date(t.start)))}の道</h2><dl class="kpi"><div><dt>長さ</dt><dd>${MapView.km(t).toFixed(1)}<em>km</em></dd></div><div><dt>時間</dt><dd class="s">${spent(t)}</dd><small>${trackTime(t)}</small></div></dl><button type="button" class="main" data-go="seetrack" data-t="${E(id)}">地図で見る</button>
<h3>この道の近くの家　${n.length}軒</h3>${n.map(([k,h,m,w])=>`<button type="button" class="pick" data-near="${E(k)}"><b>${E(h.addr)}</b><span class="sub">${w||`約${Math.round(m)}m`}</span></button>`).join('')||'<p class="sub">50m以内に登録した家はありません。</p>'}
<label>名前（任意）<input name="name" id="f-name" maxlength="80" value="${E(t.name)}" placeholder="緑町の東側 など"></label><label>メモ<textarea name="memo" id="f-memo" rows="2" maxlength="500" placeholder="まだ回っていない道など">${E(t.memo)}</textarea></label><p class="sub">${E(t.src||'このアプリ')}で記録</p><button type="button" class="del" data-go="deltrack">この道を削除</button><div class="acts"><button type="button" data-go="close">閉じる</button><button class="main" id="ok">保存する</button></div></form>`;
  if(vals)for(const k in vals){const f=$('fm').elements[k];if(f)f.value=vals[k]}
  if(!$('dlg').open)$('dlg').showModal();
}
// 道の記録の始め方を選ぶ
function askRec(){cur=null;$('dlg').innerHTML=`<form><h2 id="dlgT">道の記録</h2><button type="button" class="way" data-go="howwalk"><b>ルートヒストリーで録る</b><span>画面を消しても、ほかのアプリを使っても続く。終わったらここに取り込む</span></button><button type="button" class="way" data-go="recapp"><b>このアプリで録る</b><span>取り込みはいらない。画面をつけたまま、このアプリを開いておく</span></button><button type="button" data-go="close">やめる</button></form>`;$('dlg').showModal()}
// まとめ
let per='30',col=[2,true],dayOn='';
const M=Sales({E,fmt,today,long:x=>long(x),far:(a,b)=>far(a,b)});
const S=Summary({E,fmt,Calc,lastVisit:h=>lastVisit(h)});
function sum(){
  const T=MapView.tracks(),to=today(),all=[...T.map(t=>today(new Date(t.start))),...Object.values(H).flatMap(h=>[h.made&&today(new Date(h.made)),...(h.visits||[]).map(v=>v.date)])].filter(Boolean).sort();
  const from=per==='all'?all[0]||to:plus(1-per),s=Stats.make(H,T,MapView.km,from,to),n=per==='all'?Math.min(60,Math.max(7,Math.round((new Date(to)-new Date(from))/864e5)+1)):Math.max(7,+per);
  $('pers').innerHTML=[['1','今日'],['7','7日'],['30','30日'],['all','すべて']].map(([k,t])=>`<button data-per="${k}" aria-pressed="${k===per}">${t}</button>`).join('');
  const days=Array.from({length:n},(_,i)=>plus(i-n+1)),m=per==='1'?Stats.make(H,T,MapView.km,days[0],to):s;
  $('kpi').innerHTML=S.kpi(s);$('charts').innerHTML=S.charts({...s,days:m.days},STATUS,days);
  if(!dayOn)dayOn=to;$('dayPick').value=dayOn;dayFill();
  $('table').innerHTML=S.table(H,col);marketBox();goalBox();backupNote();
}
function dayFill(){const t=$('dayText');t.value=S.report(dayOn,H,MapView.tracks(),MapView.km,hm);t.style.height='auto';t.style.height=t.scrollHeight+2+'px'}
function save2(f){const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
async function saveCsv(k){const f=new File([Stats.csv(k==='sales'?M.csv(SL):S.csv(k,H,MapView.tracks(),MapView.km,INFO,hm))],`akiya-${k}-${today()}.csv`,{type:'text/csv'});
  if(phone()&&navigator.canShare?.({files:[f]})){await navigator.share({files:[f]}).catch(e=>e?.name!=='AbortError'&&toast('書き出せませんでした'));return}save2(f);toast('CSVを保存しました')}
async function printHouse(){const im=[...document.querySelectorAll('#body img[data-pid]')];for(const i of im){const p=i.dataset.pid;if(!P[p]){const b=await Store.get('photos',p).catch(()=>null);if(b)P[p]=URL.createObjectURL(b)}if(P[p]){i.src=P[p];await i.decode().catch(()=>{})}}window.print()}
const unsure=h=>!!h.about||h.lat==null;
const idle=h=>active(h)&&!h.stop&&!(h.nextDate>=today())&&Work.last(h)&&Work.day(Work.last(h),today())>=30;
const tagsOf=()=>[...new Set(Object.values(H).flatMap(h=>h.tags||[]))].sort((a,b)=>a.localeCompare(b,'ja'));
const match=(f,h)=>f==='すべて'?true:f==='今日まで'?isDue(h):f==='位置を確認'?unsure(h):f==='30日動きなし'?idle(h):f==='見込み高'?Work.score(h).rank==='高':f==='連絡お断り'?!!h.stop:f[0]==='#'?(h.tags||[]).includes(f.slice(1)):h.status===f;
const filters=()=>{const v=Object.values(H),x=['位置を確認','見込み高','30日動きなし','連絡お断り'].filter(f=>v.some(h=>match(f,h)));return ['すべて','今日まで',...x,...STATUS,...tagsOf().map(t=>'#'+t)]};
let pinF='すべて';
function pinFilter(){const o=filters();if(!o.includes(pinF))pinF='すべて';$('pinF').innerHTML=o.map(f=>`<option${f===pinF?' selected':''} value="${E(f)}">${f==='すべて'?'すべての家':E(f)}</option>`).join('')}
function list(){
  if(!filters().includes(filter))filter='すべて';
  const all=Object.entries(H),due=all.filter(([,h])=>isDue(h)).sort((a,b)=>a[1].nextDate.localeCompare(b[1].nextDate));
  $('due').textContent=loaded?due.length:'–';
  $('route').hidden=!due.length;
  if(due.length)$('route').href='https://www.google.com/maps/dir//'+due.slice(0,9).map(([,h])=>encodeURIComponent(at(h))).join('/');
  $('filters').innerHTML=filters().map(f=>`<button data-f="${E(f)}" aria-pressed="${f===filter}">${E(f)} ${all.filter(([,h])=>match(f,h)).length}</button>`).join('');
  const ib=inbox().length;$('inboxB').hidden=!ib;$('inboxB').textContent=`まだ家を決めていない写真 ${ib}枚`;
  const q=$('q').value.trim().toLowerCase();
  const rows=all.filter(([,h])=>match(filter,h)&&(!q||[h.addr,h.note,h.owner,h.phone,h.ownerNote,...(h.tags||[]),...(h.contacts||[]).map(c=>c.memo),...Object.values(h.info||{}),...(h.visits||[]).map(v=>v.memo),...(h.talks||[]).flatMap(t=>[t.memo,t.who])].join(' ').toLowerCase().includes(q)))
    .sort(([,a],[,b])=>active(b)-active(a)||(sort==='hope'?Work.score(b).n-Work.score(a).n:sort==='near'?(dist(a)??1e9)-(dist(b)??1e9):sort==='new'?(b.made||0)-(a.made||0):0)||(a.nextDate||'9').localeCompare(b.nextDate||'9')||(b.made||0)-(a.made||0));
  $('houses').innerHTML=rows.map(([id,h])=>{const v=lastVisit(h);return `<button class="house" data-id="${E(id)}"><span class="thumb">${h.photos?.length?`<img data-pid="${E(h.photos.find(p=>h.photoInfo?.[p]?.kind==='外観')||h.photos[0])}" alt="">`:'<svg><use href="#i-list"/></svg>'}</span><span><span class="plate">${E(h.addr)}</span><span class="meta"><b>${E(h.status)}</b>${h.stop?'<span class="hot">連絡お断り</span>':''}${Work.score(h).rank==='高'?'<span class="hope">見込み高</span>':''}${(h.tags||[]).map(t=>`<span class="sub">#${E(t)}</span>`).join('')}${active(h)&&h.nextDate?`<span class="${isDue(h)?'hot':''}">${fmt(h.nextDate)} ${E(h.nextWhat||'訪問')}${h.nextDate<today()?'・予定を過ぎています':''}</span>`:''}${v?`<span class="sub">前回 ${fmt(v.date)} ${E(v.result)}</span>`:'<span class="sub">訪問はまだ</span>'}${h.lat==null?'<span class="sub">ピンなし</span>':h.about?'<span class="hot">位置はだいたい</span>':dist(h)!=null?`<span class="sub">${long(dist(h))}</span>`:''}${(h.todos||[]).some(t=>!t.done)?`<span class="sub">やること ${h.todos.filter(t=>!t.done).length}</span>`:''}</span></span></button>`}).join('')
    ||`<p class="empty sub">${!loaded?'読み込み中…':all.length?'あてはまる家がありません':'気になる空き家を見つけたら、地図の「家にピンを刺す」で登録できます。'}</p>`;
  pics();
}
const HOW=['電話','手紙・はがき','メール・LINE','対面','役所・司法書士など'],GOT=['つながった','出なかった','送った','返事あり','宛先不明で戻った','断られた'];
const hope=h=>{const s=Work.score(h);return `<p class="hopeP"><b>見込み　${s.rank}</b><span class="sub">${s.why.length?E(s.why.join('、')):'情報を入れると変わります'}</span></p>`};
const contactSec=h=>sec('contact','持ち主への連絡',h.stop?'':btn('contact','記録する'),`${h.stop?'<p class="hot">連絡を断られています。</p><button data-go="unstop">お断りの印を外す</button>':'<button data-go="letter">手紙を作る</button>'}${[...(h.contacts||[])].sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id)).map(c=>`<button class="visit" data-contact="${E(c.id)}"><span class="sub">${fmt(c.date)}</span><span><b>${E(c.how)}・${E(c.result)}</b><p>${E(c.memo)}</p></span></button>`).join('')||'<p class="sub" style="margin-top:8px">まだありません</p>'}`);
const yen=n=>Math.round(n).toLocaleString('ja-JP')+'円',m1=n=>Calc.man(n)+'万円';
function calcOut(c,h){const o=Work.deal(c),n=k=>Calc.num(c?.[k]),p=n('buy')||Calc.num(h?.info?.price),f=p&&Work.fee(p*1e4),r=[];
  if(o.all)r.push(['かかるお金',m1(o.all),o.cost?`諸費用 ${m1(o.cost)}を含む`:'']);
  if(o.net!=null)r.push(['利回り',`${o.net.toFixed(1)}%`,`空室と経費を引いた実質。${o.gross!=null?`表面は${o.gross.toFixed(1)}%`:''}`],['元が取れるまで',o.back?`約${o.back.toFixed(1)}年`:'–','税金と借入の利息は入れていません']);
  if(o.gain!=null)r.push(['売ったときの差額',`${o.gain<0?'−':''}${m1(Math.abs(o.gain))}`,`かけたお金の${o.gainp.toFixed(0)}%。税金は入れていません`]);
  if(f)r.push(['仲介手数料の上限（税込）',yen(f.normal),`${m1(p)}で計算。売主・買主それぞれから`],...(f.special?[['空き家の特例の上限（税込）',yen(f.special),'800万円以下のとき。媒介契約の前に説明して、合意が必要']]:[]));
  return r.length?dl(r):'<p class="sub">数字を入れると、ここに出ます。</p>'}
const calcSec=h=>sec('calc','収支と手数料',btn('calc','計算する'),calcOut(h.calc,h));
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
  if(a.err.length===5&&!fresh(c)){if(now()===c)detail(c);if(force)toast('調べられませんでした。電波のある所でもう一度押してください');return}
  await save(id,{area:a});
}
const wet=(x,t)=>!x?null:x.in?[t,x.t+'の想定','区域の中'] : x.near?[t,'すぐ近くに区域','約20m以内']:[t,'色なし',''];
function areaRows(h){const a=h.area,o=[];if(!fresh(h))return o;
  if(a.elev!=null)o.push(['標高',a.elev+'m','']);
  o.push(wet(a.flood,'洪水（想定最大）'),a.slide&&(a.slide.in?['土砂災害',a.slide.t,'区域の中']:a.slide.near?['土砂災害','すぐ近くに区域','約20m以内']:['土砂災害','色なし','']),wet(a.tsunami,'津波'),wet(a.tide,'高潮'));
  return o.filter(Boolean)}
const NAME={elev:'標高',flood:'洪水',slide:'土砂災害',tsunami:'津波',tide:'高潮'};
function areaSec(h,id){const r=areaRows(h),busy=looking.has(id);
  return sec('area','周辺データ',h.lat!=null?`<button data-go="survey"${busy?' disabled':''}>${busy?'調べています…':r.length?'調べ直す':'調べる'}</button>`:'',(h.lat==null?'<p class="sub">ピンを刺すと、標高や災害の区域を自動で調べます。</p>':r.length?dl(r)+`<p class="sub">${fmt(today(new Date(h.area.at)))}に取得。${h.area.err?.length?`${h.area.err.map(k=>NAME[k]).filter(Boolean).join('・')}は取れませんでした。`:''}「色なし」は公表された区域の外という意味で、安全とは限りません。取引の前に役所で確かめてください。</p>`:busy?'<p class="sub">公的なデータを見に行っています。</p>':`<p class="sub">${tried.has(id)?'今回は取れませんでした。電波のある所で「調べる」を押してください。':'まだ調べていません。'}</p>`)
  +`<h3>路線価・地価を見る</h3><p class="sub">路線価は自動で取れる無料の公的データがないため、下の地図で見て「物件の情報」に入れてください。評価の目安は自動で計算します。</p><p class="chips links"><button data-go="copyaddr">住所をコピー</button><a href="https://www.chikamap.jp/chikamap/" target="_blank" rel="noopener">全国地価マップ</a><a href="https://www.rosenka.nta.go.jp/" target="_blank" rel="noopener">国税庁の路線価図</a><a href="https://www.reinfolib.mlit.go.jp/" target="_blank" rel="noopener">不動産情報ライブラリ</a>${h.lat!=null?`<a href="https://disaportal.gsi.go.jp/hazardmap/maps/index.html?ll=${+h.lat}%2C${+h.lng}&z=16&base=pale" target="_blank" rel="noopener">重ねるハザードマップ</a>`:''}</p>
  <p class="sub credit">出典：国土地理院の標高データ、<a href="https://disaportal.gsi.go.jp/" target="_blank" rel="noopener">ハザードマップポータルサイト</a>（加工して表示）</p>`)}
const TODO=['登記を調べる','役所で道路を確認する','水道・下水を確認する','路線価を見る','持ち主に手紙を出す','近所にもう一度聞く'];
const todoSec=h=>{const t=h.todos||[],n=TODO.filter(x=>!t.some(y=>y.t===x));return sec('todo','やること',btn('todo','足す'),(t.map(x=>`<div class="todo"><button data-todo="${E(x.id)}" aria-pressed="${!!x.done}"><i></i><span>${E(x.t)}</span></button><button class="del" data-todel="${E(x.id)}" aria-label="${E(x.t)}を消す">消す</button></div>`).join('')||'<p class="sub">押すと、この家のやることに入ります。</p>')+(n.length?`<div class="chips" style="margin-top:10px">${n.map(x=>`<button data-toadd="${x}">＋ ${x}</button>`).join('')}</div>`:''))};
let jumpX=0;
function detail(h){
  jumpX=$('body').querySelector('.jump .chips')?.scrollLeft||0;
  const ck=h.checks||[],dm=h.damage||{},ph=h.photos||[];
  const y=getY();
  const f=h.info||{},one=[['種別',f.kind],['土地',f.land&&Calc.num(f.land)&&`${f.land}㎡`],['建った年',f.built],['売値',f.price&&Calc.num(f.price)&&`${f.price}万円`],['家賃',f.rent&&Calc.num(f.rent)&&`${f.rent}万円`],['道の幅',f.road&&f.road+(Calc.num(f.road)?'m（実測）':'')]].filter(x=>x[1]);
  const JUMP=[['next','予定'],['visits','訪問'],['talks','近所の話'],['photos','写真'],['info','物件'],['market','相場'],['area','周辺'],['look','外観'],['owner','持ち主'],['contact','連絡'],['calc','収支']];
  const top=ph.find(p=>h.photoInfo?.[p]?.kind==='外観')||ph[0];
  $('body').innerHTML=`<div class="hero${top?'':' no'}"><button class="back" data-go="back"><svg><use href="#i-back"/></svg>${BACK[view]}へ戻る</button>${top?`<button class="big" data-photo="${E(top)}" aria-label="代表の写真を大きく見る"><img data-pid="${E(top)}" alt="代表の写真"></button>`:''}</div>
<div class="wrap title"><h1 class="plate addr">${E(h.addr)}</h1>
${h.tmp?'<button data-form="house" class="fixad">住所を入れる</button>':''}
${one.length?`<p class="facts">${one.map(([k,v])=>`<b><span>${k}</span>${E(v)}</b>`).join('')}</p>`:''}
${h.stop?'<p class="stop">この家は、連絡を断られています。訪問・電話・手紙はしないでください。</p>':''}
${h.note?`<p class="pre" style="margin-top:10px">${E(h.note)}</p>`:''}
<h3>いまの状況</h3>${chips(STATUS,[h.status],'st')}${hope(h)}<h3>タグ</h3><div class="chips">${(h.tags||[]).map(t=>`<button data-untag="${E(t)}" aria-label="${E(t)}を外す">#${E(t)}　×</button>`).join('')}<button data-form="tag">＋ タグ</button></div>
${h.about&&h.lat!=null?'<p class="hot" style="margin-top:12px">位置は住所から出した、だいたいの場所です。</p><button data-go="posok">この位置で合っている</button>':''}<p class="chips links" style="margin-top:12px">${h.lat!=null?'<button data-go="focus">地図で見る</button>':''}<button data-go="repin">${h.lat!=null?'ピンの位置を直す':'ピンを刺す'}</button><a href="${E(map(h))}" target="_blank" rel="noopener">Googleマップ</a>${/^https?:\/\//.test(h.gmap||'')?`<a href="${E(h.gmap)}" target="_blank" rel="noopener">元の保存場所</a>`:''}</p></div>
<div class="jump"><div class="chips scroll">${JUMP.map(([k,t])=>`<button data-jump="${k}">${t}</button>`).join('')}</div></div><div class="wrap">`
+sec('next','次の予定',btn('next',h.nextDate?'変更':'決める'),!active(h)?'<p class="sub">見送りのため、予定はありません</p>':h.nextDate?`<p class="next ${isDue(h)?'hot':''}">${fmt(h.nextDate)} ${E(h.nextWhat||'訪問')}</p><button data-go="cal">カレンダーに入れる</button>`:'<p class="sub">まだ決まっていません</p>')
+todoSec(h)
+sec('visits','訪問の記録',`<span class="sub">${(h.visits||[]).length}回</span>`,passed(h)+sorted(h).map(v=>`<button class="visit" data-visit="${E(v.id)}"><span class="sub">${fmt(v.date)}</span><span><b>${E(v.result)}</b><p>${E(v.memo)}</p></span></button>`).join('')||'<p class="sub">まだありません</p>')
+talkSec(h)
+sec('photos','写真','<label class="file">写真を追加<input type="file" id="photo" accept="image/*" multiple></label>',`<div class="photos">${ph.map(p=>`<button data-photo="${E(p)}" aria-label="${E(h.photoInfo?.[p]?.kind||'写真')}を大きく見る"><img data-pid="${E(p)}" alt="${E(h.photoInfo?.[p]?.kind||'現地の写真')}">${h.photoInfo?.[p]?.kind?`<span>${E(h.photoInfo[p].kind)}</span>`:''}</button>`).join('')||'<p class="sub none">外観、前の道、傷んだ所を撮っておくと後で比べられます</p>'}</div>`)
+infoSec(h)
+marketSec(h)
+areaSec(h,location.hash.slice(1))
+sec('look','外観の調査','',`<p class="sub">道路から見える範囲で確認します。押すと記録されます。</p>
<h3>空き家のサイン</h3>${chips(SIGNS,ck,'ck')}
<h3>傷みぐあい</h3>${PARTS.map(p=>`<div class="dam"><span>${p}</span><div role="group" aria-label="${p}">${LEVEL.map(l=>`<button data-part="${p}" data-l="${l}" aria-pressed="${dm[p]===l}">${l}</button>`).join('')}</div></div>`).join('')}
<h3>場所の条件</h3>${chips(SITE,ck,'ck')}`)
+sec('owner','持ち主',btn('owner','編集'),h.owner||h.phone||h.ownerNote?`<p><b>${E(h.owner||'名前は不明')}</b></p>${h.phone?`<p><a class="tel" href="tel:${E(h.phone.replace(/[^\d+]/g,''))}">${E(h.phone)}</a></p>`:''}<p class="pre">${E(h.ownerNote)}</p>`:'<p class="sub">まだわかっていません</p>')
+contactSec(h)
+calcSec(h)
+`<section class="chips"><button data-go="copy">記録をコピー</button><button data-go="print" class="pc">印刷・PDF</button><button data-form="house">住所・メモを編集</button><button class="del" data-form="del">この家を削除</button></section></div>`;
  const jx=jumpX;$('body').querySelector('.jump .chips').scrollLeft=jx;setY(y);pics();
}

// 写真は見える所に来た物だけ読む（枚数が増えても重くならないように）
const eye=new IntersectionObserver(es=>es.forEach(async e=>{if(!e.isIntersecting)return;const i=e.target,p=i.dataset.pid;eye.unobserve(i);
  if(!P[p]){const b=await Store.get('photos',p).catch(()=>null);if(!b){i.alt=Cloud.on?'写真はもう1台から届くのを待っています':'写真を読めませんでした';return}P[p]||=URL.createObjectURL(b)}i.src=P[p]}),{rootMargin:'300px'});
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
// 撮ってすぐの画面。近くの家か新しい家を1回押せば登録が終わる
const thumbs=fs=>`<div class="thumbs">${fs.slice(0,6).map(f=>`<img src="${E(f.src||=URL.createObjectURL(f))}" alt="">`).join('')}${fs.length>6?`<span class="sub">ほか${fs.length-6}枚</span>`:''}</div>`;
function pickHouse(fs){
  shots=fs;const near=Object.entries(H).map(([id,h])=>[id,h,dist(h)]).sort((a,b)=>(a[2]??1e9)-(b[2]??1e9)||(b[1].made||0)-(a[1].made||0)).slice(0,5),here=near[0]?.[2]!=null&&near[0][2]<=30?near.shift():null;
  const nw=main=>`<button type="button" class="${main?'main':''}" data-shot="new">新しい家として登録する</button>`;
  cur=null;$('dlg').innerHTML=`<form><h2 id="dlgT">どの家の写真ですか？</h2>${thumbs(fs)}${here?`<button type="button" class="main" data-shot="${E(here[0])}">「${E(here[1].addr)}」に入れる</button>`:''}${nw(!here)}<label class="file">続けて撮る<input type="file" id="shot3" accept="image/*" capture="environment"></label>${near.map(([id,h,d])=>`<button type="button" class="pick" data-shot="${E(id)}"><b>${E(h.addr)}</b><span class="sub">${long(d)}</span></button>`).join('')}<button type="button" data-shot="later">あとで決める</button><button type="button" data-go="close" class="quiet">写真を捨てる</button></form>`;
  if(!$('dlg').open)$('dlg').showModal();
}
async function giveShots(to){
  const fs=shots,p=MapView.here();
  if(to==='later'){shots=[];$('dlg').close();for(const f of fs)await stash(f,p&&{lat:p[0],lng:p[1]});render();return toast(`写真を${fs.length}枚とっておきました。「一覧」から整理できます`)}
  if(to!=='new'){shots=[];$('dlg').close();location.hash=to;await addPhotos(to,fs);return}
  $('dlg').close();shots=fs;
  if(p){MapView.look(p);await placed(null,+p[0].toFixed(6),+p[1].toFixed(6))}else{toast('地図を動かして、家の場所を決めてください');pin(null)}
}
// 名前は町名と時刻で仮に付け、入力なしで登録する
const tmpName=(town,t)=>`${town||'場所を確認'}　${+today(new Date(t)).slice(5,7)}/${+today(new Date(t)).slice(8)} ${hm(t)}の家`;
async function quickHouse(lat,lng,t=Date.now()){
  const w=await MapView.where(lat,lng),id=nid('h-');
  return await save(id,{addr:tmpName(w.town,t),note:'',...(w.town?w:{}),lat,lng,tmp:true,status:STATUS[0],made:t,visits:[],photos:[],checks:[],damage:{}})?id:null}
// まだ家を決めていない写真。写真は今までと同じ場所に置き、番号だけ覚えておく
const inbox=()=>{try{return JSON.parse(mem('inbox')||'[]').filter(x=>/^p\w+$/.test(x?.p))}catch{return []}},setInbox=a=>{mem('inbox',a.length?JSON.stringify(a):'');stale();if(!taking)Cloud.poke()};
async function stash(f,at={}){const p=nid('p');try{await Store.put('photos',p,await shrink(f))}catch{toast('写真を保存できませんでした');return}setInbox([...inbox(),{p,lat:at?.lat,lng:at?.lng,at:at?.at||Date.now()}])}
// アルバムの写真：入っている位置と時刻で組に分け、近い家へ割り当てる
let groups=[];
async function sortShots(items){
  const gs=[];for(const x of items.sort((a,b)=>(a.at||0)-(b.at||0))){
    const g=gs.find(g=>x.lat!=null?g.lat!=null&&far([g.lat,g.lng],[x.lat,x.lng])<=25:g.lat==null&&Math.abs((x.at||0)-g.last)<=3*6e4);
    if(g){g.x.push(x);g.last=x.at||0}else gs.push({lat:x.lat,lng:x.lng,at:x.at,last:x.at||0,x:[x]})}
  groups=gs;for(const g of gs)for(const x of g.x)if(x.p&&!P[x.p]){const b=await Store.get('photos',x.p).catch(()=>null);if(b)P[x.p]=URL.createObjectURL(b)}
  const hs=Object.entries(H).sort((a,b)=>(b[1].made||0)-(a[1].made||0));
  cur=null;$('dlg').innerHTML=`<form><h2 id="dlgT">写真を家に分ける</h2><p class="sub">写真に入っている位置から、近い家を選んであります。違う所だけ直してください。</p>${gs.map((g,i)=>{const n=g.lat==null?hs.map(([id,h])=>[id,h]):hs.filter(([,h])=>h.lat!=null).map(([id,h])=>[id,h,far([g.lat,g.lng],[h.lat,h.lng])]).sort((a,b)=>a[2]-b[2]),hit=n[0]&&n[0][2]<=25;
    return `<div class="gs">${thumbs(g.x.map(x=>x.f||{src:P[x.p]||''}))}<p class="sub">${g.x.length}枚${g.at?`・${fmt(today(new Date(g.at)))} ${hm(g.at)}`:''}${g.lat==null?'・位置なし':''}</p><label>入れる家<select data-g="${i}">${g.lat!=null?`<option value="new"${hit?'':' selected'}>新しい家として登録する</option>`:''}<option value="later"${g.lat==null?' selected':''}>あとで決める</option>${n.slice(0,40).map(([id,h,d],k)=>`<option value="${E(id)}"${hit&&!k?' selected':''}>${E(h.addr)}${d!=null?`（${long(d)}）`:''}</option>`).join('')}</select></label></div>`}).join('')}<div class="acts"><button type="button" data-go="close">やめる</button><button type="button" class="main" data-go="sortok">登録する</button></div></form>`;
  if(!$('dlg').open)$('dlg').showModal();$('dlg').scrollTop=0}
async function sortOk(b){
  const to=[...$('dlg').querySelectorAll('[data-g]')].map(x=>x.value);b.disabled=true;let done=0,made=0,later=0;const all=groups.reduce((n,g)=>n+g.x.length,0);
  for(const [i,g] of groups.entries()){let id=to[i];b.textContent=`登録中… ${done}/${all}`;
    if(id==='later'){for(const x of g.x){if(!x.p)await stash(x.f,x);later++;done++}continue}
    if(id==='new'){id=await quickHouse(g.lat,g.lng,g.at||Date.now());if(!id)break;made++}
    for(const x of g.x){const p=x.p||nid('p');try{if(!x.p)await Store.put('photos',p,await shrink(x.f))}catch{toast('写真を保存できませんでした');break}
      const c=H[id];if(!await save(id,{photos:[...(c.photos||[]),p],photoInfo:{...c.photoInfo,[p]:{kind:c.photos?.length?'':'外観',memo:'',at:x.at||Date.now()}}}))break;if(x.p)setInbox(inbox().filter(y=>y.p!==x.p));done++}}
  groups=[];$('dlg').close();render();toast([`写真${done-later}枚を登録しました`,made&&`新しい家${made}軒`,later&&`あとで決める${later}枚`].filter(Boolean).join('・'))}
async function fromAlbum(fs){toast('写真の位置を調べています…');const xs=[];for(const f of fs)xs.push({f,...await Exif.read(f)});for(const x of xs)x.at||=x.f.lastModified||Date.now();$('toast').hidden=true;sortShots(xs)}
const F={
 tag:h=>['タグを足す',`<label>タグ<input name="tag" id="f-tag" maxlength="20" required placeholder="角地、要リフォーム、A町ルート など"></label>${tagsOf().filter(t=>!(h.tags||[]).includes(t)).length?`<div class="chips">${tagsOf().filter(t=>!(h.tags||[]).includes(t)).map(t=>`<button type="button" data-tagin="${E(t)}">${E(t)}</button>`).join('')}</div>`:''}`],
 contact:(h,_,cid)=>{const c=h.contacts?.find(x=>x.id===cid);return [c?'連絡の記録を直す':'連絡を記録',`<fieldset><label>方法<select name="how" id="f-how">${opt(HOW,c?.how)}</select></label><label>結果<select name="result" id="f-got">${opt(GOT,c?.result)}</select></label></fieldset><label>日付<input type="date" name="date" id="f-date" required value="${c?.date||today()}"></label><label>メモ<textarea name="memo" id="f-memo" rows="4" maxlength="2000">${E(c?.memo)}</textarea></label>${c?'<button type="button" class="del" data-go="delcontact">この記録を削除</button>':`<label>次の連絡<select name="after" id="f-after"><option value="keep">${h.nextDate>today()?'今の予定のまま '+fmt(h.nextDate):'決めない'}</option><option value="3">3日後</option><option value="7">1週間後</option><option value="14">2週間後</option><option value="30">1か月後</option></select></label>`}<p class="sub">「断られた」を選ぶと、連絡お断りの印が付き、回る予定から外れます。</p>`]},
 calc:h=>{const c=h.calc||{},v=(k,d='')=>E(c[k]??d),I=(k,t,u,d,ph='')=>`<label>${t}（${u}）<input name="${k}" id="f-${k}" inputmode="decimal" maxlength="12" value="${v(k,d)}" placeholder="${ph}"></label>`;return ['収支と手数料',`<fieldset><legend>買うとき</legend>${I('buy','買う値段','万円',h.info?.price||'')}${I('fix','直す費用','万円')}${I('costp','諸費用','%','7')}</fieldset><fieldset><legend>貸すとき</legend>${I('rent','家賃','万円/月',h.info?.rent||'')}${I('vac','空室','%','10')}${I('run','経費','%','20')}</fieldset><fieldset><legend>売るとき</legend>${I('sell','売る値段','万円')}${I('sellp','売る費用','%','4')}</fieldset><p class="sub">割合は仮の数字です。実際の見積もりに直してください。</p><div id="calcOut" aria-live="polite">${calcOut({buy:h.info?.price,rent:h.info?.rent,costp:7,vac:10,run:20,sellp:4,...c},h)}</div>`]},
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
  if(kind==='track')return trackDlg(id,vals);
  if(kind==='sale')return saleDlg(id,vals);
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
  if(kind==='track'){const t=MapView.track(id),n={...t,name:d.name,memo:d.memo,upd:Date.now()};ok=await Store.put('tracks',id,n).then(()=>true,()=>{toast('保存できませんでした');return false});if(ok){stale();MapView.setTracks(await Store.all('tracks'));render()}}
  else if(kind==='sale')return saveSale(id,d);
  else if(kind==='house'){if(!d.addr){$('ok').disabled=false;return}
    if(id)ok=await save(id,{...d,...(h.tmp&&d.addr!==h.addr?{tmp:false}:{})});else{nw=nid('h-');ok=await save(nw,{...d,...spot,status:STATUS[0],made:Date.now(),visits:[],photos:[],checks:[],damage:{}})}}
  else if(kind==='visit'){const {after,...x}=d,vs=h.visits||[];
    const p={visits:vid?vs.map(v=>v.id===vid?{...v,...x}:v):[...vs,{id:nid('v'),...x,...(x.date===today()?{at:Date.now()}:{})}]};
    if(!vid){if(x.result==='断られた'){p.status='見送り';p.nextDate=''}else if(after!=='keep'){p.nextDate=after?plus(+after):'';if(after)p.nextWhat='訪問'}}
    ok=await save(id,p)}
  else if(kind==='del')ok=await wipe(id);
  else if(kind==='tag'){const t=d.tag.replace(/^#/,'').trim();if(!t){$('ok').disabled=false;return}ok=await save(id,{tags:[...new Set([...(h.tags||[]),t])]})}
  else if(kind==='calc')ok=await save(id,{calc:d});
  else if(kind==='contact'){const {after,...x}=d,cs=h.contacts||[],p={contacts:vid?cs.map(c=>c.id===vid?{...c,...x}:c):[...cs,{id:nid('c'),...x}]};
    if(x.result==='断られた')Object.assign(p,{stop:true,nextDate:''});else if(!vid&&after!=='keep')Object.assign(p,{nextDate:plus(+after),nextWhat:'連絡'});ok=await save(id,p)}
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
  else if(s.near){$('dlg').close();location.hash=s.near}
  else if(s.shot)giveShots(s.shot);
  else if(s.tab)location.hash=s.tab;
  else if(s.vis)open('visit',s.vis);
  else if(b.id==='act')open('visit',id);
  else if(s.go==='pin')pin(null);
  else if(s.go==='export')backup(b,true);
  else if(s.go==='exportlite')backup(b,false);
  else if(s.go==='recapp'){$('dlg').close();view='map';location.hash='map';render();MapView.start()}
  else if(s.go==='howwalk'){$('dlg').close();location.hash='walk';setTimeout(()=>{$('how').open=true;setY(0)},60)}
  else if(s.go==='seetrack'){const t=s.t;$('dlg').close();if(!wide()){view='map';location.hash='map'}render();setTimeout(()=>{MapView.show(true);MapView.showTrack(t)},80)}
  else if(s.go==='deltrack'){if(!b.dataset.sure){b.dataset.sure=1;b.textContent='もう一度押すと削除します';return}const t=cur.id;await MapView.drop(t).then(()=>{markGone(t);stale();toast('道を削除しました')},()=>toast('削除できませんでした'));$('dlg').close();render()}
  else if(s.go==='back2'){giveBack()}
  else if(s.go==='dropgone'){for(const k of gave.drop)await wipe(k);for(const k of gave.sdrop||[])await dropSale(k);$('dlg').close();toast(`${gave.drop.length+(gave.sdrop||[]).length}件を消しました`)}
  else if(s.go==='copyday')copy($('dayText').value,'日報をコピーしました');
  else if(s.go==='print')printHouse();
  else if(s.csv)saveCsv(s.csv);
  else if(s.per){per=s.per;sum()}
  else if(s.col){const k=+s.col;col=[k,col[0]===k?!col[1]:k<3];$('table').innerHTML=S.table(H,col)}
  else if(s.day)$('dayT').textContent=s.day;
  else if(s.track)trackDlg(s.track);
  else if(s.sale)saleDlg(s.sale);
  else if(s.go==='area')areaDlg();
  else if(s.go==='addsale')saleDlg(null);
  else if(s.cl)cloudDo(s.cl,b);
  else if(s.go==='gsavehow'){cur=null;$('dlg').innerHTML=GHOW;if(!$('dlg').open)$('dlg').showModal()}
  else if(s.go==='posok')save(location.hash.slice(1),{about:false});
  else if(s.go==='gsaveok')takePlaces(b);
  else if(s.go==='gsaveundo'){if(!b.dataset.sure){b.dataset.sure=1;b.textContent='もう一度押すと取り消します';return}for(const k of gotIds){await Store.del('houses',k);markGone(k)}const n=gotIds.length;gotIds=[];stale();await load();$('dlg').close();toast(`${n}か所の取り込みを取り消しました`)}
  else if(s.glist!=null){const c=[...$('dlg').querySelectorAll(`[data-in="${s.glist}"]:not(:disabled)`)],on=!c.every(x=>x.checked);c.forEach(x=>x.checked=on);countPlaces()}
  else if(s.go==='dealhow'){cur=null;$('dlg').innerHTML=M.how;if(!$('dlg').open)$('dlg').showModal()}
  else if(s.go==='moredeals'){const p=b.closest('.deals');p.innerHTML=M.deals(DL[p.dataset.muni],p.dataset.town,true)}
  else if(s.go==='sortok')sortOk(b);
  else if(s.tagin){$('f-tag').value=s.tagin;$('fm').requestSubmit()}
  else if(s.go==='plan')planDlg();
  else if(s.go==='bulk')bulkDlg();
  else if(s.go==='bulkok')bulkOk(b);
  else if(s.go==='bulkall'){const c=[...$('dlg').querySelectorAll('.gp input')],on=!c.every(x=>x.checked);c.forEach(x=>x.checked=on);countBulk()}
  else if(s.go==='calall')calOut(Object.entries(H).filter(([,h])=>active(h)&&!h.stop&&h.nextDate>=today()));
  else if(s.go==='me')meDlg();
  else if(s.go==='meok'){setPref('me',(Object.fromEntries([...$('dlg').querySelectorAll('[data-me]')].map(x=>[x.dataset.me,x.value.trim()]))));stale();$('dlg').close();toast('保存しました');if(now()&&b.dataset.back)letterDlg()}
  else if(s.go==='goal')goalDlg();
  else if(s.go==='goalok'){setPref('goal',(Object.fromEntries([...$('dlg').querySelectorAll('[data-goal]')].map(x=>[x.dataset.goal,Calc.num(x.value)||0]))));stale();$('dlg').close();sum()}
  else if(s.lk){lk=s.lk;letterDlg()}
  else if(s.go==='lcopy')copy($('letT').value,'手紙をコピーしました');
  else if(s.go==='lprint'){$('paper').textContent=$('letT').value;document.body.classList.add('letter');window.print();document.body.classList.remove('letter')}
  else if(s.go==='inbox')sortShots(inbox());
  else if(s.go==='nearx')$('nearSale').hidden=true;
  else if(s.go==='salepin'){const i=cur.id;$('dlg').close();pin(i)}
  else if(s.go==='saleend'){const i=cur.id;await putSale(i,{state:M.on(SL[i])?'終了':'売出中'});$('dlg').close();toast(M.on(SL[i])?'売出中に戻しました':'掲載終了にしました')}
  else if(s.go==='saledel'){if(!b.dataset.sure){b.dataset.sure=1;b.textContent='もう一度押すと削除します';return}const i=cur.id;await dropSale(i);$('dlg').close();toast('削除しました')}
  else if(s.deldeal){if(!b.dataset.sure){b.dataset.sure=1;b.textContent='もう一度押すと消します';return}await Market.del('deals',s.deldeal);delete DL[s.deldeal];markGone('m'+s.deldeal);stale();render()}
  else if(s.go==='back')location.hash=view;
  else if(s.go==='close'){if(cur?.kind==='house'&&!cur.id)shots=[];$('dlg').close()}
  else if(s.go==='delvisit'){const c=cur;if(b.dataset.sure){if(await save(c.id,{visits:H[c.id].visits.filter(v=>v.id!==c.vid)}))$('dlg').close()}else{b.dataset.sure=1;b.textContent='もう一度押すと削除します'}}
  else if(s.go==='deltalk'){const c=cur;if(b.dataset.sure){if(await save(c.id,{talks:H[c.id].talks.filter(t=>t.id!==c.vid)}))$('dlg').close()}else{b.dataset.sure=1;b.textContent='もう一度押すと削除します'}}
  else if(s.go==='delphoto'){const p=s.p;if(!b.dataset.sure){b.dataset.sure=1;b.textContent='もう一度押すと削除します';return}
    const {[p]:_,...pi}=h.photoInfo||{};if(await save(id,{photos:h.photos.filter(x=>x!==p),photoInfo:pi})){dropPic(p);$('dlg').close()}}
  else if(!h)return;
  else if(s.go==='letter'){lk=(h.contacts||[]).some(c=>c.how==='手紙・はがき')?'again':'first';letterDlg()}
  else if(s.go==='lsent'){await save(id,{contacts:[...(h.contacts||[]),{id:nid('c'),how:'手紙・はがき',result:'送った',date:today(),memo:Work.LETTER[lk]}],nextDate:plus(14),nextWhat:'手紙の返事を確認',...(h.status==='見つけた'||h.status==='持ち主を調査中'?{status:'連絡中'}:{})});$('dlg').close();toast('送った記録と、2週間後の確認を入れました')}
  else if(s.go==='cal')calOut([[id,h]]);
  else if(s.go==='unstop'){if(!b.dataset.sure){b.dataset.sure=1;b.textContent='もう一度押すと外します';return}save(id,{stop:false})}
  else if(s.go==='delcontact'){const c=cur;if(b.dataset.sure){if(await save(id,{contacts:h.contacts.filter(x=>x.id!==c.vid)}))$('dlg').close()}else{b.dataset.sure=1;b.textContent='もう一度押すと削除します'}}
  else if(s.contact)open('contact',id,s.contact);
  else if(s.untag)save(id,{tags:h.tags.filter(t=>t!==s.untag)});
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
  if(e.target.id==='gsave'){const fs=[...e.target.files];e.target.value='';return fs.length&&openPlaces(fs)}
  if(/^deal/.test(e.target.id)){const fs=[...e.target.files];e.target.value='';return fs.length&&addDeals(fs)}
  if(e.target.id==='restore'){const f=e.target.files[0];e.target.value='';return f&&restore(f)}
  const fs=[...(e.target.files||[])];if(!fs.length)return;
  if(e.target.id==='photo'){const id=location.hash.slice(1);e.target.value='';addPhotos(id,fs)}
  if(e.target.id==='shot3'){e.target.value='';return pickHouse([...shots,...fs])}
  if(e.target.id==='album'){e.target.value='';return fromAlbum(fs)}
  if(e.target.id==='shot'||e.target.id==='shot2'){e.target.value='';now()?addPhotos(location.hash.slice(1),fs):pickHouse(fs)}
});
$('q').addEventListener('input',list);
$('pinF').addEventListener('change',()=>{pinF=$('pinF').value;render()});
$('dlg').addEventListener('input',e=>{if(cur?.kind==='calc')$('calcOut').innerHTML=calcOut(Object.fromEntries(new FormData($('fm'))),H[cur.id])});
$('dlg').addEventListener('change',e=>{if(e.target.closest('.bk'))countBulk();if(e.target.closest('.pl'))planLink()});
$('dayPick').addEventListener('change',()=>{dayOn=$('dayPick').value||today();dayFill()});
$('sort').addEventListener('change',()=>{sort=$('sort').value;if(sort==='near'&&!MapView.here())toast('地図で「現在地」を押すと、近い順に並びます');list()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!$('dlg').open)render()});
let oldHash='';
addEventListener('hashchange',()=>{const same=oldHash===location.hash;oldHash=location.hash;render();MapView.show(!$('mapv').hidden);if(!same)setY(0);const h=now();if(h&&wide()&&h.lat!=null)MapView.look([h.lat,h.lng],17)});
matchMedia('(min-width:1000px)').addEventListener('change',()=>{render();MapView.show(!$('mapv').hidden)});
addEventListener('dragover',e=>e.preventDefault());
addEventListener('drop',e=>{e.preventDefault();const fs=[...(e.dataTransfer?.files||[])];if(!fs.length)return;const im=fs.filter(f=>/^image\//.test(f.type));if(im.length)return now()?addPhotos(location.hash.slice(1),im):fromAlbum(im);const j=fs.filter(f=>/json/i.test(f.name+f.type)),g=fs.filter(f=>!j.includes(f)&&!/^image\//.test(f.type));const c=g.filter(f=>/\.(csv|zip)$/i.test(f.name));if(j.length||c.length)dropped(j,c);else if(g.length)addGpx(g)});

function pin(id){view='map';location.hash='map';render();setTimeout(()=>{MapView.show(true);MapView.place(id,H[id]||SL[id]||(newSale&&id==='s-new'?newSale:undefined))},60)}
async function placed(id,lat,lng){
  if(/^s-/.test(id||'')){if(id==='s-new'){const s=newSale;newSale=null;return addSale({...s,lat,lng,about:false})}await putSale(id,{lat,lng,about:false});return toast('位置を保存しました')}
  if(id){if(await save(id,{lat,lng,...(H[id].about?{about:false}:{})})){toast('ピンの位置を保存しました');tried.delete(id);survey(id);const w=await MapView.where(lat,lng);if(w.town&&H[id])save(id,w)}return}
  if(shots.length){const fs=shots;shots=[];const id=await quickHouse(lat,lng);if(!id){shots=fs;return}survey(id);await addPhotos(id,fs,'外観');location.hash=id;return toast('登録しました。住所はあとから直せます')}
  spot={lat,lng};open('house');
  const w=await MapView.where(lat,lng),t=w.town,f=$('f-addr');if(t&&spot)Object.assign(spot,w);
  if(t&&f&&!f.value&&cur?.kind==='house'&&!cur.id)f.value=t;
  const n=Object.values(H).find(h=>h.lat!=null&&far([lat,lng],[h.lat,h.lng])<=15);if(n&&f&&cur?.kind==='house'&&!cur.id&&!$('dup'))f.closest('label').insertAdjacentHTML('afterend',`<p class="hot" id="dup">すぐ近くに「${E(n.addr)}」が登録済みです。</p>`);
}
const toUrl=b=>new Promise((ok,ng)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=ng;r.readAsDataURL(b)});
const phone=()=>/iPhone|iPad|Android/.test(navigator.userAgent)||(navigator.maxTouchPoints>1&&/Mac/.test(navigator.platform));
// 消した家と道の番号。もう一方の端末から戻ってこないように覚えておく
const gone=()=>{try{return JSON.parse(mem('gone')||'{}')}catch{return {}}};
function markGone(id){mem('gone',JSON.stringify({...gone(),[id]:Date.now()}))}
const EXP={export:'写真も入れて書き出す',exportlite:'写真なしで書き出す（軽い）'};
let ready=null;
function stale(){if(ready){ready=null;for(const k in EXP){const b=document.querySelector(`[data-go=${k}]`);if(b)b.textContent=EXP[k]}}}
// 写真は1枚ずつ文字にして小分けに持つ（全部を1つの長い文にすると、枚数が多いとき落ちるため）
async function pack(pics){
  await chain;
  const parts=[JSON.stringify({app:'akiya-note',v:1,at:today(),gone:gone(),houses:await Store.all('houses'),tracks:await Store.all('tracks'),sales:SL,deals:DL,inbox:inbox(),prefs:{me:pref('me'),goal:pref('goal'),at:pref('prefAt')}}).slice(0,-1)+',"photos":{'];
  let first=true;
  if(pics)for(const k of await Store.keys('photos')){const b=await Store.get('photos',k);if(!b)continue;parts.push(new Blob([(first?'':',')+JSON.stringify(k)+':'+JSON.stringify(await toUrl(b))]));first=false}
  return [...parts,'}}'];
}
const mem=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch{return null}};
const madeBackup=()=>{mem('backupAt',today());backupNote()};
async function backupNote(){
  const d=mem('backupAt'),n=Object.keys(H).length,old=!d||(new Date(today())-new Date(d))/864e5>=14;
  $('backupT').textContent=d?`最後に控えを保存した日 ${fmt(d)}${old&&n?'。2週間以上たっています':''}`:n?'控えはまだ保存していません':'';
  $('backupT').classList.toggle('hot',!!(old&&n));
}
async function backup(b,pics){
  const k=b.dataset.go;
  try{
    if(ready?.k!==k){stale();b.disabled=true;b.textContent='準備中…';
      const f=new File(await pack(pics),`akiya-note-${today()}${pics?'':'-light'}.json`,{type:'application/json'});ready={k,f};b.disabled=false;b.textContent=`保存先を選ぶ（${f.size>1e6?(f.size/1e6).toFixed(1)+'MB':Math.ceil(f.size/1e3)+'KB'}）`;return}
    const f=ready.f;stale();
    if(phone()&&navigator.canShare?.({files:[f]}))await navigator.share({files:[f]});else save2(f);
    if(pics)madeBackup();
  }catch(e){b.disabled=false;stale();b.textContent=EXP[k];if(e?.name!=='AbortError')toast('書き出せませんでした')}
}
// 読み込みは足すか合わせるだけ。消えるのは、もう一方で自分が消した項目だけ
let gave={back:[],drop:[]};
// 別の端末の記録を、項目ごとに新しい方を残して合わせる。画面の中身（H）と端末の中を同時に直し、合わせている間の入力を上書きしない
let lost=0;
const keep=(k,h)=>{H[k]=h;chain=chain.then(()=>Store.put('houses',k,h)).catch(()=>{lost++})};
async function absorb(d,auto){
  lost=0;
  const r={add:0,upd:0,t:0,p:0,ng:0},mine=gone(),theirs=d.gone&&typeof d.gone==='object'?d.gone:{},hasP=new Set(await Store.keys('photos')),T=await Store.all('tracks');
  gave={back:[],drop:Object.keys(theirs).filter(k=>H[k]&&theirs[k]>(H[k].upd||H[k].made||0))};
  const dead=new Set();
  for(const [k,x] of Object.entries(d.houses||{})){if(!/^h-[\w.-]+$/.test(k)||typeof x?.addr!=='string'){r.ng++;continue}const h=Sync.clean(x);if(!STATUS.includes(h.status))h.status=STATUS[0];
    if(!H[k]){if(mine[k]>(h.upd||h.made||0)){gave.back.push(['houses',k,h]);continue}keep(k,h);r.add++;continue}
    const m=Sync.merge(H[k],h);for(const p of H[k].photos||[])if(!m.photos.includes(p))dead.add(p);if(!Sync.same(m,H[k])){keep(k,m);r.upd++}}
  await chain;
  for(const [k,t] of Object.entries(d.tracks||{})){if(!/^t[\w.-]+$/.test(k)||!Array.isArray(t?.pts)||t.pts.length<2||!t.pts.every(p=>Array.isArray(p)&&p.length>2&&p.every(Number.isFinite))){r.ng++;continue}
    if(!T[k]){if(mine[k]>(t.upd||t.end||t.start||0)){gave.back.push(['tracks',k,t]);continue}await Store.put('tracks',k,t);r.t++}
    else{const m=Sync.track(T[k],t);if(!Sync.same(m,{name:'',memo:'',...T[k]})){await Store.put('tracks',k,m);r.t++}}}
  for(const [k,u] of Object.entries(d.photos||{})){if(hasP.has(k))continue;if(!/^p[\w.-]+$/.test(k)||!/^data:image\//.test(u)){r.ng++;continue}const [h,b]=u.split(',');const x=Uint8Array.from(atob(b),c=>c.charCodeAt(0));await Store.put('photos',k,new Blob([x],{type:/data:(image\/[a-z+]+)/.exec(h)?.[1]||'image/jpeg'}));r.p++}
  let sn=0,dn=0;
  for(const [k,s] of Object.entries(d.sales||{})){if(!/^s-[\w.-]+$/.test(k)||typeof s?.addr!=='string'){r.ng++;continue}if(SL[k]?Sync.newer(cleanSale(s),SL[k],cleanSale(s),cleanSale(SL[k])):!(mine[k]>(s.upd||0))){await Market.put('sales',k,SL[k]=cleanSale(s));sn++}}
  gave.sdrop=Object.keys(theirs).filter(k=>SL[k]&&theirs[k]>(SL[k].upd||0));
  for(const [k,c] of Object.entries(d.deals||{})){if(!/^\d{5}$/.test(k)||!Array.isArray(c?.rows)||!c.rows.every(x=>Array.isArray(x)&&x.length>9&&Number.isFinite(x[3])&&Number.isFinite(x[7])&&typeof x[2]==='string')){r.ng++;continue}
    const o=DL[k];if(o&&o.at===c.at&&o.rows.length===c.rows.length||mine['m'+k]>(c.u||0))continue;const n=!o||c.at>o.at?Market.merge(o,c):Market.merge(c,o),u=Math.max(o?.u||0,c.u||0);if(u)n.u=u;await Market.put('deals',k,DL[k]=n);dn++}
  {const have=new Set([...await Store.keys('photos')]),used=new Set(Object.values(H).flatMap(h=>h.photos||[])),g={...mine,...theirs},a=auto?inbox().filter(x=>!used.has(x.p)&&!g[x.p]):inbox();for(const x of Array.isArray(d.inbox)?d.inbox:[])if(/^p\w+$/.test(x?.p)&&(auto?!g[x.p]:have.has(x.p))&&!used.has(x.p)&&!a.some(y=>y.p===x.p))a.push({p:x.p,at:+x.at||Date.now(),...(Number.isFinite(x.lat)&&Number.isFinite(x.lng)?{lat:x.lat,lng:x.lng}:{})});if(JSON.stringify(a)!==JSON.stringify(inbox()))setInbox(a);const w=pref('prefAt'),v=d.prefs?.at||{};for(const k of ['me','goal']){const x=d.prefs?.[k];if(x&&typeof x==='object'&&Object.keys(x).length&&(!mem(k)||(+v[k]||0)>(w[k]||0))){mem(k,JSON.stringify(x));if(v[k])mem('prefAt',JSON.stringify({...pref('prefAt'),[k]:+v[k]}))}}}
  if(lost)throw Error('full');
  return {r,dead,sn,dn,theirs};
}
async function restore(f){
  toast('読み込んでいます…');
  try{
    const d=JSON.parse(await f.text());if(d.app!=='akiya-note')throw 0;await chain;
    const {r,dead,sn,dn}=await absorb(d);
    await load();for(const p of dead)await dropPic(p);
    const bh=gave.back.filter(x=>x[0]==='houses').length,bt=gave.back.length-bh,none=!sn&&!dn&&!gave.sdrop.length&&!r.add&&!r.upd&&!r.t&&!r.p&&!r.ng;
    cur=null;$('toast').hidden=true;$('dlg').innerHTML=`<form><h2 id="dlgT">${none&&!gave.back.length&&!gave.drop.length?'もう同じ中身です':'読み込みました'}</h2><dl class="kpi"><div><dt>新しい家</dt><dd>${r.add}<em>軒</em></dd></div><div><dt>更新した家</dt><dd>${r.upd}<em>軒</em></dd></div><div><dt>道</dt><dd>${r.t}<em>本</em></dd></div><div><dt>写真</dt><dd>${r.p}<em>枚</em></dd></div></dl>${sn||dn?`<p>売り物件${sn}件、成約価格${dn}市町村も入れました。</p>`:''}<p class="sub">同じ家は、項目ごとにあとから直した方を残しました。</p>${r.ng?`<p class="hot">形が違って読めなかった記録が${r.ng}件あります。元の端末の記録は消さずに残してください。</p>`:''}${gave.back.length?`<p>この端末で前に消した${[bh&&`家${bh}軒`,bt&&`道${bt}本`].filter(Boolean).join('と')}は、入れていません。</p><button type="button" data-go="back2">消した物も戻す</button>`:''}${gave.drop.length+gave.sdrop.length?`<p>もう一方の端末で${[gave.drop.length&&`消した家が${gave.drop.length}軒`,gave.sdrop.length&&`消した売り物件が${gave.sdrop.length}件`].filter(Boolean).join('、')}あります：${[...gave.drop.map(k=>E(H[k].addr)),...gave.sdrop.map(k=>E(SL[k].addr))].join('、')}</p><button type="button" class="del" data-go="dropgone">この端末でも消す</button>`:''}<button type="button" class="main" data-go="close">閉じる</button></form>`;
    if(!$('dlg').open)$('dlg').showModal();
  }catch{toast('このファイルは読み込めませんでした。空き家調査ノートで書き出したファイルか確かめてください')}
}
async function giveBack(){const g=gone();for(const [s,k,x] of gave.back){await Store.put(s,k,{...x,upd:Date.now()});delete g[k]}mem('gone',JSON.stringify(g));const n=gave.back.length;gave.back=[];await load();$('dlg').close();toast(`${n}件を戻しました`)}
// 売り物件
let newSale=null;const told=new Set();
const cleanSale=s=>{const o={};for(const k of ['addr','price','kind','land','bldg','built','plan','url','memo','state'])o[k]=typeof s[k]==='string'||typeof s[k]==='number'?String(s[k]):'';if(!/^https?:\/\//.test(o.url))o.url='';for(const k of ['lat','lng','made','upd'])if(Number.isFinite(s[k]))o[k]=s[k];o.about=!!s.about;return o};
async function putSale(id,x){const s={...SL[id],...x,upd:Date.now()};try{await Market.put('sales',id,s)}catch{toast('保存できませんでした。端末の空き容量を確かめてください');return false}SL[id]=s;stale();render();return true}
async function dropSale(id){await Market.del('sales',id);delete SL[id];markGone(id);stale();render()}
function saleDlg(id,vals){const s=SL[id];if(id&&!s)return;cur={kind:'sale',id};$('dlg').innerHTML=M.form(s);if(vals)for(const k in vals){const f=$('fm').elements[k];if(f&&vals[k]!=null)f.value=vals[k]}if(!$('dlg').open)$('dlg').showModal()}
$('dlg').addEventListener('input',e=>{if(e.target.id!=='f-paste')return;const g=Market.guess(e.target.value),n=[];
  for(const [k,t] of [['addr','住所'],['price','価格'],['kind','種別'],['land','土地'],['bldg','建物'],['built','建った年'],['plan','間取り'],['url','URL']])if(g[k]){$('f-'+k).value=g[k];n.push(t)}
  $('pasteT').textContent=n.length?`読み取りました：${n.join('、')}。違っていたら下で直してください。`:'読み取れる項目がありませんでした。下に直接入れてください。'});
async function saveSale(id,d){
  const {paste,...x}=d,p=Calc.num(x.price);if(!x.addr){$('ok').disabled=false;return}x.price=p?String(p):'';if(x.url&&!/^https?:\/\//.test(x.url))x.url='';
  if(id){const moved=x.addr!==SL[id].addr&&SL[id].about?await Market.find(x.addr):null;if(await putSale(id,{...x,...moved})){mem('draft','');$('dlg').close();toast('保存しました')}else $('ok').disabled=false;return}
  $('ok').textContent='場所を調べています…';const f=await Market.find(x.addr);mem('draft','');$('dlg').close();
  if(f)return addSale({...x,...f});
  newSale=x;const c=MapView.center();toast('住所から場所がわかりませんでした。地図で合わせてください');pin('s-new')}
async function addSale(x){const id=nid('s-');if(!await putSale(id,{...x,state:'売出中',made:Date.now()}))return;told.add(id);if(!wide()){view='map';location.hash='map'}render();setTimeout(()=>{MapView.show(true);MapView.look([x.lat,x.lng],x.about?16:18)},80);toast(x.about?'登録しました。位置は、だいたいです':'登録しました')}
function saleCard(id){const s=SL[id],d=document.createElement('div');if(!s)return d;const n=Object.entries(H).filter(([,h])=>h.lat!=null&&far([s.lat,s.lng],[h.lat,h.lng])<=500).length;
  d.innerHTML=`<b>${M.ask(s)}</b>${E(s.addr)}<br><span class="subp">${E(M.spec(s))}${s.about?'<br>位置は、だいたい':''}${n?`<br>500m以内に登録した家 ${n}軒`:''}</span><div class="two">${s.url?`<a class="btnl" href="${E(s.url)}" target="_blank" rel="noopener">掲載ページ</a>`:''}<button class="main" data-sale="${E(id)}">詳しく</button></div>`;return d}
// 歩いていて売り物件に近づいたら、1回だけ知らせる（アプリを開いている間）
function moved(p,acc){if(!loaded||acc>100)return;const n=M.near(SL,p,200).filter(([id,s,m])=>!told.has(id)&&m<=(s.about?200:120));if(!n.length)return;n.forEach(([id])=>told.add(id));
  $('nearSale').innerHTML=`<div>${n.slice(0,3).map(M.row).join('')}</div><button data-go="nearx" aria-label="知らせを閉じる">閉じる</button>`;$('nearSale').hidden=false}
// 町名と市町村の番号。古い記録には無いので、開いたときに調べて足す
const towned=new Set();
async function townOf(id){const h=H[id];if(!h||h.lat==null||(h.town&&h.muni)||towned.has(id)||!navigator.onLine)return;towned.add(id);const w=await MapView.where(h.lat,h.lng);if(w.muni&&H[id])save(id,{muni:w.muni,...(w.town?{town:w.town}:{})})}
const dealBox=(muni,town,all)=>`<div class="deals" data-muni="${E(muni)}" data-town="${E(town)}">${M.deals(DL[muni],town,all)}</div>`;
function marketSec(h){if(h.lat==null)return sec('market','近くの相場','','<p class="sub">ピンを刺すと、近くの売り物件と町の成約価格が出ます。</p>');
  const n=M.near(SL,[h.lat,h.lng]);return sec('market','近くの相場','<button data-go="addsale">売り物件を足す</button>',`<h3>売出中　500m以内に${n.length}件</h3>${n.map(M.row).join('')||'<p class="sub">登録した売り物件はありません。</p>'}<h3>成約価格　${E(h.town||'')}</h3>${dealBox(h.muni,h.town)}`)}
// 今いる場所（または地図の真ん中）の相場
async function areaDlg(){
  const me=MapView.here(),p=me&&far(me,MapView.center())<150?me:MapView.center();cur=null;if(MapView.zoom()<13)return toast('地図を大きくして、調べたい場所に合わせてください');
  const n=M.near(SL,p),head=t=>`<form><h2 id="dlgT">${t}</h2><p class="sub">${p===me?'今いる場所':'地図の真ん中'}のまわり</p><h3>売出中　500m以内に${n.length}件</h3>${n.map(M.row).join('')||'<p class="sub">登録した売り物件はありません。</p>'}<button type="button" data-go="addsale">売り物件を足す</button>`,foot='<div class="acts one"><button type="button" class="main" data-go="close">閉じる</button></div></form>';
  $('dlg').innerHTML=head('この付近の相場')+'<p class="sub">町名を調べています…</p>'+foot;$('dlg').showModal();const mark=$('dlg').firstChild;
  const w=await MapView.where(...p),c=DL[w.muni],k='city'+w.muni;let city=c?c.pref+c.city:mem(k)||'';if(!city&&w.town){city=await Market.city(w.town,...p);if(city)mem(k,city)}
  if($('dlg').firstChild!==mark)return;
  $('dlg').innerHTML=head(`${E(w.town||'この付近')}の相場`)+`<h3>成約価格</h3>${dealBox(w.muni,w.town)}${w.town?`<h3>ポータルで探す</h3><p class="sub">「${E(city+w.town)}」の検索が開きます。気になる物件は、文章をコピーして「売り物件を足す」に貼ると、地図に残ります。</p>${M.links(city+w.town)}`:''}`+foot}
async function addDeals(fs){
  toast('読み込んでいます…');const got=[],bad=[];
  for(const f of fs)try{const g=await Market.take(f);for(const k in g){DL[k]={...Market.merge(DL[k],g[k]),u:Date.now()};await Market.put('deals',k,DL[k]);got.push([k,g[k].rows.length])}}catch{bad.push(f.name)}
  stale();render();cur=null;$('toast').hidden=true;
  $('dlg').innerHTML=`<form><h2 id="dlgT">${got.length?'成約価格を入れました':'読み込めませんでした'}</h2>${got.map(([k,n])=>`<p><b>${E(DL[k].pref+DL[k].city)}</b>　${n.toLocaleString()}件</p>`).join('')}${bad.length?`<p class="hot">読めなかったファイル：${bad.map(E).join('、')}</p><p class="sub">不動産情報ライブラリの「ダウンロード」で保存したファイルか確かめてください。</p>`:''}<button type="button" class="main" data-go="close">閉じる</button></form>`;if(!$('dlg').open)$('dlg').showModal()}
function marketBox(){const s=Object.entries(SL).sort((a,b)=>M.on(b[1])-M.on(a[1])||b[1].made-a[1].made);
  $('sales').innerHTML=s.map(([id,x])=>M.row([id,x])).join('')||'<p class="sub">まだありません。ポータルで見つけた物件を登録すると、地図に値札が出て、近くに来たときに知らせます。</p>';
  $('dealsT').innerHTML=Object.values(DL).map(c=>{const q=c.rows.map(r=>r[7]);return `<div class="todo"><p><b>${E(c.pref+c.city)}</b><br><span class="sub">${c.rows.length.toLocaleString()}件・${Market.qt(Math.min(...q))}〜${Market.qt(Math.max(...q))}</span></p><button class="del" data-deldeal="${c.code}">消す</button></div>`}).join('')||'<p class="sub">まだ入っていません。</p>'}
// 回る順番
let plans=[];
function planDlg(){
  const me=MapView.here(),near=x=>me?far(me,[x.lat,x.lng]):0,ok=([,h])=>active(h)&&!h.stop&&h.lat!=null,due=Object.entries(H).filter(x=>ok(x)&&isDue(x[1])),more=Object.entries(H).filter(x=>ok(x)&&!isDue(x[1])).sort((a,b)=>near(a[1])-near(b[1])||Work.score(b[1]).n-Work.score(a[1]).n).slice(0,12);
  cur=null;$('dlg').innerHTML=`<form><h2 id="dlgT">回る順番</h2><p class="sub">回る家に印を付けると、行ったり来たりの少ない順に並べます。距離は直線です。${me?'':'地図で「現在地」を押しておくと、今いる場所から並べます。'}</p><div id="planO"></div>${[['今日までの予定',due,1],[me?'近くの家':'ほかの家',more,0]].map(([t,r,c])=>r.length?`<h3>${t}</h3>${r.map(([id,h])=>`<label class="gp pl"><input type="checkbox" value="${E(id)}"${c?' checked':''}><span><b>${E(h.addr)}</b><small>${[E(h.status),me&&long(near(h))].filter(Boolean).join('・')}</small></span></label>`).join('')}`:'').join('')||'<p class="sub">位置のある家がまだありません。</p>'}<div class="acts one"><button type="button" class="main" data-go="close">閉じる</button></div></form>`;
  if(!$('dlg').open)$('dlg').showModal();$('dlg').scrollTop=0;planLink()}
function planLink(){
  const p=MapView.here(),xs=[...$('dlg').querySelectorAll('.pl input:checked')].map(x=>({id:x.value,...H[x.value]})),r=Work.order(p&&{lat:p[0],lng:p[1]},xs,far),parts=[];for(let i=0;i<r.list.length;i+=9)parts.push(r.list.slice(i,i+9));plans=r.list;
  $('planO').innerHTML=xs.length?`<ol class="plan">${r.list.map(h=>`<li><b>${E(h.addr)}</b></li>`).join('')}</ol><p class="sub">およそ${r.km.toFixed(1)}km</p>${parts.map((g,i)=>`<a class="btnl go" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/${i?encodeURIComponent(at(parts[i-1].at(-1))):''}/${g.map(h=>encodeURIComponent(at(h))).join('/')}">Googleマップで開く${parts.length>1?`（${i*9+1}〜${i*9+g.length}軒目）`:''}</a>`).join('')}`:'<p class="sub">回る家を選んでください。</p>'}
// まとめて変える
function bulkDlg(){const q=$('q').value.trim(),r=Object.entries(H).filter(([,h])=>match(filter,h)&&(!q||h.addr.includes(q)));
  cur=null;$('dlg').innerHTML=`<form><h2 id="dlgT">まとめて変える</h2><p class="sub">一覧で「${E(filter)}」に出ている${r.length}軒から選びます。</p><fieldset><label>状況<select id="b-st"><option value="">変えない</option>${opt(STATUS)}</select></label><label>次に行く日<input type="date" id="b-d"></label></fieldset><label>付けるタグ<input id="b-t" maxlength="20"></label><div class="head glist"><h3>家</h3><button type="button" data-go="bulkall">全部選ぶ</button></div>${r.map(([id,h])=>`<label class="gp bk"><input type="checkbox" value="${E(id)}"><span><b>${E(h.addr)}</b><small>${E(h.status)}</small></span></label>`).join('')}<div class="acts"><button type="button" data-go="close">やめる</button><button type="button" class="main" data-go="bulkok" id="bok"></button></div></form>`;if(!$('dlg').open)$('dlg').showModal();$('dlg').scrollTop=0;countBulk()}
function countBulk(){const n=$('dlg').querySelectorAll('.bk input:checked').length;$('bok').disabled=!n;$('bok').textContent=n?`${n}軒を変える`:'家を選んでください'}
async function bulkOk(b){const st=$('b-st').value,d=$('b-d').value,t=$('b-t').value.trim().replace(/^#/,''),ids=[...$('dlg').querySelectorAll('.bk input:checked')].map(x=>x.value);if(!st&&!d&&!t)return toast('変える内容を選んでください');b.disabled=true;let n=0;
  for(const i of ids){const h=H[i];if(await save(i,{...(st?{status:st}:{}),...(st==='見送り'?{nextDate:''}:d&&!h.stop?{nextDate:d,nextWhat:h.nextWhat||'訪問'}:{}),...(t?{tags:[...new Set([...(h.tags||[]),t])]}:{})}))n++}
  $('dlg').close();toast(`${n}軒を変えました`)}
// カレンダー
async function calOut(r){if(!r.length)return toast('これからの予定がありません');const f=new File([Work.ics(r)],`akiya-${r.length>1?'yotei':r[0][1].nextDate}.ics`,{type:'text/calendar'});
  if(phone()&&navigator.canShare?.({files:[f]})){await navigator.share({files:[f]}).catch(e=>e?.name!=='AbortError'&&save2(f));return}save2(f);toast('カレンダーのファイルを作りました。開くと予定に入ります')}
// 自分の名前と目標
const setPref=(k,v)=>{mem(k,JSON.stringify(v));mem('prefAt',JSON.stringify({...pref('prefAt'),[k]:Date.now()}));Cloud.poke()};
const pref=k=>{try{return JSON.parse(mem(k)||'{}')||{}}catch{return {}}};
const ME=[['co','会社名'],['name','氏名'],['lic','免許番号'],['tel','電話'],['mail','メール'],['addr','住所']];
function meDlg(back){const m=pref('me');cur=null;$('dlg').innerHTML=`<form><h2 id="dlgT">差出人</h2><p class="sub">手紙に入れます。</p>${ME.map(([k,t])=>`<label>${t}<input data-me="${k}" maxlength="80" value="${E(m[k])}"></label>`).join('')}<div class="acts"><button type="button" data-go="close">やめる</button><button type="button" class="main" data-go="meok"${back?' data-back="1"':''}>保存する</button></div></form>`;if(!$('dlg').open)$('dlg').showModal()}
let lk='first';
function letterDlg(){const h=now(),m=pref('me');if(!h||h.stop)return;if(!m.co||!m.name)return meDlg(true);const d=new Date();cur=null;
  $('dlg').innerHTML=`<form><h2 id="dlgT">持ち主への手紙</h2><div class="chips">${Object.entries(Work.LETTER).map(([k,t])=>`<button type="button" data-lk="${k}" aria-pressed="${k===lk}">${t}</button>`).join('')}</div><label>文面（直せます）<textarea id="letT" rows="16">${E(Work.letter(lk,h,m,`${d.getFullYear()}年${d.getMonth()+1}月${d.getDate()}日`))}</textarea></label><div class="chips"><button type="button" data-go="lcopy">コピー</button><button type="button" data-go="lprint">印刷・PDF</button><button type="button" data-go="me">差出人を直す</button></div><div class="acts"><button type="button" data-go="close">閉じる</button><button type="button" class="main" data-go="lsent">送ったと記録する</button></div></form>`;if(!$('dlg').open)$('dlg').showModal();$('dlg').scrollTop=0}
const GOAL=[['km','歩く道','km'],['found','見つける家','軒'],['visits','訪問','回'],['sent','持ち主への連絡','回']];
function goalDlg(){const g=pref('goal');cur=null;$('dlg').innerHTML=`<form><h2 id="dlgT">今月の目標</h2>${GOAL.map(([k,t,u])=>`<label>${t}（${u}）<input data-goal="${k}" inputmode="decimal" maxlength="6" value="${g[k]||''}"></label>`).join('')}<div class="acts"><button type="button" data-go="close">やめる</button><button type="button" class="main" data-go="goalok">保存する</button></div></form>`;$('dlg').showModal()}
function goalBox(){const g=pref('goal'),m=today().slice(0,7),s=Stats.make(H,MapView.tracks(),MapView.km,m+'-01',m+'-31'),v={km:s.km,found:s.found,visits:s.visits,sent:Object.values(H).flatMap(h=>h.contacts||[]).filter(c=>c.date.startsWith(m)).length},r=GOAL.filter(([k])=>g[k]);
  $('goals').innerHTML=r.map(([k,t,u])=>{const p=Math.min(100,v[k]/g[k]*100);return `<div class="bar"><span>${t}</span><i><u style="width:${p}%"></u></i><b>${Math.round(v[k]/g[k]*100)}%</b><small>${k==='km'?v[k].toFixed(1):v[k]}／${g[k]}${u}</small></div>`}).join('')||'<p class="sub">目標を決めると、今月どこまで進んだかが出ます。</p>'}
// Googleマップの保存した場所
const GHOW=`<form><h2 id="dlgT">Googleマップの保存した場所</h2><p>スターやリストを、家として取り込みます。Googleマップ側の記録は消えません。</p>
<ol><li><a href="https://takeout.google.com/" target="_blank" rel="noopener">Google データ エクスポート</a>を開き、Googleマップで使っているアカウントでログインする</li><li><b>「選択をすべて解除」</b>を押し、<b>「保存済み」</b>と<b>「マップ（マイプレイス）」</b>の2つだけに印を付ける</li><li><b>「次のステップ」</b>→<b>「エクスポートを作成」</b>を押す</li><li>Googleから届くメールのリンクで、ZIPファイルを保存する</li><li>下のボタンで、そのZIPを選ぶ</li></ol>
<label class="file main take">ファイルを選ぶ（ZIP・CSV・JSON）<input type="file" id="gsave" multiple></label><p class="sub">ファイルはこの端末の中で読み、取り込む場所を次の画面で選べます。</p><button type="button" data-go="close">閉じる</button></form>`;
let found=[],gotIds=[];
async function dropped(j,c){const r=await Places.read((j[0]||c[0])).catch(()=>null);if(r)return openPlaces([...j,...c]);if(j.length)restore(j[0]);else addDeals(c)}
const pname=x=>[x.addr,x.name].filter(Boolean).join('　')||'名前のないピン';
const phow=x=>x.lat!=null?'位置あり':Places.looks(x.addr)?'住所から調べる':'位置なし';
async function openPlaces(fs){
  toast('読み込んでいます…');const all=[],bad=[];for(const f of fs){const r=await Places.read(f).catch(()=>null);if(r)all.push(...r);else bad.push(f.name)}
  found=Places.join(all);cur=null;$('toast').hidden=true;const g=[...new Set(found.map(x=>x.lists[0]))],hs=Object.entries(H).filter(([,h])=>h.lat!=null);
  const row=(x,i)=>{const have=!!H[x.id],n=!have&&x.lat!=null&&hs.find(([,h])=>far([x.lat,x.lng],[h.lat,h.lng])<20);return `<label class="gp"><input type="checkbox" value="${E(x.id)}" data-in="${i}"${have?' disabled':g.length===1&&x.japan&&!n?' checked':''}><span><b>${E(pname(x))}</b><small>${[have?'取り込み済み':phow(x),n&&`すぐ近くに登録済み：${E(n[1].addr)}`,!x.japan&&'日本の外',x.note&&E(x.note.split('\n')[0].slice(0,40))].filter(Boolean).join('・')}</small></span></label>`};
  $('dlg').innerHTML=found.length?`<form><h2 id="dlgT">取り込む場所を選ぶ</h2><p class="sub">${found.length}か所見つかりました。お店などは選ばずに、家だけ選べます。</p>${bad.length?`<p class="hot">読めなかったファイル：${bad.map(E).join('、')}</p>`:''}${g.map((t,i)=>{const r=found.filter(x=>x.lists[0]===t);return `<div class="head glist"><h3>${E(t)}　${r.length}</h3><button type="button" data-glist="${i}">全部選ぶ</button></div>${r.map(x=>row(x,i)).join('')}`}).join('')}<div class="acts"><button type="button" data-go="close">やめる</button><button type="button" class="main" data-go="gsaveok" id="gok"></button></div></form>`
    :`<form><h2 id="dlgT">保存した場所が見つかりませんでした</h2>${bad.length?`<p class="hot">読めなかったファイル：${bad.map(E).join('、')}</p>`:''}<p>Google データ エクスポートで「保存済み」か「マップ（マイプレイス）」を選んだファイルか確かめてください。</p><button type="button" class="main" data-go="close">閉じる</button></form>`;
  if(!$('dlg').open)$('dlg').showModal();$('dlg').scrollTop=0;countPlaces()}
function countPlaces(){const b=$('gok');if(!b)return;const n=$('dlg').querySelectorAll('.gp input:checked').length;b.textContent=n?`${n}か所を取り込む`:'選んでください';b.disabled=!n}
$('dlg').addEventListener('change',e=>{if(e.target.closest('.gp'))countPlaces()});
const rest=ms=>new Promise(r=>setTimeout(r,ms));
// 住所しかない場所と名前のないピンだけ、国土地理院に1件ずつ聞く。続けて聞くのは100件まで
async function takePlaces(b){
  const ids=new Set([...$('dlg').querySelectorAll('.gp input:checked')].map(x=>x.value)),xs=found.filter(x=>ids.has(x.id)&&!H[x.id]);b.disabled=true;$('dlg').querySelectorAll('.gp input,[data-glist],[data-go=close]').forEach(x=>x.disabled=true);
  let asked=0,ng=0,i=0;const n={exact:0,about:0,none:0},g=gone();gotIds=[];
  for(const x of xs){b.textContent=`取り込み中… ${++i}/${xs.length}`;let p=x.lat!=null?{lat:x.lat,lng:x.lng}:{},name=pname(x);
    if(x.lat==null&&Places.looks(x.addr)&&asked<100){asked++;const f=await Market.find(x.addr);if(f)p={lat:f.lat,lng:f.lng,about:true};await rest(150)}
    else if(x.lat!=null&&!x.addr&&!x.name&&asked<100){asked++;const w=await MapView.where(x.lat,x.lng);if(w.town){name=`${w.town}　名前のないピン`;Object.assign(p,w)}await rest(150)}
    const h={addr:name.slice(0,120),note:x.note,status:STATUS[0],...p,...(x.made?{made:x.made}:{}),upd:Date.now(),visits:[],photos:[],checks:[],damage:{},...(x.url?{gmap:x.url}:{}),src:'Googleマップ'};
    try{await Store.put('houses',x.id,h)}catch{ng=xs.length-gotIds.length;break}
    gotIds.push(x.id);delete g[x.id];n[p.lat==null?'none':p.about?'about':'exact']++}
  mem('gone',JSON.stringify(g));stale();const yes=gotIds;await load();const look=yes.filter(k=>unsure(H[k]));
  $('dlg').innerHTML=`<form><h2 id="dlgT">${yes.length}か所を取り込みました</h2><dl class="kpi"><div><dt>元の位置のまま</dt><dd>${n.exact}<em>か所</em></dd></div><div><dt>住所から出した</dt><dd>${n.about}<em>か所</em></dd></div><div><dt>位置なし</dt><dd>${n.none}<em>か所</em></dd></div></dl>${ng?`<p class="hot">${ng}か所は保存できませんでした。端末の空き容量を確かめてください。</p>`:''}${look.length?`<p>次の${look.length}か所は、位置を確かめてください。一覧の「位置を確認」からも開けます。</p>${look.slice(0,30).map(k=>`<button type="button" class="pick" data-near="${E(k)}"><b>${E(H[k].addr)}</b><span class="sub">${H[k].lat==null?'位置なし':'だいたい'}</span></button>`).join('')}${look.length>30?`<p class="sub">ほかに${look.length-30}か所</p>`:''}`:''}${yes.length?'<button type="button" class="del" data-go="gsaveundo">この取り込みを取り消す</button>':''}<button type="button" class="main" data-go="close">閉じる</button></form>`;$('dlg').scrollTop=0}
// 記録アプリのGPXを、通った道に足す。同じ道は1本のまま、続きがあれば伸ばす
async function addGpx(fs){
  toast('道を読み込んでいます…');
  const T=await Store.all('tracks'),out=[],bad=[];let same=0;const g=gone();
  for(const f of fs){
    let ts;try{ts=Gpx.read(await f.text(),f.lastModified||Date.now());if(!ts.length)throw 0}catch{bad.push(f.name);continue}
    for(const t of ts){const o=T[t.id];
      if(o&&o.pts.length>=t.pts.length&&(o.name||!t.name)){same++;continue}
      const n=o?{...(t.pts.length>o.pts.length?t:o),name:o.name||t.name,memo:o.memo||t.memo,upd:Date.now()}:g[t.id]?{...t,upd:Date.now()}:t;
      try{await Store.put('tracks',t.id,n)}catch{bad.push(f.name+'（空き容量を確かめてください）');continue}
      T[t.id]=n;delete g[t.id];out.push([n,!!o])}
  }
  mem('gone',JSON.stringify(g));if(out.length)await load();$('toast').hidden=true;
  if(out.length){const old=out.some(([t])=>today(new Date(t.start))!==today()),far=out.some(([t])=>Date.now()-t.start>30*864e5);if(far)MapView.roads('all');else if(old&&/today|none/.test(MapView.roadsNow()))MapView.roads('month')}
  if(out.length===1&&!bad.length&&!same){trackDlg(out[0][0].id);toast(out[0][1]?'前に入れた道の続きを足しました':'道を取り込みました');return}
  cur=null;$('dlg').innerHTML=`<form><h2 id="dlgT">${out.length?`道を${out.length}本取り込みました`:same?'もう入っている道です':'取り込めませんでした'}</h2>${out.map(([t,o])=>`<button type="button" class="pick" data-track="${E(t.id)}"><b>${fmt(today(new Date(t.start)))} ${trackTime(t)}</b><span class="sub">${MapView.km(t).toFixed(1)}km${o?'・続き':''}</span></button>`).join('')}${same?`<p class="sub">${same}本はもう入っていたので、そのままです。</p>`:''}${bad.length?`<p class="hot">読めなかったファイル：${bad.map(E).join('、')}</p><p class="sub">ルートヒストリーで「Export」→「GPX」を選んだファイルか確かめてください。</p>`:''}<button type="button" class="main" data-go="close">閉じる</button></form>`;
  if(!$('dlg').open)$('dlg').showModal();
}
// 前に取り込んだ「位置なし」「だいたい」の家は、元の保存場所のリンクから位置を入れ直す。自分で刺したピンは動かさない
async function repin(){let n=0;for(const [id,h] of Object.entries(H)){if(!unsure(h)||!h.gmap)continue;const p=Places.cell(h.gmap);if(!p)continue;const {about,...r}=h,x={...r,lat:+p[0].toFixed(7),lng:+p[1].toFixed(7),upd:Date.now()};if(await Store.put('houses',id,x).then(()=>true,()=>false)){H[id]=x;n++}}
  if(n)toast(`${n}軒のピンを、Googleマップの場所に刺しました`)}
async function load(){H=await Store.all('houses');await repin();[SL,DL]=await Promise.all([Market.all('sales'),Market.all('deals')]).catch(()=>[{},{}]);MapView.setTracks(await Store.all('tracks'));loaded=true;stale();render();backupNote()}
MapView.init({toast,placed,moved,unplaced:()=>{shots=[];if(newSale){const s=newSale;newSale=null;saleDlg(null,s)}},changed:()=>{stale();render()},ask:askRec,trackName:t=>`${fmt(today(new Date(t.start)))}　${MapView.km(t).toFixed(1)}km${t.name?'　'+t.name:''}`});
load().then(()=>{resume();cloudStart()}).catch(()=>toast('記録を読み込めませんでした。プライベートブラウズでは使えないことがあります'));
const sw=navigator.serviceWorker;
if(sw){const had=!!sw.controller;
  sw.addEventListener('controllerchange',()=>{if(had)$('newV').hidden=false});
  sw.register('sw.js').then(r=>document.addEventListener('visibilitychange',()=>{if(!document.hidden)r.update().catch(()=>{})})).catch(()=>{})}
$('newV').addEventListener('click',()=>location.reload());

// 自動でそろえる（cloud.js）
let taking=false,arrT=0;
for(const o of [Store,Market])for(const k of ['put','del']){const f=o[k];o[k]=async(...a)=>{const r=await f(...a);if(!taking)Cloud.poke();return r}}
const cloudApp={
  toast,
  // 入力の途中や、ピンを刺している間は合わせない
  busy:()=>$('dlg').open||!!shots.length||!$('placing').hidden,
  // 同じ端末の別のタブで直した分を取り込む
  async refresh(){await chain;const g=gone();let n=0;const take=(S,M,t,pre='')=>{for(const k in S)if(!M[k]?!(g[pre+k]>(S[k][t]||0)):(S[k][t]||0)>(M[k][t]||0)){M[k]=S[k];n++}for(const k in M)if(!S[k]&&g[pre+k]>(M[k][t]||0)){delete M[k];n++}};
    take(await Store.all('houses'),H,'upd');take(await Market.all('sales'),SL,'upd');take(await Market.all('deals'),DL,'u','m');if(n)render()},
  async parts(){await chain;const T=await Store.all('tracks'),live=MapView.liveId();
    return {core:{houses:Object.fromEntries(Object.entries(H).map(([k,h])=>[k,Sync.clean(h)])),sales:Object.fromEntries(Object.entries(SL).map(([k,s])=>[k,cleanSale(s)])),inbox:inbox(),prefs:{me:pref('me'),goal:pref('goal'),at:pref('prefAt')},gone:gone()},tracks:Object.fromEntries(Object.entries(T).filter(([k,t])=>k!==live&&t.pts?.length>1).map(([k,t])=>[k,{name:'',memo:'',...t}])),deals:DL}},
  async absorb(d){
    taking=true;
    try{
      await chain;const {r,dead,sn,dn,theirs}=await absorb({...d.core,tracks:d.tracks,deals:d.deals},true),T=await Store.all('tracks');let n=0;
      for(const k of gave.drop)if(H[k]&&theirs[k]>(H[k].upd||0)){await wipe(k);n++}
      for(const k of gave.sdrop||[]){await dropSale(k);n++}
      for(const k in T)if(theirs[k]>(T[k].upd||T[k].end||T[k].start||0)&&k!==MapView.liveId()){await MapView.drop(k);n++}
      for(const k in DL)if(theirs['m'+k]>(DL[k].u||0)){await Market.del('deals',k);delete DL[k];n++}
      const g=gone();for(const k in theirs)if(Number.isFinite(theirs[k]))g[k]=gave.drop.includes(k)||gave.sdrop?.includes(k)?theirs[k]:Math.max(g[k]||0,theirs[k]);mem('gone',JSON.stringify(g));
      for(const p of dead)await dropPic(p);gave={back:[],drop:[]};
      n+=r.add+r.upd+r.t+sn+dn;if(n){MapView.setTracks(await Store.all('tracks'));stale();render()}
      return {n,odd:r.ng}
    }finally{taking=false}},
  photos:{keys:()=>Store.keys('photos'),get:p=>Store.get('photos',p),async put(p,b){taking=true;try{await Store.put('photos',p,b)}finally{taking=false}},want:()=>[...new Set([...Object.values(H).flatMap(h=>h.photos||[]),...inbox().map(x=>x.p)])],show(){stale();if(!$('dlg').open)render()}},
  arrived(r){clearTimeout(arrT);arrT=setTimeout(()=>{if(!$('dlg').open)toast(r.got?.n?'もう1台で直した分が入りました':`写真が${r.photos}枚届きました`)},200)},
  status:cloudBox
};
function cloudBox(){
  const s=Cloud.state,on=Cloud.on,t=Cloud.at,soon=Cloud.exp&&Cloud.exp-Date.now()<14*864e5,when=t?`${today(new Date(t))===today()?'今日':fmt(today(new Date(t)))} ${hm(t)}にそろえました`:'';
  $('cloudT').className=s.bad||soon?'hot':'sub';$('cloudT').textContent=!on?'':s.t&&s.t!=='ok'?s.t:soon?`GitHubの鍵が${fmt(today(new Date(Cloud.exp)))}に切れます。「鍵を入れ直す」で新しくしてください`:when||'これからそろえます';
  $('cloudN').hidden=on;$('cloudY').hidden=!on;
}
const TOKEN=`https://github.com/settings/personal-access-tokens/new?name=akiya-note&description=${encodeURIComponent('空き家調査ノートの自動共有')}&expires_in=365&contents=write`;
const step2=`<p>GitHubで鍵を作ります。<b>「Only select repositories」</b>を選び、<b>${Cloud.NAME}</b>に印を付けて、いちばん下の<b>「Generate token」</b>を押します。</p><a class="btnl" href="${TOKEN}" target="_blank" rel="noopener">GitHubの「鍵を作る」を開く</a>`;
const tokenIn=`<label>できた鍵（github_pat_ で始まる文字）<input id="clTok" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="300"></label>`;
function cloudDlg(html){cur=null;$('dlg').innerHTML=`<form onsubmit="return false">${html}<p class="hot" id="clE" role="alert" hidden></p></form>`;if(!$('dlg').open)$('dlg').showModal();$('dlg').scrollTop=0}
const script=f=>new Promise((ok,ng)=>{const s=document.createElement('script');s.src=f;s.onload=ok;s.onerror=ng;document.head.append(s)});
async function cloudDo(k,b){
  const run=async(f,done)=>{const t=b.textContent;b.disabled=true;b.textContent='確かめています…';$('clE').hidden=true;try{await f();$('dlg').close();toast(done);cloudBox()}catch(e){if(!e.kind)console.error(e);$('clE').textContent=e.kind?e.message||'もう一度押してください':'つなげませんでした。もう一度試してください';$('clE').hidden=false;b.disabled=false;b.textContent=t}};
  if(k==='new')cloudDlg(`<h2 id="dlgT">1台目をつなぐ</h2><p class="sub">パソコンでするのが楽です。GitHubにログインしておいてください。</p><h3>1. 置き場所を作る</h3><p><b>「Private」</b>になっているのを確かめて、<b>「Create repository」</b>を押します。</p><a class="btnl" href="https://github.com/new?name=${Cloud.NAME}&visibility=private" target="_blank" rel="noopener">GitHubの「置き場所を作る」を開く</a><h3>2. 鍵を作る</h3>${step2}<h3>3. 鍵を貼り付ける</h3>${tokenIn}<p class="sub">鍵はこの端末の中だけに置きます。人に見せたり、チャットに書いたりしないでください。</p><div class="acts"><button type="button" data-go="close">やめる</button><button type="button" class="main" data-cl="newok">つなぐ</button></div>`);
  else if(k==='newok')run(()=>Cloud.first($('clTok').value),'つながりました。次は「もう1台をつなぐ」を押してください');
  else if(k==='renew')cloudDlg(`<h2 id="dlgT">鍵を入れ直す</h2>${step2}${tokenIn}<p class="sub">入れ直したら、もう1台も「もう1台をつなぐ」のコードでつなぎ直してください。</p><div class="acts"><button type="button" data-go="close">やめる</button><button type="button" class="main" data-cl="renewok">入れ直す</button></div>`);
  else if(k==='renewok')run(()=>Cloud.renew($('clTok').value),'鍵を入れ直しました');
  else if(k==='join')cloudDlg(`<h2 id="dlgT">この端末をつなぐ</h2><p>先につないだ端末で「まとめ」→<b>「もう1台をつなぐ」</b>を押し、出てきたQRコードを写します。</p><label class="file main take">QRコードを写す<input type="file" id="clQr" accept="image/*" capture="environment"></label><details><summary>コードを貼り付けてつなぐ</summary><label>AKN1. で始まるコード<input id="clCode" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="900"></label><button type="button" data-cl="joinok">このコードでつなぐ</button></details><button type="button" data-go="close">やめる</button>`);
  else if(k==='joinok')run(()=>Cloud.join($('clCode').value),'つながりました。記録をそろえています');
  else if(k==='show'){cloudDlg(`<h2 id="dlgT">もう1台をつなぐ</h2><ol><li>もう1台で、いつものアイコンからアプリを開く</li><li>「まとめ」→「もう1台がつながっている」→「QRコードを写す」を押す</li><li>この画面のQRコードを、大きめに写す</li></ol><div id="qr"></div><p class="hot">このコードがあれば記録を全部見られます。人に見せず、写真を撮って残さないでください。</p><button type="button" data-cl="copy">コードをコピー</button><button type="button" class="main" data-go="close">閉じる</button>`);
    try{if(typeof qrcode==='undefined')await script('qrcode.js');const q=qrcode(0,'M');q.addData(Cloud.pack());q.make();if($('qr'))$('qr').innerHTML=q.createSvgTag({cellSize:4,margin:16,scalable:true})}catch{if($('qr'))$('qr').textContent='QRコードを出せませんでした。「コードをコピー」を使ってください'}}
  else if(k==='copy')navigator.clipboard.writeText(Cloud.pack()).then(()=>toast('コピーしました。使い終わったら、送ったメモは消してください'),()=>toast('コピーできませんでした'));
  else if(k==='now'){b.disabled=true;await Cloud.sync();b.disabled=false;cloudBox();if(!Cloud.state.bad&&Cloud.state.t==='ok')toast('そろいました')}
  else if(k==='off'){if(!b.dataset.sure){b.dataset.sure=1;b.textContent='もう一度押すと切ります';return}delete b.dataset.sure;b.textContent='つながりを切る';Cloud.off();cloudBox();toast('切りました。この端末の記録は残っています')}
}
// 画面を写した写真からQRコードを読む。大きさを変えて何度か試す
async function readQr(f){
  if(typeof jsQR==='undefined')await script('jsqr.js');const m=await createImageBitmap(f).catch(async()=>{const i=new Image();i.src=URL.createObjectURL(f);await i.decode();return i}),c=document.createElement('canvas'),x=c.getContext('2d',{willReadFrequently:true}),W=m.width||m.naturalWidth,Hh=m.height||m.naturalHeight;
  for(const crop of [1,.6])for(const n of [900,1400,600,2000]){const w=W*crop,h=Hh*crop,z=Math.min(1,n/Math.max(w,h));c.width=Math.round(w*z);c.height=Math.round(h*z);x.drawImage(m,(W-w)/2,(Hh-h)/2,w,h,0,0,c.width,c.height);const r=jsQR(x.getImageData(0,0,c.width,c.height).data,c.width,c.height);if(r?.data)return r.data}
  return ''}
$('dlg').addEventListener('change',async e=>{if(e.target.id!=='clQr'||!e.target.files[0])return;const f=e.target.files[0],b=e.target.closest('label');e.target.value='';$('clE').hidden=true;b.classList.add('wait');toast('QRコードを読んでいます…');
  try{const t=await readQr(f);if(!t)throw {kind:'x',message:'QRコードを読めませんでした。画面を明るくして、まっすぐ大きめに写してください'};await Cloud.join(t);$('dlg').close();toast('つながりました。記録をそろえています');cloudBox()}catch(er){if(!er.kind)console.error(er);if($('clE')){$('clE').textContent=er.kind?er.message:'つなげませんでした。もう一度試してください';$('clE').hidden=false}$('toast').hidden=true}b.classList.remove('wait')});
$('dlg').addEventListener('close',()=>{if(!$('dlg').open)Cloud.poke()});
function cloudStart(){Cloud.start(cloudApp);cloudBox()}
}
