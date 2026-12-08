require('dotenv').config({quiet:true});
const fs=require('fs'),axios=require('axios'),{parse}=require('csv-parse/sync');
const dir='dist/delivery-repair-20261124';fs.mkdirSync(dir,{recursive:true});
const save=(n,d)=>fs.writeFileSync(`${dir}/${n}.json`,JSON.stringify(d,null,2));
(async()=>{
 const body=new URLSearchParams({grant_type:'client_credentials',scope:process.env.INPOST_SCOPE,client_id:process.env.CLIENT_ID,client_secret:process.env.CLIENT_SECRET});
 const auth=await axios.post(process.env.INPOST_TOKEN_URL,body.toString(),{timeout:60000});
 const api=axios.create({baseURL:process.env.INPOST_BUY_API_BASE.replace(/\/$/,'')+'/v1/organizations/'+encodeURIComponent(process.env.ORGANIZATION_ID),headers:{Authorization:'Bearer '+auth.data.access_token,'Accept-Language':'pl'},timeout:60000});

 const before=JSON.parse(fs.readFileSync(dir+'/before.json','utf8'));const hints=JSON.parse(fs.readFileSync(dir+'/hints.json','utf8'));const dimension=hints['3522930004035'].data[0].product.dimension;
 const results=[];
 for(const ean of ['5904960017458','5907636934073','3264680024771','3264680024757']){
 const matches=before.filter(x=>x.offer.product.ean===ean&&x.offer.status==='PENDING');if(matches.length!==1)throw new Error('Ambiguous canonical offer '+ean);
 const r={ean,offerId:matches[0].offer.id,dimension};results.push(r);
 try{const {data:current}=await api.get('/offers/'+r.offerId);r.before=current;const o=current.offer;if(o.product.ean!==ean)throw new Error('EAN changed');
 r.patch={product:{...o.product,dimension}};save('results',results);
 const {data}=await api.patch('/offers/'+o.id,r.patch,{headers:{'Content-Type':'application/merge-patch+json'}});r.patchResponse=data;
 }catch(e){r.error=e.response?.data||e.message;}save('results',results);
 }
 await new Promise(r=>setTimeout(r,10000));
 for(const r of results){const {data}=await api.get('/offers/'+r.offerId);r.after=data;console.log(JSON.stringify({ean:r.ean,status:data.offer.status,stock:data.offer.stock,dimension:data.offer.product.dimension,metadata:data.metadata,error:r.error}));}save('results',results);
})().catch(e=>{console.error(e.response?.data||e.message);process.exitCode=1;});