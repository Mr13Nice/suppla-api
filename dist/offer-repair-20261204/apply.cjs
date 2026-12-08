const {getApi,save}=require('./audit.cjs');
const evidence=require('./evidence.json');
const targets=require('./before.json');
const reference=require('./reference.json')[0].offer;
const pause=(ms)=>new Promise(resolve=>setTimeout(resolve,ms));
const responseError=(error)=>({status:error.response?.status,detail:error.response?.data??error.message});
const category='7f096eb5-a9ae-5653-830f-e3e53d38f8df';
const deliveryIds=new Set(['17256','1175','1181','5203','4227']);
const getErrorCodes=(detail)=>(detail.metadata?.validationErrors||[]).map(x=>x.validationCode);
async function run(){
 const api=await getApi(), results=[];
 if(reference.status!=='PUBLISHED'||reference.product.ean!=='5903031280944'||Object.keys(reference.product.dimension).length) throw new Error('Reference changed');
 for(const {row} of targets.filter(({row})=>deliveryIds.has(row.E)||['15149','3289'].includes(row.E))){
   const id=row.A,path='/offers/'+id;
   const result={id,externalId:row.E,name:row.B,ean:row.D};
   results.push(result);
   try {
     const before=(await api.get(path)).data;
     if(before.offer.externalId!==row.E||(row.D&&before.offer.product.ean!==row.D)) throw new Error('Offer identity mismatch');
     const expected=deliveryIds.has(row.E)?'DELIVERY_METHOD_NOT_VALID':row.E==='15149'?'CATEGORY_INCORRECT':'PRODUCT_IDENTIFICATION_NOT_CORRECT';
     if(!getErrorCodes(before).includes(expected)){ result.after=before; continue; }
     let product;
     if(deliveryIds.has(row.E)) {
       const fields=Object.keys(before.offer.product.dimension||{});
       product={dimension:fields.length?Object.fromEntries(fields.map(key=>[key,null])):{}};
     } else if(row.E==='15149'){
       product={categoryId:category};
     } else {
       const hint=evidence['3337875597227'].data[0].product;
       product={ean:hint.ean,categoryId:hint.categoryId};
     }
     result.patch={product};
     try {result.patchResponse=(await api.patch(path,result.patch,{headers:{'Content-Type':'application/merge-patch+json'}})).data;}
     catch(error){result.patchError=responseError(error);}
     await pause(1200);
     result.afterPatch=(await api.get(path)).data;
     if(deliveryIds.has(row.E)&&Object.keys(result.afterPatch.offer.product.dimension||{}).length){
       result.secondPatch={product:{dimension:null}};
       try {result.secondPatchResponse=(await api.patch(path,result.secondPatch,{headers:{'Content-Type':'application/merge-patch+json'}})).data;}
       catch(error){result.secondPatchError=responseError(error);}
       await pause(1200);
       result.afterPatch=(await api.get(path)).data;
     }
     if(result.afterPatch.offer.status==='PENDING'&&
        (!getErrorCodes(result.afterPatch).length||deliveryIds.has(row.E))){
       try {result.reopen=(await api.post(path+'/reopen')).data;}
       catch(error){result.reopenError=responseError(error);}
     }
   } catch(error){result.error=responseError(error);}
   finally {save('applied',results);}
   await pause(700);
 }
 await pause(10000);
 for(const result of results){
   try {
     if(result.reopen?.commandId) result.command=(await api.get('/offers/commands/'+result.reopen.commandId)).data;
     result.after=(await api.get('/offers/'+result.id)).data;
   }catch(error){result.checkError=responseError(error);}
   save('applied',results);
   console.log(JSON.stringify({id:result.externalId,status:result.after?.offer?.status,stock:result.after?.offer?.stock?.quantity,dimension:result.after?.offer?.product?.dimension,errors:result.after?.metadata?.validationErrors,patchError:result.patchError,secondPatchError:result.secondPatchError,reopenError:result.reopenError,checkError:result.checkError}));
   await pause(500);
 }
}
run().catch(error=>{console.error(error.response?.status,error.code,error.message);process.exitCode=1;});
