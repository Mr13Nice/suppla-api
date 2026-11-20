const fs = require('fs');
const dir = __dirname;
const read = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const reports = process.argv.slice(2).map(read);
if (!reports.length) throw new Error('Report paths required');
const byId = new Map();
for (const report of reports) {
  const grouped = new Map();
  for (const result of report.results) {
    const id = String(result.externalId);
    if (!grouped.has(id)) grouped.set(id, []);
    grouped.get(id).push(result);
  }
  for (const [id, results] of grouped) byId.set(id, results);
}
const results = [...byId.values()].flat();
const report = {...reports.at(-1), inputFile:'dist/inpost-offers.json', results};
const count = predicate => results.filter(predicate).length;
const validation = x => Boolean((x.postWriteValidationAfterRepair || x.postWriteValidation)?.validationErrors?.length);
report.totals = {...report.totals, offersInFile:read('dist/inpost-offers.json').length};
const actions = {created:'CREATE',patched:'PATCH',noChanges:'NO_CHANGES',dryRunCreate:'DRY_RUN_CREATE',dryRunPatch:'DRY_RUN_PATCH',skippedExistingCreateOnly:'SKIP_EXISTING_CREATE_ONLY',skippedTerminalDuplicates:'SKIP_TERMINAL_DUPLICATE',skippedNonCanonicalDuplicates:'SKIP_DUPLICATE_NON_CANONICAL',skippedOnlyTerminalMatches:'SKIP_ONLY_TERMINAL_MATCHES'};
for (const [key, action] of Object.entries(actions)) report.totals[key] = count(x => x.action === action && (!['created','patched'].includes(key) || x.ok));
report.totals.inpostReferenceCategoryOverrides = count(x => x.inpostReferenceCategoryOverride || x.postWriteReferenceCategoryOverride);
report.totals.inpostCurrentCategoryPreserved = count(x => x.inpostCurrentCategoryPreserved);
report.totals.postWriteValidationErrors = count(validation);
report.totals.errors = count(x => !x.ok);
report.resume = {date:'2026-10-19', processedExternalIds:byId.size, sourceReports:process.argv.slice(2)};
const errors = {
  summary:Object.fromEntries(['errors','duplicateExternalIdsInInPost','skippedTerminalDuplicates','skippedNonCanonicalDuplicates','skippedOnlyTerminalMatches'].map(k=>[k,report.totals[k]])),
  errors:results.filter(x=>!x.ok), validationErrors:results.filter(validation),
  duplicateExternalIdsInInPost:report.duplicateExternalIdsInInPost,
  skippedDuplicates:results.filter(x=>['SKIP_TERMINAL_DUPLICATE','SKIP_DUPLICATE_NON_CANONICAL','SKIP_ONLY_TERMINAL_MATCHES'].includes(x.action)),
  patchPlannedOrApplied:results.filter(x=>['PATCH','DRY_RUN_PATCH'].includes(x.action))
};
fs.writeFileSync('dist/send-sync-report.json',JSON.stringify(report,null,2));
fs.writeFileSync('dist/send-sync-errors.json',JSON.stringify(errors,null,2));
console.log(JSON.stringify({processed:byId.size,totals:report.totals}));
