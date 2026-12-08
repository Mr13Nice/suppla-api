const fs=require('fs');
const path=require('path');
const vm=require('vm');
const {createRequire}=require('module');
const {parse}=require('csv-parse/sync');
const {getApi}=require('../offer-repair-20261204/audit.cjs');

function loadRules(filename,names){
  const filenameAbs=path.resolve(filename);
  const source=fs.readFileSync(filenameAbs,'utf8').replace(/^#![^\n]*\n/,'');
  const end=source.lastIndexOf('\nmain().catch(');
  if(end<0)throw new Error('Cannot isolate existing rules '+filename);
  const factory=vm.runInThisContext('(function(require,__dirname){'+source.slice(0,end)+'\nreturn {'+names.join(',')+'};\n})',{filename:filenameAbs});
  return factory(createRequire(filenameAbs),path.dirname(filenameAbs));
}
const generator=loadRules('csv-to-inpost-json.js',['resolveCategoryId','buildCategoryTreeIndex','getEan']);
const sender=loadRules('send-inpost-offers.js',['chooseCanonicalPatchMatch','buildValidationState','isTerminalOfferStatus']);
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const out='dist/category-retry-20261208';
function save(name,data){
  const file=out+'/'+name+'.json';
  fs.writeFileSync(file+'.tmp',JSON.stringify(data,null,2));
  fs.renameSync(file+'.tmp',file);
}
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const issues=state=>state.validationErrors.map(e=>e.validationCode);
const errorData=e=>({status:e.response?.status,body:e.response?.data??e.message});
async function get(api,url,params){
  for(let i=0;;i++){
    try{return (await api.get(url,{params})).data;}
    catch(e){if(i===3||!(e.response?.status===429||e.response?.status>=500))throw e;await pause((i+1)*2000);}
  }
}
async function run(){
 const targets=read('dist/category-hints-403-recheck-20261208.json').filter(r=>r.hintCategoryMatchesGenerated===false);
 if(targets.length!==88)throw new Error('Unexpected target count');
 const api=await getApi(), matches=new Map(targets.map(r=>[String(r.externalId),[]]));
 for(let offset=0;;offset+=100){
   const data=await get(api,'/offers',{limit:100,offset});
   const batch=Array.isArray(data)?data:data.data;
   for(const item of batch){
     const offer=item.offer||item,id=String(offer.externalId);
     if(matches.has(id))matches.get(id).push({offerId:offer.id,status:offer.status,externalId:id,rawOffer:offer});
   }
   if(batch.length<100||offset+batch.length>=data.page?.total||offset>=4900)break;
 }
 const source=new Map(parse(fs.readFileSync('suppla-oferta.csv'),{columns:true,bom:true,relax_column_count:true,skip_empty_lines:true}).map(r=>[r.Identyfikator,r]));
 const map=read('category-map.json'),overrides=read('category-overrides.json');
 const tree=generator.buildCategoryTreeIndex(['dist/category-tree.json','inpost-health-categories.txt','inpost.txt'].map(file=>{try{return read(file);}catch{return null;}}).filter(Boolean));
 const results=[];
 for(const t of targets){
   const id=String(t.externalId),r={externalId:id,ean:t.ean,name:t.name};
   results.push(r);
   try{
     const row=source.get(id);
     if(!row||generator.getEan(row)!==t.ean)throw new Error('CSV identity mismatch');
     const {selected}=sender.chooseCanonicalPatchMatch(matches.get(id));
     if(!selected){r.action=matches.get(id).length?'terminal-only':'missing';continue;}
     r.offerId=selected.offerId;
     const endpoint='/offers/'+r.offerId;
     const detail=await get(api,endpoint);
     if(String(detail.offer.externalId)!==id||detail.offer.product.ean!==t.ean)throw new Error('InPost identity mismatch');
     if(sender.isTerminalOfferStatus(detail.offer.status)){r.action='terminal-only';continue;}
     const state=sender.buildValidationState(detail);
     r.before=state;
     const hint=t.categories[0];
     const hints={[t.ean]:{categoryId:hint,source:'inpost-hint',ean:t.ean}};
     const decision=generator.resolveCategoryId(row,map,overrides,hints,tree);
     r.categoryDecision={categoryId:decision.categoryId,matchedBy:decision.matchedBy,hint};
     const category=state.referenceCategory?.categoryId||decision.categoryId;
     r.desiredCategory=category;
     if(!category){r.action='unresolved';continue;}
     if(category===state.categoryId){r.action='already-correct';r.after=state;continue;}
     r.action='patch-started';
     save('results',results);
     await api.patch(endpoint,{product:{categoryId:category}},{headers:{'Content-Type':'application/merge-patch+json'}});
     r.action='patched';
     await pause(900);
     r.after=sender.buildValidationState(await get(api,endpoint));
     const ref=r.after.referenceCategory?.categoryId;
     if(ref&&ref!==category&&ref!==r.after.categoryId){
       r.referenceRetry=ref;
       save('results',results);
       await api.patch(endpoint,{product:{categoryId:ref}},{headers:{'Content-Type':'application/merge-patch+json'}});
       await pause(900);
       r.after=sender.buildValidationState(await get(api,endpoint));
     }
     console.log(id,r.action,r.after.status,issues(r.after).join(','));
   }catch(e){r.error=errorData(e);console.log(id,'ERROR',JSON.stringify(r.error));}
   finally{save('results',results);}
   await pause(200);
 }
 console.log(results.reduce((m,r)=>(m[r.action||'error']=(m[r.action||'error']||0)+1,m),{}));
}
run().catch(e=>{console.error(errorData(e));process.exitCode=1;});

