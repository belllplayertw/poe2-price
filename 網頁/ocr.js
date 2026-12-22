// 公開版的截圖辨識：在觀眾自己的瀏覽器裡執行，圖片不會上傳。第一次使用才下載辨識程式與中文字庫
const LIB='https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.esm.min.js';
let W,tell=()=>{};
export async function read(img,id,say){
  tell=say;
  W??=(async()=>{const m=await import(LIB),T=m.default||m;return T.createWorker(['chi_tra','eng'],1,{logger:p=>{if(/load/.test(p.status)) tell('第一次使用，正在下載中文辨識字庫…')}})})();
  let w;try{w=await W}catch{W=null;throw new Error('辨識程式下載失敗，請檢查網路，或改用 Ctrl+C 貼文字')}
  tell('辨識中…');await w.setParameters({tessedit_pageseg_mode:id==='skillText'?'11':'6',preserve_interword_spaces:'0'});
  const {data}=await w.recognize(img);
  return data.text.split('\n').map(s=>s.replace(/(?<=[\u3400-\u9fff：，。、（）％%])\s+|\s+(?=[\u3400-\u9fff：，。、（）％%])/g,'').trim()).map(percent).filter(Boolean);
}
// 「%」常被讀成 26、96、2%6、9 之類；這些詞綴本來就是百分比，數字超過合理範圍才校正
function percent(l){
  l=l.replace(/[次痰炎淡]焰/g,'火焰');
  if(/抗性/.test(l)&&!/最大|上限/.test(l)) l=l.replace(/^(\D{0,4})(\d[\d%]*)/,(m,a,n)=>{const d=n.replace(/%.*$/,'');return a+(Number(d)>75||/%./.test(n)?n.replace(/%/g,'').slice(0,2):d)+'%'});
  return l.replace(/((?:增加|減少|提高|降低))(\d{2,3})(?:2%6|%6|26|96|2%)(?=[^\d%])/,'$1$2%');
}
