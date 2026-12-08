require('dotenv').config({quiet:true});
const fs=require('fs'),axios=require('axios'),{parse}=require('csv-parse/sync');
const dir='dist/retry-3701129800119-20261124';fs.mkdirSync(dir,{recursive:true});
const save=(n,d)=>fs.writeFileSync(`${dir}/${n}.json`,JSON.stringify(d,null,2));
(async()=>{
 const body=new URLSearchParams({grant_type:'client_credentials',scope:process.env.INPOST_SCOPE,client_id:process.env.CLIENT_ID,client_secret:process.env.CLIENT_SECRET});
 const auth=await axios.post(process.env.INPOST_TOKEN_URL,body.toString(),{timeout:60000});
 const api=axios.create({baseURL:process.env.INPOST_BUY_API_BASE.replace(/\/$/,'')+'/v1/organizations/'+encodeURIComponent(process.env.ORGANIZATION_ID),headers:{Authorization:'Bearer '+auth.data.access_token,'Accept-Language':'pl'},timeout:60000});
 const items=[];let total;
 for(let offset=0;;offset+=100){const {data}=await api.get('/offers',{params:{limit:100,offset}});const batch=Array.isArray(data)?data:data.data;if(!Array.isArray(batch))throw new Error('Unknown list format');items.push(...batch);total=data.page?.total;if(!batch.length || (total!=null&&items.length>=total))break;}

 const matches=items.map(x=>x.offer||x).filter(o=>o.externalId==='3794'||o.product?.ean==='3701129800119'||o.product?.sku==='3701129800119');save('matches',matches);
 const active=matches.filter(o=>!['CLOSED','DELETED','ARCHIVED','REMOVED','ENDED'].includes(o.status));if(active.length!==1)throw new Error('Ambiguous offer matches '+active.length);
 const {data:before}=await api.get('/offers/'+active[0].id);const o=before.offer||before;
 const report={checkedAt:new Date().toISOString(),before};save('result',report);
 report.patch={product:{...o.product,ean:'3701129800119',sku:'3701129800119'}};
 const {data:response}=await api.patch('/offers/'+o.id,report.patch,{headers:{'Content-Type':'application/merge-patch+json'}});report.response=response;save('result',report);
 await new Promise(r=>setTimeout(r,10000));
 const {data:after}=await api.get('/offers/'+o.id);report.after=after;save('result',report);
 console.log(JSON.stringify({id:o.id,name:o.product.name,status:after.offer.status,ean:after.offer.product.ean,stock:after.offer.stock,metadata:after.metadata}));
})().catch(e=>{console.error(e.response?.data||e.message||e.code);process.exitCode=1;});
