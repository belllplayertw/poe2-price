// 由「每個天賦有多少玩家點」推出一條連得起來的完整點法。純計算，不連網。
// 順序是依使用率與距離推算，不是玩家實際升級的紀錄。
export function makePlan(T,cls,asc,heat,limit=123){
  const N=T.nodes,adj={},P={};for(const [a,b] of T.edges){(adj[a]??=[]).push(b);(adj[b]??=[]).push(a)}
  const inv={};for(const o of [cls.ov,asc.ov]) for(const a in o||{}) inv[o[a]]=a;
  for(const k in heat){const b=inv[k]||k;if(N[b]) P[b]=Math.max(P[b]||0,heat[k])}
  const root=Object.keys(N).find(k=>N[k].t===4&&N[k].c.includes(cls.i)),aroot=Object.keys(N).find(k=>N[k].t===5&&N[k].a===asc.g);
  const p=k=>P[k]||0;
  function grow(start,ok,max,min){
    const got=new Set([start]),steps=[];let used=0;const cost=k=>N[k].f?0:1;
    while(used<max){
      // 從已點範圍往外找，越多人點的路越優先
      const D=new Map([...got].map(k=>[k,0])),prev=new Map(),Q=[...got].map(k=>[0,k]);
      while(Q.length){let m=0;for(let i=1;i<Q.length;i++) if(Q[i][0]<Q[m][0]) m=i;const [d,k]=Q[m];Q[m]=Q[Q.length-1];Q.pop();if(d>D.get(k)) continue;
        for(const j of adj[k]||[]){if(!ok(j)||got.has(j)||p(j)<8) continue;const e=d+1+4*(1-p(j)/100);if(e<(D.get(j)??1e9)){D.set(j,e);prev.set(j,k);Q.push([e,j])}}}
      let best=null,bs=-1e9;
      for(const k of prev.keys()){
        const n=N[k];if(!(n.t===1||n.t===2||n.t===3||n.p)||p(k)<min) continue;
        if(n.p&&[...got].some(g=>N[g].p===n.p)) continue;
        const path=[];let c=k;while(!got.has(c)){path.unshift(c);c=prev.get(c)}
        const c2=path.reduce((s,x)=>s+cost(x),0);if(used+c2>max) continue;
        const avg=path.reduce((s,x)=>s+p(x),0)/path.length,score=(avg+p(k))/2-1.6*c2;
        if(avg>=min*.7&&score>bs){bs=score;best=path}
      }
      // 大家的選擇開始分散時，逐步放寬門檻，排到約 105 點為止
      if(!best){if(max>8&&used<105&&min>16){min-=4;continue}break}
      const nodes=[...best];for(const k of best) got.add(k);
      used+=best.reduce((s,x)=>s+cost(x),0);
      const k=best.at(-1);steps.push({k,nodes,pct:p(k),upto:used,also:best.slice(0,-1).filter(x=>N[x].t===1||N[x].t===2)});
    }
    // 主線排完後，把旁邊多數人也點的小天賦併進對應步驟
    for(const s of steps) for(let i=0;i<s.nodes.length;i++) for(const j of adj[s.nodes[i]]||[]) if(!got.has(j)&&ok(j)&&N[j].t===0&&!N[j].p&&p(j)>=50&&used+cost(j)<=max){got.add(j);s.nodes.push(j);used+=cost(j)}
    let c=0;for(const s of steps){c+=s.nodes.reduce((a,x)=>a+cost(x),0);s.upto=c}
    return {steps,used};
  }
  const main=root?grow(root,k=>!N[k].a&&!N[k].u&&N[k].t!==4,limit,30):{steps:[],used:0};
  const as=aroot?grow(aroot,k=>N[k].a===asc.g&&N[k].t!==5,8,15):{steps:[],used:0};
  return {main,asc:as,pct:P,order:main.steps.flatMap(s=>s.nodes),ascOrder:as.steps.flatMap(s=>s.nodes)};
}
