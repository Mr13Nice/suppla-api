require('dotenv').config({quiet:true});
const fs=require('fs'),axios=require('axios'),{parse}=require('csv-parse/sync');
const dir='dist/delivery-repair-20261124';fs.mkdirSync(dir,{recursive:true});
const save=(n,d)=>fs.writeFileSync(`${dir}/${n}.json`,JSON.stringify(d,null,2));
(async()=>{
 const body=new URLSearchParams({grant_type:'client_credentials',scope:process.env.INPOST_SCOPE,client_id:process.env.CLIENT_ID,client_secret:process.env.CLIENT_SECRET});
 const auth=await axios.post(process.env.INPOST_TOKEN_URL,body.toString(),{timeout:60000});
 const api=axios.create({baseURL:process.env.INPOST_BUY_API_BASE.replace(/\/$/,'')+'/v1/organizations/'+encodeURIComponent(process.env.ORGANIZATION_ID),headers:{Authorization:'Bearer '+auth.data.access_token,'Accept-Language':'pl'},timeout:60000});
 const items=[];let total;
 for(let offset=0;;offset+=100){const {data}=await api.get('/offers',{params:{limit:100,offset}});const batch=Array.isArray(data)?data:data.data;if(!Array.isArray(batch))throw new Error('Unknown list format');items.push(...batch);total=data.page?.total;if(!batch.length || (total!=null&&items.length>=total))break;}

 const eans=['5904960017458','5907636934073','3264680024771','3264680024757','3522930004035'];
 const matches=items.map(x=>x.offer||x).filter(o=>eans.includes(o.product?.ean)||eans.includes(o.product?.sku));const details=[];
 for(const o of matches){const {data}=await api.get('/offers/'+o.id);details.push(data);}
 save('before',details);console.log(JSON.stringify(details,null,2));
})().catch(e=>{console.error(e.response?.data||e.message||e.code);process.exitCode=1;});
