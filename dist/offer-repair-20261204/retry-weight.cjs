const fs=require('fs');
const {parse}=require('csv-parse/sync');
const {getApi,save}=require('./audit.cjs');
const targets=require('./dimensions-150-60-50.json');
const setOnly=false;
const expected=new Map(setOnly?[['17256',650]]:[['1175',80],['1181',110],['5203',51],['4227',80],['17256',650]]);
const reportName='weight-retry-final';
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const failure=e=>({status:e.response?.status,detail:e.response?.data??e.message});
(async()=>{
 const csv=parse(fs.readFileSync('suppla-oferta.csv'),{relax_column_count:true,bom:true});
 if(csv[0][19]!=='Waga (kg)')throw new Error('Unexpected CSV header');
 const api=await getApi(),results=[];
 for(const t of targets.filter(t=>expected.has(t.externalId))){
   const matches=csv.filter(row=>row[0]===t.externalId&&row.slice(2,4).includes(t.ean));
   const weight=Math.round(Number(matches[0]?.[19])*1000);
   if(matches.length!==1||weight!==expected.get(t.externalId))throw new Error('Unexpected CSV value '+t.externalId);
   const path='/offers/'+t.offerId;
   const r={offerId:t.offerId,externalId:t.externalId,ean:t.ean,weight};
   results.push(r);
   try{
     r.before=(await api.get(path)).data;
     if(r.before.offer.externalId!==t.externalId||r.before.offer.product.ean!==t.ean)throw new Error('Offer identity mismatch');
     const [length,width,height]=matches[0].slice(20,23).map(value=>Math.round(Number(value)*10));
     if(length!==150||width!==60||height!==50)throw new Error('Unexpected CSV dimensions');
     r.patch=(await api.patch(path,{product:{dimension:{length,width,height,weight}}},{headers:{'Content-Type':'application/merge-patch+json'}})).data;
     await pause(1200);
     r.afterPatch=(await api.get(path)).data;
     const before={length,width,height};
     const after=r.afterPatch.offer.product.dimension;
     if(after.weight!==weight||['width','height','length'].some(k=>before[k]!==after[k]))throw new Error('Saved dimensions differ from requested fields');
     if(r.afterPatch.offer.status==='PENDING'){
       try{r.reopen=(await api.post(path+'/reopen')).data;}catch(e){r.reopenError=failure(e);}
     }
   }catch(e){r.error=failure(e);}
   save(reportName,results);
   await pause(800);
 }
 for(let attempt=0;attempt<5;attempt++){
   await pause(6000);
   let pending=false;
   for(const r of results) {
     try{
       if(r.reopen?.commandId&&r.command?.status!=='SUCCESS')r.command=(await api.get('/offers/commands/'+r.reopen.commandId)).data;
       r.after=(await api.get('/offers/'+r.offerId)).data;
       pending ||= r.after.offer.status==='PENDING';
     }catch(e){r.checkError=failure(e);pending=true;}
   }
   save(reportName,results);
   if(!pending)break;
 }
 for(const r of results)console.log(JSON.stringify({id:r.externalId,status:r.after?.offer?.status,stock:r.after?.offer?.stock?.quantity,dimension:r.after?.offer?.product?.dimension,errors:r.after?.metadata?.validationErrors,command:r.command?.status,patchError:r.error,reopenError:r.reopenError,checkError:r.checkError}));
})().catch(e=>{console.error(e.response?.status,e.code,e.message);process.exitCode=1;});


