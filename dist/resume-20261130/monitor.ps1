$folder = $PSScriptRoot
Set-Content (Join-Path $folder 'terminal-monitor.started') 'VS Code'
$offsets = @{}
do {
  foreach ($log in 'main.log', 'rescue.log') {
    $path = Join-Path $folder $log
    if (Test-Path $path) {
      $lines = @(Get-Content -LiteralPath $path)
      if (!$offsets.ContainsKey($log)) {
        Write-Host "=== $log ==="
        $offsets[$log] = [Math]::Max(0, $lines.Count - 15)
      }
      $lines | Select-Object -Skip $offsets[$log]
      $offsets[$log] = $lines.Count
    }
  }
  if (Test-Path (Join-Path $folder 'completed-rescue-report.json')) { break }
  Start-Sleep -Seconds 2
} while ($true)
