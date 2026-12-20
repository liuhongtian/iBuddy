$connection = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 17321 -State Listen -ErrorAction SilentlyContinue
if (!$connection) { Write-Output 'iBuddy is not running.'; return }
$proc = Get-CimInstance Win32_Process -Filter "ProcessId=$($connection.OwningProcess)"
if ($proc.Name -eq 'node.exe' -and $proc.CommandLine -match 'desktop/server\.mjs\s*$') {
    Stop-Process -Id $proc.ProcessId
    Write-Output 'iBuddy stopped.'
} else { throw 'Port 17321 is not owned by the expected iBuddy process.' }
