const fs = require('fs');
const axios = require('axios');
const dir = 'dist/fix-five-20261020';
fs.mkdirSync(dir, {recursive:true});
const names = {
  '5900717164314': 'Pharmaceris A REGENERUJĄCY KREM PRZECIWZMARSZCZKOWY pod oczy OPTI-SENSILIUM 15 ml',
  '5900717164017': 'Pharmaceris A CERAMIDOWY KREM PRZECIWZMARSZCZKOWY do twarzy, szyi i dekoltu SENSIRENEAL 30 ml',
  '5903031284218': JSON.parse(fs.readFileSync('product-name-overrides.json','utf8')).byEan['5903031284218']
};
const codes = new Set([...Object.keys(names), '3264680024771', '3264680024757']);
const local = JSON.parse(fs.readFileSync('dist/inpost-offers.json','utf8'));
const externalIds = new Set(local.filter(o=>codes.has(o.product.ean)).map(o=>String(o.externalId)));
const report = JSON.parse(fs.readFileSync('dist/send-sync-report.json','utf8'));
const ids = [...new Set(report.results.filter(r=>externalIds.has(String(r.externalId))).map(r=>r.offerId).filter(Boolean))];
const base = 'http://127.0.0.1:3000/api/inpost/offers/';
const save = (file,value)=>fs.writeFileSync(`${dir}/${file}.json`,JSON.stringify(value,null,2));
async function main() {
  const before=[];
  for(const id of ids) {
    const response = (await axios.get(base+id,{timeout:60000})).data.data;
    before.push({id,...response});
  }
  save('before',before);
  console.log(JSON.stringify(before.map(x=>({id:x.id,externalId:x.offer.externalId,ean:x.offer.product.ean,name:x.offer.product.name,dimension:x.offer.product.dimension,stock:x.offer.stock,status:x.offer.status,metadata:x.metadata})),null,2));
  if(!process.argv.includes('--execute')) return;
  const selected=before.filter(x=>codes.has(x.offer.product.ean)&&!['CLOSED','ENDED','ARCHIVED','DELETED'].includes(x.offer.status)&&!x.metadata?.validationErrors?.some(e=>e.validationCode==='OFFER_UNIQUENESS'));
  if(selected.length!==5 || new Set(selected.map(x=>x.offer.product.ean)).size!==5) throw Error('Expected exactly five nonterminal offers');
  const results=[];
  for(const x of selected) {
    const product=structuredClone(x.offer.product);
    if(names[product.ean]) product.name=names[product.ean];
    else product.dimension={...product.dimension,length:120,width:50,height:50};
    const payload={product};
    save(`payload-${product.ean}`,payload);
    try {
      const response=(await axios.patch(base+x.id,payload,{timeout:60000})).data;
      results.push({id:x.id,ean:product.ean,response});
    } catch(e) {results.push({id:x.id,ean:product.ean,error:e.response?.data||e.message});}
    save('results',results);
  }
  const after=[];
  for(const x of selected) after.push({id:x.id,...(await axios.get(base+x.id,{timeout:60000})).data.data});
  save('after',after);
  console.log(JSON.stringify(after.map(x=>({ean:x.offer.product.ean,name:x.offer.product.name,dimension:x.offer.product.dimension,status:x.offer.status,metadata:x.metadata})),null,2));
}
main().catch(e=>{console.error(e.response?.data||e.message);process.exitCode=1});
