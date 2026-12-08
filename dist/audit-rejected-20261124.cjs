require('dotenv').config({quiet:true});
const fs=require('fs'),axios=require('axios'),{parse}=require('csv-parse/sync');
const dir='dist/rejected-audit-20261124';fs.mkdirSync(dir,{recursive:true});
const save=(n,d)=>fs.writeFileSync(`${dir}/${n}.json`,JSON.stringify(d,null,2));
(async()=>{
 const body=new URLSearchParams({grant_type:'client_credentials',scope:process.env.INPOST_SCOPE,client_id:process.env.CLIENT_ID,client_secret:process.env.CLIENT_SECRET});
 const auth=await axios.post(process.env.INPOST_TOKEN_URL,body.toString(),{timeout:60000});
 const api=axios.create({baseURL:process.env.INPOST_BUY_API_BASE.replace(/\/$/,'')+'/v1/organizations/'+encodeURIComponent(process.env.ORGANIZATION_ID),headers:{Authorization:'Bearer '+auth.data.access_token,'Accept-Language':'pl'},timeout:60000});
 const items=[];let total;
 for(let offset=0;;offset+=100){const {data}=await api.get('/offers',{params:{limit:100,offset}});const batch=Array.isArray(data)?data:data.data;if(!Array.isArray(batch))throw new Error('Unknown list format');items.push(...batch);total=data.page?.total;if(!batch.length || (total!=null&&items.length>=total))break;}
 save('live-offers',items);
 const rows=parse(fs.readFileSync('suppla-oferta.csv','utf8').replace(/^\uFEFF/,''),{columns:true,skip_empty_lines:true,relax_quotes:true,relax_column_count:true});
 const byId=new Map(rows.map(r=>[String(r.ID||r.Identyfikator),r]));
 console.log('CSV columns:',Object.keys(rows[0]).filter(k=>/ID|Identy|magazyn|Nazwa/.test(k)));
 const offers=items.map(x=>x.offer||x);const active=offers.filter(o=>['PUBLISHED','PENDING'].includes(o.status));
 const rejected=offers.filter(o=>o.status==='REJECTED').map(o=>{const r=byId.get(String(o.externalId));const stock=r&&String(r['Stan magazynowy']).trim()!==''?Number(String(r['Stan magazynowy']).replace(',','.')):null;return {id:o.id,externalId:o.externalId,name:o.product?.name,ean:o.product?.ean,liveStock:o.stock?.quantity,csvStock:stock,csvMatched:!!r,activeDuplicates:active.filter(a=>a.id!==o.id&&(a.externalId===o.externalId||(o.product?.ean&&a.product?.ean===o.product.ean))).map(a=>({id:a.id,status:a.status})),categoryId:o.product?.categoryId};});
 const inStock=rejected.filter(o=>o.csvStock>=1);const candidates=inStock.filter(o=>!o.activeDuplicates.length);
 for(const c of candidates){const {data}=await api.get('/offers/'+c.id);c.detail=data;}
 const summary={checkedAt:new Date().toISOString(),total:items.length,apiTotal:total,statuses:offers.reduce((a,o)=>(a[o.status]=(a[o.status]||0)+1,a),{}),rejected:rejected.length,rejectedInStock:inStock.length,activeDuplicates:inStock.length-candidates.length,unmatched:rejected.filter(o=>!o.csvMatched).length,candidates};save('rejected-instock',inStock);save('summary',summary);console.log(JSON.stringify(summary,null,2));
})().catch(e=>{console.error(e.message);process.exitCode=1;});
