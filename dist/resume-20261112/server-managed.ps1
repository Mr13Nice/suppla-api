Set-Location 'C:\Users\user\Documents\Suppla\suppla-api'
$env:PORT='3001'
while ($true) {
  node server.js *>> 'dist/resume-20261112/server-managed.log'
  Start-Sleep -Seconds 5
}
