const {getApi,save}=require('./audit.cjs');
const targets=require('./before.json');
const ids=new Set(['17256','1175','1181','5203','4227']);
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const err=e=>({status:e.response?.status,detail:e.response?.data??e.message});
(async()=>{
 const api=await getApi(),results=[];
 for(const target of targets.filter(({row})=>ids.has(row.E))){
   const {row,detail}=target;
   const path='/offers/'+row.A;
   const dimension={length:150,width:60,height:50};
   const weight=detail.offer.product.dimension?.weight;
   if(Number.isInteger(weight))dimension.weight=weight;
   const r={offerId:row.A,externalId:row.E,ean:row.D,name:row.B,dimension};
   results.push(r);
   try{
     r.before=(await api.get(path)).data;
     if(r.before.offer.externalId!==row.E||r.before.offer.product.ean!==row.D)throw new Error('Offer identity mismatch');
     r.patch=(await api.patch(path,{product:{dimension}},{headers:{'Content-Type':'application/merge-patch+json'}})).data;
     await sleep(1000);
     r.afterPatch=(await api.get(path)).data;
     if(r.afterPatch.offer.status==='PENDING'){
       try{r.reopen=(await api.post(path+'/reopen')).data;}catch(e){r.reopenError=err(e);}
     }
   }catch(e){r.error=err(e);}
   save('dimensions-150-60-50',results);
   await sleep(750);
 }
 for(let attempt=0;attempt<5;attempt++){
   await sleep(6000);
   let pending=false;
   for(const r of results){
     try{
       if(r.reopen?.commandId&&r.command?.status!=='SUCCESS')r.command=(await api.get('/offers/commands/'+r.reopen.commandId)).data;
       r.after=(await api.get('/offers/'+r.offerId)).data;
       pending ||= r.after.offer.status==='PENDING';
     }catch(e){r.checkError=err(e);pending=true;}
   }
   save('dimensions-150-60-50',results);
   if(!pending)break;
 }
 for(const r of results)console.log(JSON.stringify({id:r.externalId,status:r.after?.offer?.status,stock:r.after?.offer?.stock?.quantity,dimension:r.after?.offer?.product?.dimension,errors:r.after?.metadata?.validationErrors,patchError:r.error,reopenError:r.reopenError,checkError:r.checkError}));
})().catch(e=>{console.error(e.response?.status,e.code,e.message);process.exitCode=1;});
