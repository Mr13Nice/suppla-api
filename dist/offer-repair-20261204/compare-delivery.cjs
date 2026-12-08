const fs=require('fs');
const {getApi,save}=require('./audit.cjs');
const targets=require('./dimensions-150-60-50.json');
const {parse}=require('csv-parse/sync');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function get(api,path,params){
 for(let attempt=0;;attempt++){
  try{return (await api.get(path,{params})).data;}
  catch(e){if(e.response?.status!==429||attempt>=4)throw e;await sleep(2500*(attempt+1));}
 }
}
(async()=>{
 const api=await getApi(), list=[];
 for(let offset=0;;offset+=100){
  const res=await get(api,'/offers',{limit:100,offset});
  const batch=Array.isArray(res)?res:res.data;
  list.push(...batch.map(x=>x.offer||x));
  if(batch.length<100||offset+batch.length>=res.page?.total||offset>=4900)break;
 }
 const keys=['length','width','height'];
 const distance=d=>keys.every(k=>Number.isFinite(d?.[k]))?keys.reduce((sum,k)=>sum+Math.abs(d[k]-({length:150,width:60,height:50})[k]),0):Infinity;
 const published=list.filter(o=>o.status==='PUBLISHED');
 const rankedFromList=published.filter(o=>Number.isFinite(distance(o.product?.dimension))).sort((a,b)=>distance(a.product.dimension)-distance(b.product.dimension));
 const current=[];
 for(const t of targets)current.push(await get(api,'/offers/'+t.offerId));
 const catSet=new Set(current.map(x=>x.offer.product.categoryId));
 const sortedPublished=published.toSorted((a,b)=>Number(catSet.has(b.product?.categoryId))-Number(catSet.has(a.product?.categoryId)));
 const publishedDetails=[];
 for(const o of sortedPublished){
   publishedDetails.push(await get(api,'/offers/'+o.id));
   if(publishedDetails.length%50===0){save('published-delivery-sample',publishedDetails);console.log('Checked',publishedDetails.length,'of',published.length);}
   await sleep(175);
 }
 save('published-delivery-sample',publishedDetails);
 const ranked=publishedDetails.map(x=>x.offer).filter(o=>o.status==='PUBLISHED'&&Number.isFinite(distance(o.product?.dimension))).sort((a,b)=>distance(a.product.dimension)-distance(b.product.dimension));
 const catGroups={};
 for(const {offer:o} of current){
   const cat=o.product.categoryId;
   catGroups[cat]=publishedDetails.filter(x=>x.offer.product.categoryId===cat).slice(0,4).map(x=>x.offer.id);
 }
 const duplicates=list.filter(o=>current.some(({offer:t})=>o.id!==t.id&&(o.externalId===t.externalId||o.product?.ean===t.product.ean)));
 const ids=[...new Set([...ranked.slice(0,15).map(o=>o.id),...Object.values(catGroups).flat(),...duplicates.map(o=>o.id), ...publishedDetails.filter(x=>x.offer.product.ean==='5903031280944').map(x=>x.offer.id)])];
 const controls=[];
 for(const id of ids){controls.push(await get(api,'/offers/'+id));await sleep(275);}
 const hints={};
 for(const {offer:o} of current){
   const ean=o.product.ean;
   try{const h=await get(api,'/offers/hint',{ean});hints[ean]=(h.data||[]).map(({product:p})=>({id:p.productId,name:p.name,ean:p.ean,categoryId:p.categoryId,dimension:p.dimension}));}
   catch(e){hints[ean]={status:e.response?.status,detail:e.response?.data};}
 }
 const csv=parse(fs.readFileSync('suppla-oferta.csv'),{relax_column_count:true,bom:true});
 const h=csv.shift(), idsCsv=new Set([...current,...controls].map(x=>String(x.offer.externalId)));
 const source={};
 for(const row of csv.filter(r=>idsCsv.has(r[0])))source[row[0]]={rowType:row[1],dimension:row.slice(19,23),parcelClass:row[h.indexOf('Pola: woo_inpost_parcel_dimensions')],shippingClass:row[h.indexOf('Klasa wysy³kowa')]};
 save('delivery-comparison-final',{total:list.length,published:published.length,publishedWithThreeDimensions:ranked.length,exact:ranked.filter(o=>distance(o.product.dimension)===0).length,current,controls,catGroups,hints,source});
 console.log({total:list.length,published:published.length,publishedWithThreeDimensions:ranked.length,totalControls:controls.length});
})().catch(e=>{console.error(e.response?.status,e.code,e.message);process.exitCode=1;});

