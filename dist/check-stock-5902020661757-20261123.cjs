require('dotenv').config({quiet:true});
const fs=require('fs'),axios=require('axios'),{parse}=require('csv-parse/sync');
const dir='dist/stock-5902020661757-20261123';fs.mkdirSync(dir,{recursive:true});
const save=(n,d)=>fs.writeFileSync(`${dir}/${n}.json`,JSON.stringify(d,null,2));
(async()=>{
 const body=new URLSearchParams({grant_type:'client_credentials',scope:process.env.INPOST_SCOPE,client_id:process.env.CLIENT_ID,client_secret:process.env.CLIENT_SECRET});
 const auth=await axios.post(process.env.INPOST_TOKEN_URL,body.toString(),{timeout:60000});
 const api=axios.create({baseURL:process.env.INPOST_BUY_API_BASE.replace(/\/$/,'')+'/v1/organizations/'+encodeURIComponent(process.env.ORGANIZATION_ID),headers:{Authorization:'Bearer '+auth.data.access_token,'Accept-Language':'pl'},timeout:60000});

 const report=JSON.parse(fs.readFileSync(dir+'/result.json','utf8'));
 const {data}=await api.get('/offers/'+report.before.offer.id);report.after=data;report.verifiedAt=new Date().toISOString();save('result',report);
 console.log(JSON.stringify({sku:data.offer.product.sku,stock:data.offer.stock,status:data.offer.status}));
})().catch(e=>{console.error(e.message||e.code);process.exitCode=1;});