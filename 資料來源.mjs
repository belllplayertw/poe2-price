// 抓公開行情與討論；本機版和公開版共用。不使用任何 AI。
import fs from 'node:fs/promises';
const UA='poe2-local-tool/1.0';
export const NINJA='https://poe.ninja/poe2/api';
export const UNIQUE=['UniqueWeapons','UniqueArmours','UniqueAccessories','UniqueFlasks','UniqueJewels','UniqueCharms','UniqueSanctumRelics','UniqueTablets'];
const EXCHANGE=['Currency','Fragments','Abyss','UncutGems','LineageSupportGems','Essences','SoulCores','Idols','Runes','Ritual','Expedition','Delirium','Breach','Verisium'];
const names=JSON.parse(await fs.readFile(new URL('./資料/名稱對照.json',import.meta.url),'utf8'));
const norm=s=>s.toLowerCase().replaceAll('ö','o').replace(/[^a-z0-9]/g,'');

export async function get(url){
  const r=await fetch(url,{headers:{'User-Agent':UA},signal:AbortSignal.timeout(40000)});
  if(!r.ok) throw new Error(`${new URL(url).host} 回應 ${r.status}`);
  return r;
}
export async function pool(jobs,size=4){
  const out=[];let i=0;
  await Promise.all(Array.from({length:size},async()=>{while(i<jobs.length){const k=i++;try{out[k]={ok:true,value:await jobs[k]()}}catch(e){out[k]={ok:false,error:e.message}}}}));
  return out;
}
export const fetchLeagues=async()=>(await (await get(`${NINJA}/data/index-state`)).json()).economyLeagues.filter(l=>!l.isPrivate).map(l=>l.name);
export async function fetchPrices(league){
  const q=encodeURIComponent(league);
  const jobs=[...UNIQUE.map(t=>[t,`${NINJA}/economy/stash/current/item/overview?league=${q}&type=${t}`]),...EXCHANGE.map(t=>[t,`${NINJA}/economy/exchange/current/overview?league=${q}&type=${t}`])];
  const res=await pool(jobs.map(([,u])=>async()=>(await get(u)).json()));
  const items=[],failed=[];let rates;
  res.forEach((r,i)=>{
    const type=jobs[i][0];
    if(!r.ok){failed.push(type);return}
    const d=r.value;if(d.core?.rates?.exalted&&(!rates||type==='Currency')) rates=d.core.rates;
    if(i<UNIQUE.length) for(const l of d.lines){
      const k=norm(l.name);
      items.push({kind:'unique',type,name:l.name,base:l.baseType,zh:names.uniqueZh[k]||'',baseZh:(names.uniqueBaseZh[k]&&/^Runemastered /.test(l.baseType)?'Runemastered ':'')+(names.uniqueBaseZh[k]||''),d:l.primaryValue,n:l.listingCount,corrupted:!!l.corrupted,change:l.sparkLine?.totalChange,data:l.sparkLine?.data});
    } else {
      const info=new Map((d.items||[]).map(x=>[x.id,x]));
      for(const l of d.lines){const x=info.get(l.id)||{};
        items.push({kind:'exchange',type,id:l.id,name:x.name||names.currency[l.id]?.en||l.id,zh:names.currency[l.id]?.tw||names.gems[norm(x.name||'')]?.zh||'',d:l.primaryValue,volume:l.volumePrimaryValue,change:l.sparkline?.totalChange,data:l.sparkline?.data});}
    }
  });
  if(!rates||!items.length) throw new Error('行情來源暫時沒有資料');
  return {league,rates,items,failed};
}

const ent={amp:'&',lt:'<',gt:'>',quot:'"',nbsp:' ','#39':"'"};
const text=s=>(s||'').replace(/<[^>]+>/g,' ').replace(/&(#x[\da-f]+|#\d+|\w+);/gi,(m,e)=>ent[e]??(/^#x/i.test(e)?String.fromCodePoint(parseInt(e.slice(2),16)):e[0]==='#'?String.fromCodePoint(+e.slice(1)):m)).replace(/\s+/g,' ').trim();
const feeds={
  '巴哈姆特':async()=>(await (await get('https://forum.gamer.com.tw/B.php?bsn=18966')).text()).split('<tr class="b-list__row').slice(1).filter(r=>!r.includes('b-list__row--sticky')).map(r=>{
    const sn=r.match(/snA=(\d+)/)?.[1],t=r.match(/b-list__main__title[^>]*>([\s\S]*?)<\/(?:p|a)>/)?.[1];
    if(!sn||!t) return null;
    return {title:text(t),brief:text(r.match(/b-list__brief">([\s\S]*?)<\/p>/)?.[1]),url:`https://forum.gamer.com.tw/C.php?bsn=18966&snA=${sn}`,when:text(r.match(/edittime">([\s\S]*?)<\/p>/)?.[1]),heat:`互動 ${r.match(/互動：([\d,]+)/)?.[1]??'0'}・人氣 ${r.match(/人氣：([\d,]+)/)?.[1]??'0'}`,cat:text(r.match(/data-gtm-type="子板">([^<]+)/)?.[1])};
  }).filter(Boolean),
  '批踢踢':async()=>{
    const one=async u=>{const h=await (await get(u)).text();return [h,h.split('r-list-sep')[0].split('<div class="r-ent">').slice(1).map(r=>{const a=r.match(/href="(\/bbs\/PathofExile\/M[^"]+)">([^<]+)/);return a&&{title:text(a[2]),url:'https://www.ptt.cc'+a[1],when:text(r.match(/class="date">([^<]+)/)?.[1]),heat:'推文 '+(text(r.match(/class="nrec">([\s\S]*?)<\/div>/)?.[1])||'0')}}).filter(Boolean).reverse()]};
    const [h,a]=await one('https://www.ptt.cc/bbs/PathofExile/index.html');
    const prev=h.match(/href="(\/bbs\/PathofExile\/index\d+\.html)">&lsaquo;/)?.[1];
    return [...a,...(prev?(await one('https://www.ptt.cc'+prev))[1]:[])];
  },
  '官方更新':async()=>(await (await get('https://store.steampowered.com/feeds/news/app/2694490')).text()).split('<item>').slice(1).map(r=>{const g=t=>text(r.match(new RegExp(`<${t}[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${t}>`))?.[1]),u=g('link'),d=new Date(g('pubDate'));return /^https:\/\/store\.steampowered\.com\//.test(u)&&{title:g('title'),url:u,when:isNaN(d)?'':d.toLocaleDateString('zh-TW'),heat:'Steam 官方公告'}}).filter(Boolean).slice(0,15)
};
export async function fetchFeed(){
  const k=Object.keys(feeds),r=await pool(k.map(x=>feeds[x]),3);
  const failed=k.filter((_,i)=>!r[i].ok||!r[i].value.length);
  if(failed.length===k.length) throw new Error('所有討論來源都連不上');
  // 看板一、二代混用，依標題與摘要粗分
  const game=p=>{const t=p.title+' '+(p.brief||'');return /poe\s*2|二代|2代|黯道\s*2|征服者|\b1\.0\b|\b0\.\d/i.test(t)?'二代':/(^|[^\d.])3\.[12345]\d|poe\s*1|一代/i.test(t)?'一代':'未標明'};
  return {failed,posts:r.flatMap((x,i)=>x.ok?x.value.map(p=>({...p,source:k[i],game:k[i]==='官方更新'?'二代':game(p)})):[])};
}
