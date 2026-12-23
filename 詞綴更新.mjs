// 下載遊戲資料整理出的詞綴（英文與繁中），轉成「每個部位、每條詞綴有哪些階級與數值範圍」。
// 傳奇的範圍來自 poe.ninja。先完整檢查，全部成功才換掉舊檔。
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {UNIQUE,NINJA,fetchLeagues,get as fetchGet,pool} from './資料來源.mjs';
const SRC='https://repoe-fork.github.io/poe2/',TW=SRC+'Traditional%20Chinese/';
const SLOT={Rings:'accessory.ring',Amulets:'accessory.amulet',Belts:'accessory.belt','Body Armours':'armour.chest',Helmets:'armour.helmet',Gloves:'armour.gloves',Boots:'armour.boots',Foci:'armour.focus',Quivers:'armour.quiver',Bucklers:'armour.buckler','Tower Shields':'armour.shield',Targes:'armour.shield','Crest Shields':'armour.shield',Bows:'weapon.bow',Crossbows:'weapon.crossbow',Wands:'weapon.wand',Staves:'weapon.staff',Quarterstaves:'weapon.warstaff',Sceptres:'weapon.sceptre',Spears:'weapon.spear',Daggers:'weapon.dagger',Claws:'weapon.claw',Flails:'weapon.flail',Talismans:'weapon.talisman','One Hand Swords':'weapon.onesword','One Hand Axes':'weapon.oneaxe','One Hand Maces':'weapon.onemace','Two Hand Swords':'weapon.twosword','Two Hand Axes':'weapon.twoaxe','Two Hand Maces':'weapon.twomace',Jewels:'jewel','Life Flasks':'flask','Mana Flasks':'flask',Charms:'charm',Tablet:'tablet'};
export const clean=s=>(s||'').replace(/\[(?:[^\]|]*\|)?([^\]]*)\]/g,'$1').replace(/<[^<>]*>\{([^}]*)\}/g,'$1');
const RE=/([+-]?)\((-?[\d.]+)-(-?[\d.]+)\)|([+-]?)(\d+(?:\.\d+)?)/g;
const norm=s=>s.toLowerCase().replaceAll('ö','o').replace(/[^a-z0-9]/g,'');
// 「+(41-45)%火焰抗性」→ ['+#%火焰抗性',[41,45]]
export function split(line){
  const r=[],t=line.replace(RE,(_,s1,a,b,s2,n)=>{const g=(s1||s2)==='-'?-1:1,x=n!=null?[+n*g,+n*g]:[+a*g,+b*g].sort((p,q)=>p-q);r.push(...x);return (g<0?'':s1||s2||'')+'#'});return [t,r];
}
const lines=(m,z)=>{const a=clean(m.text).split('\n'),b=clean(z?.text).split('\n');return a.map((x,i)=>[x,b.length===a.length&&b[i]||x]).filter(([x])=>x.trim())};
export async function updateMods(root,get=fetchGet,force=false,site=''){
  const file=path.join(root,'資料','詞綴範圍.json');let old=null;try{old=JSON.parse(await fs.readFile(file,'utf8'))}catch{}
  const head=await fetch(SRC+'mods.min.json',{method:'HEAD',signal:AbortSignal.timeout(20000)}),stamp=head.headers.get('last-modified')||'';
  if(!head.ok||!stamp) throw new Error('詞綴資料來源沒有回應');
  if(old&&old.stamp===stamp&&!force) return {changed:false,date:old.date};
  // 公開版：線上那份如果已經是最新的，直接沿用，不必重新下載
  if(site&&!force) try{const s=await (await get(site+'mods.json')).json();if(s.stamp===stamp&&s.v===1){await fs.writeFile(file,JSON.stringify(s));return {changed:true,date:s.date}}}catch{}
  const [M,Z,B,I,IZ]=await Promise.all([SRC+'mods.min.json',TW+'mods.min.json',SRC+'mods_by_base.min.json',SRC+'base_items.min.json',TW+'base_items.min.json'].map(u=>get(u).then(r=>r.json())));
  const slots={},bases={},dese=Object.entries(M).filter(([,m])=>m.domain==='desecrated'&&['prefix','suffix'].includes(m.generation_type));
  for(const [cls,slot] of Object.entries(SLOT)){
    let S;
    const add=(id,d)=>{const m=M[id];if(!m?.text) return;const L=lines(m,Z[id]);
      for(const [e,z] of L){const [te,re]=split(e),[tz,rz]=split(z);if(!re.length||re.length!==rz.length) continue;
        const o=S[te]??={z:tz,e:te,prefix:new Map(),suffix:new Map(),h:new Map()};(L.length>1?o.h:o[m.generation_type]).set(rz.join(),[m.required_level,d?1:0,...rz])}};
    for(const [tags,g] of Object.entries(B[cls]||{})){
      // 失落時光珠寶的數值約是一般珠寶的一半，要分開
      const sl=slot==='jewel'&&/radius_jewel/.test(tags)?'jewelr':slot;S=slots[sl]??={};
      if(!g.bases.some(b=>I[b]?.release_state==='released')&&slot==='jewel'){for(const b of g.bases) bases[I[b].name]=[IZ[b]?.name||I[b].name,sl];continue}
      for(const k of ['prefix','suffix']) for(const t of Object.values(g.mods[k]||{})) for(const id of Object.keys(t)) add(id);
      const T=new Set(tags.split(','));for(const [id,m] of dese) if(m.spawn_weights.find(w=>T.has(w.tag))?.weight>0) add(id,1);
      for(const b of g.bases){const x=I[b];if(!x||x.release_state==='unreleased') continue;
        const imp=(x.implicits||[]).flatMap(i=>M[i]?lines(M[i],Z[i]):[]).map(([e,z])=>{const [te,re]=split(e),[tz,rz]=split(z);return [tz,te,re.length===rz.length?rz:re]});
        bases[x.name]=[IZ[b]?.name||x.name,sl,...(imp.length?[imp]:[])]}
    }
  }
  const mid=t=>t.slice(2).reduce((a,b)=>a+b,0);
  for(const s in slots) slots[s]=Object.values(slots[s]).map(o=>{const f=m=>[...m.values()].sort((a,b)=>mid(a)-mid(b));// 同一條文字可能同時有前綴、後綴與複合詞綴，遊戲會相加顯示：主要列數值最高的那種，另外存相加後的上限
    const [p,q]=[f(o.prefix),f(o.suffix)].sort((a,b)=>(b.length?mid(b.at(-1)):-1e9)-(a.length?mid(a.at(-1)):-1e9)),h=f(o.h),main=p.length?p:h,more=[...(p.length&&h.length?[h.at(-1)]:[]),...(q.length?[q.at(-1)]:[])];
    const cap=more.length?main.at(-1).slice(2).map((x,i)=>x+more.reduce((a,t)=>a+t[i+2],0)):0;return [o.z,o.e,main,...(cap?[cap]:[])]});
  // 傳奇：英文範圍來自行情站，中文用同一條詞綴的遊戲翻譯
  const byText=new Map(),byTpl=new Map(),byFull=new Map();
  for(const [id,m] of Object.entries(M)) if(m.text&&Z[id]?.text){const a=clean(m.text),b=clean(Z[id].text);if(a!==b&&a.includes('\n')&&a.split('\n').length!==b.split('\n').length) byFull.set(a,b)}
  for(const [id,m] of Object.entries(M)) for(const [e,z] of m.text?lines(m,Z[id]):[]){if(e!==z&&!byText.has(e)) byText.set(e,z);const k=split(e)[0];if(e!==z&&!byTpl.has(k)) byTpl.set(k,split(z)[0])}
  const stats=JSON.parse(await fs.readFile(path.join(root,'資料','名稱對照.json'),'utf8')).stats;
  for(const [,e,z] of stats){const a=e.replace(/ \(Local\)/i,''),b=z.replace(/\s*\(部分\)/,'');if(a!==b&&!byTpl.has(a)) byTpl.set(a,b)}
  const zhOf=e=>{if(byText.has(e)) return split(byText.get(e));const [t,r]=split(e),z=byTpl.get(t)??byTpl.get(t.replace(/\+#/g,'#'));return z&&(z.match(/#/g)||[]).length===r.length/2?[z,r]:[t,r]};
  const uniques={};let miss=0,all=0;const lg=(await fetchLeagues()).filter(l=>!/^HC /.test(l)).slice(0,3);
  const res=await pool(lg.flatMap(l=>UNIQUE.map(t=>async()=>(await get(`${NINJA}/economy/stash/current/item/overview?league=${encodeURIComponent(l)}&type=${t}`)).json())));
  for(const r of res) for(const l of r.ok?r.value.lines:[]){
    const k=norm(l.name)+'|'+norm(l.baseType||'');if(uniques[k]) continue;
    const f=(a,i)=>(a||[]).flatMap(m=>byFull.has(clean(m.text))?byFull.get(clean(m.text)).split('\n').map(x=>{const [z,r]=split(x);return [z,z,r,(i?1:0)+(m.optional?2:0)]}):clean(m.text).split('\n').filter(x=>x.trim()).map(e=>{const [z,rz]=zhOf(e),t=split(e)[0];all++;if(z===t) miss++;return [z,t,rz,(i?1:0)+(m.optional?2:0)]}));
    uniques[k]=[...f(l.implicitModifiers,1),...f(l.explicitModifiers,0)];
  }
  const out={v:1,stamp,date:new Date().toISOString().slice(0,10),slots,bases,uniques},n=Object.values(slots).reduce((a,s)=>a+s.length,0);
  if(n<800||Object.keys(bases).length<500||Object.keys(uniques).length<300) throw new Error(`詞綴資料不完整，保留舊版（${n}、${Object.keys(bases).length}、${Object.keys(uniques).length}）`);
  await fs.writeFile(file+'.tmp',JSON.stringify(out));await fs.rename(file+'.tmp',file);
  return {changed:true,date:out.date,詞綴:n,底材:Object.keys(bases).length,傳奇:Object.keys(uniques).length,未翻譯:`${miss}/${all}`};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) console.log(await updateMods(path.dirname(process.argv[1]),fetchGet,process.argv.includes('--強制')));
