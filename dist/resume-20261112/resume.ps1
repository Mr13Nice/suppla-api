$ErrorActionPreference = 'Stop'
Set-Location 'C:\Users\user\Documents\Suppla\suppla-api'
$Host.UI.RawUI.WindowTitle = 'Suppla - wznowienie aktualizacji 12.11.2026'
Start-Transcript -Path 'dist/resume-20261112/resume-terminal.log' -Append
try {
  Write-Host 'ETAP 1/3: Wznowienie synchronizacji - wysylka tylko roznic z InPost' -ForegroundColor Cyan
  node send-inpost-offers.js dist/inpost-offers.json dist/offer-images.json http://127.0.0.1:3001/api/inpost/offers --sync --resume
  if ($LASTEXITCODE -ne 0) { throw 'Synchronizacja przerwana.' }
  Copy-Item dist/send-sync-report.json dist/resume-20261112/completed-main-report.json
  Copy-Item dist/send-sync-errors.json dist/resume-20261112/completed-main-errors.json
  Write-Host 'ETAP 2/3: Przygotowanie rescue' -ForegroundColor Cyan
  node csv-to-inpost-json.js suppla-oferta.csv category-map.json dist category-overrides.json dist/category-hints.json --offline --rescue-overrides
  if ($LASTEXITCODE -ne 0) { throw 'Przygotowanie rescue przerwane.' }
  Write-Host 'ETAP 3/3: Synchronizacja rescue' -ForegroundColor Cyan
  node send-inpost-offers.js dist/inpost-offers-rescue-overrides.json dist/offer-images-rescue-overrides.json http://127.0.0.1:3001/api/inpost/offers --sync
  if ($LASTEXITCODE -ne 0) { throw 'Synchronizacja rescue przerwana.' }
  Copy-Item dist/send-sync-report.json dist/resume-20261112/completed-rescue-report.json
  Copy-Item dist/send-sync-errors.json dist/resume-20261112/completed-rescue-errors.json
  Write-Host 'Zakonczono przebieg aktualizacji. Wyniki i ewentualne bledy ofert w raportach dist/resume-20261112.' -ForegroundColor Green
} catch { Write-Host $_ -ForegroundColor Red } finally { Stop-Transcript }

