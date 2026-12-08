require('dotenv').config({quiet:true});
const fs=require('fs'),axios=require('axios'),{parse}=require('csv-parse/sync');
const dir='dist/stock-5902020661757-20261123';fs.mkdirSync(dir,{recursive:true});
const save=(n,d)=>fs.writeFileSync(`${dir}/${n}.json`,JSON.stringify(d,null,2));
(async()=>{
 const body=new URLSearchParams({grant_type:'client_credentials',scope:process.env.INPOST_SCOPE,client_id:process.env.CLIENT_ID,client_secret:process.env.CLIENT_SECRET});
 const auth=await axios.post(process.env.INPOST_TOKEN_URL,body.toString(),{timeout:60000});
 const api=axios.create({baseURL:process.env.INPOST_BUY_API_BASE.replace(/\/$/,'')+'/v1/organizations/'+encodeURIComponent(process.env.ORGANIZATION_ID),headers:{Authorization:'Bearer '+auth.data.access_token,'Accept-Language':'pl'},timeout:60000});
 const items=[];let total;
 for(let offset=0;;offset+=100){const {data}=await api.get('/offers',{params:{limit:100,offset}});const batch=Array.isArray(data)?data:data.data;if(!Array.isArray(batch))throw new Error('Unknown list format');items.push(...batch);total=data.page?.total;if(!batch.length || (total!=null&&items.length>=total))break;}

 const matches=items.map(x=>x.offer||x).filter(o=>String(o.product?.sku)==='5902020661757');
 save('matches',matches);console.log(JSON.stringify(matches.map(o=>({id:o.id,status:o.status,name:o.product?.name,stock:o.stock}))));
 const active=matches.filter(o=>!['REJECTED','CLOSED','DELETED','ARCHIVED','REMOVED','ENDED'].includes(o.status));
 if(active.length!==1)throw new Error('Expected exactly one active SKU match; found '+active.length);
 const {data:before}=await api.get('/offers/'+active[0].id);const o=before.offer||before;
 if(String(o.product?.sku)!=='5902020661757')throw new Error('SKU mismatch');
 const report={checkedAt:new Date().toISOString(),before};save('result',report);
 if(o.stock.quantity!==3){
 if(o.stock.quantity!==43)throw new Error('Unexpected current stock '+o.stock.quantity);
 const {data}=await api.patch('/offers/'+o.id,{stock:{quantity:3,unit:o.stock.unit||'UNIT'}},{headers:{'Content-Type':'application/merge-patch+json'}});report.response=data;save('result',report);
 }
 const {data:after}=await api.get('/offers/'+o.id);report.after=after;save('result',report);
 console.log(JSON.stringify({id:o.id,sku:o.product.sku,name:o.product.name,before:o.stock,after:(after.offer||after).stock,status:(after.offer||after).status}));
 if((after.offer||after).stock.quantity!==3)throw new Error('Stock verification failed');
})().catch(e=>{console.error(e.response?.data||e.message||e.code);process.exitCode=1;});
