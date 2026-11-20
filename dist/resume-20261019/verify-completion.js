const fs=require('fs');
const axios=require('axios');
(async()=>{
 const report=JSON.parse(fs.readFileSync('dist/send-sync-report.json'));
 const rescue=JSON.parse(fs.readFileSync('dist/resume-20261019/rescue-send-sync-report.json'));
 const ids=new Set(rescue.results.map(x=>x.offerId).filter(Boolean));
 report.results.filter(x=>!x.ok && x.offerId).forEach(x=>ids.add(x.offerId));
 const last=JSON.parse(fs.readFileSync('dist/resume-20261019/remaining-send-sync-report.json')).results.filter(x=>x.action==='PATCH').slice(-3);
 last.forEach(x=>ids.add(x.offerId));
 const checks=[];
 for(const id of ids){
  let response;
  for(let attempt=0;attempt<5;attempt++){
   try { response=await axios.get('http://127.0.0.1:3000/api/inpost/offers/'+id,{timeout:30000});break; }
   catch(e){if(e.response?.status!==429||attempt===4)throw e;await new Promise(r=>setTimeout(r,5000*(attempt+1)));}
  }
  const {data}=response;
  const offer=data.data.offer, metadata=data.data.metadata;
  checks.push({offerId:id,externalId:offer.externalId,status:offer.status,categoryId:offer.product.categoryId,validationErrors:metadata?.validationErrors||[]});
  await new Promise(r=>setTimeout(r,800));
 }
 const offers=JSON.parse(fs.readFileSync('dist/inpost-offers.json'));
 const processed=new Set(report.results.map(x=>String(x.externalId)));
 const missing=offers.filter(x=>!processed.has(String(x.externalId))).map(x=>x.externalId);
 const failedIds=new Set(report.results.filter(x=>!x.ok).map(x=>x.offerId));
 const unresolved=checks.filter(x=>failedIds.has(x.offerId)&&x.validationErrors.length);
 const summary={date:'2026-10-19',workflowCompleted:missing.length===0,preparedOffers:offers.length,processedOffers:processed.size,missing,totals:report.totals,unresolvedCount:unresolved.length,unresolved,finalChecks:checks};
 fs.writeFileSync('dist/resume-20261019/completion-summary.json',JSON.stringify(summary,null,2));
 console.log(JSON.stringify({complete:summary.workflowCompleted,processed:processed.size,checks:checks.map(x=>({externalId:x.externalId,status:x.status,errors:x.validationErrors.map(e=>e.validationCode)}))}));
})().catch(e=>{console.error(e.message);process.exitCode=1});
