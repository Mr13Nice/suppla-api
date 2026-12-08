const fs=require('fs');
const {getApi,save}=require('./audit.cjs');
const rows=require('./before.json').map(x=>x.row);
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
(async()=>{
 const api=await getApi(),results=[];
 for(const row of rows){
   let detail;
   for(let i=0;i<3;i++){
     try{detail=(await api.get('/offers/'+row.A)).data;break;}
     catch(e){if(i===2||e.response?.status!==429)throw e;await sleep(2500);}
   }
   if(detail.offer.externalId!==row.E)throw new Error('Offer identity mismatch');
   results.push({externalId:row.E,name:row.B,offerId:row.A,status:detail.offer.status,ean:detail.offer.product.ean,stock:detail.offer.stock?.quantity,categoryId:detail.offer.product.categoryId,dimension:detail.offer.product.dimension,codes:detail.metadata?.validationErrors||[]});
   await sleep(350);
 }
 save('verification',results);
 const header=['ID wewnętrzne','Nazwa','EAN','ID oferty','Status InPost','Stan magazynowy','Długość (mm)','Szerokość (mm)','Wysokość (mm)','Waga (g)','ID kategorii','Kod błędu','Komunikat InPost'];
 const table=[header,...results.map(r=>[r.externalId,r.name,r.ean,r.offerId,r.status,r.stock,r.dimension?.length,r.dimension?.width,r.dimension?.height,r.dimension?.weight,r.categoryId,r.codes.map(e=>e.validationCode).join(' | '),r.codes.map(e=>e.validationMessage).join(' | ')])];
 const quote=value=>'"'+String(value??'').replaceAll('"','""')+'"';
 fs.writeFileSync('dist/offer-repair-20261204/raport.csv','\ufeff'+table.map(row=>row.map(quote).join(';')).join('\r\n')+'\r\n');
 console.log(results.map(r=>[r.externalId,r.status,r.stock,r.codes.map(e=>e.validationCode).join(',')]));
})().catch(e=>{console.error(e.response?.status,e.code,e.message);process.exitCode=1;});
