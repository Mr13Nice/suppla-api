require('dotenv').config({quiet:true});
const fs=require('fs'),axios=require('axios'),{parse}=require('csv-parse/sync');
const dir='dist/retry-rejected-20261120';fs.mkdirSync(dir,{recursive:true});
const save=(n,d)=>fs.writeFileSync(`${dir}/${n}.json`,JSON.stringify(d,null,2));
(async()=>{
 const body=new URLSearchParams({grant_type:'client_credentials',scope:process.env.INPOST_SCOPE,client_id:process.env.CLIENT_ID,client_secret:process.env.CLIENT_SECRET});
 const auth=await axios.post(process.env.INPOST_TOKEN_URL,body.toString(),{timeout:60000});
 const api=axios.create({baseURL:process.env.INPOST_BUY_API_BASE.replace(/\/$/,'')+'/v1/organizations/'+encodeURIComponent(process.env.ORGANIZATION_ID),headers:{Authorization:'Bearer '+auth.data.access_token,'Accept-Language':'pl'},timeout:60000});
 const items=[];let total;
 for(let offset=0;;offset+=100){const {data}=await api.get('/offers',{params:{limit:100,offset}});const batch=Array.isArray(data)?data:data.data;if(!Array.isArray(batch))throw new Error('Unknown list format');items.push(...batch);total=data.page?.total;if(!batch.length || (total!=null&&items.length>=total))break;}

 const rows=parse(fs.readFileSync('suppla-oferta.csv','utf8').replace(/^\uFEFF/,''),{columns:true,skip_empty_lines:true,relax_quotes:true,relax_column_count:true});
 const byId=new Map(rows.map(r=>[String(r.Identyfikator),r]));
 const targets={
 '15057':'Caudalie Vinoclean - maseczka detoksykująca instant do pielęgnacji twarzy, pojemność 75 ml. Produkt marki Caudalie. Kod EAN: 3522930004349.',
 '15011':'Caudalie VinoHydra - krem intensywnie nawilżający do pielęgnacji twarzy. Produkt marki Caudalie. Kod EAN: 3522930004400.',
 '14932':'Caudalie VinoHydra - krem intensywnie nawilżający do pielęgnacji twarzy. Produkt marki Caudalie. Kod EAN: 3522930004356.',
 '14916':'Caudalie Vinoperfect - serum rozjaśniające przebarwienia do pielęgnacji twarzy. Produkt marki Caudalie. Kod EAN: 3522930004325.'
 };
 const offers=items.map(x=>x.offer||x),results=[];
 save('before',items);
 for(const [externalId,description] of Object.entries(targets)){
 const result={externalId};results.push(result);
 try{
 const matches=offers.filter(o=>String(o.externalId)===externalId&&o.status==='REJECTED');
 if(matches.length!==1)throw new Error('Expected exactly one rejected offer');
 const {data:before}=await api.get('/offers/'+matches[0].id);const o=before.offer||before;result.offerId=o.id;result.before=before;
 const row=byId.get(externalId);const stock=Number(String(row?.['Stan magazynowy']??'').replace(',','.'));
 if(o.status!=='REJECTED'||!(stock>=1)||!(o.stock?.quantity>=1))throw new Error('Status or stock no longer qualifies');
 const duplicate=offers.some(a=>a.id!==o.id&&!['REJECTED','CLOSED','DELETED','ARCHIVED','REMOVED','ENDED'].includes(a.status)&&(String(a.externalId)===externalId||(o.product.ean&&a.product?.ean===o.product.ean)||(o.product.sku&&a.product?.sku===o.product.sku)));
 if(duplicate)throw new Error('Existing duplicate; skipped');
 result.patch={product:{...o.product,description},stock:{quantity:stock,unit:o.stock.unit||'UNIT'}};
 save('results',results);
 const response=await api.patch('/offers/'+o.id,result.patch,{headers:{'Content-Type':'application/merge-patch+json'}});result.response=response.data;result.httpStatus=response.status;result.sent=true;
 try {const reopened=await api.post('/offers/'+o.id+'/reopen');result.reopenResponse=reopened.data;}catch(e){result.reopenError=e.response?.data||e.message;}
 }catch(e){result.error=e.response?.data||e.message||e.code;}
 save('results',results);console.log(JSON.stringify({externalId,sent:result.sent,error:result.error,status:result.response?.offer?.status}));
 }
 await new Promise(r=>setTimeout(r,10000));
 for(const result of results.filter(r=>r.sent)){
 try{const {data}=await api.get('/offers/'+result.offerId);result.after=data;console.log(JSON.stringify({externalId:result.externalId,status:(data.offer||data).status,metadata:data.metadata}));}catch(e){result.checkError=e.message;}
 save('results',results);
 }
})().catch(e=>{console.error(e.response?.data||e.message||e.code);process.exitCode=1;});

