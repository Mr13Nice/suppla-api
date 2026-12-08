require('dotenv').config({quiet:true});
const fs=require('fs'),axios=require('axios'),{parse}=require('csv-parse/sync');
const dir='dist/delivery-repair-20261124';fs.mkdirSync(dir,{recursive:true});
const save=(n,d)=>fs.writeFileSync(`${dir}/${n}.json`,JSON.stringify(d,null,2));
(async()=>{
 const body=new URLSearchParams({grant_type:'client_credentials',scope:process.env.INPOST_SCOPE,client_id:process.env.CLIENT_ID,client_secret:process.env.CLIENT_SECRET});
 const auth=await axios.post(process.env.INPOST_TOKEN_URL,body.toString(),{timeout:60000});
 const api=axios.create({baseURL:process.env.INPOST_BUY_API_BASE.replace(/\/$/,'')+'/v1/organizations/'+encodeURIComponent(process.env.ORGANIZATION_ID),headers:{Authorization:'Bearer '+auth.data.access_token,'Accept-Language':'pl'},timeout:60000});

 const results=JSON.parse(fs.readFileSync(dir+'/results.json','utf8'));
 for(const r of results){try{const {data}=await api.post('/offers/'+r.offerId+'/reopen');r.reopen=data;}catch(e){r.reopenError=e.response?.data||e.message;}save('results',results);}
 await new Promise(r=>setTimeout(r,10000));
 for(const r of results){try{if(r.reopen?.commandId){const {data}=await api.get('/offers/commands/'+r.reopen.commandId);r.command=data;}const {data}=await api.get('/offers/'+r.offerId);r.after=data;}catch(e){r.checkError=e.response?.data||e.message;}save('results',results);console.log(JSON.stringify({ean:r.ean,reopen:r.reopen,command:r.command,status:r.after?.offer?.status,metadata:r.after?.metadata,error:r.reopenError||r.checkError}));}
})().catch(e=>{console.error(e.response?.data||e.message);process.exitCode=1;});