// 產生可以放到免費主機的公開版（資料夾：公開版）。不需要金鑰，也不使用 AI。
import fs from 'node:fs/promises';
import {get,pool,fetchLeagues,fetchPrices,fetchFeed} from './資料來源.mjs';
import {updateTree} from './天賦樹更新.mjs';
import {updateMods} from './詞綴更新.mjs';
import {fileURLToPath} from 'node:url';
const ROOT=fileURLToPath(new URL('.',import.meta.url)),OUT=ROOT+'公開版/',SITE=(process.env.SITE_URL||'').replace(/\/?$/,'/');
await fs.rm(OUT,{recursive:true,force:true});await fs.mkdir(OUT+'data',{recursive:true});
const save=(n,d)=>fs.writeFile(OUT+n,JSON.stringify(d));
// 來源連不上時，沿用網站上一版的資料，不讓網站空掉
async function keep(name,make){
  const f=`data/${name}.json`;
  try{const d={...await make(),time:Date.now()};await save(f,d);console.log('完成',name);return d}
  catch(e){console.log('抓取失敗',name,e.message);if(SITE==='/') return null;
    try{const d={...await (await get(SITE+f)).json(),stale:true};await save(f,d);console.log('沿用上一版',name);return d}catch{return null}}
}
try{const t=await updateTree(ROOT,get,false);console.log('天賦樹',t.version)}catch(e){console.log('天賦樹沿用現有版本：',e.message)}
try{const t=await updateMods(ROOT,get,false,SITE==='/'?'':SITE);console.log('詞綴範圍',t.date)}catch(e){console.log('詞綴範圍沿用現有版本：',e.message)}
for(const [a,b] of [['詞綴範圍','mods'],['名稱對照','names'],['技能統計','builds'],['交易資訊','info'],['天賦樹','tree'],['天賦熱度','heat']]) await save(b+'.json',JSON.parse(await fs.readFile(`${ROOT}資料/${a}.json`,'utf8')));
await save('info.json',{...JSON.parse(await fs.readFile(ROOT+'資料/交易資訊.json','utf8')),...JSON.parse(await fs.readFile(ROOT+'資料/網站設定.json','utf8'))});
for(const f of ['app.js','engine.js','qa.js','tree.js','plan.js','ocr.js','style.css']) await fs.copyFile(`${ROOT}網頁/${f}`,OUT+f);
await fs.copyFile(ROOT+'網頁/天賦圖示.webp',OUT+'tree.webp');await fs.copyFile(ROOT+'網頁/分享圖.png',OUT+'share.png');
await fs.writeFile(OUT+'index.html',(await fs.readFile(ROOT+'網頁/index.html','utf8')).replace('<html lang','<html data-public="1" lang').replace(/<!--本機-->[\s\S]*?<!--\/本機-->/g,'').replace('content="./share.png"',`content="${SITE==='/'?'./':SITE}share.png"`));
// 只提供本賽季、本賽季專家模式和標準聯盟
const slug=l=>'prices-'+l.replace(/[^\w]/g,'_'),ok=[];
const lg=await keep('leagues',async()=>{const a=await fetchLeagues();return {list:[...new Set([...a.slice(0,2),...a.filter(x=>x==='Standard')])]}});
for(const l of lg?.list||[]) if(await keep(slug(l),async()=>{const d=await fetchPrices(l);d.items.forEach(x=>delete x.data);return d})) ok.push(l);
if(!ok.length){console.error('沒有任何行情，停止發布，網站保留上一版。');process.exit(1)}
await save('data/leagues.json',{...lg,list:ok});
// 討論只放標題與連結，不轉載內文
if(!await keep('feed',async()=>{const d=await fetchFeed();d.posts.forEach(p=>delete p.brief);return d})) await save('data/feed.json',{time:0,posts:[],failed:['討論來源']});
// 檔案網址加上內容編號：內容一改網址就變，看過舊版的人也會馬上拿到新版
const {createHash}=await import('node:crypto'),CODE=['app.js','engine.js','qa.js','tree.js','plan.js','ocr.js'],PART=['style.css','tree.webp','mods.json','names.json','builds.json','info.json','tree.json','heat.json',...CODE];
const h=createHash('sha256');for(const f of PART) h.update(await fs.readFile(OUT+f));const ver=h.digest('hex').slice(0,10);
for(const f of ['index.html',...CODE]){let t=await fs.readFile(OUT+f,'utf8');for(const x of PART) t=t.replaceAll(`'./${x}'`,`'./${x}?v=${ver}'`).replaceAll(`"./${x}"`,`"./${x}?v=${ver}"`);await fs.writeFile(OUT+f,t)}
console.log('公開版已產生，版本',ver);
