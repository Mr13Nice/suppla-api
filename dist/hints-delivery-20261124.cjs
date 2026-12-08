require('dotenv').config({quiet:true});
const fs=require('fs'),axios=require('axios'),{parse}=require('csv-parse/sync');
const dir='dist/delivery-repair-20261124';fs.mkdirSync(dir,{recursive:true});
const save=(n,d)=>fs.writeFileSync(`${dir}/${n}.json`,JSON.stringify(d,null,2));
(async()=>{
 const body=new URLSearchParams({grant_type:'client_credentials',scope:process.env.INPOST_SCOPE,client_id:process.env.CLIENT_ID,client_secret:process.env.CLIENT_SECRET});
 const auth=await axios.post(process.env.INPOST_TOKEN_URL,body.toString(),{timeout:60000});
 const api=axios.create({baseURL:process.env.INPOST_BUY_API_BASE.replace(/\/$/,'')+'/v1/organizations/'+encodeURIComponent(process.env.ORGANIZATION_ID),headers:{Authorization:'Bearer '+auth.data.access_token,'Accept-Language':'pl'},timeout:60000});

 const hints={};for(const ean of ['3522930004035','5904960017458','5907636934073','3264680024771','3264680024757']){const {data}=await api.get('/offers/hint',{params:{ean}});hints[ean]=data;}save('hints',hints);console.log(JSON.stringify(hints));
})().catch(e=>{console.error(e.response?.data||e.message);process.exitCode=1;});