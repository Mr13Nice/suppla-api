const fs = require('fs');
const path = require('path');
const dir = __dirname;
const read = name => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
const save = (name, data) => fs.writeFileSync(path.join(dir, name), JSON.stringify(data, null, 2));
const base = 'http://127.0.0.1:3000/api/inpost/offers';
async function request(id, options = {}) {
  const response = await fetch(`${base}/${id}`, {...options, signal: AbortSignal.timeout(120000)});
  const data = await response.json();
  if (!response.ok || !data.ok) throw new Error(JSON.stringify({status:response.status, data}));
  return data.data;
}
async function main() {
  const plan = read('plan.json');
  const generated = new Map(read('generated/inpost-offers.json').map(o => [o.externalId, o]));
  const results = [];
  for (const [id, repair] of Object.entries(plan)) {
    const offer = generated.get(id);
    if (offer && offer.product.categoryId !== repair.categoryId) throw new Error(`Category mismatch for ${id}`);
    if (['14916','14932','15011','15057','15149'].includes(id) &&
        (!offer || /paznokci/i.test(offer.product.description))) throw new Error(`Incorrect description for ${id}`);
  }
  for (const [externalId, repair] of Object.entries(plan)) {
    if (process.argv.includes('--second-pass') && !['14916','14932','15011','15057','15149'].includes(externalId)) continue;
    const result = {externalId, ...repair};
    try {
      const before = await request(repair.offerId);
      result.before = before;
      if (['CLOSED','ARCHIVED','DELETED'].includes(before.offer.status)) throw new Error('Offer is closed; no change applied.');
      const product = {...before.offer.product, categoryId: repair.categoryId};
      const desired = generated.get(externalId);
      if (desired) product.description = desired.product.description;
      if (!product.description || product.description.length < 100) throw new Error('Missing validated description');
      result.patch = {product};
      result.response = await request(repair.offerId, {method:'PATCH', headers:{'Content-Type':'application/json'}, body:JSON.stringify(result.patch)});
      await new Promise(resolve => setTimeout(resolve, 2000));
      result.after = await request(repair.offerId);
      console.log(externalId, result.after.offer.status, JSON.stringify(result.after.metadata));
    } catch (error) {
      result.error = error.message;
      console.log(externalId, 'ERROR', error.message.slice(0, 400));
    }
    results.push(result);
    save('results.json', results);
  }
}
main().catch(error => {console.error(error.message);process.exitCode=1;});
