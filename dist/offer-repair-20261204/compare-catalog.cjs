const {getApi,save}=require('./audit.cjs');
const sample=require('./published-delivery-sample.json');
const ids=['3411','3401','4524','5283','5793','17306','17089','15519','15059','5286','5280','5222','16339','16356','5913'];
const pause=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const api=await getApi(),results=[];
 for(const detail of sample.filter(x=>ids.includes(String(x.offer.externalId)))){
  const o=detail.offer;
  let catalog;
  for(let i=0;i<4;i++){
   try{
    const h=(await api.get('/offers/hint',{params:{ean:o.product.ean}})).data;
    catalog=(h.data||[]).map(({product:p})=>({id:p.productId,name:p.name,ean:p.ean,categoryId:p.categoryId,dimension:p.dimension}));
    break;
   }catch(e){if(e.response?.status===429&&i<3){await pause(2500);continue;}catalog={status:e.response?.status};break;}
  }
  results.push({externalId:o.externalId,offerId:o.id,ean:o.product.ean,name:o.product.name,categoryId:o.product.categoryId,status:o.status,offerDimension:o.product.dimension,catalog});
  await pause(225);
 }
 save('published-catalog-comparison',results);
 console.log(JSON.stringify(results.map(x=>[x.externalId,x.ean,Array.isArray(x.catalog)?x.catalog.map(c=>c.dimension):x.catalog])));
})().catch(e=>{console.error(e.response?.status,e.code,e.message);process.exitCode=1;});
