// 天賦樹：資料來自官方公開匯出檔，在畫布上繪製
import {key} from './engine.js';
const SIZE=[34,54,78,46,60,34],PAD=600;
export function createTree(canvas,T,img,on){
  const cx=canvas.getContext('2d'),N=T.nodes,adj={};let view={x:0,y:0,k:.04},asc=null,cls=null,got=new Set(),hits=new Set(),hot=new Map(),hover=null,path=[],guide=null;
  for(const [a,b] of T.edges){(adj[a]??=[]).push(b);(adj[b]??=[]).push(a)}
  const starts=Object.keys(N).filter(k=>N[k].t===4);
  let R0,A0;const root=()=>R0,aroot=()=>A0; // 換職業時算一次就好
  // 連線與節點的座標、弧度先算好；節點另外分格，找滑鼠下的天賦只查附近幾格
  const EDGES=T.edges.filter(e=>N[e[0]].a===N[e[1]].a&&e.at(-1)!=='h').map(e=>{
    const [a,b,ox,oy]=e,A=N[a],B=N[b],o={a,b,A,B,x0:Math.min(A.x,B.x)-PAD,x1:Math.max(A.x,B.x)+PAD,y0:Math.min(A.y,B.y)-PAD,y1:Math.max(A.y,B.y)+PAD};
    if(typeof ox==='number'){o.ox=ox;o.oy=oy;o.r=Math.hypot(A.x-ox,A.y-oy);o.s=Math.atan2(A.y-oy,A.x-ox);o.t=Math.atan2(B.y-oy,B.x-ox);let d=o.t-o.s;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;o.ccw=d<0}return o});
  const eOf={};for(const e of EDGES){(eOf[e.a]??=[]).push(e);(eOf[e.b]??=[]).push(e)}
  const NODES=Object.entries(N),CELL=500,grid=new Map();for(const [k,n] of NODES){const g=Math.floor(n.x/CELL)+','+Math.floor(n.y/CELL);grid.get(g)?.push(k)||grid.set(g,[k])}
  const node=k=>{const o=T.overrides[(asc?.ov?.[k])??(cls?.ov?.[k])];return o?{...N[k],...o}:N[k]};
  const open=(k,G=got)=>{const n=N[k];if(n.a) return n.a===asc?.g;if(n.u) return (!n.u[0]||n.u[0]===asc?.g)&&n.u[1].every(q=>G.has(q));return true};
  const auto=k=>k===root()||k===aroot();
  const cost=()=>{let p=0,a=0;for(const k of got){if(auto(k)||N[k].f) continue;N[k].a?a++:p++}return [p,a]};
  // 從已點節點找最短路線
  function route(to){
    if(!open(to)||N[to].t===4||N[to].t===5) return [];const as=N[to].a,prev=new Map([[to,null]]),q=[to];
    while(q.length){const k=q.shift();if(got.has(k)){const r=[];let c=prev.get(k);while(c){r.push(c);c=prev.get(c)}return r}
      for(const j of adj[k]||[]) if(!prev.has(j)&&N[j].a===as&&(open(j))&&(N[j].t!==4||j===root())) {prev.set(j,k);q.push(j)}}
    return [];
  }
  function prune(){const keep=new Set([root(),aroot()].filter(Boolean)),q=[...keep];while(q.length) for(const j of adj[q.shift()]||[]) if(got.has(j)&&!keep.has(j)&&open(j)&&N[j].t!==4){keep.add(j);q.push(j)}got=keep}
  function toggle(k){
    if(auto(k)||N[k].t===4) return;
    if(got.has(k)){got.delete(k);prune()}
    else{const r=route(k);if(!r.length) return on.note('這個天賦沒有接在路線上，多半要靠塗油或特殊條件取得。');
      const extra=r.filter(j=>N[j].a&&!N[j].f).length;if(extra&&cost()[1]+extra>8) return on.note('昇華天賦最多 8 點。');
      for(const j of r){if(N[j].p) for(const s of [...got]) if(N[s].p===N[j].p) got.delete(s);got.add(j)}prune()}
    path=[];if(asc?.id==='Druid1') stale();on.change();draw();
  }
  let W=0,H=0,D=1,raf=0;const sx=x=>(x-view.x)*view.k+W/2,sy=y=>(y-view.y)*view.k+H/2;
  // 大小只跟外框走，並設上限，畫布不會反過來撐大版面
  function resize(){const b=canvas.parentElement,w=Math.min(b.clientWidth,4000),h=Math.min(b.clientHeight,3000);if(!w||!h) return;D=Math.min(devicePixelRatio||1,2);W=w;H=h;const cw=Math.round(w*D),ch=Math.round(h*D);if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch;base=null}if(todo){const f=todo;todo=null;f()}draw()}
  let todo=null;const whenSized=f=>W?f():todo=f; // 還沒顯示時，先記住要看哪裡
  function draw(){if(raf) return;raf=1;requestAnimationFrame(()=>{raf=0;paint()})}
  // 底圖：整棵樹先畫在另一張畫布，拖曳縮放時只搬圖，停下來才重畫清楚
  const M=.35;let base=null,settle=0;const layer=document.createElement('canvas'),lx=layer.getContext('2d');
  const stale=()=>base=null;
  function trace(c,e,X,Y,k){if(e.r){c.moveTo(X(e.A.x),Y(e.A.y));c.arc(X(e.ox),Y(e.oy),e.r*k,e.s,e.t,e.ccw)}else{c.moveTo(X(e.A.x),Y(e.A.y));c.lineTo(X(e.B.x),Y(e.B.y))}}
  function render(){
    const k=view.k,w=W*(1+2*M),h=H*(1+2*M),dim=!!guide,G=guide?.on||got,lw=Math.round(w*D),lh=Math.round(h*D);if(layer.width!==lw||layer.height!==lh){layer.width=lw;layer.height=lh}
    const X=x=>(x-view.x)*k+w/2,Y=y=>(y-view.y)*k+h/2,x0=view.x-w/2/k,x1=view.x+w/2/k,y0=view.y-h/2/k,y1=view.y+h/2/k;
    lx.setTransform(D,0,0,D,0,0);lx.fillStyle='#101214';lx.fillRect(0,0,w,h);
    lx.strokeStyle=dim?'#24282d':'#474d55';lx.lineWidth=Math.max(.8,9*k);lx.beginPath();let c=0;
    for(const e of EDGES){if(e.x1<x0||e.x0>x1||e.y1<y0||e.y0>y1||!open(e.a,G)||!open(e.b,G)) continue;trace(lx,e,X,Y,k);if(++c%400===0){lx.stroke();lx.beginPath()}}lx.stroke();
    // 同樣式的節點一次畫完
    const B=[[],[],[],[],[],[]];for(const [id,n] of NODES) if(n.x>x0-90&&n.x<x1+90&&n.y>y0-90&&n.y<y1+90&&open(id,G)) B[n.t].push([id,n]);
    B.forEach((L,t)=>{if(!L.length) return;const R=Math.max(SIZE[t]*k,t===2?3:t===1?2:1.1);lx.globalAlpha=dim&&t<4?.28:1;lx.beginPath();for(const [,n] of L){const x=X(n.x),y=Y(n.y);lx.moveTo(x+R,y);lx.arc(x,y,R,0,7)}lx.fillStyle=t===4?'#2a2e33':'#23272c';lx.fill();
      if(R>6&&img.complete&&img.naturalWidth) for(const [id,n] of L){const i=node(id).i;if(i<0) continue;const f=T.frames[i],x=X(n.x),y=Y(n.y);lx.save();lx.beginPath();lx.arc(x,y,R,0,7);lx.clip();lx.globalAlpha=dim?.2:.62;lx.drawImage(img,f[0],f[1],f[2],f[3],x-R,y-R,R*2,R*2);lx.restore()}
      lx.lineWidth=Math.max(1,5*k);lx.strokeStyle=t===2?'#a58a5a':t===1?'#7d8691':'#4d545d';lx.beginPath();for(const [,n] of L){const x=X(n.x),y=Y(n.y);lx.moveTo(x+R,y);lx.arc(x,y,R,0,7)}lx.stroke();lx.globalAlpha=1});
    if(!dim){lx.fillStyle='#eceae4';lx.font=FONT;lx.textAlign='center';for(const t of [1,2]) for(const [id,n] of B[t]) if(t===2?k>.09:k>.2||n.a&&k>.16) lx.fillText(node(id).z,X(n.x),Y(n.y)+Math.max(SIZE[t]*k,3)+16)}
    base={x:view.x,y:view.y,k,w,h};
  }
  const FONT='13px "Microsoft JhengHei UI",sans-serif';
  // 目前底圖蓋不蓋得住畫面、是不是原本的比例
  const covers=()=>{const f=view.k/base.k,x=(base.x-view.x)*view.k+W/2,y=(base.y-view.y)*view.k+H/2,a=base.w*f/2,b=base.h*f/2;return x-a<=0&&x+a>=W&&y-b<=0&&y+b>=H&&f<2.5};
  function paint(){
    if(!W||!cls) return;if(!base||!covers()) render();
    else if(base.k!==view.k){clearTimeout(settle);settle=setTimeout(()=>{base=null;draw()},140)}
    const f=view.k/base.k,k=view.k,dim=!!guide,G=guide?.on||got,F=guide?.later||NONE;cx.setTransform(D,0,0,D,0,0);cx.fillStyle='#101214';cx.fillRect(0,0,W,H);
    cx.drawImage(layer,(base.x-view.x)*k+W/2-base.w*f/2,(base.y-view.y)*k+H/2-base.h*f/2,base.w*f,base.h*f);
    // 上層：只畫點到的路線、搜尋結果和滑鼠所在位置
    const P=new Set(path),lines=(ks,ok,color,width)=>{const seen=new Set();cx.beginPath();for(const id of ks) for(const e of eOf[id]||[]) if(!seen.has(e)&&ok(e)){seen.add(e);trace(cx,e,sx,sy,k)}cx.strokeStyle=color;cx.lineWidth=width;cx.stroke()};
    const has=id=>G.has(id)||F.has(id);
    if(F.size) lines(F,e=>has(e.a)&&has(e.b),'#77602f',Math.max(2.5,9*k));
    lines(G,e=>G.has(e.a)&&G.has(e.b),'#f0c566',Math.max(dim?3.5:2,16*k));
    if(P.size) lines(P,e=>(P.has(e.a)||G.has(e.a))&&(P.has(e.b)||G.has(e.b))&&!(G.has(e.a)&&G.has(e.b)),'#8fc7e8',Math.max(2,16*k));
    const dot=(id,fill,stroke,alpha)=>{const n0=N[id],x=sx(n0.x),y=sy(n0.y);if(x<-60||y<-60||x>W+60||y>H+60) return;const n=node(id),big=n.t===1||n.t===2||n.t===3,R=Math.max(SIZE[n.t]*k,dim?(big?7:3):big?2.5:1.1);
      cx.beginPath();cx.arc(x,y,R,0,7);cx.fillStyle=n.t===4?'#d9a441':fill;cx.fill();
      if(R>6&&n.i>=0&&img.complete&&img.naturalWidth){const f=T.frames[n.i];cx.save();cx.clip();cx.globalAlpha=alpha;cx.drawImage(img,f[0],f[1],f[2],f[3],x-R,y-R,R*2,R*2);cx.restore();cx.beginPath();cx.arc(x,y,R,0,7)}
      cx.lineWidth=Math.max(1,5*k);cx.strokeStyle=stroke;cx.stroke()};
    for(const id of F) dot(id,'#23272c','#8d7238',.8);for(const id of P) if(!G.has(id)) dot(id,'#23272c','#8fc7e8',.62);for(const id of G) if(N[id]) dot(id,'#6b5120','#f0c566',1);
    const ring=(ids,add,width,color)=>{cx.beginPath();for(const id of ids){const n=N[id],x=sx(n.x),y=sy(n.y),R=Math.max(SIZE[n.t]*k,2)+add;if(x<-90||y<-90||x>W+90||y>H+90) continue;cx.moveTo(x+R,y);cx.arc(x,y,R,0,7)}cx.lineWidth=width;cx.strokeStyle=color;cx.stroke()};
    if(!dim) ring([...hot.keys()].filter(id=>open(id)),4,2.5,'#6fc58a');if(hits.size) ring(hits,7,3,'#ef8b72');if(hover) ring([hover],3,2,'#fff');
    if(dim) marks(W,H);
  }
  const NONE=new Set(),widths=new Map(),widthOf=z=>{let v=widths.get(z);if(v===undefined) widths.set(z,v=cx.measureText(z).width);return v};
  // 點法模式：依順序標號碼，放得下才寫名稱，避免疊字
  function marks(w,h){
    const used=[],hit=b=>used.some(u=>b[0]<u[2]&&b[2]>u[0]&&b[1]<u[3]&&b[3]>u[1]),M=[...guide.nums].map(([k,i])=>[k,i,sx(N[k].x),sy(N[k].y)]).filter(([, ,x,y])=>x>-30&&y>-30&&x<w+30&&y<h+30);
    cx.textAlign='center';cx.textBaseline='middle';
    const s=root()&&N[root()];if(s){const x=sx(s.x),y=sy(s.y);used.push([x-24,y-12,x+24,y+12]);cx.fillStyle='#e9e6de';cx.beginPath();cx.roundRect(x-22,y-11,44,22,11);cx.fill();cx.fillStyle='#17191c';cx.font='bold 13px "Microsoft JhengHei UI",sans-serif';cx.fillText('起點',x,y+1)}
    for(const [, ,x,y] of M) used.push([x-10,y-10,x+10,y+10]);
    for(const [k,i,x,y] of M){const g=guide.on.has(k),z=node(k).z;
      cx.beginPath();cx.arc(x,y,10,0,7);cx.fillStyle=g?'#f0c566':'#4a3f27';cx.fill();cx.lineWidth=k===hover?3:1;cx.strokeStyle=k===hover?'#fff':'#17191c';cx.stroke();
      cx.fillStyle=g?'#17191c':'#d8c9a0';cx.font='bold 12px "Microsoft JhengHei UI",sans-serif';cx.fillText(i,x,y+1);
      cx.font='13px "Microsoft JhengHei UI",sans-serif';const tw=widthOf(z);
      for(const [tx,ty] of [[x+14+tw/2,y],[x-14-tw/2,y],[x,y+20],[x,y-20]]){const b=[tx-tw/2-2,ty-8,tx+tw/2+2,ty+8];if(k!==hover&&(hit(b)||b[0]<0||b[2]>w)) continue;used.push(b);cx.lineWidth=3;cx.strokeStyle='#101214';cx.strokeText(z,tx,ty+1);cx.fillStyle=g?'#f3efe5':'#a89f8b';cx.fillText(z,tx,ty+1);break}}
    cx.textBaseline='alphabetic';
  }
  function at(px,py){
    const wx=(px-W/2)/view.k+view.x,wy=(py-H/2)/view.k+view.y,m=Math.max(78,7/view.k)+3/view.k;let b=null,bd=1e9;
    for(let gx=Math.floor((wx-m)/CELL);gx<=Math.floor((wx+m)/CELL);gx++) for(let gy=Math.floor((wy-m)/CELL);gy<=Math.floor((wy+m)/CELL);gy++) for(const k of grid.get(gx+','+gy)||[]){
      const n=N[k];if(n.t===4) continue;const d=Math.hypot(n.x-wx,n.y-wy)*view.k,R=Math.max(SIZE[n.t]*view.k,7)+3;if(d<R&&d<bd&&open(k,guide?.on||got)){bd=d;b=k}}
    return b}
  function zoom(f,px=W/2,py=H/2){const k=Math.min(.6,Math.max(.015,view.k*f)),wx=(px-W/2)/view.k+view.x,wy=(py-H/2)/view.k+view.y;view={k,x:wx-(px-W/2)/k,y:wy-(py-H/2)/k};draw()}
  const ptr=new Map();let moved=0,pinch=0;const pos=e=>[e.offsetX,e.offsetY];
  canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0015),...pos(e))},{passive:false});
  canvas.addEventListener('pointerdown',e=>{try{canvas.setPointerCapture(e.pointerId)}catch{}ptr.set(e.pointerId,pos(e));moved=0;pinch=0});
  canvas.addEventListener('pointermove',e=>{const p=pos(e),o=ptr.get(e.pointerId);
    if(o){if(ptr.size===1){moved+=Math.hypot(p[0]-o[0],p[1]-o[1]);if(moved>4){view.x-=(p[0]-o[0])/view.k;view.y-=(p[1]-o[1])/view.k;draw()}}ptr.set(e.pointerId,p);if(ptr.size===2){const [a,b]=[...ptr.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch) zoom(d/pinch,(a[0]+b[0])/2,(a[1]+b[1])/2);pinch=d;moved=99}if(moved>4) return}
    last=p;if(!aim){aim=1;requestAnimationFrame(()=>{aim=0;point(last)})}});
  let aim=0,last;
  const point=p=>{if(ptr.size&&moved>4) return;const k=at(...p);if(k!==hover){hover=k;path=k&&!guide&&!got.has(k)?route(k):[];on.hover(k&&node(k),k,path.filter(j=>!N[j].f).length,hot.get(k));draw()}};
  canvas.addEventListener('pointerleave',()=>{if(hover&&!ptr.size){hover=null;path=[];draw()}});
  const up=e=>{const was=ptr.delete(e.pointerId);if(was&&moved<=4&&e.type==='pointerup'){const k=at(...pos(e));if(k){hover=k;on.hover(node(k),k,guide||got.has(k)?0:route(k).length,hot.get(k));guide?draw():toggle(k)}}};
  canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);
  new ResizeObserver(resize).observe(canvas.parentElement);img.addEventListener('load',()=>{stale();draw()});
  const focus=(k,z=.14)=>{const n=N[k];if(n){view={x:n.x,y:n.y,k:z};draw()}};
  const fit=(ks,pad=90)=>{const a=ks.map(k=>N[k]).filter(Boolean);if(!a.length) return;const xs=a.map(n=>n.x),ys=a.map(n=>n.y),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);view={x:(x0+x1)/2,y:(y0+y1)/2,k:Math.max(.015,Math.min((W-pad)/(x1-x0+1),(H-pad)/(y1-y0+1),.35))};draw()};
  const api={node,
    // 顯示點法：order 是順序，count 是目前點數，nums 是「天賦→步驟號碼」
    guide(g){if(!g){if(guide) stale();guide=null;return draw()}if(!guide) stale();const on=new Set([root(),aroot(),...g.asc].filter(Boolean)),later=new Set();let c=0;for(const k of g.order){if(!N[k].f) c++;(c<=g.count?on:later).add(k)}guide={on,later,nums:g.nums};path=[];draw()},
    fit(ks){whenSized(()=>fit([root(),...ks].filter(Boolean),W<500?60:130))},hover(k){hover=k;draw()},
    load(ks){stale();got=new Set([root(),aroot(),...ks.filter(k=>N[k])].filter(Boolean));prune();on.change();draw()},
    set(c,a,saved=[]){cls=c;asc=a;R0=starts.find(k=>N[k].c.includes(c.i));A0=NODES.find(([,n])=>n.t===5&&n.a===a?.g)?.[0];stale();got=new Set([root(),aroot()].filter(Boolean));for(const k of saved) if(N[k]) got.add(k);prune();hover=null;path=[];on.change();api.home()},
    home(){whenSized(()=>{const n=N[root()],m=W<500?1.5:2.2;view={x:n.x*m,y:n.y*m,k:.075};draw()})},all(){view={x:0,y:0,k:Math.min(W,H)/42000};draw()},
    asc(){const a=Object.values(N).filter(n=>n.a===asc?.g);if(!a.length) return;const xs=a.map(n=>n.x),ys=a.map(n=>n.y),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);view={x:(x0+x1)/2,y:(y0+y1)/2,k:Math.min(W/(x1-x0+400),H/(y1-y0+400),.5)};draw()},
    zoom,focus,draw,cost,size:()=>[W,H,canvas.width,canvas.height],
    hot(m){hot=m;draw()},
    // 依使用率由高到低帶入昇華天賦，最多 8 點
    applyAsc(){stale();const c=[...hot].filter(([k])=>N[k].a===asc?.g).sort((a,b)=>b[1]-a[1]);for(const [k,p] of c){if(p<40||got.has(k)) continue;const r=route(k),e=r.filter(j=>!N[j].f).length;if(r.length&&cost()[1]+e<=8) for(const j of r) got.add(j)}prune();on.change();api.asc()},
    clear(){stale();got=new Set([root(),aroot()].filter(Boolean));path=[];on.change();draw()},
    saved:()=>[...got].filter(k=>!auto(k)),
    search(q){q=key(q);hits=new Set(q.length>1?Object.keys(N).filter(k=>{const n=node(k);return open(k)&&n.t<4&&(key(n.z).includes(q)||key(n.e).includes(q)||key(n.s.join('')).includes(q))}):[]);draw();return [...hits].sort((a,b)=>N[b].t%3-N[a].t%3).map(k=>[k,node(k)])},
    // 相同效果的數字相加
    totals(ks=got){const m=new Map();for(const k of ks) if(N[k]&&N[k].t<4) for(const s of node(k).s){const n=s.match(/\d+(?:\.\d+)?/g);if(n?.length===1){const t=s.replace(n[0],'#');m.set(t,(m.get(t)||0)+Number(n[0]))}else m.set(s,null)}return [...m].map(([t,v])=>v==null?t:t.replace('#',Math.round(v*100)/100))}
  };return api;
}
