import * as E from './engine.js';
import {answer,EXAMPLES} from './qa.js';
import {createTree} from './tree.js';
import {makePlan} from './plan.js';
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const store={get:(k,d)=>{try{return localStorage.getItem('poe2_'+k)??d}catch{return d}},set:(k,v)=>{try{localStorage.setItem('poe2_'+k,v)}catch{}}};
const PUBLIC=document.documentElement.dataset.public==='1'; // 公開版：資料由主機定時產生，不需要本機程式
const api=async(u,o)=>{
  if(PUBLIC&&u.startsWith('/api/')){const q=new URL(u,location.href),n=q.pathname.slice(5);u=`./data/${n==='prices'?'prices-'+q.searchParams.get('league').replace(/[^\w]/g,'_'):n}.json`;o={cache:'no-cache'}}
  const r=await fetch(u,o),d=await r.json().catch(()=>null);if(!r.ok||!d) throw new Error(d?.error||'連線失敗');return d};
const link=(u,t)=>`<a href="${esc(u)}" target="_blank" rel="noreferrer">${esc(t)}</a>`;
let P=null,names,builds,info,stats,skills,tree,TV,posts=[];
const ZH={};
const TYPE={UniqueWeapons:'武器',UniqueArmours:'防具',UniqueAccessories:'飾品',UniqueFlasks:'藥劑',UniqueJewels:'珠寶',UniqueCharms:'護符',UniqueSanctumRelics:'聖物',UniqueTablets:'碑牌',Currency:'通貨',Fragments:'碎片與鑰匙',Abyss:'深淵',UncutGems:'未切割寶石',LineageSupportGems:'族裔輔助寶石',Essences:'精髓',SoulCores:'靈魂核心',Idols:'神像',Runes:'符文',Ritual:'祭祀',Expedition:'探險',Delirium:'譫妄',Breach:'裂痕',Verisium:'維里西姆'};
const region=()=>$('#region').value,m=d=>E.money(d,P.rates),label=x=>x.zh?`${x.zh}（${x.name}）`:x.name;
const CASH=PUBLIC?null:await import('./cash.js');
const cash=d=>{if(!CASH) return '';const v=d*Number($('#twd').value);return !(v>0)?'—':v<1?'不到 1 元':`約 ${v>=100?Math.round(v).toLocaleString():Math.round(v*10)/10} 元`};
const ago=t=>{const n=Math.round((Date.now()-t)/6e4);return n<1?'剛剛':n<60?`${n} 分鐘前`:`${Math.round(n/60)} 小時前`};

function showRate(){
  if(!P) return;const r=P.rates;
  $('#rate').innerHTML=`1 顆神聖石（D）＝ ${Math.round(r.exalted)} 顆崇高石（E）＝ ${r.chaos.toFixed(1)} 顆混沌石（C）。更新：${ago(P.time)}，來源 ${link('https://poe.ninja/poe2/economy','poe.ninja')}${P.refreshing?'，正在背景更新':''}${PUBLIC&&Date.now()-P.time>12*36e5?'<span class="warn">（超過 12 小時沒更新，價格可能過時）</span>':''}${P.stale?'<span class="warn">（目前連不上，這是舊資料）</span>':''}${P.failed?.length?`<span class="warn">（${esc(P.failed.map(x=>TYPE[x]).join('、'))}沒抓到）</span>`:''}${region()==='tw'?'<br><span class="warn">行情來自國際服，台服請再到台服交易站核對。</span>':''}`;
}
let priceJob=0,early=null; // early：開站時和其他資料同時先抓的行情
// 先顯示手上的行情；如果已過期，背景抓新的，抓完自動換上
async function loadPrices(force){
  const id=++priceJob,lg=$('#league').value,get=f=>api(`/api/prices?league=${encodeURIComponent(lg)}${f?'&force=1':''}`);
  if(!P||P.league!==lg) $('#rate').textContent='讀取行情中…';
  try{
    const pre=!force&&early?.lg===lg?early.p:null;early=null;const d=await(pre||get(force));if(id!==priceJob) return;P=d;showRate();market();
    if(d.refreshing) get(true).then(n=>{if(id===priceJob){P=n;redo(true)}}).catch(()=>{});
  }catch(e){if(id!==priceJob) return;P=null;$('#rate').innerHTML=`<span class="warn">行情讀取失敗：${esc(e.message)}。請稍後按右上角「更新資料」。</span>`}
}
const talk=n=>`<div class="links">${link('https://www.reddit.com/r/pathofexile2/search/?restrict_sr=1&sort=new&q='+encodeURIComponent(n.name),'看 Reddit 評論')}${link('https://forum.gamer.com.tw/search.php?bsn=18966&q='+encodeURIComponent(n.zh||n.name),'看巴哈評論')}${link('https://poe2db.tw/tw/'+encodeURIComponent(n.name.replaceAll("'",'').replaceAll(' ','_')),'物品資料')}</div>`;
const three=(a,b,c)=>`<div class="price">${[['想快賣',a],['一般開價',b],['願意等',c]].map(([t,d])=>`<div><span>${t}</span><b>${m(d)}</b><span>${E.fullMoney(d,P.rates)}<br>${cash(d)}</span></div>`).join('')}</div>`;

// 判斷一件裝備，回傳 {level,name,title,html}
// 每條詞綴的數值範圍：畫出落點，並標明最高值
let R=null;
const rollRow=(o,like)=>{
  const note=o.over?(o.cap?`單條最高 ${o.best}，這是兩條詞綴相加，合計最高 ${o.cap}`:'比一般上限高，可能來自精髓、汙染、品質或符文'):o.tiers>1&&!o.mess&&!o.max&&!o.top?`這一階 ${o.tier}，由高到低第 ${o.rank} 階，共 ${o.tiers} 階`:'',
    tail=[o.implicit&&'底材固定詞綴',o.maybe&&'不一定會有',o.dese&&!o.max&&'最高階要靠褻瀆取得',note].filter(Boolean).join('。');
  return `<li class="roll"><div><span>${esc(o.line||o.text)}</span>${like?'<small class="like">買家常找</small>':''}${o.state?`<b class="${o.level||'muted'}">${esc(o.state)}</b>`:''}</div>${o.line&&!o.fixed?`<div class="track ${o.level||''}" style="--p:${Math.round(o.pos*100)}%"></div><small class="span"><span>範圍 ${esc(o.range)}</span>${o.best?`<span>最高 ${esc(o.best)}</span>`:''}</small>`:''}${tail?`<small>${esc(tail)}</small>`:''}</li>`};
function rareRolls(p,mods){
  if(!R) return '';const L=E.rollRare(p,R);if(!L.length) return '';
  const n=f=>L.filter(f).length,a=L.filter(o=>!o.implicit),max=n(o=>o.max&&!o.implicit),top=n(o=>o.top),need=Math.max(0,...a.map(o=>o.need||0));
  return `<h3>數值有沒有到頂</h3><p><b>${a.length} 條詞綴：滿值 ${max} 條，頂級 ${top} 條${a.length&&max+top===a.length?'，全部是最高階':''}。</b>${p.ilvl&&p.ilvl<need?`<br><span class="muted">這件物品等級 ${p.ilvl}，部分詞綴的最高階需要物品等級 ${need}。</span>`:''}</p><ul class="rolls">${L.map(o=>rollRow(o,p.slot!=='jewel'&&mods?.some(m=>m.grade&&m.line===o.line))).join('')}</ul><p class="muted">滿值＝不能再高。頂級＝已經是最高階，但還沒骰滿。範圍是這個裝備種類的全部範圍，少數詞綴只出現在特定底材；沒列出的詞綴是目前查不到範圍。${R.date} 的遊戲資料。</p>`;
}
function uniqueRolls(p,x){
  const u=R&&E.rollUnique(p,x,R);if(!u) return '';if(!u.list.length) return u.fixed?'<h3>數值有沒有到頂</h3><p>這件傳奇的數值都是固定的，每一件都一樣。</p>':'';
  const got=u.list.some(o=>o.line);
  return `<h3>${got?'數值有沒有到頂':'每條數值可以骰到多少'}</h3><p>${u.avg!=null?`<b>整體骰到 ${u.avg}%，${u.n} 條裡有 ${u.full} 條滿值。</b>`:got?'':'貼上完整的裝備文字，就能看你這件骰得好不好。'}</p><ul class="rolls">${u.list.map(o=>rollRow(o)).join('')}</ul><p class="muted">0% 是最低，100% 是滿值。${u.fixed?`另外 ${u.fixed} 條數值固定，沒有列出。`:''}${x.corrupted||p.corrupted?'汙染可能讓數值超出範圍。':''}${R.date} 的遊戲資料。</p>`;
}
function judge(text){
  const out={},done=(level,name,title)=>({level,name,title,html:out.innerHTML});
  const p=E.parseItem(text);if(R) E.fillBase(p,R);let hit=E.findPriced(p,P.items);const first=p.lines.find(l=>!/[:：]/.test(l))||p.lines[0]||'';
  // 沒讀到稀有度（多半是截圖），但有兩條以上看得懂的詞綴，就當黃裝評分
  const guess=!p.rarity&&(!hit.length||hit.fuzzy)&&!p.other&&E.scoreRare(p,stats).mods.length>1;if(guess){p.rarity='rare';hit=[]}
  if(!hit.length&&p.other&&p.rarity!=='unique'){
    const gem=p.other==='技能寶石',t=gem?'技能寶石請到「選技能」查':`${p.other}網站還不會估價`;
    out.innerHTML=`<p class="verdict">${t}</p><p>${gem?'「選技能」可以看多少玩家在用。等級、品質和插槽不同，價格差很多，要賣請先到交易站查。':'這不代表不值錢，請到官方交易站查類似的物品。'}</p><div class="links">${link(E.tradeUrl({region:region(),league:P.league}),'到官方交易站查價（POE2）')}</div>${rareRolls(p)}`;return done('none',first,t);
  }
  if(p.unidentified&&(p.rarity==='rare'||p.rarity==='magic')){out.innerHTML='<p class="verdict check">先鑑定再決定</p><p>還沒鑑定，看不到詞綴。用知識卷軸鑑定後再查一次。</p>';return done('check',first,'先鑑定再決定')}
  if(hit.length&&hit.byBase&&!p.unidentified){
    out.innerHTML=`<p class="verdict">這件傳奇查不到行情</p><p>可能太新或沒人掛單，也可能是名稱讀錯。沒有行情不代表不值錢，請先到交易站確認。</p><p>同底材的傳奇有：</p><ul>${hit.slice(0,8).map(x=>`<li>${esc(label(x))}：${m(x.d)}</li>`).join('')}</ul>`;return done('none',first,'這件傳奇查不到行情');
  }
  if(hit.length&&hit.byBase){
    out.innerHTML=`<p class="verdict check">先鑑定再決定</p><p>這個底材可能是下面幾件傳奇：</p><ul>${hit.slice(0,8).map(x=>`<li>${esc(label(x))}：${m(x.d)}</li>`).join('')}</ul>`;return done('check',first,'先鑑定再決定');
  }
  if(hit.length){
    const x=hit[0],[c,t0]=E.verdict(x.d,P.rates),t=x.type==='Currency'&&c==='keep'?'值錢，留著用或拿來交易':t0,boss=x.kind==='unique'&&info.bosses.find(b=>b.items.some(i=>E.norm(i)===E.norm(x.name)));
    const lo=Math.min(...hit.map(h=>h.d)),hi=Math.max(...hit.map(h=>h.d)),why=[];
    why.push(x.kind==='unique'?`目前約 ${x.n} 件掛單，市價 ${m(x.d)}。`:`市場兌換價約 ${m(x.d)}。`);
    if(hit.length>1) why.push(`同名有 ${hit.length} 種版本，市價從 ${m(lo)} 到 ${m(hi)}，上面用的是掛單最多的版本：${esc(x.baseZh||x.base)}。全部版本：${hit.map(i=>`${i.name!==x.name?esc(i.name)+'・':''}${esc(i.baseZh||i.base)}${i.corrupted?'（已汙染）':''} ${m(i.d)}`).join('、')}。`);
    if(x.change!=null&&Math.abs(x.change)>=15) why.push(`七天內${x.change>0?'上漲':'下跌'} ${Math.abs(x.change).toFixed(0)}%${x.change<0?'，想賣就早點賣':''}。`);
    if(x.change>=100) why.push('短時間漲很多，價格可能很快回跌，賣之前再查一次。');
    if(x.kind==='exchange'&&x.volume<5) why.push('成交很少，這個價格不穩。');
    if(x.kind==='unique'&&x.n<8) why.push('掛單很少，這個價格不穩，請到交易站確認。');
    if(x.kind==='unique') why.push('市價是一般數值的參考；詞綴接近上限可以開更高。');
    out.innerHTML=`<p class="verdict ${c}">${t}</p><p><b>${esc(label(x))}</b>${x.baseZh?`<br><span class="muted">${esc(x.baseZh)}・${TYPE[x.type]}</span>`:''}</p>${hit.fuzzy?'<p class="warn">名稱是相近比對，請確認是不是這一件。</p>':''}
    ${three(x.d*.9,x.d,x.d*1.1)}<ul>${why.map(w=>`<li>${esc(w)}</li>`).join('')}</ul>${x.kind==='unique'?uniqueRolls(p,x):''}
    <h3>紀念價值</h3><p>${boss?`有。這是「${esc(boss.boss)}」（${esc(boss.how)}）的專屬掉落。${c==='drop'?'賣不了多少，第一次打到可以留一件。':'想賣就賣；想留念就要接受之後可能跌價。'}${link(info.bossSource,'出處')}`:x.kind==='unique'?'不在首領專屬掉落名單，沒有特別的紀念意義。':'材料類沒有紀念價值。'}</p>
    <div class="links">${link(x.kind==='unique'?E.tradeUrl({region:region(),league:P.league,item:x}):'https://poe.ninja/poe2/economy',x.kind==='unique'?'到官方交易站核對（POE2）':'到 poe.ninja 看行情（POE2）')}</div>${talk(x)}`;return done(c,label(x),t);
  }
  if(p.rarity==='rare'||p.rarity==='magic'){
    const r=E.scoreRare(p,stats),rolls=rareRolls(p,r.mods),T={keep:'先別丟，很可能值錢',check:'值得查一下價格',drop:'不用留'}[r.level];
    const sl=p.slot;
    out.innerHTML=`<p class="verdict ${r.level}">${T}</p><p>${p.slot==='jewel'?'':r.good?`有 ${r.good} 條買家常找的好詞綴。`:'沒有找到買家常找的高數值詞綴。'}${r.notes.map(esc).join('')}</p>
    ${rolls||(r.mods.length?`<ul>${r.mods.map(x=>`<li>${esc(x.line)}${p.slot==='jewel'?'':`：<span class="${['drop','check','keep'][x.grade]}">${['普通','不錯','很高'][x.grade]}</span>`}</li>`).join('')}</ul>`:'<p class="muted">沒有讀到可評分的詞綴。截圖容易漏字，用 Ctrl+C 貼上會更準。</p>')}
    ${guess?'<p class="warn">沒讀到稀有度，先當成黃裝評分。如果是傳奇，請直接輸入名稱再查。</p>':''}${sl?'':'<p class="warn">沒讀到裝備種類，武器與鞋子的詞綴可能沒算到。</p>'}
    <p class="muted">黃裝每件都不同，沒有現成市價。以上是粗估門檻，售價要看類似裝備的實際標價。</p>
    ${r.level!=='drop'?`<div class="links">${link(E.tradeUrl({region:region(),league:P.league,mods:r.mods,slot:sl}),'用這些詞綴到官方交易站找類似裝備（POE2）')}</div>
    <h3>算建議售價</h3><label>把最便宜的 3～5 筆標價填進來，例如：20C, 1D, 1.2D<input class="seen"></label><div class="seenOut"></div>`:''}<h3>紀念價值</h3><p>黃裝和藍裝不是首領專屬掉落；除非是你自己有意義的第一件，否則不必留。</p>`;
    return done(r.level,first,T);
  }
  if(p.rarity==='normal'){out.innerHTML=`<p class="verdict ${p.ilvl>=82?'check':'drop'}">${p.ilvl>=82?'當製作底材查一下':'不用留'}</p><p>${p.ilvl>=82?`物品等級 ${p.ilvl}，能出最高階詞綴；熱門底材才有人買，請到交易站確認。`:'白裝只有高物品等級的熱門底材才賣得掉。'}</p>`;return done(p.ilvl>=82?'check':'drop',first,p.ilvl>=82?'當製作底材查一下':'不用留')}
  out.innerHTML='<p class="verdict">找不到這件物品</p><p>請確認名稱，或在遊戲裡按 Ctrl+C 貼上完整文字。太新、沒人掛單的傳奇也可能還沒有行情。</p>';
  return done('none',first,'找不到這件物品');
}

function showItem(){
  const out=$('#itemOut'),text=$('#itemText').value.trim();
  if(!text){out.innerHTML='<p class="empty">先貼上裝備文字、截圖或輸入名稱。可以一次放好幾件。</p>';return}
  if(!P){out.innerHTML='<p class="warn">行情還沒載入，請先按右上角「更新資料」。</p>';return}
  let parts=E.splitItems(text).map(p=>p.text);
  // 一行一個名稱：每行都找得到行情才拆開
  if(parts.length===1){const L=parts[0].split('\n');if(L.length>1&&L.every(l=>!/[:：\d]/.test(l))){const h=L.map(l=>{const f=E.findPriced(E.parseItem(l),P.items);return f.fuzzy?null:f[0]});if(h.every(Boolean)&&new Set(h.map(x=>x.name)).size===L.length) parts=L}}
  const r=parts.map(judge);
  if(r.length===1){out.innerHTML=r[0].html;return}
  const n=k=>r.filter(x=>x.level===k).length;
  out.innerHTML=`<p class="verdict">共 ${r.length} 件：${n('keep')} 件值得留</p><p class="muted">${n('check')} 件值得查價或有空再賣，${n('drop')} 件不用留${n('none')?`，${n('none')} 件網站無法判斷`:''}。點開看細節。</p>${r.map((x,i)=>`<details ${i?'':'open'}><summary><span>${i+1}. ${esc(x.name)}</span><b class="${x.level}">${esc(x.title)}</b></summary>${x.html}</details>`).join('')}`;
}
$('#itemOut').addEventListener('input',e=>{
  if(!e.target.classList.contains('seen')) return;
  const v=[...e.target.value.matchAll(/([\d.]+)\s*(div|ex|d|e|c)/gi)].map(([,n,u])=>+n/({d:1,e:P.rates.exalted,c:P.rates.chaos})[u[0].toLowerCase()]),s=E.suggest(v);
  e.target.closest('label').nextElementSibling.innerHTML=s?three(s.fast,s.normal,s.slow)+(s.odd?'<p class="warn">最低那筆明顯偏低，可能是釣魚價，已略過。</p>':''):'';
});

function showSkill(){
  const out=$('#skillOut'),found=E.findSkills($('#skillText').value,skills),cls=$('#cls').value;
  if(!found.length){out.innerHTML='<p class="empty">沒有認出技能或天賦名稱。請一行輸入一個名稱再試。</p>';return}
  const mk=E.key($('#mainSkill').value),main=mk&&skills.find(s=>s.group==='gem'&&(s.kz===mk||s.ke===mk)),r=E.recommend(found,cls,builds,main);
  const src='https://poe.ninja/poe2/builds/conquerorsofwraeclast'+(cls?'?class='+encodeURIComponent(cls).replaceAll('%20','+'):''),top=r[0],who=cls?ZH[cls]:'';
  const close=r[1]&&top.known&&top.score-r[1].score<5;
  const reason=x=>x.known?(cls?`${who}玩家有 ${x.pct}% 使用（${x.cat}）。`:`最常用的職業：${x.all.map(a=>`${ZH[a.class]} ${a.pct}%`).join('、')}。`):(cls?`沒進${who}的常用名單。${x.all.length?`其他職業有人用：${x.all.map(a=>`${ZH[a.class]} ${a.pct}%`).join('、')}。`:''}`:'沒進各職業的常用名單。');
  const head=!top.known?'資料不足，無法建議':r.length===1?`${esc(top.s.zh)}：${top.pct>=50?'建議點':top.pct>=15?'可以考慮':'使用的人不多'}`:close?`${esc(top.s.zh)}略優，差距很小`:`建議點：${esc(top.s.zh)}`;
  out.innerHTML=`<p class="verdict ${top.known?'keep':'drop'}">${head}</p>${cls?'':'<p class="warn">選了職業會準很多；現在是所有職業一起比。</p>'}
  ${r.map(x=>`<div class="pick"><h3>${esc(x.s.zh)} <span class="muted">${esc(x.s.en)}・${x.s.group==='passive'?'天賦':x.s.kind+'技能'}</span></h3><p>${esc(reason(x))}${x.shared.length?`和主要技能同屬：${esc(x.shared.join('、'))}。`:''}</p>${x.s.desc?`<p class="muted">${esc(x.s.desc)}</p>`:''}<p>${link('https://poe2db.tw/tw/'+x.s.slug,'技能說明出處')}</p></div>`).join('')}
  <p class="muted">使用率出處：${link(src,'poe.ninja 角色統計')}，${builds.date} 擷取，連結可看最新數字。樣本以高等角色為主，練功期不一定適用；多人用也不等於最適合你的配裝。${main&&found.some(s=>s.kind==='輔助')?'輔助寶石能不能接上主要技能，請以遊戲內顯示為準。':''}</p>`;
}

const sort={k:'d',dir:-1};let shown=150;
function market(){
  if(!P) return;const q=E.key($('#mq').value),t=$('#mt').value;
  const a=P.items.filter(x=>q?E.key(x.zh).includes(q)||E.key(x.name).includes(q):t==='unique'?x.kind==='unique':t==='other'?x.kind==='exchange'&&!['Currency','LineageSupportGems'].includes(x.type):x.type===t).sort((x,y)=>(x[sort.k]==null)-(y[sort.k]==null)||(x[sort.k]-y[sort.k])*sort.dir);
  $('#mb').innerHTML=a.slice(0,shown).map(x=>`<tr><td><button class="name" data-q="${esc([E.zhName(x,true),x.base,x.corrupted&&'已汙染'].filter(Boolean).join('\n'))}">${esc(x.zh||x.name)}</button><small>${esc(x.zh?x.name:'')}${x.baseZh?'・'+esc(x.baseZh):''}${x.corrupted?'・已汙染':''}</small></td><td>${TYPE[x.type]}</td><td class="num">${m(x.d)}<small>${E.fullMoney(x.d,P.rates)}</small></td>${CASH?`<td class="num cash">${cash(x.d)}</td>`:''}<td class="num ${x.change>0?'keep':x.change<0?'warn':''}">${x.change==null?'—':(x.change>0?'+':'')+x.change.toFixed(0)+'%'}</td><td class="num">${x.n??'—'}</td></tr>`).join('');
  document.querySelectorAll('[data-sort]').forEach(b=>{const on=b.dataset.sort===sort.k;b.closest('th').setAttribute('aria-sort',on?(sort.dir<0?'descending':'ascending'):'none');b.dataset.dir=on?(sort.dir<0?'▼':'▲'):''});
  $('#mn').textContent=a.length?`共 ${a.length} 項${a.length>shown?`，目前顯示 ${shown} 項`:''}。點名稱看完整估價。${q?'搜尋時會跨所有分類。':''}`:'沒有符合的物品。';$('#mm').hidden=a.length<=shown;
}
function trade(){
  $('#tradeOut').innerHTML=`<h2>去哪裡交易</h2><div class="scroll"><table><tbody>${info.markets.map(([n,u,d])=>`<tr><td>${link(u,n)}</td><td>${esc(d)}</td></tr>`).join('')}</tbody></table></div>
  <h3>換算</h3><div class="row"><input id="cv" type="number" min="0" step="any" value="1" aria-label="數量"><select id="cu" aria-label="單位"><option value="D">D 神聖石</option><option value="C">C 混沌石</option><option value="E">E 崇高石</option></select><b id="co"></b></div><p class="muted">${CASH?'台幣用上方「1 顆神聖石＝台幣」計算，賽季越後期通常越低，請自己更新。':'依目前行情換算。'}</p>
  ${CASH?CASH.section(info,link):''}
  <h3>簡稱與完整名稱</h3><div class="scroll"><table><thead><tr><th>簡稱</th><th>完整名稱</th><th>英文全名</th><th>說明</th></tr></thead>${[...new Set(info.terms.map(t=>t[0]))].map(g=>`<tbody><tr><th colspan="4" class="group">${esc(g)}</th></tr>${info.terms.filter(t=>t[0]===g).map(t=>`<tr><td><b>${esc(t[1])}</b></td>${t.slice(2).map(x=>`<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody>`).join('')}</table></div>`;
  const f=()=>{if(!P) return;const d=Number($('#cv').value)/({D:1,C:P.rates.chaos,E:P.rates.exalted})[$('#cu').value];$('#co').textContent=`＝ ${m(d)}${CASH?'，'+cash(d):`（${E.fullMoney(d,P.rates)}）`}`};
  $('#cv').oninput=$('#cu').onchange=f;f();
}
function showFeed(){
  const q=E.key($('#fq').value),s=$('#fs').value,g=$('#fg').value,a=posts.filter(p=>(g==='hide'?p.game!=='一代':!g||p.game===g)&&(!s||p.source===s)&&(!q||E.key(p.title+(p.brief||'')).includes(q)));
  $('#fl').innerHTML=a.map(p=>`<li>${link(p.url,p.title)}${p.brief?`<p>${esc(p.brief)}</p>`:''}<p>${esc([p.source,p.game,p.cat,p.when,p.heat].filter(Boolean).join('・'))}</p></li>`).join('')||'<li>沒有符合的討論。</li>';
}
async function loadFeed(force){
  $('#fi').textContent='抓取中…';
  try{const d=await api('/api/feed'+(force?'?force=1':''));posts=d.posts;feedTime=d.time;$('#fi').innerHTML=`更新：${ago(d.time)}，共 ${posts.length} 篇。${d.failed.length?`<span class="warn">${esc(d.failed.join('、'))}這次沒抓到。</span>`:''}${d.stale?'<span class="warn">目前連不上，這是舊資料。</span>':''}`;showFeed();return d}
  catch(e){$('#fi').textContent='抓取失敗：'+e.message;return null}
}
// 轉成白底黑字（原尺寸與兩倍），遊戲的暗底文字會比較好認
async function invert(file){
  const b=await createImageBitmap(file),out=[];
  for(const k of [1,2]){
    if(Math.max(b.width,b.height)*k>4000) continue;
    const c=document.createElement('canvas');c.width=b.width*k;c.height=b.height*k;const x=c.getContext('2d');x.drawImage(b,0,0,c.width,c.height);
    const im=x.getImageData(0,0,c.width,c.height),a=im.data;for(let i=0;i<a.length;i+=4) a[i]=a[i+1]=a[i+2]=255-Math.max(a[i],a[i+1],a[i+2]);
    x.putImageData(im,0,0);const r=await new Promise(f=>c.toBlob(f,'image/png'));if(r&&r.size<15e6) out.push(r);
  }
  return out;
}
async function readOne(file,id){
  if(PUBLIC){const L=(await (await import('./ocr.js')).read((await invert(file)).at(-1)||file,id,t=>$('#'+id).closest('section').querySelector('.status').textContent=t)).map(E.cleanOcr);if(id==='itemText') return L.join('\n');const f=E.findSkills(L.join('\n'),skills);return (f.length?f.map(x=>x.zh):L).join('\n')}
  const sets=(await Promise.all([file,...await invert(file)].map(b=>api('/api/ocr',{method:'POST',body:b})))).map(r=>r.lines);
  // 技能：三種讀法合併，避免漏掉短名稱。裝備：取讀到最多字的一種，避免詞綴重複計分
  const L=(id==='skillText'?[...new Set(sets.flat())]:sets.sort((a,b)=>b.join('').length-a.join('').length)[0]).map(E.cleanOcr);
  if(id==='itemText') return L.join('\n');
  const f=E.findSkills(L.join('\n'),skills);return (f.length?f.map(x=>x.zh):L).join('\n');
}
let busy=Promise.resolve();const shots={itemText:0,skillText:0};
// 多張依序讀，結果接在原本內容後面
function readImages(files,id){
  const list=[...files].filter(f=>f.type.startsWith('image/'));if(!list.length) return;
  busy=busy.then(async()=>{
    const box=$('#'+id),st=box.closest('section').querySelector('.status'),bad=[];let ok=0;
    for(const [i,f] of list.entries()){
      st.textContent=`辨識中，第 ${i+1} 張，共 ${list.length} 張…`;
      try{
        if(!/^image\/(png|jpeg)$/.test(f.type)) throw new Error('只支援 PNG 或 JPG');
        const t=await readOne(f,id);if(!t.trim()) throw new Error('沒有讀到文字');
        const n=++shots[id],old=box.value.trim();ok++;
        box.value=id==='itemText'?`${old?old+'\n':''}=== 第 ${n} 張 ===\n${t}`:[...new Set([...old.split('\n'),...t.split('\n')].filter(Boolean))].join('\n');
      }catch(e){bad.push(`第 ${i+1} 張：${e.message}`)}
    }
    if(ok) id==='itemText'?showItem():showSkill();
    st.textContent=(ok?`讀完 ${ok} 張。${id==='skillText'?`目前認出 ${E.findSkills(box.value,skills).length} 個技能或天賦；短名稱偶爾會漏，請核對並補上。`:'有錯字可直接修改再查一次。'}`:'')+bad.join('；');
  });
  return busy;
}
const CATS=[['main','主要技能'],['spirit','精魂技能'],['support','輔助寶石'],['passive','昇華與核心天賦'],['weapon','武器組合'],['items','裝備'],['anoint','塗油天賦']];
const nameOf=(n,c,only)=>E.label(n,c,names,only),share=b=>(b.n/builds.total*100).toFixed(1)+'%';
function showBuild(){
  const b=builds.builds.find(x=>x.class===$('#bc').value),out=$('#bo');
  if(!b){out.innerHTML=`<h3>各職業人數</h3><p class="muted">點職業看大家選什麼。</p><div class="bars">${builds.builds.map(x=>`<button class="bar" data-c="${esc(x.class)}" style="--w:${x.n/builds.builds[0].n*100}%"><span>${esc(x.zh)} <small>${esc(x.class)}・${esc(x.base)}</small></span><b>${share(x)}</b></button>`).join('')}</div>`;return}
  const price=n=>{const p=P?.items.filter(i=>i.kind==='unique'&&E.norm(i.name)===E.norm(n)).sort((a,b)=>b.n-a.n)[0];return p?`・${m(p.d)}`:''};
  const desc=(n,c)=>['weapon','items'].includes(c)?'':((c==='passive'||c==='anoint')?names.passives:names.gems)[E.norm(n)]?.desc||'';
  out.innerHTML=`<p class="verdict">${esc(b.zh)} <span class="muted">${esc(b.class)}</span></p><p>基礎職業：${esc(b.base)}。${b.n.toLocaleString()} 個角色，占 ${share(b)}。</p><div class="row"><button data-tree="${esc(b.class)}">在天賦樹上看</button><button data-ask="${esc(b.zh)}大家怎麼玩？">問這個職業</button></div>
  <div class="cats">${CATS.map(([c,t])=>`<div><h3>${t}</h3>${b[c].map(([n,p])=>{const d=desc(n,c),q=`<span>${esc(nameOf(n,c,true))} <small>${esc(nameOf(n,c,true)===n?'':n)}${c==='items'?esc(price(n)):''}</small></span><b>${p}%</b>`;return d?`<details class="barbox"><summary class="bar" style="--w:${p}%">${q}</summary><p class="muted">${esc(d)}</p></details>`:`<div class="bar" style="--w:${p}%">${q}</div>`}).join('')}</div>`).join('')}</div>
  <p class="muted">百分比是使用該項目的角色比例，每類最多列前 12 名。${builds.date} 擷取自 ${link('https://poe.ninja/poe2/builds/conquerorsofwraeclast?class='+encodeURIComponent(b.class).replaceAll('%20','+'),'poe.ninja（連結看最新）')}，樣本以高等角色為主。人氣不等於強度。</p>`;
}
$('#bc').onchange=showBuild;
$('#bo').onclick=e=>{const c=e.target.closest('[data-c]'),t=e.target.closest('[data-tree]'),a=e.target.closest('[data-ask]');if(c){$('#bc').value=c.dataset.c;showBuild();scrollTo(0,0)}if(t) openTree(t.dataset.tree);if(a){tab('qa');ask(a.dataset.ask)}};

const mem={};
async function ask(q){
  q=q.trim();if(!q) return;$('#qi').value='';
  await loadTree();if(/討論|評論|更新|公告|改版|最近|消息/.test(q)&&!posts.length) await loadFeed();
  const r=answer(q,{P,names,builds,info,skills,tree,twd:CASH?Number($('#twd').value):0,posts,label:nameOf},mem);if(r.cls) mem.cls=r.cls;
  const el=document.createElement('article');el.innerHTML=`<p class="q">${esc(q)}</p><h3>${esc(r.title)}</h3><ul>${r.lines.filter(Boolean).map(l=>`<li>${esc(l)}</li>`).join('')}</ul><div class="links">${r.links.map(([u,t])=>link(u,t)).join('')}</div>`;
  const act=document.createElement('div');act.className='row';const btn=(t,f)=>{const b=document.createElement('button');b.textContent=t;b.onclick=f;act.append(b)};
  if(r.go) btn(r.go[1],()=>{tab(r.go[0]);if(r.go[0]==='builds'){$('#bc').value=r.go[2]||'';showBuild()}});
  if(r.fill) btn('看完整估價',()=>{tab('item');$('#itemText').value=r.fill;showItem()});
  if(r.node) btn('在天賦樹上看',async()=>{await openTree();TV.focus(r.node)});
  if(r.search) btn('在天賦樹上標出',async()=>{await openTree();$('#tq').value=r.search;searchTree()});
  if(act.children.length) el.append(act);$('#ql').prepend(el);
}
$('#qf').onsubmit=e=>{e.preventDefault();ask($('#qi').value)};
$('#qe').innerHTML=EXAMPLES.map(x=>CASH?x:({'100D 是多少台幣？':'100D 是多少混沌石？','LP 是什麼意思？':'WTS 是什麼意思？'})[x]||x).map(x=>`<button class="chip">${esc(x)}</button>`).join('');$('#qe').onclick=e=>{if(e.target.matches('button')) ask(e.target.textContent)};

let treeP;let heat;const loadTree=()=>treeP??=Promise.all([api('./tree.json'),api('./heat.json')]).then(([t,h])=>{heat=h;return tree=t}).catch(e=>{treeP=null;throw e});
const treeKey=()=>'tree_'+$('#tc').value;
let plan,mode=store.get('treeMode','guide');
const skillZh=x=>x?E.label(x,'main',names,true):'';
const variants=c=>Object.entries(heat.builds[c]||{}).filter(([k])=>k).sort((a,b)=>b[1].n-a[1].n);
function setTree(){
  const c=$('#tc').value,k=tree.classes.find(k=>k.asc.some(a=>a.en===c)),a=k.asc.find(a=>a.en===c),all=heat.builds[c]?.[''],v=variants(c);
  $('#tv').innerHTML=v.map(([s,x])=>`<option value="${esc(s)}">${esc(skillZh(s))}（${all?Math.round(x.n/all.n*100)+'% 玩家':x.n+' 人'}）</option>`).join('')+(all?'<option value="">全部玩法混合</option>':'');
  const want=store.get('treeSkill_'+c);if(want!=null&&[...$('#tv').options].some(o=>o.value===want)) $('#tv').value=want;
  let old=[];try{old=JSON.parse(store.get(treeKey(),'[]'))}catch{}
  TV.set(k,a,old);info2(null);searchTree();setPlan();
}
function setPlan(){
  const c=$('#tc').value,k=tree.classes.find(k=>k.asc.some(a=>a.en===c)),a=k.asc.find(a=>a.en===c),d=heat.builds[c]?.[$('#tv').value];
  plan=d?makePlan(tree,k,a,d.h):null;TV.hot(new Map(plan?Object.entries(plan.pct).filter(([,p])=>p>=30):[]));
  if(plan){$('#tl').max=plan.main.used;$('#tl').value=plan.main.used}
  showMode();
  $('#tsrc').innerHTML=`天賦資料：官方公開匯出檔 ${esc(tree.version)} 版。${d?`點法：${esc(d.date||heat.date)} 取自 ${link(ninja(c,$('#tv').value),'poe.ninja 天賦熱度圖')}，${d.n.toLocaleString()} 個角色，以高等角色為主。路線由多數人點的天賦連成；順序是依使用率和距離推算，不是升級紀錄。`:''}`;
}
const ninja=(c,s)=>'https://poe.ninja/poe2/builds/conquerorsofwraeclast?class='+encodeURIComponent(c).replaceAll('%20','+')+(s?'&skills='+encodeURIComponent(s).replaceAll('%20','+'):'')+'&heatmap=true';
function showMode(){
  const g=mode==='guide'&&!!plan;$('#tmG').setAttribute('aria-pressed',g);$('#tmO').setAttribute('aria-pressed',!g);$('#tgr').hidden=!g;$('#tor').hidden=g;$('#tvb').hidden=!g;$('#tg').hidden=!g;
  if(!g){TV.guide(null);TV.home();ownStats();info2(null);return}
  showPlan();TV.fit(plan.order);info2(null);
}
function ownStats(){const t=TV.totals();$('#tst').textContent='我的配置效果總計';$('#ts').innerHTML=t.length?t.map(x=>`<li>${esc(x)}</li>`).join(''):'<li>還沒點任何天賦。</li>'}
function showPlan(){
  const n=Number($('#tl').value),nums=new Map(plan.main.steps.map((s,i)=>[s.k,i+1]));plan.asc.steps.forEach((s,i)=>nums.set(s.k,'ABCDEFGH'[i]));
  $('#tln').textContent=n;TV.guide({order:plan.order,asc:plan.ascOrder,count:n,nums});
  const li=(s,i,a)=>{const x=TV.node(s.k);return `<li class="${!a&&s.upto>n?'later':''}"><button data-n="${s.k}"><i>${a?'ABCDEFGH'[i]:i+1}</i><span><b>${esc(x.z)}</b> <small>${s.pct}% 玩家・${a?`共 ${s.upto} 點`:`點到 ${s.upto} 點`}</small><small>${esc(x.s.join('；').replace('：；','：')||(x.t===3?'放珠寶用':x.p||a?'點開後再選其中一種效果':x.e))}</small></span></button></li>`};
  const st=[[0,30,'前期'],[30,60,'中期'],[60,90,'後期'],[90,999,'完成']].map(([a,b,t])=>[t,a,b,plan.main.steps.map((s,i)=>[s,i]).filter(([s])=>s.upto>a&&s.upto<=b)]).filter(x=>x[3].length);
  $('#tg').innerHTML=`<h3>先點昇華（共 8 點）</h3><ol class="plan">${plan.asc.steps.map((s,i)=>li(s,i,true)).join('')||'<li class="muted">沒有昇華資料</li>'}</ol>${st.map(([t,a,b,x])=>`<h3>${t}：${a+1}～${b===999?plan.main.used:b} 點</h3><ol class="plan">${x.map(([s,i])=>li(s,i)).join('')}</ol>`).join('')}`;
  const t=TV.totals([...plan.order.filter((k,i,o)=>o.slice(0,i+1).filter(z=>!tree.nodes[z].f).length<=n),...plan.ascOrder]);$('#tst').textContent=`點到 ${n} 點的效果總計`;$('#ts').innerHTML=t.map(x=>`<li>${esc(x)}</li>`).join('');
}
function info2(n,k,cost,pct){
  $('#ti').innerHTML=n?`<h3>${esc(n.z)}</h3><p class="muted">${esc(n.e)}・${['小型天賦','核心天賦','關鍵天賦','珠寶插槽','起點','昇華起點'][n.t]}</p><ul>${n.s.map(s=>`<li>${esc(s)}</li>`).join('')}</ul>${pct?`<p class="keep">${pct}% 的這類玩家有點。</p>`:''}${cost?`<p>點到這裡要 ${cost} 點。</p>`:''}`:mode==='guide'&&plan?'':'<p class="muted">滑到天賦上看說明，點一下配置，再點一下取消。綠圈是同職業玩家常點的。</p>';
}
async function openTree(cls){
  tabbing=true;tab('tree');tabbing=false;try{await loadTree()}catch(e){$('#ti').innerHTML=`<p class="warn">天賦樹載入失敗：${esc(e.message)}</p>`;return}
  if(!TV){
    const img=new Image();img.src='./tree.webp';let timer;
    img.onerror=()=>$('#tn').textContent='圖示載入失敗';TV=createTree($('#tcv'),tree,img,{hover:info2,note:t=>{$('#tn').textContent=t;clearTimeout(timer);timer=setTimeout(()=>$('#tn').textContent='',4000)},change(){
      const [p,a]=TV.cost();$('#tp').textContent=`已用天賦 ${p} 點・昇華 ${a}／8 點`;store.set(treeKey(),JSON.stringify(TV.saved()));if(mode!=='guide'||!plan) ownStats();
    }});
    $('#tc').innerHTML=tree.classes.map(c=>`<optgroup label="${esc(c.zh)}">${c.asc.map(a=>`<option value="${esc(a.en)}">${esc(a.zh)}（${esc(a.en)}）</option>`).join('')}</optgroup>`).join('');
    $('#tc').value=cls||store.get('treeClass')||$('#cls').value||'Deadeye';if(!$('#tc').value) $('#tc').value='Deadeye';setTree();
  }else if(cls&&cls!==$('#tc').value){$('#tc').value=cls;setTree()}
  store.set('treeClass',$('#tc').value);TV.draw();
}
function searchTree(){
  const r=TV.search($('#tq').value);$('#tr').innerHTML=$('#tq').value.trim().length<2?'':r.length?`<p class="muted">找到 ${r.length} 個，已用紅圈標出。</p>${r.slice(0,30).map(([k,n])=>`<button data-n="${k}">${esc(n.z)} <small>${esc(n.s[0]||n.e)}</small></button>`).join('')}`:'<p class="muted">找不到，換個詞試試。</p>';
}
$('#tc').onchange=()=>{store.set('treeClass',$('#tc').value);setTree()};$('#tq').oninput=()=>TV&&searchTree();
$('#tr').onclick=e=>{const b=e.target.closest('[data-n]');if(b){TV.focus(b.dataset.n,.25);info2(TV.node(b.dataset.n))}};
for(const [i,f] of [['tin',()=>TV.zoom(1.4)],['tout',()=>TV.zoom(1/1.4)],['tall',()=>TV.all()],['thome',()=>mode==='guide'&&plan?TV.fit(plan.order):TV.home()],['tasc',()=>TV.asc()],['thot',()=>TV.applyAsc()],['tclear',()=>{if(confirm('清空這個職業目前點的天賦？')) TV.clear()}]]) $('#'+i).onclick=()=>TV&&f();

$('#tv').onchange=()=>{store.set('treeSkill_'+$('#tc').value,$('#tv').value);setPlan()};
$('#tl').oninput=()=>plan&&showPlan();
$('#tmG').onclick=()=>{mode='guide';store.set('treeMode',mode);showMode()};$('#tmO').onclick=()=>{mode='own';store.set('treeMode',mode);showMode()};
$('#tcopy').onclick=()=>{if(TV.saved().length&&!confirm('會蓋掉你在這個職業已經配好的天賦，要繼續嗎？')) return;TV.load([...plan.order,...plan.ascOrder]);$('#tmO').click()};
$('#tg').onclick=e=>{const b=e.target.closest('[data-n]');if(!b) return;const k=b.dataset.n;TV.focus(k,.16);TV.hover(k);info2(TV.node(k),k,0,plan.pct[k]);if(innerWidth<821) $('#tcv').scrollIntoView({block:'center'})};

// 更新資料
const when=t=>t?new Date(t).toLocaleString('zh-TW',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}):'未載入';let feedTime=0;const upRes={};
function showUpdate(){
  $('#ub').innerHTML=[['price','行情',P?when(P.time):'未載入'],['feed','玩家討論',when(feedTime)],['tree','天賦樹',tree?`${tree.version} 版`:'未載入'],['stat','職業與技能統計',builds.date+'，不會自動更新']].map(([k,n,v])=>`<tr><td>${n}</td><td>${esc(v)}</td><td>${upRes[k]||(k==='stat'?link('https://poe.ninja/poe2/builds/conquerorsofwraeclast','看最新統計'):'')}</td></tr>`).join('');
  if(!$('#uc').options.length&&heat){$('#uc').innerHTML=builds.builds.map(b=>`<option value="${esc(b.class)}">${esc(b.zh)}</option>`).join('');$('#uc').value=store.get('treeClass')||$('#uc').value;pickUpdate()}
}
function pickUpdate(){const c=$('#uc').value;$('#us').innerHTML='<option value="">全部玩法混合</option>'+(builds.builds.find(b=>b.class===c)?.main||[]).map(([n,p])=>`<option value="${esc(n)}">${esc(skillZh(n))} ${p}%</option>`).join('');openLink()}
const openLink=()=>$('#uo').href=ninja($('#uc').value,$('#us').value);$('#uc').onchange=pickUpdate;$('#us').onchange=openLink;
let upping=false;
async function updateAll(){
  if(upping) return;upping=true;for(const b of ['#upGo','#upAll']){$(b).disabled=true;$(b).textContent='更新中…'}
  const run=async(k,f)=>{upRes[k]='更新中…';showUpdate();try{upRes[k]=await f()}catch(e){upRes[k]=`<span class="warn">失敗，保留舊資料：${esc(e.message)}</span>`}showUpdate()};
  await Promise.all([
    run('price',async()=>{const old=P?.time;await loadPrices(true);if(!P) throw new Error('連不上行情來源');if(P.stale) throw new Error(P.warning||'來源沒有回應');redo();return P.time===old?(PUBLIC?'已是最新':'一分鐘內剛更新過'):'已更新'}),
    run('feed',async()=>{const d=await loadFeed(true);if(!d) throw new Error('連不上討論來源');return d.failed?.length?`已更新，但${esc(d.failed.join('、'))}連不上`:`已更新，共 ${posts.length} 篇`}),
    !PUBLIC&&run('tree',async()=>{const r=await api('/api/tree',{method:'POST'});return r.changed?`已換成 ${esc(r.version)} 版${r.zh?'':'，部分文字還沒有中文'}。<button onclick="location.reload()">重新載入網頁</button>`:'已是最新版'})]);
  const bad=Object.entries(upRes).filter(([,v])=>v.includes('失敗')).length;for(const b of ['#upGo','#upAll']) $(b).disabled=false;$('#upGo').textContent='全部更新';$('#upAll').textContent=bad?`${bad} 項沒更新`:'已更新';if(bad&&!PUBLIC) tab('update');setTimeout(()=>$('#upAll').textContent='更新資料',4000);upping=false;
}
$('#upGo').onclick=$('#upAll').onclick=updateAll;
// 書籤：只讀目前頁面已顯示的熱度資料，複製到剪貼簿
const BM=`(()=>{const v=document.querySelector('canvas'),q=new URLSearchParams(location.search);let h,T=document.body.innerText;if(v&&location.host==='poe.ninja'){const e=v.parentElement,k=Object.keys(e).find(k=>k.startsWith('__reactFiber'));for(let f=e[k],d=0;f&&d<20&&!h;f=f.return,d++)for(const p of [f.memoizedProps,f.alternate&&f.alternate.memoizedProps]){const x=p&&(p.heatmapData||p);if(x&&x.nodeCount&&x.treeCount>0&&T.includes(x.treeCount.toLocaleString('en-US')+' '))h=x}}if(!h||!q.get('class')||(q.get('skills')||'').includes(',')){alert('請先打開單一職業的熱度圖，等圖出現再按一次；還是不行就重新整理頁面');return}const t=JSON.stringify({type:'poe2-heat',class:q.get('class'),skill:q.get('skills')||'',total:h.treeCount,nodes:h.nodeCount});navigator.clipboard.writeText(t).then(()=>alert('已複製，回到估價站貼上'),()=>prompt('按 Ctrl+C 複製',t))})()`;
$('#bm').href='javascript:'+encodeURIComponent(BM);$('#bm').onclick=e=>{e.preventDefault();$('#um').textContent='請用滑鼠把它拖到書籤列；看不到書籤列時按 Ctrl+Shift+B。'};
$('#ui').onclick=async()=>{
  try{const r=await api('/api/heat',{method:'POST',body:$('#ut').value});treeP=null;const t=tree;await loadTree();tree=t;$('#ut').value='';if(TV) setTree();$('#um').textContent=`已更新${ZH[r.class]||r.class}${r.skill?'・'+skillZh(r.skill):''}，共 ${r.total.toLocaleString()} 個角色。`}
  catch(e){$('#um').textContent='匯入失敗：'+(/JSON|Unexpected/.test(e.message)?'內容不完整，請重新複製整段。':e.message)}
};

// 回報錯誤：打開表單，並把目前查的內容先填進去；玩家自己按提交才會送出
function reportText(){
  const c=current(),t=s=>($(s)?.innerText||'').replace(/\s*\n\s*/g,'\n').trim(),cut=(s,n)=>s.length>n?s.slice(0,n)+'…（略）':s,o=x=>$(x).selectedOptions[0]?.textContent||'';
  const L=[`頁面：${$(`[data-tab="${c}"]`).textContent}`,`聯盟：${o('#league')}（${o('#region')}）`];if(P) L.push(`行情時間：${when(P.time)}`);
  if(c==='item'&&$('#itemText').value.trim()) L.push('查的內容：',cut($('#itemText').value.trim(),1200),'網站的結果：',cut(t('#itemOut'),500));
  if(c==='skill'&&$('#skillText').value.trim()) L.push(`職業：${o('#cls')}`,'查的內容：',cut($('#skillText').value.trim(),600),'網站的結果：',cut(t('#skillOut'),400));
  if(c==='builds') L.push(`職業：${o('#bc')}`);
  if(c==='tree') L.push(`職業：${o('#tc')}`,`玩法：${mode==='guide'?o('#tv')+`，${$('#tln').textContent} 點`:'自己配'}`);
  if(c==='qa'&&$('#ql article')) L.push('最近一題：',cut(t('#ql article'),500));
  if(c==='market'&&$('#mq').value) L.push(`搜尋：${$('#mq').value}`);
  return L.join('\n');
}
function reportUrl(){
  if(!info?.回報表單) return null;
  // 網址太長會打不開，超過就從尾端截短
  let t=reportText();while(encodeURIComponent(t).length>5500) t=t.slice(0,Math.floor(t.length*.9)-6)+'…（略）';
  return `${info.回報表單}?usp=pp_url&entry.${info.自動帶入題號}=${encodeURIComponent(t)}`;
}
for(const e of ['pointerdown','click']) document.querySelectorAll('[data-report]').forEach(b=>b.addEventListener(e,()=>{const u=reportUrl();if(u) b.href=u}));

let tabbing=false;
if(PUBLIC) $('#tab-update').hidden=true;
function tab(id,push=true){
  if(push&&location.hash!=='#/'+id) history.pushState(null,'','#/'+id);
  if(PUBLIC&&id==='update') id='item';
  document.querySelectorAll('[data-tab]').forEach(b=>{const on=b.dataset.tab===id;b.setAttribute('aria-selected',on);b.tabIndex=on?0:-1});
  document.querySelectorAll('main>section').forEach(s=>s.hidden=s.id!==id);store.set('tab',id);
  if(id==='feed'&&!posts.length) loadFeed();if(id==='builds') showBuild();if(id==='tree'&&!TV&&!tabbing){tabbing=true;openTree().finally(()=>tabbing=false)}if(id==='trade') trade();if(id==='market') market();if(id==='update'){showUpdate();loadTree().then(showUpdate).catch(()=>{})}
}
const current=()=>document.querySelector('main>section:not([hidden])').id;
const redo=quiet=>{showRate();market();if(current()==='trade') trade();if(current()==='builds') showBuild();if($('#itemText').value.trim()&&!(quiet&&$('#itemOut').contains(document.activeElement))) showItem()};
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab(b.dataset.tab);const y=$('nav').offsetTop;if(scrollY>y) scrollTo(0,y)});
const fromUrl=()=>{const t=location.hash.slice(2);return document.querySelector(`[data-tab="${CSS.escape(t)}"]`)?t:null};
addEventListener('popstate',()=>tab(fromUrl()||'item',false));
$('nav').onkeydown=e=>{const L=[...document.querySelectorAll('[data-tab]')].filter(b=>!b.hidden),i=L.indexOf(document.activeElement),n={ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:L.length-1}[e.key];if(i<0||n===undefined) return;e.preventDefault();const b=L[(n+L.length)%L.length];tab(b.dataset.tab);b.focus()};
// 離開超過半小時再回來，自動換上新行情
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&P&&Date.now()-P.time>30*6e4) loadPrices()});
for(const [t,f] of [['itemText',showItem],['skillText',showSkill]]) $('#'+t).onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();f()}};
document.querySelectorAll('input[type=file]').forEach(i=>i.onchange=()=>{readImages([...i.files],i.dataset.for);i.value=''});
document.addEventListener('paste',e=>{const f=[...e.clipboardData.files].filter(f=>f.type.startsWith('image/')),c=current();if(c!=='item'&&c!=='skill') return;
  if(f.length){e.preventDefault();readImages(f,c+'Text');return}
  // 貼文字：直接出結果。游標不在輸入框時，整個換成新貼的內容
  const go=c==='item'?showItem:showSkill,box=$('#'+c+'Text'),el=document.activeElement;
  if(el===box) setTimeout(go);
  else if(!el?.matches('input,textarea,select')){const t=e.clipboardData.getData('text');if(t.trim()){e.preventDefault();box.value=t;shots[c+'Text']=0;go()}}});
for(const c of ['item','skill']){const s=$('#'+c);s.ondragover=e=>{e.preventDefault();s.classList.add('drag')};s.ondragleave=()=>s.classList.remove('drag');s.ondrop=e=>{e.preventDefault();s.classList.remove('drag');readImages(e.dataTransfer.files,c+'Text')}}
$('#itemGo').onclick=showItem;$('#skillGo').onclick=showSkill;
$('#itemClear').onclick=()=>{$('#itemText').value='';shots.itemText=0;$('#item .status').textContent='';showItem()};$('#skillClear').onclick=()=>{$('#skillText').value='';shots.skillText=0;$('#skill .status').textContent='';showSkill()};
$('#cls').onchange=()=>{store.set('cls',$('#cls').value);if($('#skillText').value.trim()) showSkill()};
$('#mq').oninput=$('#mt').onchange=()=>{shown=150;market()};$('#mm').onclick=()=>{shown+=150;market()};
document.querySelectorAll('[data-sort]').forEach(b=>b.onclick=()=>{sort.dir=sort.k===b.dataset.sort?-sort.dir:-1;sort.k=b.dataset.sort;market()});
$('#mb').onclick=e=>{const b=e.target.closest('[data-q]');if(b){$('#itemText').value=b.dataset.q;shots.itemText=0;tab('item');showItem();scrollTo(0,0)}};
$('#fq').oninput=$('#fs').onchange=$('#fg').onchange=showFeed;$('#fr').onclick=()=>loadFeed(true);
$('#league').onchange=async()=>{await loadPrices();if(P) redo()};
const useRegion=()=>{if(!CASH) return;$('#twd').value=store.get('twd_'+region(),info.cash[region()].default)};
$('#region').onchange=()=>{store.set('region',region());useRegion();redo()};if(CASH) $('#twd').oninput=()=>{store.set('twd_'+region(),$('#twd').value);if(P) redo()};
try{
  const lp=api('/api/leagues');lp.then(l=>{const lg=l.list[0],p=api('/api/prices?league='+encodeURIComponent(lg));p.catch(()=>{});early={lg,p}}).catch(()=>{});
  // 數值範圍檔比較大，先顯示網頁，載好再補上
  api('./mods.json').then(d=>{R=E.buildRanges(d);if(P&&$('#itemText').value.trim()) showItem()}).catch(()=>{});
  let l;[names,builds,info,l]=await Promise.all([api('./names.json'),api('./builds.json'),api('./info.json'),lp.catch(()=>({list:['Conquerors of Wraeclast','Standard']}))]);
  for(const b of builds.builds) ZH[b.class]=b.zh;stats=E.buildStatIndex(names.stats);skills=E.skillIndex(names);
  $('#league').innerHTML=l.list.map(x=>`<option value="${esc(x)}">${esc(E.LEAGUE_TW[x]||x)}</option>`).join('');
  $('#cls').innerHTML+=builds.builds.map(b=>`<option value="${esc(b.class)}">${ZH[b.class]}（${esc(b.class)}）</option>`).join('');$('#cls').value=store.get('cls','');
  $('#bc').innerHTML+=builds.builds.map(b=>`<option value="${esc(b.class)}">${esc(b.zh)}（${esc(b.class)}）・${esc(b.base)}</option>`).join('');
  $('#skillNames').innerHTML=skills.filter(s=>s.kind==='主動').map(s=>`<option value="${esc(s.zh)}">${esc(s.en)}</option>`).join('');
  $('#region').value=store.get('region','intl');useRegion();const t=fromUrl()||store.get('tab','item');tab(document.querySelector(`[data-tab="${CSS.escape(t)}"]`)?t:'item',false);await loadPrices();if(current()==='trade') trade();
}catch(e){$('#rate').innerHTML=`<span class="warn">啟動失敗：${esc(e.message)}</span>`}
