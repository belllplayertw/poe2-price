// 下載官方公開的天賦樹匯出檔與繁中名稱，轉成網站用的精簡格式。先完整檢查，全部成功才換掉舊檔。
import fs from 'node:fs/promises';
import path from 'node:path';
const REPO='grindinggear/poe2-skilltree-export';
const clean=s=>(s||'').replace(/\[(?:[^\]|]*\|)?([^\]]*)\]/g,'$1').replace(/<[^<>]*>\{([^}]*)\}/g,'$1');
const list=x=>Array.isArray(x)?x:Object.values(x||{});
export function convert(en,zh,skills,version){
  const fr=skills.frames,frames=[],fi={};
  const icon=(p,kind)=>{for(const k of [kind,'normalActive','notableActive','keystoneActive']){const q=`${k}:${p}`;if(fr[q]){if(!(q in fi)){const f=fr[q].frame;fi[q]=frames.length;frames.push([f.x,f.y,f.w,f.h])}return fi[q]}}return -1};
  const zn=k=>zh?.nodes?.[k],info=(e,z)=>{z=z||e;const s=(z.stats||[]).flatMap(x=>clean(x).split('\n')).filter(x=>x.trim());if(!s.length&&z.variantEffects?.length) s.push('以下選一種：',...z.variantEffects.flatMap(v=>(v.stats||[]).map(clean)));if(z.grantedSkill?.typeLine&&!s.some(x=>x.includes(clean(z.grantedSkill.typeLine)))) s.push('賦予技能：'+clean(z.grantedSkill.typeLine));return {z:clean(z.name)||clean(e.name),e:clean(e.name),s}};
  const classes=[],ids=new Set(),obj=o=>o&&!Array.isArray(o)?o:{};
  en.classes.forEach((c,i)=>{const zc=zh?.classes?.[i];const asc=(c.ascendancies||[]).map((x,j)=>[x,zc?.ascendancies?.[j]]).filter(([x])=>x?.name).map(([x,y])=>({id:x.id,en:x.name,zh:y?.name||x.name,ov:obj(x.overridePairs),g:x.id.replace(/b$/,'')}));if(asc.length) classes.push({i,en:c.name,zh:zc?.name||c.name,asc,ov:obj(c.overridePairs)});asc.forEach(a=>ids.add(a.id))});
  const nodes={};
  for(const [k,e] of Object.entries(en.nodes)){
    if(k==='root'||!e.name||(e.isMastery&&!('classStartIndex' in e))||(e.ascendancyId&&!ids.has(e.ascendancyId))) continue;
    const t='classStartIndex' in e?4:e.isAscendancyStart?5:e.isKeystone?2:e.isJewelSocket?3:e.isNotable?1:0;
    const o={...info(e,zn(k)),x:Math.round(e.x),y:Math.round(e.y),t,i:icon(e.icon,['normalActive','notableActive','keystoneActive','normalActive','x','x'][t])};
    if(e.ascendancyId) o.a=e.ascendancyId;if(t===4) o.c=e.classStartIndex;if(e.isFree) o.f=1;if(e.multipleChoiceParent) o.p=String(e.multipleChoiceParent);
    if(e.unlockConstraint) o.u=[e.unlockConstraint.ascendancy??null,(e.unlockConstraint.nodes||[]).map(String)];nodes[k]=o;
  }
  const edges=[],seen=new Set();
  for(const k in nodes){const e=en.nodes[k],co=new Map((e.connections||[]).map(c=>[String(c.to),c]));
    for(const t of (e.out||[]).map(String)){const q=[k,t].sort().join();if(!nodes[t]||seen.has(q)) continue;seen.add(q);const c=co.get(t),h=Array.isArray(e.hideConnection)?e.hideConnection.map(String).includes(t):!!e.hideConnection;
      edges.push([k,t,...(c?.orbitX!=null?[Math.round(c.orbitX),Math.round(c.orbitY)]:[]),...(h?['h']:[])])}}
  const all={};for(const [k,v] of Object.entries(en.nodes)) if('skill' in v) all[v.skill]=[v,zn(k)];
  for(const [k,v] of Object.entries(en.skillOverrides||{})) all[v.skill??k]=[v,zh?.skillOverrides?.[k]];
  const overrides={};for(const c of classes) for(const s of [c,...c.asc]) for(const b of Object.values(s.ov)) if(all[b]){const [e,z]=all[b];overrides[b]={...info(e,z),i:icon(e.icon||'',e.isNotable?'notableActive':'normalActive')}}
  return {version,date:new Date().toISOString().slice(0,10),classes,nodes,edges,overrides,frames};
}
export async function updateTree(root,get,force=false){
  const file=path.join(root,'資料','天賦樹.json'),old=JSON.parse(await fs.readFile(file,'utf8'));
  const tags=(await (await get(`https://api.github.com/repos/${REPO}/tags?per_page=30`)).json()).map(t=>t.name).filter(t=>/^\d+(\.\d+)+$/.test(t)).sort((a,b)=>b.localeCompare(a,undefined,{numeric:true}));
  const v=tags[0];if(!v) throw new Error('官方資料沒有版本編號');
  if(v===old.version&&!force) return {changed:false,version:v};
  const base=`https://raw.githubusercontent.com/${REPO}/${v}/`,short=v.split('.').slice(0,2).join('.');
  const [en,skills,img]=await Promise.all([get(base+'data.json').then(r=>r.json()),get(base+'assets/skills.json').then(r=>r.json()),get(base+'assets/skills.webp').then(r=>r.arrayBuffer())]);
  let zh=null;try{zh=await (await get(`https://poe2db.tw/data/passive-skill-tree/${short}/data_tw.json`)).json()}catch{}
  const T=convert(en,zh,skills,v),n=Object.keys(T.nodes).length;
  // 還沒有新版中文時，沿用舊版同編號、同英文名的中文名稱；效果文字用新版原文，避免顯示過期數值
  if(!zh){for(const k in T.nodes){const o=old.nodes[k];if(o&&o.e===T.nodes[k].e) T.nodes[k].z=o.z}for(const c of T.classes){const oc=old.classes.find(x=>x.en===c.en);if(oc){c.zh=oc.zh;for(const a of c.asc) a.zh=oc.asc.find(x=>x.en===a.en)?.zh||a.en}}}
  if(n<3000||T.edges.length<3000||T.classes.length<8||img.byteLength<1e5) throw new Error('新版資料不完整，保留舊版');
  await fs.copyFile(file,file.replace('.json','.備份.json'));
  await fs.writeFile(path.join(root,'網頁','天賦圖示.webp'),Buffer.from(img));
  await fs.writeFile(file+'.tmp',JSON.stringify(T));await fs.rename(file+'.tmp',file);
  return {changed:true,version:v,nodes:n,zh:!!zh};
}
