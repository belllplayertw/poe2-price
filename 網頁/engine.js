// 估價與技能推薦規則：純計算，不連網、不使用 AI
export const norm=s=>s.toLowerCase().replaceAll('ö','o').replace(/[^a-z0-9]/g,'');
export const key=s=>(s||'').toLowerCase().replaceAll('ö','o').replace(/[^\p{L}\p{N}]/gu,'');
export function sim(a,b){
  if(a===b) return 1;const m=a.length,n=b.length;if(!m||!n||Math.abs(m-n)>Math.max(m,n)*.35) return 0;
  let p=Array.from({length:n+1},(_,i)=>i);
  for(let i=1;i<=m;i++){const c=[i];for(let j=1;j<=n;j++) c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=c}
  return 1-p[n]/Math.max(m,n);
}
const CLASS=[
  ['accessory.ring',/^(戒指|Rings?)$/i],['accessory.amulet',/^(項鍊|護身符|Amulets?)$/i],['accessory.belt',/^(腰帶|Belts?)$/i],
  ['armour.chest',/^(胸甲|身體護甲|Body Armours?)$/i],['armour.helmet',/^(頭盔|頭部|Helmets?)$/i],['armour.gloves',/^(手套|Gloves)$/i],['armour.boots',/^(鞋子|靴子|Boots)$/i],
  ['armour.focus',/^(法器|Foci|Focus)$/i],['armour.quiver',/^(箭袋|Quivers?)$/i],['armour.buckler',/^(輕盾|小圓盾|Bucklers?)$/i],['armour.shield',/^(盾牌?|塔盾|圓盾|紋章盾|(Tower |Crest )?Shields?|Targes?)$/i],['weapon.talisman',/^(魔符|Talismans?)$/i],
  ['weapon.bow',/^(弓|Bows?)$/i],['weapon.crossbow',/^(十字弓|Crossbows?)$/i],['weapon.wand',/^(法杖|Wands?)$/i],['weapon.staff',/^(長杖|Staves|Staff)$/i],['weapon.warstaff',/^(細杖|Quarterstaves|Quarterstaff)$/i],['weapon.sceptre',/^(權杖|Sceptres?)$/i],
  ['weapon.spear',/^(長矛|Spears?)$/i],['weapon.dagger',/^(匕首|Daggers?)$/i],['weapon.claw',/^(爪|Claws?)$/i],['weapon.flail',/^(鏈錘|Flails?)$/i],
  ['weapon.onesword',/^(單手劍|One.Hand(ed)? Swords?)$/i],['weapon.oneaxe',/^(單手斧|One.Hand(ed)? Axes?)$/i],['weapon.onemace',/^(單手錘|One.Hand(ed)? Maces?)$/i],
  ['weapon.twosword',/^(雙手劍|Two.Hand(ed)? Swords?)$/i],['weapon.twoaxe',/^(雙手斧|Two.Hand(ed)? Axes?)$/i],['weapon.twomace',/^(雙手錘|Two.Hand(ed)? Maces?)$/i],
  ['jewel',/^(珠寶|Jewels?)$/i]];
const TWO=/two|staff|bow|talisman/;
// 網站沒有評分規則的種類：不能當成黃裝判斷，否則會誤說不值錢
const OTHER=[['換界石',/換界石|^Waystones?/i],['碑牌',/碑牌|Tablets?$/i],['藥劑',/藥劑$|Flasks?$/i],['護符',/^護符$|Charms?$/i],['聖物',/聖物$|Relics?$/i],['技能寶石',/(技能|輔助|精魂)寶石$|(Skill|Support|Spirit) Gems?$/i],['探險日誌',/日誌$|Logbooks?$/i]];
export function parseItem(text){
  const lines=text.split(/\r?\n/).map(s=>s.trim()).filter(s=>s&&!/^-+$/.test(s));
  const field=re=>{for(const l of lines){const m=l.replace(/\s+(?=[\u3400-\u9fff:：])/g,'').match(re)||l.match(re);if(m) return m[1].trim()}return ''};
  const rar=field(/^(?:稀有度|Rarity)\s*[:：]\s*(.+)$/i),cls=field(/^(?:物品種類|物品類別|Item Class)\s*[:：]\s*(.+)$/i);
  const rarity=/傳奇|unique/i.test(rar)?'unique':/稀有|rare/i.test(rar)?'rare':/魔法|magic/i.test(rar)?'magic':/普通|normal/i.test(rar)?'normal':'';
  const num=re=>{const v=field(re);return v?Number(v.replace(/,/g,'')):null};
  // 截圖常常沒有「物品種類」欄位，就找單獨一行的種類名稱，或用移動速度認出鞋子
  const plain=l=>l.replace(/\s+(?=[\u3400-\u9fff])/g,''),slot=(cls?CLASS.find(([,re])=>re.test(cls)):lines.length>1&&CLASS.find(([,re])=>lines.slice(0,6).some(l=>re.test(plain(l)))))?.[0]||(!cls&&lines.some(l=>/^(增加)?\+?\d+%(增加)?移動速度$|^\d+%increasedMovementSpeed$/i.test(l.replace(/\s/g,'')))?'armour.boots':'');
  const other=slot?'':OTHER.find(([,re])=>cls?re.test(cls):lines.slice(0,4).some(l=>!/\d+%/.test(l)&&re.test(plain(l).replace(/[（(].*$/,'').trim())))?.[0]||'';
  const aps=num(/^(?:每秒攻擊次數|攻擊速度|Attacks per Second)\s*[:：]\s*([\d.]+)/i),phys=field(/^(?:物理傷害|Physical Damage)\s*[:：]\s*([\d,]+\s*[-–—]\s*[\d,]+)/i);
  let pdps=null;if(aps&&phys){const [a,b]=phys.replace(/,/g,'').split(/[-–—]/).map(Number);pdps=Math.round((a+b)/2*aps)}
  let edps=null;if(aps){let t=0;for(const l of lines){const x=plain(l).match(/^(?:(?:火焰|冰冷|閃電|元素|混沌)傷害|(?:Fire|Cold|Lightning|Elemental|Chaos) Damage)\s*[:：](.+)$/i);if(x) for(const r of x[1].replace(/,(?=\d{3})/g,'').matchAll(/(\d+)\s*[-–—]\s*(\d+)/g)) t+=(+r[1]+ +r[2])/2}if(t) edps=Math.round(t*aps)}
  return {lines,rarity,cls,slot,other,edps,ilvl:num(/^(?:物品等級|Item Level)\s*[:：]\s*(\d+)/i),corrupted:lines.some(l=>/^(已汙染|已污染|汙染|Corrupted)$/i.test(l.replace(/\s/g,''))),unidentified:lines.some(l=>/^(未鑑定|Unidentified)$/i.test(l.replace(/\s/g,''))),pdps};
}
// 用名稱找行情；回傳同名的所有版本
export function findPriced(parsed,items){
  const ks=parsed.lines.map(key);let best=0,hit=null;
  if(parsed.rarity==='rare'||parsed.rarity==='magic') return [];
  for(const it of items){
    if(parsed.rarity==='unique'&&it.kind!=='unique') continue;
    for(const nm of [it.zh,it.name]){
      const k=key(nm);if(!k||(k.length<2&&/[a-z0-9]/.test(k))) continue;
      ks.forEach((l,i)=>{
        let s=0;
        if(l===k) s=100+k.length;
        else if(i<8&&k.length>=3&&l.includes(k)&&k.length/l.length>.3) s=60+k.length;
        else if(i<8&&k.length>=4){const x=sim(l,k);if(x>=.75) s=x*50}
        if(s>best||(s===best&&hit&&it.name===hit.name&&it.kind===hit.kind&&(it.n||0)>(hit.n||0))){best=s;hit=it}
      });
    }
  }
  if(hit){
    // 有些不同的傳奇共用同一個中文名，要一起列出再用底材分辨
    const same=items.filter(x=>x.kind===hit.kind&&(x.name===hit.name||(hit.kind==='unique'&&hit.zh&&x.zh===hit.zh)));
    const byBase=same.filter(x=>x.base&&ks.some(l=>l.includes(key(x.base))||(x.baseZh&&same.length>1&&l===key(x.baseZh))));
    const exact=byBase.filter(x=>ks.includes(key(x.base))),pool=exact.length?exact:byBase.length?byBase:same,cor=pool.filter(x=>!!x.corrupted===parsed.corrupted);
    const out=(cor.length?cor:pool).sort((a,b)=>(b.n||0)-(a.n||0));out.fuzzy=best<100;return out;
  }
  // 未鑑定傳奇：只有底材，列出同底材的可能結果
  if(parsed.rarity==='unique'){
    const out=items.filter(x=>x.kind==='unique'&&ks.some(l=>l&&(l===key(x.base)||l===key(x.baseZh)))).sort((a,b)=>b.d-a.d);out.byBase=true;return out;
  }
  return [];
}
const R=(en,good,great,w=1,only=null)=>({en,good,great,w,only});
export const RULES=[
  R('# to maximum Life',90,120),R('#% to Fire Resistance',35,41),R('#% to Cold Resistance',35,41),R('#% to Lightning Resistance',35,41),
  R('#% to Chaos Resistance',18,24,1.2),R('#% to all Elemental Resistances',12,16,1.2),R('#% increased Movement Speed',30,35,2,/boots/),
  R('# to Spirit',40,50,1.6),R('#% increased Rarity of Items found',15,25,1.3),R('# to all Attributes',18,24),R('# to maximum Mana',120,165),
  R('# to Strength',28,33,.6),R('# to Dexterity',28,33,.6),R('# to Intelligence',28,33,.6),
  R('# to Level of all Melee Skills',2,3,2),R('# to Level of all Projectile Skills',2,3,2),R('# to Level of all Minion Skills',2,3,2),R('# to Level of all Spell Skills',2,3,2),
  R('# to Level of all Fire Spell Skills',3,5,1.6),R('# to Level of all Cold Spell Skills',3,5,1.6),R('# to Level of all Lightning Spell Skills',3,5,1.6),R('# to Level of all Chaos Spell Skills',3,5,1.6),R('# to Level of all Physical Spell Skills',3,5,1.6),
  R('#% increased Attack Speed',10,16,1.3,/gloves|ring|jewel|quiver|amulet/),R('#% increased Attack Speed',20,26,1.3,/weapon/),R('#% increased Cast Speed',18,28,1.3),
  R('#% increased Critical Damage Bonus',28,36,1.3),R('#% to Critical Damage Bonus',20,25,1.2,/weapon/),R('#% increased Critical Hit Chance',28,36,1.2),R('#% to Critical Hit Chance',3.5,4.5,1.2,/weapon/),
  R('#% increased Physical Damage',135,165,1.8,/weapon/),R('Adds # to # Physical Damage',30,45,1.2,/weapon/),R('Adds # to # Physical Damage to Attacks',12,18,1.3),
  R('Adds # to # Fire Damage to Attacks',20,32),R('Adds # to # Cold Damage to Attacks',20,32),R('Adds # to # Lightning Damage to Attacks',28,42),
  R('#% increased Spell Damage',90,120,1.4,/weapon|focus/),R('Gain #% of Damage as Extra Fire Damage',20,28,1.4),R('Gain #% of Damage as Extra Cold Damage',20,28,1.4),R('Gain #% of Damage as Extra Lightning Damage',20,28,1.4),
  R('#% increased Energy Shield',80,100,1.1),R('#% increased Armour',80,100,.9),R('#% increased Evasion Rating',80,100,.9),R('#% increased Armour and Evasion',80,100),R('#% increased Armour and Energy Shield',80,100),R('#% increased Evasion and Energy Shield',80,100,1.1),
  R('# to maximum Energy Shield',60,85)];
const tpl=s=>s.replace(/\((?:local|部分)\)/gi,'').replace(/\([^)]*\d[^)]*\)/g,'').replace(/[+-]?\d+(?:\.\d+)?/g,'#').toLowerCase().replace(/[\s+,，。]/g,'');
export function buildStatIndex(stats){
  const byEn=new Map();
  for(const [id,en,zh] of stats){if(!id.startsWith('explicit.')) continue;const k=tpl(en);if(!byEn.has(k)) byEn.set(k,[]);byEn.get(k).push({id,en,zh,local:/\(Local\)/i.test(en)})}
  return RULES.map(r=>{const v=byEn.get(tpl(r.en))||[];return {...r,variants:v,keys:new Set([tpl(r.en),...v.map(x=>tpl(x.zh)).filter(Boolean)]),zh:(v[0]?.zh||r.en).replace(/\s*\(部分\)/,'')}});
}
export function scoreRare(p,index){
  const mods=[];
  for(const raw of p.lines){
    const line=raw.replace(/\s*\((?:implicit|rune|crafted|fractured|desecrated|enchant|固定|符文|工藝|破裂|褻瀆|附魔)\)\s*$/i,'');
    if(/\((?:implicit|rune|enchant|固定|符文|附魔)\)\s*$/i.test(raw)) continue;
    const t=tpl(line),nums=(line.replace(/\([^)]*\)/g,'').match(/\d+(?:\.\d+)?/g)||[]).map(Number);
    if(!nums.length) continue;
    const r=index.find(r=>(!r.only||(p.slot&&r.only.test(p.slot)))&&r.keys.has(t));if(!r) continue;
    const v=nums.length>1&&/# to #/.test(r.en)?(nums[0]+nums[1])/2:nums[0],grade=v>=r.great?2:v>=r.good?1:0;
    const wantLocal=/^weapon|^armour/.test(p.slot),id=(r.variants.find(x=>x.local===wantLocal)||r.variants[0])?.id;
    mods.push({line,v,grade,score:grade?r.w*(grade===2?1.5:1):0,id});
  }
  let score=mods.reduce((a,m)=>a+m.score,0);const notes=[];
  if(p.slot==='armour.boots'&&!mods.some(m=>/移動速度|Movement Speed/i.test(m.line))){score=Math.min(score*.4,2);notes.push('鞋子沒有移動速度，買家通常直接略過。')}
  const dps=(p.pdps||0)+(p.edps||0);
  if(dps){const [a,b]=TWO.test(p.slot)?[450,650]:[300,420];notes.push(`每秒傷害約 ${dps}${p.edps?`（物理 ${p.pdps||0}、元素與混沌 ${p.edps}）`:'（物理）'}。`);if(dps>=b) score+=3;else if(dps>=a) score+=1.5}
  if(p.corrupted) notes.push('已汙染，不能再改造，價格通常打折。');
  const good=mods.filter(m=>m.grade).length;let level=score>=4.5?'keep':score>=2.5?'check':'drop';
  // 高傷害武器就算詞綴少也有人買；珠寶的數值範圍不同，規則不適用，一律請玩家查價
  if(level==='drop'&&dps>=(TWO.test(p.slot)?450:300)) level='check';
  if(p.slot==='jewel'){level='check';for(const m of mods) if(!m.grade) m.grade=1;notes.push('珠寶看詞綴組合，網站還不會評分，請用相同詞綴到交易站查價。')}
  return {mods,score,good:p.slot==='jewel'?mods.length:good,notes,level};
}
// ── 數值範圍：每條詞綴可以骰到多少 ──
const tplR=s=>tpl(s).replace(/-(?=#)/g,''),sum=a=>a.reduce((x,y)=>x+y,0),lo=t=>t.filter((_,i)=>i%2===0),hi=t=>t.filter((_,i)=>i%2===1);
const TAG=/\s*\((implicit|rune|crafted|fractured|desecrated|enchant|固定|符文|工藝|破裂|褻瀆|附魔)\)\s*$/i;
export function buildRanges(D){
  const slots={},bases=new Map();
  for(const s in D.slots){const m=slots[s]=new Map();for(const x of D.slots[s]) for(const t of [x[0],x[1]]) if(!m.has(tplR(t))) m.set(tplR(t),x)}
  for(const en in D.bases){const b=D.bases[en];for(const n of [en,b[0]]) if(!bases.has(key(n))) bases.set(key(n),{slot:b[1],imp:b[2]||[]})}
  return {slots,bases,uniques:D.uniques,date:D.date};
}
// 用底材名稱補上裝備種類；藍裝的名稱會把底材包在裡面
export function fillBase(p,R){
  const ks=p.lines.slice(0,6).filter(l=>!/[:：]|\d+%/.test(l)).map(key);let b=ks.map(k=>R.bases.get(k)).find(Boolean);
  if(!b&&(p.rarity==='magic'||p.other)){let n=0;for(const [k,v] of R.bases) if(k.length>=3&&k.length>n&&ks.some(l=>l.includes(k))){n=k.length;b=v}}
  // 截圖常錯一兩個字，種類也沒讀到時，找最像的底材
  if(!b&&!p.slot&&!p.other&&!p.rarity){let n=.74;for(const k of ks) if(k.length>=4) for(const [x,v] of R.bases){const y=x.length>=4?sim(k,x):0;if(y>n){n=y;b=v}}}
  p.imp=b?.imp||[];p.rslot=(b?.slot==='jewelr'?'jewelr':p.slot)||b?.slot||{藥劑:'flask',護符:'charm',碑牌:'tablet'}[p.other]||'';
  if(!p.slot&&/^(armour|weapon|accessory|jewel)/.test(p.rslot)) p.slot=p.rslot.replace('jewelr','jewel');return p;
}
const fill=(t,r)=>{let i=0;return t.replace(/#/g,()=>{const a=r[i++],b=r[i++];return a===b?a:`${a}～${b}`})};
// 只寫數字：「10～159」「1～19 至 3～32」
const nums=(t,r)=>{const u=/#%/.test(t)?'%':'',a=[];for(let i=0;i<r.length;i+=2) a.push(r[i]===r[i+1]?`${r[i]}${u}`:`${r[i]}～${r[i+1]}${u}`);return a.join(' 至 ')},top2=r=>hi(r).flatMap(a=>[a,a]);
const numsOf=l=>(l.replace(TAG,'').replace(/\([^)]*\d[^)]*\)/g,'').match(/-?\d+(?:\.\d+)?/g)||[]).map(Number);
const place=(n,r)=>{const a=sum(lo(r)),b=sum(hi(r)),v=sum(n);return b>a?Math.max(0,Math.min(1,(v-a)/(b-a))):1};
// 黃裝、藍裝：回傳每一行的階級、範圍與最高值
export function rollRare(p,R){
  const S=R.slots[p.rslot],out=[],tagged=p.lines.some(l=>TAG.test(l));let first=true;if(!S) return out;
  for(const raw of p.lines){
    const tag=raw.match(TAG)?.[1]||'',line=raw.replace(TAG,''),n=numsOf(raw);if(!n.length||/[:：]/.test(line)||/^[{]/.test(line)) continue;
    if(/rune|enchant|符文|附魔/i.test(tag)) continue;const t=tplR(line),im=p.imp.find(x=>(tplR(x[0])===t||tplR(x[1])===t)&&x[2].length===n.length*2);
    if(im&&(/implicit|固定/i.test(tag)||(!tagged&&first&&sum(n)>=sum(lo(im[2]))&&sum(n)<=sum(hi(im[2]))))){first=false;const r=im[2],v=place(n,r),fix=sum(lo(r))===sum(hi(r));out.push({line,implicit:true,pos:v,range:nums(im[0],r),fixed:fix,max:sum(n)>=sum(hi(r)),state:fix?'固定':sum(n)>=sum(hi(r))?'滿值':'',level:sum(n)>=sum(hi(r))&&!fix?'keep':''});continue}
    if(/implicit|固定/i.test(tag)) continue;
    const x=S.get(t);if(!x||x[2][0].length-2!==n.length*2) continue;first=false;
    const T=x[2],top=T.at(-1),body=k=>k.slice(2),v=sum(n),all=body(T[0]).map((_,i)=>i%2?Math.max(...T.map(k=>k[i+2])):Math.min(...T.map(k=>k[i+2])));
    const max=sum(hi(all)),mess=T.some((k,i)=>i&&sum(lo(body(k)))<=sum(hi(body(T[i-1])))&&k.length===4);
    let i=T.length-1;while(i>0&&v<sum(lo(body(T[i])))) i--;
    const rank=T.length-i,o={line,pos:place(n,all),range:nums(x[0],all),best:nums(x[0],top2(all)),tiers:T.length,rank,mess,tier:nums(x[0],body(T[i])),need:top[0],dese:!!top[1]};
    if(v>max){o.over=true;o.cap=x[3]&&v<=sum(hi(x[3]))?nums(x[0],top2(x[3])):'';o.state=o.cap?'兩條相加':'超過上限';o.level='keep'}
    else if(v===max){o.state='滿值';o.level='keep';o.max=true}
    else if(T.length===1||mess){o.state=o.pos>=.8?'接近最高':'';o.level=o.pos>=.8?'check':''}
    else if(rank===1){o.state='頂級';o.level='keep';o.top=true}
    else{o.state=rank===2?'差一階到頂':`離頂級差 ${rank-1} 階`;o.level=rank===2?'check':''}
    out.push(o);
  }
  return out;
}
// 傳奇：有貼詞綴就比對數值，只有名稱就列出每條的範圍
export function rollUnique(p,item,R){
  const U=R.uniques[norm(item.name)+'|'+norm(item.base||'')];if(!U) return null;
  const got=p.lines.map(l=>({t:tplR(l.replace(TAG,'')),n:numsOf(l),line:l.replace(TAG,'')})),used=new Set(),out=[];let fixed=0;
  for(const [z,e,r,f] of U){
    if(!r.length) continue;if(sum(lo(r))===sum(hi(r))){fixed++;continue}
    const i=got.findIndex((g,j)=>!used.has(j)&&g.n.length*2===r.length&&(g.t===tplR(z)||g.t===tplR(e))),o={text:fill(z,r),range:nums(z,r),best:nums(z,top2(r)),maybe:!!(f&2),implicit:!!(f&1)};
    if(i>=0){used.add(i);const g=got[i],v=sum(g.n),bad=/減少|降低|失去|更少|reduced|\bless\b|\blose\b/i.test(z);o.line=g.line;o.pos=place(g.n,r);
      if(bad) o.state='';else if(v>sum(hi(r))){o.state='超過上限';o.level='keep'}else if(v===sum(hi(r))){o.state='滿值';o.level='keep';o.max=true}else if(v<sum(lo(r))) o.state='低於範圍';else{o.state=`${Math.round(o.pos*100)}%`;o.level=o.pos>=.8?'keep':o.pos>=.5?'check':''}
      if(!bad&&v>=sum(lo(r))) o.score=o.pos}
    out.push(o);
  }
  const s=out.filter(o=>o.score!=null);return {list:out,fixed,avg:s.length?Math.round(sum(s.map(o=>o.score))/s.length*100):null,full:s.filter(o=>o.score>=1).length,n:s.length};
}
export const LEAGUE_TW={'Conquerors of Wraeclast':'瓦爾克拉斯征服者','HC Conquerors of Wraeclast':'專家模式 瓦爾克拉斯征服者','Standard':'標準模式','Hardcore':'專家模式'};
export function tradeUrl({region,league,item,mods,slot}){
  const tw=region==='tw',q={status:{option:'any'},stats:[{type:'and',filters:[]}]};
  if(item){const nm=tw?item.zh:item.name,b=tw?item.baseZh:item.base;if(item.kind==='unique'){if(nm)q.name=nm;if(b&&!(tw&&/^Runemastered/.test(b)))q.type=b}else q.type=nm||item.name}
  if(mods) q.stats[0].filters=mods.filter(m=>m.grade&&m.id).sort((a,b)=>b.score-a.score).slice(0,4).map(m=>({id:m.id,value:{min:Math.floor(m.v*.9)}}));
  if(slot) q.filters={type_filters:{filters:{category:{option:slot},rarity:{option:'nonunique'}}}};
  const host=tw?'https://pathofexile.tw':'https://www.pathofexile.com',lg=tw?(LEAGUE_TW[league]||'瓦爾克拉斯征服者'):league;
  return `${host}/trade2/search/poe2/${encodeURIComponent(lg)}?q=${encodeURIComponent(JSON.stringify({query:q,sort:{price:'asc'}}))}`;
}
export function money(d,rates){
  const f=(v,u)=>`${v>=100?Math.round(v):v>=10?Math.round(v*2)/2:Math.round(v*10)/10}${u}`;
  if(d>=1) return f(d,'D');if(d*rates.chaos>=1) return f(d*rates.chaos,'C');
  const e=d*rates.exalted;return e>=.1?f(e,'E'):'不到 0.1E';
}
export const verdict=(d,rates)=>d>=1?['keep','值得留，拿去賣']:d*rates.chaos>=2?['check','值得上架']:d*rates.exalted>=2?['check','有空再賣']:['drop','市場價值很低'];
// 從玩家自己查到的前幾筆標價算建議售價
export function suggest(list){
  const a=list.filter(x=>x>0).sort((x,y)=>x-y);if(!a.length) return null;
  // 最低一筆若遠低於第二筆，可能是釣魚價，略過
  const odd=a.length>=3&&a[0]<a[1]*.6,b=odd?a.slice(1):a,mid=b[Math.floor((b.length-1)/2)];
  return {fast:b[0]*.95,normal:mid,slow:mid*1.15,odd};
}
export function skillIndex(names){
  const out=[];
  for(const [g,src] of [['gem',names.gems],['passive',names.passives]]) for(const [k,v] of Object.entries(src)) out.push({...v,k,group:g,kz:key(v.zh),ke:key(v.en)});
  return out;
}
export function findSkills(text,index){
  const lines=text.split(/\r?\n|[,，、;；]/).map(key).filter(s=>s.length>1),exact=new Map(),loose=new Map();
  for(const l of lines){
    let b=0,h=null;
    for(const s of index) for(const k of [s.kz,s.ke]){if(k.length<2) continue;const x=l===k?1:k.length>=4?sim(l,k):0;if(x>b){b=x;h=s}}
    if(b>=.75){exact.set(h.group+h.k,h);continue}
    let rest=l;
    for(const s of index.filter(s=>(s.kz.length>=3&&l.includes(s.kz))||(s.ke.length>=6&&l.includes(s.ke))).sort((a,b)=>b.kz.length-a.kz.length)){
      const k=rest.includes(s.kz)&&s.kz.length>=3?s.kz:s.ke;if(k&&rest.includes(k)){loose.set(s.group+s.k,s);rest=rest.replace(k,'|')}
    }
  }
  return [...(exact.size?exact:loose).values()];
}
const LABEL={main:'主要技能',spirit:'精魂技能',support:'輔助寶石',passive:'天賦'};
export function recommend(cands,cls,builds,main){
  const use=(b,s)=>{let r=null;for(const c of ['main','spirit','support','passive']){if((c==='passive')!==(s.group==='passive')) continue;const x=b[c].find(([n])=>norm(n)===s.k);if(x&&(!r||x[1]>r.pct)) r={pct:x[1],cat:c}}return r};
  const total=builds.builds.reduce((a,b)=>a+b.n,0);
  return cands.map(s=>{
    const all=builds.builds.map(b=>({b,u:use(b,s)})).filter(x=>x.u).sort((a,b)=>b.u.pct-a.u.pct);
    const own=cls?all.find(x=>x.b.class===cls):null,avg=all.reduce((a,x)=>a+x.u.pct*x.b.n,0)/total;
    const shared=main&&main.k!==s.k?s.tags.filter(t=>main.tags.includes(t)&&!['輔助','持續時間','可重複','持續'].includes(t)):[];
    const pct=cls?(own?.u.pct||0):avg;
    return {s,pct,cat:own?LABEL[own.u.cat]:all[0]?LABEL[all[0].u.cat]:'',known:cls?!!own:!!all.length,all:all.slice(0,3).map(x=>({class:x.b.class,pct:x.u.pct})),shared,score:pct+Math.min(6,shared.length*2)};
  }).sort((a,b)=>b.score-a.score);
}
// 修正截圖辨識常見錯誤：多餘空格，以及數字被讀成英文字母
export const cleanOcr=l=>l.replace(/扌\s*旨/g,'指').replace(/(?<=[^\x00-\x7f])\s+|\s+(?=[^\x00-\x7f])/g,'').replace(/(?<=[+-])\s+(?=\d)/g,'').replace(/(?<=\d)\s+(?=%)/g,'').replace(/(?<![A-Za-z])[\dSOoIl]*\d[\dSOoIl]*(?![A-Za-z])/g,m=>m.replace(/S/g,'5').replace(/[Oo]/g,'0').replace(/[Il]/g,'1'));
export const zhName=(x,only)=>x.zh?(only?x.zh:`${x.zh}（${x.name}）`):x.name;
const UN={D:'神聖石',C:'混沌石',E:'崇高石'};
// 價格的完整寫法，例如「12 顆神聖石」
export const fullMoney=(d,rates)=>money(d,rates).replace(/([DCE])$/,(_,u)=>` 顆${UN[u]}`);
// 一次貼多件：依「第 N 張」分隔線或物品種類開頭切開
export function splitItems(text){
  const out=[];
  for(const part of text.split(/^=+.*=+\s*$/m)){
    const a=part.split(/^(?=\s*(?:物品種類|物品類別|Item Class)\s*[:：])/mi).filter(s=>s.trim());
    // 每行都是獨立名稱（沒有欄位與數字）時，逐行查
    for(const s of a){const L=s.trim().split(/\r?\n/).map(x=>x.trim()).filter(Boolean);out.push({text:L.join('\n'),lines:L})}
  }
  return out;
}
const W={'Dual Two Handed Sword':'雙持雙手劍','Dual Two Handed Mace':'雙持雙手錘','Two Handed Sword':'雙手劍','Two Handed Mace':'雙手錘','One Handed Mace':'單手錘','Dual Sword':'雙持單手劍','Dual Dagger':'雙持匕首','Dual Mace':'雙持單手錘',Quarterstaff:'細杖',Crossbow:'十字弓',Dagger:'匕首',Sceptre:'權杖',Talisman:'魔符',Unarmed:'空手',Buckler:'輕盾',Quiver:'箭袋',Shield:'盾牌',Spear:'長矛',Staff:'長杖',Sword:'單手劍',Focus:'法器',Mace:'單手錘',Trap:'陷阱',Wand:'法杖',Bow:'弓','Body Armour':'胸甲',Helmet:'頭盔',Gloves:'手套',Boots:'鞋子',Belt:'腰帶',Ring:'戒指',Amulet:'項鍊',Jewel:'珠寶',Flask:'藥劑',Charm:'護符',Coin:'硬幣'};
export const word=s=>W[s]||s;
export function label(n,cat,names,only){
  let z='';
  if(cat==='weapon') return n.split(' / ').map(word).join('＋');
  if(cat==='items'){const m=n.match(/^(Rare|Magic|Normal) (.+)$/);if(m) return {Rare:'稀有',Magic:'魔法',Normal:'普通'}[m[1]]+word(m[2]);z=names.uniqueZh[norm(n)]}
  else z=(cat==='passive'||cat==='anoint'?names.passives:names.gems)[norm(n)]?.zh;
  if(!z&&/^(Companion|Spectre): /.test(n)) return n.replace('Companion: ','同伴：').replace('Spectre: ','靈體：');
  return z?(only?z:`${z}（${n}）`):n;
}
