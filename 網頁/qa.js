// 站內問答：用關鍵字判斷問題類型，再從本機資料組出答案。不連 AI。
import {key,norm,money,fullMoney,verdict,recommend,zhName} from './engine.js';
const UNIT={D:'D',DIV:'D',神聖石:'D',神:'D',E:'E',EX:'E',崇高石:'E',崇高:'E',C:'C',混沌石:'C',混沌:'C'};
const CAT=[['items',/裝備|穿什麼|戴|裝/,'裝備'],['weapon',/武器|拿什麼/,'武器'],['support',/輔助|支援寶石/,'輔助寶石'],['spirit',/精魂|光環|增益/,'精魂技能'],['passive',/天賦|昇華|核心|點什麼|點哪/,'天賦'],['anoint',/塗油|塗膏|附魔/,'塗油天賦'],['main',/技能|招|打法/,'主要技能']];
const TYPES=[[/武器/,'UniqueWeapons','武器'],[/防具|衣服|胸甲|頭盔|鞋|手套/,'UniqueArmours','防具'],[/飾品|戒指|項鍊|腰帶/,'UniqueAccessories','飾品'],[/珠寶/,'UniqueJewels','珠寶'],[/護符/,'UniqueCharms','護符'],[/族裔/,'LineageSupportGems','族裔輔助寶石'],[/符文/,'Runes','符文'],[/通貨/,'Currency','通貨'],[/精髓/,'Essences','精髓']];
export const EXAMPLES=['銳眼都用什麼技能？','萬兵之主穿什麼裝備？','不敗亡者值多少？','100D 是多少台幣？','LP 是什麼意思？','哪個王會掉時空之物？','誰在用冰霜射擊？','現在最貴的飾品是什麼？','哪些天賦加投射物傷害？','最熱門的職業是什麼？'];
const STOP=new Set(['裝備','技能','天賦','職業','流派','傷害','生命','武器','什麼','攻擊','法術','屬性','能力值','護甲','閃避','抗性'].map(key));
const pick=(q,list,names)=>{ // 找問題裡出現的最長名稱
  let best=null,len=0;for(const x of list) for(const nm of names(x)){const k=key(nm);if(k.length>=2&&k.length>len&&!STOP.has(k)&&(/^[a-z0-9]+$/.test(k)?k.length>=4&&q.includes(k):q.includes(k))){best=x;len=k.length}}return best&&{x:best,len}};
export function answer(raw,ctx,mem={}){
  const q=key(raw),{P,names,builds,info,skills,tree,twd,posts}=ctx,A=(title,lines=[],links=[],extra={})=>({title,lines,links,...extra});
  if(!q) return A('請輸入問題');
  const src=c=>['https://poe.ninja/poe2/builds/conquerorsofwraeclast'+(c?'?class='+encodeURIComponent(c).replaceAll('%20','+'):''),'poe.ninja 角色統計'];
  const cls0=pick(q,builds.builds,b=>[b.zh,b.class]),base=cls0?null:pick(q,[...new Map(builds.builds.map(b=>[b.base,b])).values()],b=>[b.base,b.baseEn]);
  let sk=pick(q,skills,s=>[s.zh,s.en]),it=P&&pick(q,P.items,i=>[i.zh,i.name]);
  // 名稱重疊時取較長的；職業名稱優先於同名天賦
  if(sk&&cls0&&key(cls0.x.zh).includes(key(sk.x.zh))) sk=null;
  const same=(a,b)=>key(a).includes(key(b));
  if(sk&&it){if(it.len>=sk.len) sk=null;else if(same(sk.x.zh,it.x.zh)||same(sk.x.en,it.x.name)) it=null}
  const boss=pick(q,info.bosses,b=>[b.boss,b.boss.split(',')[0],...(b.alias||[])]);
  const follow=/^(那|那麼|還有|所以|他|它|這個|這職業)/.test(raw.trim()),cls=cls0?.x||(follow&&!base&&!it&&!sk?builds.builds.find(b=>b.class===mem.cls):null);
  const m=d=>`${money(d,P.rates)}（${fullMoney(d,P.rates)}）`,cash=d=>twd>0?`，約台幣 ${d*twd<1?'不到 1':Math.round(d*twd*10)/10} 元`:'';
  const needP=()=>A('行情還沒載入',['請按右上角「更新資料」後再問一次。']);

  // 換算
  const cv=raw.match(/(\d+(?:\.\d+)?)\s*(?:顆|個)?\s*(神聖石|崇高石|混沌石|崇高|混沌|神|div|ex|d|e|c)(?![a-z])/i);
  if(cv&&!/階|等級/.test(raw)){
    if(!P) return needP();const u=UNIT[cv[2].toUpperCase()],d=+cv[1]/({D:1,E:P.rates.exalted,C:P.rates.chaos})[u];
    const f=v=>v>=100?Math.round(v).toLocaleString():Math.round(v*100)/100;
    return A(`${cv[1]}${u} 的換算`,[`神聖石（D，Divine Orb）：${f(d)} 顆`,`混沌石（C，Chaos Orb）：${f(d*P.rates.chaos)} 顆`,`崇高石（E，Exalted Orb）：${f(d*P.rates.exalted)} 顆`,twd>0?`台幣：約 ${f(d*twd)} 元，用你設定的每顆神聖石 ${twd} 元計算。`:'',/台幣|現金|元|塊/.test(raw)?'現金交易違反遊戲條款，帳號可能被停權。':''],[['https://poe.ninja/poe2/economy','poe.ninja 行情']]);
  }
  // 用語
  const ask=/意思|是什麼|什麼是|是啥|代表|全名|完整名稱|簡稱/.test(raw);
  const tok=(raw.match(/[A-Za-z][A-Za-z0-9/]*/g)||[]).map(s=>s.toUpperCase());
  const term=info.terms.find(t=>{const a=t[1].split(/[／、]/).map(s=>s.replace('…','').toUpperCase());return tok.some(x=>a.includes(x)||(x==='BO'&&a.includes('B/O'))||(/^T\d+$/.test(x)&&t[1].startsWith('T1')))||(ask&&!sk&&(q.includes(key(t[2]))||a.some(z=>/[\u3400-\u9fff]{2}/.test(z)&&q.includes(key(z)))))});
  if(term&&((ask&&(!it||/意思|代表|全名|完整名稱|簡稱/.test(raw)))||(!cls&&!sk&&!it&&raw.trim().length<=6))) return A(`${term[1]}：${term[2]}`,[`完整英文名稱：${term[3]}`,term[4]],[],{go:['trade','看全部用語']});
  // 現金交易與交易地點
  if(/台幣|現金|8591|rmt/i.test(raw)&&!it&&!info.cash) return A('這個網站不提供現金行情',['現金交易違反遊戲條款，帳號可能被停權。站內價格都以遊戲內通貨計算。']);
  if(/台幣|現金|8591|rmt/i.test(raw)&&!it) return A('現金交易的行情與風險',['現金交易違反遊戲條款，帳號可能被停權，官方也不負責糾紛。',...['intl','tw'].map(k=>`${info.cash[k].name}：大量賣家常見每顆神聖石 ${info.cash[k].typical} 元（${info.date} 的開價，不是成交價）。`)],[[info.cash.intl.url,'國際服最新標價'],[info.cash.tw.url,'台服最新標價']],{go:['trade','看交易說明']});
  if(/去哪|哪裡|怎麼賣|怎麼買|上架|交易站/.test(raw)&&/賣|買|交易|上架/.test(raw)&&!it) return A('可以在這些地方交易',info.markets.slice(0,3).map(([a,,b])=>`${a}：${b}`),info.markets.slice(0,3).map(([a,b])=>[b,a]));
  // 首領
  if(boss) return A(`${boss.x.boss} 的專屬掉落`,[`怎麼打：${boss.x.how}`,...boss.x.items.map(n=>{const p=P?.items.filter(i=>norm(i.name)===norm(n)).sort((a,b)=>b.n-a.n)[0];return `${p?.zh||names.uniqueZh[norm(n)]||n}（${n}）${p?'：'+money(p.d,P.rates):''}`})],[[info.bossSource,'首領掉落出處']]);
  if(it&&/王|首領|boss|掉|哪裡打|怎麼拿|取得/i.test(raw)){
    const b=info.bosses.find(b=>b.items.some(i=>norm(i)===norm(it.x.name)));
    return b?A(`${zhName(it.x)}是首領專屬掉落`,[`首領：${b.boss}`,`怎麼打：${b.how}`,`目前市價：${m(it.x.d)}`],[[info.bossSource,'首領掉落出處']]):A(`${zhName(it.x)}不在首領專屬名單`,['站內沒有它的掉落地點資料，可到物品頁查。'],[['https://poe2db.tw/tw/'+encodeURIComponent(it.x.name.replaceAll("'",'').replaceAll(' ','_')),'物品資料']]);
  }
  if(!it&&/王|首領|boss/i.test(raw)) return A('有專屬掉落的首領',info.bosses.map(b=>`${b.boss}（${b.how}）：${b.items.length} 件`),[[info.bossSource,'首領掉落出處']]);
  // 物品價格
  if(it&&!(cls&&!/多少|價|值/.test(raw))){
    const v=P.items.filter(i=>i.name===it.x.name&&i.kind===it.x.kind).sort((a,b)=>(b.n||0)-(a.n||0)),x=v[0],b=x.kind==='unique'&&info.bosses.find(b=>b.items.some(i=>norm(i)===norm(x.name)));
    return A(`${zhName(x)}：${verdict(x.d,P.rates)[1]}`,[`市價：${m(x.d)}${cash(x.d)}${v.length>1?'，這是掛單最多的版本':''}`,v.length>1?`共有 ${v.length} 種版本：${v.map(i=>`${i.baseZh||i.base}${i.corrupted?'（已汙染）':''} ${money(i.d,P.rates)}`).join('、')}`:'',x.change!=null?`七天${x.change>=0?'上漲':'下跌'} ${Math.abs(x.change).toFixed(0)}%`:'',x.n!=null?`目前掛單約 ${x.n} 件${x.n<8?'，太少，價格不穩':''}`:'',b?`紀念價值：${b.boss} 的專屬掉落`:''],[['https://poe.ninja/poe2/economy','poe.ninja 行情']],{fill:zhName(x,true)});
  }
  // 行情排行
  if(/最貴|值錢|高價|漲最|跌最|暴漲|保值/.test(raw)){
    if(!P) return needP();const ty=TYPES.find(([r])=>r.test(raw)),up=/漲/.test(raw),dn=/跌/.test(raw);
    let a=P.items.filter(i=>ty?i.type===ty[1]:i.kind==='unique');if(up||dn) a=a.filter(i=>i.change!=null&&i.d*P.rates.chaos>=5&&(i.n==null||i.n>=10));
    a=a.sort((x,y)=>up?y.change-x.change:dn?x.change-y.change:y.d-x.d).slice(0,10);
    return A(`${up?'七天漲最多':dn?'七天跌最多':'目前最貴'}的${ty?ty[2]:'傳奇裝備'}`,a.map(i=>`${zhName(i)}：${money(i.d,P.rates)}${up||dn?`，${i.change>0?'+':''}${i.change.toFixed(0)}%`:i.n!=null?`，掛單 ${i.n} 件`:''}`),[['https://poe.ninja/poe2/economy','poe.ninja 行情']],{go:['market','看完整行情表']});
  }
  // 誰在用某技能
  if(sk&&/誰|哪個職業|哪些職業|什麼職業|哪個流派|適合/.test(raw)||sk&&!cls){
    const s=sk.x,r=recommend([s],'',builds)[0],all=builds.builds.map(b=>{let p=0;for(const c of ['main','spirit','support','passive','anoint']) if((c==='passive'||c==='anoint')===(s.group==='passive')) for(const [n,v] of b[c]) if(norm(n)===s.k) p=Math.max(p,v);return [b,p]}).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]).slice(0,6);
    return A(`${s.zh}（${s.en}）`,[s.desc,s.tags?.length?`類型：${s.tags.join('、')}`:'',all.length?`使用率最高的職業：${all.map(([b,p])=>`${b.zh} ${p}%`).join('、')}`:'沒有進入任何昇華職業的前 12 名常用名單。'],[['https://poe2db.tw/tw/'+s.slug,'技能說明'],src()],{node:s.node});
  }
  // 職業相關
  if(cls){
    if(sk){const r=recommend([sk.x],cls.class,builds)[0];return A(`${cls.zh}用${sk.x.zh}的比例`,[r.known?`${r.pct}% 的${cls.zh}玩家使用（${r.cat}）。`:`不在${cls.zh}的前 12 名常用名單。`,sk.x.desc],[src(cls.class)],{cls:cls.class})}
    const list=c=>cls[c].slice(0,10).map(([n,p])=>`${ctx.label(n,c)}：${p}%`),c=CAT.find(([,r])=>r.test(raw));
    if(c) return A(`${cls.zh}最常用的${c[2]}`,list(c[0]),[src(cls.class)],{cls:cls.class,go:['builds',`看${cls.zh}完整統計`,cls.class]});
    return A(`${cls.zh}（${cls.class}）大家怎麼玩`,[`基礎職業：${cls.base}；占全部角色 ${(cls.n/builds.total*100).toFixed(1)}%`,`技能：${cls.main.slice(0,4).map(([n,p])=>`${ctx.label(n,'main',true)} ${p}%`).join('、')}`,`精魂技能：${cls.spirit.slice(0,3).map(([n,p])=>`${ctx.label(n,'spirit',true)} ${p}%`).join('、')}`,`天賦：${cls.passive.slice(0,4).map(([n,p])=>`${ctx.label(n,'passive',true)} ${p}%`).join('、')}`,`武器：${cls.weapon.slice(0,3).map(([n,p])=>`${ctx.label(n,'weapon',true)} ${p}%`).join('、')}`,`傳奇裝備：${cls.items.filter(([n])=>!/^(Rare|Magic|Normal) /.test(n)).slice(0,3).map(([n,p])=>`${ctx.label(n,'items',true)} ${p}%`).join('、')||'前 12 名沒有傳奇，多用稀有裝備'}`],[src(cls.class)],{cls:cls.class,go:['builds',`看${cls.zh}完整統計`,cls.class]});
  }
  if(base) return A(`${base.x.base}的昇華職業`,builds.builds.filter(b=>b.base===base.x.base).map(b=>`${b.zh}（${b.class}）：${(b.n/builds.total*100).toFixed(1)}% 玩家`),[src()],{go:['builds','到流派頁比較']});
  // 天賦效果搜尋
  if(/天賦|樹|加/.test(raw)&&tree){
    const w=key(raw.replace(/哪些|哪個|哪裡|有沒有|什麼|天賦樹|天賦|核心|大點|可以|會|能(?!量)|增加|提高|提升|^加|加(?=[^成])|有|的|嗎|呢|是|在|？|\?/g,''));
    if(w.length>=2){const a=Object.entries(tree.nodes).filter(([,n])=>!n.a&&!n.u&&(n.t===1||n.t===2)&&key(n.s.join('')).includes(w));if(a.length) return A(`提到「${w}」的核心天賦，共 ${a.length} 個`,a.slice(0,10).map(([,n])=>`${n.z}（${n.e}）：${n.s.join('；')}`),[],{search:w})}
  }
  if(/熱門|最強|最多人|推薦|流派|職業|玩什麼|開荒|新手/.test(raw)) return A('目前最多人玩的昇華職業',[...builds.builds.slice(0,8).map(b=>`${b.zh}（${b.class}）：${(b.n/builds.total*100).toFixed(1)}%，主打${ctx.label(b.main[0][0],'main',true)}`),'這是人氣，不是強度；高等角色占多數，開荒不一定適用。'],[src()],{go:['builds','到流派頁比較']});
  if(/黃裝|稀有裝|怎麼看|怎麼判斷|好裝/.test(raw)) return A('黃裝先看這幾點',['鞋子要有移動速度，最好 30% 以上。','飾品和防具看生命、抗性、精魂、技能等級。','武器看物理每秒傷害，或全部技能等級。','同一件有 3 條以上高數值詞綴，就值得到交易站比價。','這些是粗估門檻，不是市場保證。'],[],{go:['item','把裝備貼進來判斷']});
  if(/匯率|換算|多少e|多少c/.test(raw.toLowerCase())){if(!P) return needP();return A('目前匯率',[`1 顆神聖石（D）＝ ${Math.round(P.rates.exalted)} 顆崇高石（E）`,`1 顆神聖石（D）＝ ${P.rates.chaos.toFixed(1)} 顆混沌石（C）`],[['https://poe.ninja/poe2/economy','poe.ninja 行情']])}
  // 討論
  if(/討論|評論|更新|公告|改版|最近|消息/.test(raw)){const a=(posts||[]).filter(p=>p.game!=='一代').filter(p=>!/更新|公告|改版/.test(raw)||p.source==='官方更新').slice(0,8);return a.length?A('最近的討論與公告',a.map(p=>`${p.title}（${p.source}，${p.when}）`),a.slice(0,4).map(p=>[p.url,p.title.slice(0,18)]),{go:['feed','看全部討論']}):A('討論還沒載入',['請先到「玩家討論」頁抓取。'],[],{go:['feed','前往玩家討論']})}
  const words=raw.replace(/[？?！!。]/g,'').slice(0,40);
  return A('站內資料回答不了這題',['這裡查得到：價格、匯率、用語、首領掉落、各職業的選擇、技能與天賦說明。','可以換個說法，寫出完整的職業、技能或裝備名稱，或直接去看玩家怎麼說。'],[['https://www.reddit.com/r/pathofexile2/search/?restrict_sr=1&q='+encodeURIComponent(words),'到 Reddit 搜尋'],['https://forum.gamer.com.tw/search.php?bsn=18966&q='+encodeURIComponent(words),'到巴哈搜尋']],{miss:true});
}
