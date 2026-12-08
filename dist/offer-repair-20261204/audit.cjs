require('dotenv').config({quiet:true});
const fs = require('fs');
const axios = require('axios');
const dir = 'dist/offer-repair-20261204';
const save = (name,data) => fs.writeFileSync(dir+'/'+name+'.json',JSON.stringify(data,null,2));
async function getApi() {
  const params = new URLSearchParams({grant_type:'client_credentials',scope:process.env.INPOST_SCOPE,client_id:process.env.CLIENT_ID,client_secret:process.env.CLIENT_SECRET});
  const auth = await axios.post(process.env.INPOST_TOKEN_URL,params.toString(),{timeout:30000});
  return axios.create({baseURL:process.env.INPOST_BUY_API_BASE.replace(/\/$/,'')+'/v1/organizations/'+encodeURIComponent(process.env.ORGANIZATION_ID),headers:{Authorization:'Bearer '+auth.data.access_token,'Accept-Language':'pl'},timeout:30000});
}
async function audit() {
  const api = await getApi();
  const rows = require('./export.json').filter(row=>/^[\da-f-]{36}$/.test(row.A));
  const targets = [];
  for(const row of rows) {
    try { targets.push({row,detail:(await api.get('/offers/'+row.A)).data}); }
    catch(error) { targets.push({row,error:error.response?.data ?? error.code}); }
  }
  save('before',targets);
  const keys = new Set([...rows.map(row=>row.E),'5903031280944']);
  const matches = [];
  for(let offset=0;;offset+=100) {
    const {data} = await api.get('/offers',{params:{limit:100,offset}});
    const batch = Array.isArray(data) ? data : data.data;
    matches.push(...batch.map(x=>x.offer||x).filter(o=>keys.has(String(o.externalId))||keys.has(o.product?.ean)||keys.has(o.product?.sku)));
    if(batch.length<100 || offset+batch.length>=data.page?.total) break;
  }
  save('matches',matches);
  const reference=[];
  for(const offer of matches.filter(o=>o.product?.ean==='5903031280944'||o.product?.sku==='5903031280944')) reference.push((await api.get('/offers/'+offer.id)).data);
  save('reference',reference);
}
module.exports={getApi,save};
if(require.main===module) audit().catch(error=>{console.error(error.response?.status,error.code,error.message);process.exitCode=1;});
